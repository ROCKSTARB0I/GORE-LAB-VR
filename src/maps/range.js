// The Mountain Range: a quiet valley high in the mountains on a warm afternoon. A little board
// cabin with a covered porch (the guns are laid out on the porch table), a woodpile, an outhouse
// and a fire pit; a creek with a footbridge; a dirt trail through the meadow to a shooting range:
// a bench under a tin roof, glass bottles on a plank, cans on a log, old pots and pans hanging on
// strings from a timber frame and more bottles on the back fence, in front of an earth berm. A big
// START button and a stopwatch board (best time saved). Pines, aspens, rocks and wildflowers;
// forested hills and snowy peaks all round. Nobody else here: it's peaceful.
// 52 x 52 m. Built with the map kit and og_b's outdoor pieces; the moving parts (targets, the
// stopwatch, the song, the wind and creek) are in ../range.js. All drawn in code: no outside assets.
import * as THREE from '../../vendor/three.module.js';
import { PI, TAU, HP, arr, tintMul, inR, revolve, quad, ribbon, patch, ground, broadleaf, conifer, shrub, tuft, rock, owall, frame, roof, doorLeaf, wallLight, skyLamp, sky, panes, signs, CONIFER, LEAF } from './og_b.js?v=64';
import { noise2 } from '../props.js?v=64';
import { makeRange, rangeSong } from '../range.js?v=64';

const H = 26;
const CAB = [-21, 13.2, -14, 18.8], CAB_H = 2.6, PORCH = [-21.3, 9.7, -13.7, 13.2];
const TABLE_AT = [-17.6, 10.55];               // the weapons table, along x, on the porch
const START = [-15.9, 12.3, -0.6];
const BRIDGE = { c: [-8.0, 7.0], u: [0.58, -0.81], len: 3.6, w: 1.25, y: 0.26 };
const TRAIL = [[-14.3, 10.4], [-12.4, 9.7], [-10.4, 9.3], [-9.45, 9.0], [-8.99, 8.36], [-7.01, 5.6], [-6.2, 4.9], [-4.0, 4.8], [-1.6, 5.5], [1.0, 5.9], [3.2, 5.6], [4.4, 5.3]];
const CREEK = [[-46, -11], [-34, -6.5], [-24, -2.4], [-15.5, 2.6], [-10.2, 5.4], [-5.6, 8.7], [-3.6, 12.6], [-2.4, 17.5], [0.6, 23], [3.5, 30], [6.5, 44]];
const LANE = [-0.9, -23.2, 9.9, 3.0], PAD = [-0.6, 3.0, 9.6, 7.4], BERM = [-3.5, -27, 13, -22.6];
const BENCH = [1.0, 3.74, 7.6, 4.36, 0.9];      // x0, z0, x1, z1, top
const SHOOTER = [4.3, 5.2];
const BOARD = (() => { const x = -2.3, z = -7.4, yaw = Math.atan2(SHOOTER[0] - x, SHOOTER[1] - z); return { x, y: 2.45, z, yaw, w: 3.2, h: 1.6 }; })();
const LECTERN = [8.55, 4.95];
const Z_PLANK = -5.8, Z_LOG = -10.8, Z_HANG = -15.8, Z_FENCE = -20.8, HANG_Y = 2.2;

// distance from (x, z) to a polyline
function dPoly(P, x, z) {
  let best = 1e9;
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, q = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * q, z - az - dz * q));
  }
  return best;
}
const NZ = noise2(911);
const nz = (x, z, f = 0.12) => NZ(x * f + 64, z * f + 64, 256);
// the hills round the valley (0 inside the playable square)
function hillH(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - H;
  if (d <= 0) return 0;
  const north = Math.min(1, Math.max(0, (-z - 22) / 14)) * Math.max(0, 1 - Math.abs(x - 4) / 34);   // lower behind the range, so the peaks show over it
  return (3 + 9 * rmf(x, z, 0.055, 4, 5) + 1.5 * nz(x, z, 0.17)) * (1 - Math.exp(-(d * d) / 200)) * (1 - 0.55 * north);
}

// ridged multifractal noise, about 0..1: sharp crests where the noise folds over, rougher where it's high
function rmf(x, z, f, oct, seed) {
  let s = 0, amp = 1, w = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    let r = 1 - Math.abs(2 * NZ(x * f + seed + o * 37, z * f + seed * 1.7 + o * 53, 256) - 1);
    r *= r * w; w = Math.min(1, r * 1.8);
    s += r * amp; tot += amp; f *= 2.07; amp *= 0.5;
  }
  return s / tot;
}
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ------------------------------------------------------------------ the far mountains: three ranges of real relief that follow you round (not up)
// Polar heightfields round the valley, drawn far range first and each range outer row first, so they
// cover each other properly with no depth test (seen from the middle, a nearer row is always in front).
// Vertex colours do everything: forest low down, a ragged treeline, grey-brown rock, snow only up high
// and in the gullies (and never on the steep faces), sunlit and shaded sides, and blue haze with distance.
const HERO = { a: 4.85, r: 83 };   // the big peak, over the berm from the bench
function mountains(k, sunDir) {
  const P = [], C = [], I = [], col = new THREE.Color();
  const hx = Math.cos(HERO.a) * HERO.r, hz = Math.sin(HERO.a) * HERO.r;
  const env = (t, up, down) => sstep(0, up, t) * (1 - down * sstep(0.72, 1, t));
  const bands = [
    { // far: the high range, big snowy peaks
      r0: 70, r1: 94, N: 512, M: 16, haze: 0.26, blue: [0.86, 0.93, 1.08], snow: 26, tree: 10, crag: 3,
      h: (x, z, t) => {
        const m = 0.45 + 0.75 * nz(x, z, 0.022);
        const dn = Math.atan2(Math.sin(Math.atan2(z, x) - HERO.a), Math.cos(Math.atan2(z, x) - HERO.a));
        let h = -3 + env(t, 0.5, 0.8) * (19 + 18 * m * (1 - 0.45 * Math.exp(-((dn / 0.4) ** 2))) * Math.pow(rmf(x, z, 0.034, 5, 11), 1.35));   // lower round the big peak, so it stands clear
        // the big peak: a sharp pyramid with three arêtes, roughened
        const dx = x - hx, dz = z - hz, d = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
        const reach = 25 * (0.62 + 0.5 * Math.pow(Math.abs(Math.cos(1.5 * th + 0.5)), 3));
        const pk = 35 * Math.max(0, 1 - d / reach);   // the summit stands about 20 degrees up from the bench, under the roof's edge
        if (pk > 0) h = Math.max(h, pk * (1 + 0.32 * (rmf(x, z, 0.09, 4, 3) - 0.35) * Math.min(1, d / 5)) - 3);
        // its shoulder off to the left
        const d2 = Math.hypot(x - hx + 13, z - hz - 1), pk2 = 26 * Math.max(0, 1 - d2 / 12);
        if (pk2 > 0) h = Math.max(h, pk2 * (1 + 0.3 * (rmf(x, z, 0.1, 4, 5) - 0.35) * Math.min(1, d2 / 4)) - 3);
        return h;
      } },
    { // middle: lower rock ranges, a little snow on the highest tops
      r0: 58, r1: 80, N: 448, M: 13, haze: 0.17, blue: [0.93, 0.97, 1.04], snow: 21, tree: 10.5, crag: 2.2,
      h: (x, z, t) => -3 + env(t, 0.55, 0.9) * (13 + 14 * (0.5 + 0.7 * nz(x, z, 0.03)) * Math.pow(rmf(x, z, 0.045, 5, 41), 1.3)) },
    { // near: forested ridges with rocky crests
      r0: 49, r1: 66, N: 384, M: 10, haze: 0.07, blue: [0.97, 0.99, 1.01], snow: 99, tree: 10, crag: 0.8,
      h: (x, z, t) => -3 + env(t, 0.55, 0.9) * (9 + 9 * (0.55 + 0.6 * nz(x, z, 0.04)) * Math.pow(rmf(x, z, 0.06, 4, 77), 1.15)) },
  ];
  const SUN = sunDir, HZC = [0.72, 0.8, 0.9];
  const FOREST = [0.17, 0.26, 0.17], FOREST2 = [0.12, 0.2, 0.14], ALP = [0.42, 0.42, 0.28], ROCK = [0.43, 0.37, 0.31], ROCK2 = [0.37, 0.36, 0.35], CLIFF = [0.26, 0.24, 0.23], SCREE = [0.55, 0.51, 0.45];
  for (const B of bands) {
    const { r0, r1, N, M } = B, base = P.length / 3;
    const HH = (x, z, t) => { const b = B.h(x, z, t); return b + B.crag * rmf(x, z, 0.21, 3, 101) * sstep(5, 15, b); };   // small crags on the high ground
    for (let j = M - 1; j >= 0; j--) {           // outer row first
      const t = j / (M - 1), r = r0 + (r1 - r0) * t, e = (r1 - r0) / (M - 1) * 0.8;
      for (let i = 0; i <= N; i++) {
        const a = i / N * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
        const tt = t, h = HH(x, z, tt) - (j === 0 ? 9 : 0), hash = Math.abs((Math.sin(i * 12.9898 + j * 78.233 + r0 * 3.7) * 43758.5453) % 1);   // the inner edge tucks well down, for views from up high
        // the slope and the hollows, from the neighbours
        const hxp = HH(x + e, z, tt), hxm = HH(x - e, z, tt), hzp = HH(x, z + e, tt), hzm = HH(x, z - e, tt);
        let nx = (hxm - hxp) / (2 * e), ny = 1, nzz = (hzm - hzp) / (2 * e); const l = Math.hypot(nx, ny, nzz); nx /= l; ny /= l; nzz /= l;
        const slope = 1 - ny, hollow = (hxp + hxm + hzp + hzm) / 4 - h;   // > 0 in gullies
        const n1 = nz(x, z, 0.35), n2 = nz(x, z, 0.9);
        // ground cover by height and slope
        const treeTop = B.tree + 3 * (n1 - 0.5) - 4 * slope;
        let c = mixc(FOREST, FOREST2, n2);
        c = mixc(c, ALP, sstep(treeTop - 1.2, treeTop + 0.6, h));
        const strata = 0.92 + 0.1 * Math.sin(h * 1.4 + 5 * n1);
        const rock = mixc(mixc(ROCK, ROCK2, n1), CLIFF, sstep(0.5, 0.8, slope)).map(v => v * strata);
        const rockAmt = Math.max(sstep(treeTop + 0.4, treeTop + 3, h), sstep(0.5, 0.7, slope) * sstep(2, 5, h)), jit = (1 + (0.06 + 0.4 * rockAmt) * (hash - 0.5)) * (1 + rockAmt * Math.max(-0.3, Math.min(0.2, -0.2 * hollow)));   // crags break up the rock: lit ridges, dark gullies
        c = mixc(c, rock, rockAmt);
        c = mixc(c, SCREE, 0.35 * sstep(0.25, 0.4, slope) * (1 - sstep(0.45, 0.6, slope)) * sstep(treeTop + 2, treeTop + 5, h));
        // snow: above a broken line, lower in the gullies, never on the steep faces
        const snowAt = B.snow + 3.5 * (nz(x, z, 0.2) - 0.5) - 9 * Math.max(0, hollow) ;
        const snow = sstep(snowAt - 0.8, snowAt + 0.8, h) * (1 - sstep(0.6, 0.74, slope + 0.3 * (n2 - 0.5) - 0.12 * sstep(0, 0.6, hollow)));
        // light: sun on the slope, a bit of sky; snow in shade goes blue
        const sd = Math.max(0, nx * SUN[0] + ny * SUN[1] + nzz * SUN[2]);
        const lit = (0.36 + 0.95 * sd) * jit;
        const sn = mixc([0.58, 0.66, 0.82], [1, 1, 1], sstep(0.12, 0.75, sd)).map(v => v * (0.86 + 0.14 * sd) * (0.97 + 0.06 * hash));
        c = [c[0] * lit, c[1] * lit, c[2] * lit];
        c = mixc(c, sn, snow);
        // distance and the low air: bluer, paler, flatter
        const hz = B.haze + (1 - B.haze) * 0.4 * sstep(10, -3, h);
        c = [c[0] * B.blue[0], c[1] * B.blue[1], c[2] * B.blue[2]];
        c = mixc(c, HZC, hz);
        col.setRGB(Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2]), THREE.SRGBColorSpace);
        P.push(x, h, z); C.push(col.r, col.g, col.b);
      }
    }
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < N; i++) {   // row j (outer) to row j+1 (nearer), in drawing order
      const a = base + j * (N + 1) + i, b = a + N + 1;
      I.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide }));
  m.name = 'og:mountains'; m.renderOrder = -9; m.frustumCulled = false; m.matrixAutoUpdate = false;
  const v = new THREE.Vector3();
  m.onBeforeRender = (rr, s, cam) => { v.setFromMatrixPosition(cam.matrixWorld); m.matrixWorld.makeScale(0.85, 0.85, 0.85).setPosition(v.x, 1.6 - 1.6 * 0.85, v.z); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); };
  k.group.add(m);
}

