// Cutting a shape in two with a flat cut at any angle, and what the cut face
// shows: worked out from where it is in the body, so you see whatever the
// blade really went through.
import * as THREE from '../vendor/three.module.js';
import { ANATOMY } from './insides.js?v=66';

const V3 = THREE.Vector3;
// Slice geo (moved by `at`, if given) with the plane through c facing n.
// Returns { front, back, points }: the two open shapes (null if empty), and where
// the cut crosses the surface. `front` is the side n points to.
export function slice(geo, n, c, at = null) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, I = geo.index, count = I ? I.count : P.count;
  const size = 8 + (C ? 3 : 0), sides = [[], []], points = [], v = new V3(), nm = new V3(), nMat = at && new THREE.Matrix3().getNormalMatrix(at);
  const read = i => {
    v.fromBufferAttribute(P, i); nm.fromBufferAttribute(N, i);
    if (at) { v.applyMatrix4(at); nm.applyMatrix3(nMat).normalize(); }
    const o = [v.x, v.y, v.z, nm.x, nm.y, nm.z, U ? U.getX(i) : 0, U ? U.getY(i) : 0];
    if (C) o.push(C.getX(i), C.getY(i), C.getZ(i));
    o.d = (v.x - c.x) * n.x + (v.y - c.y) * n.y + (v.z - c.z) * n.z;
    return o;
  };
  for (let k = 0; k < count; k += 3) {
    const tri = [0, 1, 2].map(j => read(I ? I.getX(k + j) : k + j));
    if (tri.every(q => q.d >= 0)) { for (const q of tri) for (let j = 0; j < size; j++) sides[0].push(q[j]); continue; }
    if (tri.every(q => q.d < 0)) { for (const q of tri) for (let j = 0; j < size; j++) sides[1].push(q[j]); continue; }
    const poly = [[], []];
    for (let i = 0; i < 3; i++) {
      const A = tri[i], B = tri[(i + 1) % 3], inA = A.d >= 0;
      poly[inA ? 0 : 1].push(A);
      if (inA !== B.d >= 0) {
        const t = A.d / (A.d - B.d), M = A.slice(0, size).map((x, j) => x + (B[j] - x) * t);
        poly[0].push(M); poly[1].push(M); points.push(new V3(M[0], M[1], M[2]));
      }
    }
    for (const s of [0, 1]) for (let i = 1; i + 1 < poly[s].length; i++) for (const q of [poly[s][0], poly[s][i], poly[s][i + 1]]) for (let j = 0; j < size; j++) sides[s].push(q[j]);
  }
  const [front, back] = sides.map(d => {
    if (!d.length) return null;
    const m = d.length / size, g = new THREE.BufferGeometry(), put = (name, from, w) => {
      const a = new Float32Array(m * w);
      for (let i = 0; i < m; i++) for (let j = 0; j < w; j++) a[i * w + j] = d[i * size + from + j];
      g.setAttribute(name, new THREE.BufferAttribute(a, w));
    };
    put('position', 0, 3); put('normal', 3, 3); put('uv', 6, 2);
    if (C) put('color', 8, 3);
    return g;
  });
  return { front, back, points };
}
// The flat face that closes a cut. points: pairs, each a stretch of its edge (they can
// come from several overlapping shapes: the outermost edge is used). Trunks and heads
// are round enough that all of that can be seen from the middle.
// uv: where on the picture of it each point is; size: how big that picture is, in metres.
export function capFor(points, n) {
  if (points.length < 6) return null;
  const x = new V3(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(), y = new V3().crossVectors(n, x);
  const c = points[0], q = new V3(), at = points.map(p => { q.subVectors(p, c); return [q.dot(x), q.dot(y)]; });
  // the middle, going by how long each stretch is rather than how many points it has
  let mx = 0, my = 0, all = 0;
  for (let i = 0; i + 1 < at.length; i += 2) { const [A, B] = [at[i], at[i + 1]], l = Math.hypot(B[0] - A[0], B[1] - A[1]); mx += (A[0] + B[0]) / 2 * l; my += (A[1] + B[1]) / 2 * l; all += l; }
  if (all < 1e-5) return null;
  mx /= all; my /= all;
  for (const p of at) { p[0] -= mx; p[1] -= my; }
  const turns = [...at.map(p => Math.atan2(p[1], p[0])), ...Array.from({ length: 48 }, (_, i) => (i / 24 - 1) * Math.PI)].sort((p, r) => p - r).filter((t, i, l) => !i || t - l[i - 1] > 0.012);
  const ring = [];
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const t of turns) {
    const cx = Math.cos(t), cy = Math.sin(t); let far = 0;
    for (let i = 0; i + 1 < at.length; i += 2) {
      const [A, B] = [at[i], at[i + 1]], ex = B[0] - A[0], ey = B[1] - A[1], det = ex * cy - ey * cx;
      if (Math.abs(det) < 1e-12) continue;
      const k = (A[1] * cx - A[0] * cy) / det;
      if (k < -1e-4 || k > 1.0001) continue;
      const hit = (A[0] + ex * k) * cx + (A[1] + ey * k) * cy;
      if (hit > far) far = hit;
    }
    if (far < 1e-4) continue;
    const u = cx * far, v = cy * far;
    ring.push([u, v]); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
  }
  if (ring.length < 3) return null;
  const w = x1 - x0 + 0.008, h = y1 - y0 + 0.008, S = ring.length, pos = [], uv = [], nor = [], idx = [];
  const origin = c.clone().addScaledVector(x, mx).addScaledVector(y, my);
  for (const [u, v] of [...ring, [0, 0]]) {
    q.copy(origin).addScaledVector(x, u).addScaledVector(y, v);
    pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push((u - x0 + 0.004) / w, (v - y0 + 0.004) / h);
  }
  for (let i = 0; i < S; i++) idx.push(i, (i + 1) % S, S);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // where the corner of the picture is, and which way its two sides go
  g.userData = { corner: origin.clone().addScaledVector(x, x0 - 0.004).addScaledVector(y, y0 - 0.004), x: x.multiplyScalar(w), y: y.multiplyScalar(h), w, h, middle: origin, edge: ring.map(([u, v]) => origin.clone().addScaledVector(x, u / w).addScaledVector(y, v / h)) };
  return g;
}

