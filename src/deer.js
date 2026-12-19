// Whitetail deer for the hunting map: does, bucks and a fawn, all built here in code (no models,
// no textures off the web). Each deer is one skinned mesh: a lofted body, neck, head, ears, tail
// and four jointed legs, its coat painted into vertex colours, antlers on the bucks.
// They graze heads-down at the feeders and the salt licks, walk in little bands, flick their ears
// and tails, prick up at a noise or a movement, blow, and bolt as a herd with their tails up. Out
// past the treeline they hide a while, then drift back in, warier than before.
// Shot, they bleed into the coat and on the ground. A head or neck shot drops one where it stands;
// a heart shot makes a short death run and a trail; gut and ham shots run further; a leg shot
// limps. The carcass stays where it falls. Kills go on the camp's tally board.
//
//   const herd = new Herd(spec)        (in the map file)
//   herd.build(k)                      (during the map build, after k.finish())
//   herd.attach({ gore, sfx, head, addKill, score, banner, world })   (main, once the map is up)
//   herd.tick(dt)                      (the map's frame hook)
//   herd.ray(o, d, L, take) / herd.hit(r, p, dir, def) / herd.noise(p, loud) / herd.reset()
import * as THREE from '../vendor/three.module.js';
import { segSeg } from './physics.js?v=65';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const near = (a, b, k) => a + (b - a) * (1 - Math.exp(-k));   // ease a towards b (k = rate * dt)
const wrapA = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const rnd = (a, b) => a + Math.random() * (b - a);
const _c = new THREE.Color();
const lin = hex => { _c.setHex(hex); return [_c.r, _c.g, _c.b]; };
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function hash3(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) {   // smooth value noise, for the coat's mottling
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a, b, c) => hash3(xi + a, yi + b, zi + c);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

// ------------------------------------------------------------------ the skeleton (doe proportions, metres, facing +z)
const BONE_DEFS = [
  ['root', -1, [0, 0, 0]], ['hips', 0, [0, 0.8, -0.3]], ['chest', 1, [0, 0.8, 0.2]],
  ['neck0', 2, [0, 0.9, 0.46]], ['neck1', 3, [0, 1.08, 0.58]], ['head', 4, [0, 1.27, 0.655]],
  ['earL', 5, [0.05, 1.37, 0.655]], ['earR', 5, [-0.05, 1.37, 0.655]], ['tail', 1, [0, 0.9, -0.66]],
];
for (const [s, n] of [[1, 'L'], [-1, 'R']]) BONE_DEFS.push(
  ['fu' + n, 2, [s * 0.115, 0.76, 0.35]], ['fl' + n, -2, [s * 0.12, 0.58, 0.32]], ['fc' + n, -2, [s * 0.12, 0.3, 0.335]], ['fp' + n, -2, [s * 0.12, 0.085, 0.345]],
  ['hu' + n, 1, [s * 0.12, 0.8, -0.47]], ['hl' + n, -2, [s * 0.125, 0.55, -0.4]], ['hc' + n, -2, [s * 0.12, 0.43, -0.555]], ['hp' + n, -2, [s * 0.12, 0.085, -0.52]]);
// (-2: the bone before it in the list is its parent)
BONE_DEFS.forEach((b, i) => { if (b[1] === -2) b[1] = i - 1; });
const BI = Object.fromEntries(BONE_DEFS.map((b, i) => [b[0], i]));

// ------------------------------------------------------------------ the coat (a whitetail's grey-brown autumn coat)
const COAT = {
  doe: { back: 0x665545, flank: 0x8f7a64, low: 0x9e8b74, belly: 0xede7dd, leg: 0x8a735c, legIn: 0xd6cab6, face: 0x8a7865, brow: 0x5e4c3c, muzzle: 0x6e6254, ear: 0x7e6e5c, brisket: 0x5e4d3e },
  buck: { back: 0x564739, flank: 0x84705b, low: 0x917e68, belly: 0xe9e2d5, leg: 0x7a6550, legIn: 0xcfc1ab, face: 0x7d6b58, brow: 0x3a2d22, muzzle: 0x5e5246, ear: 0x766654, brisket: 0x4a3c30 },
  fawn: { back: 0x86573a, flank: 0x9d6b45, low: 0xb08560, belly: 0xe8dcc8, leg: 0x8c6446, legIn: 0xcfbb9f, face: 0x86624a, brow: 0x6a4a34, muzzle: 0x6a5242, ear: 0x87694f, brisket: 0x7a5236 },
};
const WHITE = lin(0xf2eee6), NOSE = lin(0x121010), HOOF = lin(0x1c1815), EYE = lin(0x0b0705), EAR_IN = lin(0xe2d8cb), RIM = lin(0x281e17), TARSAL = lin(0x2a1e16);
const BLOOD = lin(0x4a0605), BLOOD2 = lin(0x6e0d0a);