// ------------------------------------------------------------------ the creek's water: a ribbon with ripples running downstream
function water(k, pts, w) {
  const P = [], U = [], C = [], I = [];
  let len = 0;
  const S = [];
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6)); for (let j = 0; j < n; j++) S.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }
  S.push(pts[pts.length - 1]);
  S.forEach(([x, z], i) => {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz2 = dx / l;
    if (i) len += Math.hypot(x - S[i - 1][0], z - S[i - 1][1]);
    const ww = w * (0.85 + 0.3 * nz(x, z, 0.3));
    for (const [f, c] of [[-1, 0.78], [-0.45, 0.95], [0.45, 1.0], [1, 0.8]]) { P.push(x + nx * ww / 2 * f, 0.035, z + nz2 * ww / 2 * f); U.push((f + 1) / 2, len / 3); C.push(c, c, c); }
  });
  for (let i = 0; i + 1 < S.length; i++) for (let c = 0; c < 3; c++) { const a = i * 4 + c, b = a + 4; I.push(a, a + 1, b, a + 1, b + 1, b); }
  // the ripples: soft streaks and glints on a clear green-blue
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#6f98a4'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128, y = Math.random() * 256, l = 6 + Math.random() * 22, a = 0.05 + Math.random() * 0.16;
    g.strokeStyle = Math.random() < 0.7 ? `rgba(220,240,245,${a})` : `rgba(40,70,80,${a})`; g.lineWidth = 1 + Math.random() * 2.2;
    g.beginPath(); for (const dy of [0, 256, -256]) { g.moveTo(x, y + dy); g.bezierCurveTo(x + 3, y + dy + l * 0.3, x - 3, y + dy + l * 0.7, x + 1, y + dy + l); } g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.86, depthWrite: false }));
  mesh.name = 'og:creek'; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; k.group.add(mesh);
  return dt => { tex.offset.y -= dt * 0.32; };
}

// a lone pine on the hills (low detail, standing at height y)
function hillPine(k, x, y, z, s) {
  const r = () => k.rand(), Ht = (6 + r() * 5) * s, R0 = (1.3 + r() * 0.5) * s, tint = tintMul([0.34, 0.47, 0.36], 0.8 + r() * 0.35);
  for (let t = 0; t < 3; t++) {
    const f = t / 2, y0 = Ht * (0.12 + f * 0.5), R = R0 * (1 - f * 0.6), th = Ht * 0.5;
    revolve(k, 'grass', x, y, z, [[0.06, y0 + 0.3], [R, y0, 0.3], [0, Math.min(Ht + 0.3, y0 + th)]], 5, tintMul(tint, 0.9 + f * 0.15), { jit: arr(k, 5, 0.75, 1.2), dro: arr(k, 5, 0, 0.8), rot: r() * TAU });
  }
}

