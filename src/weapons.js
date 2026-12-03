// The guns, blades and other weapons, modelled like the hammer and the saw.
// Everything here is measured in metres: f = how far forward (-Z) from the grip,
// y = up, x = to the right. Each weapon's parts are joined together, one shape
// for each material, so even the detailed ones are cheap to draw in a headset.
import * as THREE from '../vendor/three.module.js';
import { toolMats, loft } from './handtools.js?v=47';

const V2 = THREE.Vector2, V3 = THREE.Vector3, X = new V3(1, 0, 0), Y = new V3(0, 1, 0);
const PI = Math.PI, mix = (a, b, t) => a + (b - a) * t, smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// turn the triangles round if a closed shape came out inside out
function outward(g) {
  const p = g.attributes.position, I = g.index, n = I ? I.count : p.count, a = new V3(), b = new V3(), c = new V3(), at = k => I ? I.getX(k) : k;
  let vol = 0;
  for (let k = 0; k < n; k += 3) { a.fromBufferAttribute(p, at(k)); b.fromBufferAttribute(p, at(k + 1)); c.fromBufferAttribute(p, at(k + 2)); vol += a.dot(b.cross(c)); }
  if (vol < 0 && I) { for (let k = 0; k < n; k += 3) { const t = I.getX(k + 1); I.setX(k + 1, I.getX(k + 2)); I.setX(k + 2, t); } const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
  return g;
}
// an outline with rounded corners: [f, y, radius]
function outline(pts, Kind = THREE.Shape) {
  const s = new Kind(), n = pts.length, p = i => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = p(i), [px, py] = p(i - 1), [nx, ny] = p(i + 1), la = Math.hypot(px - x, py - y), lb = Math.hypot(nx - x, ny - y), k = Math.min(r, la * 0.49, lb * 0.49);
    const ax = x + (px - x) / la * k, ay = y + (py - y) / la * k;
    i ? s.lineTo(ax, ay) : s.moveTo(ax, ay);
    if (k > 0) s.quadraticCurveTo(x, y, x + (nx - x) / lb * k, y + (ny - y) / lb * k);
  }
  s.closePath();
  return s;
}

class Build {
  constructor() { this.parts = {}; }
  // Adds a shape. Its picture is laid on from whichever side each bit faces, with the
  // grain running along the weapon. worn: lighten the bevelled corners.
  add(mat, g, { worn = true, uv = true, shade = 1, tall = false } = {}) {
    g = g.index ? g.toNonIndexed() : g;
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, U = new Float32Array(n * 2), C = new Float32Array(n * 3), a = new V3(), b = new V3(), c = new V3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c).normalize();
      const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z), big = Math.max(x, y, z), k = shade * (worn && big < 0.93 && big > 0.6 ? 1.75 : 1);
      for (let j = i; j < i + 3; j++) {
        if (uv && tall) { U[j * 2] = (P.getX(j) + P.getZ(j)) * 5.5; U[j * 2 + 1] = P.getY(j) * 4; }
        else if (uv) { const px = P.getX(j), py = P.getY(j), pz = P.getZ(j); U[j * 2] = (z === big ? px : x === big ? py : px) * 5.5; U[j * 2 + 1] = (z === big ? py : pz) * 4; }
        else { U[j * 2] = g.attributes.uv.getX(j); U[j * 2 + 1] = g.attributes.uv.getY(j); }
        C[j * 3] = C[j * 3 + 1] = C[j * 3 + 2] = k;
      }
    }
    (this.parts[mat] ??= []).push([P.array, N.array, U, C]);
    return this;
  }
  // a side-on outline, w thick, with bevelled edges
  side(mat, pts, w, o = {}) {
    const bev = Math.min(o.bevel ?? 0.0014, w * 0.3), s = outline(pts);
    for (const h of o.holes ?? []) s.holes.push(outline(h, THREE.Path));
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: o.round ?? 1, curveSegments: o.curve ?? 5 });
    g.translate(0, 0, -(w - 2 * bev) / 2); g.rotateY(PI / 2); g.translate(o.x ?? 0, 0, 0);
    return this.add(mat, g, { worn: !o.round, ...o });
  }
  // a bevelled block
  box(mat, w, h, l, x, y, f, o = {}) {
    const b = Math.min(o.bevel ?? 0.0012, h * 0.3, l * 0.3), s = outline([[-l / 2, -h / 2, o.r], [l / 2, -h / 2, o.r], [l / 2, h / 2, o.r], [-l / 2, h / 2, o.r]]);
    const bz = Math.min(b, w * 0.3), g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * bz, bevelEnabled: true, bevelThickness: bz, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -(w - 2 * bz) / 2); g.rotateY(PI / 2);
    if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry);
    return this.add(mat, g.translate(x, y, -f), o);
  }
  // Something turned on a lathe, lying along the weapon: [f, radius] from one end to the other.
  // With loop on, the outline comes back inside to make it hollow.
  tube(mat, pts, o = {}) {
    const p = pts.map(([f, r]) => new V2(Math.max(0, r), f));
    if (o.loop) p.push(p[0].clone()); else { if (p[0].x > 0) p.unshift(new V2(0, p[0].y)); if (p[p.length - 1].x > 0) p.push(new V2(0, p[p.length - 1].y)); }
    // corners stay crisp: every straight stretch is its own piece
    const seg = o.seg ?? 20, sm = !!o.smooth, all = [], g0 = sm ? [p] : p.slice(1).map((q, i) => [p[i], q]);
    for (const run of g0) { if (run.length === 2 && run[0].distanceTo(run[1]) < 1e-6) continue; all.push(new THREE.LatheGeometry(run, seg)); }
    const g = outward(join(all)); g.rotateX(-PI / 2);
    if (o.sx || o.sy) g.scale(o.sx ?? 1, o.sy ?? 1, 1);
    if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry);
    return this.add(mat, g.translate(o.x ?? 0, o.y ?? 0, -(o.f ?? 0)), { worn: false, ...o });
  }
  // a barrel you can look down
  barrel(mat, f0, f1, r, bore, o = {}) {
    const c = Math.min(0.0015, (r - bore) * 0.4);
    this.tube(mat, [[f0, r], [f1 - c, r], [f1, r - c], [f1, bore], [f1 - 0.03, bore], [f1 - 0.03, 0.0001], [f0, 0.0001]], { loop: true, ...o });
    return this.tube('dark', [[f1 - 0.0295, bore * 0.98], [f1 - 0.029, bore * 0.98]], { seg: 12, ...o });
  }
  // a pin or screw going across
  pin(mat, r, w, x, y, f, slot = false) {
    this.add(mat, new THREE.CylinderGeometry(r, r, w, 14).rotateZ(PI / 2).translate(x, y, -f), { worn: false, shade: 1.15 });
    if (slot) this.box('dark', w + 0.0006, r * 0.28, r * 1.5, x, y, f, { rx: f * 70 % 3, bevel: 0.0001 });
    return this;
  }
  // a smooth solid: [f, y, half width, half height, squareness]
  solid(mat, rings, o = {}) {
    return this.add(mat, loft(rings.map(([f, y, rx, ry, n = 2.4]) => ({ at: new V3(o.x ?? 0, y, -f), x: rx, y: ry, n, side: X, up: Y })), o.seg ?? 24, o.len ?? 1), { worn: false, uv: !o.ownUv, ...o });
  }
  // the same thing standing up (a grip): [y, f, half width, half depth, squareness]
  upright(mat, rings, o = {}) {
    const Zv = new V3(0, 0, 1);
    return this.add(mat, loft(rings.map(([y, f, rx, rz, n = 2.8]) => ({ at: new V3(o.x ?? 0, y, -f), x: rx, y: rz, n, side: X, up: Zv })), o.seg ?? 20), { worn: false, tall: true, ...o });
  }
  // bent wire or tube through points [f, y, x]
  wire(mat, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(([f, y, x = 0]) => new V3(x, y, -f)), !!o.closed, 'centripetal');
    return this.add(mat, new THREE.TubeGeometry(c, o.n ?? pts.length * 5, r, o.seg ?? 7, !!o.closed), { worn: false, ...o });
  }
  guard(f0, f1, top, drop, mat = 'park') {
    const m = (f0 + f1) / 2, w = (f1 - f0) / 2, pts = [];
    for (let i = 0; i <= 10; i++) { const a = i / 10 * PI; pts.push([m + Math.cos(a) * w, top - Math.sin(a) ** 0.6 * drop]); }
    this.wire(mat, pts, 0.0023, { n: 24 });
    return this.side('blued', [[m - 0.004, top + 0.004], [m + 0.004, top + 0.004], [m + 0.0015, top - drop * 0.35, 0.004], [m + 0.005, top - drop * 0.72, 0.001], [m + 0.0015, top - drop * 0.74, 0.001], [m - 0.003, top - drop * 0.35, 0.004]], 0.0055, { bevel: 0.0008 });
  }
  // raised ribs, for grip
  ribs(mat, n, f, step, w, h, y, o = {}) { for (let i = 0; i < n; i++) this.box(mat, w, h, step * 0.52, o.x ?? 0, y, f + i * step, { bevel: 0.0005, ...o }); return this; }
  rail(f0, f1, y, w = 0.021) {
    this.box('park', w * 0.75, 0.004, f1 - f0, 0, y, (f0 + f1) / 2);
    const n = Math.floor((f1 - f0) / 0.0102); for (let i = 0; i < n; i++) this.box('park', w, 0.0042, 0.0052, 0, y + 0.0036, f0 + 0.005 + i * 0.0102, { bevel: 0.0008 });
    return this;
  }
  // A blade, edge down: top(f) and edge(f) are the spine and the edge, ridge is how far
  // down the flat gives way to the ground edge, t(f) how thick it is.
  blade(mat, edgeMat, f0, f1, top, edge, ridge, t, N = 40, whole = false) {
    const strips = [[], []];
    const ring = f => { const a = top(f), e = edge(f), r = mix(a, e, ridge), h = t(f) / 2; return [[0, a + Math.min(0.0006, h * 0.3)], [h * 0.8, a], [h, r], [0, e], [-h, r], [-h * 0.8, a]]; };
    const quad = (o, A, B, C, D) => o.push(A, B, C, A, C, D);
    for (let i = 0; i < N; i++) {
      const fa = mix(f0, f1, i / N), fb = mix(f0, f1, (i + 1) / N), a = ring(fa), b = ring(fb);
      const pt = (R, f, j) => { const [x, y] = R[j]; return { p: [x, y, -f], uv: [(f - f0) / (f1 - f0), Math.max(0, Math.min(1, (top(f) - y) / Math.max(1e-5, top(f) - edge(f))))] }; };
      for (let j = 0; j < 6; j++) { const k = (j + 1) % 6; quad(strips[j === 2 || j === 3 ? 1 : 0], pt(a, fa, j), pt(b, fb, j), pt(b, fb, k), pt(a, fa, k)); }
    }
    for (const [si, list] of strips.entries()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(q => q.p), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(list.flatMap(q => q.uv), 2));
      // smooth along it, crisp across it
      const p = g.attributes.position, nrm = new Float32Array(p.count * 3), A = new V3(), B = new V3(), C = new V3();
      for (let i = 0; i < p.count; i += 6) {
        A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 5).sub(A);
        const n = B.cross(C).normalize(), mid = p.getX(i) + p.getX(i + 5); if (n.x * mid < 0) { n.negate(); for (const [u, v] of [[1, 2], [4, 5]]) for (const at of [p, g.attributes.uv]) for (let k = 0; k < at.itemSize; k++) { const q = at.array; const a0 = (i + u) * at.itemSize + k, b0 = (i + v) * at.itemSize + k; [q[a0], q[b0]] = [q[b0], q[a0]]; } }
        for (let j = i; j < i + 6; j++) { nrm[j * 3] = n.x; nrm[j * 3 + 1] = n.y; nrm[j * 3 + 2] = n.z; }
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      this.add(si && !whole ? edgeMat : mat, g, { worn: false, uv: !whole });
    }
    return this;
  }
  done() {
    return Object.entries(this.parts).map(([mat, list]) => {
      const g = new THREE.BufferGeometry();
      for (const [k, [name, size]] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]].entries()) {
        const out = new Float32Array(list.reduce((n, q) => n + q[k].length, 0)); let o = 0;
        for (const q of list) { out.set(q[k], o); o += q[k].length; }
        g.setAttribute(name, new THREE.BufferAttribute(out, size));
      }
      g.computeBoundingSphere();
      return [mat, g];
    });
  }
}
function join(list) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3, A = g.attributes;
    pos.push(...A.position.array); nor.push(...A.normal.array); uv.push(...A.uv.array);
    for (const i of g.index.array) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// a moulded pistol grip raked back, like the ones on the long guns