const f = x => Number(x).toFixed(4), vec = a => `vec3(${a.map(f).join(', ')})`;
const NOISE = /* glsl */`
varying vec3 vIn;
float cH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float cN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cH(i), cH(i + vec3(1, 0, 0)), f.x), mix(cH(i + vec3(0, 1, 0)), cH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cH(i + vec3(0, 0, 1)), cH(i + vec3(1, 0, 1)), f.x), mix(cH(i + vec3(0, 1, 1)), cH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// gap to the nearest edge between cells, and which cell
vec2 cV(vec3 p) {
  vec3 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), c = n + g; float d = length(g + vec3(cH(c), cH(c + 17.3), cH(c + 41.7)) - f);
    if (d < a) { b = a; a = d; id = cH(c + 7.9); } else if (d < b) b = d;
  }
  return vec2(b - a, id);
}
float ball(vec3 p, vec3 c, vec3 r) { return (length((p - c) / r) - 1.0) * min(r.x, min(r.y, r.z)); }
vec3 capC; float capH;
// tissue c over what's there wherever d < 0, with a dark crease round it
void put(vec3 c, float h, float d) { capC *= 1.0 - 0.55 * exp(-max(d, 0.0) * 420.0); float m = smoothstep(0.0006, -0.0006, d); capC = mix(capC, c, m); capH = mix(capH, h, m); }
float fbm(vec3 p) { return 0.5 * cN(p) + 0.25 * cN(p * 2.03 + 7.1) + 0.125 * cN(p * 4.01 + 3.7) + 0.0625 * cN(p * 8.13 + 1.3); }
vec3 warp(vec3 p, float k) { return p + k * vec3(cN(p * 0.7 + 3.1), cN(p * 0.7 + 9.4), cN(p * 0.7 + 17.2)); }
// muscle: dark wet red, bundles with a grain running through them, thin pale sheets between groups
vec3 beef(vec3 p) {
  vec3 w = warp(p * 70.0, 1.6); vec2 big = cV(w * 0.35), v = cV(w * 1.4);
  float grain = cN(vec3(p.x * 2600.0, p.y * 260.0, p.z * 2600.0) + w * 0.3) * 0.55 + cN(p * 900.0) * 0.45;
  vec3 c = mix(vec3(0.17, 0.012, 0.014), vec3(0.33, 0.030, 0.028), 0.35 * v.y + 0.45 * grain + 0.2 * fbm(p * 160.0));
  c *= 0.82 + 0.25 * smoothstep(0.0, 0.25, v.x);                              // bundles, darker where they meet
  return mix(vec3(0.62, 0.40, 0.33), c, smoothstep(0.012, 0.05, big.x));        // fascia between muscles
}
// fat: soft creamy-yellow lobules with faint pinkish partitions and the odd vessel
vec3 lard(vec3 p) {
  vec3 w = warp(p * 180.0, 1.2); vec2 v = cV(w);
  vec3 c = mix(vec3(0.70, 0.46, 0.15), vec3(0.86, 0.66, 0.30), 0.55 * v.y + 0.45 * fbm(p * 400.0));
  c = mix(vec3(0.58, 0.30, 0.17), c, smoothstep(0.0, 0.09, v.x));
  return mix(c, vec3(0.30, 0.02, 0.02), smoothstep(0.93, 0.97, cN(p * 140.0 + 5.0)) * 0.8);
}
// spongy (marrow) bone: a dark red mesh through pale bone
vec3 spongy(vec3 p) { vec2 v = cV(warp(p * 380.0, 0.8)); return mix(vec3(0.58, 0.40, 0.25), mix(vec3(0.20, 0.016, 0.016), vec3(0.34, 0.05, 0.04), v.y), smoothstep(0.08, 0.30, v.x)); }
vec3 ivory(vec3 p) { return mix(vec3(0.55, 0.42, 0.28), vec3(0.80, 0.71, 0.54), 0.6 * cN(p * 300.0) + 0.4 * fbm(p * 90.0)); }
`;
const FINISH = /* glsl */`
// wet blood over everything, running into the low places, clotting dark in the deepest
float wetB = 0.55 * fbm(vIn * 30.0 + 60.0) + 0.45 * cN(vIn * 140.0 + 60.0);
float pool = smoothstep(0.52, 0.80, wetB - capH * 70.0);
capC = mix(capC, mix(vec3(0.16, 0.004, 0.006), vec3(0.055, 0.0, 0.002), smoothstep(0.7, 0.95, wetB)), pool * 0.9);
capC *= 0.86 + 0.14 * cN(vIn * 260.0 + 11.0);
capH -= pool * 0.0004;
diffuseColor.rgb = capC;`;
const o = ANATOMY, E = k => `${vec(o[k].at)}, ${vec(o[k].r)}`;
const TORSO = /* glsl */`
{
  vec3 p = vIn, q = vIn + 50.0; float u = clamp((p.y + 0.3) / 0.6, 0.0, 1.0);
  // how far out towards the skin this is (1 = the skin itself), the same shape as the body
  float A = u < 0.3 ? 0.183 - 0.07 * sin(u / 0.3 * 1.5708) * 0.33 : u < 0.72 ? 0.16 + 0.04 * pow((u - 0.3) / 0.42, 1.3) : 0.2 + 0.006 * sin((u - 0.72) / 0.16 * 1.5708), B = 0.105;
  if (u > 0.86) A *= 0.62 + 0.38 * sqrt(max(0.0, 1.0 - pow((u - 0.86) / 0.14, 2.0)));
  if (u > 0.82) B *= 0.6 + 0.4 * sqrt(max(0.0, 1.0 - pow((u - 0.82) / 0.18, 2.0)));
  if (u < 0.3) B *= 1.0 + 0.12 * (1.0 - u / 0.3);
  float s = pow(pow(abs(p.x) / A, 3.2) + pow(abs(p.z) / B, 3.2), 0.3125), deep = (1.0 - s) * min(A, B);
  float n = cN(q * 46.0), chest = smoothstep(-0.09, -0.05, p.y) * smoothstep(0.285, 0.25, p.y), ends = min(p.y + 0.3, 0.3 - p.y);
  deep = min(deep, ends) + 0.0035 * (n - 0.5);
  capC = mix(vec3(0.62, 0.36, 0.26), vec3(0.50, 0.22, 0.17), n); capH = 0.0;                // skin
  put(lard(q), 0.0006, 0.0028 - deep);
  float wall = mix(0.026, 0.021, chest) + 0.006 * cN(q * 18.0);
  put(beef(q), 0.0004, 0.0075 + 0.004 * n - deep);
  // ribs run round inside the wall of the chest, sloping down to the front
  float slope = p.y + 0.05 * smoothstep(-0.06, 0.09, p.z) + 0.004, rib = abs(fract(slope / 0.040 + 0.35) - 0.5) * 0.040;
  float rd = max(length(vec2(rib, deep - wall + 0.004)) - 0.0072, 0.02 - chest * 0.03);
  put(ivory(q), 0.0010, rd); put(spongy(q), 0.0002, rd + 0.0022);
  put(mix(vec3(0.085, 0.004, 0.006), vec3(0.20, 0.022, 0.022), cN(q * 30.0)), -0.0012, wall + 0.005 - deep);   // the hollow inside
  // spine: the round body of each bone, discs between, the arch behind with the cord through it
  float vy = fract((p.y + 0.27) / 0.058 + 0.5) - 0.5, sp = length((p.xz - vec2(0.0, -0.052)) * vec2(1.0, 1.15)), disc = smoothstep(0.34, 0.40, abs(vy));
  float arch = min(length((p.xz - vec2(0.0, -0.078)) * vec2(0.8, 1.0)) - 0.012, abs(p.x) < 0.006 && p.z < -0.078 ? -0.094 - p.z : 1.0);
  put(beef(q * 1.1), 0.0004, max(length((vec2(abs(p.x), p.z) - vec2(0.040, -0.070)) * vec2(1.0, 1.25)) - 0.028, 0.004 - deep));   // the thick muscles either side of it
  put(ivory(q), 0.0012, max(arch, 0.005 - deep));
  put(mix(vec3(0.80, 0.70, 0.48), vec3(0.62, 0.50, 0.34), cN(q * 260.0)), 0.0012, length((p.xz - vec2(0.0, -0.076))) - 0.0052);
  put(mix(ivory(q), vec3(0.52, 0.40, 0.38), disc), 0.0014, sp - 0.0235);
  put(mix(spongy(q), mix(vec3(0.44, 0.30, 0.29), vec3(0.60, 0.46, 0.43), sin(sp * 1800.0) * 0.5 + 0.5), disc), 0.0008, sp - 0.0205);
  float in0 = wall + 0.006 - deep;
  // lungs: dark pink sponge, with airways and vessels
  for (int k = 0; k < 2; k++) {
    float ld = max(k == 0 ? ball(p, ${E('lungR')} * 1.16) : ball(p, ${E('lungL')} * 1.16), in0);
    vec2 v = cV(q * 520.0), air = cV(q * 88.0);
    vec3 lc = mix(vec3(0.24, 0.045, 0.055), mix(vec3(0.46, 0.17, 0.17), vec3(0.58, 0.27, 0.25), v.y), smoothstep(0.0, 0.2, v.x));
    float tube = air.y > 0.74 ? smoothstep(0.34, 0.50, air.x) : 0.0;
    put(mix(lc, vec3(0.62, 0.50, 0.46), smoothstep(0.02, 0.25, tube) * (1.0 - smoothstep(0.35, 0.6, tube))) * (1.0 - 0.85 * smoothstep(0.5, 0.75, tube)), 0.0007, ld);
  }
  // heart: thick walls round its four chambers
  float hd = ball(p, ${E('heart')} * 1.08); vec3 hp = p - ${vec(o.heart.at)};
  put(mix(vec3(0.70, 0.48, 0.18), beef(q), smoothstep(0.0, 0.004, -hd + 0.004 * (n - 0.4))), 0.0012, hd);
  float ch = min(min(ball(hp, vec3(-0.013, -0.010, 0.004), vec3(0.0105, 0.021, 0.0105)), ball(hp, vec3(0.016, -0.004, 0.010), vec3(0.0085, 0.020, 0.0115))), min(ball(hp, vec3(-0.010, 0.027, -0.006), vec3(0.0125, 0.009, 0.011)), ball(hp, vec3(0.015, 0.026, 0.0), vec3(0.0115, 0.009, 0.0115))));
  put(vec3(0.46, 0.16, 0.13), 0.0, ch - 0.0012); put(vec3(0.060, 0.001, 0.003), -0.0025, ch);
  // the great vessels down the front of the spine
  float ao = length(p.xz - vec2(-0.010, -0.022)) - 0.0085, vc = length(p.xz - vec2(0.013, -0.020)) - 0.0085, vin = step(-0.2, p.y) * step(p.y, 0.15);
  if (vin > 0.5) { put(vec3(0.66, 0.32, 0.26), 0.0012, ao); put(vec3(0.075, 0.001, 0.003), -0.002, ao + 0.0026); put(vec3(0.30, 0.18, 0.26), 0.0010, vc); put(vec3(0.05, 0.002, 0.008), -0.002, vc + 0.0015); }
  float dia = abs(p.y - 0.026 + 0.9 * p.x * p.x - 0.12 * p.z) - 0.0022;
  put(beef(q), 0.0006, max(dia, in0));                                                           // diaphragm
  float li = max(ball(p, ${E('liver')} * 1.06), in0); vec2 lv = cV(q * 150.0);
  put(mix(vec3(0.105, 0.016, 0.012), vec3(0.185, 0.034, 0.022), cN(q * 320.0)), 0.0012, li);
  if (lv.y > 0.70) put(vec3(0.045, 0.002, 0.006), -0.001, max(li + 0.004, 0.46 - lv.x) );
  float st = max(ball(p, ${E('stomach')}), in0);
  put(vec3(0.56, 0.25, 0.22), 0.0014, st); put(mix(vec3(0.46, 0.17, 0.15), vec3(0.30, 0.08, 0.07), sin(atan(p.y - ${f(o.stomach.at[1])}, p.x - ${f(o.stomach.at[0])}) * 13.0) * 0.5 + 0.5), 0.0, st + 0.0045); put(mix(vec3(0.16, 0.09, 0.03), vec3(0.27, 0.16, 0.05), cN(q * 130.0)), -0.0018, st + 0.0095);
  for (int k = 0; k < 2; k++) {
    float kd = k == 0 ? ball(p, ${E('kidneyR')}) : ball(p, ${E('kidneyL')});
    put(vec3(0.23, 0.030, 0.026), 0.0012, kd); put(mix(vec3(0.16, 0.018, 0.03), vec3(0.36, 0.10, 0.09), cV(q * 190.0).y), 0.0009, kd + 0.0055); put(vec3(0.62, 0.42, 0.18), 0.0, kd + 0.0125);
  }
  // loops of gut, cut across wherever the blade met them
  float gd = max(ball(p, ${E('guts')} * 1.08), in0);
  if (gd < 0.0) {
    vec3 gq = q + 0.012 * vec3(cN(q * 30.0), cN(q * 30.0 + 7.0), cN(q * 30.0 + 13.0)); vec2 g = cV(gq * 33.0);
    float w = g.x / 33.0 * 0.5;
    put(mix(vec3(0.42, 0.15, 0.14), vec3(0.60, 0.31, 0.27), g.y), 0.0020, 0.0008 - w);
    put(mix(vec3(0.50, 0.20, 0.18), vec3(0.34, 0.09, 0.09), cN(q * 700.0)), 0.0008, 0.0030 - w);
    put(mix(vec3(0.15, 0.08, 0.025), vec3(0.08, 0.004, 0.006), step(0.5, g.y)), -0.0016, 0.0056 - w);
    put(lard(q), 0.0008, max(w - 0.0011, 0.5 - cN(q * 40.0 + 3.0)) );
  }
  // the hips
  float hip = max(abs(length((vec2(abs(p.x), p.z) - vec2(0.030, -0.004)) * vec2(0.72, 1.0)) - 0.064) - 0.0065, p.y + 0.175 + 0.6 * max(p.z, 0.0));
  put(ivory(q), 0.0012, max(hip, 0.010 - deep)); put(spongy(q), 0.0004, max(hip + 0.0026, 0.0125 - deep));
  ${FINISH}
}`;
const HEAD = /* glsl */`
{
  vec3 p = vIn, q = vIn + 50.0; float deep = 0.1165 - length(p) + 0.0016 * (cN(q * 60.0) - 0.5);
  float low = smoothstep(-0.020, -0.046, p.y + 0.25 * max(0.0, 0.02 - p.z) * step(p.z, 0.02));   // below the brain: face and neck, not skull
  capC = mix(vec3(0.62, 0.36, 0.26), vec3(0.50, 0.22, 0.17), cN(q * 46.0)); capH = 0.0;
  put(lard(q), 0.0004, 0.0024 - deep);
  put(beef(q), 0.0004, 0.0045 - deep);
  put(ivory(q), 0.0010, 0.0065 + 0.001 * cN(q * 90.0) - deep);
  put(spongy(q), 0.0002, max(0.0088 - deep, deep - 0.0112));
  put(vec3(0.50, 0.30, 0.27), 0.0006, 0.0140 - deep);                                     // the tough lining under the bone
  // brain: a thin grey-pink rind folded deep into the white matter. The folds are a
  // pattern on its outside that runs straight inwards, so a slice at any angle shows
  // furrows reaching in from the edge, the way a real one does.
  float shell = deep - 0.0142;
  if (shell > -0.001) {
    vec3 bc = p - vec3(0.0, 0.004, 0.0), dir = normalize(bc);
    // furrows: thin sheets running straight in from the outside, each its own depth
    float q1 = abs(2.0 * cN(warp(dir * 13.0, 0.35) + 2.0) - 1.0), q2 = abs(2.0 * cN(warp(dir * 24.0, 0.3) + 8.0) - 1.0);
    float D1 = 0.020 + 0.026 * cN(dir * 4.0 + 1.0), D2 = 0.008 + 0.010 * cN(dir * 7.0 + 5.0);
    float kq = max(length(bc), 0.02) / 0.09;                        // the same width in metres at any depth
    float a1 = q1 * kq, a2 = q2 * kq * 0.55;
    float fissure = p.y > -0.006 ? abs(p.x) * 32.0 : 9.0;            // the split between the halves, as deep as it goes
    // distance (roughly, in furrow units) to the nearest furrow that reaches this deep
    float f = min(min(shell < D1 ? a1 : 9.0, shell < D2 ? a2 : 9.0), fissure);
    float W = 0.020, T = 0.13;
    float inGrey = max(1.0 - smoothstep(0.0048, 0.0058, shell), 1.0 - smoothstep(W + T * 0.85, W + T, f));
    // the bottoms of the furrows are rind too
    inGrey = max(inGrey, (1.0 - smoothstep(0.0034, 0.0042, shell - D1)) * step(a1, W + T) * step(D1 - 0.003, shell));
    vec3 white = mix(vec3(0.70, 0.58, 0.44), vec3(0.78, 0.66, 0.52), fbm(p * 220.0));
    white = mix(white, vec3(0.45, 0.10, 0.09), smoothstep(0.88, 0.96, cN(p * 520.0 + 3.0)) * 0.6);   // small vessels
    vec3 grey = mix(vec3(0.20, 0.10, 0.10), vec3(0.27, 0.14, 0.13), fbm(p * 300.0));
    vec2 caps = cV(p * 900.0);
    grey = mix(grey, vec3(0.28, 0.02, 0.03), smoothstep(0.80, 0.92, caps.y) * smoothstep(0.22, 0.0, caps.x));   // pin-prick bleeding
    vec3 br = mix(white, grey, inGrey);
    float h = 0.0010 - 0.0008 * inGrey;
    float sul = 1.0 - smoothstep(W * 0.6, W, f);
    br = mix(br, mix(vec3(0.13, 0.005, 0.009), vec3(0.06, 0.001, 0.004), cN(p * 200.0)), sul);    // blood and membrane down in the furrows
    h -= 0.0016 * sul;
    vec3 ap2 = vec3(abs(p.x), p.yz);
    float core = ball(ap2, vec3(0.019, -0.006, 0.004), vec3(0.010, 0.010, 0.016));
    br = mix(br, mix(vec3(0.38, 0.20, 0.18), vec3(0.46, 0.26, 0.23), cN(p * 400.0)), smoothstep(0.001, -0.001, core) * 0.8);
    float vent = ball(ap2 + vec3(0.0, 0.003 * sin(p.z * 90.0), 0.0), vec3(0.007, 0.012, 0.002), vec3(0.0042, 0.0032, 0.028));
    br = mix(br, vec3(0.09, 0.002, 0.005), smoothstep(0.0004, -0.0004, vent)); h = mix(h, -0.0018, smoothstep(0.0004, -0.0004, vent));
    // a wash of blood over the whole face of it
    br = mix(br, vec3(0.30, 0.02, 0.025), 0.35 * smoothstep(0.35, 0.75, fbm(p * 60.0 + 4.0)));
    put(br, h, -shell);
  }
  vec3 ap = vec3(abs(p.x), p.yz);
  // the back of it underneath, with its fine leaves, and the stem
  float cb = ball(p, vec3(0.0, -0.034, -0.052), vec3(0.046, 0.024, 0.030)), leaf = abs(sin(length(p.yz - vec2(-0.034, -0.036)) * 620.0 + 1.5 * sin(p.x * 160.0)));
  put(mix(vec3(0.32, 0.13, 0.13), vec3(0.64, 0.44, 0.39), smoothstep(0.15, 0.65, leaf)), 0.0008, max(cb, 0.0150 - deep));
  // and below that the face: muscle, sinuses, teeth and tongue
  float face = max(0.0055 - deep, -(low - 0.5) * 0.05);
  put(beef(q), 0.0004, face);
  float jaw = abs(length((p.xz - vec2(0.0, 0.026)) * vec2(1.0, 0.82)) - 0.043) - 0.0052;
  put(ivory(q), 0.0010, max(max(jaw, face), -0.012 - p.z)); put(spongy(q), 0.0, max(max(jaw + 0.0020, face), -0.010 - p.z));
  put(vec3(0.075, 0.004, 0.007), -0.002, max(ball(p, vec3(0.0, -0.058, 0.044), vec3(0.030, 0.016, 0.040)), face));
  put(mix(vec3(0.42, 0.10, 0.10), vec3(0.58, 0.21, 0.19), cN(q * 340.0)), 0.0010, max(ball(p, vec3(0.0, -0.064, 0.040), vec3(0.021, 0.012, 0.034)), face));
  put(vec3(0.06, 0.003, 0.006), -0.002, max(ball(ap, vec3(0.013, -0.024, 0.062), vec3(0.0085, 0.018, 0.026)), 0.010 - deep));
  put(mix(ivory(q), spongy(q), smoothstep(0.011, 0.009, length(p.xz - vec2(0.0, -0.022)))), 0.0010, max(length(p.xz - vec2(0.0, -0.022)) - 0.0145, p.y + 0.060));
  put(vec3(0.76, 0.66, 0.48), 0.0010, max(length(p.xz - vec2(0.0, -0.030)) - 0.0075, p.y + 0.016));                                        // the stem, going down into the neck
  // eyes, if it goes through them
  vec3 ep = ap - vec3(0.034, 0.012, 0.082); float ed = length(ep) - 0.0125;
  put(vec3(0.74, 0.70, 0.64), 0.0012, ed); put(vec3(0.16, 0.10, 0.10), 0.0, ed + 0.0016); put(vec3(0.36, 0.30, 0.29), -0.0006, ed + 0.0024);
  ${FINISH}
}`;
// ---------------------------------------------------------------- the cut face, drawn once
// The tissue shaders above are far too heavy to run every frame on a Quest, so each
// new cut face is drawn once into its own small picture (colour, with how high or
// low each spot is in the alpha) the moment the cut happens.
let renderer = null;
export function setCutRenderer(r) { renderer = r; }
const BAKE = {}, SIZE = 512;
const bakeScene = new THREE.Scene(), bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); bakeQuad.frustumCulled = false; bakeScene.add(bakeQuad);
function bakeMat(kind) {
  return BAKE[kind] ??= new THREE.ShaderMaterial({
    uniforms: { uCorner: { value: new V3() }, uX: { value: new V3() }, uY: { value: new V3() } },
    vertexShader: 'uniform vec3 uCorner, uX, uY; varying vec3 vIn; void main() { vIn = uCorner + uX * uv.x + uY * uv.y; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: NOISE + '\nvoid main() {\n  vec4 diffuseColor = vec4(1.0);\n' + (kind === 'head' ? HEAD : TORSO) + '\n  gl_FragColor = vec4(clamp(capC, 0.0, 1.0), clamp(0.5 + capH * 150.0, 0.0, 1.0));\n}',
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
}
// geo: a cap from capFor. Returns the picture (a render target: dispose it with the piece).
export function bakeCap(kind, geo) {
  const u = geo.userData, rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace });
  if (!renderer) return rt;
  const m = bakeMat(kind);
  m.uniforms.uCorner.value.copy(u.corner); m.uniforms.uX.value.copy(u.x); m.uniforms.uY.value.copy(u.y);
  bakeQuad.material = m;
  const before = renderer.getRenderTarget(), xr = renderer.xr.enabled;
  renderer.xr.enabled = false;
  renderer.setRenderTarget(rt); renderer.render(bakeScene, bakeCam);
  renderer.setRenderTarget(before); renderer.xr.enabled = xr;
  return rt;
}
// Draw every kind once at load, so the first real cut doesn't stall while its shader compiles.
export function warmCuts() {
  if (!renderer) return;
  const g = new THREE.BufferGeometry(); g.userData = { corner: new V3(), x: new V3(0.1, 0, 0), y: new V3(0, 0.1, 0) };
  for (const k of ['torso', 'head']) bakeCap(k, g).dispose();
}
// wet, with the height in the picture's alpha turned into bumps
const capMats = new WeakMap();   // [mem] (goes with its picture)
export function capMaterial(rt) {
  let m = capMats.get(rt);
  if (m) return m;
  m = new THREE.MeshPhongMaterial({ map: rt.texture, specular: 0x6e5a5a, shininess: 58, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: rt.texture, emissiveIntensity: 0.08 });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float capH = (texture2D(map, vMapUv).a - 0.5) / 150.0;
  vec3 bX = dFdx(-vViewPosition), bY = dFdy(-vViewPosition), r1 = cross(bY, normal), r2 = cross(normal, bX);
  float bD = dot(bX, r1) * faceDirection;
  vec3 bG = sign(bD) * (dFdx(capH) * r1 + dFdy(capH) * r2) * 0.7;
  normal = normalize(abs(bD) * normal - bG);
}`);
  };
  m.customProgramCacheKey = () => 'cutcap';
  capMats.set(rt, m);
  return m;
}
// the same face seen from the other piece: turned round
export function flipCap(geo) {
  const g = geo.clone(), I = g.index.array, N = g.attributes.normal;
  for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  return g;
}
