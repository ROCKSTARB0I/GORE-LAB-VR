// The guns, blades and other weapons, modelled like the hammer and the saw.
// Everything here is measured in metres: f = how far forward (-Z) from the grip,
// y = up, x = to the right. Each weapon's parts are joined together, one shape
// for each material, so even the detailed ones are cheap to draw in a headset.
import * as THREE from '../vendor/three.module.js';
import { toolMats, loft } from './handtools.js?v=66';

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
  // info: where the hand goes (grip.js reads it): every moulded grip (upright), trigger and guard
  constructor() { this.parts = {}; this.tagged = {}; this.cur = null; this.info = { uprights: [], triggers: [] }; }
  // the magazine: built apart from the gun so it can come out (reloading)
  mag(fn) { return this.part('mag', fn); }
  // a moving piece (reloading: the pump, a revolver's cylinder, the sawn-off's barrels, the lever),
  // its own group in the gun's own space
  part(name, fn) { this.cur = name; fn(this); this.cur = null; return this; }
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
    ((this.cur ? (this.tagged[this.cur] ??= {}) : this.parts)[mat] ??= []).push([P.array, N.array, U, C]);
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
    this.info.uprights.push({ mat, rings, x: o.x ?? 0 });
    return this.add(mat, loft(rings.map(([y, f, rx, rz, n = 2.8]) => ({ at: new V3(o.x ?? 0, y, -f), x: rx, y: rz, n, side: X, up: Zv })), o.seg ?? 20), { worn: false, tall: true, ...o });
  }
  // bent wire or tube through points [f, y, x]
  wire(mat, pts, r, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(([f, y, x = 0]) => new V3(x, y, -f)), !!o.closed, 'centripetal');
    return this.add(mat, new THREE.TubeGeometry(c, o.n ?? pts.length * 5, r, o.seg ?? 7, !!o.closed), { worn: false, ...o });
  }
  guard(f0, f1, top, drop, mat = 'park') {
    this.info.triggers.push({ m: (f0 + f1) / 2, top, drop, f0, f1 });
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
  // an outline seen from the muzzle end ([x, y, radius]), d deep, centred at f
  front(mat, pts, d, f, o = {}) {
    const bev = Math.min(o.bevel ?? 0.0008, d * 0.3), s = outline(pts);
    for (const h of o.holes ?? []) s.holes.push(outline(h, THREE.Path));
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: o.round ?? 1, curveSegments: o.curve ?? 5 });
    return this.add(mat, g.translate(0, 0, -f - (d - 2 * bev) / 2), { worn: !o.round, ...o });
  }
  // a revolver's cylinder: fluted at the front, a loaded chamber lined up with the bore at the top
  cyl(mat, shots, R, f0, f1, y, ring, chamber) {
    const step = 2 * PI / shots, a0 = PI / 2, s = new THREE.Shape(), bev = 0.0013, fl = mix(f0, f1, 0.34), dep = 0.0040 * R / 0.0222;
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * 2 * PI, u = (((a - a0 - step / 2) / step) % 1 + 1) % 1, dd = Math.min(u, 1 - u), r = R - dep * Math.sqrt(Math.max(0, 1 - (dd / 0.2) ** 2));
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    this.add(mat, new THREE.ExtrudeGeometry(s, { depth: f1 - fl - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelOffset: -bev * 0.9, bevelSegments: 1 }).translate(0, y, -(f1 - bev)));
    this.tube(mat, [[f0, R - 0.0005], [f0 + 0.0015, R], [fl + 0.0004, R], [fl + 0.0018, R - 0.0006]], { y, seg: 40 });
    for (let i = 0; i < shots; i++) {
      const a = a0 + i * step, x = Math.cos(a) * ring, yy = y + Math.sin(a) * ring;
      this.tube('dark', [[f1 + 0.0002, chamber], [f1 + 0.0006, chamber]], { x, y: yy, seg: 14 });
      this.tube('brass', [[f1 + 0.0006, chamber * 0.72], [f1 + 0.0009, chamber * 0.55]], { x, y: yy, seg: 12 });
    }
    return this;
  }
  done(parts = this.parts) {
    return Object.entries(parts).map(([mat, list]) => {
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
    b.mag(b => { b.side('poly', [[0.005, -0.081], [0.0075, -0.091, 0.003], [-0.047, -0.0925, 0.003], [-0.049, -0.083]], 0.0285); b.box('park', 0.02, 0.0790, 0.024, 0, -0.0435, -0.016); b.box('brass', 0.0090, 0.0045, 0.0168, 0, -0.0035, -0.016); });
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
    b.part('cyl', b => {
    const cyl = new THREE.Shape(), bore = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * 2 * PI, d = Math.abs(((a + PI / 6) / (PI / 3) % 1) - 0.5) * 2, r = 0.0222 - 0.0040 * Math.max(0, 1 - ((1 - d) / 0.42) ** 2) ** 0.5 * (1 - d < 0.42 ? 1 : 0); i ? cyl.lineTo(Math.cos(a) * r, Math.sin(a) * r) : cyl.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    b.add('nickel', new THREE.ExtrudeGeometry(cyl, { depth: 0.030, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelOffset: -0.0012, bevelSegments: 1 }).translate(0, 0.0345, -0.0575));
    b.tube('nickel', [[0.0100, 0.0218], [0.0115, 0.0222], [0.0270, 0.0222], [0.0285, 0.0216]], { y: 0.0345, seg: 36 });
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * PI + PI / 6, x = Math.cos(a) * 0.0143, y = 0.0345 + Math.sin(a) * 0.0143; b.tube('dark', [[0.0588, 0.0050], [0.0592, 0.0050]], { x, y, seg: 14 }); b.tube('brass', [[0.0082, 0.0058], [0.0100, 0.0058]], { x, y, seg: 14 }); b.pin('park', 0.0020, 0.0232, 0, 0.0345, 0.018); }
    });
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
    b.mag(b => {
    b.side('blued', [[0.102, -0.010], [0.134, -0.010], [0.140, -0.160, 0.002], [0.110, -0.163, 0.002]], 0.0220); b.side('poly', [[0.106, -0.157], [0.143, -0.154], [0.145, -0.168, 0.003], [0.105, -0.171, 0.003]], 0.0270); b.ribs('blued', 1, 0.118, 0.0060, 0.0240, 0.125, -0.085);
    });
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
    b.mag(b => {
    mag(0.0240, 0, 0, 'park');
    for (const s of [-1, 1]) for (const k of [0.25, 0.5, 0.75]) { const pts = []; for (let i = 1; i <= 8; i++) { const t = i / 8 * 0.93; pts.push([mix(0.040, 0.094, k) + 0.085 * t * t, mix(0.010 - 0.170 * t - 0.012 * t * t, 0.012 - 0.175 * t + 0.016 * t * t, k), s * 0.0118]); } b.wire('park', pts, 0.0016, { n: 16, seg: 6 }); }
    });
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
    b.part('pump', b => {
    b.solid('walnut', [[0.272, 0.021, 0.0200, 0.0180, 2.6], [0.280, 0.021, 0.0232, 0.0212, 2.6], [0.300, 0.020, 0.0240, 0.0225, 2.6], [0.420, 0.020, 0.0240, 0.0225, 2.6], [0.442, 0.021, 0.0232, 0.0212, 2.6], [0.450, 0.021, 0.0200, 0.0180, 2.6]], { len: 2 });
    for (let i = 0; i < 11; i++) b.solid('walnut', [[0.301 + i * 0.011, 0.020, 0.0246, 0.0231, 2.6], [0.3025 + i * 0.011, 0.020, 0.0254, 0.0239, 2.6], [0.3055 + i * 0.011, 0.020, 0.0254, 0.0239, 2.6], [0.307 + i * 0.011, 0.020, 0.0246, 0.0231, 2.6]]);
    });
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
    b.mag(b => {
    b.tube('olive', [[0.590, 0.0200], [0.640, 0.0240], [0.664, 0.0400], [0.700, 0.0430], [0.740, 0.0400], [0.778, 0.0260], [0.800, 0.0110]], { y: 0.060, seg: 30, smooth: true }); b.tube('brass', [[0.797, 0.0110], [0.806, 0.0110], [0.812, 0.0060], [0.824, 0.0050]], { y: 0.060 }); b.tube('red', [[0.676, 0.0428], [0.677, 0.0436], [0.687, 0.0436], [0.688, 0.0428]], { y: 0.060, seg: 30 });
    });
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
    b.mag(b => { b.side('park', [[0.048, -0.004], [0.112, -0.006], [0.116, -0.074, 0.004], [0.050, -0.070, 0.004]], 0.0240); b.ribs('park', 3, 0.066, 0.016, 0.0256, 0.050, -0.036); });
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
    b.mag(b => {
    b.side('olive', [[-0.080, -0.120, 0.006], [0.044, -0.120, 0.006], [0.044, 0.020, 0.006], [-0.080, 0.020, 0.006]], 0.0960, { x: 0.128, bevel: 0.004 }); b.box('olive', 0.1020, 0.0140, 0.1320, 0.128, 0.0240, -0.018); b.wire('park', [[-0.050, 0.030, 0.128], [-0.046, 0.050, 0.128], [0.010, 0.050, 0.128], [0.014, 0.030, 0.128]], 0.0034); for (const f of [-0.050, 0.014]) b.box('park', 0.0030, 0.0280, 0.0140, 0.1785, 0.0140, f);
    for (let i = 0; i < 9; i++) { const t = i / 8, a = t * PI * 0.85; b.tube('brass', [[-0.024, 0.0052], [0.016, 0.0052], [0.022, 0.0038], [0.034, 0.0034], [0.042, 0.0012]], { x: 0.100 - Math.sin(a * 0.5) * 0.034, y: 0.036 + Math.sin(a) * 0.044, seg: 10 }); b.box('park', 0.0130, 0.0030, 0.0090, 0.100 - Math.sin(a * 0.5) * 0.034, 0.0415 + Math.sin(a) * 0.044, 0.000, { rz: 0.8 - a }); }
    });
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
    b.mag(b => {
    b.tube('poly', [[0.150, 0.0042], [0.512, 0.0042]], { y: 0.0690, seg: 14 }); b.tube('nickel', [[0.508, 0.0044], [0.516, 0.0050], [0.526, 0.0040], [0.560, 0.0006]], { y: 0.0690, seg: 14 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + PI / 2, fin = (mat, pts, t) => { const g = new THREE.ExtrudeGeometry(outline(pts), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2).rotateY(PI / 2); g.rotateZ(a - PI / 2).translate(0, 0.0690, 0); b.add(mat, g, { worn: false }); }; fin('edge', [[0.516, 0.004], [0.556, 0.0006], [0.520, 0.0140]], 0.0008); if (i) fin('red', [[0.160, 0.004], [0.212, 0.004], [0.176, 0.0130, 0.002], [0.164, 0.0130, 0.002]], 0.0008); else fin('white', [[0.160, 0.004], [0.212, 0.004], [0.176, 0.0130, 0.002], [0.164, 0.0130, 0.002]], 0.0008); }
    });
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
// ---------------------------------------------------------------- more pistols, long guns and street weapons
const HANDLE = -PI / 2;
// a repeatable random number, so a weapon comes out the same every time
const prng = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
// A bar bent along a path in the f-y plane. size(t) -> [half width, half height, squareness, x shift];
// seg 6 and squareness 2 make it six-sided. flat: crisp faces instead of smooth ones.
function sweep(pts, size, { N = 60, seg = 16, t0 = 0, t1 = 1, flat = false } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(([f, y]) => new V3(0, y, -f)), false, 'centripetal'), rings = [];
  for (let i = 0; i <= N; i++) {
    const t = mix(t0, t1, i / N), p = c.getPointAt(t), T = c.getTangentAt(t), [rx, ry, n = 2, dx = 0] = size(t);
    rings.push({ at: p.setX(dx), x: rx, y: ry, n, side: X, up: new V3().crossVectors(X, T).normalize() });
  }
  let g = loft(rings, seg);
  if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  return g;
}
// a curved box magazine: front edge from (ff, top), back edge from (fb, top), deep, bowing forward by bow
function magazine(b, mat, ff, fb, top, deep, bow, w) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([ff + bow * t * t, top - deep * t]); }
  for (let i = 10; i >= 0; i--) { const t = i / 10; pts.push([fb + bow * t * t, top - deep * t * 0.985]); }
  return b.side(mat, pts, w, { bevel: 0.0018 });
}
// the trigger on its own (the guard() helper puts a wire guard round it as well)
const trigger = (b, m, top, drop, mat = 'blued') => (b.info.triggers.push({ m, top, drop, own: true }), b).side(mat, [[m - 0.004, top + 0.004], [m + 0.004, top + 0.004], [m + 0.0015, top - drop * 0.35, 0.004], [m + 0.005, top - drop * 0.72, 0.001], [m + 0.0015, top - drop * 0.74, 0.001], [m - 0.003, top - drop * 0.35, 0.004]], 0.0055, { bevel: 0.0008 });
// a thin glass shell turned on a lathe, broken off along a jagged line: r(f) outside, wall(f) thick, rows from f0 up to brk(angle)
function brokenShell(r, wall, f0, f1, brk, C = 48) {
  const rows = []; for (let f = f0; f < f1; f += 0.0055) rows.push(f); rows.push(f1);
  const top = Array.from({ length: C + 1 }, (_, i) => brk(i % C / C * 2 * PI)), pos = { out: [], in: [] }, R = rows.length;
  for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) {
    const a = i / C * 2 * PI, f = Math.min(rows[j], top[i]), ro = r(f), ri = ro - wall(f);
    pos.out.push(Math.cos(a) * ro, Math.sin(a) * ro, -f); pos.in.push(Math.cos(a) * ri, Math.sin(a) * ri, -f);
  }
  const grid = (p, inward) => {
    const idx = [], W = C + 1;
    for (let j = 0; j + 1 < R; j++) for (let i = 0; i < C; i++) { const a = j * W + i; inward ? idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1) : idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return g;
  };
  // the broken edge: outside top to inside top, all the way round; and the mouth at the far end
  const rim = [], mouth = [], last = (R - 1) * (C + 1);
  for (let i = 0; i < C; i++) for (const [list, base] of [[rim, last], [mouth, 0]]) {
    const o0 = pos.out.slice((base + i) * 3, (base + i) * 3 + 3), o1 = pos.out.slice((base + i + 1) * 3, (base + i + 1) * 3 + 3), n0 = pos.in.slice((base + i) * 3, (base + i) * 3 + 3), n1 = pos.in.slice((base + i + 1) * 3, (base + i + 1) * 3 + 3);
    list === rim ? list.push(...o0, ...o1, ...n1, ...o0, ...n1, ...n0) : list.push(...o0, ...n1, ...o1, ...o0, ...n0, ...n1);
  }
  const flat = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  const out = grid(pos.out, false), inn = grid(pos.in, true);
  out.computeVertexNormals(); inn.computeVertexNormals();
  return [out, inn, flat(rim), flat(mouth)];
}