// ------------------------------------------------------------------ the place
function build(k) {
  const R = (a, b) => k.rand(a, b);
  k.amb = [0xc8daf2, 0.5]; k.itemRef = 1.0; k.lightCell = 1.0;
  k.reserve(START[0], START[1], 0.6);
  k.taken.push({ x0: TABLE_AT[0] - 2.4, x1: TABLE_AT[0] + 2.4, z0: TABLE_AT[1] - 0.7, z1: TABLE_AT[1] + 0.7, y0: 0, y1: 3, it: null });
  const glassList = panes(k, { col: 0xb8d0e0, opacity: 0.3 });
  const SG = signs(k);

  // where trees, rocks and flowers mustn't go
  const busy = (x, z, pad = 0) => inR([CAB[0] - 1.2, PORCH[1] - 1.0, CAB[2] + 1.2, CAB[3] + 1.0], x, z, pad) || inR([LANE[0] - 1.5, BERM[1], LANE[2] + 1.5, PAD[3] + 0.6], x, z, pad)
    || dPoly(TRAIL, x, z) < 1.4 + pad || dPoly(CREEK, x, z) < 1.8 + pad || inR([-24.5, 18.5, -21.8, 22.2], x, z, pad) || inR([-19.5, 4.6, -14.5, 8.6], x, z, pad) || Math.hypot(x - BOARD.x, z - BOARD.z) < 2.2 + pad;

  // ------------------------------------------------ the sun and the sky; the mountains all round
  const sun = skyLamp(k, 2.25, 0.74, 0xfff0d4, 0.8);
  sky(k, 'day', sun, { cover: 0.32, seed: 23, fog: [198, 214, 228] });
  mountains(k, sun);

  // ------------------------------------------------ ground: meadow, the mown lane, the gravel pad, the berm's dirt
  const mead = [[0.84, 0.88, 0.58], [0.76, 0.84, 0.52], [0.7, 0.8, 0.5], [0.8, 0.82, 0.52]];
  ground(k, -H, -H, H, H, 0.8, (x, z) => {
    if (inR(CAB, x, z)) return null;
    if (inR(PAD, x, z)) return ['gravel', [0.86, 0.82, 0.74]];
    if (inR(BERM, x, z) && x > LANE[0] - 1 && x < LANE[2] + 1) return ['dirt', [0.78, 0.66, 0.52]];
    if (inR(LANE, x, z)) return ['grass', (Math.floor(z / 2.4) & 1) ? [0.9, 0.94, 0.66] : [0.84, 0.9, 0.6]];
    const n = nz(x, z, 0.09) * 0.7 + nz(x, z, 0.31) * 0.3;
    return ['grass', mead[Math.min(3, Math.floor(n * 4.2))]];
  });
  // the hills rising round the valley: a coarse heightfield, baked like the rest
  {
    const cs = 2, E = 48, B = k.bucket('grass'), dirt = k.bucket('dirt');
    for (let z = -E; z < E; z += cs) for (let x = -E; x < E; x += cs) {
      if (x >= -H && x + cs <= H && z >= -H && z + cs <= H) continue;
      const hs = [[x, z], [x + cs, z], [x + cs, z + cs], [x, z + cs]].map(([px, pz]) => hillH(px, pz));
      const top = Math.max(...hs), steep = (top - Math.min(...hs) > 1.7 && nz(x, z, 0.4) > 0.3) || top > 9.5 + 2 * nz(x, z, 0.3), Bk = steep ? dirt : B, base = Bk.n;
      for (const [px, pz] of [[x, z], [x + cs, z], [x + cs, z + cs], [x, z + cs]]) {
        const y = hillH(px, pz), dx = hillH(px + 0.5, pz) - hillH(px - 0.5, pz), dz = hillH(px, pz + 0.5) - hillH(px, pz - 0.5), l = Math.hypot(dx, 1, dz);
        const f = 0.75 + 0.3 * nz(px, pz, 0.21), t = steep ? [0.62 * f, 0.6 * f, 0.57 * f] : [0.6 * f, 0.72 * f, 0.47 * f];   // grey rock on the crags
        Bk.v(px, y, pz, -dx / l, 1 / l, -dz / l, px / 1.5, -pz / 1.5, t);
      }
      Bk.I.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    // pines all over them
    for (let i = 0; i < 190; i++) {
      const a = R(0, TAU), rr = R(H + 1.5, 46), x = Math.cos(a) * rr * (Math.abs(Math.cos(a)) > 0.7 ? 1 : 1.2), z = Math.sin(a) * rr;
      if (Math.max(Math.abs(x), Math.abs(z)) < H + 1) continue;
      if (Math.max(Math.abs(x), Math.abs(z)) > 47) continue;
      const behind = z < -H && Math.abs(x - 4) < 26;   // keep the view over the berm open
      if (behind && k.rand() < 0.75) continue;
      const hy = hillH(x, z);
      if (hy > 9 || Math.hypot(hillH(x + 1, z) - hillH(x - 1, z), hillH(x, z + 1) - hillH(x, z - 1)) > 1.7) continue;   // bare rock up top and on the crags
      hillPine(k, x, hy - 0.2, z, behind ? R(0.55, 0.8) : R(0.8, 1.35));
    }
    for (let i = 0; i < 40; i++) { const x = R(-46, 46), z = R(-46, 46); if (Math.max(Math.abs(x), Math.abs(z)) < H + 3) continue; k.det.sphere('stone', [0x8a8882, 0x7a7670, 0x9a968c][i % 3], R(0.5, 1.4), { x, y: hillH(x, z), z, sx: R(1, 1.6), sy: R(0.5, 0.8), sz: R(0.9, 1.3), ry: R(0, TAU), ws: 6, hs: 4 }); }
  }

  // ------------------------------------------------ the creek: a stony bed, the water, stones along it; the footbridge
  ribbon(k, 'gravel', CREEK, 3.0, [0.74, 0.7, 0.62], 0.008, { step: 0.8 });
  ribbon(k, 'dirt', CREEK, 2.1, [0.5, 0.46, 0.4], 0.016, { step: 0.8, j0: 0.85, j1: 1.1 });
  WATER = water(k, CREEK, 1.55);
  for (let i = 0; i + 1 < CREEK.length; i++) {
    const [ax, az] = CREEK[i], [bx, bz] = CREEK[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.1);
    for (let j = 0; j < n; j++) {
      const q = (j + R(0, 1)) / n, x = ax + (bx - ax) * q, z = az + (bz - az) * q, l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nzz = (bx - ax) / l, side = k.rand() < 0.5 ? -1 : 1, off = side * R(0.75, 1.5);
      const px = x + nx * off, pz = z + nzz * off;
      if (Math.max(Math.abs(px), Math.abs(pz)) > H + 6 || Math.hypot(px - BRIDGE.c[0], pz - BRIDGE.c[1]) < 2.2) continue;
      k.det.sphere('stone', [0x8e8a84, 0x7a766e, 0x9e9890, 0x6e6a64][(i + j) % 4], R(0.08, 0.32), { x: px, y: 0.02, z: pz, sx: R(1, 1.5), sy: R(0.45, 0.7), sz: R(0.9, 1.3), ry: R(0, TAU), ws: 6, hs: 4 });
      if (k.rand() < 0.35) { const s2 = R(0.04, 0.09); k.det.sphere('stone', 0x8a8680, s2, { x: x + nx * R(-0.6, 0.6), y: 0.01, z: z + nzz * R(-0.6, 0.6), sy: 0.5, ws: 5, hs: 3 }); }
    }
  }
  {
    const { c, u, len, w, y } = BRIDGE, ry = Math.atan2(-u[1], u[0]), vx = -u[1], vz = u[0];   // v: across the bridge
    const at = (s, t) => [c[0] + u[0] * s + vx * t, c[1] + u[1] * s + vz * t];
    const n = Math.round(len / 0.16);
    for (let i = 0; i < n; i++) { const s = -len / 2 + (i + 0.5) * len / n, [x, z] = at(s, 0); k.det.box('oldwood', [0xb8a890, 0xa89880, 0xc0b098][i % 3], 0.145, 0.04, w, { x, y: y - 0.02, z, ry, b: 0.005 }); }
    for (const t of [-w / 2 + 0.1, w / 2 - 0.1]) { const [x, z] = at(0, t); k.det.box('wood2', 0x7a6a58, len + 0.2, 0.16, 0.1, { x, y: y - 0.12, z, ry, b: 0.01 }); }
    // rails: posts at the ends and the middle, a pole rail along each side
    for (const t of [-w / 2 + 0.05, w / 2 - 0.05]) {
      for (const s of [-len / 2 + 0.1, 0, len / 2 - 0.1]) { const [x, z] = at(s, t); k.det.box('wood2', 0x8a7660, 0.09, 0.95, 0.09, { x, y: y + 0.45, z, ry, b: 0.01 }); }
      const [x, z] = at(0, t); k.det.rod('bark', 0x9a8a78, 0.045, len - 0.05, { x, y: y + 0.88, z, ry, seg: 6 });
    }
    // what you walk on (in steps, since boxes don't turn)
    for (let i = 0; i < 7; i++) { const s = -len / 2 + (i + 0.5) * len / 7, [x, z] = at(s, 0); k.solid(x - 0.38, 0, z - 0.38, x + 0.38, y, z + 0.38, { shadow: false }); }
    k.shade(...[c[0] - 0.6, 0.05, c[1] - 0.6, c[0] + 0.6, y - 0.05, c[1] + 0.6]);
  }

  // ------------------------------------------------ the trail: packed dirt with a worn middle and stones at its edges
  ribbon(k, 'dirt', TRAIL, 1.25, [0.86, 0.76, 0.62], 0.012, { step: 0.5 });
  ribbon(k, 'dirt', TRAIL, 0.6, [0.76, 0.66, 0.54], 0.016, { step: 0.5, j0: 0.7, j1: 1.2 });
  for (let i = 0; i + 1 < TRAIL.length; i++) {
    const [ax, az] = TRAIL[i], [bx, bz] = TRAIL[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 1.3);
    if (i === 4) continue;   // (the bridge)
    for (let j = 0; j < n; j++) {
      if (k.rand() < 0.4) continue;
      const q = (j + R(0, 1)) / n, side = k.rand() < 0.5 ? -1 : 1, x = ax + (bx - ax) * q - (bz - az) / l * side * R(0.7, 0.95), z = az + (bz - az) * q + (bx - ax) / l * side * R(0.7, 0.95);
      k.det.sphere('stone', [0x9a968c, 0x8a8680, 0xa8a298][j % 3], R(0.06, 0.15), { x, y: 0.01, z, sy: R(0.4, 0.65), sx: R(1, 1.5), sz: R(0.8, 1.1), ry: R(0, TAU), ws: 8, hs: 4 });
    }
  }
  k.det.box('wood2', 0x6e5640, 0.11, 1.75, 0.11, { x: -11.95, y: 0.875, z: 10.6, ry: 0.64, b: 0.01 }); k.solid(-12.01, 0, 10.54, -11.89, 1.75, 10.66, { shadow: false });
  k.det.box('wood2', 0x8a6440, 0.66, 0.2, 0.04, { x: -11.95 + 0.6 * 0.045, y: 1.55, z: 10.6 - 0.8 * 0.045, ry: Math.atan2(0.6, -0.8), b: 0.01 });
  SG.cell('trail', 256, 72, (g, w, h) => { wood(g, w, h, '#8a6440'); txt(g, 'RANGE  ➜', w / 2, h / 2 + 2, 38, '#f4e8cc'); });
  SG.put('trail', -11.95 + 0.6 * 0.068, 1.55, 10.6 - 0.8 * 0.068, [0.6, -0.8], 0.62, 0.18);

  // ------------------------------------------------ the cabin: board-and-batten walls, a shingle roof, a covered porch
  const [cx0, cz0, cx1, cz1] = CAB, SID = [0.78, 0.6, 0.46], PINE_IN = [1.0, 0.86, 0.66];
  const DOOR = { p: -15.4, w: 0.95, y0: 0, y1: 2.05 }, WIN_N = { p: -18.7, w: 1.25, y0: 0.95, y1: 1.95 }, WIN_E = { p: 16.1, w: 1.0, y0: 0.95, y1: 1.85 }, WIN_W = { p: 15.6, w: 1.0, y0: 0.95, y1: 1.85 };
  const wN = owall(k, cx0, cz0, cx1, cz0, CAB_H, 'paneling', 'paneling', { t: 0.16, tintA: PINE_IN, tintB: SID, swapB: true, cap: 'paneling', capTint: SID, opens: [DOOR, WIN_N], roofed: true });
  const wS = owall(k, cx0, cz1, cx1, cz1, CAB_H, 'paneling', 'paneling', { t: 0.16, tintA: SID, tintB: PINE_IN, swapA: true, cap: 'paneling', roofed: true });
  const wW = owall(k, cx0, cz0 + 0.08, cx0, cz1 - 0.08, CAB_H, 'paneling', 'paneling', { t: 0.16, tintA: PINE_IN, tintB: SID, swapB: true, cap: 'paneling', opens: [WIN_W], roofed: true });
  const wE = owall(k, cx1, cz0 + 0.08, cx1, cz1 - 0.08, CAB_H, 'paneling', 'paneling', { t: 0.16, tintA: SID, tintB: PINE_IN, swapA: true, cap: 'paneling', opens: [WIN_E], roofed: true });
  const TRIM = 0x5a4232;
  frame(k, wN, DOOR, TRIM, 'wood2', 0.09); frame(k, wN, WIN_N, TRIM, 'wood2', 0.08); frame(k, wE, WIN_E, TRIM, 'wood2', 0.08); frame(k, wW, WIN_W, TRIM, 'wood2', 0.08);
  glassList.add(WIN_N.p, 1.45, cz0, [0, -1], WIN_N.w, 1.0); glassList.add(cx1, 1.4, WIN_E.p, [1, 0], WIN_E.w, 0.9); glassList.add(cx0, 1.4, WIN_W.p, [-1, 0], WIN_W.w, 0.9);
  for (const [x, z, d] of [[WIN_N.p, cz0, 'x'], [cx1, WIN_E.p, 'z'], [cx0, WIN_W.p, 'z']]) {   // muntins, and a flower box under the front one
    const ww = d === 'x' ? WIN_N.w : 1.0;
    k.det.box('wood2', 0xe8dcc4, d === 'x' ? 0.03 : 0.02, 0.95, d === 'x' ? 0.02 : 0.03, { x, y: 1.42, z, b: 0 });
    k.det.box('wood2', 0xe8dcc4, d === 'x' ? ww : 0.02, 0.03, d === 'x' ? 0.02 : ww, { x, y: 1.42, z, b: 0 });
  }
  k.det.box('wood2', 0x7a5a40, 1.3, 0.2, 0.22, { x: WIN_N.p, y: 0.86, z: cz0 - 0.2, b: 0.01 });
  for (let i = 0; i < 9; i++) k.det.sphere('plush', [0xe84a4a, 0xf2d23a, 0xffffff, 0xd070c0][i % 4], 0.05, { x: WIN_N.p - 0.55 + i * 0.137, y: 1.0 + R(0, 0.05), z: cz0 - 0.2 + R(-0.05, 0.05), ws: 6, hs: 4 });
  for (let i = 0; i < 6; i++) k.det.sphere('grass', 0x5a8a3a, 0.07, { x: WIN_N.p - 0.5 + i * 0.2, y: 0.96, z: cz0 - 0.2, ws: 6, hs: 4 });
  // corner posts and the sill log
  for (const [x, z] of [[cx0, cz0], [cx1, cz0], [cx0, cz1], [cx1, cz1]]) k.det.box('wood2', 0x6a5038, 0.22, CAB_H, 0.22, { x, y: CAB_H / 2, z, b: 0.02 });
  for (const [x0, z0, x1, z1] of [[cx0, cz0, cx1, cz0], [cx0, cz1, cx1, cz1]]) k.det.box('bark', 0x6a5a4a, x1 - x0, 0.2, 0.24, { x: (x0 + x1) / 2, y: 0.1, z: z0, b: 0.02 });
  for (const [x0, z0, x1, z1] of [[cx0, cz0, cx0, cz1], [cx1, cz0, cx1, cz1]]) k.det.box('bark', 0x6a5a4a, 0.24, 0.2, z1 - z0, { x: x0, y: 0.1, z: (z0 + z1) / 2, b: 0.02 });
  doorLeaf(k, DOOR.p + DOOR.w / 2, cz0 + 0.02, -PI * 0.58, DOOR.w - 0.04, 2.02, 0x7a5232, 'wood2');
  k.floor(cx0 + 0.08, cz0 + 0.08, cx1 - 0.08, cz1 - 0.08, 'woodFloor', { tint: [0.92, 0.78, 0.6] });
  const rf = roof(k, cx0, cz0, cx1, cz1, CAB_H, { along: 'x', pitch: 0.62, over: 0.42, mat: 'woodFloor', tint: [0.46, 0.4, 0.36], fascia: 0x6a4a34, gable: 'paneling', gableTint: SID, under: 'paneling', underTint: [0.9, 0.76, 0.58] });
  for (const [x, nx] of [[cx0 + 0.085, 1], [cx1 - 0.085, -1]]) quad(k, 'paneling', [[x, CAB_H, cz0 + 0.08], [x, CAB_H, cz1 - 0.08], [x, rf.ridge - 0.04, (cz0 + cz1) / 2], [x, rf.ridge - 0.04, (cz0 + cz1) / 2]], [nx, 0, 0], PINE_IN, 1.22);   // the gable ends inside
  k.lamp(-17.5, 2.4, 16.0, 0xffd8a8, 0.7, 7);
  // the chimney (stone) at the east end, smoke-blackened at the top
  k.box(cx1 - 0.95, 0, cz1 - 1.45, cx1 - 0.25, rf.ridge + 0.9, cz1 - 0.75, 'block', { tint: [0.74, 0.72, 0.68] });
  k.det.box('iron', 0x2a2a2a, 0.5, 0.06, 0.5, { x: cx1 - 0.6, y: rf.ridge + 0.93, z: cz1 - 1.1, b: 0.01 });
  // the porch: plank floor at the ground, a tin lean-to roof on posts
  {
    const [px0, pz0, px1, pz1] = PORCH, n = Math.round((px1 - px0) / 0.15);
    for (let i = 0; i < n; i++) k.det.box('oldwood', [0xb8a088, 0xa89078, 0xc4ac90][i % 3], (px1 - px0) / n - 0.012, 0.05, pz1 - pz0, { x: px0 + (i + 0.5) * (px1 - px0) / n, y: 0.025, z: (pz0 + pz1) / 2, b: 0.004 });
    k.det.box('wood2', 0x6a5440, px1 - px0, 0.08, 0.12, { x: (px0 + px1) / 2, y: 0.04, z: pz0, b: 0.01 });
    const yF = 2.2, yB = 2.6, postZ = pz0 + 0.12;
    for (const x of [px0 + 0.12, (px0 + px1) / 2 + 0.2, px1 - 0.12]) { k.det.box('wood2', 0x7a6048, 0.14, yF, 0.14, { x, y: yF / 2, z: postZ, b: 0.015 }); k.solid(x - 0.07, 0, postZ - 0.07, x + 0.07, yF, postZ + 0.07, { shadow: false }); }
    k.det.box('wood2', 0x6a5440, px1 - px0 + 0.2, 0.14, 0.12, { x: (px0 + px1) / 2, y: yF - 0.02, z: postZ, b: 0.01 });
    const ox = px0 - 0.15, oz = pz0 - 0.15, L = px1 - px0 + 0.3, D = pz1 - oz;
    k.rect('corrugated', [ox, yF + 0.07, oz], [L, 0, 0], [0, yB - yF, D], [0, D, -(yB - yF)].map(v => v / Math.hypot(D, yB - yF)), (x, y, z) => [x, z], { step: 0.6, tint: [0.62, 0.42, 0.32] });
    k.rect('paneling', [ox, yF + 0.04, oz], [L, 0, 0], [0, yB - yF, D], [0, -D, yB - yF].map(v => v / Math.hypot(D, yB - yF)), (x, y, z) => [z, x], { step: 0.6, tint: [1.15, 1.0, 0.8] });
    k.shade(px0, yF, pz0, px1, yB - 0.05, pz1 - 0.1);
    // the weapons table: heavy planks on trestles (the game lays the guns out on it)
    const [tx, tz] = TABLE_AT;
    for (let i = 0; i < 5; i++) k.det.box('wood2', [0x9a7a5a, 0x8a6c50, 0xa68460][i % 3], 4.35, 0.06, 0.215, { x: tx, y: 0.87, z: tz - 0.44 + i * 0.22, b: 0.006 });
    for (const s of [-1.75, 0, 1.75]) {
      for (const d of [-1, 1]) k.det.box('wood2', 0x7a5e44, 0.09, 0.84, 0.09, { x: tx + s, y: 0.42, z: tz + d * 0.44, rx: d * 0.1, b: 0.01 });
      k.det.box('wood2', 0x7a5e44, 0.08, 0.08, 1.0, { x: tx + s, y: 0.79, z: tz, b: 0.01 });
    }
    k.det.box('wood2', 0x7a5e44, 3.6, 0.07, 0.07, { x: tx, y: 0.28, z: tz, b: 0.01 });
    k.place('campchair', -20.5, 0.05, 12.4, 2.4);
    k.place('campchair', -14.3, 0.05, 12.6, -2.0);
    k.place('cooler', -20.6, 0.05, 11.0, 0.3);
    wallLight(k, DOOR.p - 0.75, 2.0, cz0 - 0.1, 0.8, 0xffc890, 5, false);
    SG.cell('cabin', 384, 96, (g, w, h) => { wood(g, w, h, '#6a4a30'); txt(g, 'PINECONE CABIN', w / 2, h / 2 + 3, 40, '#f4e4c0', 'Georgia, serif'); });
    SG.put('cabin', -17.4, 2.32, cz0 - 0.09, [0, -1], 1.5, 0.36);
  }
  // inside: a bunk, a table with a lantern, shelves of tins and jars, a wood stove, a rag rug
  {
    k.place('bunkbed', cx0 + 0.1, 0, 16.6, HP, { back: true });
    { const t = k.place('table', -17.2, 0, 16.9, 0.04); k.fillShelf(t, { mug: 2, plate: 1, jar: 1 }, 0.5); }
    for (const [x, z, r] of [[-17.95, 16.9, HP], [-16.45, 16.9, -HP]]) k.place('chair', x, 0, z, r);
    k.fillShelf(k.place('woodshelf', -16.3, 0, cz1 - 0.09, PI, { back: true }), { jar: 3, beans: 3, soup: 2, kettle: 1, book: 2, radio: 1 }, 0.6);
    k.place('lantern', -17.0, 0.78, 16.75, 0.4);
    k.lamp(-17.0, 1.2, 16.75, 0xffc070, 1.1, 6);
    k.det.box('fabric', 0xb06850, 1.8, 0.01, 1.2, { x: -17.3, y: 0.006, z: 15.0, b: 0 });
    k.det.box('fabric', 0x7a90a0, 1.5, 0.012, 0.9, { x: -17.3, y: 0.008, z: 15.0, b: 0 });
    // the stove: a black box on legs, a door with a glow, the pipe up into the chimney
    const sx = cx1 - 0.6, sz = cz1 - 1.9;
    k.det.box('iron', 0x2a2826, 0.6, 0.5, 0.5, { x: sx, y: 0.5, z: sz, b: 0.02 });
    for (const [dx, dz] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]]) k.det.box('iron', 0x222222, 0.05, 0.25, 0.05, { x: sx + dx, y: 0.125, z: sz + dz, b: 0 });
    k.det.box('iron', 0xff8a3a, 0.02, 0.18, 0.26, { x: sx - 0.31, y: 0.52, z: sz, b: 0, glow: 1.4 });
    k.det.cyl('iron', 0x2a2826, 0.07, 1.9, { x: sx, y: 0.75, z: sz, seg: 8 });
    k.det.rod('iron', 0x2a2826, 0.07, 0.5, { x: sx, y: 2.62, z: sz + 0.25, ry: HP, seg: 8 });
    k.solid(sx - 0.3, 0, sz - 0.25, sx + 0.3, 0.75, sz + 0.25);
    k.lamp(sx - 0.5, 0.55, sz, 0xff8a40, 0.5, 2.5);
    for (let i = 0; i < 4; i++) k.det.cyl('bark', 0x8a7058, 0.06, 0.45, { x: sx - 0.35 - i * 0.02, y: 0.065 + (i % 2) * 0.12, z: sz + 0.55, rz: HP, rx: R(-0.1, 0.1), seg: 6 });
  }
  // round the cabin: the woodpile, the chopping block, the outhouse, the fire pit, a picnic table
  {
    for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) {
      const z = 13.7 + i * 0.27 + (r % 2) * 0.13, y = 0.1 + r * 0.18;
      if (z > 18.4) continue;
      k.det.cyl('bark', [0x8a7058, 0x7a644e, 0x96785e][(i + r) % 3], R(0.075, 0.095), R(0.5, 0.6), { x: cx0 - 0.48 + R(-0.03, 0.03), y, z, rz: HP, c: true, seg: 7 });
    }
    k.solid(cx0 - 0.8, 0, 13.6, cx0 - 0.15, 0.8, 18.45);
    k.det.box('corrugated', 0x9a7a6a, 0.9, 0.03, 5.0, { x: cx0 - 0.45, y: 0.86, z: 16.05, rz: -0.12, b: 0 });
    k.place('stump', -22.8, 0, 12.0, 0.4);
    k.place('firewood', -22.8, 0.45, 12.0, 1.2);
    for (let i = 0; i < 6; i++) { const a = R(0, TAU), d = R(0.5, 1.1); k.det.box('oldwood', 0xc8b090, R(0.08, 0.16), 0.03, R(0.04, 0.08), { x: -22.8 + Math.cos(a) * d, y: 0.015, z: 12.0 + Math.sin(a) * d, ry: R(0, TAU), b: 0 }); }
    // the outhouse
    const ox = -23.1, oz = 20.3;
    owall(k, ox - 0.65, oz - 0.65, ox + 0.65, oz - 0.65, 2.2, 'paneling', 'paneling', { t: 0.06, tintA: SID, tintB: SID, swapB: true, opens: [{ p: ox, w: 0.7, y0: 0, y1: 1.95 }] });
    owall(k, ox - 0.65, oz + 0.65, ox + 0.65, oz + 0.65, 2.0, 'paneling', 'paneling', { t: 0.06, tintA: SID, tintB: SID, swapA: true });
    owall(k, ox - 0.65, oz - 0.62, ox - 0.65, oz + 0.62, 2.1, 'paneling', 'paneling', { t: 0.06, tintA: SID, tintB: SID, swapB: true });
    owall(k, ox + 0.65, oz - 0.62, ox + 0.65, oz + 0.62, 2.1, 'paneling', 'paneling', { t: 0.06, tintA: SID, tintB: SID, swapA: true });
    k.det.box('corrugated', 0x8a7a70, 1.6, 0.03, 1.7, { x: ox, y: 2.16, z: oz, rx: -0.12, b: 0 });
    doorLeaf(k, ox - 0.345, oz - 0.65, 0.9, 0.69, 1.93, 0x7a5a3a, 'wood2', { base: 0, side: 1 });
    k.det.box('wood2', 0x9a7a5a, 1.2, 0.45, 0.6, { x: ox, y: 0.225, z: oz + 0.3, b: 0.01 });
    SG.cell('moon', 96, 96, (g, w, h) => { g.fillStyle = '#20160e'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, TAU); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(w / 2 + w * 0.17, h / 2 - h * 0.08, w * 0.36, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; });
    SG.put('moon', ox, 2.07, oz - 0.69, [0, -1], 0.2, 0.2);
    // fire pit: a ring of stones, ash, charred logs; a couple of log seats
    const fx = -17.0, fz = 6.6;
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; k.det.sphere('stone', [0x8a8680, 0x7a7670, 0x9a968e][i % 3], R(0.14, 0.2), { x: fx + Math.cos(a) * 0.62, y: 0.04, z: fz + Math.sin(a) * 0.62, sy: 0.62, sx: R(1, 1.3), ry: a, ws: 6, hs: 4 }); }
    k.decal('scorch', fx, 0, fz, 'floor', 1.3, 1.3, 0, 0.9);
    for (let i = 0; i < 3; i++) k.det.cyl('bark', 0x2a2420, 0.05, 0.5, { x: fx + R(-0.15, 0.15), y: 0.06, z: fz + R(-0.15, 0.15), rz: HP, ry: i * 1.1, c: true, seg: 6 });
    for (const [x, z, ry] of [[fx - 1.7, fz + 0.4, 1.4], [fx + 0.3, fz + 1.75, 0.1]]) { k.det.rod('bark', 0x8a7a68, 0.2, 1.5, { x, y: 0.2, z, ry, seg: 9 }); k.solid(x - 0.4, 0, z - 0.4, x + 0.4, 0.38, z + 0.4, { shadow: false }); }
    k.place('picnictable', -10.6, 0, 14.2, 0.35);
    k.place('canoe', -14.6, 0, 0.6, 0.55);
    k.place('paddle', -13.8, 0, 1.4, 1.2);
  }

  // ------------------------------------------------ the range: the bench under a tin roof, the targets, the berm
  {
    // the shooting bench (solid: you can rest things on it)
    const [bx0, bz0, bx1, bz1, top] = BENCH, bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
    for (let i = 0; i < 4; i++) k.det.box('wood2', [0x9a7a5a, 0x8e7052, 0xa48262][i % 3], bx1 - bx0, 0.07, (bz1 - bz0) / 4 - 0.008, { x: bcx, y: top - 0.035, z: bz0 + (i + 0.5) * (bz1 - bz0) / 4, b: 0.006 });
    for (const x of [bx0 + 0.15, bcx, bx1 - 0.15]) for (const z of [bz0 + 0.1, bz1 - 0.1]) k.det.box('wood2', 0x6e5640, 0.1, top - 0.07, 0.1, { x, y: (top - 0.07) / 2, z, b: 0.01 });
    k.det.box('wood2', 0x6e5640, bx1 - bx0 - 0.2, 0.08, 0.08, { x: bcx, y: 0.3, z: bcz, b: 0.01 });
    k.solid(bx0, 0, bz0, bx1, top, bz1);
    // sandbags at one end, a spent-shell tin
    for (let i = 0; i < 3; i++) k.det.sphere('canvas', 0xb8a47a, 0.14, { x: bx0 + 0.3 + i * 0.24, y: top + 0.05, z: bcz, sx: 1.1, sy: 0.45, sz: 0.8, ws: 8, hs: 5 });
    k.det.cyl('steel', 0x9a9a8a, 0.08, 0.14, { x: bx1 - 0.35, y: top, z: bcz + 0.05, seg: 10 });
    // the tin roof over the firing line
    const rz0 = 3.1, rz1 = 7.2, yF = 2.75, yB = 2.45, px = [0.35, 8.25];
    for (const x of px) for (const z of [rz0 + 0.25, rz1 - 0.25]) { const hh = z < 5 ? yF : yB; k.det.box('wood2', 0x7a6048, 0.14, hh, 0.14, { x, y: hh / 2, z, b: 0.015 }); k.solid(x - 0.07, 0, z - 0.07, x + 0.07, hh, z + 0.07, { shadow: false }); }
    for (const [z, hh] of [[rz0 + 0.25, yF], [rz1 - 0.25, yB]]) k.det.box('wood2', 0x6a5440, 8.3, 0.2, 0.14, { x: 4.3, y: hh - 0.06, z, b: 0.01 });
    const D = rz1 - rz0, dy = yB - yF, ln = Math.hypot(D, dy);
    k.rect('corrugated', [-0.05, yF + 0.04, rz0], [8.7, 0, 0], [0, dy, D], [0, D / ln, -dy / ln], (x, y, z) => [x, z], { step: 0.7, tint: [0.78, 0.8, 0.82] });
    k.rect('paneling', [-0.05, yF + 0.01, rz0], [8.7, 0, 0], [0, dy, D], [0, -D / ln, dy / ln], (x, y, z) => [z, x], { step: 0.7, tint: [1.15, 1.0, 0.82] });
    k.shade(0, yB - 0.1, rz0 + 0.1, 8.6, yF, rz1 - 0.1);
    // the button stand: a post with a tilted top, START (green) and RESET (red)
    const [lx, lz] = LECTERN;
    k.det.box('wood2', 0x7a6048, 0.14, 0.94, 0.14, { x: lx, y: 0.47, z: lz, b: 0.015 });
    k.det.box('paint', 0x2a3a2e, 0.56, 0.05, 0.26, { x: lx, y: 0.965, z: lz, b: 0.01 });
    k.det.box('paint', 0x2a3a2e, 0.3, 0.02, 0.3, { x: lx, y: 0.01, z: lz, b: 0.005 });
    k.solid(lx - 0.1, 0, lz - 0.1, lx + 0.1, 0.99, lz + 0.1, { shadow: false });
    for (const dx of [-0.13, 0.13]) k.det.cyl('steel', 0x2a2a2a, 0.085, 0.01, { x: lx + dx, y: 0.99, z: lz, seg: 14 });
    SG.cell('start', 128, 40, (g, w, h) => { g.fillStyle = '#1e5a2a'; g.fillRect(0, 0, w, h); txt(g, 'START', w / 2, h / 2 + 1, 26, '#e8ffe8'); });
    SG.cell('reset', 128, 40, (g, w, h) => { g.fillStyle = '#7a1e1a'; g.fillRect(0, 0, w, h); txt(g, 'RESET', w / 2, h / 2 + 1, 26, '#ffe8e4'); });
    SG.put('start', lx - 0.13, 0.955, lz + 0.131, [0, 1], 0.2, 0.04);
    SG.put('reset', lx + 0.13, 0.955, lz + 0.131, [0, 1], 0.2, 0.04);
    // the rules, on the left roof post, facing you
    SG.cell('rules', 256, 300, (g, w, h) => {
      wood(g, w, h, '#efe2c4', 0.08);
      txt(g, 'PINECONE', w / 2, 34, 30, '#5a3a20', 'Georgia, serif'); txt(g, 'RIDGE RANGE', w / 2, 66, 26, '#5a3a20', 'Georgia, serif');
      g.fillStyle = '#8a5a30'; g.fillRect(30, 88, w - 60, 3);
      const L = ['1. Hit START', '2. Shoot every bottle,', '    can, pot & pan', '3. Beat your best!', '', 'RESET puts them back'];
      g.textAlign = 'left'; g.font = 'bold 22px "Trebuchet MS", sans-serif'; g.fillStyle = '#3a2a1a'; L.forEach((s, i) => g.fillText(s, 22, 124 + i * 30));
    });
    SG.put('rules', 0.35, 1.55, rz0 + 0.33, [0, 1], 0.46, 0.54);
    // the range sign at the trail's end
    k.det.box('wood2', 0x6e5640, 0.12, 2.3, 0.12, { x: -1.6, y: 1.15, z: 7.0, b: 0.01 }); k.det.box('wood2', 0x6e5640, 0.12, 2.3, 0.12, { x: -0.2, y: 1.15, z: 7.9, b: 0.01 });
    k.solid(-1.66, 0, 6.94, -1.54, 2.3, 7.06, { shadow: false }); k.solid(-0.26, 0, 7.84, -0.14, 2.3, 7.96, { shadow: false });
    SG.cell('range', 512, 150, (g, w, h) => { wood(g, w, h, '#7a5432'); txt(g, 'PINECONE RIDGE', w / 2, 52, 50, '#f6e8c8', 'Georgia, serif'); txt(g, 'SHOOTING RANGE', w / 2, 112, 36, '#ffd36a'); });
    SG.put('range', -0.9 - 0.55 * 0.02, 1.95, 7.45 + 0.83 * 0.02, [-0.55, 0.83], 1.65, 0.48);
    SG.put('range', -0.9 + 0.55 * 0.02, 1.95, 7.45 - 0.83 * 0.02, [0.55, -0.83], 1.65, 0.48);
    k.det.box('wood2', 0x6a4e34, 1.72, 0.54, 0.05, { x: -0.9, y: 1.95, z: 7.45, ry: Math.atan2(-0.55, 0.83), b: 0.01 });

    // the lane: split-rail fences down both sides, distance markers
    for (const x of [LANE[0], LANE[2]]) {
      const z0 = LANE[1] + 0.6, z1 = LANE[3] - 0.2, n = Math.round((z1 - z0) / 2.6);
      for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; k.det.box('oldwood', 0x8a7a68, 0.12, 1.15, 0.12, { x, y: 0.575, z, ry: R(-0.2, 0.2), b: 0.015 }); }
      for (const y of [0.5, 0.95]) for (let i = 0; i < n; i++) { const za = z0 + (z1 - z0) * i / n, zb = z0 + (z1 - z0) * (i + 1) / n; k.det.rod('bark', [0x9a8a76, 0x8a7a68][i % 2], 0.045, zb - za + 0.2, { x: x + (y > 0.7 ? 0.03 : -0.03), y: y + R(-0.03, 0.03), z: (za + zb) / 2, ry: HP, rx: R(-0.03, 0.03), seg: 6 }); }
      k.solid(x - 0.06, 0, z0, x + 0.06, 1.15, z1, { shadow: false });
    }
    for (const [z, m] of [[Z_PLANK, 10], [Z_LOG, 15], [Z_HANG, 20], [Z_FENCE, 25]]) {
      SG.cell('d' + m, 96, 64, (g, w, h) => { g.fillStyle = '#f2ead6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a2a1a'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); txt(g, m + ' m', w / 2, h / 2 + 2, 30, '#2a1a10'); });
      SG.put('d' + m, LANE[0] + 0.08, 1.25, z, [1, 0], 0.3, 0.2);
      k.det.box('oldwood', 0x8a7a68, 0.1, 1.4, 0.1, { x: LANE[0] + 0.02, y: 0.7, z: z - 0.18, b: 0.01 });
    }
    // 10 m: bottles on a plank across three stumps
    for (const x of [1.2, 4.5, 7.8]) k.place('stump', x, 0, Z_PLANK, R(0, TAU));
    k.det.box('oldwood', 0xb8a488, 7.4, 0.05, 0.22, { x: 4.5, y: 0.475, z: Z_PLANK, b: 0.006 });
    // 15 m: cans on a hewn log
    k.det.rod('bark', 0x8a7a68, 0.22, 7.8, { x: 4.5, y: 0.2, z: Z_LOG, seg: 12 });
    k.det.box('wood', 0xc8a878, 7.7, 0.02, 0.18, { x: 4.5, y: 0.42, z: Z_LOG, b: 0 });
    for (const x of [0.6, 8.4]) k.det.cyl('endgrain', 0xd8c098, 0.215, 0.01, { x, y: 0.2, z: Z_LOG, rz: HP, c: true, seg: 12 });
    k.solid(0.6, 0, Z_LOG - 0.22, 8.4, 0.42, Z_LOG + 0.22);
    // 20 m: the hanging frame (pots and pans on strings)
    for (const x of [0.5, 8.5]) {
      k.det.box('wood2', 0x7a6048, 0.18, 2.5, 0.18, { x, y: 1.25, z: Z_HANG, b: 0.015 });
      k.solid(x - 0.09, 0, Z_HANG - 0.09, x + 0.09, 2.5, Z_HANG + 0.09);
      const s = x < 4 ? 1 : -1;
      k.det.box('wood2', 0x7a6048, 0.1, 0.9, 0.1, { x: x + s * 0.28, y: 1.95, z: Z_HANG, rz: -s * 0.75, b: 0.01 });
      for (const dz of [-0.55, 0.55]) k.det.box('wood2', 0x7a6048, 0.1, 1.0, 0.1, { x, y: 0.4, z: Z_HANG + dz * 0.6, rx: -Math.sign(dz) * 0.6, b: 0.01 });
    }
    k.det.box('wood2', 0x6e5640, 8.6, 0.16, 0.16, { x: 4.5, y: 2.36, z: Z_HANG, b: 0.012 });
    for (const x of [1.5, 3.0, 4.5, 6.0, 7.5]) k.det.torus('steel', 0x8a8a8a, 0.03, 0.006, { x, y: HANG_Y + 0.05, z: Z_HANG, rs: 4, ts: 10 });
    // 25 m: bottles on fence posts
    for (const x of [0.5, 1.5, 3.5, 5.5, 7.5, 8.5]) k.det.box('oldwood', 0x8a7a68, 0.12, x % 2 ? 1.1 : 0.95, 0.12, { x, y: (x % 2 ? 1.1 : 0.95) / 2, z: Z_FENCE, b: 0.01 });
    for (const y of [0.45, 0.85]) k.det.rod('bark', 0x9a8a76, 0.04, 8.2, { x: 4.5, y, z: Z_FENCE + 0.08, seg: 6 });
    // the berm: a long bank of earth with grass on its back and top
    {
      const [x0, z0, x1, z1] = [BERM[0] + 0.5, BERM[1] + 0.4, BERM[2] - 0.5, BERM[3]], nx = 30, nzs = 10, Bd = k.bucket('dirt'), Bg = k.bucket('grass');
      const hh = (x, t) => { const e = Math.min(1, (x - x0) / 2.2, (x1 - x) / 2.2); return Math.max(0, 2.4 * Math.max(0, e) ** 0.7 * Math.sin(PI * t) ** 0.8 * (0.92 + 0.16 * nz(x, t * 9, 0.6))); };
      for (const [Bk, t0, t1, tint] of [[Bd, 0, 0.55, [0.74, 0.62, 0.48]], [Bg, 0.5, 1, [0.62, 0.72, 0.46]]]) {
        const base = Bk.n;
        for (let j = 0; j <= nzs; j++) for (let i = 0; i <= nx; i++) {
          const x = x0 + (x1 - x0) * i / nx, t = t0 + (t1 - t0) * j / nzs, z = z1 - (z1 - z0) * t, y = hh(x, t);
          const dxh = (hh(x + 0.3, t) - hh(x - 0.3, t)) / 0.6, dzh = -(hh(x, t + 0.02) - hh(x, t - 0.02)) / (0.04 * (z1 - z0)), l = Math.hypot(dxh, 1, dzh);
          Bk.v(x, y, z, -dxh / l, 1 / l, -dzh / l, x / 1.5, -z / 1.5, tintMul(tint, 0.85 + 0.3 * nz(x, z, 0.5)));
        }
        for (let j = 0; j < nzs; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + nx + 1; Bk.I.push(a, a + 1, b, a + 1, b + 1, b); }
      }
      k.solid(x0 + 1, 0, z0 + 0.6, x1 - 1, 1.9, z1 - 0.6);
      for (let i = 0; i < 30; i++) { const x = R(x0 + 1.5, x1 - 1.5), t = R(0.4, 0.85); tuft(k, x, z1 - (z1 - z0) * t, 1.1, [0.6, 0.7, 0.42], hh(x, t) - 0.04); }
    }
    // the targets' scuffed ground; spent shells by the bench
    for (const z of [Z_PLANK, Z_LOG, Z_HANG, Z_FENCE]) for (let i = 0; i < 4; i++) k.decal('mud', R(1, 8), 0, z + R(-0.7, 0.7), 'floor', R(0.6, 1.2), R(0.5, 1.0), R(0, TAU), 0.55);
    for (let i = 0; i < 40; i++) k.det.cyl('foil', 0xd8a84a, 0.0055, 0.022, { x: R(1.2, 7.4), y: 0.006, z: R(4.5, 6.8), rz: HP, ry: R(0, TAU), c: true, seg: 5 });
    // a few spare things to throw: a crate of empties, firewood, cans by the bench
    k.place('crate', 0.0, 0, 5.0, 0.2);
    for (const [x, r] of [[6.75, 0.1], [6.95, 1.1], [7.15, 2.0]]) k.place('bottle', x, BENCH[4], 4.1, r);
    k.place('soda', 6.5, BENCH[4], 3.95, 0.4);
    k.scatter(8.6, 5.6, 9.4, 7.0, { firewood: 2, log: 1 }, 3, { pad: 0.1 });
    k.place('bucket', 8.9, 0, 3.6, 0.4);
    k.place('cooler', 1.4, 0, 6.8, -0.2);
    k.place('campchair', 6.6, 0, 6.6, PI + 0.3);
    // the stopwatch board on two posts by the lane, turned to face the bench
    const cY = Math.cos(BOARD.yaw), sY = Math.sin(BOARD.yaw), nX = sY, nZ = cY;
    for (const s of [-1.42, 1.42]) { const x = BOARD.x + cY * s - nX * 0.06, z = BOARD.z - sY * s - nZ * 0.06; k.det.box('wood2', 0x6e5640, 0.14, BOARD.y + 0.85, 0.14, { x, y: (BOARD.y + 0.85) / 2, z, ry: BOARD.yaw, b: 0.015 }); k.solid(x - 0.08, 0, z - 0.08, x + 0.08, 3, z + 0.08, { shadow: false }); }
    k.det.box('wood2', 0x3a3026, BOARD.w + 0.18, BOARD.h + 0.18, 0.06, { x: BOARD.x - nX * 0.03, y: BOARD.y, z: BOARD.z - nZ * 0.03, ry: BOARD.yaw, b: 0.01 });
    k.det.box('corrugated', 0x8a8a88, BOARD.w + 0.5, 0.03, 0.5, { x: BOARD.x + nX * 0.12, y: BOARD.y + BOARD.h / 2 + 0.22, z: BOARD.z + nZ * 0.12, ry: BOARD.yaw, rx: 0.22, b: 0 });
    k.shade(BOARD.x - 0.3, BOARD.y - 0.5, BOARD.z - 0.3, BOARD.x + 0.3, BOARD.y + 0.6, BOARD.z + 0.3);
  }

  // ------------------------------------------------ trees: pines and aspens round the valley, a few near the cabin
  {
    const spots = [];
    const tryTree = (x, z, minD) => { if (Math.max(Math.abs(x), Math.abs(z)) > H - 0.6 || busy(x, z, 0.6) || inR([-9, -27, 17, -18], x, z)) return false; if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < minD)) return false; spots.push([x, z]); return true; };
    // the forest edge all round
    for (let i = 0; i < 260 && spots.length < 70; i++) {
      const side = i % 4, t = R(-H + 1, H - 1), d = R(H - 5, H - 0.8), x = side === 0 ? t : side === 1 ? t : side === 2 ? d : -d, z = side === 0 ? -d : side === 1 ? d : t;
      if (tryTree(x, z, 2.6)) conifer(k, x, z, R(0.8, 1.25), { lo: i % 3 === 0, solid: true, leaf: tintMul(CONIFER, R(0.85, 1.1)) });
    }
    // clumps in the meadow
    for (let [cx, cz, n] of [[-6, -8, 5], [-14, -12, 6], [16, -6, 5], [15, 10, 6], [-4, 20, 4], [10, 18, 5], [-22, 0, 3], [18, -18, 4]]) {
      for (let i = 0; i < n * 3 && n > 0; i++) { const x = cx + R(-3.5, 3.5), z = cz + R(-3.5, 3.5); if (tryTree(x, z, 2.4)) { n--; conifer(k, x, z, R(0.75, 1.2), { solid: true }); } }
    }
    // aspens: pale trunks, light leaves (by the cabin and the creek)
    for (const [x, z] of [[-11.5, 17.5], [-12.5, 21.5], [-9.0, 19.0], [-24.0, 9.5], [-13.0, -3.0], [-8.5, 2.0], [2.5, 14.0], [5.5, 11.5], [-1.0, 25.0]]) {
      if (!tryTree(x, z, 1.5)) continue;
      broadleaf(k, x, z, R(0.62, 0.8), { h: R(6.5, 8.5), leaf: tintMul([0.74, 0.86, 0.42], R(0.9, 1.08)), wide: 0.75 });
    }
    for (let i = 0; i < 26; i++) { const x = R(-H + 2, H - 2), z = R(-H + 2, H - 2); if (!busy(x, z, 0.4)) shrub(k, x, z, R(0.8, 1.4), tintMul([0.5, 0.62, 0.38], R(0.85, 1.1))); }
  }
  // rocks, grass, wildflowers
  for (let i = 0; i < 46; i++) { const x = R(-H + 1, H - 1), z = R(-H + 1, H - 1); if (busy(x, z, 0.3)) continue; const big = k.rand() < 0.2; rock(k, x, z, big ? R(0.7, 1.2) : R(0.15, 0.4), big); }
  for (const [x, z, s] of [[11.5, -2.5, 1.6], [12.6, -0.8, 0.9], [-20, -6, 1.4], [20, 4, 1.2]]) { if (!busy(x, z)) { rock(k, x, z, s, true); for (let i = 0; i < 4; i++) tuft(k, x + R(-s, s) * 1.3, z + R(-s, s) * 1.3, 1.2); } }
  const FL = [0xf2d23a, 0xffffff, 0xb070d8, 0xe8584a, 0x7a9af0, 0xf0a030];
  for (let i = 0; i < 420; i++) {
    const x = R(-H + 0.5, H - 0.5), z = R(-H + 0.5, H - 0.5);
    if (inR(CAB, x, z, 0.3) || inR(PORCH, x, z, 0.2) || inR(PAD, x, z) || dPoly(TRAIL, x, z) < 0.75 || dPoly(CREEK, x, z) < 1.2 || inR([BENCH[0] - 1, BERM[1], BENCH[2] + 2, BERM[3]], x, z)) continue;
    tuft(k, x, z, R(0.8, 1.4), tintMul([0.62, 0.74, 0.42], R(0.85, 1.1)));
    if (i % 3 === 0) { const c = FL[(nz(x, z, 0.08) * FL.length * 1.7 | 0) % FL.length]; for (let j = 0; j < 3; j++) k.det.sphere('plush', c, R(0.018, 0.03), { x: x + R(-0.12, 0.12), y: R(0.16, 0.3), z: z + R(-0.12, 0.12), ws: 5, hs: 3, sy: 0.6 }); }
  }
  // lane grass tufts along the fences (left long), flowers at the berm
  for (let i = 0; i < 40; i++) { const x = k.rand() < 0.5 ? R(LANE[0] + 0.05, LANE[0] + 0.5) : R(LANE[2] - 0.5, LANE[2] - 0.05), z = R(LANE[1] + 1, LANE[3] - 0.5); tuft(k, x, z, 1.3); }

  // after the bake: glass, signs, and the range's moving parts (they want the baked light)
  const fin = k.finish.bind(k);
  k.finish = () => {
    fin();
    glassList.make(); SG.make();
    RANGE = makeRange(k, rangeLayout());
    return k;
  };
}
// wood-grain plank background for a painted sign
function wood(g, w, h, col, grain = 0.12) {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i += 3) { g.fillStyle = `rgba(0,0,0,${Math.random() * grain})`; g.fillRect(0, i, w, 1 + Math.random() * 2); }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
}
function txt(g, s, x, y, size, col, font = '"Trebuchet MS", "Avenir Next", sans-serif') {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${size}px ${font}`;
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillText(s, x + 1.5, y + 1.5); g.fillStyle = col; g.fillText(s, x, y);
}
// where the targets go (for ../range.js)
function rangeLayout() {
  const bottles = [], cans = [], hangers = [];
  ['beer', 'wine', 'pop', 'beer', 'pop', 'wine'].forEach((kind, i) => bottles.push({ kind, x: 1.4 + i * 1.24, y: 0.5, z: Z_PLANK + (i % 2 ? 0.03 : -0.03) }));
  ['wine', 'beer', 'pop', 'beer'].forEach((kind, i) => bottles.push({ kind, x: 1.5 + i * 2, y: 1.1, z: Z_FENCE }));
  ['soda', 'beans', 'soda', 'beans', 'soda', 'soda', 'beans'].forEach((kind, i) => cans.push({ kind, x: 1.25 + i * 1.08, y: 0.43, z: Z_LOG + (i % 2 ? 0.02 : -0.02), tint: kind === 'soda' && i % 4 === 2 ? [0.55, 0.75, 1.15] : [1, 1, 1] }));
  [['pan', 1.5, 0.5, 1.25, 294], ['pot', 3.0, 0.42, 1.15, 392], ['pan', 4.5, 0.55, 1.0, 440], ['pot', 6.0, 0.48, 0.95, 523], ['pan', 7.5, 0.6, 0.85, 587]]
    .forEach(([kind, x, len, s, f0], i) => hangers.push({ kind, x, y: HANG_Y, z: Z_HANG, len, s, f0, ry: kind === 'pot' ? 0.4 * i : 0 }));
  const supports = [
    [0.8, Z_PLANK - 0.11, 8.2, Z_PLANK + 0.11, 0.5],
    [0.6, Z_LOG - 0.09, 8.4, Z_LOG + 0.09, 0.43],
    [0.6, Z_LOG - 0.22, 8.4, Z_LOG + 0.22, 0.38],
    [BENCH[0], BENCH[1], BENCH[2], BENCH[3], BENCH[4]],
    ...[1.5, 3.5, 5.5, 7.5].map(x => [x - 0.07, Z_FENCE - 0.07, x + 0.07, Z_FENCE + 0.07, 1.1]),
    ...[1.2, 4.5, 7.8].map(x => [x - 0.25, Z_PLANK - 0.25, x + 0.25, Z_PLANK + 0.25, 0.45]),
  ];
  const [lx, lz] = LECTERN;
  return {
    bottles, cans, hangers, supports, creek: CREEK,
    board: { pos: [BOARD.x + Math.sin(BOARD.yaw) * 0.012, BOARD.y, BOARD.z + Math.cos(BOARD.yaw) * 0.012], yaw: BOARD.yaw, w: BOARD.w, h: BOARD.h },
    buttons: [{ kind: 'start', x: lx - 0.13, y: 0.995, z: lz }, { kind: 'reset', x: lx + 0.13, y: 0.995, z: lz }],
    trees: [[-14, -12], [16, -6], [15, 10], [-6, -8], [10, 18], [-22, 0]],
  };
}

let RANGE = null, WATER = null;
export const rangeNow = () => RANGE;   // (for poking at it in the console)
export default {
  key: 'range', name: 'Mountain Range',
  blurb: 'A cabin in a quiet mountain valley and a trail to a shooting range: bottles, cans, pots and pans. Hit START and beat your time. Nobody else here.',
  half: H, ceil: 8, seed: 4242,
  bg: 0x9ccbee, fog: [0xc6d8e6, 40, 125],
  hemi: [0xffffff, 0x86a868, 2.0], sun: [0xfff0d0, 1.7],
  amb: 'birds',
  peaceful: true,                                  // no dummies, no folk, no survival or brawls here
  playerStart: START,
  table: [TABLE_AT[0], TABLE_AT[1], 1, false],     // the guns go on the porch table (the map draws its own)
  dummySpots: [], survivalSpots: [],
  shot: { pos: [6.9, 1.75, 7.0], look: [1.8, 1.1, -14] },
  song: rangeSong,
  build(k) { RANGE = null; build(k); },
  attach(ctx) { RANGE?.attach(ctx); },
  frame(t, dt) { RANGE?.frame(t, dt); WATER?.(Math.min(0.05, dt || 0.016)); },
  ray(o, d, maxT) { return RANGE?.ray(o, d, maxT) ?? null; },
};