// the hair: a tiling picture of short strokes (light and dark) running along the tubes, and its bumps
let HAIR = null;
function hairTex() {
  if (HAIR) return HAIR;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = 'rgb(208,208,208)'; g.fillRect(0, 0, N, N);
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round';
  for (let i = 0; i < 6500; i++) {
    const x = r() * N, y = r() * N, L = 4 + r() * 11, a = (r() - 0.5) * 0.3, v = r() < 0.55 ? 120 + r() * 60 : 228 + r() * 27;
    g.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${(0.22 + r() * 0.4).toFixed(2)})`; g.lineWidth = 0.6 + r() * 0.8;
    const dx = Math.sin(a) * L, dy = Math.cos(a) * L;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      if (x + ox > N + 16 || x + ox < -16 || y + oy > N + 16 || y + oy < -16) continue;
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + dx, y + oy + dy); g.stroke();
    }
  }
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4;
  const src = g.getImageData(0, 0, N, N).data, nc = document.createElement('canvas'); nc.width = nc.height = N; const ng = nc.getContext('2d'), out = ng.createImageData(N, N);
  const H = (x, y) => src[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.5, dy = (H(x, y + 1) - H(x, y - 1)) * 2.5, l = Math.hypot(dx, dy, 1), o = (y * N + x) * 4;
    out.data[o] = (-dx / l * 0.5 + 0.5) * 255; out.data[o + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[o + 3] = 255;
  }
  ng.putImageData(out, 0, 0);
  const nrm = new THREE.CanvasTexture(nc); nrm.wrapS = nrm.wrapT = THREE.RepeatWrapping; nrm.colorSpace = THREE.NoColorSpace;
  return HAIR = { map, nrm };
}
const HAIR_MEAN = 0.78;   // (the hair picture's average: the coat colours are lifted by this much)

// ------------------------------------------------------------------ building the mesh
// A tube through rings. ring: { p, w, up, dn, n, b, cup, wt }: half-width, the radius on the U side and the far side,
// squareness (2 = an ellipse), a bulge high on the sides (shoulders, haunches, the brow), a cup (ears), skin weights.
// o.side fixes the side axis (things in the deer's midline); otherwise it's carried along the curve.
const _T = new V3(), _S = new V3(), _U = new V3();
let LOD = 0;   // (1 while building the far-off version: fewer sides, fewer rings)
function tube(G, rings, o) {
  const seg = LOD ? Math.max(4, Math.round(o.seg * 0.45)) : o.seg, base = G.P.length / 3, n = rings.length, row = seg + 1, tiles = o.tiles ?? 2, vs = o.vs ?? 0.22, I = o.eye ? G.IE : G.I;
  let prevS = null, along = 0;
  for (let i = 0; i < n; i++) {
    const r = rings[i], a = rings[Math.max(0, i - 1)].p, b = rings[Math.min(n - 1, i + 1)].p;
    _T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (o.side) _S.set(...o.side);
    else if (prevS) _S.copy(prevS);
    else _S.crossVectors(_T, new V3(...(o.up ?? [0, 1, 0])));
    _S.addScaledVector(_T, -_S.dot(_T)); if (_S.lengthSq() < 1e-9) _S.set(1, 0, 0); _S.normalize(); prevS = _S.clone();
    _U.crossVectors(_T, _S).normalize();
    if (i) along += Math.hypot(r.p[0] - rings[i - 1].p[0], r.p[1] - rings[i - 1].p[1], r.p[2] - rings[i - 1].p[2]);
    const ex = 2 / (r.n ?? o.n ?? 2);
    for (let j = 0; j <= seg; j++) {
      const ang = j / seg * TAU, c = Math.cos(ang), s = Math.sin(ang);
      const cc = Math.sign(c) * Math.pow(Math.abs(c), ex), ss = Math.sign(s) * Math.pow(Math.abs(s), ex);
      const w = r.w * (1 + (r.b ?? 0) * Math.exp(-(((s - 0.42) / 0.3) ** 2)) + (r.bl ?? 0) * Math.exp(-(((s + 0.45) / 0.5) ** 2))), h = s >= 0 ? r.up : r.dn, cu = -(r.cup ?? 0) * c * c;
      const x = r.p[0] + _S.x * cc * w + _U.x * (ss * h + cu), y = r.p[1] + _S.y * cc * w + _U.y * (ss * h + cu), z = r.p[2] + _S.z * cc * w + _U.z * (ss * h + cu);
      G.P.push(x, y, z); G.UV.push(j / seg * tiles, along / vs);
      const nx = _S.x * c + _U.x * s, ny = _S.y * c + _U.y * s, nz = _S.z * c + _U.z * s;
      let col = o.color([x, y, z], [nx, ny, nz], i / (n - 1), s, c, r);
      if (!o.eye) { const m = (0.93 + 0.14 * vnoise(x * 18, y * 18, z * 18)) / HAIR_MEAN; col = [col[0] * m, col[1] * m, col[2] * m]; }
      G.C.push(col[0], col[1], col[2]);
      const wt = r.wt; G.SI.push(wt[0][0], wt[1]?.[0] ?? 0, 0, 0); G.SW.push(wt[0][1], wt[1]?.[1] ?? 0, 0, 0);
    }
    G.seams.push(base + i * row, base + i * row + seg);
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) {
    const A = base + i * row + j, B = A + 1, C = A + row, D = C + 1;
    I.push(A, B, C, B, D, C);   // (S, U, T is right-handed: this winding faces out)
  }
}
// smooth in-between rings (Catmull-Rom on everything numeric; the skin weights blended)
const NUM = ['w', 'up', 'dn', 'n', 'b', 'bl', 'cup'];
function mergeW(a, b, t) {
  const m = new Map();
  for (const [k, v] of a) m.set(k, (m.get(k) ?? 0) + v * (1 - t));
  for (const [k, v] of b) m.set(k, (m.get(k) ?? 0) + v * t);
  const top = [...m].sort((x, y) => y[1] - x[1]).slice(0, 2), sum = top.reduce((s, x) => s + x[1], 0);
  return top.map(([k, v]) => [k, v / sum]);
}
function smooth(rings, sub = 2) {
  if (LOD) sub = 1;
  const out = [], n = rings.length, cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) {
    const t = k / sub, r0 = rings[Math.max(0, i - 1)], r1 = rings[i], r2 = rings[i + 1], r3 = rings[Math.min(n - 1, i + 2)];
    if (!k) { out.push(r1); continue; }
    const r = { p: [0, 1, 2].map(q => cr(r0.p[q], r1.p[q], r2.p[q], r3.p[q], t)), wt: mergeW(r1.wt, r2.wt, t) };
    for (const q of NUM) if (r1[q] !== undefined || r2[q] !== undefined) r[q] = Math.max(0, cr(r0[q] ?? r1[q] ?? 0, r1[q] ?? 0, r2[q] ?? 0, r3[q] ?? r2[q] ?? 0, t));
    out.push(r);
  }
  out.push(rings[n - 1]);
  return out;
}
const W1 = b => [[BI[b], 1]], W2 = (a, b, t = 0.5) => [[BI[a], 1 - t], [BI[b], t]];
// a smooth curve through points (for antlers)
function spline(pts, n) {
  const out = [], m = pts.length;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1) * (m - 1), k = Math.min(m - 2, Math.floor(f)), t = f - k;
    const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(m - 1, k + 2)];
    out.push([0, 1, 2].map(q => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * t * t * t)));
  }
  return out;
}

// the head's frame: from the back of the skull (the poll) to the tip of the nose
const POLL = [0, 1.345, 0.632], NOSE_TIP = [0, 1.2, 0.937];
const HL = Math.hypot(NOSE_TIP[1] - POLL[1], NOSE_TIP[2] - POLL[2]), HA = [0, (NOSE_TIP[1] - POLL[1]) / HL, (NOSE_TIP[2] - POLL[2]) / HL], HU = [0, HA[2], -HA[1]];
const hp = (t, u, s) => [s, POLL[1] + HA[1] * t * HL + HU[1] * u, POLL[2] + HA[2] * t * HL + HU[2] * u];   // t along (0-1), u up, s to the side

function buildGeo(kind, antler = 0, seed = 1, lod = 0) {
  LOD = lod;
  const G = { P: [], C: [], UV: [], SI: [], SW: [], I: [], IE: [], seams: [] }, K = COAT[kind], c = {};
  for (const k in K) c[k] = lin(K[k]);
  const fawn = kind === 'fawn', buck = kind === 'buck';
  const spot = (x, y, z, ny) => {
    if (!fawn || z < -0.58 || z > 0.32 || ny < 0) return 0;
    let m = 0;
    for (const [sr, sp, off] of [[0.8, 0.075, 0], [0.55, 0.085, 0.4], [0.28, 0.1, 0.15]]) {
      const zz = (z / sp + off + (x > 0 ? 0.5 : 0)), k = Math.round(zz), jit = (hash3(k, sr * 10, x > 0 ? 1 : 2) - 0.5) * 0.35;
      const d = Math.hypot((zz - k - jit) * sp, (ny - sr) * 0.17);
      m = Math.max(m, sstep(0.03, 0.017, d) * (hash3(k, sr * 7, seed) > 0.15 ? 1 : 0));
    }
    return m;
  };
  const nk = buck ? 1.3 : 0.9;   // the rut neck
  // ---- the body and neck: one tube from the rump, along the back, over the withers and up the neck to the jaw
  const W = z => W2('hips', 'chest', sstep(-0.25, 0.15, z));
  const body = [
    // [y, z, half-width, up, down, bulge, weights]
    [0.862, -0.69, 0.012, 0.012, 0.012, 0, W(-0.7)],
    [0.858, -0.682, 0.07, 0.055, 0.085, 0, W(-0.7)],
    [0.848, -0.655, 0.118, 0.085, 0.15, 0.04, W(-0.7)],
    [0.836, -0.605, 0.148, 0.1, 0.225, 0.08, W(-0.63)],
    [0.826, -0.53, 0.162, 0.108, 0.235, 0.1, W(-0.55)],
    [0.815, -0.45, 0.16, 0.112, 0.21, 0.07, W(-0.45)],
    [0.808, -0.34, 0.146, 0.114, 0.152, 0.02, W(-0.34)],
    [0.804, -0.21, 0.149, 0.118, 0.165, 0, W(-0.21)],
    [0.804, -0.07, 0.158, 0.124, 0.196, 0, W(-0.07)],
    [0.81, 0.07, 0.168, 0.13, 0.238, 0.02, W(0.07)],
    [0.82, 0.19, 0.168, 0.14, 0.27, 0.06, W(0.19)],
    [0.834, 0.29, 0.16, 0.152, 0.272, 0.12, W(0.29)],
    [0.852, 0.37, 0.15 * Math.sqrt(nk), 0.148, 0.245, 0.12, W1('chest')],
    [0.888, 0.435, 0.135 * nk, 0.128, 0.245 * Math.sqrt(nk), 0.06, W2('chest', 'neck0', 0.45)],
    [0.94, 0.485, 0.118 * nk, 0.108 * nk, 0.17 * nk, 0.02, W2('chest', 'neck0', 0.8)],
    [1.0, 0.525, 0.102 * nk, 0.088 * nk, 0.13 * nk, 0, W1('neck0')],
    [1.07, 0.563, 0.088 * nk, 0.074 * nk, 0.102 * nk, 0, W2('neck0', 'neck1', 0.6)],
    [1.14, 0.597, 0.076 * Math.sqrt(nk), 0.064 * Math.sqrt(nk), 0.083 * nk, 0, W1('neck1')],
    [1.2, 0.623, 0.067, 0.057, 0.07 * Math.sqrt(nk), 0, W2('neck1', 'head', 0.3)],
    [1.255, 0.642, 0.06, 0.052, 0.062, 0, W2('neck1', 'head', 0.65)],
    [1.3, 0.652, 0.052, 0.046, 0.052, 0, W1('head')],
    [1.33, 0.656, 0.02, 0.02, 0.02, 0, W1('head')],
  ].map(([y, z, w, up, dn, b, wt]) => ({ p: [0, y, z], w, up, dn, b, bl: z < -0.3 ? 0.09 * sstep(-0.66, -0.52, z) * sstep(-0.25, -0.4, z) : 0.06 * sstep(0.1, 0.22, z) * sstep(0.46, 0.36, z), n: z < 0.4 ? 2.55 : 2.25, wt }));
  tube(G, smooth(body, 2), { seg: 26, side: [1, 0, 0], tiles: 5, color: (p, n, t, sv) => {
    const ny = n[1], neck = p[1] > 0.88 && p[2] > 0.4;
    // countershading by the way round the body (sv: -1 under, 1 along the spine), not by the normal: the flat sides
    // turn over a narrow edge, and keyed to the normal the colours changed there in a hard line
    let k = mixc(mixc(c.low, c.flank, sstep(-0.92, -0.1, sv)), c.back, sstep(0.05, 0.92, sv));
    k = mixc(k, mixc(c.back, RIM, 0.25), sstep(0.9, 0.995, sv) * 0.55);   // the darker line down the back
    if (!neck) {
      k = mixc(k, c.belly, sstep(-0.72, -0.92, ny) * sstep(0.3, 0.12, p[2]) * sstep(-0.62, -0.5, p[2]));   // white belly
      k = mixc(k, c.brisket, sstep(-0.3, -0.75, ny) * sstep(0.2, 0.36, p[2]));   // the darker brisket
      k = mixc(k, WHITE, sstep(0.3, -0.1, ny) * sstep(0.08, 0.035, Math.abs(p[0])) * sstep(-0.6, -0.66, p[2]));   // white under the tail
    } else {
      const th = sstep(-0.3, -0.75, n[2] * 0.6 - ny * 0.8);   // the throat side
      k = mixc(k, mixc(c.flank, c.brisket, 0.5), th * 0.5);
      k = mixc(k, WHITE, th * sstep(1.17, 1.23, p[1]) * 0.95);   // the white throat patch under the jaw
    }
    if (!neck) k = mixc(k, mixc(WHITE, c.belly, 0.3), spot(p[0], p[1], p[2], ny) * 0.85);
    return k;
  } });

  // ---- the head: a long tapering face; widest at the eyes, deep at the jaw
  const head = [
    [0, 0.018, 0.018, 0.018, 0], [0.04, 0.044, 0.045, 0.05, 0], [0.12, 0.057, 0.054, 0.068, 0.04], [0.21, 0.062, 0.054, 0.078, 0.09],
    [0.3, 0.06, 0.05, 0.074, 0.05], [0.4, 0.052, 0.045, 0.063, 0.03], [0.5, 0.045, 0.041, 0.054, 0], [0.6, 0.039, 0.037, 0.047, 0],
    [0.7, 0.035, 0.034, 0.041, 0], [0.79, 0.032, 0.032, 0.037, 0], [0.87, 0.031, 0.031, 0.034, 0], [0.93, 0.029, 0.028, 0.029, 0],
    [0.955, 0.027, 0.025, 0.026, 0], [0.978, 0.022, 0.019, 0.02, 0], [0.993, 0.013, 0.011, 0.012, 0], [1, 0.003, 0.003, 0.003, 0],
  ].map(([t, w, up, dn, b]) => ({ p: hp(t, 0, 0), w, up, dn, b, n: 2.35, wt: W1('head'), t }));
  const EYES = [1, -1].map(s => ({ c: hp(0.3, 0.018, s * 0.062), n: new V3(s, 0.16, 0.26).normalize(), s }));
  tube(G, smooth(head, 2), { seg: 18, side: [1, 0, 0], tiles: 2, vs: 0.12, color: (p, n, t, s, cs) => {
    const tt = (p[1] - POLL[1]) * HA[1] / 1 + (p[2] - POLL[2]) * HA[2], f = tt / HL;   // how far along the face
    let k = mixc(c.face, c.muzzle, sstep(0.45, 0.7, f));
    k = mixc(k, c.brow, sstep(0.2, 0.75, s) * sstep(0.62, 0.3, f) * (buck ? 1 : 0.7));   // the darker forehead
    for (const e of EYES) { const d = Math.hypot(p[0] - e.c[0], p[1] - e.c[1], p[2] - e.c[2]); k = mixc(k, WHITE, sstep(0.03, 0.021, d) * sstep(0.012, 0.018, d) * 0.85); }   // the white eye ring
    for (const e of EYES) {   // the tear gland: a dark slit forward and below the eye
      const q = hp(0.39, -0.005, e.s * 0.05), d = Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.6, (p[2] - q[2]) * 0.6);
      k = mixc(k, RIM, sstep(0.016, 0.008, d) * 0.7);
    }
    k = mixc(k, WHITE, sstep(0.77, 0.8, f) * sstep(0.87, 0.85, f) * sstep(-0.35, 0.05, s) * 0.92);   // the white band behind the nose
    k = mixc(k, WHITE, sstep(0.74, 0.82, f) * sstep(-0.5, -0.8, s) * 0.95);   // the white chin
    k = mixc(k, RIM, sstep(0.86, 0.9, f) * sstep(0.96, 0.92, f) * sstep(-0.1, -0.35, s) * sstep(-0.6, -0.4, s) * sstep(0.55, 0.8, Math.abs(cs)) * 0.85);   // dark spots by the lips
    k = mixc(k, NOSE, sstep(0.865, 0.89, f) * sstep(-0.7, -0.35, s));   // the black nose pad
    k = mixc(k, mixc(c.face, WHITE, 0.5), sstep(0.05, 0.25, f) * sstep(-0.5, -0.85, s) * 0.5);   // pale under the jaw
    return k;
  } });

  // ---- the eyes: big, dark and wet, with a glint
  for (const e of EYES) {
    const rings = [], N = e.n, R = 0.021, Rv = 0.0155;
    for (let i = 0; i <= 5; i++) {
      const a = -0.15 + i / 5 * (PI / 2 + 0.15), d = Math.sin(a) * 0.013, sc = Math.max(0.0008, Math.cos(a));
      rings.push({ p: [e.c[0] + N.x * d, e.c[1] + N.y * d, e.c[2] + N.z * d], w: R * sc, up: Rv * sc, dn: Rv * sc, wt: W1('head') });
    }
    tube(G, rings, { seg: 10, side: HA, eye: true, color: (p) => {
      const g = [e.c[0] + N.x * 0.009 + 0.003 * e.s, e.c[1] + 0.009, e.c[2] + 0.006], d = Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2]);
      return mixc(mixc(EYE, lin(0x3a2416), sstep(0.012, 0.02, Math.hypot(p[0] - e.c[0] - N.x * 0.013, p[1] - e.c[1] - N.y * 0.013, p[2] - e.c[2] - N.z * 0.013)) * 0.5), [1.6, 1.6, 1.55], sstep(0.0065, 0.003, d));
    } });
  }

  // ---- the ears: big, cupped forward, pale and hairy inside with a dark rim
  const earL = fawn ? 1.12 : 1;
  for (const [s, b] of [[1, 'earL'], [-1, 'earR']]) {
    const base = [s * 0.05, 1.372, 0.655], T = new V3(s * 0.64, 0.74, -0.18).normalize(), Uw = new V3(s * 0.5, 0.05, 0.86);
    Uw.addScaledVector(T, -Uw.dot(T)).normalize();
    const S = new V3().crossVectors(Uw, T).normalize();
    const L = 0.165 * earL, prof = [[0, 0.016, 0.002], [0.12, 0.03, 0.01], [0.3, 0.041, 0.018], [0.5, 0.044, 0.02], [0.68, 0.04, 0.017], [0.84, 0.029, 0.011], [0.95, 0.014, 0.005], [1, 0.002, 0]];
    tube(G, prof.map(([t, w, cup]) => ({ p: [base[0] + T.x * t * L, base[1] + T.y * t * L, base[2] + T.z * t * L], w: w * earL, up: 0.0045, dn: 0.0045, cup, wt: W1(b) })), { seg: 12, side: [S.x, S.y, S.z], tiles: 1, vs: 0.1, color: (p, n, t, sn, cs) => {
      let k = sn > 0 ? mixc(EAR_IN, c.ear, 0.25 + 0.55 * sstep(0.5, 0.95, Math.abs(cs))) : c.ear;   // inside pale, outside the coat
      if (sn > 0) k = mixc(k, mixc(EAR_IN, c.ear, 0.6), sstep(0.25, 0, Math.abs(cs)) * sstep(0.2, 0.5, t) * 0.4);
      return mixc(k, RIM, sstep(0.82, 0.97, Math.abs(cs)) * sstep(0.35, 0.8, t) * 0.9);   // the dark edge
    } });
  }

  // ---- the tail (modelled level, the bone hangs it): broad and flat, brown on top, white under and round the edges
  tube(G, [[0.9, -0.66, 0.03, 0.018], [0.9, -0.69, 0.05, 0.022], [0.893, -0.73, 0.06, 0.022], [0.88, -0.78, 0.062, 0.02], [0.865, -0.83, 0.052, 0.017], [0.852, -0.865, 0.032, 0.012], [0.846, -0.88, 0.006, 0.004]]
    .map(([y, z, w, h], i) => ({ p: [0, y, z], w, up: h, dn: h, wt: i ? W1('tail') : W2('hips', 'tail') })), { seg: 12, side: [1, 0, 0], tiles: 1, vs: 0.1, color: (p, n) => {
    const top = sstep(0.05, 0.5, n[1]) * sstep(0.85, 0.5, Math.abs(n[0]));
    return mixc(WHITE, mixc(lin(0x6e4c30), lin(0x2e2017), sstep(0.5, 0.85, Math.abs(n[0])) * 0.6), top);
  } });

  // ---- the legs: muscle up top, a bony knee (or hock), thin cannons, the fetlock, a dark split hoof
  for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
    const legCol = hind => (p, n) => {
      const inner = sstep(0.0, -0.6, n[0] * s);
      let k = mixc(c.leg, c.legIn, inner);
      // up where it meets the body it's the body's colour (lower flank outside, white inside)
      if (p[1] > 0.45) k = mixc(k, mixc(mixc(c.low, c.flank, sstep(0.62, 0.8, p[1])), hind ? WHITE : c.belly, inner * (hind ? 0.85 : 0.5)), sstep(0.45, 0.6, p[1]));
      if (p[1] < 0.3 && p[1] > 0.06) k = mixc(k, c.back, 0.3 * sstep(0.1, 0.7, n[2] * (hind ? 1 : 1)));   // darker down the front of the shins
      if (hind && p[1] > 0.37 && p[1] < 0.47) k = mixc(k, TARSAL, sstep(0.1, -0.5, n[0] * s) * sstep(0.2, -0.5, n[2]) * 0.9);   // the tarsal gland inside the hock
      return mixc(k, HOOF, sstep(0.046, 0.036, p[1]));
    };
    const fu = 'fu' + L, fl = 'fl' + L, fc = 'fc' + L, fp = 'fp' + L, hu = 'hu' + L, hl = 'hl' + L, hc = 'hc' + L, hp2 = 'hp' + L;
    const front = [
      [0.05, 0.88, 0.35, 0.004, 0.004, 0.004, W1('chest')], [0.06, 0.83, 0.35, 0.04, 0.06, 0.06, W1('chest')], [0.075, 0.72, 0.345, 0.045, 0.052, 0.07, W2('chest', fu, 0.6)], [0.09, 0.63, 0.335, 0.044, 0.05, 0.07, W2('chest', fu, 0.85)],
      [0.1, 0.56, 0.328, 0.042, 0.055, 0.062, W2(fu, fl, 0.5)], [0.11, 0.5, 0.326, 0.038, 0.05, 0.054, W1(fl)], [0.12, 0.44, 0.328, 0.032, 0.042, 0.042, W1(fl)], [0.12, 0.37, 0.332, 0.025, 0.03, 0.031, W1(fl)],
      [0.12, 0.315, 0.334, 0.028, 0.033, 0.035, W2(fl, fc)], [0.12, 0.27, 0.336, 0.022, 0.026, 0.028, W1(fc)], [0.12, 0.2, 0.34, 0.0165, 0.02, 0.022, W1(fc)],
      [0.12, 0.135, 0.343, 0.016, 0.019, 0.022, W1(fc)], [0.12, 0.098, 0.347, 0.02, 0.023, 0.028, W2(fc, fp)], [0.12, 0.068, 0.356, 0.017, 0.02, 0.021, W1(fp)],
      [0.12, 0.044, 0.366, 0.019, 0.023, 0.022, W1(fp)], [0.12, 0.018, 0.376, 0.023, 0.034, 0.026, W1(fp)], [0.12, 0.0, 0.379, 0.023, 0.036, 0.026, W1(fp)], [0.12, -0.002, 0.379, 0.004, 0.004, 0.004, W1(fp)],
    ];
    const hind = [
      [0.05, 0.92, -0.5, 0.004, 0.004, 0.004, W1('hips')], [0.06, 0.87, -0.5, 0.05, 0.08, 0.08, W1('hips')], [0.07, 0.77, -0.485, 0.06, 0.09, 0.09, W2('hips', hu, 0.5)], [0.085, 0.67, -0.46, 0.058, 0.085, 0.085, W1(hu)],
      [0.1, 0.59, -0.44, 0.05, 0.07, 0.08, W2(hu, hl, 0.4)], [0.112, 0.52, -0.47, 0.04, 0.05, 0.068, W1(hl)], [0.121, 0.458, -0.52, 0.03, 0.04, 0.05, W2(hl, hc, 0.4)],
      [0.12, 0.425, -0.555, 0.024, 0.032, 0.046, W1(hc)], [0.12, 0.375, -0.562, 0.021, 0.026, 0.034, W1(hc)], [0.12, 0.28, -0.55, 0.0175, 0.021, 0.024, W1(hc)],
      [0.12, 0.18, -0.535, 0.016, 0.019, 0.021, W1(hc)], [0.12, 0.112, -0.526, 0.0165, 0.019, 0.02, W1(hc)], [0.12, 0.09, -0.521, 0.02, 0.023, 0.026, W2(hc, hp2)],
      [0.12, 0.062, -0.511, 0.017, 0.02, 0.021, W1(hp2)], [0.12, 0.042, -0.502, 0.019, 0.023, 0.022, W1(hp2)], [0.12, 0.016, -0.494, 0.022, 0.032, 0.025, W1(hp2)],
      [0.12, 0.0, -0.491, 0.022, 0.034, 0.025, W1(hp2)], [0.12, -0.002, -0.491, 0.004, 0.004, 0.004, W1(hp2)],
    ];
    for (const [rows, h] of [[front, false], [hind, true]])
      tube(G, rows.map(([x, y, z, w, up, dn, wt]) => ({ p: [s * x, y, z], w, up, dn, wt })), { seg: 10, side: [1, 0, 0], tiles: 1, vs: 0.18, color: legCol(h) });
  }

  // ---- antlers: main beams sweeping up, out and back, then round and forward; tines standing up off the top
  if (antler) {
    const tinesPer = Math.max(2, Math.round(antler / 2) - 1), sz = antler >= 10 ? 1.08 : 0.96;
    const aC = (t, p) => mixc(mixc(lin(0x3e2e20), lin(0x7a6248), sstep(0, 0.45, t)), lin(0xe4d9c2), sstep(0.62, 1, t) * (0.85 + 0.15 * hash3(p[0] * 300, p[1] * 300, p[2] * 300)));
    const toBind = ([t, u, sd]) => hp(t, u, sd);
    for (const s of [1, -1]) {
      const ctl = [[0.1, 0.05, 0.03], [0.075, 0.075, 0.075], [0.065, 0.105, 0.13], [0.1, 0.14, 0.18], [0.16, 0.17, 0.205], [0.22, 0.19, 0.195], [0.27, 0.205, 0.16], [0.3, 0.21, 0.115], [0.315, 0.21, 0.08]]
        .map(([t, u, sd]) => [t, 0.05 + (u - 0.05) * sz, (0.03 + (sd - 0.03) * sz) * s]);
      const pts = spline(ctl.map(toBind), 16), rad = i => { const f = i / 15; return (0.019 - 0.013 * f) * sz + (i === 1 ? 0.007 : 0); };   // (a burr round the base)
      tube(G, pts.map((p, i) => ({ p, w: rad(i), up: rad(i), dn: rad(i), wt: W1('head') })).concat([{ p: pts[15].map((v, q) => v + (pts[15][q] - pts[14][q]) * 0.2), w: 0.001, up: 0.001, dn: 0.001, wt: W1('head') }]), { seg: 7, up: [0, 1, 0], tiles: 1, vs: 0.1, color: (p, n, t) => aC(t * 0.85, p) });
      // the tines: a brow tine low down, then G2, G3 (G4) off the top of the beam
      const at = [[3, 0.075, 0.3], [7, 0.2, 0.05], [10, 0.165, 0], [12, 0.1, -0.05]].slice(0, tinesPer);
      for (const [i, len, fwd] of at) {
        const b = pts[i], L = len * sz, up = hp(0, 1, 0), o = hp(0, 0, 0), U = [up[0] - o[0], up[1] - o[1], up[2] - o[2]];
        const dir = new V3(U[0] - s * 0.18, U[1], U[2]).normalize(), fw = new V3(...HA);
        dir.addScaledVector(fw, fwd).normalize();
        const tip = [b[0] + dir.x * L - s * 0.02 * L, b[1] + dir.y * L, b[2] + dir.z * L + 0.03 * L];
        const mid = [b[0] + dir.x * L * 0.5, b[1] + dir.y * L * 0.5, b[2] + dir.z * L * 0.5 - 0.06 * L];
        const tp = spline([b, mid, tip], 6), r0 = rad(i) * 0.75;
        tube(G, tp.map((p, k) => { const r = Math.max(0.0012, r0 * (1 - k / 5 * 0.85)); return { p, w: r, up: r, dn: r, wt: W1('head') }; }), { seg: 6, up: [0, 0, 1], tiles: 1, vs: 0.1, color: (p, n, t) => aC(0.35 + t * 0.65, p) });
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(G.C, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(G.UV, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(G.SI, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(G.SW, 4));
  geo.setIndex([...G.I, ...G.IE]); geo.addGroup(0, G.I.length, 0); geo.addGroup(G.I.length, G.IE.length, 1);
  geo.computeVertexNormals();
  const N = geo.attributes.normal;   // close the seams: the first and last vertex round each ring share a normal
  for (let i = 0; i < G.seams.length; i += 2) {
    const a = G.seams[i], b = G.seams[i + 1], x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  geo.boundingSphere = new THREE.Sphere(new V3(0, 0.6, 0), 1.7);
  LOD = 0;
  return geo;
}

// the parts you can hit: [bone, a, b, radius, zone], in the bind pose
const PARTS = [
  ['head', [0, 1.33, 0.66], [0, 1.225, 0.91], 0.066, 'head'],
  ['neck0', [0, 0.92, 0.47], [0, 1.08, 0.57], 0.11, 'neck'], ['neck1', [0, 1.08, 0.57], [0, 1.27, 0.645], 0.08, 'neck'],
  ['chest', [0, 0.79, 0.08], [0, 0.81, 0.38], 0.2, 'vitals'], ['hips', [0, 0.78, -0.24], [0, 0.78, 0.06], 0.2, 'gut'], ['hips', [0, 0.81, -0.62], [0, 0.8, -0.26], 0.18, 'ham'],
];
for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1; PARTS.push(
  ['fu' + L, [s * 0.12, 0.72, 0.345], [s * 0.12, 0.58, 0.322], 0.055, 'leg'], ['fl' + L, [s * 0.12, 0.58, 0.322], [s * 0.12, 0.3, 0.335], 0.035, 'leg'], ['fc' + L, [s * 0.12, 0.3, 0.335], [s * 0.12, 0.02, 0.37], 0.026, 'leg'],
  ['hu' + L, [s * 0.12, 0.76, -0.47], [s * 0.126, 0.56, -0.405], 0.085, 'ham'], ['hl' + L, [s * 0.126, 0.555, -0.405], [s * 0.12, 0.435, -0.55], 0.04, 'leg'], ['hc' + L, [s * 0.12, 0.43, -0.555], [s * 0.12, 0.02, -0.495], 0.026, 'leg']); }
const ZONE = { head: { mul: 4, drop: true }, neck: { mul: 3, drop: true }, vitals: { mul: 1.5, run: [2.2, 4.5], bleed: 3 }, gut: { mul: 1, run: [12, 20], bleed: 1 }, ham: { mul: 1.1, run: [7, 12], bleed: 2 }, leg: { mul: 0.6, run: [28, 40], bleed: 0.6, limp: true } };

// ------------------------------------------------------------------ ray against a capsule
const _a = new V3(), _b = new V3(), _m = new THREE.Matrix4(), _e = new V3(), _f = new V3(), _w = new V3();
function rayCapsule(o, d, L, a, b, r) {   // distance along the ray to the capsule, or -1
  _e.subVectors(b, a); _w.subVectors(o, a);
  const A = 1, B = d.dot(_e), C = _e.dot(_e), D = d.dot(_w), E = _e.dot(_w), den = A * C - B * B;
  let s, t;
  if (den < 1e-8) { s = 0; t = C > 0 ? E / C : 0; }
  else { s = (B * E - C * D) / den; t = (A * E - B * D) / den; }
  t = clamp(t); s = Math.max(0, (B * t - D) / A); if (s > L) return -1;
  _f.copy(o).addScaledVector(d, s).sub(_e.clone().multiplyScalar(t).add(a));
  const dist2 = _f.lengthSq();
  if (dist2 > r * r) return -1;
  return Math.max(0, s - Math.sqrt(r * r - dist2));
}

// ------------------------------------------------------------------ the herd
const KINDS = { doe: { scale: 1, hp: 6.5 }, buck: { scale: 1.12, hp: 8 }, fawn: { scale: 0.64, hp: 3 } };
export class Herd {
  // spec: { deer: [{ kind, at: [x, z], band, points? }], pois: [{ x, z, r, pull, kind }], board: { x, y, z, ry, w, h } }
  constructor(spec) { this.spec = spec; this.deer = []; this.ctx = null; this.kills = 0; this.bucks = 0; this.does = 0; this.log = []; this.best = +(localStorage.getItem('goreLabDeerBest') || 0); }

  build(k) {
    this.k = k; this.half = k.half; this.deer = [];
    const hair = hairTex();
    // the coat: lit by the map's sun and sky like everything else that moves, then shaded by the baked light where it stands (see _light)
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: hair.map, normalMap: hair.nrm, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.92, metalness: 0 });
    this.eyeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0 });
    const base = { doe: buildGeo('doe'), fawn: buildGeo('fawn', 0, 7) }, far = { doe: buildGeo('doe', 0, 1, 1), fawn: buildGeo('fawn', 0, 7, 1) };
    this.spec.deer.forEach((s, i) => {
      const geo = s.kind === 'buck' ? buildGeo('buck', s.points ?? 8, i) : base[s.kind];
      const d = this._make(s, geo, i);
      d.far = s.kind === 'buck' ? buildGeo('buck', s.points ?? 8, i, 1) : far[s.kind];   // (the far-off version: a third of the triangles)
      this.deer.push(d);
    });
    // soft shadows under them: one instanced draw
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, 'rgba(0,0,0,.55)'); q.addColorStop(0.55, 'rgba(0,0,0,.3)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-PI / 2);
    this.shadows = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), this.deer.length);
    this.shadows.name = 'deer:shadows'; this.shadows.frustumCulled = false; this.shadows.renderOrder = 1; k.group.add(this.shadows);
    if (this.spec.board) this._board(k, this.spec.board);
    this.reset();
  }
  _make(s, geo, i) {
    const own = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) own.setAttribute(n, geo.attributes[n]);
    own.setAttribute('color', geo.attributes.color.clone()); own.setIndex(geo.index); own.boundingSphere = geo.boundingSphere;
    for (const g of geo.groups) own.addGroup(g.start, g.count, g.materialIndex);
    const mats = [this.mat.clone(), this.eyeMat.clone()];   // (its own copies, to be tinted by the light where it stands)
    const mesh = new THREE.SkinnedMesh(own, mats); mesh.name = 'deer:' + s.kind;
    const bones = BONE_DEFS.map(([n, , p]) => { const b = new THREE.Bone(); b.name = n; b.position.set(...p); return b; });
    BONE_DEFS.forEach(([, par], j) => { if (par >= 0) { bones[par].add(bones[j]); bones[j].position.sub(new V3(...BONE_DEFS[par][2])); } });
    mesh.add(bones[0]); mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    const B = Object.fromEntries(bones.map(b => [b.name, b]));
    const legs = ['L', 'R'].flatMap((L, si) => [{ u: B['fu' + L], l: B['fl' + L], c: B['fc' + L], p: B['fp' + L], front: true, s: si ? -1 : 1 }, { u: B['hu' + L], l: B['hl' + L], c: B['hc' + L], p: B['hp' + L], front: false, s: si ? -1 : 1 }]);
    const bindInv = mesh.skeleton.boneInverses, bindM = bindInv.map(m => m.clone().invert());
    this.k.group.add(mesh);
    const kd = KINDS[s.kind];
    return { i, spec: s, kind: s.kind, mesh, full: own, B, bones, legs, bindInv, bindM, scale: kd.scale * (s.kind === 'fawn' ? 1 : rnd(0.95, 1.05)), base: Float32Array.from(own.attributes.color.array), points: s.kind === 'buck' ? (s.points ?? 8) : 0 };
  }

  attach(ctx) { this.ctx = { ...this.ctx, ...ctx }; }
  clean() { for (const d of this.deer) { d.full.dispose(); d.far.dispose(); } }   // [mem] (near and far: the map only knows about the one it's showing)

  reset() {
    this.kills = 0; this.bucks = 0; this.does = 0; this.log = []; this.nervous = 0; this.lastHead = null; this.pSpeed = 0; this.clock = 0;
    const bands = {};
    for (const d of this.deer) {
      const s = d.spec;
      Object.assign(d, { x: s.at[0], z: s.at[1], h: rnd(-PI, PI), v: 0, vt: 0, phase: Math.random(), st: 'graze', tt: rnd(3, 14), g: 1, al: 0, run: 0, tail: 0, look: 0, lookT: 0,
        hp: KINDS[d.kind].hp, wounds: [], bleed: 0, trail: 0, dieIn: 0, dieT: 0, side: 1, kick: 0, limp: -1, alive: true, visible: true, target: null, steer: 0, stepT: rnd(2, 6),
        earT: [rnd(1, 4), rnd(1, 4)], earA: [0, 0], swish: 0, stamp: 0, scared: 0, band: s.band ?? 0, mom: null, pool: 0, react: 0, gait: 0, lastStep: [0, 0, 0, 0], hearT: 0, snortT: 0, brushT: 0, fallen: false });
      d.mesh.visible = true; d.mesh.scale.setScalar(d.scale);
      d.full.attributes.color.array.set(d.base); d.full.attributes.color.needsUpdate = true;
      d.B.root.position.set(0, 0, 0); d.B.root.rotation.set(0, 0, 0); d.B.head.scale.setScalar(d.kind === 'fawn' ? 1.14 : 1);
      (bands[d.band] ??= []).push(d);
    }
    for (const d of this.deer) if (d.kind === 'fawn') d.mom = this.deer.find(m => m.band === d.band && m.kind === 'doe') ?? null;
    this.pelts = 0; this.onReset?.();   // (pelt.js: the hides go too)
    this.bands = bands;
    for (const b of Object.values(bands)) this._pickPoi(b);
    for (const d of this.deer) { d.target = null; this._pose(d, 0.016, 0); }
    this._drawBoard();
  }

  // ------------------------------------------------ where they like to be
  _pickPoi(band, avoid) {
    const P = this.spec.pois, tot = P.reduce((s, p) => s + (p === avoid ? 0 : p.pull ?? 1), 0);
    let r = Math.random() * tot, poi = P[0];
    for (const p of P) { if (p === avoid) continue; r -= p.pull ?? 1; if (r <= 0) { poi = p; break; } }
    for (const d of band) { d.poi = poi; for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, rr = (0.35 + 0.65 * Math.sqrt(Math.random())) * (poi.r ?? 2.5); d.goal = [poi.x + Math.cos(a) * rr, poi.z + Math.sin(a) * rr]; if (!this._blocked(d.goal[0], d.goal[1], 0.5)) break; } }
    return poi;
  }
  _boxes() {
    const W = this.ctx?.world;
    if (!W) return [];
    if (this._bx && this._bxN === W.boxes.length && this._bxT > this.clock - 3) return this._bx;
    this._bxN = W.boxes.length; this._bxT = this.clock;
    return this._bx = W.boxes.filter(b => b.min.y < 1.1 && b.max.y > 0.25).map(b => [b.min.x, b.min.z, b.max.x, b.max.z]);
  }
  _blocked(x, z, r) {
    for (const b of this._boxes()) if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return true;
    return !!this.spec.water?.(x, z);   // (the pond: walls round it, nothing inside)
  }

  // ------------------------------------------------ alarms
  noise(p, loud = 0.6) {
    if (!this.deer.length) return;
    for (const d of this.deer) {
      if (!d.alive || d.st === 'hide' || d.st === 'wounded') continue;
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      if (loud >= 0.5 || dist < 18 * loud + 4) this._flee(d, p, rnd(0.05, 0.5));
      else if (d.st !== 'flee') this._alert(d, p);
    }
  }
  _alert(d, p) {
    if (d.st === 'flee' || d.st === 'hide' || !d.alive) return;
    if (d.st !== 'alert') { d.prev = d.st === 'return' ? 'return' : 'walk'; d.st = 'alert'; d.tt = rnd(3, 6); d.calm = 0; d.stamp = Math.random() < 0.5 ? 0.6 : 0; }
    d.threat = [p.x, p.z];
    if (Math.random() < 0.25 && d.snortT <= 0) { this._snd('snort', d, 0.9); d.snortT = 4; }
  }
  _flee(d, p, delay = 0) {
    if (!d.alive || d.st === 'wounded' || d.st === 'hide') return;
    if (d.st !== 'flee') {
      d.st = 'flee'; d.fleeDelay = delay; d.tt = 0; this.nervous = Math.min(3, this.nervous + 0.34);
      if (d.snortT <= 0 && Math.random() < 0.6) { this._snd('snort', d, 1); d.snortT = 5; }
    }
    // away from the trouble, bent a little so a band spreads, and towards the nearest bit of forest
    let a = Math.atan2(d.x - p.x, d.z - p.z) + rnd(-0.45, 0.45);
    if (d.mom && d.mom.st === 'flee' && d.mom.fleeA !== undefined) a = d.mom.fleeA + rnd(-0.2, 0.2);
    d.fleeA = a; d.threat = [p.x, p.z];
  }
  _spread(d, p) {   // one has seen you and bolts: the rest go with it
    for (const o of this.deer) if (o !== d && o.alive && o.st !== 'hide' && o.st !== 'flee' && o.st !== 'wounded' && Math.hypot(o.x - d.x, o.z - d.z) < 35) this._flee(o, p, rnd(0.2, 0.8));
  }

  // ------------------------------------------------ the frame
  tick(dt) {
    if (!this.deer.length) return;
    dt = Math.min(dt, 0.05); this.clock += dt;
    const head = this.ctx?.head?.();
    if (head) {
      if (this.lastHead) { const sp = Math.hypot(head.x - this.lastHead.x, head.z - this.lastHead.z) / Math.max(dt, 1e-3); this.pSpeed = near(this.pSpeed, Math.min(sp, 8), dt * 4); }
      (this.lastHead ??= new V3()).copy(head);
    }
    let si = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new V3(), P = new V3();
    for (const d of this.deer) {
      this._think(d, dt, head);
      this._move(d, dt);
      if (d.visible) this._pose(d, dt, this.clock);
      d.mesh.visible = d.visible;
      if (d.visible) { d.mesh.position.set(d.x, 0, d.z); d.mesh.rotation.set(0, d.h, 0); d.mesh.updateMatrixWorld(true); }
      if (d.visible && (d.ltT = (d.ltT ?? 0) - dt) <= 0) { d.ltT = 0.4 + Math.random() * 0.2; this._light(d); }
      if (d.visible && head) { const dd = Math.hypot(d.x - head.x, d.z - head.z), want = dd > (d.mesh.geometry === d.far ? 16 : 18.5) ? d.far : d.full; if (d.mesh.geometry !== want) d.mesh.geometry = want; }
      this._bleed(d, dt);
      // the shadow
      if (d.visible) {
        const lying = clamp(d.dieT / 0.8) * (d.alive ? 0 : 1), off = -0.75 * d.side * lying * d.scale;
        P.set(d.x + Math.cos(d.h) * off, 0.012, d.z - Math.sin(d.h) * off);
        Q.setFromAxisAngle(_up, d.h); S.set((0.62 + lying * 0.35) * d.scale, 1, 1.45 * d.scale);
      } else S.set(0, 0, 0);
      M.compose(P, Q, S); this.shadows.setMatrixAt(si++, M);
    }
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  _think(d, dt, head) {
    d.snortT -= dt; d.tt -= dt; d.brushT -= dt;
    if (!d.alive) return;
    const sees = head && d.visible && d.st !== 'flee' && d.st !== 'wounded';
    if (sees) {
      d.hearT -= dt;
      if (d.hearT <= 0) {
        d.hearT = 0.2 + Math.random() * 0.15;
        const dx = head.x - d.x, dz = head.z - d.z, dist = Math.hypot(dx, dz), up = head.y > 3.0;
        const facing = Math.cos(wrapA(Math.atan2(dx, dz) - d.h)) > -0.35 || d.st === 'alert';
        const moving = this.pSpeed > 0.9, n = 1 + this.nervous * 0.25;
        let range = (up ? (moving ? 7 : 3.5) : moving ? 17 : 9) * n * (facing ? 1 : 0.55);
        if (d.st === 'graze' && d.g > 0.7) range *= 0.75;   // head down in the grass
        if (dist < range * 0.42 || (d.st === 'alert' && moving && dist < range * 0.8 && d.calm < 0)) { this._flee(d, head); this._spread(d, head); }
        else if (dist < range) { this._alert(d, head); if (moving) d.calm = -1; }
        else if (d.st === 'alert') d.calm = (d.calm ?? 0) + 0.25;
      }
    }
    switch (d.st) {
      case 'graze': {
        d.vt = 0;
        d.stepT -= dt;
        if (d.stepT <= 0) { d.stepT = rnd(3, 8); const a = d.h + rnd(-0.8, 0.8); d.step = [d.x + Math.sin(a) * rnd(0.5, 1.4), d.z + Math.cos(a) * rnd(0.5, 1.4)]; }
        if (d.step) { const L = Math.hypot(d.step[0] - d.x, d.step[1] - d.z); if (L > 0.2) { d.vt = 0.45; d.target = d.step; } else d.step = null; }
        if (d.kind === 'fawn' && d.mom && Math.hypot(d.mom.x - d.x, d.mom.z - d.z) > 4) { d.st = 'walk'; break; }
        if (d.tt <= 0) {
          const band = this.bands[d.band].filter(o => o.alive && (o.st === 'graze' || o.st === 'walk'));
          this._pickPoi(band, d.poi); for (const o of band) { o.st = 'walk'; o.tt = rnd(25, 40); o.step = null; }
        }
        break;
      }
      case 'walk': case 'return': {
        let goal = d.goal;
        if (d.kind === 'fawn' && d.mom?.alive && d.mom.visible) goal = [d.mom.x - Math.sin(d.mom.h) * 1.2 + 0.5, d.mom.z - Math.cos(d.mom.h) * 1.2];
        d.target = goal;
        const L = goal ? Math.hypot(goal[0] - d.x, goal[1] - d.z) : 0;
        d.vt = d.st === 'return' ? 1.0 : d.kind === 'fawn' ? (L > 3 ? 1.6 : 0.8) : 0.85;
        if (d.st === 'return' && Math.random() < dt / 7) { this._alert(d, { x: d.x + Math.sin(d.h) * 10, z: d.z + Math.cos(d.h) * 10 }); d.tt = rnd(1.5, 3); break; }
        if (!goal || L < 1.0 || d.tt <= 0) { d.st = 'graze'; d.tt = rnd(10, 26); d.target = null; d.step = null; }
        break;
      }
      case 'alert': {
        d.vt = 0; d.target = null;
        const th = d.threat; if (th) d.lookAt = Math.atan2(th[0] - d.x, th[1] - d.z);
        if (d.tt <= 0 && (d.calm ?? 0) >= 0) { d.st = d.prev === 'return' ? 'return' : 'graze'; d.tt = rnd(6, 14); d.lookAt = null; }
        break;
      }
      case 'flee': {
        if (d.fleeDelay > 0) { d.fleeDelay -= dt; d.vt = 0; d.lookAt = d.threat ? Math.atan2(d.threat[0] - d.x, d.threat[1] - d.z) : null; break; }
        d.lookAt = null;
        d.vt = d.kind === 'fawn' ? 8 : d.limp >= 0 ? 5 : 10.5;
        d.target = [d.x + Math.sin(d.fleeA) * 30, d.z + Math.cos(d.fleeA) * 30];
        // out past the treeline: gone for a while
        if (Math.abs(d.x) > this.half + 7 || Math.abs(d.z) > this.half + 7) { d.st = 'hide'; d.visible = false; d.tt = rnd(22, 40) + this.nervous * 8; d.v = 0; }
        break;
      }
      case 'hide': {
        if (d.tt > 0) break;
        // the band comes back together, from the side furthest from you
        const band = this.bands[d.band];
        if (band.some(o => o.alive && o.st === 'hide' && o.tt > 0)) break;
        let best = null, bd = -1;
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * TAU, e = this.half + 9, x = clamp(Math.cos(a) * e * 1.5, -e, e), z = clamp(Math.sin(a) * e * 1.5, -e, e);
          const dd = head ? Math.hypot(x - head.x, z - head.z) : 0; if (dd > bd) { bd = dd; best = [x, z]; }
        }
        this._pickPoi(band.filter(o => o.alive));
        band.forEach((o, j) => { if (!o.alive || o.st !== 'hide') return; o.st = 'return'; o.visible = true; o.x = best[0] + j * 1.4 * Math.cos(j); o.z = best[1] + j * 1.4 * Math.sin(j); o.h = Math.atan2(-o.x, -o.z); o.tt = 60; o.g = 0; o.v = 0; });
        break;
      }
      case 'wounded': {
        d.dieIn -= dt;
        const fade = clamp(d.dieIn / 1.6);
        d.vt = (d.limp >= 0 ? 4.2 : 9.5) * (d.wounded0 ? 1 : 0.75) * (0.25 + 0.75 * fade);
        if (!d.target || Math.hypot(d.target[0] - d.x, d.target[1] - d.z) < 2) d.target = this._runTo(d);
        if (d.dieIn <= 0) this._drop(d, false);
        break;
      }
    }
  }
  // a wounded deer runs for cover but stays in the map, so you can follow the blood
  _runTo(d) {
    const H = this.half - 3, a = (d.fleeA ?? d.h) + rnd(-0.7, 0.7), L = rnd(14, 26);
    return [clamp(d.x + Math.sin(a) * L, -H, H), clamp(d.z + Math.cos(a) * L, -H, H)];
  }

  _move(d, dt) {
    if (!d.alive || !d.visible) { d.v = near(d.v, 0, dt * 6); return; }
    const acc = d.vt > d.v ? (d.vt > 4 ? 6 : 3) : 8;
    d.v = near(d.v, d.vt, dt * acc * 0.35);
    let want = d.h;
    if (d.target) want = Math.atan2(d.target[0] - d.x, d.target[1] - d.z);
    else if (d.lookAt !== null && d.lookAt !== undefined && d.st === 'alert') want = Math.abs(wrapA(d.lookAt - d.h)) > 1.2 ? d.lookAt : d.h;
    // steer round trunks, the shack, the truck, the pond
    d.steerT = (d.steerT ?? 0) - dt;
    if (d.v > 0.15 && d.steerT <= 0) {
      d.steerT = 0.12;
      const look = 0.9 + d.v * 0.45; d.steer = 0;
      for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) {
        const a = want + off;
        if (!this._blocked(d.x + Math.sin(a) * look, d.z + Math.cos(a) * look, 0.35) && !this._blocked(d.x + Math.sin(a) * look * 0.6, d.z + Math.cos(a) * look * 0.6, 0.35) && !this._blocked(d.x + Math.sin(a) * look * 0.3, d.z + Math.cos(a) * look * 0.3, 0.35)) { d.steer = off; break; }
      }
    }
    want += d.steer;
    const turn = (d.v > 3 ? 3.2 : 1.6) * dt, dh = wrapA(want - d.h);
    d.h = wrapA(d.h + clamp(dh, -turn, turn));
    if (d.v < 0.02) return;
    const nx = d.x + Math.sin(d.h) * d.v * dt, nz = d.z + Math.cos(d.h) * d.v * dt;
    if (!this._blocked(nx, nz, 0.25)) { d.x = nx; d.z = nz; }
    else if (!this._blocked(nx, d.z, 0.25)) d.x = nx;
    else if (!this._blocked(d.x, nz, 0.25)) d.z = nz;
    else d.v *= 0.5;
    // stuck against something: try another way
    d.stuckT = (d.stuckT ?? 0) + dt;
    if (d.stuckT > 1.5) {
      const moved = Math.hypot(d.x - (d.sx ?? d.x), d.z - (d.sz ?? d.z));
      if (d.vt > 0.3 && moved < d.vt * 0.35) { if (d.st === 'flee' || d.st === 'wounded') { d.fleeA = (d.fleeA ?? d.h) + (Math.random() < 0.5 ? 1 : -1) * rnd(0.9, 1.8); d.target = null; } else if (d.st === 'walk' || d.st === 'return') d.goal = null; }
      d.stuckT = 0; d.sx = d.x; d.sz = d.z;
    }
    // the band keeps its spacing
    for (const o of this.deer) if (o !== d && o.alive && o.visible) {
      const dx = d.x - o.x, dz = d.z - o.z, l = Math.hypot(dx, dz);
      if (l > 1e-3 && l < 1.1) { d.x += dx / l * (1.1 - l) * 0.5 * Math.min(1, dt * 6); d.z += dz / l * (1.1 - l) * 0.5 * Math.min(1, dt * 6); }
    }
    // crashing through the brush at the edge of the woods
    if (d.v > 4 && d.brushT <= 0) {
      const e = Math.max(Math.abs(d.x), Math.abs(d.z));
      if (e > this.half - 7 || Math.random() < 0.15) { this._snd('brush', d, Math.min(1, d.v / 9)); d.brushT = rnd(0.25, 0.6); }
    }
  }

  // ------------------------------------------------ the body: gaits, head, ears, tail, falling down
  _pose(d, dt, t) {
    const B = d.B, v = d.v;
    // gait: 0 walk, 1 trot, 2 bound; the stride length grows with speed
    const gait = v < 1.7 ? 0 : v < 4.2 ? 1 : 2;
    const freq = gait === 0 ? 0.15 + v * 0.95 : gait === 1 ? 1.1 + v * 0.22 : 2.0 + v * 0.06;
    const lame = d.limp >= 0 ? 0.85 : 1;
    if (d.alive) d.phase = (d.phase + dt * freq * (v > 0.03 ? 1 : 0) * lame) % 1;
    const OFF = [[0.25, 0, 0.75, 0.5], [0, 0.5, 0.5, 0], [0.52, 0.02, 0.58, 0.08]][gait];   // [front L, hind L, front R, hind R]
    const beta = [0.64, 0.5, 0.36][gait], amp = Math.min([0.36, 0.48, 0.72][gait], 0.12 + v * [0.3, 0.14, 0.07][gait]) * (v > 0.03 ? 1 : 0);
    const moving = amp > 0.02;
    // how much the head is down to the grass, up and staring, or out in front at a run
    const grazeT = d.alive && d.st === 'graze' && !d.step ? 1 : d.alive && d.st === 'graze' ? 0.65 : 0;
    d.g = near(d.g, grazeT, dt * 2.2);
    d.al = near(d.al, d.alive && (d.st === 'alert' || (d.st === 'flee' && d.fleeDelay > 0)) ? 1 : d.st === 'return' ? 0.35 : 0, dt * 5);
    d.run = near(d.run, sstep(3, 8, v), dt * 4);
    d.tail = near(d.tail, d.st === 'flee' ? 1 : d.st === 'wounded' ? -1 : d.al > 0.5 ? 0.25 : 0, dt * 6);
    for (let i = 0; i < 4; i++) {
      const L = d.legs[i], phi = (d.phase + OFF[i]) % 1;
      let sw, up;
      if (phi < beta) { sw = 1 - 2 * phi / beta; up = 0; }
      else { const s = (phi - beta) / (1 - beta), e = s * s * (3 - 2 * s); sw = -1 + 2 * e; up = Math.sin(PI * s); }
      let a = amp * sw, k = moving ? up : 0;
      if (d.limp === i) { a *= 0.4; k *= 0.4; }
      if (moving && d.alive && phi >= beta && (d.lastStep[i] ?? 0) < beta) { /* lifting */ }
      if (moving && d.alive && phi < beta && (d.lastStep[i] ?? 1) >= beta) this._footfall(d, i, gait);
      d.lastStep[i] = phi;
      // stamping a front hoof when it's alarmed
      if (L.front && d.stamp > 0 && i === 0 && !moving) { d.stamp -= dt; k = Math.max(0, Math.sin(d.stamp * 10)) * 0.9; if (d.stamp <= 0 && Math.random() < 0.5) d.stamp = 0; if (Math.sin(d.stamp * 10) > 0.98) this._snd('hoof', d, 0.6); }
      if (L.front) {
        L.u.rotation.x = -a * 0.85 - k * 0.35 * (gait === 2 ? 1.4 : 1);
        L.l.rotation.x = -k * 0.25;
        L.c.rotation.x = k * (gait === 2 ? 1.9 : 1.45);
        L.p.rotation.x = k * 0.55 + (phi < beta && moving ? -sw * 0.12 : 0);
      } else {
        L.u.rotation.x = -a * 0.8 - k * 0.25;
        L.l.rotation.x = k * 0.55;
        L.c.rotation.x = -k * (gait === 2 ? 1.15 : 0.9);
        L.p.rotation.x = k * 0.6;
      }
      L.u.rotation.z = 0;
    }
    // body: a bob at the walk, a rock and leap at the bound
    const ph = d.phase * TAU;
    let bob = gait === 2 ? Math.max(0, Math.sin(ph * 1 + 0.6)) * 0.13 * d.run : gait === 1 ? Math.abs(Math.sin(ph * 2)) * 0.025 : Math.sin(ph * 2) * 0.008 * (moving ? 1 : 0);
    B.root.position.set(0, bob, 0); B.root.rotation.set(0, 0, 0);
    B.hips.rotation.set(gait === 2 ? Math.sin(ph + 0.4) * 0.13 * d.run : 0, 0, moving && gait === 0 ? Math.sin(ph * TAU / TAU * 1) * 0.02 : 0);
    B.chest.rotation.set(gait === 2 ? -Math.sin(ph + 0.4) * 0.08 * d.run : 0, 0, 0);
    if (d.react > 0) { d.react -= dt; B.hips.rotation.x -= Math.sin(clamp(1 - d.react / 0.45) * PI) * 0.35; }   // the jump of a hit deer
    // head and neck
    const chew = d.g > 0.8 ? Math.sin(t * 7 + d.i) * 0.04 : 0;
    d.lookT -= dt; if (d.lookT <= 0) { d.lookT = rnd(1.5, 5); d.lookWant = d.al > 0.3 ? 0 : rnd(-0.6, 0.6) * (d.g < 0.5 ? 1 : 0.3); }
    let look = d.lookWant ?? 0;
    if (d.lookAt !== null && d.lookAt !== undefined && d.al > 0.2) look = clamp(wrapA(d.lookAt - d.h), -1.1, 1.1);
    d.look = near(d.look, look, dt * 4);
    const walkNod = moving && gait === 0 ? Math.sin(ph * 2) * 0.06 : 0;
    B.neck0.rotation.set(-0.05 + d.g * 1.0 + d.run * 0.55 - d.al * 0.3 + walkNod, d.look * 0.45, 0);
    B.neck1.rotation.set(d.g * 0.45 + d.run * 0.1 - d.al * 0.15, d.look * 0.55, 0);
    B.head.rotation.set(d.g * 0.55 - d.run * 0.35 + d.al * 0.12 + chew, 0, 0);
    // ears: flicks now and then; forward and stiff when alarmed; laid back at a run
    for (let e = 0; e < 2; e++) {
      d.earT[e] -= dt;
      if (d.earT[e] <= 0) { d.earT[e] = rnd(1.2, 5); d.earA[e] = 1; }
      d.earA[e] = Math.max(0, d.earA[e] - dt * 5);
      const s = e ? -1 : 1, fl = Math.sin(d.earA[e] * PI * 3) * 0.35 * d.earA[e];
      const ear = e ? B.earR : B.earL;
      ear.rotation.set(-0.35 * d.al + 0.5 * d.run + fl, s * (0.2 - 0.25 * d.al) + s * d.look * 0.2, s * (-0.15 + 0.5 * d.run) + fl * s * 0.5);
    }
    // tail: hangs and swishes; flagged up when it runs, clamped down when it's hit
    d.swish -= dt; if (d.swish <= 0) d.swish = rnd(2, 7);
    const sw2 = d.swish < 0.6 ? Math.sin(d.swish * 18) * 0.5 : 0;
    B.tail.rotation.set(-1.15 + d.tail * (d.tail > 0 ? 1.95 : 0.35) + d.al * 0.25, sw2, 0);
    if (!d.alive) this._deathPose(d, dt, t);
  }

  _deathPose(d, dt, t) {
    const B = d.B, s = d.side, T = d.dieT, fast = d.instant;
    const p = sstep(0, fast ? 0.18 : 0.45, T), q = sstep(fast ? 0.1 : 0.3, fast ? 0.65 : 1.0, T);
    if (!d.fallen && q > 0.85) { d.fallen = true; this._snd('fall', d, 1); }
    B.root.position.set(0, mix(mix(0, -0.3, p), 0.06, q), 0);
    B.root.rotation.set(0, 0, s * 1.42 * q);
    B.hips.rotation.set(0, 0, 0); B.chest.rotation.set(0, 0, 0);
    const kick = T > 0.8 && T < 7 ? Math.exp(-(T - 0.8) * 0.7) * d.kick : 0;
    d.legs.forEach((L, i) => {
      const kk = kick * Math.sin(T * (9 + i * 1.7) + i * 2) * (L.front ? 0.5 : 0.8);
      const fold = p * (1 - q);
      if (L.front) { L.u.rotation.x = -0.2 * fold + 0.25 * q + kk * 0.6; L.l.rotation.x = 0; L.c.rotation.x = 1.6 * fold + 0.35 * q + kk; L.p.rotation.x = 0.3 * q; }
      else { L.u.rotation.x = 0.3 * fold - 0.2 * q + kk * 0.7; L.l.rotation.x = 0.7 * fold + 0.15 * q; L.c.rotation.x = -1.0 * fold - 0.25 * q + kk; L.p.rotation.x = 0.3 * q; }
      L.u.rotation.z = (L.s === s ? -0.05 : 0.15) * q * s;
    });
    const loll = mix(0, 1, q);
    B.neck0.rotation.set(0.35 * p + 0.15 * loll, 0, s * 0.2 * loll);   // (the neck and head sink to the ground)
    B.neck1.rotation.set(0.1 + 0.2 * loll, 0, s * 0.1 * loll);
    B.head.rotation.set(0.2 * loll + (T < 2.5 && !fast ? Math.sin(T * 6) * 0.08 * (2.5 - T) : 0), 0, -s * 0.08 * loll);
    B.earL.rotation.set(0.4, 0.1, 0.5); B.earR.rotation.set(0.4, -0.1, -0.5);
    B.tail.rotation.set(-0.7, 0, 0);
    d.dieT += dt;
  }

  // ------------------------------------------------ sounds
  _snd(kind, d, vol = 1) {
    const sfx = this.ctx?.sfx; if (!sfx) return;
    const head = this.lastHead, p = { x: d.x, y: 0.6, z: d.z };
    if (head && Math.hypot(p.x - head.x, p.z - head.z) > 60) return;
    try {
      if (kind === 'hoof') sfx.deerHoof?.(p, vol);
      else if (kind === 'brush') sfx.deerBrush?.(p, vol);
      else if (kind === 'snort') { if (d.kind === 'fawn') sfx.deerBleat?.(p, vol); else sfx.deerSnort?.(p, vol); }
      else if (kind === 'fall') sfx.deerFall?.(p, vol);
    } catch (e) { /* sound is optional */ }
  }
  _footfall(d, i, gait) {
    const head = this.lastHead; if (!head) return;
    const dist = Math.hypot(d.x - head.x, d.z - head.z);
    if (gait === 0 && dist > 14) return;
    if (gait === 2 && (i === 2 || i === 3)) return;   // (a bound lands in pairs: one sound for each)
    this._snd('hoof', d, gait === 2 ? 1 : gait === 1 ? 0.6 : 0.3);
  }

  // ------------------------------------------------ shooting them
  _world(d) {   // the hit capsules where they are now
    const out = [], s = d.scale;
    for (const [b, a, bb, r, zone] of PARTS) {
      const j = BI[b]; _m.multiplyMatrices(d.bones[j].matrixWorld, d.bindInv[j]);
      out.push([new V3(...a).applyMatrix4(_m), new V3(...bb).applyMatrix4(_m), r * s, zone, j]);
    }
    return out;
  }
  ray(o, dir, L, take) {
    for (const d of this.deer) {
      if (!d.visible) continue;
      const c = _a.set(d.x, 0.7 * d.scale, d.z);
      _b.copy(c).sub(o); const along = _b.dot(dir);
      if (along < -1.5 || along > L + 1.5) continue;
      if (_b.lengthSq() - along * along > 2.2 * 2.2 * d.scale * d.scale) continue;
      let best = 1e9, zone = null, bone = 0;
      for (const [a, b, r, z, j] of this._world(d)) { const t = rayCapsule(o, dir, L, a, b, r); if (t >= 0 && t < best) { best = t; zone = z; bone = j; } }
      if (zone) take(best, 'deer', { herd: this, deer: d, zone, dbone: bone });
    }
  }
  // a knife, machete, katana or axe (or a bat): the blade from a to tip, and the way the tip just came,
  // against the same capsules a bullet hits. o: { stab, speed, dmg, blunt, dir }. What it hit, or null.
  blade(a, tip, prev, vel, o = {}) {
    if (!o.stab && !(o.speed > 2.8)) return null;
    const now = performance.now() / 1000;
    for (const d of this.deer) {
      if (!d.visible || now < (d.cutCd ?? 0) || Math.hypot(d.x - tip.x, d.z - tip.z) > 2.6 * d.scale) continue;
      let best = 1e9, zone = null, bone = 0;
      for (const [pa, pb, r, z, j] of this._world(d)) {
        const rr = (r + 0.03) ** 2;
        let q = segSeg(a, tip, pa, pb), at = _w.copy(a).lerp(tip, segSeg.s);
        if (q > rr && !o.stab) { q = segSeg(prev, tip, pa, pb); at = _w.copy(prev).lerp(tip, segSeg.s); }
        if (q < rr && q < best) { best = q; zone = z; bone = j; _f.copy(at); }
      }
      if (!zone) continue;
      d.cutCd = now + 0.3;
      const at = _f.clone(), dir = (o.stab ? _e.copy(o.dir) : _e.copy(vel)).normalize().clone();
      this.hit({ deer: d, zone, dbone: bone }, at, dir, { dmg: (o.dmg ?? 2) * (o.stab ? 1.6 : 1), melee: true, stab: !!o.stab, blunt: !!o.blunt });
      return { deer: d, zone, at, stab: !!o.stab };
    }
    return null;
  }
  hit(r, p, dir, def = {}) {
    // (a blade to the head or neck only drops it outright if it goes in, or it's a heavy one; otherwise it bleeds out fast)
    if (def.melee && (r.zone === 'head' || r.zone === 'neck') && !def.stab && (def.dmg ?? 1) < 4) r = { ...r, zone: 'vitals' };
    if (def.blunt && r.zone === 'neck') r = { ...r, zone: 'vitals' };
    const d = r.deer, Z = ZONE[r.zone] ?? ZONE.gut, dmg = (def.dmg ?? 1) * Z.mul, gore = this.ctx?.gore, big = !!def.gib || (def.dmg ?? 1) >= 3;
    if (gore) {
      if (def.melee) {   // (a cut: blood off the blade's path, and a pumping run out of the wound)
        gore.spray(p, dir, def.blunt ? 5 : big ? 18 : 12, 4, 0.6);
        if (!def.blunt) gore.jet(p, _e.set(0, 0.3, 0).add(dir).normalize(), big ? 8 : 5, 3, 0.4);
      } else {
      gore.spray(p, _e.copy(dir).negate(), 4, 2, 0.6);
      const ex = _f.copy(p).addScaledVector(dir, r.zone === 'head' || r.zone === 'leg' || r.zone === 'neck' ? 0.12 : 0.36 * d.scale);
      gore.spray(ex, dir, big ? 16 : 8, big ? 7 : 5, 0.35);
      gore.jet(ex, dir, big ? 10 : 4, 4.5, 0.2);
      }
      if (r.zone === 'head' && (def.dmg ?? 1) >= 3) gore.gibs?.(p, 4, undefined, 0.8);
    }
    this._paint(d, r.dbone, p, dir, big, r.zone, !!def.melee);
    if (!d.alive) { d.kick = Math.max(d.kick, 0.6); d.dieT = Math.min(d.dieT, 1.2); d.pool = Math.max(d.pool, 6); return; }
    const dist = this.lastHead ? Math.round(Math.hypot(p.x - this.lastHead.x, p.z - this.lastHead.z)) : 0;
    const hp0 = d.hp; d.hp -= dmg; d.shotFrom = dist;
    // a first body shot doesn't drop a deer where it stands (unless it's torn apart): it runs, then goes down
    if (!Z.drop && d.st !== 'wounded' && dmg < hp0 * 2.2) d.hp = Math.max(d.hp, 0.4);
    d.wounds.push({ bone: r.dbone, at: _a.copy(p).applyMatrix4(_m.copy(d.bones[r.dbone].matrixWorld).invert()).clone(), rate: Z.bleed ?? 1 });
    if (Z.drop || d.hp <= 0) { d.instant = !!Z.drop; this._drop(d, true, r.zone); return; }
    // still on its feet: a jump, then it runs (and bleeds) until it drops
    d.react = 0.45; d.bleed = Math.max(d.bleed, Z.bleed);
    if (Z.limp) d.limp = d.legs.findIndex(L => [L.u, L.l, L.c, L.p].includes(d.bones[r.dbone])) ;
    const runFor = rnd(...Z.run);
    d.dieIn = d.st === 'wounded' ? Math.min(d.dieIn, runFor) * 0.6 : runFor; d.wounded0 = d.st !== 'wounded';
    if (d.st !== 'wounded') { const head = this.lastHead ?? p; d.fleeA = Math.atan2(d.x - head.x, d.z - head.z) + rnd(-0.5, 0.5); d.target = null; }
    d.st = 'wounded'; d.g = 0;
    if (d.v < 4) d.v = 4;
  }
  // blood soaks into the coat round the hole and runs down the hair below it
  _paint(d, j, p, dir, big, zone, cut = false) {
    const lp = _a.copy(p).applyMatrix4(_m.copy(d.bones[j].matrixWorld).invert()).applyMatrix4(d.bindM[j]);
    const ld = _b.copy(dir).transformDirection(_m.copy(d.bones[j].matrixWorld).invert()).transformDirection(d.bindM[j]);
    const Pa = d.full.attributes.position.array, C = d.full.attributes.color;
    const spots = [[lp.clone(), big ? 0.07 : 0.045]];
    if (zone !== 'leg' && !cut) spots.push([lp.clone().addScaledVector(ld, zone === 'head' || zone === 'neck' ? 0.13 : 0.36), big ? 0.13 : 0.07]);
    for (const [c, R] of spots) for (let i = 0; i < Pa.length / 3; i++) {
      const x = Pa[i * 3] - c.x, y = Pa[i * 3 + 1] - c.y, z = Pa[i * 3 + 2] - c.z, dd = Math.hypot(x, y, z);
      let w = dd < R ? Math.pow(1 - dd / R, 0.6) : 0;
      // the run: straight down the side from the wound
      const hz = Math.hypot(x * 0.8, z), wob = 0.02 + 0.012 * Math.sin(y * 60 + i);
      if (y < 0 && y > -0.5 && hz < wob + R * 0.25) w = Math.max(w, (1 - hz / (wob + R * 0.25)) * (1 + y / 0.5) * 0.85);
      if (w <= 0) continue;
      const k = mixc([C.array[i * 3], C.array[i * 3 + 1], C.array[i * 3 + 2]], w > 0.7 ? BLOOD : BLOOD2, clamp(w));
      C.array[i * 3] = k[0]; C.array[i * 3 + 1] = k[1]; C.array[i * 3 + 2] = k[2];
    }
    C.needsUpdate = true;
  }
  _drop(d, shot, zone) {
    if (!d.alive) return;
    d.alive = false; d.st = 'dead'; d.dieT = 0; d.v = 0; d.vt = 0; d.target = null; d.fallen = false;
    d.side = Math.random() < 0.5 ? 1 : -1; d.kick = zone === 'head' ? 0.35 : rnd(0.6, 1); d.pool = shot ? 8 : 5;
    if (zone === 'head' || zone === 'neck') d.instant = true;
    this.kills++; if (d.kind === 'buck') this.bucks++; else this.does++;
    this.log.push({ kind: d.kind, points: d.points, dist: d.shotFrom ?? 0, zone: zone ?? 'run' });
    if (this.kills > this.best) { this.best = this.kills; try { localStorage.setItem('goreLabDeerBest', this.best); } catch { /* private mode */ } }
    this._drawBoard();
    const c = this.ctx;
    try { c?.addKill?.(); c?.score?.event?.(d.kind === 'buck' ? 'killbig' : 'kill'); } catch (e) { console.error(e); }
    const what = d.kind === 'buck' ? d.points + '-POINT BUCK' : d.kind === 'fawn' ? 'FAWN' : 'DOE';
    try { c?.banner?.(what + ' DOWN', (d.shotFrom ? d.shotFrom + ' m' : '') + (zone === 'head' ? ' · head shot' : zone === 'neck' ? ' · neck shot' : ''), 2.2); } catch { /* optional */ }
  }
  // blood on the ground: drops while it runs, a pool once it's down
  _bleed(d, dt) {
    const gore = this.ctx?.gore; if (!gore || !d.wounds.length) return;
    if (d.alive && d.visible && d.bleed > 0) {
      d.trail += d.v * dt + dt * 0.4;
      const every = 1.1 / d.bleed;
      while (d.trail > every) {
        d.trail -= every;
        const w = d.wounds[Math.floor(Math.random() * d.wounds.length)], p = _a.copy(w.at).applyMatrix4(d.bones[w.bone].matrixWorld);
        const vx = Math.sin(d.h) * d.v, vz = Math.cos(d.h) * d.v;
        gore.drop(p.x, p.y, p.z, vx * 0.6 + rnd(-0.3, 0.3), -0.5, vz * 0.6 + rnd(-0.3, 0.3), 0.01 + Math.random() * 0.012);
        gore.decal(p.x + rnd(-0.15, 0.15), 0, p.z + rnd(-0.15, 0.15), 4, rnd(0.035, 0.09) * Math.min(2, d.bleed), vx, -2, vz);
      }
    }
    if (!d.alive && d.pool > 0 && d.dieT > 0.6) {
      d.poolT = (d.poolT ?? 0) - dt;
      if (d.poolT <= 0) {
        d.poolT = 0.9; d.pool--;
        const w = d.wounds[d.wounds.length - 1], p = _a.copy(w.at).applyMatrix4(d.bones[w.bone].matrixWorld);
        gore.decal(p.x + rnd(-0.1, 0.1), 0, p.z + rnd(-0.1, 0.1), 4, 0.12 + (8 - d.pool) * 0.045, 0, -1, 0);
      }
    }
  }

  // the baked light where it stands (shade under the trees, the open meadow brighter), eased in, like the birds in life.js
  _light(d) {
    const lt = this.k?.lightAt?.(d.x, 0.9, d.z); if (!lt) return;
    const g = (lt.r + lt.g + lt.b) / 3, f = x => clamp(mix(g, x, 0.6) * 0.95, 0.42, 1.12);
    const want = [f(lt.r), f(lt.g), f(lt.b)];
    for (const m of d.mesh.material) m.color.setRGB(...(m.color.r === 1 && m.color.g === 1 && !d.lit ? want : want.map((v, i) => mix([m.color.r, m.color.g, m.color.b][i], v, 0.5))));
    d.lit = true;
  }
  // ------------------------------------------------ the tally board at camp
  _board(k, o) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 384;
    this.boardC = c; this.boardTex = new THREE.CanvasTexture(c); this.boardTex.colorSpace = THREE.SRGBColorSpace; this.boardTex.anisotropy = 4;
    const lt = k.lightAt?.(o.x, o.y, o.z) ?? new THREE.Color(1, 1, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), new THREE.MeshBasicMaterial({ map: this.boardTex, color: new THREE.Color(Math.min(1, lt.r * 1.05), Math.min(1, lt.g * 1.05), Math.min(1, lt.b * 1.05)), polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(o.x, o.y, o.z); m.rotation.y = o.ry; m.name = 'deer:board'; m.updateMatrix(); m.matrixAutoUpdate = false; k.group.add(m);
  }
  _drawBoard() {
    const c = this.boardC; if (!c) return;
    const g = c.getContext('2d'), W = c.width, H = c.height;
    // weathered boards
    for (let i = 0; i < 4; i++) {
      const y = i * H / 4, k = 92 + (i * 37 % 23);
      g.fillStyle = `rgb(${k + 18},${k},${k - 22})`; g.fillRect(0, y, W, H / 4);
      for (let j = 0; j < 40; j++) { g.strokeStyle = `rgba(${40 + j % 30},${30 + j % 20},20,${0.08 + (j % 5) * 0.03})`; g.lineWidth = 1 + (j % 3); g.beginPath(); const yy = y + ((j * 53) % (H / 4)); g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy + (j % 7) - 3, W * 0.6, yy - (j % 5) + 2, W, yy + (j % 3)); g.stroke(); }
      g.fillStyle = 'rgba(20,14,8,.7)'; g.fillRect(0, y + H / 4 - 3, W, 3);
      for (const x of [22, W - 22]) { g.fillStyle = '#2a2622'; g.beginPath(); g.arc(x, y + H / 8, 4, 0, TAU); g.fill(); g.fillStyle = 'rgba(120,60,20,.35)'; g.fillRect(x - 2, y + H / 8 + 3, 3, 14); }
    }
    const paint = (txt, x, y, size, col = '#efe8d8', align = 'left') => { g.font = `bold ${size}px "Courier New", Courier, monospace`; g.textAlign = align; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(txt, x + 2, y + 2); g.fillStyle = col; g.fillText(txt, x, y); };
    paint('DEER CAMP', W / 2, 58, 50, '#f2ead6', 'center');
    g.fillStyle = 'rgba(190,40,30,.85)'; g.fillRect(70, 72, W - 140, 5);
    paint('TAKEN', 40, 130, 30);
    // tally marks, in fives
    g.strokeStyle = '#f4eee0'; g.lineCap = 'round'; g.lineWidth = 6;
    for (let i = 0; i < Math.min(this.kills, 25); i++) {
      const grp = Math.floor(i / 5), j = i % 5, x0 = 190 + grp * 62, y0 = 100;
      g.beginPath();
      if (j < 4) { g.moveTo(x0 + j * 11, y0); g.lineTo(x0 + j * 11 + 2, y0 + 44); }
      else { g.moveTo(x0 - 6, y0 + 36); g.lineTo(x0 + 44, y0 + 8); }
      g.stroke();
    }
    if (!this.kills) paint('-', 200, 132, 34);
    paint('BUCKS ' + this.bucks, 40, 200, 30); paint('DOES ' + this.does, 280, 200, 30);
    const last = this.log[this.log.length - 1];
    if (last) paint('LAST: ' + (last.kind === 'buck' ? last.points + '-PT BUCK' : last.kind.toUpperCase()) + (last.dist ? ' ' + last.dist + 'M' : ''), 40, 262, 26, '#e8d8b0');
    if (this.pelts) { paint('BEST ' + this.best, 40, 340, 36, '#f6c860'); paint('PELTS ' + this.pelts, 280, 340, 36, '#f2ead6'); }
    else paint('BEST ' + this.best, W / 2, 340, 40, '#f6c860', 'center');
    if (this.boardTex) this.boardTex.needsUpdate = true;
  }
}
const _up = new V3(0, 1, 0);