Object.assign(MAKE, {
  // a little carry gun: short slide, stubby grip with a finger rest on the magazine, sand-coloured frame
  compact(b) {
    b.side('blued', [[-0.022, 0.026], [0.128, 0.026], [0.131, 0.039, 0.003], [0.127, 0.0535, 0.005], [-0.019, 0.0535, 0.005], [-0.024, 0.041, 0.004]], 0.0245, { bevel: 0.0036 });
    b.ribs('blued', 6, -0.0165, 0.0045, 0.0257, 0.017, 0.0405).ribs('blued', 4, 0.103, 0.0045, 0.0257, 0.017, 0.0405);
    b.box('nickel', 0.0250, 0.0105, 0.030, 0.0004, 0.0478, 0.044, { bevel: 0.0012 }); b.box('dark', 0.0256, 0.0015, 0.030, 0.0004, 0.0422, 0.044);
    b.barrel('nickel', 0.110, 0.1315, 0.0068, 0.0045, { y: 0.0420 }); b.tube('park', [[0.110, 0.0038], [0.1285, 0.0038], [0.1295, 0.0028]], { y: 0.0315, seg: 12 });
    b.side('tan', [[-0.030, 0.028, 0.002], [-0.036, 0.020, 0.003], [-0.026, 0.010, 0.004], [0.028, 0.005], [0.064, 0.007, 0.003], [0.070, 0.013, 0.003], [0.121, 0.0135, 0.002], [0.125, 0.027, 0.001]], 0.0235, { bevel: 0.002 });
    b.ribs('tan', 2, 0.098, 0.0095, 0.0185, 0.0035, 0.0122);
    b.upright('tangrip', [[0.012, -0.004, 0.0118, 0.0240, 3.2], [0.000, -0.005, 0.0122, 0.0222], [-0.020, -0.009, 0.0138, 0.0225], [-0.042, -0.0135, 0.0140, 0.0232], [-0.054, -0.016, 0.0136, 0.0228]]);
    b.mag(b => { b.side('poly', [[0.0045, -0.052], [0.0060, -0.060, 0.003], [-0.004, -0.064, 0.003], [-0.040, -0.0655, 0.003], [-0.041, -0.054]], 0.0262); b.box('park', 0.019, 0.0500, 0.022, 0, -0.0290, -0.014); b.box('brass', 0.0086, 0.0045, 0.0154, 0, -0.0035, -0.014); });
    b.guard(0.016, 0.060, 0.009, 0.024, 'tan');
    b.box('park', 0.0034, 0.0050, 0.0060, 0, 0.0555, 0.121); b.side('park', [[-0.017, 0.0525], [-0.002, 0.0525], [-0.005, 0.0600], [-0.015, 0.0600]], 0.0150); b.box('dark', 0.0032, 0.0035, 0.0130, 0, 0.0590, -0.0095);
    for (const [x, y, f] of [[0, 0.0560, 0.1178], [0.0045, 0.0570, -0.0158], [-0.0045, 0.0570, -0.0158]]) b.add('white', new THREE.SphereGeometry(0.0011, 8, 6).scale(1, 1, 0.5).translate(x, y, -f), { worn: false });
    b.box('park', 0.0270, 0.0040, 0.020, 0, 0.0245, 0.034, { r: 0.0015 }).pin('park', 0.0026, 0.0250, 0, 0.0185, 0.048).pin('park', 0.0016, 0.0248, 0, 0.0160, 0.006).pin('park', 0.0038, 0.0272, 0, 0.0030, 0.0150);
  },
  // a conducted-energy pistol: a fat yellow body and black grip, the cartridge (two barbed probes on
  // thin wires) clipped on the front, a laser and a light under the nose, a safety switch each side
  taser(b) {
    // the body: tall at the front where the cartridge clips in, a rounded back
    b.side('hiviz', [[-0.030, 0.010], [0.112, 0.010], [0.118, 0.016, 0.003], [0.118, 0.056, 0.003], [0.108, 0.062, 0.006], [-0.012, 0.062, 0.010], [-0.034, 0.050, 0.008], [-0.036, 0.022, 0.006]], 0.0330, { bevel: 0.0045, round: 2 });
    b.side('poly', [[-0.026, 0.024], [0.090, 0.024], [0.090, 0.050, 0.004], [-0.022, 0.050, 0.006]], 0.0342, { bevel: 0.002 });   // the black side panels
    b.ribs('hiviz', 5, 0.004, 0.004, 0.0346, 0.012, 0.037);   // grip ridges on the panel
    // the battery pack is the grip
    b.upright('poly', [[0.012, -0.004, 0.0128, 0.0250, 3.2], [0.000, -0.006, 0.0132, 0.0236], [-0.022, -0.010, 0.0142, 0.0238], [-0.046, -0.015, 0.0146, 0.0244], [-0.062, -0.019, 0.0140, 0.0238]]);
    b.side('hiviz', [[-0.040, -0.058], [0.008, -0.058], [0.010, -0.066, 0.003], [-0.044, -0.068, 0.003]], 0.0300);   // the pack's base
    b.guard(0.016, 0.062, 0.010, 0.025, 'poly');
    // safety switch, both sides, and the arc switch on the back
    for (const x of [-1, 1]) b.box('hiviz', 0.004, 0.006, 0.016, x * 0.0175, 0.040, 0.002, { r: 0.002 });
    b.box('dark', 0.026, 0.010, 0.010, 0, 0.050, -0.036, { r: 0.002 });
    b.box('red', 0.010, 0.006, 0.004, 0, 0.050, -0.042, { r: 0.001 });
    // under the nose: the light and the laser
    b.box('poly', 0.022, 0.012, 0.030, 0, 0.007, 0.100, { r: 0.003 });
    b.add('glass', new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 14).rotateX(PI / 2).translate(-0.004, 0.007, -0.1155), { worn: false, uv: false });
    b.add('red', new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 10).rotateX(PI / 2).translate(0.006, 0.007, -0.1155), { worn: false, uv: false });
    // the drive-stun electrodes either side of where the cartridge sits
    for (const y of [0.016, 0.054]) for (const x of [-1, 1]) b.pin('nickel', 0.0022, 0.004, x * 0.0175, y, 0.116);
    // the cartridge: a black block with a yellow band, two probe bays in its face
    b.mag(b => {
      b.side('poly', [[0.117, 0.012], [0.158, 0.012], [0.161, 0.016, 0.002], [0.161, 0.054, 0.002], [0.158, 0.058], [0.117, 0.058]], 0.0350, { bevel: 0.0025 });
      b.box('hiviz', 0.0356, 0.0075, 0.026, 0, 0.035, 0.134);
      for (const y of [0.024, 0.046]) {
        b.add('dark', new THREE.CylinderGeometry(0.0052, 0.0052, 0.003, 14).rotateX(PI / 2).translate(0, y, -0.1615), { worn: false, uv: false });
        b.add('nickel', new THREE.ConeGeometry(0.0022, 0.006, 8).rotateX(-PI / 2).translate(0, y, -0.1600), { worn: false, uv: false });   // the barb, sat in its bay
      }
      for (const x of [-1, 1]) b.box('dark', 0.002, 0.004, 0.010, x * 0.0177, 0.035, 0.150);   // release tabs
    });
  },
  // a steel-framed hammer gun: the top of the slide is cut away to show the barrel, walnut grips, a lanyard loop
  service(b) {
    const B = 0.046;
    b.side('blued', [[-0.030, 0.030], [0.072, 0.030], [0.072, 0.0575, 0.002], [-0.026, 0.0575, 0.006], [-0.033, 0.046, 0.004]], 0.0270, { bevel: 0.0026 });
    b.ribs('blued', 7, -0.022, 0.0042, 0.0282, 0.0190, 0.0430, { rx: -0.2 });
    for (const s of [-1, 1]) b.side('blued', [[0.070, 0.030], [0.152, 0.030], [0.152, 0.0505, 0.0015], [0.070, 0.0505]], 0.0060, { x: s * 0.0105, bevel: 0.0012 });
    b.side('blued', [[0.150, 0.030], [0.190, 0.030], [0.193, 0.040, 0.003], [0.190, 0.0560, 0.004], [0.150, 0.0560]], 0.0270, { bevel: 0.0026 });
    b.barrel('nickel', 0.040, 0.1935, 0.0076, 0.0047, { y: B, seg: 24 });
    b.side('park', [[0.176, 0.0555], [0.187, 0.0555], [0.186, 0.0615, 0.001], [0.180, 0.0615, 0.001]], 0.0032);
    b.side('park', [[-0.020, 0.0570], [-0.004, 0.0570], [-0.006, 0.0630], [-0.018, 0.0630]], 0.0150); b.box('dark', 0.0032, 0.0035, 0.0130, 0, 0.0620, -0.012);
    for (const s of [-1, 1]) b.box('park', 0.0030, 0.0070, 0.0120, s * 0.0150, 0.0500, -0.014, { r: 0.002 });
    // the frame, with its trigger guard forged in one piece
    b.side('blued', [[-0.034, 0.031, 0.002], [-0.040, 0.022, 0.003], [-0.030, 0.012, 0.004], [0.004, 0.008], [0.010, -0.018, 0.006], [0.020, -0.022, 0.004], [0.072, -0.022, 0.003], [0.079, -0.014, 0.002], [0.074, 0.010, 0.004], [0.136, 0.0135, 0.002], [0.140, 0.029, 0.001]], 0.0245, { bevel: 0.0020, holes: [[[0.016, 0.006, 0.003], [0.064, 0.007, 0.004], [0.068, -0.016, 0.004], [0.020, -0.016, 0.005]]] });
    b.side('park', [[0.026, 0.008], [0.034, 0.008], [0.031, -0.002, 0.004], [0.035, -0.011, 0.001], [0.030, -0.012, 0.001], [0.025, -0.002, 0.004]], 0.0055, { bevel: 0.0008 });
    b.side('park', [[-0.026, 0.032], [-0.036, 0.034], [-0.042, 0.048, 0.003], [-0.055, 0.061, 0.002], [-0.051, 0.066, 0.002], [-0.037, 0.058, 0.004], [-0.027, 0.054]], 0.0075); b.pin('nickel', 0.0022, 0.0250, 0, 0.040, -0.030);
    b.upright('blued', [[0.014, -0.010, 0.0112, 0.0250, 3], [0.000, -0.011, 0.0115, 0.0238], [-0.024, -0.016, 0.0118, 0.0244], [-0.052, -0.022, 0.0118, 0.0252], [-0.080, -0.028, 0.0116, 0.0256], [-0.088, -0.0295, 0.0110, 0.0250]]);
    b.upright('walnut', [[0.008, -0.011, 0.0140, 0.0170, 3], [-0.004, -0.012, 0.0148, 0.0195], [-0.030, -0.017, 0.0152, 0.0205], [-0.060, -0.023, 0.0152, 0.0210], [-0.080, -0.027, 0.0148, 0.0205], [-0.084, -0.028, 0.0138, 0.0185]]);
    b.pin('brass', 0.0032, 0.0312, 0, -0.045, -0.020, true);
    b.mag(b => { b.side('blued', [[-0.003, -0.086], [-0.002, -0.094, 0.002], [-0.055, -0.095, 0.002], [-0.056, -0.087]], 0.0240); b.box('park', 0.019, 0.0830, 0.022, 0, -0.0455, -0.022); b.box('brass', 0.0086, 0.0045, 0.0154, 0, -0.0035, -0.022); });
    b.add('nickel', new THREE.TorusGeometry(0.0055, 0.0013, 6, 16).rotateY(PI / 2).translate(0, -0.0985, 0.048), { worn: false });
    b.box('park', 0.0285, 0.0040, 0.024, 0, 0.0265, 0.040, { r: 0.0015 }).pin('park', 0.0026, 0.0262, 0, 0.0195, 0.054).pin('park', 0.0016, 0.0262, 0, 0.0170, 0.004).pin('park', 0.0040, 0.0275, 0, 0.0000, 0.006);
  },
  // a big gas-operated hand cannon: heavy flat-sided barrel, vented rib, ported brake, chunky rubber grip
  handcannon(b) {
    const B = 0.052;
    b.side('nickel', [[-0.038, 0.030, 0.004], [0.116, 0.028], [0.118, 0.072, 0.003], [-0.030, 0.072, 0.006], [-0.042, 0.052, 0.004]], 0.0330, { bevel: 0.0042 });
    b.ribs('nickel', 7, -0.030, 0.0055, 0.0344, 0.026, 0.051);
    b.solid('nickel', [[0.112, B, 0.0150, 0.0172, 3.2], [0.258, B, 0.0150, 0.0172, 3.2]], { len: 2 });
    b.side('nickel', [[0.112, 0.066], [0.256, 0.066], [0.256, 0.0775, 0.001], [0.112, 0.0775]], 0.0110, { holes: [0, 1, 2, 3, 4, 5].map(i => [[0.122 + i * 0.022, 0.0698, 0.001], [0.136 + i * 0.022, 0.0698, 0.001], [0.136 + i * 0.022, 0.0742, 0.001], [0.122 + i * 0.022, 0.0742, 0.001]]) });
    b.side('park', [[0.256, 0.034], [0.292, 0.034], [0.294, 0.044, 0.003], [0.292, 0.070, 0.004], [0.256, 0.070]], 0.0310, { bevel: 0.003, holes: [0, 1, 2].map(i => [[0.262 + i * 0.0095, 0.043, 0.0015], [0.268 + i * 0.0095, 0.043, 0.0015], [0.268 + i * 0.0095, 0.062, 0.0015], [0.262 + i * 0.0095, 0.062, 0.0015]]) });
    b.barrel('park', 0.288, 0.2945, 0.0130, 0.0062, { y: B, seg: 22 });
    b.box('red', 0.0034, 0.0070, 0.0110, 0, 0.0805, 0.246, { r: 0.002 }); b.side('park', [[-0.026, 0.071], [-0.002, 0.071], [-0.004, 0.080, 0.002], [-0.024, 0.080, 0.002]], 0.0200); b.box('dark', 0.0040, 0.0040, 0.0210, 0, 0.0790, -0.014);
    b.side('nickel', [[-0.042, 0.032, 0.002], [-0.048, 0.022, 0.004], [-0.036, 0.008, 0.004], [0.010, 0.004], [0.076, 0.004, 0.004], [0.084, 0.012, 0.003], [0.252, 0.016, 0.003], [0.256, 0.034, 0.002]], 0.0300, { bevel: 0.003 });
    b.guard(0.014, 0.078, 0.006, 0.032, 'nickel');
    b.upright('grip', [[0.012, -0.006, 0.0150, 0.0285, 3], [-0.004, -0.008, 0.0160, 0.0265], [-0.032, -0.015, 0.0172, 0.0268], [-0.062, -0.022, 0.0175, 0.0278], [-0.092, -0.029, 0.0172, 0.0285], [-0.100, -0.031, 0.0164, 0.0276]]);
    b.mag(b => { b.side('park', [[-0.001, -0.097], [0.000, -0.106, 0.003], [-0.061, -0.107, 0.003], [-0.062, -0.098]], 0.0330); b.box('park', 0.024, 0.0940, 0.026, 0, -0.0510, -0.022); b.box('brass', 0.0108, 0.0045, 0.0182, 0, -0.0035, -0.022); });
    b.side('park', [[-0.034, 0.040], [-0.042, 0.044, 0.003], [-0.056, 0.066, 0.008], [-0.048, 0.078, 0.008], [-0.036, 0.070, 0.004], [-0.030, 0.058]], 0.0085, { holes: [[[-0.045, 0.064, 0.003], [-0.050, 0.068, 0.003], [-0.046, 0.073, 0.003], [-0.041, 0.069, 0.003]]] });
    for (const s of [-1, 1]) b.box('park', 0.0036, 0.0060, 0.020, s * 0.0180, 0.064, -0.020, { r: 0.002 });
    b.box('park', 0.0345, 0.0050, 0.030, 0, 0.0290, 0.045, { r: 0.002 }).pin('park', 0.0030, 0.0320, 0, 0.0200, 0.062).pin('park', 0.0045, 0.0335, 0, 0.0000, 0.010);
  },
  // full auto, small: ported compensator, selector switch, a long magazine hanging out of the grip
  mpistol(b) {
    b.side('park', [[-0.026, 0.028], [0.150, 0.028], [0.152, 0.044, 0.003], [0.149, 0.0575, 0.004], [-0.022, 0.0575, 0.005], [-0.028, 0.046, 0.004]], 0.0262, { bevel: 0.0032 });
    b.ribs('park', 7, -0.020, 0.0045, 0.0272, 0.020, 0.0430);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('dark', 0.0012, 0.0055, 0.0150, s * 0.0127, 0.0470, 0.092 + i * 0.019, { r: 0.0027, rx: -0.45 });
    b.box('nickel', 0.0262, 0.0120, 0.032, 0.0004, 0.0495, 0.050, { bevel: 0.0012 }); b.box('dark', 0.0268, 0.0016, 0.032, 0.0004, 0.0432, 0.050);
    b.side('park', [[0.150, 0.031], [0.186, 0.031], [0.188, 0.036, 0.002], [0.188, 0.053, 0.003], [0.150, 0.054]], 0.0230, { bevel: 0.0024, holes: [0, 1].map(i => [[0.158 + i * 0.012, 0.0405, 0.0012], [0.165 + i * 0.012, 0.0405, 0.0012], [0.165 + i * 0.012, 0.0500, 0.0012], [0.158 + i * 0.012, 0.0500, 0.0012]]) });
    for (let i = 0; i < 3; i++) b.box('dark', 0.0080, 0.0012, 0.0045, 0, 0.0532, 0.157 + i * 0.0095, { r: 0.002, bevel: 0.0002 });
    b.barrel('park', 0.170, 0.1885, 0.0062, 0.0045, { y: 0.0445 }); b.tube('blued', [[0.120, 0.0072], [0.170, 0.0072]], { y: 0.0445, seg: 16 });
    b.side('poly', [[-0.034, 0.030, 0.002], [-0.040, 0.022, 0.003], [-0.030, 0.012, 0.004], [0.030, 0.006], [0.072, 0.008, 0.003], [0.078, 0.014, 0.003], [0.145, 0.0145, 0.002], [0.149, 0.029, 0.001]], 0.0255, { bevel: 0.002 });
    b.ribs('poly', 4, 0.100, 0.0095, 0.0200, 0.0035, 0.0135);
    b.upright('grip', [[0.014, -0.004, 0.0126, 0.026, 3.2], [0.000, -0.005, 0.0130, 0.0235], [-0.022, -0.009, 0.0146, 0.0235], [-0.050, -0.015, 0.0150, 0.0245], [-0.076, -0.021, 0.0150, 0.0250], [-0.083, -0.0225, 0.0146, 0.0245]]);
    b.side('poly', [[0.007, -0.078], [0.008, -0.086, 0.002], [-0.050, -0.087, 0.002], [-0.051, -0.079]], 0.0300);
    b.mag(b => {
    b.side('park', [[0.0040, -0.084], [-0.019, -0.196, 0.002], [-0.049, -0.196, 0.002], [-0.036, -0.084]], 0.0215, { bevel: 0.0018 });
    for (let i = 0; i < 6; i++) { const y = -0.100 - i * 0.016, f = -0.036 - (y + 0.084) / 0.112 * 0.013 + 0.006; b.box('dark', 0.0219, 0.0032, 0.0032, 0, y, f, { r: 0.0015, bevel: 0.0003 }); }
    b.side('poly', [[-0.016, -0.192], [-0.0155, -0.205, 0.003], [-0.054, -0.205, 0.003], [-0.052, -0.192]], 0.0262);
    b.box('park', 0.019, 0.0800, 0.022, 0, -0.0440, -0.016); b.box('brass', 0.0086, 0.0045, 0.0154, 0, -0.0035, -0.016);
    });
    b.guard(0.016, 0.064, 0.009, 0.026, 'poly');
    b.box('park', 0.0030, 0.0060, 0.0110, -0.0140, 0.0230, -0.018, { r: 0.002, rx: 0.4 }); b.pin('park', 0.0035, 0.0290, 0, 0.0230, -0.014);
    b.box('park', 0.0040, 0.0060, 0.0080, 0, 0.0600, 0.142); b.side('park', [[-0.016, 0.057], [0.000, 0.057], [-0.003, 0.0655], [-0.014, 0.0655]], 0.0165); b.box('dark', 0.0036, 0.0040, 0.0140, 0, 0.0640, -0.0075);
    b.box('park', 0.0290, 0.0042, 0.026, 0, 0.0255, 0.034, { r: 0.0015 }).pin('park', 0.0028, 0.0272, 0, 0.0190, 0.050).pin('park', 0.0042, 0.0300, 0, 0.0020, 0.0165);
  },
  // a five-shot snub: two-inch barrel, the hammer hidden under a hump in the frame, rubber boot grip
  snub(b) {
    const C = 0.0300, B = 0.0405;
    b.barrel('blued', 0.044, 0.100, 0.0082, 0.0047, { y: B, seg: 24 });
    b.side('blued', [[0.044, 0.0345], [0.096, 0.0345], [0.099, 0.029, 0.003], [0.092, 0.0225, 0.004], [0.046, 0.0225]], 0.0120, { bevel: 0.0024 });
    b.side('blued', [[0.060, 0.0470], [0.097, 0.0470], [0.097, 0.0505, 0.001], [0.088, 0.0545, 0.002], [0.080, 0.0545]], 0.0040, { bevel: 0.0008 });
    b.side('blued', [[0.046, 0.0545, 0.002], [-0.010, 0.0545, 0.004], [-0.026, 0.051, 0.008], [-0.040, 0.036, 0.010], [-0.044, 0.016, 0.006], [-0.034, 0.000, 0.006], [0.000, 0.004, 0.004], [0.030, 0.004, 0.004], [0.046, 0.014, 0.004]], 0.0170, { bevel: 0.0026, holes: [[[0.006, 0.0110, 0.001], [0.0455, 0.0110, 0.001], [0.0455, 0.0495, 0.001], [0.006, 0.0495, 0.001]]] });
    b.box('dark', 0.0020, 0.0010, 0.050, 0, 0.0546, 0.018);
    b.part('cyl', b => {
    b.cyl('blued', 5, 0.0185, 0.008, 0.044, C, 0.0105, 0.0048);
    b.pin('park', 0.0018, 0.0196, 0, C, 0.026);
    });
    b.upright('grip', [[0.010, -0.030, 0.0105, 0.0135], [-0.002, -0.032, 0.0140, 0.0172], [-0.022, -0.037, 0.0150, 0.0185], [-0.042, -0.043, 0.0154, 0.0195], [-0.053, -0.047, 0.0142, 0.0182], [-0.058, -0.049, 0.0110, 0.0145]]);
    b.guard(-0.004, 0.036, 0.004, 0.022, 'blued');
    b.box('park', 0.0030, 0.0070, 0.0110, -0.0095, 0.0360, -0.004, { r: 0.002 });
    b.pin('blued', 0.0022, 0.0176, 0, 0.0250, -0.020, true).pin('blued', 0.0022, 0.0176, 0, 0.0080, 0.024, true);
  },
  // a long-barrelled stainless hunting revolver: full-length lug, vented rib, a long eye relief scope
  hunter(b) {
    const C = 0.0350, B = 0.0485;
    b.barrel('nickel', 0.062, 0.300, 0.0105, 0.0058, { y: B, seg: 26 });
    b.side('nickel', [[0.060, B], [0.298, B], [0.300, 0.036, 0.003], [0.292, 0.0275, 0.004], [0.064, 0.0275]], 0.0165, { bevel: 0.003 });
    b.side('nickel', [[0.062, 0.0540], [0.298, 0.0540], [0.298, 0.0665, 0.0015], [0.062, 0.0665]], 0.0080, { holes: [0, 1, 2, 3, 4, 5].map(i => [[0.090 + i * 0.033, 0.0598, 0.001], [0.110 + i * 0.033, 0.0598, 0.001], [0.110 + i * 0.033, 0.0636, 0.001], [0.090 + i * 0.033, 0.0636, 0.001]]) });
    b.side('nickel', [[0.064, 0.0665, 0.002], [-0.020, 0.0665, 0.004], [-0.034, 0.054, 0.006], [-0.042, 0.032, 0.008], [-0.047, 0.008, 0.006], [-0.032, -0.006, 0.006], [0.008, 0.002, 0.004], [0.040, 0.003, 0.004], [0.064, 0.014, 0.005]], 0.0200, { bevel: 0.0028, holes: [[[0.007, 0.0100, 0.001], [0.0615, 0.0100, 0.001], [0.0615, 0.0605, 0.001], [0.007, 0.0605, 0.001]]] });
    b.part('cyl', b => {
    b.cyl('nickel', 6, 0.0240, 0.008, 0.0605, C, 0.0135, 0.0058);
    });
    b.side('park', [[-0.030, 0.050], [-0.018, 0.062], [-0.026, 0.074, 0.002], [-0.044, 0.078, 0.002], [-0.046, 0.0745, 0.001], [-0.034, 0.068, 0.004]], 0.0070); b.ribs('park', 4, -0.0455, 0.0026, 0.0082, 0.0012, 0.0778);
    b.side('park', [[-0.016, 0.0655], [0.006, 0.0655], [-0.004, 0.0720], [-0.014, 0.0720]], 0.0120); b.box('dark', 0.0030, 0.0030, 0.012, 0, 0.0715, -0.009);
    b.guard(-0.004, 0.046, 0.002, 0.026, 'nickel');
    b.box('park', 0.0030, 0.0080, 0.0120, -0.0110, 0.0400, -0.006, { r: 0.002 });
    b.pin('nickel', 0.0026, 0.0206, 0, 0.0080, 0.030, true).pin('nickel', 0.0026, 0.0206, 0, 0.0080, -0.016, true);
    b.upright('grip', [[0.016, -0.032, 0.0120, 0.0150], [0.002, -0.035, 0.0160, 0.0195], [-0.020, -0.038, 0.0165, 0.0200], [-0.032, -0.041, 0.0158, 0.0186], [-0.044, -0.044, 0.0168, 0.0205], [-0.058, -0.049, 0.0160, 0.0190], [-0.072, -0.054, 0.0172, 0.0215], [-0.090, -0.061, 0.0175, 0.0225], [-0.096, -0.063, 0.0150, 0.0200]]);
    // the scope, on two rings standing on the rib
    const S = 0.095;
    b.tube('park', [[0.040, 0.0150], [0.048, 0.0165], [0.080, 0.0165], [0.090, 0.0115], [0.214, 0.0115], [0.228, 0.0168], [0.266, 0.0168], [0.266, 0.0145], [0.220, 0.0095], [0.044, 0.0130]], { loop: true, y: S, seg: 30 });
    b.tube('glass', [[0.258, 0.0146], [0.261, 0.0100], [0.262, 0.0001]], { y: S, seg: 28, smooth: true }); b.tube('glass', [[0.044, 0.0131], [0.046, 0.0131]], { y: S, seg: 24 });
    b.tube('park', [[0, 0.0085], [0.012, 0.0085], [0.013, 0.0072]], { y: S + 0.0095, f: 0.150, rx: PI / 2, seg: 20 }); b.tube('park', [[0, 0.0080], [0.011, 0.0080], [0.012, 0.0068]], { x: 0.0090, y: S, f: 0.150, ry: -PI / 2, seg: 20 });
    for (const f of [0.110, 0.200]) { b.tube('park', [[f - 0.007, 0.0114], [f - 0.007, 0.0150], [f + 0.007, 0.0150], [f + 0.007, 0.0114]], { loop: true, y: S, seg: 26 }); b.box('park', 0.0120, 0.0160, 0.0140, 0, 0.0740, f, { r: 0.002 }); for (const s of [-1, 1]) b.pin('nickel', 0.0020, 0.0040, s * 0.0150, S + 0.004, f); }
  },
  // a side-by-side cut down at both ends: two hammers, two triggers, freshly sawn muzzles and a hacked-off stock
  sawnoff(b) {
    const B = 0.050;
    b.part('barrels', b => {
    for (const s of [-1, 1]) { b.barrel('blued', 0.040, 0.300, 0.0124, 0.0092, { x: s * 0.0124, y: B, seg: 24 }); b.tube('edge', [[0.2990, 0.01245], [0.3003, 0.01245], [0.3003, 0.0093], [0.2990, 0.0093]], { loop: true, x: s * 0.0124, y: B, seg: 24 }); }
    b.box('blued', 0.0090, 0.0060, 0.255, 0, B + 0.0098, 0.170); b.box('blued', 0.0080, 0.0060, 0.200, 0, B - 0.0098, 0.180);
    b.add('brass', new THREE.SphereGeometry(0.0022, 10, 8).translate(0, B + 0.0135, -0.290), { worn: false });
    });
    b.side('nickel', [[-0.046, 0.052, 0.006], [-0.032, 0.066, 0.006], [0.040, 0.066], [0.040, 0.0375], [0.072, 0.0375, 0.002], [0.074, 0.022, 0.006], [0.062, 0.012, 0.008], [-0.020, 0.010, 0.006], [-0.048, 0.026, 0.008]], 0.0480, { bevel: 0.004 });
    b.pin('nickel', 0.0055, 0.0490, 0, 0.0240, 0.066);
    b.box('nickel', 0.0070, 0.0040, 0.032, 0.006, 0.0680, -0.014, { r: 0.002, ry: 0.35 }); b.box('park', 0.0060, 0.0030, 0.010, 0, 0.0675, -0.036, { r: 0.002 });
    for (const s of [-1, 1]) { b.side('park', [[-0.016, 0.054], [-0.028, 0.060], [-0.040, 0.072, 0.003], [-0.052, 0.080, 0.002], [-0.050, 0.0845, 0.002], [-0.036, 0.080, 0.004], [-0.020, 0.066]], 0.0055, { x: s * 0.0115, bevel: 0.0008 }); b.ribs('park', 3, -0.0525, 0.0028, 0.0060, 0.0010, 0.0838, { x: s * 0.0115 }); }
    b.pin('nickel', 0.0030, 0.0500, 0, 0.0560, -0.022, true);
    b.part('barrels', b => {
    b.solid('walnut', [[0.074, 0.030, 0.0200, 0.0090, 2.6], [0.082, 0.029, 0.0235, 0.0125, 2.6], [0.170, 0.032, 0.0228, 0.0115, 2.6], [0.182, 0.034, 0.0190, 0.0085, 2.6]], { len: 2 });
    });
    const wrist = [[-0.020, 0.042], [-0.046, 0.035], [-0.066, 0.018], [-0.078, -0.006], [-0.086, -0.032], [-0.090, -0.056]], wr = t => [mix(0.0160, 0.0178, t), mix(0.0200, 0.0290, smooth(t * 1.3)), 2.6];
    b.add('walnut', sweep(wrist, wr, { N: 28, seg: 22, t1: 0.985 }), { worn: false }); b.add('endgrain', sweep(wrist, wr, { N: 2, seg: 22, t0: 0.985 }), { worn: false });
    b.box('nickel', 0.0060, 0.0030, 0.030, 0, 0.0570, -0.048, { r: 0.0015, rx: 0.3 });
    b.guard(-0.032, 0.024, 0.010, 0.026, 'nickel'); trigger(b, -0.017, 0.010, 0.022);
  },
  // a lever-action carbine: brass receiver, tube magazine under the barrel, a big loop lever, saddle ring
  lever(b) {
    const B = 0.045;
    b.side('brass', [[-0.040, 0.050, 0.006], [-0.028, 0.060, 0.004], [0.074, 0.060, 0.004], [0.086, 0.052, 0.003], [0.086, 0.012, 0.003], [0.074, 0.008, 0.002], [-0.020, 0.008, 0.002], [-0.042, 0.022, 0.006]], 0.0300, { bevel: 0.0030 });
    b.box('park', 0.0012, 0.0110, 0.0300, 0.0152, 0.0240, 0.052, { r: 0.004, bevel: 0.0003 });
    b.box('dark', 0.0120, 0.0012, 0.0460, 0, 0.0601, 0.026, { r: 0.003, bevel: 0.0002 }); b.box('blued', 0.0100, 0.0050, 0.0440, 0, 0.0585, 0.024);
    b.pin('park', 0.0030, 0.0312, 0, 0.0450, 0.006, true).pin('park', 0.0030, 0.0312, 0, 0.0200, 0.066, true).pin('park', 0.0025, 0.0312, 0, 0.0160, -0.024, true);
    b.side('park', [[-0.026, 0.050], [-0.034, 0.058], [-0.048, 0.070, 0.002], [-0.055, 0.0695, 0.002], [-0.046, 0.056, 0.004], [-0.036, 0.046]], 0.0065, { bevel: 0.0008 });
    b.barrel('blued', 0.085, 0.640, 0.0092, 0.0045, { y: B, seg: 22 });
    b.tube('blued', [[0.085, 0.0080], [0.575, 0.0080], [0.578, 0.0074]], { y: 0.0255, seg: 18 }); b.tube('nickel', [[0.574, 0.0076], [0.584, 0.0076], [0.586, 0.0060]], { y: 0.0255, seg: 18 });
    b.side('blued', [[0.562, 0.0155], [0.574, 0.0155], [0.574, 0.0545, 0.006], [0.562, 0.0545, 0.006]], 0.0210, { bevel: 0.0025, round: 2 }); b.pin('park', 0.0018, 0.0216, 0, 0.0350, 0.568);
    b.solid('walnut', [[0.088, 0.030, 0.0150, 0.0170, 2.4], [0.095, 0.030, 0.0160, 0.0185, 2.4], [0.300, 0.030, 0.0156, 0.0182, 2.4], [0.312, 0.031, 0.0140, 0.0160, 2.4]], { len: 2 });
    b.solid('blued', [[0.310, 0.031, 0.0148, 0.0168, 2.4], [0.322, 0.031, 0.0148, 0.0168, 2.4], [0.325, 0.031, 0.0132, 0.0152, 2.4]]);
    b.side('park', [[0.612, 0.050], [0.628, 0.050], [0.626, 0.060, 0.001], [0.616, 0.058]], 0.0060); b.add('brass', new THREE.SphereGeometry(0.0016, 10, 8).translate(0, 0.0605, -0.622), { worn: false });
    b.front('park', [[-0.008, 0.052], [0.008, 0.052], [0.008, 0.058], [0.0055, 0.0615, 0.001], [0.0015, 0.0585, 0.0005], [-0.0015, 0.0585, 0.0005], [-0.0055, 0.0615, 0.001], [-0.008, 0.058]], 0.0040, 0.200);
    b.add('blued', new THREE.TorusGeometry(0.0110, 0.0016, 6, 20).rotateY(PI / 2).translate(-0.0172, 0.024, -0.020), { worn: false }); b.pin('park', 0.0030, 0.0060, -0.0170, 0.0340, 0.020);
    // the lever: one forged plate, open for the trigger finger and the other three
    b.part('lever', b => {
    b.side('blued', [[0.082, 0.010], [0.080, -0.002, 0.004], [0.042, -0.014, 0.010], [0.030, -0.066, 0.014], [-0.050, -0.068, 0.016], [-0.064, -0.020, 0.014], [-0.052, 0.010]], 0.0075, { bevel: 0.0015, holes: [
      [[-0.044, 0.003, 0.004], [0.062, 0.004, 0.003], [0.040, -0.007, 0.005], [-0.040, -0.011, 0.006], [-0.054, -0.007, 0.004]],
      [[0.022, -0.021, 0.008], [0.016, -0.058, 0.010], [-0.042, -0.060, 0.012], [-0.054, -0.021, 0.010], [-0.030, -0.017, 0.006]]] });
    });
    b.pin('park', 0.0034, 0.0090, 0, 0.0040, 0.076); trigger(b, 0.000, 0.008, 0.016, 'park');
    b.solid('walnut', [[-0.038, 0.032, 0.0148, 0.0230, 3], [-0.048, 0.030, 0.0145, 0.0215, 2.6], [-0.080, 0.026, 0.0140, 0.0195, 2.4], [-0.130, 0.020, 0.0160, 0.0270, 2.4], [-0.230, 0.008, 0.0185, 0.0420, 2.5], [-0.345, -0.006, 0.0200, 0.0560, 2.7], [-0.352, -0.007, 0.0198, 0.0555, 2.7]], { len: 2.4 });
    b.solid('park', [[-0.351, -0.007, 0.0205, 0.0565, 2.7], [-0.357, -0.008, 0.0205, 0.0565, 2.7], [-0.359, -0.008, 0.0190, 0.0530, 2.7]]);
  },
  // a bullpup: the magazine behind the hand, a built-in optic on top, a guard big enough for a gloved fist
  bullpup(b) {
    b.side('odpoly', [[0.205, 0.012, 0.010], [0.210, 0.060, 0.008], [0.150, 0.072, 0.012], [-0.290, 0.072, 0.014], [-0.400, 0.066, 0.012], [-0.412, 0.000, 0.010], [-0.402, -0.074, 0.010], [-0.330, -0.076, 0.012], [-0.300, -0.012, 0.016], [-0.220, 0.004, 0.008], [-0.130, 0.006, 0.008], [-0.040, 0.008, 0.008], [0.090, 0.008, 0.010]], 0.0440, { bevel: 0.0060, round: 3 });
    b.side('grip', [[-0.398, 0.064, 0.006], [-0.408, -0.072, 0.008], [-0.424, -0.072, 0.008], [-0.414, 0.064, 0.008]], 0.0420, { bevel: 0.004, round: 3 });
    for (const s of [-1, 1]) { b.box('dark', 0.0012, 0.0120, 0.0500, s * 0.0221, 0.046, -0.200, { r: 0.004, bevel: 0.0003 }); for (let i = 0; i < 4; i++) b.box('dark', 0.0012, 0.0060, 0.0180, s * 0.0221, 0.040, 0.120 + i * 0.022, { r: 0.0028, bevel: 0.0002 }); }
    b.box('dark', 0.0012, 0.0040, 0.150, -0.0221, 0.060, 0.060, { bevel: 0.0002 }); b.box('park', 0.0120, 0.0070, 0.0120, -0.026, 0.060, 0.110, { r: 0.002 });
    b.barrel('blued', 0.195, 0.300, 0.0085, 0.0042, { y: 0.040 }); b.tube('park', [[0.206, 0.0130], [0.226, 0.0130]], { y: 0.040, seg: 20 });
    b.barrel('park', 0.290, 0.338, 0.0110, 0.0050, { y: 0.040 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('dark', 0.0014, 0.0080, 0.0060, s * 0.0108, 0.040, 0.302 + i * 0.011, { r: 0.002 });
    // the optic
    b.solid('odpoly', [[-0.140, 0.104, 0.0190, 0.0190, 2.3], [-0.130, 0.104, 0.0225, 0.0225, 2.3], [0.060, 0.104, 0.0225, 0.0225, 2.3], [0.072, 0.104, 0.0265, 0.0265, 2.3], [0.110, 0.104, 0.0265, 0.0265, 2.3], [0.116, 0.104, 0.0240, 0.0240, 2.3]], { len: 2 });
    for (const [f0, f1] of [[-0.110, -0.070], [0.050, 0.095]]) b.side('odpoly', [[f0, 0.068], [f1, 0.068], [f1 - 0.006, 0.090, 0.004], [f0 + 0.004, 0.090, 0.004]], 0.0300, { bevel: 0.003 });
    b.tube('glass', [[0.1160, 0.0230], [0.1172, 0.0001]], { y: 0.104, seg: 28 }); b.tube('grip', [[-0.158, 0.0200], [-0.139, 0.0200], [-0.139, 0.0150], [-0.158, 0.0165]], { loop: true, y: 0.104, seg: 24 }); b.tube('glass', [[-0.141, 0.0150], [-0.142, 0.0001]], { y: 0.104, seg: 24 });
    b.side('park', [[0.080, 0.128], [0.092, 0.128], [0.089, 0.138, 0.001], [0.083, 0.138, 0.001]], 0.0040);
    // the hand, the trigger, the magazine behind
    pistolGrip(b, -0.010, 0.004); trigger(b, 0.040, 0.006, 0.022, 'park');
    b.wire('odpoly', [[0.110, 0.006], [0.106, -0.040], [0.088, -0.086], [0.050, -0.100], [0.000, -0.100], [-0.026, -0.090]], 0.0055, { n: 30, seg: 10 });
    b.side('odpoly', [[-0.052, 0.006], [-0.127, 0.006], [-0.130, -0.010, 0.003], [-0.050, -0.010, 0.003]], 0.0360, { bevel: 0.003 });
    b.mag(b => { magazine(b, 'poly', -0.064, -0.119, 0.002, 0.140, -0.018, 0.0240); b.side('poly', [[-0.080, -0.133], [-0.139, -0.135], [-0.141, -0.144, 0.003], [-0.078, -0.142, 0.003]], 0.0280); });
    b.pin('park', 0.0040, 0.0460, 0, 0.0300, -0.010).pin('park', 0.0040, 0.0460, 0, 0.0300, -0.330);
  },
  // a wrecking bar: forged six-sided steel, gooseneck and split claw at one end, a chisel at the other
  crowbar(b) {
    const arc = []; for (let i = 1; i <= 11; i++) { const a = i / 11 * 165 / 180 * PI; arc.push([0.590 + 0.045 * Math.sin(a), 0.045 * Math.cos(a) - 0.045]); }
    const a1 = 165 / 180 * PI, path = [[-0.088, 0.010], [-0.060, 0.002], [-0.030, 0], [0.200, 0], [0.450, 0], [0.590, 0], ...arc, [arc[10][0] + 0.024 * Math.cos(a1), arc[10][1] - 0.024 * Math.sin(a1)]];
    const W = 0.0105, ch = 0.045, cl = 0.935;
    const bar = t => { const k = smooth(t / ch); return [mix(0.0128, W, k), mix(0.0018, W, k), 2]; };
    b.add('forged', sweep(path, bar, { N: 6, seg: 6, t0: 0, t1: 0.03, flat: true }), { worn: false });
    b.add('red', sweep(path, bar, { N: 90, seg: 6, t0: 0.03, t1: cl, flat: true }), { worn: false });
    for (const m of [-1, 1]) b.add('forged', sweep(path, t => { const u = (t - cl) / (1 - cl), gap = 0.0042 * smooth(u * 1.6) ** 0.9, outer = W + 0.0030 * u, half = Math.max(0.0012, (outer - gap) / 2); return [half, mix(W * 0.866, 0.0011, u ** 0.8), 3, m * (gap + half)]; }, { N: 14, seg: 8, t0: cl, t1: 1 }), { worn: false });
  },
  // a length of grey pipe with an iron elbow screwed on the end, and electrical tape for a grip
  pipe(b) {
    b.tube('lead', [[-0.075, 0.0134], [0.400, 0.0134], [0.400, 0.0104], [-0.075, 0.0104]], { loop: true, seg: 26 });
    for (let i = 0; i < 8; i++) { const f = -0.0745 + i * 0.0021; b.tube('edge', [[f, 0.0128], [f + 0.0010, 0.0137], [f + 0.0021, 0.0128]], { seg: 26 }); }
    for (let i = 0; i < 11; i++) { const f = -0.052 + i * 0.0130, r = 0.0141; b.tube('grip', [[f, r + 0.0001], [f + 0.0020, r + 0.0011], [f + 0.0125, r + 0.0005], [f + 0.0135, r]], { seg: 26 }); }
    const el = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; el.push([0.392 + 0.040 * Math.sin(a), -0.040 + 0.040 * Math.cos(a)]); }
    b.add('park', sweep(el, () => [0.0178, 0.0178, 2], { N: 24, seg: 26 }), { worn: false });
    b.tube('park', [[0.380, 0.0170], [0.381, 0.0196], [0.389, 0.0196], [0.391, 0.0178]], { seg: 28 });
    b.tube('park', [[0, 0.0178], [0.002, 0.0196], [0.010, 0.0196], [0.011, 0.0170]], { rx: -PI / 2, y: -0.0330, f: 0.432, seg: 28 });
    b.tube('lead', [[0.006, 0.0134], [0.040, 0.0134], [0.040, 0.0104], [0.006, 0.0104]], { loop: true, rx: -PI / 2, y: -0.0360, f: 0.432, seg: 26 });
    for (let i = 0; i < 4; i++) b.tube('edge', [[0.0255 + i * 0.0021, 0.0128], [0.0265 + i * 0.0021, 0.0137], [0.0276 + i * 0.0021, 0.0128]], { rx: -PI / 2, y: -0.0360, f: 0.432, seg: 26 });
  },
  // knuckle-dusters: four finger rings and a palm bar, cast brass worn smooth
  knuckles(b) {
    const R = 0.0158, rf = 0.024, ys = [0.0353, 0.0118, -0.0118, -0.0353], deg = d => d / 180 * PI, pts = [[-0.0175, -0.044, 0.010], [-0.0205, 0, 0.040], [-0.0175, 0.044, 0.010]];
    ys.forEach((y, k) => { const from = k === 0 ? 150 : 44, to = k === 3 ? -150 : -44; for (let i = 0; i <= 10; i++) { const a = deg(mix(from, to, i / 10)); pts.push([rf + R * Math.cos(a), y + R * Math.sin(a)]); } });
    const ring = y => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 2 * PI; return [rf + 0.0102 * Math.cos(a), y + 0.0102 * Math.sin(a)]; });
    b.side('brass', pts, 0.0095, { bevel: 0.0028, round: 3, curve: 4, holes: [...ys.map(ring), [[-0.006, -0.038, 0.005], [0.0065, -0.036, 0.005], [0.0065, 0.036, 0.005], [-0.006, 0.038, 0.005]]] });
    b.upright('brass', [[0.047, -0.0130, 0.0060, 0.0050], [0.044, -0.0145, 0.0105, 0.0070], [0.030, -0.0155, 0.0120, 0.0078], [0, -0.0160, 0.0125, 0.0080], [-0.030, -0.0155, 0.0120, 0.0078], [-0.044, -0.0145, 0.0105, 0.0070], [-0.047, -0.0130, 0.0060, 0.0050]], { seg: 22 });
  },
  // a stiletto switchblade, open: slim spear point, nickel bolsters with a little guard, horn scales
  switchblade(b) {
    const top = f => 0.0072 - 0.0066 * smooth((f - 0.098) / 0.054), edge = f => -0.0068 + 0.0072 * smooth((f - 0.088) / 0.064);
    b.blade('nickel', 'edge', 0.040, 0.152, top, edge, 0.5, f => 0.0032 * (1 - 0.7 * smooth((f - 0.10) / 0.052)), 36);
    b.box('dark', 0.0002, 0.0018, 0.030, 0.0013, 0.0040, 0.075, { r: 0.0008, bevel: 0.00005 }); b.box('dark', 0.0002, 0.0018, 0.030, -0.0013, 0.0040, 0.075, { r: 0.0008, bevel: 0.00005 });
    b.side('nickel', [[0.030, 0.0100], [0.046, 0.0125, 0.002], [0.046, -0.0135, 0.002], [0.030, -0.0095]], 0.0118, { bevel: 0.0018, round: 2 });
    b.solid('walnut', [[-0.062, 0.0008, 0.0060, 0.0088, 3], [-0.056, 0.0008, 0.0063, 0.0094, 3], [0.024, 0.0008, 0.0063, 0.0094, 3], [0.031, 0.0008, 0.0060, 0.0090, 3]], { len: 1.5 });
    b.solid('nickel', [[-0.061, 0.0008, 0.0064, 0.0094, 3], [-0.070, 0.0005, 0.0062, 0.0088, 3], [-0.078, 0.0000, 0.0036, 0.0054, 3], [-0.080, 0.0000, 0.0018, 0.0030, 3]]);
    b.pin('nickel', 0.0026, 0.0130, 0, 0.0010, 0.038).pin('nickel', 0.0012, 0.0128, 0, 0.0010, -0.040).pin('nickel', 0.0012, 0.0128, 0, 0.0010, 0.000);
    b.add('nickel', new THREE.CylinderGeometry(0.0028, 0.0030, 0.0030, 16).rotateZ(PI / 2).translate(0.0068, 0.0020, -0.012), { worn: false }); b.box('park', 0.0016, 0.0030, 0.0080, 0.0064, 0.0010, -0.030, { r: 0.0012 });
  },
  // a hand-forged tomahawk: bearded blade, back spike, olive cord wrapped round the grip
  tomahawk(b) {
    const H = 0.352;
    b.solid('hickory', [[-0.040, 0, 0.0108, 0.0150, 2.3], [-0.034, 0, 0.0128, 0.0175], [-0.010, 0, 0.0118, 0.0165], [0.100, 0, 0.0108, 0.0152], [0.260, 0, 0.0108, 0.0156], [0.330, 0, 0.0118, 0.0170], [0.392, 0, 0.0122, 0.0176]].map(p => [...p.slice(0, 4), 2.3]), { seg: 24, ownUv: true, len: 1.4 });
    b.solid('endgrain', [[0.391, 0, 0.0120, 0.0174, 2.3], [0.394, 0, 0.0116, 0.0170, 2.3]]);
    const sec = (y, half, thick, f) => ({ at: new V3(0, y, -f), x: thick, y: half, n: 4, side: X, up: new V3(0, 0, 1) }), head = [], bit = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12; head.push(sec(-0.0185 - 0.068 * u, 0.020 + 0.026 * u ** 1.7, 0.0128 * (1 - u) ** 0.9 + 0.0012, H - 0.020 * u * u)); }
    head.reverse(); head.push(sec(0.000, 0.0215, 0.0150, H), sec(0.0185, 0.0185, 0.0140, H));
    for (let i = 1; i <= 10; i++) { const u = i / 10; head.push(sec(0.0185 + 0.058 * u, 0.0170 * (1 - u) ** 1.1 + 0.0011, 0.0126 * (1 - u) ** 0.9 + 0.0010, H - 0.010 * u * u)); }
    b.add('forged', loft(head, 22), { worn: false });
    for (let i = 0; i <= 4; i++) { const u = i / 4; bit.push(sec(-0.0865 - 0.008 * u, 0.0460 + 0.0020 * u, mix(0.0012, 0.0002, u), H - 0.020 - 0.002 * u)); }
    b.add('edge', loft(bit, 22), { worn: false });
    for (let i = 0; i < 12; i++) b.solid('para', [[-0.024 + i * 0.0105, 0.0004, 0.0124, 0.0168, 2.3], [-0.0225 + i * 0.0105, 0.0004, 0.0132, 0.0176, 2.3], [-0.0150 + i * 0.0105, -0.0004, 0.0130, 0.0174, 2.3], [-0.0140 + i * 0.0105, -0.0004, 0.0123, 0.0167, 2.3]], { seg: 18 });
  },
  // a baseball bat with sixteen-penny nails driven right through the barrel
  nailbat(b) {
    const pr = [[-0.046, 0.0120], [-0.044, 0.0200], [-0.038, 0.0238], [-0.030, 0.0236], [-0.022, 0.0180], [-0.010, 0.0142], [0.060, 0.0126], [0.180, 0.0130], [0.290, 0.0152], [0.400, 0.0205], [0.500, 0.0275], [0.590, 0.0318], [0.680, 0.0334], [0.750, 0.0330], [0.785, 0.0300], [0.797, 0.0240], [0.800, 0.0140]];
    const c = new THREE.CatmullRomCurve3(pr.map(([f, r]) => new V3(f, r, 0)), false, 'centripetal'), rings = []; for (let i = 0; i <= 60; i++) { const p = c.getPoint(i / 60); rings.push([p.x, 0, p.y, p.y, 2]); }
    b.solid('hickory', rings, { seg: 30, ownUv: true, len: 2.2 });
    const rAt = f => { let best = rings[0]; for (const r of rings) if (Math.abs(r[0] - f) < Math.abs(best[0] - f)) best = r; return best[2]; };
    for (let i = 0; i < 17; i++) { const f = -0.012 + i * 0.0130, r = 0.0143 - 0.0012 * smooth(f / 0.08) + 0.0006 * smooth((f - 0.1) / 0.1); b.tube('grip', [[f, r + 0.0004], [f + 0.0020, r + 0.0015], [f + 0.0125, r + 0.0008], [f + 0.0135, r]], { seg: 22 }); }
    const rnd = prng(4242), Yv = new V3(0, 1, 0);
    for (let i = 0; i < 16; i++) {
      const f = 0.470 + (i + rnd() * 0.8) / 16 * 0.300, a = i * 2.39996 + rnd() * 0.6, r = rAt(f), d = new V3(Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.5).normalize(), s = Math.hypot(d.x, d.y);
      const inS = r / s, out = 0.038 + rnd() * 0.024, C = new V3(0, 0, -f), q = new THREE.Quaternion().setFromUnitVectors(Yv, d);
      const at = k => C.clone().addScaledVector(d, k);
      b.add('forged', new THREE.CylinderGeometry(0.0050, 0.0050, 0.0014, 12).applyQuaternion(q).translate(...at(-inS - 0.0004).toArray()), { worn: false, shade: 0.9 });
      if (i % 5 === 3) {   // bent over where it was hit
        const k = new V3().crossVectors(d, new V3(0, 0, 1)).normalize(), d2 = d.clone().applyAxisAngle(k, 0.9 + rnd() * 0.5), m = at(inS + out * 0.45), tip = m.clone().addScaledVector(d2, out * 0.55);
        const P = [at(-inS), at(inS), m, tip];
        b.wire('forged', P.map(v => [-v.z, v.y, v.x]), 0.0021, { n: 12, seg: 6 });
      } else {
        const L = inS * 2 + out - 0.006;
        b.add('forged', new THREE.CylinderGeometry(0.0021, 0.0021, L, 6).applyQuaternion(q).translate(...at(-inS + L / 2).toArray()), { worn: false });
        b.add('forged', new THREE.CylinderGeometry(0.0001, 0.0021, 0.007, 6).applyQuaternion(q).translate(...at(inS + out - 0.0025).toArray()), { worn: false, shade: 1.3 });
      }
    }
  },
  // a pick-mattock: curved forged head, a point one side and a broad chisel the other, on a long hickory handle
  pickaxe(b) {
    const H = 0.780, L = 0.205;
    b.solid('hickory', [[-0.060, 0, 0.0130, 0.0160], [-0.054, 0, 0.0170, 0.0205], [-0.030, 0, 0.0160, 0.0198], [0.060, 0, 0.0145, 0.0182], [0.300, 0, 0.0142, 0.0180], [0.600, 0, 0.0150, 0.0195], [0.740, 0, 0.0165, 0.0220], [0.815, 0, 0.0160, 0.0212]].map(p => [...p, 2.3]), { seg: 28, ownUv: true, len: 2 });
    b.solid('endgrain', [[0.814, 0, 0.0158, 0.0210, 2.3], [0.817, 0, 0.0154, 0.0206, 2.3]]); b.box('dark', 0.0022, 0.0340, 0.0030, 0, 0, 0.8175, { bevel: 0.0002 });
    const ring = t => { const y = t * L, f = H - 0.040 * t * t, T = new V3(0, 1, 0.080 * t / L).normalize(); const u = Math.max(0, (Math.abs(t) - 0.12) / 0.88);
      const [x, z] = t < 0 ? [mix(0.0170, 0.0011, u ** 1.5), mix(0.0250, 0.0012, u ** 1.7)] : [mix(0.0170, 0.0300, u ** 1.4), mix(0.0240, 0.0011, u ** 1.9)];
      return { at: new V3(0, y, -f), x: Math.abs(t) < 0.12 ? 0.0178 : x, y: Math.abs(t) < 0.12 ? 0.0300 : z, n: 4, side: X, up: new V3().crossVectors(X, T).normalize() }; };
    const part = (mat, t0, t1, n) => b.add(mat, loft(Array.from({ length: n + 1 }, (_, i) => ring(mix(t0, t1, i / n))), 20), { worn: false });
    part('bright', -1, -0.86, 5); part('forged', -0.86, 0.90, 40); part('bright', 0.90, 1, 4);
    b.solid('forged', [[H - 0.046, 0, 0.0168, 0.0225, 4], [H - 0.040, 0, 0.0180, 0.0240, 4], [H + 0.022, 0, 0.0180, 0.0240, 4]]);
    for (let i = 0; i < 13; i++) b.solid('grip', [[-0.022 + i * 0.0120, 0, 0.0164, 0.0200, 2.3], [-0.020 + i * 0.0120, 0, 0.0175, 0.0211, 2.3], [-0.011 + i * 0.0120, 0, 0.0171, 0.0207, 2.3], [-0.0095 + i * 0.0120, 0, 0.0163, 0.0199, 2.3]]);
  },
  // [v71] the toys (toys.js) ------------------------------------------------------------------------
  // a framing nailer: a fat round driver, a slanted stick of nails down to the foot of the grip, a battery
  nailgun(b) {
    b.tube('hiviz', [[-0.050, 0.0330], [-0.044, 0.0385], [0.070, 0.0385], [0.082, 0.0310], [0.094, 0.0270]], { y: 0.052, seg: 32 });
    b.tube('poly', [[-0.074, 0.0220], [-0.068, 0.0330], [-0.052, 0.0400], [-0.044, 0.0400]], { y: 0.052, seg: 32 }); b.ribs('poly', 5, -0.030, 0.012, 0.0800, 0.030, 0.052);
    b.side('hiviz', [[-0.040, 0.004], [0.052, 0.004], [0.066, 0.030, 0.006], [-0.048, 0.030, 0.006]], 0.0400, { bevel: 0.005 });
    b.box('forged', 0.0300, 0.0420, 0.0460, 0, 0.0480, 0.114, { bevel: 0.003 }); b.barrel('nickel', 0.130, 0.176, 0.0110, 0.0040, { y: 0.0520 }); b.tube('grip', [[0.166, 0.0125], [0.168, 0.0140], [0.180, 0.0140], [0.182, 0.0120]], { y: 0.0520, seg: 18 });
    b.box('bright', 0.0050, 0.0160, 0.0560, 0, 0.0320, 0.150, { bevel: 0.001 });   // the safety tip
    b.upright('grip', [[0.008, -0.004, 0.0140, 0.0240, 3], [-0.010, -0.007, 0.0142, 0.0222], [-0.036, -0.013, 0.0150, 0.0226], [-0.066, -0.019, 0.0146, 0.0236]]);
    b.guard(0.018, 0.064, 0.006, 0.027, 'poly');
    b.side('poly', [[0.092, 0.034], [0.128, 0.034], [0.136, 0.022, 0.003], [0.026, -0.092, 0.003], [0.000, -0.088, 0.003]], 0.0190, { bevel: 0.002 });   // the stick
    for (let i = 0; i < 12; i++) { const k = i / 11; b.box('nickel', 0.0204, 0.0030, 0.0230, 0, 0.018 - k * 0.092, 0.106 - k * 0.088, { rx: 0.8, bevel: 0.0002 }); }
    b.box('poly', 0.0560, 0.0340, 0.0820, 0, -0.0830, -0.026, { bevel: 0.004 }); b.box('hiviz', 0.0566, 0.0070, 0.0600, 0, -0.0790, -0.026, { bevel: 0.001 }); b.box('red', 0.0100, 0.0040, 0.0030, 0, -0.0800, -0.068);
  },
  // the grapple: a line gun with a drum of cord under it and a folding four-armed hook in the end
  grapple(b) {
    b.side('park', [[-0.050, 0.010], [0.120, 0.010], [0.128, 0.020, 0.004], [0.128, 0.056, 0.004], [-0.036, 0.060, 0.010], [-0.056, 0.034, 0.008]], 0.0340, { bevel: 0.003 });
    b.barrel('forged', 0.080, 0.250, 0.0190, 0.0125, { y: 0.0360 }); for (const f of [0.140, 0.205]) b.tube('park', [[f, 0.0195], [f + 0.002, 0.0218], [f + 0.012, 0.0218], [f + 0.014, 0.0195]], { y: 0.0360, seg: 26 });
    b.pin('para', 0.0290, 0.0240, 0, -0.0060, 0.100); for (const x of [-1, 1]) { b.pin('nickel', 0.0350, 0.0030, x * 0.0140, -0.0060, 0.100); b.pin('dark', 0.0060, 0.0060, x * 0.0160, -0.0060, 0.100, true); }
    b.wire('nickel', [[0.100, -0.006, 0.020], [0.124, 0.008, 0.021], [0.130, 0.012, 0.030]], 0.0022); b.box('grip', 0.0140, 0.0080, 0.0080, 0.0340, 0.0120, 0.130, { bevel: 0.002 });
    b.upright('grip', [[0.012, -0.004, 0.0130, 0.0246, 3], [-0.002, -0.006, 0.0134, 0.0226], [-0.028, -0.011, 0.0146, 0.0228], [-0.060, -0.018, 0.0142, 0.0236]]);
    b.guard(0.018, 0.062, 0.010, 0.026); b.ribs('park', 7, -0.026, 0.008, 0.0352, 0.018, 0.038);
    b.part('hook', b => {
      b.tube('forged', [[0.200, 0.0085], [0.318, 0.0085], [0.330, 0.0050], [0.346, 0.0004]], { y: 0.0360, seg: 16 }); b.tube('nickel', [[0.300, 0.0105], [0.302, 0.0125], [0.314, 0.0125], [0.316, 0.0105]], { y: 0.0360, seg: 18 });
      for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, c = Math.cos(a), s = Math.sin(a), q = (f, r) => [f, 0.036 + s * r, c * r]; b.wire('forged', [q(0.308, 0.008), q(0.312, 0.030), q(0.300, 0.050), q(0.276, 0.060), q(0.262, 0.061)], 0.0040, { n: 20, seg: 8 }); b.add('bright', new THREE.ConeGeometry(0.0046, 0.018, 8).rotateX(PI / 2).translate(c * 0.061, 0.036 + s * 0.061, -0.254), { worn: false }); }
    });
  },
  // the gravity glove: a grip inside a cage, a cuff round the wrist, three claws round a light
  gravglove(b) {
    b.upright('grip', [[0.022, 0.000, 0.0130, 0.0200, 3], [0.000, -0.003, 0.0134, 0.0190], [-0.030, -0.007, 0.0142, 0.0195], [-0.056, -0.011, 0.0138, 0.0205]]); b.guard(0.016, 0.054, 0.020, 0.026);
    b.side('park', [[-0.020, 0.024], [0.060, 0.024], [0.066, 0.034, 0.003], [0.050, 0.050, 0.006], [-0.030, 0.046, 0.008]], 0.0300, { bevel: 0.003 });
    b.tube('park', [[0.052, 0.0390], [0.052, 0.0470], [0.078, 0.0470], [0.082, 0.0430], [0.082, 0.0390]], { loop: true, y: 0.0260, seg: 36 }); b.tube('brass', [[0.058, 0.0478], [0.060, 0.0492], [0.070, 0.0492], [0.072, 0.0478]], { loop: true, y: 0.0260, seg: 36 });
    b.tube('dark', [[0.056, 0.0386], [0.060, 0.0386]], { y: 0.0260, seg: 30 });
    for (let i = 0; i < 3; i++) { const a = PI / 2 + i * PI * 2 / 3, c = Math.cos(a), s = Math.sin(a), q = (f, r) => [f, 0.026 + s * r, c * r]; b.wire('forged', [q(0.070, 0.045), q(0.105, 0.054), q(0.140, 0.046), q(0.162, 0.026)], 0.0048, { n: 20, seg: 9 }); b.wire('para', [q(0.050, 0.046), q(0.010, 0.052), q(-0.040, 0.052), q(-0.080, 0.050)], 0.0032, { n: 18 }); }
    b.tube('park', [[-0.122, 0.0460], [-0.122, 0.0520], [-0.084, 0.0520], [-0.084, 0.0460]], { loop: true, y: -0.0100, seg: 34 }); b.tube('brass', [[-0.108, 0.0524], [-0.108, 0.0536], [-0.098, 0.0536], [-0.098, 0.0524]], { loop: true, y: -0.0100, seg: 34 });
    b.part('core', b => { b.add('gglow', new THREE.SphereGeometry(0.0155, 18, 12).translate(0, 0.026, -0.112), { worn: false, uv: false }); });
  },
  // a bear trap: two toothed jaws on a flat spring, the plate in the middle
  beartrap(b) {
    b.box('forged', 0.0280, 0.0060, 0.3600, 0, 0.0030, 0.170, { bevel: 0.0015 }); b.box('forged', 0.2200, 0.0050, 0.0240, 0, 0.0025, 0.170, { bevel: 0.001 });
    b.add('blued', new THREE.CylinderGeometry(0.0360, 0.0380, 0.0050, 28).translate(0, 0.0150, -0.170), { worn: false }); b.add('park', new THREE.CylinderGeometry(0.0060, 0.0060, 0.0120, 10).translate(0, 0.0080, -0.170), { worn: false });
    for (const f of [0.006, 0.334]) { b.wire('blued', [[f, 0.004, -0.012], [f + (f < 0.1 ? -0.03 : 0.03), 0.018, 0], [f, 0.004, 0.012]], 0.0050, { n: 16 }); b.box('forged', 0.0340, 0.0220, 0.0060, 0, 0.0120, f + (f < 0.1 ? 0.016 : -0.016), { bevel: 0.001 }); }
    for (let i = 0; i < 6; i++) b.wire('park', [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k / 8 * PI * 2; return [-0.030 - i * 0.019 + Math.cos(a) * 0.012, 0.007 + (i % 2 ? Math.sin(a) * 0.006 : 0), i % 2 ? 0 : Math.sin(a) * 0.006]; }), 0.0020, { closed: true, n: 16, seg: 5 });
    for (const [name, sg] of [['jawA', 1], ['jawB', -1]]) b.part(name, b => { const q = (a, r = 0.142) => [0.170 + Math.cos(a) * r, 0.0120, sg * Math.sin(a) * r]; b.wire('forged', Array.from({ length: 13 }, (_, i) => q(i / 12 * PI)), 0.0056, { n: 48, seg: 8 });
      for (let i = 1; i < 10; i++) { const [f, y, x] = q(i / 10 * PI); b.add('bright', new THREE.ConeGeometry(0.0060, 0.0260, 6).translate(x, y + 0.0150, -f), { worn: false }); } });
  },
  // a tripwire charge: an olive block on a steel plate, an eye in the front for the wire
  tripwire(b) {
    b.box('forged', 0.1240, 0.0820, 0.0040, 0, 0, 0.002, { bevel: 0.001 }); b.box('odpoly', 0.1080, 0.0680, 0.0340, 0, 0, 0.021, { bevel: 0.005 }); for (const x of [-0.032, 0.032]) b.box('grip', 0.0120, 0.0700, 0.0360, x, 0, 0.021, { bevel: 0.002 });
    b.tube('nickel', [[0.036, 0.0100], [0.046, 0.0100], [0.049, 0.0080]], { seg: 20 }); b.tube('red', [[0.049, 0.0060], [0.0505, 0.0050]], { seg: 16 }); b.box('hiviz', 0.0300, 0.0090, 0.0010, 0, -0.0220, 0.0385);
    for (const x of [-0.055, 0.055]) for (const y of [-0.034, 0.034]) b.add('nickel', new THREE.CylinderGeometry(0.0038, 0.0038, 0.003, 8).rotateX(PI / 2).translate(x, y, -0.005), { worn: false });
    b.wire('red', [[0.036, 0.020, 0.044], [0.046, 0.012, 0.030], [0.042, 0.004, 0.010]], 0.0014); b.wire('dark', [[0.036, 0.014, 0.046], [0.045, 0.002, 0.028], [0.042, -0.004, 0.010]], 0.0014);
  },
  // an autopsy saw: a fat white motor body you hold like a torch, a small toothed half-disc shaking at the end of it
  bonesaw(b) {
    b.tube('white', [[-0.085, 0.0170], [-0.080, 0.0205], [0.020, 0.0215], [0.070, 0.0235], [0.110, 0.0230], [0.128, 0.0170]], { seg: 30 }); b.tube('dark', [[-0.090, 0.0120], [-0.084, 0.0175]], { seg: 24 }); b.wire('dark', [[-0.088, 0, 0], [-0.110, -0.006, 0], [-0.130, -0.022, 0.004]], 0.0045, { n: 14 });
    for (let i = 0; i < 6; i++) b.tube('grip', [[-0.062 + i * 0.013, 0.0212], [-0.060 + i * 0.013, 0.0225], [-0.055 + i * 0.013, 0.0225], [-0.053 + i * 0.013, 0.0212]], { seg: 26 });
    b.tube('nickel', [[0.126, 0.0150], [0.128, 0.0165], [0.150, 0.0140], [0.168, 0.0090], [0.176, 0.0060]], { seg: 22 }); b.box('blued', 0.0100, 0.0060, 0.0240, 0, 0.0220, 0.046, { bevel: 0.002 });
    b.part('disc', b => { b.add('bright', new THREE.CylinderGeometry(0.0330, 0.0330, 0.0014, 40).rotateZ(PI / 2).translate(0, 0, -0.190), { worn: false }); for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2; b.add('bright', new THREE.ConeGeometry(0.0026, 0.0050, 4).translate(0, 0.0350, 0).rotateX(a).translate(0, 0, -0.190), { worn: false }); } b.pin('dark', 0.0080, 0.0060, 0, 0, 0.190); });
  },
  // a hand-held defibrillator: yellow unit, two steel plates on the front, a charge light
  defib(b) {
    b.box('hiviz', 0.1500, 0.1000, 0.0620, 0, 0.0450, 0.030, { bevel: 0.010 }); b.box('poly', 0.1540, 0.0300, 0.0660, 0, 0.0450, 0.030, { bevel: 0.006 }); for (const x of [-0.041, 0.041]) { b.box('poly', 0.0640, 0.0860, 0.0100, x, 0.0450, 0.064, { bevel: 0.004 }); b.box('nickel', 0.0560, 0.0780, 0.0060, x, 0.0450, 0.071, { bevel: 0.003 }); }
    b.upright('grip', [[0.000, 0.004, 0.0150, 0.0210, 3], [-0.020, 0.001, 0.0144, 0.0198], [-0.050, -0.004, 0.0150, 0.0205], [-0.082, -0.009, 0.0146, 0.0212]]); b.guard(0.018, 0.056, 0.000, 0.026, 'poly'); b.wire('dark', [[0.010, -0.080, 0], [-0.030, -0.100, 0], [-0.050, -0.070, 0.02], [-0.022, 0.010, 0.05], [0.000, 0.030, 0.07]], 0.0036, { n: 30 }); b.box('red', 0.0120, 0.0060, 0.0120, 0.045, 0.0960, 0.030); b.box('dark', 0.0600, 0.0020, 0.0300, -0.020, 0.0955, 0.030);
  },
  // a bottle smashed off at the shoulder: held by the neck, jagged green glass, the foil band still on
  bottle(b) {
    const rnd = prng(911), spikes = [[0.4, 0.050, 0.42], [2.3, 0.034, 0.36], [3.9, 0.026, 0.30], [5.2, 0.040, 0.26]], jit = Array.from({ length: 61 }, () => rnd());
    const r = f => f < -0.0785 ? 0.0150 : f < 0.004 ? 0.0122 + 0.0006 * smooth((f + 0.03) / 0.03) : 0.0128 + (0.0355 - 0.0128) * smooth((f - 0.004) / 0.060);
    const wall = f => f < 0.010 ? Math.max(0.0026, r(f) - 0.0094) : 0.0026;
    const brk = a => { let h = 0.074 + 0.007 * Math.sin(3 * a + 1) + 0.006 * jit[Math.round(a / (2 * PI) * 60) % 60]; for (const [c, k, w] of spikes) { const d = Math.abs(((a - c + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI); h += k * Math.max(0, 1 - d / w) ** 1.4; } return h; };
    for (const g of brokenShell(r, wall, -0.086, 0.130, brk)) b.add('bottle', g, { worn: false });
    b.tube('red', [[-0.046, 0.0131], [-0.045, 0.0133], [-0.014, 0.0133], [-0.013, 0.0131]], { seg: 30 });
  },
});
// Stats and hand placement for the new kinds, ready to paste into main.js (GUNS and GRIPS).
// extra: true keeps them off the table and in the spawn gun's list, like the sniper.
export const NEW_WEAPONS = {
  bonesaw: { def: { extra: true, name: 'Bone saw', len: 0.225, melee: true, saw: true, electric: true, blade: 0.72, tiltVR: 0.5, tiltDesk: 0.1, thrust: true }, grip: [[0, 0, 0.012], HANDLE] },
  defib: { def: { extra: true, toy: true, name: 'Defibrillator', len: 0.12, cool: 1.5, kick: 0.25, muzzle: [0, 0.045, -0.076] }, grip: [[0, -0.040, 0.000], -0.2] },
  nailgun: { def: { extra: true, toy: true, auto: true, name: 'Nail gun', len: 0.18, cool: 0.13, kick: 0.09, muzzle: [0, 0.052, -0.184] }, grip: [[0, -0.032, 0.012], -0.22] },
  grapple: { def: { extra: true, toy: true, name: 'Grapple hook', len: 0.26, cool: 0.35, kick: 0.35, muzzle: [0, 0.036, -0.262] }, grip: [[0, -0.028, 0.010], -0.22] },
  gravglove: { def: { extra: true, toy: true, name: 'Gravity glove', len: 0.17, cool: 0.2, kick: 0.2, muzzle: [0, 0.026, -0.150] }, grip: [[0, -0.022, 0.006], -0.2] },
  beartrap: { def: { extra: true, toy: true, name: 'Bear trap', len: 0.34, cool: 0.3, kick: 0, muzzle: [0, 0.02, -0.34] }, grip: [[0, 0.004, -0.004], HANDLE] },
  tripwire: { def: { extra: true, toy: true, name: 'Tripwire bomb', len: 0.06, cool: 0.4, kick: 0, muzzle: [0, 0, -0.052] }, grip: [[0, 0, 0.012], HANDLE] },
  compact: { def: { extra: true, name: 'Compact 9mm', len: 0.16, cool: 0.12, pellets: 1, spread: 0.007, dmg: 0.9, push: 3, kick: 0.3, sound: 'pocket', muzzle: [0, 0.042, -0.132] }, grip: [[0, -0.024, 0.008], -0.22] },
  service: { def: { extra: true, name: 'Service pistol', len: 0.21, cool: 0.15, pellets: 1, spread: 0.003, dmg: 1.3, push: 4.5, kick: 0.35, sound: 'service', muzzle: [0, 0.046, -0.194] }, grip: [[0, -0.038, 0.015], -0.22] },
  handcannon: { def: { extra: true, name: 'Hand cannon', len: 0.3, cool: 0.45, pellets: 1, spread: 0.004, dmg: 4, push: 10, kick: 1.0, gib: true, sound: 'handcannon', muzzle: [0, 0.052, -0.295] }, grip: [[0, -0.045, 0.014], -0.22] },
  mpistol: { def: { extra: true, name: 'Machine pistol', len: 0.2, auto: true, cool: 0.055, pellets: 1, spread: 0.035, dmg: 0.6, push: 2.2, kick: 0.16, sound: 'mpistol', muzzle: [0, 0.0445, -0.189] }, grip: [[0, -0.035, 0.005], -0.22] },
  snub: { def: { extra: true, name: 'Snub revolver', len: 0.16, cool: 0.35, pellets: 1, spread: 0.008, dmg: 2.5, push: 6, kick: 0.75, gib: true, sound: 'snub', muzzle: [0, 0.0405, -0.1] }, grip: [[0, -0.028, 0.02], -0.3] },
  hunter: { def: { extra: true, name: 'Hunting revolver', len: 0.3, cool: 0.6, pellets: 1, spread: 0.001, dmg: 5, push: 9, kick: 0.95, gib: true, pierce: true, sound: 'magnum', muzzle: [0, 0.0485, -0.301] }, grip: [[0, -0.04, 0.022], -0.3] },
  sawnoff: { def: { extra: true, name: 'Sawn-off', len: 0.36, cool: 0.45, pellets: 12, spread: 0.1, dmg: 1, push: 4, kick: 0.9, gib: true, sound: 'sawnoff', muzzle: [0, 0.05, -0.3] }, grip: [[0, -0.012, 0.062], -0.5] },
  lever: { def: { extra: true, twoHand: true, name: 'Lever-action rifle', len: 0.64, cool: 0.55, pellets: 1, spread: 0.002, dmg: 3, push: 6, kick: 0.6, gib: true, sound: 'lever', muzzle: [0, 0.045, -0.64] }, grip: [[0, -0.012, 0.045], -0.45] },
  bullpup: { def: { extra: true, twoHand: true, name: 'Bullpup rifle', len: 0.6, auto: true, cool: 0.085, pellets: 1, spread: 0.01, dmg: 1.3, push: 3.5, kick: 0.12, sound: 'rifle', muzzle: [0, 0.04, -0.338] }, grip: [[0, -0.04, 0.01], -0.22] },
  crowbar: { def: { extra: true, name: 'Crowbar', len: 0.66, melee: true, blade: 0.8, dmg: 3, blunt: true }, grip: [[0, 0, -0.03], HANDLE] },
  pipe: { def: { extra: true, name: 'Lead pipe', len: 0.46, melee: true, blade: 0.75, dmg: 2.5, blunt: true }, grip: [[0, 0, -0.02], HANDLE] },
  knuckles: { def: { extra: true, name: 'Brass knuckles', len: 0.06, melee: true, blade: 0, dmg: 2, blunt: true, tiltVR: 0, tiltDesk: 0 }, grip: [[0, 0, 0.014], 0] },
  switchblade: { def: { extra: true, name: 'Switchblade', len: 0.155, melee: true, blade: 0.35, dmg: 2, thrust: true, tiltVR: 0.8, tiltDesk: 0.1 }, grip: [[0, 0, 0.005], HANDLE] },
  tomahawk: { def: { extra: true, name: 'Tomahawk', len: 0.4, melee: true, blade: 0.8, dmg: 4 }, grip: [[0, 0, -0.04], HANDLE] },
  nailbat: { def: { extra: true, name: 'Nail bat', len: 0.8, melee: true, blade: 0.55, dmg: 2.5, blunt: true }, grip: [[0, 0, -0.02], HANDLE] },
  pickaxe: { def: { extra: true, name: 'Pickaxe', len: 0.82, melee: true, blade: 0.85, dmg: 5, heavy: true }, grip: [[0, 0, -0.08], HANDLE] },
  taser: { def: { extra: true, name: 'Taser', len: 0.17, cool: 0.4, taser: true, pellets: 1, spread: 0, dmg: 0, push: 0, kick: 0.12, sound: 'taser', muzzle: [0, 0.035, -0.162] }, grip: [[0, -0.024, 0.008], -0.22] },
  bottle: { def: { extra: true, name: 'Broken bottle', len: 0.17, melee: true, blade: 0.55, dmg: 2, thrust: true, tiltVR: 0.8, tiltDesk: 0.1 }, grip: [[0, 0, 0.032], HANDLE] },
};
export const WEAPON_KINDS = () => Object.keys(MAKE);