const pistolGrip = (b, f = -0.010, top = 0.004, mat = 'grip') => b.upright(mat, [[top, f + 0.006, 0.0135, 0.024, 3], [top - 0.014, f + 0.001, 0.0132, 0.0205], [top - 0.036, f - 0.005, 0.0148, 0.0205], [top - 0.062, f - 0.011, 0.0150, 0.0215], [top - 0.084, f - 0.016, 0.0150, 0.0225], [top - 0.092, f - 0.018, 0.0142, 0.0215]]);

const MAKE = {
  pistol(b) {
    b.side('blued', [[-0.026, 0.028], [0.168, 0.028], [0.170, 0.044, 0.003], [0.166, 0.0585, 0.005], [-0.022, 0.0585, 0.005], [-0.028, 0.046, 0.004]], 0.0265, { bevel: 0.0034 });
    b.ribs('blued', 8, -0.018, 0.0048, 0.0278, 0.021, 0.0435).ribs('blued', 5, 0.132, 0.0048, 0.0278, 0.021, 0.0435);
    b.box('nickel', 0.0272, 0.0115, 0.034, 0.0004, 0.0500, 0.052, { bevel: 0.0012 }); b.box('dark', 0.0278, 0.0016, 0.034, 0.0004, 0.0440, 0.052);
    b.barrel('nickel', 0.150, 0.1765, 0.0074, 0.0048, { y: 0.0445 }); b.tube('park', [[0.150, 0.0042], [0.1725, 0.0042], [0.1735, 0.0030]], { y: 0.0335, seg: 12 });
    b.side('poly', [[-0.034, 0.030, 0.002], [-0.040, 0.022, 0.003], [-0.030, 0.012, 0.004], [0.030, 0.006], [0.072, 0.008, 0.003], [0.078, 0.014, 0.003], [0.160, 0.0145, 0.002], [0.164, 0.029, 0.001]], 0.0255, { bevel: 0.002 });
    b.ribs('poly', 4, 0.105, 0.0095, 0.0200, 0.0035, 0.0135);
    b.upright('grip', [[0.014, -0.004, 0.0126, 0.026, 3.2], [0.000, -0.005, 0.0130, 0.0235], [-0.022, -0.009, 0.0146, 0.0235], [-0.050, -0.015, 0.0150, 0.0245], [-0.076, -0.021, 0.0150, 0.0250], [-0.083, -0.0225, 0.0146, 0.0245]]);
    b.side('poly', [[0.005, -0.081], [0.0075, -0.091, 0.003], [-0.047, -0.0925, 0.003], [-0.049, -0.083]], 0.0285);
    b.guard(0.016, 0.064, 0.009, 0.026, 'poly');
    b.box('park', 0.0040, 0.0060, 0.0080, 0, 0.0610, 0.160); b.side('park', [[-0.016, 0.057], [0.000, 0.057], [-0.003, 0.0655], [-0.014, 0.0655]], 0.0165); b.box('dark', 0.0036, 0.0040, 0.0140, 0, 0.0650, -0.0075);
    b.add('cord', new THREE.SphereGeometry(0.0013, 8, 6).translate(0, 0.0620, -0.1555), { worn: false });
    b.box('park', 0.0290, 0.0042, 0.026, 0, 0.0255, 0.034, { r: 0.0015 }).pin('park', 0.0028, 0.0272, 0, 0.0190, 0.050).pin('park', 0.0016, 0.0268, 0, 0.0160, 0.006).pin('park', 0.0042, 0.0300, 0, 0.0020, 0.0165);
  },
  revolver(b) {
    b.barrel('nickel', 0.060, 0.226, 0.0098, 0.0056, { y: 0.045, seg: 24 });
    b.side('nickel', [[0.058, 0.049], [0.222, 0.049], [0.222, 0.0605, 0.002], [0.062, 0.0605]], 0.0090, { holes: [0, 1, 2, 3].map(i => [[0.080 + i * 0.033, 0.0525, 0.001], [0.101 + i * 0.033, 0.0525, 0.001], [0.101 + i * 0.033, 0.0565, 0.001], [0.080 + i * 0.033, 0.0565, 0.001]]) });
    b.side('nickel', [[0.056, 0.044], [0.218, 0.044], [0.222, 0.034, 0.004], [0.214, 0.026, 0.005], [0.060, 0.026]], 0.0150, { bevel: 0.003 }); b.tube('nickel', [[0.060, 0.0030], [0.207, 0.0030]], { y: 0.0315, seg: 10 });
    b.ribs('nickel', 22, 0.072, 0.0064, 0.0050, 0.0010, 0.0612);
    // frame, with a window for the cylinder
    b.side('nickel', [[0.066, 0.062, 0.002], [-0.020, 0.062, 0.004], [-0.034, 0.050, 0.006], [-0.041, 0.030, 0.008], [-0.046, 0.008, 0.006], [-0.030, -0.006, 0.006], [0.010, 0.002, 0.004], [0.040, 0.003, 0.004], [0.066, 0.016, 0.005]], 0.0180, { bevel: 0.0026, holes: [[[0.009, 0.0150, 0.001], [0.060, 0.0150, 0.001], [0.060, 0.0555, 0.001], [0.009, 0.0555, 0.001]]] });
    // fluted cylinder
    const cyl = new THREE.Shape(), bore = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * 2 * PI, d = Math.abs(((a + PI / 6) / (PI / 3) % 1) - 0.5) * 2, r = 0.0222 - 0.0040 * Math.max(0, 1 - ((1 - d) / 0.42) ** 2) ** 0.5 * (1 - d < 0.42 ? 1 : 0); i ? cyl.lineTo(Math.cos(a) * r, Math.sin(a) * r) : cyl.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    b.add('nickel', new THREE.ExtrudeGeometry(cyl, { depth: 0.030, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelOffset: -0.0012, bevelSegments: 1 }).translate(0, 0.0345, -0.0575));
    b.tube('nickel', [[0.0100, 0.0218], [0.0115, 0.0222], [0.0270, 0.0222], [0.0285, 0.0216]], { y: 0.0345, seg: 36 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * PI + PI / 6, x = Math.cos(a) * 0.0143, y = 0.0345 + Math.sin(a) * 0.0143; b.tube('dark', [[0.0588, 0.0050], [0.0592, 0.0050]], { x, y, seg: 14 }); b.tube('brass', [[0.0082, 0.0058], [0.0100, 0.0058]], { x, y, seg: 14 }); b.pin('park', 0.0020, 0.0232, 0, 0.0345, 0.018); }
    b.side('park', [[-0.030, 0.046], [-0.018, 0.058], [-0.026, 0.070, 0.002], [-0.044, 0.074, 0.002], [-0.046, 0.0705, 0.001], [-0.034, 0.064, 0.004]], 0.0070); b.ribs('park', 4, -0.0455, 0.0026, 0.0082, 0.0012, 0.0738);
    b.box('red', 0.0032, 0.0105, 0.0150, 0, 0.0655, 0.210, { r: 0.002 }); b.side('park', [[-0.016, 0.0615], [0.006, 0.0615], [-0.004, 0.0680], [-0.014, 0.0680]], 0.0120); b.box('dark', 0.0030, 0.0030, 0.012, 0, 0.0675, -0.009);
    b.box('park', 0.0215, 0.0085, 0.0120, -0.001, 0.0290, -0.010, { r: 0.002 });
    b.pin('nickel', 0.0026, 0.0186, 0, 0.0080, 0.030, true).pin('nickel', 0.0026, 0.0186, 0, 0.0080, -0.016, true);
    // checkered walnut grips
    b.upright('walnut', [[0.018, -0.030, 0.0115, 0.0135], [0.004, -0.033, 0.0150, 0.0180], [-0.016, -0.035, 0.0150, 0.0175], [-0.044, -0.042, 0.0155, 0.0195], [-0.072, -0.054, 0.0175, 0.0235], [-0.086, -0.060, 0.0170, 0.0235], [-0.090, -0.062, 0.0145, 0.0210]]);
    b.pin('brass', 0.0034, 0.0330, 0, -0.030, -0.0375, true); b.guard(-0.004, 0.046, 0.002, 0.026, 'nickel');
  },
  smg(b) {
    b.side('park', [[-0.055, 0.016], [0.205, 0.016], [0.212, 0.028, 0.004], [0.212, 0.058, 0.006], [0.204, 0.067, 0.004], [-0.050, 0.067, 0.006], [-0.058, 0.052, 0.004]], 0.0360, { bevel: 0.0040 });
    b.side('poly', [[-0.050, 0.020], [0.060, 0.020], [0.105, 0.020], [0.152, 0.020], [0.152, -0.012, 0.003], [0.096, -0.020, 0.003], [0.082, 0.002, 0.004], [-0.040, 0.002, 0.005]], 0.0310, { bevel: 0.0026 });
    b.rail(-0.045, 0.195, 0.0685);
    b.box('nickel', 0.0368, 0.0135, 0.0420, 0.0004, 0.0490, 0.075); b.box('dark', 0.0374, 0.0020, 0.050, 0.0004, 0.0405, 0.078);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box('dark', 0.0012, 0.0075, 0.0120, s * 0.0180, 0.0420, 0.130 + i * 0.0165, { r: 0.0035 });
    b.barrel('blued', 0.208, 0.270, 0.0085, 0.0045, { y: 0.042 });
    b.tube('park', [[0.210, 0.0150], [0.214, 0.0175], [0.238, 0.0175], [0.242, 0.0150]], { y: 0.042, seg: 24 }); for (let i = 0; i < 3; i++) b.tube('dark', [[0.219 + i * 0.006, 0.0179], [0.221 + i * 0.006, 0.0179]], { y: 0.042, seg: 24 });
    b.side('blued', [[0.102, -0.010], [0.134, -0.010], [0.140, -0.160, 0.002], [0.110, -0.163, 0.002]], 0.0220); b.side('poly', [[0.106, -0.157], [0.143, -0.154], [0.145, -0.168, 0.003], [0.105, -0.171, 0.003]], 0.0270); b.ribs('blued', 1, 0.118, 0.0060, 0.0240, 0.125, -0.085);
    pistolGrip(b); b.guard(0.016, 0.068, 0.004, 0.026, 'poly');
    b.wire('park', [[-0.052, 0.055, 0.0165], [-0.12, 0.054, 0.0165], [-0.21, 0.050, 0.0165]], 0.0038).wire('park', [[-0.052, 0.055, -0.0165], [-0.12, 0.054, -0.0165], [-0.21, 0.050, -0.0165]], 0.0038);
    b.side('grip', [[-0.202, 0.064, 0.006], [-0.202, -0.030, 0.008], [-0.216, -0.036, 0.006], [-0.220, 0.062, 0.008]], 0.0420, { bevel: 0.004, round: 3 });
    b.pin('park', 0.0046, 0.0400, 0, 0.0300, -0.030).pin('park', 0.0032, 0.0330, 0, 0.0120, 0.040).pin('park', 0.0032, 0.0330, 0, 0.0120, -0.030); b.box('park', 0.0340, 0.0034, 0.0200, 0, 0.0120, 0.010, { rx: 0.4 }); b.box('park', 0.0500, 0.0070, 0.0090, 0.004, 0.0590, 0.165, { r: 0.002 });
    b.side('park', [[0.172, 0.072], [0.190, 0.072], [0.184, 0.092], [0.178, 0.092]], 0.0050); b.tube('park', [[-0.036, 0.0110], [-0.026, 0.0110], [-0.026, 0.0082], [-0.036, 0.0082]], { loop: true, y: 0.086, seg: 18 }); b.box('park', 0.0120, 0.0090, 0.0140, 0, 0.0760, -0.031);
  },
  rifle(b) {
    b.side('park', [[-0.072, 0.010, 0.004], [0.212, 0.010], [0.216, 0.056, 0.003], [0.205, 0.066, 0.006], [-0.060, 0.066, 0.012], [-0.074, 0.048, 0.006]], 0.0360, { bevel: 0.0036 });
    b.solid('blued', [[-0.066, 0.062, 0.0120, 0.0040, 2.2], [-0.058, 0.063, 0.0165, 0.0110, 2.4], [0.155, 0.063, 0.0165, 0.0110, 2.4], [0.160, 0.063, 0.0150, 0.0090, 2.4]], { len: 4 });
    b.ribs('blued', 7, -0.030, 0.0260, 0.0345, 0.0070, 0.0660);
    b.box('nickel', 0.0370, 0.0120, 0.0620, 0.0004, 0.0520, 0.085); b.box('dark', 0.0376, 0.0020, 0.110, 0.0004, 0.0450, 0.070); b.box('blued', 0.0300, 0.0080, 0.0090, 0.0220, 0.0510, 0.104, { r: 0.003 });
    b.barrel('blued', 0.210, 0.608, 0.0082, 0.0040, { y: 0.045 });
    b.barrel('park', 0.592, 0.645, 0.0125, 0.0052, { y: 0.045 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('dark', 0.0014, 0.0090, 0.0062, s * 0.0123, 0.045, 0.604 + i * 0.011, { r: 0.002 });
    b.tube('blued', [[0.205, 0.0080], [0.455, 0.0080], [0.460, 0.0065]], { y: 0.070 }); b.side('park', [[0.440, 0.034], [0.470, 0.034], [0.474, 0.082, 0.004], [0.448, 0.080, 0.004]], 0.0200, { bevel: 0.003 });
    // laminated handguard, swelling in the middle, with vents
    b.solid('walnut', [[0.214, 0.032, 0.0200, 0.0230, 2.8], [0.222, 0.032, 0.0225, 0.0250, 2.8], [0.290, 0.030, 0.0250, 0.0265, 2.8], [0.370, 0.032, 0.0235, 0.0245, 2.8], [0.405, 0.034, 0.0215, 0.0220, 2.8], [0.412, 0.034, 0.0190, 0.0200, 2.8]], { len: 2 });
    b.tube('park', [[0.408, 0.0225], [0.420, 0.0225]], { y: 0.036, seg: 22 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('dark', 0.0016, 0.0060, 0.0240, s * 0.0238, 0.0430, 0.262 + i * 0.044, { r: 0.0028 });
    b.side('park', [[0.508, 0.036], [0.532, 0.036], [0.528, 0.094, 0.002], [0.512, 0.094, 0.002]], 0.0075); b.wire('park', [[0.520, 0.088, 0.010], [0.520, 0.106, 0.0085], [0.520, 0.109, 0], [0.520, 0.106, -0.0085], [0.520, 0.088, -0.010]], 0.0016); b.tube('blued', [[0.510, 0.0110], [0.530, 0.0110]], { y: 0.045 }); b.box('park', 0.0022, 0.0180, 0.0022, 0, 0.0980, 0.520);
    b.side('park', [[0.160, 0.068], [0.205, 0.068], [0.205, 0.079, 0.002], [0.168, 0.077]], 0.0140); b.box('park', 0.0180, 0.0070, 0.0065, 0, 0.0800, 0.164);
    // the curved magazine, with its ribs
    const mag = (w, a, c, m) => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([0.094 + a + 0.085 * t * t, 0.012 - 0.175 * t + 0.016 * t * t]); } for (let i = 10; i >= 0; i--) { const t = i / 10; pts.push([0.040 + c + 0.085 * t * t, 0.010 - 0.170 * t - 0.012 * t * t]); } b.side(m, pts, w, { bevel: 0.0018 }); };
    mag(0.0240, 0, 0, 'park');
    for (const s of [-1, 1]) for (const k of [0.25, 0.5, 0.75]) { const pts = []; for (let i = 1; i <= 8; i++) { const t = i / 8 * 0.93; pts.push([mix(0.040, 0.094, k) + 0.085 * t * t, mix(0.010 - 0.170 * t - 0.012 * t * t, 0.012 - 0.175 * t + 0.016 * t * t, k), s * 0.0118]); } b.wire('park', pts, 0.0016, { n: 16, seg: 6 }); }
    b.side('park', [[0.026, 0.012], [0.038, 0.012], [0.040, -0.010, 0.002], [0.034, -0.014, 0.002]], 0.0120);
    pistolGrip(b, -0.016, 0.010, 'walnut'); b.guard(0.000, 0.040, 0.010, 0.030);
    b.solid('walnut', [[-0.068, 0.038, 0.0150, 0.0200, 3], [-0.078, 0.037, 0.0168, 0.0230, 2.8], [-0.140, 0.028, 0.0170, 0.0270, 2.6], [-0.220, 0.014, 0.0185, 0.0400, 2.6], [-0.292, 0.002, 0.0195, 0.0520, 2.8], [-0.298, 0.001, 0.0190, 0.0510, 2.8]], { len: 2.4 });
    b.solid('park', [[-0.297, 0.001, 0.0200, 0.0530, 2.8], [-0.303, 0.000, 0.0200, 0.0530, 2.8]]); b.pin('park', 0.0048, 0.0385, 0, 0.0230, -0.030).pin('park', 0.0030, 0.0375, 0, 0.0200, 0.020).pin('park', 0.0030, 0.0375, 0, 0.0200, 0.150); b.side('blued', [[-0.026, 0.026], [-0.020, 0.018], [0.060, 0.034, 0.002], [0.058, 0.040, 0.002]], 0.0400, { bevel: 0.0006 });
  },
  shotgun(b) {
    b.barrel('blued', 0.030, 0.620, 0.0128, 0.0094, { y: 0.050, seg: 26 }); b.tube('blued', [[0.030, 0.0118], [0.520, 0.0118]], { y: 0.0200, seg: 22 });
    b.tube('park', [[0.518, 0.0136], [0.534, 0.0136], [0.540, 0.0110]], { y: 0.0200, seg: 22 }); b.ribs('park', 1, 0.526, 0.010, 0.0290, 0.0020, 0.0200);
    b.side('park', [[0.500, 0.010], [0.516, 0.010], [0.516, 0.064, 0.006], [0.500, 0.064, 0.006]], 0.0220, { bevel: 0.003 });
    b.box('blued', 0.0075, 0.0032, 0.560, 0, 0.0650, 0.335); for (let i = 0; i < 13; i++) b.box('blued', 0.0050, 0.0045, 0.0070, 0, 0.0625, 0.070 + i * 0.044);
    b.add('brass', new THREE.SphereGeometry(0.0030, 12, 10).translate(0, 0.0690, -0.609), { worn: false });
    b.side('blued', [[-0.078, 0.030, 0.006], [-0.062, 0.004, 0.006], [0.060, 0.004, 0.004], [0.064, 0.064, 0.003], [-0.030, 0.066, 0.016], [-0.076, 0.048, 0.010]], 0.0380, { bevel: 0.0046 });
    b.box('dark', 0.0010, 0.0170, 0.0680, 0.0188, 0.0460, 0.012, { r: 0.005 }); b.box('nickel', 0.0012, 0.0130, 0.0620, 0.0190, 0.0460, 0.012, { r: 0.004 }); b.box('dark', 0.0250, 0.0010, 0.062, 0, 0.0038, 0.022, { r: 0.004 });
    b.pin('park', 0.0030, 0.0390, 0, 0.0140, -0.022, true).pin('park', 0.0030, 0.0390, 0, 0.0140, 0.034, true);
    for (const s of [-1, 1]) b.box('blued', 0.0024, 0.0060, 0.230, s * 0.0150, 0.0200, 0.160);
    // the grooved pump
    b.solid('walnut', [[0.272, 0.021, 0.0200, 0.0180, 2.6], [0.280, 0.021, 0.0232, 0.0212, 2.6], [0.300, 0.020, 0.0240, 0.0225, 2.6], [0.420, 0.020, 0.0240, 0.0225, 2.6], [0.442, 0.021, 0.0232, 0.0212, 2.6], [0.450, 0.021, 0.0200, 0.0180, 2.6]], { len: 2 });
    for (let i = 0; i < 11; i++) b.solid('walnut', [[0.301 + i * 0.011, 0.020, 0.0246, 0.0231, 2.6], [0.3025 + i * 0.011, 0.020, 0.0254, 0.0239, 2.6], [0.3055 + i * 0.011, 0.020, 0.0254, 0.0239, 2.6], [0.307 + i * 0.011, 0.020, 0.0246, 0.0231, 2.6]]);
    // the stock, with a proper wrist
    b.solid('walnut', [[-0.052, 0.034, 0.0185, 0.0270, 3], [-0.074, 0.030, 0.0180, 0.0250, 2.6], [-0.100, 0.018, 0.0165, 0.0205, 2.3], [-0.130, 0.008, 0.0170, 0.0235, 2.3], [-0.180, -0.002, 0.0190, 0.0350, 2.5], [-0.240, -0.013, 0.0205, 0.0480, 2.6], [-0.284, -0.021, 0.0210, 0.0560, 2.8]], { len: 2.6 });
    b.solid('dark', [[-0.283, -0.021, 0.0212, 0.0565, 2.8], [-0.287, -0.022, 0.0212, 0.0565, 2.8]]); b.solid('grip', [[-0.286, -0.022, 0.0210, 0.0563, 2.8], [-0.302, -0.024, 0.0212, 0.0565, 2.8], [-0.307, -0.025, 0.0190, 0.0530, 2.8]]);
    b.guard(-0.038, 0.020, 0.006, 0.028, 'blued');
  },
  rocket(b) {
    b.tube('olive', [[-0.290, 0.0560], [0.560, 0.0560], [0.560, 0.0490], [-0.290, 0.0490]], { loop: true, y: 0.060, seg: 34 });
    b.tube('park', [[0.535, 0.0590], [0.556, 0.0590], [0.640, 0.0720], [0.668, 0.0720], [0.668, 0.0660], [0.560, 0.0500], [0.535, 0.0500]], { loop: true, y: 0.060, seg: 34 });
    b.tube('park', [[-0.270, 0.0590], [-0.290, 0.0590], [-0.372, 0.0800], [-0.386, 0.0800], [-0.386, 0.0750], [-0.292, 0.0500], [-0.270, 0.0500]], { loop: true, y: 0.060, seg: 34 });
    for (const f of [-0.180, 0.020, 0.120, 0.400, 0.480]) b.tube('park', [[f, 0.0564], [f + 0.001, 0.0592], [f + 0.013, 0.0592], [f + 0.014, 0.0564]], { y: 0.060, seg: 34 });
    b.solid('walnut', [[-0.160, 0.060, 0.0590, 0.0590, 2], [-0.155, 0.060, 0.0625, 0.0625, 2], [-0.045, 0.060, 0.0625, 0.0625, 2], [-0.040, 0.060, 0.0590, 0.0590, 2]], { seg: 34, len: 1 });   // shoulder rest
    // the warhead
    b.tube('olive', [[0.590, 0.0200], [0.640, 0.0240], [0.664, 0.0400], [0.700, 0.0430], [0.740, 0.0400], [0.778, 0.0260], [0.800, 0.0110]], { y: 0.060, seg: 30, smooth: true }); b.tube('brass', [[0.797, 0.0110], [0.806, 0.0110], [0.812, 0.0060], [0.824, 0.0050]], { y: 0.060 }); b.tube('red', [[0.676, 0.0428], [0.677, 0.0436], [0.687, 0.0436], [0.688, 0.0428]], { y: 0.060, seg: 30 });
    b.side('park', [[-0.030, 0.012], [0.080, 0.012], [0.074, -0.004, 0.004], [-0.026, -0.004, 0.004]], 0.0300, { bevel: 0.003 });
    pistolGrip(b, -0.004, 0.000); b.guard(0.020, 0.066, -0.004, 0.026);
    b.upright('grip', [[0.008, 0.302, 0.0140, 0.0170], [-0.010, 0.302, 0.0130, 0.0150], [-0.050, 0.300, 0.0150, 0.0175], [-0.072, 0.298, 0.0155, 0.0180], [-0.078, 0.298, 0.0130, 0.0155]]); b.box('park', 0.0320, 0.0120, 0.0460, 0, 0.0060, 0.302);
    // an optical sight on a bracket
    b.box('park', 0.0160, 0.0240, 0.0500, 0.0560, 0.0850, 0.100); b.tube('park', [[0.030, 0.0130], [0.040, 0.0165], [0.060, 0.0165], [0.066, 0.0130], [0.120, 0.0130], [0.130, 0.0190], [0.162, 0.0190], [0.162, 0.0160], [0.034, 0.0110]], { loop: true, x: 0.0600, y: 0.1120, seg: 24 });
    b.tube('glass', [[0.154, 0.0161], [0.156, 0.0120], [0.157, 0.0001]], { x: 0.0600, y: 0.1120, seg: 22, smooth: true }); b.tube('glass', [[0.036, 0.0110], [0.038, 0.0110]], { x: 0.0600, y: 0.1120, seg: 20 }); b.tube('park', [[0, 0.0070], [0.010, 0.0070]], { x: 0.0600, y: 0.1240, f: 0.095, rx: PI / 2, seg: 16 });
    b.side('park', [[0.380, 0.114], [0.398, 0.114], [0.392, 0.146], [0.386, 0.146]], 0.0050); b.side('park', [[0.170, 0.114], [0.190, 0.114], [0.184, 0.142], [0.176, 0.142]], 0.0160);
    b.wire('cord', [[0.470, 0.004, 0], [0.380, -0.034, 0.012], [0.200, -0.048, 0.034], [0.000, -0.030, 0.044], [-0.176, 0.004, 0.006]], 0.0032);
  },
  knife(b) {
    const top = f => 0.0125 - 0.0115 * smooth((f - 0.190) / 0.080) - 0.003 * smooth((f - 0.23) / 0.04), edge = f => -0.0150 + 0.0140 * Math.max(0, (f - 0.190) / 0.080) ** 2;
    b.blade('blued', 'edge', 0.090, 0.270, top, edge, 0.55, f => 0.0042 * (1 - 0.75 * smooth((f - 0.18) / 0.09)), 44);
    for (const s of [-1, 1]) b.box('dark', 0.0004, 0.0028, 0.0850, s * 0.0020, 0.0065, 0.143, { r: 0.0014, bevel: 0.0001 });   // the groove down each side
    for (let i = 0; i < 9; i++) b.side('blued', [[0.098 + i * 0.0072, 0.0120], [0.1045 + i * 0.0072, 0.0120], [0.1000 + i * 0.0072, 0.0166]], 0.0036, { bevel: 0.0004 });   // saw back
    b.side('park', [[0.082, 0.0300, 0.004], [0.090, 0.0280, 0.003], [0.090, -0.0300, 0.003], [0.084, -0.0340, 0.004], [0.080, -0.0280, 0.002], [0.080, 0.0260, 0.002]], 0.0130, { bevel: 0.0022 });
    b.solid('walnut', [[0.080, 0, 0.0100, 0.0140, 2.4], [0.066, 0, 0.0112, 0.0150], [0.040, 0, 0.0125, 0.0168], [0.010, 0, 0.0118, 0.0158], [-0.014, 0, 0.0108, 0.0148], [-0.022, 0, 0.0112, 0.0152]]);
    for (let i = 0; i < 6; i++) b.solid('dark', [[0.004 + i * 0.0118, 0, 0.0126, 0.0169], [0.0056 + i * 0.0118, 0, 0.0126, 0.0169]]);   // stacked leather, dark between the washers
    b.solid('park', [[-0.021, 0, 0.0122, 0.0165, 2.6], [-0.025, 0, 0.0135, 0.0180, 2.6], [-0.033, 0, 0.0135, 0.0180, 2.6], [-0.037, 0, 0.0110, 0.0150, 2.6]]);
  },
  machete(b) {
    const top = f => 0.0230 + 0.018 * smooth((f - 0.30) / 0.28) - 0.034 * smooth((f - 0.585) / 0.085), edge = f => -0.0200 - 0.018 * smooth((f - 0.30) / 0.25) + 0.044 * Math.max(0, (f - 0.555) / 0.115) ** 2;
    b.blade('forged', 'edge', 0.034, 0.668, top, edge, 0.78, () => 0.0034, 56);
    b.side('walnut', [[0.052, 0.0160, 0.008], [0.048, -0.0150, 0.010], [0.010, -0.0150, 0.010], [-0.040, -0.0140, 0.014], [-0.086, -0.0150, 0.010], [-0.106, -0.0280, 0.008], [-0.122, -0.0200, 0.008], [-0.114, 0.0150, 0.014], [-0.040, 0.0185, 0.020]], 0.0250, { bevel: 0.0062, round: 4 });
    for (const f of [0.026, -0.030, -0.086]) { b.pin('brass', 0.0048, 0.0264, 0, 0, f); b.pin('dark', 0.0016, 0.0268, 0, 0, f); }
    b.wire('cord', [[-0.108, -0.012, 0.014], [-0.140, -0.034, 0.018], [-0.172, -0.058, 0.006], [-0.168, -0.052, -0.010], [-0.138, -0.030, -0.016], [-0.108, -0.012, -0.014]], 0.0016);
  },
  katana(b) {
    const sori = f => 0.020 * (((f - 0.55) / 0.42) ** 2 - 1) * 0.9 + 0.012, top = f => 0.0150 + sori(f) - 0.0005 * f, edge = f => -0.0150 + sori(f) + 0.0285 * Math.max(0, (f - 0.925) / 0.055) ** 1.7;
    b.blade('hamon', 'hamon', 0.196, 0.980, f => top(f) - 0.0025 * smooth((f - 0.2) / 0.75), edge, 0.36, f => 0.0070 * (1 - 0.4 * smooth((f - 0.2) / 0.75)) * (1 - 0.65 * smooth((f - 0.935) / 0.045)), 96, true);
    const gy = top(0.196) - 0.0150;
    b.solid('brass', [[0.188, gy, 0.0052, 0.0175, 2.6], [0.214, gy, 0.0046, 0.0168, 2.6]]);   // collar
    // the guard, pierced on both sides
    const g = new THREE.Shape(); g.absellipse(0, 0, 0.0370, 0.0395, 0, 2 * PI);
    for (const s of [-1, 1]) { const h = new THREE.Path(); h.absellipse(s * 0.0220, 0, 0.0062, 0.0150, 0, 2 * PI, true); g.holes.push(h); }
    b.add('forged', new THREE.ExtrudeGeometry(g, { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0011, bevelSize: 0.0011, bevelOffset: -0.0011, bevelSegments: 2, curveSegments: 30 }).translate(0, gy, -0.1860));
    for (const f of [0.1800, 0.1872]) b.tube('brass', [[f, 0.0170], [f + 0.0012, 0.0170]], { y: gy, sx: 0.80, sy: 1.15, seg: 28 });
    const hilt = []; for (let i = 0; i <= 20; i++) { const t = i / 20; hilt.push([mix(0.178, -0.072, t), gy * (1 - t), 0.0120 - 0.0012 * Math.sin(t * PI), 0.0178 - 0.0022 * Math.sin(t * PI), 2.3]); }
    b.solid('ito', hilt, { ownUv: true, seg: 32, len: 1 });
    b.solid('blued', [[0.180, gy, 0.0128, 0.0188, 2.4], [0.168, gy, 0.0130, 0.0190, 2.4]]); b.solid('blued', [[-0.064, 0, 0.0134, 0.0194, 2.4], [-0.076, 0, 0.0134, 0.0194, 2.4], [-0.083, 0, 0.0105, 0.0160, 2.4]]);
    for (const s of [-1, 1]) b.solid('brass', [[0.070, gy * 0.5, 0.0010, 0.0022], [0.080, gy * 0.5, 0.0026, 0.0036], [0.096, gy * 0.6, 0.0026, 0.0034], [0.106, gy * 0.6, 0.0010, 0.0020]], { x: s * 0.0118, seg: 12 });
  },
  bat(b) {
    const pr = [[-0.046, 0.0120], [-0.044, 0.0200], [-0.038, 0.0238], [-0.030, 0.0236], [-0.022, 0.0180], [-0.010, 0.0142], [0.060, 0.0126], [0.180, 0.0130], [0.290, 0.0152], [0.400, 0.0205], [0.500, 0.0275], [0.590, 0.0318], [0.680, 0.0334], [0.750, 0.0330], [0.785, 0.0300], [0.797, 0.0240], [0.800, 0.0140]];
    const c = new THREE.CatmullRomCurve3(pr.map(([f, r]) => new V3(f, r, 0)), false, 'centripetal'), rings = []; for (let i = 0; i <= 60; i++) { const p = c.getPoint(i / 60); rings.push([p.x, 0, p.y, p.y, 2]); }
    b.solid('ash', rings, { seg: 30, ownUv: true, len: 2.2 });
    // wound grip tape, each turn just over the last
    for (let i = 0; i < 17; i++) { const f = -0.012 + i * 0.0130, r = 0.0143 - 0.0012 * smooth(f / 0.08) + 0.0006 * smooth((f - 0.1) / 0.1); b.tube('grip', [[f, r + 0.0004], [f + 0.0020, r + 0.0015], [f + 0.0125, r + 0.0008], [f + 0.0135, r]], { seg: 22 }); }
    b.tube('dark', [[0.212, 0.0140], [0.213, 0.0152], [0.220, 0.0154], [0.221, 0.0142]], { seg: 22 });
    for (const f of [0.575, 0.590]) b.tube('dark', [[f, 0.0322], [f + 0.0003, 0.0325], [f + 0.0020, 0.0326], [f + 0.0023, 0.0322]], { seg: 30 });
  },
  chainsaw(b) {
    b.side('orange', [[-0.050, -0.030, 0.012], [0.190, -0.040, 0.010], [0.208, 0.020, 0.018], [0.196, 0.082, 0.020], [0.090, 0.096, 0.026], [-0.030, 0.086, 0.030], [-0.058, 0.030, 0.020]], 0.1020, { bevel: 0.0120, round: 4 });
    b.side('poly', [[0.000, -0.044, 0.008], [0.200, -0.052, 0.008], [0.206, -0.028, 0.006], [-0.030, -0.018, 0.010]], 0.1080, { bevel: 0.004 });
    b.side('poly', [[-0.036, 0.074, 0.012], [0.070, 0.086, 0.014], [0.060, 0.106, 0.014], [-0.016, 0.100, 0.018]], 0.0760, { bevel: 0.006, round: 3 }); b.pin('park', 0.0070, 0.0180, 0, 0.098, 0.020);
    // pull starter: vents, rim and cord handle
    for (let i = 0; i < 9; i++) b.box('dark', 0.0020, 0.0440 - Math.abs(i - 4) * 0.0050, 0.0042, -0.0515, 0.0260, 0.028 + i * 0.0095, { r: 0.0018 });
    b.add('poly', new THREE.TorusGeometry(0.0470, 0.0040, 8, 34).rotateY(PI / 2).translate(-0.0510, 0.026, -0.066), { worn: false }); b.tube('dark', [[0, 0.0070], [0.004, 0.0088], [0.028, 0.0088], [0.032, 0.0070]], { x: -0.0470, y: 0.0900, f: 0.080 });
    for (const [f, y] of [[0.170, -0.010], [0.020, -0.010]]) { b.pin('dark', 0.0150, 0.0080, -0.0520, y, f); b.box('park', 0.0100, 0.0050, 0.0220, -0.0530, y, f); }
    b.side('poly', [[0.120, -0.034, 0.008], [0.262, -0.018, 0.012], [0.262, 0.058, 0.014], [0.120, 0.070, 0.016]], 0.0300, { x: 0.0440, bevel: 0.005, round: 3 }); for (const f of [0.200, 0.232]) b.pin('nickel', 0.0062, 0.0380, 0.0440, 0.020, f);   // clutch cover and bar nuts
    b.box('nickel', 0.0120, 0.0300, 0.0380, 0.0500, 0.0520, 0.074, { r: 0.006 }); for (let i = 0; i < 3; i++) b.box('dark', 0.0130, 0.0030, 0.0260, 0.0502, 0.0440 + i * 0.008, 0.074);   // exhaust
    for (let i = 0; i < 5; i++) b.side('nickel', [[0.202, -0.028 + i * 0.020], [0.202, -0.014 + i * 0.020], [0.222, -0.021 + i * 0.020, 0.001]], 0.0050, { x: 0.018 });   // bumper spikes
    // rear handle with its throttle, front handle and hand guard
    b.wire('poly', [[-0.036, 0.078], [-0.076, 0.066], [-0.118, 0.026], [-0.122, -0.020], [-0.090, -0.046], [-0.030, -0.034]], 0.0140, { n: 34, seg: 12 });
    b.wire('grip', [[-0.074, 0.067], [-0.104, 0.043], [-0.119, 0.014], [-0.1215, -0.010]], 0.0152, { n: 20, seg: 14 }); b.side('park', [[-0.092, 0.030], [-0.080, 0.038], [-0.072, 0.018, 0.004], [-0.084, 0.006, 0.004]], 0.0120);
    b.wire('poly', [[0.100, -0.036, 0.056], [0.104, 0.030, 0.066], [0.108, 0.106, 0.060], [0.110, 0.126, 0.036], [0.110, 0.128, -0.036], [0.108, 0.106, -0.060], [0.104, 0.030, -0.066], [0.100, -0.036, -0.056]], 0.0095, { n: 54, seg: 12 });
    b.wire('grip', [[0.110, 0.1265, 0.030], [0.110, 0.1282, 0], [0.110, 0.1265, -0.030]], 0.0112, { n: 12, seg: 14 });
    b.box('poly', 0.1300, 0.0620, 0.0060, 0, 0.1320, 0.172, { rx: -0.35, r: 0.003 }); for (const s of [-1, 1]) b.box('poly', 0.0060, 0.0660, 0.0160, s * 0.0560, 0.0900, 0.158, { rx: -0.2 });
    // the bar and a real chain all the way round it
    const y0 = 0.020, R = 0.0330, f0 = 0.215, f1 = 0.735, bar = new THREE.Shape(); bar.moveTo(f0, y0 - R * 0.92); bar.quadraticCurveTo(mix(f0, f1, 0.5), y0 - R * 1.08, f1, y0 - R); bar.absarc(f1, y0, R, -PI / 2, PI / 2, false); bar.quadraticCurveTo(mix(f0, f1, 0.5), y0 + R * 1.08, f0, y0 + R * 0.92); bar.closePath();
    for (const x of [0.290, 0.590]) { const h = new THREE.Path(); h.absellipse(x, y0, 0.022, 0.0068, 0, 2 * PI, true); bar.holes.push(h); }
    b.add('nickel', new THREE.ExtrudeGeometry(bar, { depth: 0.0044, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -0.0022).rotateY(PI / 2)); b.pin('park', 0.0110, 0.0056, 0, y0, f1); for (let i = 0; i < 6; i++) b.pin('nickel', 0.0015, 0.0064, 0, y0 + Math.sin(i * PI / 3) * 0.0075, f1 + Math.cos(i * PI / 3) * 0.0075);
    const L = f1 - f0, arc = PI * R, total = 2 * L + arc, N = 76;
    for (let i = 0; i < N; i++) {
      const d = i / N * total; let f, y, a;
      if (d < L) { const t = d / L; f = f0 + d; y = y0 + R * (0.92 + 0.08 * t + 0.28 * t * (1 - t)) + 0.0028; a = 0; }
      else if (d < L + arc) { a = (d - L) / R; f = f1 + Math.sin(a) * (R + 0.0028); y = y0 + Math.cos(a) * (R + 0.0028); }
      else { const t = 1 - (d - L - arc) / L; f = f0 + t * L; y = y0 - R * (0.92 + 0.08 * t + 0.28 * t * (1 - t)) - 0.0028; a = PI; }
      const cut = i % 4 === 0, side = i % 8 === 0 ? 1 : -1, put = (mat, w, h, l, x, up, fw) => b.add(mat, new THREE.BoxGeometry(w, h, l).translate(x, up, -fw).rotateX(-a).translate(0, y, -f), { worn: false, shade: i % 2 ? 0.8 : 1.1 });
      put('park', 0.0100, 0.0066, 0.0125, 0, 0, 0); put('nickel', 0.0108, 0.0022, 0.0022, 0, 0, 0.0035);
      if (cut) { b.add('edge', new THREE.CylinderGeometry(0.0005, 0.0062, 0.0090, 4, 1).rotateY(PI / 4).scale(0.6, 1, 1.35).translate(side * 0.0026, 0.0070, 0).rotateX(-a).translate(0, y, -f), { worn: false }); put('park', 0.0030, 0.0050, 0.0040, 0, 0.0050, 0.0080); }
    }
  },
  spawngun(b) {
    b.side('white', [[-0.026, 0.004, 0.008], [0.172, 0.000, 0.008], [0.196, 0.022, 0.010], [0.190, 0.056, 0.014], [0.130, 0.070, 0.012], [-0.020, 0.072, 0.016], [-0.034, 0.036, 0.012]], 0.0540, { bevel: 0.0075, round: 4 });
    b.side('poly', [[-0.010, 0.066, 0.004], [0.146, 0.064, 0.004], [0.136, 0.082, 0.006], [0.004, 0.084, 0.008]], 0.0380, { bevel: 0.004 }); b.ribs('park', 6, 0.018, 0.018, 0.0400, 0.0040, 0.0832);
    for (const s of [-1, 1]) { b.side('poly', [[0.010, 0.016, 0.004], [0.140, 0.014, 0.004], [0.150, 0.046, 0.008], [0.020, 0.050, 0.008]], 0.0030, { x: s * 0.0272 }); for (let i = 0; i < 4; i++) b.box('glow', 0.0016, 0.0200, 0.0048, s * 0.0288, 0.0320, 0.040 + i * 0.026, { r: 0.002, rx: 0.25 }); for (const [f, y] of [[0.018, 0.022], [0.140, 0.040]]) b.pin('nickel', 0.0026, 0.0600, 0, y, f); }
    // coils round a glowing core
    b.tube('glow', [[0.185, 0.0140], [0.262, 0.0140], [0.268, 0.0090]], { y: 0.030, seg: 22 }); for (let i = 0; i < 4; i++) b.tube('nickel', [[0.190 + i * 0.0180, 0.0150], [0.190 + i * 0.0180, 0.0250 - i * 0.0015], [0.198 + i * 0.0180, 0.0250 - i * 0.0015], [0.198 + i * 0.0180, 0.0150]], { loop: true, y: 0.030, seg: 26 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + PI / 2; b.box('park', 0.0050, 0.0050, 0.0880, Math.cos(a) * 0.0250, 0.030 + Math.sin(a) * 0.0250, 0.226); }
    b.wire('dark', [[0.010, 0.066, 0.020], [-0.020, 0.094, 0.030], [0.020, 0.116, 0.024], [0.054, 0.122, 0.010]], 0.0028); b.box('park', 0.0200, 0.0440, 0.0120, 0, 0.0980, 0.062, { r: 0.002 });
    pistolGrip(b, -0.006, 0.006); b.guard(0.016, 0.064, 0.004, 0.026, 'poly');
  },
  sniper(b) {
    b.side('olive', [[0.205, 0.016, 0.010], [0.200, 0.046, 0.004], [-0.060, 0.046, 0.006], [-0.086, 0.030, 0.012], [-0.130, 0.036, 0.014], [-0.400, 0.052, 0.008], [-0.404, -0.062, 0.010], [-0.330, -0.058, 0.016], [-0.200, -0.030, 0.020], [-0.112, -0.012, 0.014], [-0.060, -0.004, 0.010], [0.060, -0.012, 0.010]], 0.0440, { bevel: 0.0090, round: 4, holes: [[[-0.150, 0.016, 0.012], [-0.260, 0.018, 0.010], [-0.300, -0.030, 0.012], [-0.200, -0.006, 0.014]]] });
    b.side('grip', [[-0.402, 0.052, 0.006], [-0.402, -0.064, 0.008], [-0.420, -0.066, 0.008], [-0.422, 0.050, 0.010]], 0.0430, { bevel: 0.005, round: 3 }); b.side('poly', [[-0.170, 0.044, 0.006], [-0.320, 0.050, 0.006], [-0.314, 0.074, 0.012], [-0.180, 0.070, 0.012]], 0.0330, { bevel: 0.008, round: 4 }); for (const f of [-0.205, -0.285]) b.pin('nickel', 0.0046, 0.0460, 0, 0.0420, f);
    b.solid('blued', [[-0.070, 0.050, 0.0150, 0.0130, 2.2], [-0.064, 0.050, 0.0175, 0.0165, 2.2], [0.190, 0.050, 0.0175, 0.0165, 2.2], [0.200, 0.050, 0.0150, 0.0140, 2.2]], { len: 2 }); b.box('dark', 0.0020, 0.0110, 0.0720, 0.0168, 0.0530, 0.080, { r: 0.004 });
    // fluted barrel and a ported brake
    b.barrel('blued', 0.195, 0.955, 0.0115, 0.0045, { y: 0.050, seg: 26 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; b.box('dark', 0.0024, 0.0024, 0.380, Math.cos(a) * 0.0108, 0.050 + Math.sin(a) * 0.0108, 0.640, { r: 0.001, bevel: 0.0002 }); }
    b.barrel('park', 0.935, 1.015, 0.0180, 0.0062, { y: 0.050, seg: 26 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('dark', 0.0020, 0.0180, 0.0100, s * 0.0174, 0.050, 0.952 + i * 0.019, { r: 0.003 });
    // the bolt
    b.wire('nickel', [[-0.036, 0.048, 0.016], [-0.040, 0.040, 0.034], [-0.046, 0.020, 0.050]], 0.0042, { seg: 10 }); b.add('poly', new THREE.SphereGeometry(0.0100, 18, 14).translate(0.0530, 0.0150, 0.0475), { worn: false }); b.tube('nickel', [[-0.104, 0.0090], [-0.100, 0.0115], [-0.066, 0.0115]], { y: 0.050 });
    b.side('park', [[0.048, -0.004], [0.112, -0.006], [0.116, -0.074, 0.004], [0.050, -0.070, 0.004]], 0.0240); b.ribs('park', 3, 0.066, 0.016, 0.0256, 0.050, -0.036);
    // scope: rings, turrets, coated glass
    b.rail(-0.050, 0.180, 0.0655);
    b.tube('park', [[-0.165, 0.0215], [-0.150, 0.0235], [-0.110, 0.0235], [-0.098, 0.0160], [0.180, 0.0160], [0.220, 0.0285], [0.290, 0.0285], [0.290, 0.0255], [0.180, 0.0130], [-0.160, 0.0190]], { loop: true, y: 0.110, seg: 32 });
    b.tube('glass', [[0.276, 0.0257], [0.279, 0.0180], [0.281, 0.0001]], { y: 0.110, seg: 30, smooth: true }); b.tube('glass', [[-0.160, 0.0192], [-0.158, 0.0192]], { y: 0.110, seg: 26 });
    for (const f of [-0.030, 0.120]) { b.tube('park', [[f - 0.011, 0.0164], [f - 0.011, 0.0208], [f + 0.011, 0.0208], [f + 0.011, 0.0164]], { loop: true, y: 0.110, seg: 28 }); b.box('park', 0.0240, 0.0250, 0.0220, 0, 0.0800, f); for (const s of [-1, 1]) b.pin('nickel', 0.0026, 0.0060, s * 0.0200, 0.110, f); }
    for (const [x, rx, ry] of [[0, PI / 2, 0], [1, 0, -PI / 2]]) b.tube('park', [[0.014, 0.0130], [0.022, 0.0130], [0.024, 0.0115], [0.040, 0.0115], [0.042, 0.0100]], { x: 0, y: 0.110, f: 0.045, rx: x ? 0 : rx, ry, seg: 24 });
    for (const s of [-1, 1]) { b.wire('park', [[0.560, 0.026, s * 0.012], [0.556, -0.060, s * 0.050], [0.552, -0.130, s * 0.080]], 0.0048, { seg: 10 }); b.wire('nickel', [[0.553, -0.118, s * 0.0752], [0.550, -0.170, s * 0.098]], 0.0034); b.add('grip', new THREE.SphereGeometry(0.0080, 12, 8).scale(1.1, 0.7, 1.3).translate(s * 0.098, -0.172, -0.550), { worn: false }); }
    b.box('park', 0.0340, 0.0240, 0.0320, 0, 0.0300, 0.560, { r: 0.004 }); b.guard(-0.034, 0.022, -0.002, 0.028);
  },
  minigun(b) {
    b.tube('park', [[-0.092, 0.0520], [-0.080, 0.0680], [0.080, 0.0680], [0.092, 0.0740], [0.150, 0.0740], [0.164, 0.0620]], { seg: 36 }); for (const f of [-0.055, -0.005, 0.045]) b.tube('blued', [[f, 0.0676], [f + 0.0015, 0.0705], [f + 0.0105, 0.0705], [f + 0.012, 0.0676]], { seg: 36 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; b.tube('nickel', [[0.160, 0.0040], [0.1665, 0.0040]], { x: Math.cos(a) * 0.0560, y: Math.sin(a) * 0.0560, seg: 6 }); }
    // motor, feed chute and ammo box
    b.tube('park', [[-0.120, 0.0240], [-0.114, 0.0290], [0.040, 0.0290], [0.046, 0.0240]], { x: -0.078, y: -0.030, seg: 24 }); b.ribs('blued', 9, -0.095, 0.0140, 0.0600, 0.0600, -0.030, { x: -0.078, r: 0.026 });
    b.side('olive', [[-0.080, -0.120, 0.006], [0.044, -0.120, 0.006], [0.044, 0.020, 0.006], [-0.080, 0.020, 0.006]], 0.0960, { x: 0.128, bevel: 0.004 }); b.box('olive', 0.1020, 0.0140, 0.1320, 0.128, 0.0240, -0.018); b.wire('park', [[-0.050, 0.030, 0.128], [-0.046, 0.050, 0.128], [0.010, 0.050, 0.128], [0.014, 0.030, 0.128]], 0.0034); for (const f of [-0.050, 0.014]) b.box('park', 0.0030, 0.0280, 0.0140, 0.1785, 0.0140, f);
    for (let i = 0; i < 9; i++) { const t = i / 8, a = t * PI * 0.85; b.tube('brass', [[-0.024, 0.0052], [0.016, 0.0052], [0.022, 0.0038], [0.034, 0.0034], [0.042, 0.0012]], { x: 0.100 - Math.sin(a * 0.5) * 0.034, y: 0.036 + Math.sin(a) * 0.044, seg: 10 }); b.box('park', 0.0130, 0.0030, 0.0090, 0.100 - Math.sin(a * 0.5) * 0.034, 0.0415 + Math.sin(a) * 0.044, 0.000, { rz: 0.8 - a }); }
    // the top handle, and the grip behind
    b.wire('park', [[0.070, 0.060], [0.066, 0.110], [0.040, 0.128], [-0.060, 0.128], [-0.084, 0.112], [-0.088, 0.050]], 0.0085, { n: 40, seg: 12 }); b.wire('grip', [[0.030, 0.1285], [-0.010, 0.1290], [-0.050, 0.1285]], 0.0120, { n: 14, seg: 16 });
    b.upright('grip', [[-0.056, -0.040, 0.0160, 0.0220], [-0.080, -0.044, 0.0150, 0.0180], [-0.120, -0.052, 0.0160, 0.0195], [-0.168, -0.062, 0.0160, 0.0205], [-0.176, -0.064, 0.0140, 0.0180]]); b.guard(-0.026, 0.026, -0.064, 0.026);
  },
  launcher(b) {
    b.tube('olive', [[0.150, 0.0440], [0.154, 0.0455], [0.560, 0.0455], [0.560, 0.0395], [0.150, 0.0395]], { loop: true, y: 0.050, seg: 32 }); b.tube('park', [[0.552, 0.0500], [0.556, 0.0520], [0.592, 0.0520], [0.596, 0.0500], [0.596, 0.0400], [0.552, 0.0400]], { loop: true, y: 0.050, seg: 32 }); b.tube('dark', [[0.480, 0.0394], [0.482, 0.0394]], { y: 0.050, seg: 28 });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box('dark', 0.0020, 0.0120, 0.0300, s * 0.0452, 0.056, 0.250 + i * 0.046, { r: 0.005 });
    // the drum, with a round in each chamber
    const dr = new THREE.Shape(); for (let i = 0; i <= 120; i++) { const a = i / 120 * 2 * PI, k = Math.abs(((a / (PI / 3)) % 1) - 0.5) * 2, r = 0.0760 - 0.0080 * smooth((0.30 - (1 - k)) / 0.30); i ? dr.lineTo(Math.cos(a) * r, Math.sin(a) * r) : dr.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    b.add('park', new THREE.ExtrudeGeometry(dr, { depth: 0.1080, bevelEnabled: true, bevelThickness: 0.0030, bevelSize: 0.0030, bevelOffset: -0.0030, bevelSegments: 2 }).translate(0, 0.030, -0.1340));
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * PI, x = Math.cos(a) * 0.0490, y = 0.030 + Math.sin(a) * 0.0490; b.tube('dark', [[0.1372, 0.0205], [0.1380, 0.0205]], { x, y, seg: 22 }); b.tube('brass', [[0.0195, 0.0170], [0.0210, 0.0205], [0.0230, 0.0205]], { x, y, seg: 22 }); b.tube('nickel', [[0.0180, 0.0050], [0.0197, 0.0050]], { x, y, seg: 12 }); b.tube('olive', [[0.1378, 0.0185], [0.1430, 0.0150], [0.1455, 0.0060]], { x, y, seg: 20, smooth: true }); }
    b.tube('nickel', [[0.010, 0.0100], [0.150, 0.0100]], { y: 0.030 }); b.side('park', [[-0.030, -0.010, 0.006], [0.018, -0.046, 0.006], [0.018, 0.112, 0.008], [-0.026, 0.092, 0.012]], 0.0420, { bevel: 0.004 }); b.side('park', [[0.146, -0.020, 0.006], [0.166, -0.020, 0.004], [0.166, 0.114, 0.006], [0.146, 0.114, 0.006]], 0.0460, { bevel: 0.004 }); b.box('park', 0.0220, 0.0100, 0.1500, 0, 0.1150, 0.082);
    b.rail(0.020, 0.330, 0.1230); b.side('park', [[0.225, 0.128], [0.275, 0.128], [0.270, 0.168, 0.006], [0.232, 0.168, 0.006]], 0.0300, { holes: [[[0.238, 0.136, 0.003], [0.264, 0.136, 0.003], [0.262, 0.160, 0.003], [0.241, 0.160, 0.003]]] }); b.box('glass', 0.0240, 0.0260, 0.0020, 0, 0.1480, 0.272, { r: 0.003 });
    pistolGrip(b, -0.006, -0.004); b.guard(0.016, 0.066, -0.006, 0.026);
    b.upright('grip', [[0.010, 0.322, 0.0150, 0.0180], [-0.004, 0.322, 0.0135, 0.0155], [-0.046, 0.319, 0.0155, 0.0180], [-0.070, 0.317, 0.0160, 0.0185], [-0.077, 0.317, 0.0135, 0.0160]]); b.box('park', 0.0320, 0.0120, 0.0480, 0, 0.0060, 0.322);
    b.wire('park', [[-0.026, 0.050, 0.012], [-0.130, 0.040, 0.012], [-0.236, 0.030, 0.012]], 0.0052).wire('park', [[-0.026, 0.050, -0.012], [-0.130, 0.040, -0.012], [-0.236, 0.030, -0.012]], 0.0052); b.side('grip', [[-0.230, 0.062, 0.006], [-0.230, -0.058, 0.008], [-0.250, -0.062, 0.008], [-0.254, 0.060, 0.010]], 0.0400, { bevel: 0.005, round: 3 }); b.side('poly', [[-0.090, 0.056, 0.006], [-0.210, 0.044, 0.006], [-0.206, 0.066, 0.010], [-0.094, 0.076, 0.010]], 0.0340, { bevel: 0.006, round: 3 });
  },
  crossbow(b) {
    b.side('walnut', [[0.480, 0.026, 0.008], [0.482, 0.054, 0.003], [-0.050, 0.056, 0.004], [-0.090, 0.040, 0.018], [-0.130, 0.034, 0.018], [-0.262, 0.030, 0.008], [-0.266, -0.062, 0.010], [-0.180, -0.038, 0.020], [-0.100, -0.006, 0.018], [-0.030, 0.004, 0.010], [0.120, 0.008, 0.012], [0.300, 0.014, 0.020]], 0.0360, { bevel: 0.0080, round: 4 });
    b.side('grip', [[-0.262, 0.032, 0.006], [-0.262, -0.064, 0.008], [-0.276, -0.066, 0.008], [-0.278, 0.030, 0.008]], 0.0350, { bevel: 0.004, round: 3 });
    for (const s of [-1, 1]) b.box('blued', 0.0040, 0.0070, 0.4700, s * 0.0062, 0.0590, 0.245);   // the rail
    b.side('park', [[0.420, 0.020, 0.006], [0.505, 0.026, 0.010], [0.505, 0.070, 0.008], [0.420, 0.066, 0.004]], 0.0460, { bevel: 0.005 }); b.wire('park', [[0.500, 0.026, 0.026], [0.560, 0.022, 0.034], [0.600, 0.018, 0.030], [0.606, 0.018, 0], [0.600, 0.018, -0.030], [0.560, 0.022, -0.034], [0.500, 0.026, -0.026]], 0.0052, { n: 44, seg: 10 });   // stirrup
    for (const s of [-1, 1]) {
      // split limbs, curving back to a wheel at the tip
      for (const d of [-0.0085, 0.0085]) {
        const rings = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = s * (0.020 + 0.235 * t), f = 0.472 - 0.105 * t * t - 0.020 * t; const al = new V3(s * 0.235, 0, 0.210 * t + 0.020).normalize(); rings.push({ at: new V3(x, 0.058 + d * (1 - 0.35 * t), -f), x: 0.0056 - 0.0022 * t, y: 0.0062 - 0.0014 * t, n: 4, side: new V3().crossVectors(Y, al).normalize(), up: Y }); }
        b.add('poly', loft(rings, 14), { worn: false, shade: 1.5 });
      }
      b.side('park', [[0.440, 0.044, 0.003], [0.492, 0.044, 0.003], [0.492, 0.072, 0.003], [0.440, 0.072, 0.003]], 0.0340, { x: s * 0.0300, bevel: 0.003 }); b.tube('nickel', [[0, 0.0055], [0.004, 0.0055]], { x: s * 0.0340, y: 0.0735, f: 0.466, rx: PI / 2, seg: 6 });
      b.add('park', new THREE.TorusGeometry(0.0210, 0.0034, 8, 30).rotateX(PI / 2).translate(s * 0.2540, 0.058, -0.3480), { worn: false }); for (let i = 0; i < 3; i++) b.add('park', new THREE.BoxGeometry(0.0400, 0.0030, 0.0046).rotateY(i * PI / 3).translate(s * 0.2540, 0.058, -0.3480), { worn: false }); b.add('nickel', new THREE.CylinderGeometry(0.0042, 0.0042, 0.0220, 14).translate(s * 0.2540, 0.058, -0.3480), { worn: false });
      b.wire('cord', [[0.334, 0.0605, s * 0.2420], [0.240, 0.0640, s * 0.1180], [0.152, 0.0662, s * 0.0060]], 0.0014, { n: 14 }).wire('cord', [[0.366, 0.0530, s * 0.2560], [0.350, 0.0500, s * 0.0800], [0.360, 0.0500, -s * 0.1500], [0.364, 0.0530, -s * 0.2440]], 0.0011, { n: 18 });
    }
    b.wire('dark', [[0.154, 0.0662, 0.030], [0.150, 0.0664, 0], [0.154, 0.0662, -0.030]], 0.0020, { n: 10 });
    b.side('blued', [[0.060, 0.054], [0.156, 0.054], [0.156, 0.070, 0.003], [0.130, 0.080, 0.008], [0.070, 0.080, 0.006]], 0.0300, { bevel: 0.003 }); b.pin('nickel', 0.0038, 0.0318, 0, 0.0680, 0.110, true).pin('nickel', 0.0038, 0.0318, 0, 0.0680, 0.080, true);
    // a loaded bolt: carbon shaft, broadhead, three vanes
    b.tube('poly', [[0.150, 0.0042], [0.512, 0.0042]], { y: 0.0690, seg: 14 }); b.tube('nickel', [[0.508, 0.0044], [0.516, 0.0050], [0.526, 0.0040], [0.560, 0.0006]], { y: 0.0690, seg: 14 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + PI / 2, fin = (mat, pts, t) => { const g = new THREE.ExtrudeGeometry(outline(pts), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2).rotateY(PI / 2); g.rotateZ(a - PI / 2).translate(0, 0.0690, 0); b.add(mat, g, { worn: false }); }; fin('edge', [[0.516, 0.004], [0.556, 0.0006], [0.520, 0.0140]], 0.0008); if (i) fin('red', [[0.160, 0.004], [0.212, 0.004], [0.176, 0.0130, 0.002], [0.164, 0.0130, 0.002]], 0.0008); else fin('white', [[0.160, 0.004], [0.212, 0.004], [0.176, 0.0130, 0.002], [0.164, 0.0130, 0.002]], 0.0008); }
    // sight
    b.rail(0.050, 0.170, 0.0820, 0.0190); b.box('park', 0.0220, 0.0120, 0.0440, 0, 0.0930, 0.110); b.tube('park', [[0.084, 0.0130], [0.084, 0.0158], [0.136, 0.0158], [0.136, 0.0130]], { loop: true, y: 0.1130, seg: 26 }); b.tube('glass', [[0.130, 0.0131], [0.132, 0.0131]], { y: 0.1130, seg: 24 }); b.tube('park', [[0.010, 0.0060], [0.022, 0.0060]], { y: 0.1130, f: 0.110, ry: -PI / 2, seg: 16 });
    pistolGrip(b, -0.022, 0.006); b.guard(-0.004, 0.044, 0.006, 0.026);
  },
  flamethrower(b) {
    b.side('park', [[-0.020, -0.010, 0.006], [0.330, -0.006, 0.008], [0.346, 0.020, 0.008], [0.336, 0.050, 0.008], [-0.010, 0.052, 0.010], [-0.030, 0.020, 0.010]], 0.0440, { bevel: 0.0050 });
    b.tube('blued', [[0.335, 0.0200], [0.340, 0.0220], [0.650, 0.0220], [0.655, 0.0200]], { y: 0.030, seg: 26 });
    // the heat shield, full of holes, and the scorched nozzle
    for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { const a = (j + (i % 2) * 0.5) / 8 * 2 * PI; b.add('dark', new THREE.CylinderGeometry(0.0055, 0.0055, 0.0016, 12).rotateZ(-PI / 2).translate(0.0222, 0, 0).rotateZ(a).translate(0, 0.030, -(0.385 + i * 0.0280)), { worn: false }); }
    b.tube('forged', [[0.640, 0.0250], [0.645, 0.0285], [0.668, 0.0285], [0.690, 0.0220], [0.722, 0.0340], [0.740, 0.0340], [0.740, 0.0290], [0.700, 0.0160], [0.640, 0.0160]], { loop: true, y: 0.030, seg: 28 }); b.tube('dark', [[0.700, 0.0170], [0.702, 0.0170]], { y: 0.030 });
    b.wire('nickel', [[0.340, 0.056, 0.004], [0.500, 0.060, 0.004], [0.660, 0.062, 0.004], [0.724, 0.066, 0], [0.740, 0.056, 0]], 0.0030, { n: 30 }); for (const f of [0.420, 0.560]) b.tube('park', [[f, 0.0226], [f + 0.001, 0.0240], [f + 0.011, 0.0240], [f + 0.012, 0.0226]], { y: 0.030, seg: 26 });
    b.tube('glow', [[0.734, 0.0016], [0.741, 0.0016]], { y: 0.056, seg: 8 });
    // the fuel tank, strapped on underneath
    b.tube('red', [[0.082, 0.0160], [0.086, 0.0360], [0.098, 0.0500], [0.116, 0.0570], [0.258, 0.0570], [0.276, 0.0500], [0.288, 0.0360], [0.292, 0.0160]], { y: -0.088, seg: 36, smooth: true }); for (const f of [0.122, 0.234]) { b.tube('park', [[f, 0.0574], [f + 0.001, 0.0592], [f + 0.015, 0.0592], [f + 0.016, 0.0574]], { y: -0.088, seg: 36 }); b.box('park', 0.0240, 0.0300, 0.0160, 0, -0.0200, f + 0.008); }
    b.tube('brass', [[0.289, 0.0130], [0.300, 0.0130], [0.302, 0.0090], [0.312, 0.0090]], { y: -0.088, seg: 6 }); b.add('red', new THREE.TorusGeometry(0.0140, 0.0030, 8, 22).translate(0, -0.088, -0.3160), { worn: false }); for (let i = 0; i < 2; i++) b.add('red', new THREE.BoxGeometry(0.0270, 0.0032, 0.0032).rotateZ(i * PI / 2).translate(0, -0.088, -0.3160), { worn: false });
    b.wire('grip', [[0.304, -0.082, 0.010], [0.318, -0.068, 0.034], [0.316, -0.030, 0.044], [0.280, 0.004, 0.036], [0.236, 0.014, 0.022]], 0.0068, { n: 40, seg: 12 }); b.tube('brass', [[0, 0.0100], [0.012, 0.0100]], { x: 0.0200, y: 0.0150, f: 0.232, ry: -PI / 2, seg: 6 });
    // pressure gauge
    b.tube('brass', [[0, 0.0150], [0.002, 0.0170], [0.010, 0.0170], [0.012, 0.0150]], { x: -0.0210, y: 0.0260, f: 0.180, ry: PI / 2, seg: 26 }); b.add('cord', new THREE.CylinderGeometry(0.0142, 0.0142, 0.0010, 24).rotateZ(PI / 2).translate(-0.0336, 0.0260, -0.180), { worn: false }); b.box('red', 0.0006, 0.0014, 0.0120, -0.0344, 0.0290, 0.183, { rx: 0.7, bevel: 0.0001 });
    b.ribs('park', 8, 0.020, 0.0160, 0.0460, 0.0060, 0.0500);
    pistolGrip(b, 0.000, -0.006); b.guard(0.024, 0.072, -0.008, 0.026); b.upright('grip', [[-0.002, 0.386, 0.0150, 0.0180], [-0.014, 0.386, 0.0135, 0.0155], [-0.052, 0.383, 0.0155, 0.0180], [-0.074, 0.381, 0.0160, 0.0185], [-0.081, 0.381, 0.0135, 0.0160]]); b.side('park', [[0.330, 0.010], [0.412, 0.010], [0.406, -0.006, 0.004], [0.340, -0.006, 0.004]], 0.0320);
  },
  // the Butcher's: a slab of a blade, with a hole to hang it by
  cleaver(b) {
    b.side('forged', [[0.085, 0.066, 0.012], [0.405, 0.088, 0.010], [0.420, 0.078, 0.006], [0.420, -0.052], [0.100, -0.052], [0.072, -0.016, 0.012], [0.072, 0.034, 0.010]], 0.0064, { bevel: 0.0008, holes: [[[0.372, 0.058, 0.009], [0.392, 0.058, 0.009], [0.392, 0.076, 0.009], [0.372, 0.076, 0.009]]] });
    b.blade('edge', 'edge', 0.100, 0.420, () => -0.050, () => -0.076, 0.15, () => 0.0060, 8);
    b.side('walnut', [[0.084, 0.026, 0.008], [0.084, -0.016, 0.008], [0.020, -0.014, 0.014], [-0.060, -0.018, 0.014], [-0.112, -0.024, 0.014], [-0.116, 0.018, 0.014], [-0.040, 0.020, 0.020]], 0.0320, { bevel: 0.0080, round: 4 });
    for (const f of [0.058, -0.010, -0.080]) { b.pin('brass', 0.0060, 0.0334, 0, 0.002, f); b.pin('dark', 0.0020, 0.0338, 0, 0.002, f); }
  },
  axe(b) {
    const H = 0.770, pts = [[-0.050, -0.012, 0.0125, 0.0160], [-0.044, -0.011, 0.0165, 0.0240], [-0.020, -0.005, 0.0155, 0.0215], [0.030, 0.002, 0.0135, 0.0180], [0.120, 0.005, 0.0130, 0.0175], [0.300, 0.004, 0.0128, 0.0180], [0.500, 0.000, 0.0130, 0.0195], [0.680, -0.001, 0.0132, 0.0215], [0.740, 0, 0.0128, 0.0225], [0.808, 0, 0.0122, 0.0220]];
    b.solid('hickory', pts.map(p => [...p, 2.3]), { seg: 28, ownUv: true, len: 2 });
    // painted head, ground bright towards the curved bit; a pick behind
    const sec = (yy, half, thick, f = H) => ({ at: new V3(0, yy, -f), x: thick, y: half, n: 4, side: X, up: new V3(0, 0, 1) });
    b.add('red', loft([sec(0.034, 0.026, 0.0160), sec(0.028, 0.031, 0.0205), sec(0.000, 0.033, 0.0215), sec(-0.026, 0.031, 0.0200), sec(-0.050, 0.030, 0.0130), sec(-0.082, 0.039, 0.0085), sec(-0.100, 0.048, 0.0064)], 28), { worn: false });
    const bit = []; for (let i = 0; i <= 5; i++) { const t = i / 5; bit.push(sec(-0.099 - 0.026 * t, 0.0476 + 0.0080 * t, mix(0.0065, 0.0003, t))); } b.add('edge', loft(bit, 28), { worn: false });
    const pick = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pick.push(sec(0.030 + 0.104 * t, mix(0.0200, 0.0016, t ** 0.8), mix(0.0110, 0.0014, t), H - 0.014 * t * t)); } b.add('forged', loft(pick, 18), { worn: false });
    b.solid('endgrain', [[0.807, 0, 0.0120, 0.0218, 2.3], [0.810, 0, 0.0116, 0.0214, 2.3]]); b.box('dark', 0.0022, 0.0360, 0.0030, 0, 0, 0.8105, { bevel: 0.0002 }); for (const y of [-0.009, 0.009]) b.box('nickel', 0.0130, 0.0020, 0.0030, 0, y, 0.8108, { bevel: 0.0002 });
    for (let i = 0; i < 12; i++) b.solid('grip', [[-0.004 + i * 0.0120, 0.002, 0.0143, 0.0188, 2.3], [-0.002 + i * 0.0120, 0.002, 0.0153, 0.0199, 2.3], [0.007 + i * 0.0120, 0.002, 0.0149, 0.0195, 2.3], [0.0085 + i * 0.0120, 0.002, 0.0142, 0.0187, 2.3]]);
  },
  sledge(b) {
    const H = 0.860;
    b.solid('hickory', [[-0.060, 0, 0.0130, 0.0155], [-0.054, 0, 0.0172, 0.0205], [-0.030, 0, 0.0165, 0.0200], [0.060, 0, 0.0150, 0.0185], [0.300, 0, 0.0148, 0.0182], [0.600, 0, 0.0155, 0.0195], [0.780, 0, 0.0165, 0.0215], [0.822, 0, 0.0158, 0.0205], [0.902, 0, 0.0150, 0.0195]].map(p => [...p, 2.3]), { seg: 28, ownUv: true, len: 2 });
    // forged eight-sided head, drawn in either side of the eye, with bright, dinged faces
    const ring = (y, r, n = 8) => ({ y, r, n }), prof = [ring(-0.118, 0.0300), ring(-0.113, 0.0360), ring(-0.074, 0.0372), ring(-0.058, 0.0330), ring(-0.036, 0.0318), ring(-0.020, 0.0345), ring(0.020, 0.0345), ring(0.036, 0.0318), ring(0.058, 0.0330), ring(0.074, 0.0372), ring(0.113, 0.0360), ring(0.118, 0.0300)];
    for (let i = 0; i + 1 < prof.length; i++) { const p = prof[i], q = prof[i + 1], g = new THREE.CylinderGeometry(q.r * 1.06, p.r * 1.06, q.y - p.y, 8, 1, true).toNonIndexed(); g.computeVertexNormals(); b.add('forged', g.rotateY(PI / 8).translate(0, (p.y + q.y) / 2, -H), { worn: false }); }
    for (const s of [-1, 1]) { const dome = new THREE.LatheGeometry([[0.0320, 0], [0.0312, 0.0014], [0.0220, 0.0026], [0.0110, 0.0033], [0, 0.0036]].map(p => new V2(...p)), 32); if (s < 0) dome.rotateX(PI); b.add('bright', dome.translate(0, s * 0.1178, -H), { worn: false }); }
    b.solid('endgrain', [[0.901, 0, 0.0148, 0.0193, 2.3], [0.904, 0, 0.0144, 0.0189, 2.3]]); b.box('dark', 0.0024, 0.0320, 0.0030, 0, 0, 0.9045, { bevel: 0.0002 }); b.add('nickel', new THREE.TorusGeometry(0.0070, 0.0012, 6, 18).translate(0, 0, -0.9046), { worn: false });
    for (const f of [0.760, 0.796]) b.solid('dark', [[f, 0, 0.0172, 0.0222, 2.3], [f + 0.022, 0, 0.0172, 0.0222, 2.3]]);   // guard against missed swings
    for (let i = 0; i < 13; i++) b.solid('grip', [[-0.022 + i * 0.0120, 0, 0.0166, 0.0202, 2.3], [-0.020 + i * 0.0120, 0, 0.0177, 0.0213, 2.3], [-0.011 + i * 0.0120, 0, 0.0173, 0.0209, 2.3], [-0.0095 + i * 0.0120, 0, 0.0165, 0.0201, 2.3]]);
  },
};
// the minigun's barrels are separate, so they can spin
const BARRELS = b => {
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; b.barrel('blued', 0, 0.700, 0.0105, 0.0055, { x: Math.cos(a) * 0.0380, y: Math.sin(a) * 0.0380, seg: 18 }); }
  for (const [f, r] of [[0.070, 0.0560], [0.330, 0.0540], [0.600, 0.0560]]) { b.tube('park', [[f, r - 0.003], [f + 0.003, r], [f + 0.022, r], [f + 0.025, r - 0.003]], { seg: 34 }); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * PI; b.tube('nickel', [[f - 0.002, 0.0038], [f + 0.027, 0.0038]], { x: Math.cos(a) * 0.0440, y: Math.sin(a) * 0.0440, seg: 6 }); } }
  b.tube('park', [[0, 0.0140], [0.610, 0.0140]], { seg: 16 });
};

const made = {};
const meshes = (key, fn, g) => {
  made[key] ??= (() => { const b = new Build(); fn(b); return b.done(); })();
  const M = toolMats();
  for (const [mat, geo] of made[key]) g.add(new THREE.Mesh(geo, M[mat]));
  return g;
};
export const hasWeapon = kind => kind in MAKE;
export function buildWeapon(kind) {
  const g = meshes(kind, MAKE[kind], new THREE.Group());
  if (kind === 'minigun') { const r = new THREE.Group(); r.position.set(0, 0, -0.16); g.add(meshes('barrels', BARRELS, r)); g.userData.barrels = r; }
  return g;
}