// Materials the new weapons need that the tool set doesn't have: tinted copies of its own.
const EXTRA = new WeakMap();
function extraMat(M, name) {
  let x = EXTRA.get(M); if (!x) EXTRA.set(M, x = {});
  if (x[name]) return x[name];
  const tint = (base, color, o = {}) => { const m = M[base].clone(); m.color.set(color); return Object.assign(m, o); };
  const make = {
    tan: () => tint('poly', 0x8d785a, { roughness: 0.72 }),
    hiviz: () => tint('poly', 0xd8b318, { roughness: 0.55 }),
    tangrip: () => tint('grip', 0x7c6849),
    odpoly: () => tint('poly', 0x464d36, { roughness: 0.72 }),
    lead: () => tint('park', 0x9a9fa4, { roughness: 1.25, metalness: 0.5 }),
    para: () => tint('cord', 0x4e5434),
    gglow: () => new THREE.MeshBasicMaterial({ color: 0x8fdcff }),
    bottle: () => new THREE.MeshStandardMaterial({ color: 0x356b2c, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false, envMap: M.glass.envMap, envMapIntensity: 1.8 }),
  };
  return x[name] = make[name] ? make[name]() : M.dark;
}

// the minigun's barrels are separate, so they can spin
const BARRELS = b => {
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; b.barrel('blued', 0, 0.700, 0.0105, 0.0055, { x: Math.cos(a) * 0.0380, y: Math.sin(a) * 0.0380, seg: 18 }); }
  for (const [f, r] of [[0.070, 0.0560], [0.330, 0.0540], [0.600, 0.0560]]) { b.tube('park', [[f, r - 0.003], [f + 0.003, r], [f + 0.022, r], [f + 0.025, r - 0.003]], { seg: 34 }); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * PI; b.tube('nickel', [[f - 0.002, 0.0038], [f + 0.027, 0.0038]], { x: Math.cos(a) * 0.0440, y: Math.sin(a) * 0.0440, seg: 6 }); } }
  b.tube('park', [[0, 0.0140], [0.610, 0.0140]], { seg: 16 });
};

const made = {}, infos = {};
const meshes = (key, fn, g) => {
  made[key] ??= (() => { const b = new Build(); fn(b); infos[key] = b.info; return { main: b.done(), mag: b.done(b.tagged.mag ?? {}), parts: Object.keys(b.tagged).filter(n => n !== 'mag').map(n => [n, b.done(b.tagged[n])]) }; })();
  const M = toolMats();
  for (const [mat, geo] of made[key].main) g.add(new THREE.Mesh(geo, M[mat] ?? extraMat(M, mat)));
  if (made[key].mag.length) {   // the magazine, as its own piece (in the gun's own space: where it sits when it's in)
    const m = new THREE.Group(); m.name = 'mag';
    for (const [mat, geo] of made[key].mag) m.add(new THREE.Mesh(geo, M[mat] ?? extraMat(M, mat)));
    g.add(m); g.userData.mag = m;
  }
  for (const [name, list] of made[key].parts) {   // moving pieces: g.userData.parts.pump etc.
    const m = new THREE.Group(); m.name = name;
    for (const [mat, geo] of list) m.add(new THREE.Mesh(geo, M[mat] ?? extraMat(M, mat)));
    g.add(m); (g.userData.parts ??= {})[name] = m;
  }
  return g;
};
export const hasWeapon = kind => kind in MAKE;
// What grip.js needs to fit a hand to a weapon: { uprights: [{ mat, rings: [[y, f, half width, half depth, n]], x }],
// triggers: [{ m (how far forward), top, drop }] } (metres, as the models are written: f forward, y up)
export function weaponInfo(kind) {
  if (!(kind in MAKE)) return null;
  if (!infos[kind]) { const b = new Build(); MAKE[kind](b); infos[kind] = b.info; }
  return infos[kind];
}
export function buildWeapon(kind) {
  const g = meshes(kind, MAKE[kind], new THREE.Group());
  if (kind === 'minigun') { const r = new THREE.Group(); r.position.set(0, 0, -0.16); g.add(meshes('barrels', BARRELS, r)); g.userData.barrels = r; }
  return g;
}
