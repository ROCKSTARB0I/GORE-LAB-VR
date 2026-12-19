// What a beating does to a head. Its shape never changes: it comes apart, layer by layer, where it's hit.
//   1 bruises, a nose and lips that bleed   2 the skin splits   3 it tears open in flaps, red muscle and fat under it, teeth out
//   4 down to the bone, an eye out on its nerve   5 the bone breaks: a hole in the skull and the brain in it
// and when enough of the front has gone, what's left of the face comes off in pieces and leaves the skull.
// The head is three shells, one inside the other (skin, muscle, bone and everything in it). Each point of the ball
// remembers how torn it is there, and the shaders leave the torn parts out. Nothing here runs unless the head's been hit.
// Head space: a ball 0.115 across the middle, face toward +z, +y up.
import * as THREE from '../vendor/three.module.js';
import { tornMat, SHEEN, NOISE_GLSL, Soak, scalpFlaps, brainLump } from './insides.js?v=65';
import { flaps } from './flesh.js?v=65';

const V3 = THREE.Vector3, R = 0.115, COLS = 60, ROWS = 42, TAU = Math.PI * 2;
const a = new V3(), b = new V3(), c = new V3(), n0 = new V3(), q0 = new THREE.Quaternion();
const sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const rnd = (lo, hi) => lo + (hi - lo) * Math.random();

// ---------------------------------------------------------------- the shapes, made once
let REST = null;
// steps crowded together where the face is
function spaced(N, dens) {
  const M = 800, acc = [0]; for (let i = 0; i < M; i++) acc.push(acc[i] + dens((i + 0.5) / M));
  const out = []; let k = 0;
  for (let i = 0; i <= N; i++) { const want = acc[M] * i / N; while (k < M && acc[k + 1] < want) k++; out.push(i === N ? 1 : (k + (want - acc[k]) / Math.max(1e-9, acc[k + 1] - acc[k])) / M); }
  return out;
}
// how far out the bone is in this direction, against the ball's 1
function boneAt(x, y, z) {
  const l = Math.hypot(x, y, z) || 1, X = x / l, Y = y / l, Z = z / l, f = Math.max(0, Z), ax = Math.abs(X), bump = (d, w) => Math.exp(-((d / w) ** 2));
  let k = 1 - 0.26 * bump(Math.hypot(ax - 0.355, (Y - 0.15) * 1.1), 0.165) * f - 0.22 * bump(Math.hypot(X * 1.5, (Y + 0.17) * 0.85), 0.11) * f + 0.06 * bump(Y - 0.40, 0.09) * f + 0.07 * bump(Math.hypot(ax - 0.56, Y + 0.13), 0.12) * f - 0.10 * bump(Math.hypot(ax - 0.70, Y + 0.45), 0.2);
  if (Y < -0.42) k *= 1 - 0.22 * sm(-0.42, -0.62, Y);
  return Math.min(0.99, k * 0.885 + 0.030);
}
const PLAIN = [64 / 256, 1 - 68 / 128];   // a bit of the picture that's only skin
function build(noseGeo, earsGeo) {
  const U = spaced(COLS, u => { const d = Math.abs(u - 0.25); return 1 + 2.3 * Math.exp(-((Math.min(d, 1 - d) / 0.15) ** 2)); });
  const T = spaced(ROWS, t => 1 + 1.3 * Math.exp(-(((t - 0.57) / 0.2) ** 2)));
  const pos = [], uv = [], tint = [], part = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
    const ph = U[i] * TAU, th = T[j] * Math.PI;
    pos.push(-Math.cos(ph) * Math.sin(th) * R, Math.cos(th) * R, Math.sin(ph) * Math.sin(th) * R); uv.push(U[i], 1 - T[j]); tint.push(0); part.push(0);
  }
  const W = COLS + 1, idx = [], far = [], front = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const A = j * W + i + 1, B = j * W + i, C = (j + 1) * W + i, D = C + 1;
    const push = (o, x, y, z) => o.push(x, y, z);
    if (j > 0) push(idx, A, B, D); if (j < ROWS - 1) push(idx, B, C, D);
    const u = (U[i] + U[i + 1]) / 2, t = (T[j] + T[j + 1]) / 2;
    if (Math.abs(u - 0.25) < 0.205 && t > 0.20 && t < 0.86) { push(front, A, B, D); push(front, B, C, D); }
    if (i % 2 === 0 && j % 2 === 0) { const a2 = j * W + i + 2, c2 = (j + 2) * W + i, d2 = c2 + 2; if (j > 0) push(far, a2, B, d2); if (j + 2 < ROWS) push(far, B, c2, d2); }
  }
  const skinN = pos.length / 3;
  const take = (g, kind) => {
    const P = g.attributes.position, C = g.attributes.color, base = pos.length / 3, ix = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); uv.push(...PLAIN); tint.push(C ? 1 - C.getX(i) : 0); part.push(kind === 1 ? 1 : P.getX(i) > 0 ? 2 : 3); }
    for (let i = 0; i < ix.length; i++) { idx.push(base + ix[i]); far.push(base + ix[i]); }
  };
  take(noseGeo, 1); take(earsGeo, 2);
  // which bit of the ball each nose and ear point moves with, and which way is out from every point
  const N = pos.length / 3, near = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    near[i] = i < skinN ? i : gridAt(U, T, pos[i * 3], pos[i * 3 + 1], part[i] === 1 ? Math.max(0.06, pos[i * 3 + 2]) : pos[i * 3 + 2]);
    
  }
  REST = { U, T, pos: new Float32Array(pos), uv: new Float32Array(uv), tint: new Float32Array(tint), part: Uint8Array.from(part), near, N, skinN, near_n: idx.length, idx: [...idx, ...far], farN: far.length, front, inner: innerShape(U, T) };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(REST.pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const M = g.attributes.normal; for (let i = 0; i < skinN; i++) M.setXYZ(i, pos[i * 3] / R, pos[i * 3 + 1] / R, pos[i * 3 + 2] / R);
  REST.aBone = new THREE.BufferAttribute(new Float32Array(N).map((_, i) => part[i] ? 1 : boneAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) / 0.957), 1);
  REST.aPos = g.attributes.position; REST.aNormal = M; REST.aUv = new THREE.BufferAttribute(REST.uv, 2); REST.aTint = new THREE.BufferAttribute(REST.tint, 1); REST.index = new THREE.BufferAttribute(new Uint16Array(REST.idx), 1);
}
function gridAt(U, T, x, y, z) {
  const l = Math.hypot(x, y, z) || 1, t = Math.acos(Math.max(-1, Math.min(1, y / l))) / Math.PI; let u = Math.atan2(z, -x) / TAU; if (u < 0) u += 1;
  let i = 0, j = 0; while (i < COLS && U[i + 1] < u) i++; if (i < COLS && u - U[i] > U[i + 1] - u) i++;
  while (j < ROWS && T[j + 1] < t) j++; if (j < ROWS && t - T[j] > T[j + 1] - t) j++;
  return Math.min(ROWS, j) * (COLS + 1) + Math.min(COLS, i);
}
// ---------------------------------------------------------------- under the muscle: skull, jaw, teeth, tongue, eyes. One mesh.
// an eyeball looking along +z: rings of points close together at the pupil, so the iris is a clean circle
function eyeball(r, seg = 16, rings = 16) {
  const g = new THREE.SphereGeometry(1, seg, rings), P = g.attributes.position, col = [];
  for (let j = 0, i = 0; j <= rings; j++) for (let k = 0; k <= seg; k++, i++) {
    const t = Math.PI * (j / rings) ** 1.7, a = k / seg * TAU, vein = 0.5 + 0.5 * Math.sin(a * 7 + j * 1.9) * Math.sin(a * 3 + j);
    P.setXYZ(i, Math.cos(a) * Math.sin(t) * r, Math.sin(a) * Math.sin(t) * r, Math.cos(t) * r * (t < 0.6 ? 1.05 - 0.05 * t / 0.6 : 1));
    col.push(...(t < 0.17 ? [0.002, 0.002, 0.002] : t < 0.44 ? [0.13, 0.085, 0.04].map(v => v * (0.6 + 0.6 * vein)) : t < 0.52 ? [0.02, 0.014, 0.01] : t < 1.1 ? [0.66, 0.58 - 0.16 * vein, 0.52 - 0.18 * vein] : [0.46, 0.13 + 0.1 * vein, 0.11]));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const BONE = [0.50, 0.34, 0.215], SOCKET = [0.085, 0.004, 0.005];
function innerShape(U, T) {
  const pos = [], col = [], idx = [], kind = [], tooth = [];
  const add = (g, color, k, t = -1) => {
    const P = g.attributes.position, base = pos.length / 3, ix = g.index.array;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); pos.push(x, y, z); col.push(...(typeof color === 'function' ? color(x, y, z) : color)); kind.push(k); tooth.push(t); }
    for (const i of ix) idx.push(base + i);
  };
  const ball = (x, y, z, rx, ry, rz, w = 10, h = 8, turn = 0) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); if (turn) g.rotateY(turn); g.translate(x, y, z); return g; };
  const bump = (d, w) => Math.exp(-((d / w) ** 2));
  // the skull down to the top teeth: sockets, the hole of the nose, cheekbones standing out, hollows under them
  const s = new THREE.SphereGeometry(1, 44, 32), P = s.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), f = Math.max(0, z), ax = Math.abs(x);
    let k = 1 - 0.36 * bump(Math.hypot(ax - 0.355, (y - 0.15) * 1.1), 0.165) * f - 0.30 * bump(Math.hypot(x * 1.5, (y + 0.17) * 0.85), 0.11) * f + 0.06 * bump(y - 0.40, 0.09) * f;
    k += 0.07 * bump(Math.hypot(ax - 0.56, y + 0.13), 0.12) * f - 0.17 * bump(Math.hypot(ax - 0.70, y + 0.45), 0.2) - 0.07 * bump(Math.hypot(ax - 0.88, y - 0.15), 0.25);
    let X = x * k, Y = y * k, Z = z * k;
    if (Y < -0.47) { const d = -0.47 - Y; Y = -0.47 - 0.05 * d; X *= 1 - 0.25 * d; }   // flat underneath: the roof of the mouth
    P.setXYZ(i, X * 0.1005, Y * 0.1035, Z * 0.1005);
  }
  add(s, (x, y, z) => { const ax = Math.abs(x), deep = Math.max(bump(Math.hypot(ax - 0.0335, y - 0.0155), 0.0125), bump(Math.hypot(x * 1.5, (y + 0.0165) * 0.85), 0.009)) * (z > 0 ? 1 : 0), under = y < -0.0475 ? 1 : 0, m = Math.max(deep, under * 0.9); return BONE.map((v, i) => v + (SOCKET[i] - v) * Math.min(1, m * 1.15)); }, 0);
  { const t = s.clone(), Q = t.attributes.position; for (let i = 0; i < Q.count; i++) Q.setXYZ(i, Q.getX(i) * 0.93, Q.getY(i) * 0.935 + 0.001, Q.getZ(i) * 0.93); const ix = t.index.array; for (let i = 0; i < ix.length; i += 3) { const k = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = k; } add(t, [0.20, 0.050, 0.040], 7); }   // its inside wall
  // the brain: two halves, folded
  { const t = brainLump.clone(), Q = t.attributes.position; t.computeVertexNormals(); for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i); Q.setXYZ(i, x * 0.98, y * 0.98 + 0.002, z * 0.94); } add(t, [0.46, 0.215, 0.19], 6); }
  // top teeth, bottom teeth: each its own little block, so each can be knocked out
  const row = (y, z, up, k, r) => { for (let i = 0; i < 12; i++) { const an = (i / 11 - 0.5) * 2.0, fr = 1 - Math.abs(i - 5.5) / 5.5, g = new THREE.SphereGeometry(1, 7, 6), Q = g.attributes.position;
    for (let m = 0; m < Q.count; m++) { const e = v => Math.sign(v) * Math.abs(v) ** 0.62; Q.setXYZ(m, e(Q.getX(m)), e(Q.getY(m)), e(Q.getZ(m))); }   // squared off
    const w = 0.0036 - 0.0005 * fr * (k === 1 ? 1 : 0) , h = 0.0058 + 0.0016 * fr; g.scale(w, h, 0.0024 + 0.0016 * (1 - fr)); g.rotateY(an); g.translate(Math.sin(an) * r, y + up * h * 0.75, z + Math.cos(an) * r * 1.12);
    add(g, (x, yy) => { const root = sm(0.2, 1, up > 0 ? 1 - (yy - y) / (h * 1.5) : 1 - (y - yy) / (h * 1.5)); return [0.60 - 0.26 * root, 0.50 - 0.38 * root, 0.34 - 0.27 * root]; }, k, (k === 1 ? 0 : 12) + i); } };
  row(-0.0475, 0.0475, -1, 1, 0.036); row(-0.0765, 0.0470, 1, 2, 0.034);
  // gums, the tongue, the floor of the mouth, the jaw itself
  add(ball(0, -0.0455, 0.050, 0.041, 0.0062, 0.043, 18, 8), [0.30, 0.040, 0.040], 0);
  add(ball(0, -0.0800, 0.048, 0.040, 0.0078, 0.043, 18, 8), [0.24, 0.026, 0.028], 2);
  const tg = new THREE.SphereGeometry(1, 14, 12), G = tg.attributes.position;
  for (let i = 0; i < G.count; i++) { const x = G.getX(i), y = G.getY(i), z = G.getZ(i), t = (z + 1) / 2; G.setXYZ(i, x * (0.0185 - 0.005 * t), y * 0.0075 - 0.0715 + 0.006 * Math.sin(t * 2.6) - 0.002 * bump(x, 0.3), 0.042 + z * 0.037); }
  add(tg, [0.42, 0.075, 0.078], 3);
  const pts = []; for (let i = 0; i <= 14; i++) { const an = (i / 14 - 0.5) * 2.75, back = Math.max(0, Math.abs(an) - 0.95); pts.push(new V3(Math.sin(an) * 0.042 * (1 + back * 0.30), -0.088 + back ** 1.3 * 0.105, 0.040 + Math.cos(an) * 0.044 - back * 0.02)); }
  const jb = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.0085, 7); add(jb, BONE, 2);
  add(ball(0, -0.091, 0.083, 0.015, 0.011, 0.009), BONE, 2);
  // the eyes: white, veined, staring
  for (const m of [-1, 1]) { const g = eyeball(0.0172); g.rotateY(m * 0.12); g.translate(m * 0.0365, 0.0165, 0.0770); const C = g.attributes.color.array; let n = 0; add(g, () => [C[n++], C[n++], C[n++]], m < 0 ? 4 : 5); }
  const N = pos.length / 3, near = new Uint16Array(N); for (let i = 0; i < N; i++) near[i] = gridAt(U, T, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { pos: new Float32Array(pos), aCol: new THREE.Float32BufferAttribute(col, 3), aNormal: g.attributes.normal, aIdx: g.index, kind: Uint8Array.from(kind), tooth: Int8Array.from(tooth), near, N };
}

// ---------------------------------------------------------------- how it looks
// Goes into the head's own material (see Soak in insides.js).
export const FACE_VERT = 'attribute vec3 aHurt;\nattribute float aTint;\nvarying vec3 vHurt;\nvarying float vTint;\n';
export const FACE_VERT_MAIN = 'vHurt = aHurt; vTint = aTint;\n';
export const FACE_FRAG = /* glsl */`
varying vec3 vHurt;
varying float vTint;
uniform vec4 uEyes; // each eye: how far shut, then whether it's gone
uniform vec4 uMouth; // how far open, lips swollen, pushed sideways, is the face off
const vec2 EYE_L = vec2(0.19141, 0.54688), EYE_R = vec2(0.30859, 0.54688), MOUTH = vec2(0.25, 0.3203);
// inside an eye's opening? in pixels of the picture
float eyeGap(vec2 uv, vec2 c, float n) { vec2 d = (uv - c) * vec2(256.0, 128.0); return length(d / vec2(7.4, 5.0)) - 1.0 - 0.35 * (n - 0.5); }
// the gap between the lips, in the muscle
float mouthGap(vec2 uv, float n) { vec2 d = (uv - MOUTH) * vec2(256.0, 128.0); return abs(d.x) > 14.0 ? 9.0 : abs(d.y + 0.4) - 6.2 * sqrt(1.0 - d.x * d.x / 200.0) * (0.85 + 0.3 * n); }
`;
// before the picture's read: lids pulled over the eyes, lips blown up
export const FACE_MAP = /* glsl */`
#ifdef USE_MAP
{
  vec2 fuv = vMapUv; float lid = 0.0, crease = 0.0;
  vec2 md = (fuv - MOUTH) * vec2(256.0, 128.0); float mk = smoothstep(1.5, 0.5, length(md / vec2(15.0, 11.0)));
  fuv = MOUTH + (fuv - MOUTH) * mix(vec2(1.0), vec2(0.82, 0.52), mk * uMouth.y);
  for (int i = 0; i < 2; i++) {
    float shut = i == 0 ? uEyes.x : uEyes.y; vec2 d = (vMapUv - (i == 0 ? EYE_L : EYE_R)) * vec2(256.0, 128.0);
    if (shut > 0.01 && abs(d.x) < 12.0 && abs(d.y) < 11.0) {
      float bend = -0.9 + 0.016 * d.x * d.x, gap = (1.0 - shut) * 5.2 * sqrt(max(0.0, 1.0 - d.x * d.x / 60.0)), in_ = smoothstep(1.30, 0.80, length(d / vec2(8.6, 7.0)));
      lid = max(lid, in_ * smoothstep(gap - 0.3, gap + 0.3, abs(d.y - bend)));
      crease = max(crease, in_ * smoothstep(0.85, 0.2, abs(abs(d.y - bend) - gap)) * smoothstep(7.8, 6.6, abs(d.x)) * smoothstep(0.35, 0.8, shut));
    }
  }
  vec4 sampledDiffuseColor = texture2D(map, fuv);
  vec3 plain = texture2D(map, vec2(${PLAIN[0].toFixed(5)}, ${PLAIN[1].toFixed(5)})).rgb;
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, plain * vec3(0.80, 0.62, 0.62), lid);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(0.030, 0.006, 0.006), crease * 0.85);
  diffuseColor *= sampledDiffuseColor; diffuseColor.rgb *= 1.0 - vTint;
}
#endif
`;
// after everything else on the skin
export const FACE_SKIN = /* glsl */`
{
  vec3 fq = vSoak + 50.0;
  float f1 = sN(fq * 38.0), f2 = sN(fq * 110.0), f3 = sN(fq * 330.0), fn = 0.5 * f1 + 0.32 * f2 + 0.18 * f3;
  // blood under the skin: red, then purple, nearly black where it's worst, yellow and green at the edge of it
  float br = vHurt.x * (0.72 + 0.56 * fn);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.96, 0.62, 0.57), smoothstep(0.10, 0.40, br));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.48, 0.66), smoothstep(0.30, 0.70, br + 0.2 * (f2 - 0.5)));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.33, 0.44), smoothstep(0.80, 1.50, br + 0.4 * (f1 - 0.5)));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.95, 0.93, 0.70), smoothstep(0.03, 0.12, br) * smoothstep(0.34, 0.18, br) * 0.8);
  // scraped raw, then split along wandering lines, then hanging in rags, then gone
  float t = vHurt.y, ridge = abs(0.62 * sN(fq * vec3(52.0, 40.0, 52.0) + 7.0) + 0.38 * f2 - 0.5), gone = t - mix(0.80, 0.46, uMouth.z) + (fn - 0.5) * mix(0.62, 0.34, uMouth.z);
  float scr = smoothstep(0.06, 0.30, t) * smoothstep(0.46, 0.62, 0.45 * f2 + 0.55 * f3 + 0.35 * smoothstep(0.1, 0.5, t));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.030, 0.026) * (0.5 + f3), scr * 0.80);
  float cut = ridge - (t - 0.22) * 0.135, open = min(cut * 0.055, -gone * 0.05);   // (in metres, near enough)
  if (t > 0.22 && open < 0.0) discard;
  #ifdef USE_MAP
  for (int i = 0; i < 2; i++) if ((i == 0 ? uEyes.z : uEyes.w) > 0.5) { float g = eyeGap(vMapUv, i == 0 ? EYE_L : EYE_R, f2); if (g < 0.0) discard; float rim = smoothstep(0.65, 0.05, g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.002, 0.003), rim * 0.95); soakWet = max(soakWet, rim * 0.6); }
#endif
  float lip = t > 0.18 ? smoothstep(0.0042, 0.0004, open) * smoothstep(0.18, 0.34, t) : 0.0, wetR = smoothstep(0.45, 0.85, t + 0.5 * (f1 - 0.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.0018, 0.003), vec3(0.22, 0.016, 0.014), f3), max(lip, wetR * 0.80));
  soakWet = max(soakWet, max(lip * 0.55, wetR * 0.45 * f2));
}
`;
export const FACE_HAIR = 'if (vHurt.y > mix(0.42, 0.28, uMouth.z) && vHurt.y > mix(0.50, 0.30, uMouth.z) + mix(0.65, 0.34, uMouth.z) * sN((vSoak + 50.0) * vec3(120.0, 30.0, 120.0))) discard;\n#ifdef DOUBLE_SIDED\nif (!gl_FrontFacing) diffuseColor.rgb = diffuseColor.rgb * 0.15 + vec3(0.045, 0.0016, 0.002);\n#endif\n';

// the muscles of the face: rings round the eyes and the mouth, straps up the cheeks, a sheet over the forehead
function meatMat(F) {
  const m = new THREE.MeshPhongMaterial({ specular: 0x2c2020, shininess: 60 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSoakInv = { value: F.soak.inv }; sh.uniforms.uEyes = { value: F.eyes }; sh.uniforms.uMouth = { value: F.mouth };
    sh.vertexShader = 'uniform mat4 uSoakInv;\nuniform vec4 uMouth;\nattribute float aBone;\nvarying vec3 vSoak;\nvarying vec2 vFuv;\n' + FACE_VERT + sh.vertexShader.replace('#include <project_vertex>', 'transformed *= mix(1.0, aBone, uMouth.z * smoothstep(0.75, 1.35, aHurt.y));\n#include <project_vertex>\nvSoak = (uSoakInv * modelMatrix * vec4(position, 1.0)).xyz; vFuv = uv;\n' + FACE_VERT_MAIN);
    sh.fragmentShader = 'varying vec3 vSoak;\nvarying vec2 vFuv;\n' + NOISE_GLSL + FACE_FRAG + 'float meatW;\n' + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`
vec3 fq = vSoak + 50.0; float f1 = sN(fq * 38.0), f2 = sN(fq * 110.0), f3 = sN(fq * 330.0), fn = 0.5 * f1 + 0.32 * f2 + 0.18 * f3;
if (vHurt.y < 0.04 && uEyes.z + uEyes.w < 0.5) discard;
float worn = vHurt.z - 0.72 + (0.72 * f1 + 0.20 * f2 + 0.08 * f3 - 0.5) * 0.95; if (worn > 0.0) discard;
vec2 px = vFuv * vec2(256.0, 128.0), eL = px - EYE_L * vec2(256.0, 128.0), eR = px - EYE_R * vec2(256.0, 128.0), mo = px - MOUTH * vec2(256.0, 128.0);
if (vTint == 0.0 && (length(eL / vec2(7.0, 4.6)) < 1.0 + 0.2 * (f2 - 0.5) || length(eR / vec2(7.0, 4.6)) < 1.0 + 0.2 * (f2 - 0.5))) discard;
if (vTint == 0.0 && uMouth.w > 0.5 && mouthGap(vFuv, f2) < 0.0) discard;
// the fibres: straps running down the face, and soft bands round the eyes and the mouth, each measured from its own middle
vec2 sd = px.y > 84.0 ? vec2(0.05, 1.0) : normalize(vec2(sign(mo.x) * 0.55, 1.0)); float wob = 5.0 * (f1 - 0.5) + 2.0 * (f2 - 0.5), ac = dot(px, vec2(-sd.y, sd.x)) + wob, al = dot(px, sd);
float rl = length(eL / vec2(1.0, 0.85)), rr = length(eR / vec2(1.0, 0.85)), rm = length(mo * vec2(0.8, 1.2)), kl = smoothstep(15.0, 8.0, rl), kr = smoothstep(15.0, 8.0, rr), km = smoothstep(17.0, 9.0, rm), rk = max(max(kl, kr), km), rd = (km >= max(kl, kr) ? rm : kl > kr ? rl : rr) + wob * 1.5;
float bun = mix(sN(vec3(ac * 0.46, al * 0.05, 3.0)), mix(sN(vec3(rd * 0.34, f1 * 4.0, 5.0)), f2, 0.40), rk), str = mix(sN(vec3(ac * 1.5, al * 0.10, 9.0)), 0.30 + 0.35 * f2, rk), fib = 0.66 * bun + 0.34 * str;
vec3 cc = mix(vec3(0.120, 0.005, 0.008), vec3(0.43, 0.050, 0.042), smoothstep(0.22, 0.75, fib)) * (1.0 - 0.6 * smoothstep(0.32, 0.16, bun));
cc = mix(cc, vec3(0.56, 0.31, 0.25), smoothstep(0.62, 0.80, str) * smoothstep(0.50, 0.72, sN(fq * 46.0 + 4.0)) * 0.32);   // the white of it
float fat = smoothstep(0.76, 0.84, sN(fq * 88.0 + 9.0) + 0.1 * (f3 - 0.5)) * 0.5; cc = mix(cc, vec3(0.46, 0.25, 0.075) * (0.6 + 0.6 * f3), fat);
cc = mix(cc, vec3(0.085, 0.0016, 0.0026), smoothstep(0.34, 0.66, 0.6 * f1 + 0.4 * f2) * 0.80);   // and blood
cc = mix(cc, vec3(0.045, 0.0008, 0.0016), smoothstep(-0.22, -0.01, worn) * 0.85);
meatW = 0.06 + 0.55 * smoothstep(0.42, 0.66, 0.5 * f1 + 0.5 * f2); diffuseColor.rgb = cc;`).replace('#include <opaque_fragment>', SHEEN('meatW', '110.0') + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'facemeat';
  return m;
}
// bone, teeth, tongue and eyes: their own colours, blood lying over them
let boneMat = null;
function innerMat() {
  if (boneMat) return boneMat;
  const m = boneMat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x554848, shininess: 70 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 aWet;\nvarying vec3 vAt;\nvarying float vWet, vGone;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvAt = position; vWet = aWet.x; vGone = aWet.y;');
    sh.fragmentShader = 'varying vec3 vAt;\nvarying float vWet, vGone;\nfloat boneW, brainH;\n' + NOISE_GLSL + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 q = vAt + 50.0; float a = sN(q * 60.0), b = sN(q * 190.0), d = sN(q * 620.0), hg = vGone + 0.55 * (0.6 * a + 0.4 * b - 0.5); if (hg > 0.0) discard; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.44, 0.30), smoothstep(-0.10, -0.02, hg) * 0.8); diffuseColor.rgb *= 0.72 + 0.28 * b + 0.2 * d;
  brainH = 0.0; float crack = smoothstep(0.035, 0.0, abs(0.6 * a + 0.4 * b - 0.5)) * smoothstep(0.5, 1.0, vWet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.001, 0.002), crack);
  float run = 0.55 * sN(q * vec3(95.0, 22.0, 95.0)) + 0.45 * sN(q * vec3(240.0, 70.0, 240.0)), bl = smoothstep(0.72, 0.36, run + 0.26 - 0.42 * vWet); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.030, 0.022), bl * 0.60); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.0018, 0.003), bl * bl * 0.85); boneW = 0.14 + 0.45 * bl;
  if (vGone > -1.5 && vAt.z > 0.035) {
    float ax = abs(vAt.x), so = length(vec2(ax - 0.0345, (vAt.y - 0.0155) * 1.12)) / 0.0165 + 0.22 * (b - 0.5), no = length(vec2(vAt.x * (1.25 + 22.0 * max(0.0, vAt.y + 0.014)), (vAt.y + 0.0170) * 0.78)) / 0.0092 + 0.2 * (b - 0.5);
    if (vAt.y > -0.040) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.0012, 0.0018), max(smoothstep(1.05, 0.62, so), smoothstep(1.08, 0.80, no)) * 0.96);
  }
  if (vGone < -2.5) boneW = 0.9;
  else if (vGone < -1.5) {
    vec3 w = vAt + 0.011 * vec3(sN(q * 48.0) - 0.5, sN(q * 48.0 + 9.0) - 0.5, sN(q * 48.0 + 17.0) - 0.5); float g1 = sN((w + 50.0) * 92.0), fold = abs(g1 - 0.5) * 2.0, rut = smoothstep(0.26, 0.02, fold);
    vec3 bc = mix(vec3(0.50, 0.235, 0.195), vec3(0.62, 0.36, 0.29), smoothstep(0.2, 0.7, fold)); bc = mix(bc, vec3(0.085, 0.008, 0.010), rut); bc = mix(bc, vec3(0.36, 0.030, 0.034), smoothstep(0.03, 0.0, abs(sN(q * 34.0) - 0.5)) * 0.7);
    diffuseColor.rgb = mix(bc, vec3(0.105, 0.002, 0.0035), smoothstep(0.50, 0.70, 0.7 * a + 0.3 * b) * 0.85); boneW = 0.20 + 0.45 * smoothstep(0.1, 0.5, fold); brainH = 0.0022 * smoothstep(0.0, 0.42, fold);
  } }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (brainH > 0.0) { vec3 bX = dFdx(-vViewPosition), bY = dFdy(-vViewPosition), r1 = cross(bY, normal), r2 = cross(normal, bX); float bD = dot(bX, r1) * faceDirection; normal = normalize(abs(bD) * normal - sign(bD) * (dFdx(brainH) * r1 + dFdy(brainH) * r2)); }`)
      .replace('#include <opaque_fragment>', SHEEN('boneW', '120.0') + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'facebone';
  return m;
}
// the face once it's off: a wet mask, skin on one side and red on the other
function maskMat(F) {
  const m = new THREE.MeshPhongMaterial({ map: F.head.material.map, color: F.head.material.color, side: THREE.DoubleSide, specular: 0x1c1414, shininess: 40 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uEyes = { value: F.eyes.clone() }; sh.uniforms.uMouth = { value: new THREE.Vector4(0, 0, 0, 0) };
    sh.vertexShader = 'varying vec3 vSoak;\n' + FACE_VERT + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSoak = position;\n' + FACE_VERT_MAIN);
    sh.fragmentShader = 'varying vec3 vSoak;\nfloat soakWet = 0.0;\n' + NOISE_GLSL + FACE_FRAG + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
vec4 tx = texture2D(map, vMapUv); diffuseColor.rgb *= tx.rgb; vec3 fq = vSoak + 50.0; float f2 = sN(fq * 110.0), f3 = sN(fq * 330.0), f1 = sN(fq * 38.0), ed = vHurt.z + 0.22 * (0.6 * f1 + 0.4 * f2 - 0.5);
if (ed > 0.86 || mouthGap(vMapUv, f2) < 0.0 || eyeGap(vMapUv, EYE_L, f2) < -0.25 || eyeGap(vMapUv, EYE_R, f2) < -0.25) discard;
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.34, 0.42), clamp(vHurt.x * (0.5 + f1), 0.0, 1.0));
float bl = max(smoothstep(0.55, 0.80, ed), smoothstep(0.46, 0.60, 0.5 * f1 + 0.35 * f2 + 0.3 * vHurt.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.090, 0.0018, 0.003) * (0.7 + 0.6 * f3), bl * 0.9); soakWet = 0.08 + 0.4 * bl;
if (!gl_FrontFacing) { diffuseColor.rgb = mix(vec3(0.10, 0.003, 0.005), vec3(0.40, 0.060, 0.045), smoothstep(0.3, 0.7, 0.6 * f2 + 0.4 * f3)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.24, 0.07), smoothstep(0.66, 0.74, sN(fq * 70.0 + 3.0)) * 0.7); soakWet = 0.35; }`)
      .replace('#include <opaque_fragment>', SHEEN('soakWet', '100.0') + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'facemask';
  return m;
}
let eyeShape = null, eyeN = 0;   // (short, middling or long, never the same twice running)
// an eye that's out, hanging on its nerve. The nerve starts at the origin and runs down.
function eyeGeo() {
  eyeShape = null; const L = [0.45, 1.0, 1.6][(eyeN = (eyeN + 1 + (Math.random() < 0.5 ? 1 : 0)) % 3)] * rnd(0.88, 1.12), wx = rnd(-0.010, 0.010), wz = rnd(-0.007, 0.009), thick = rnd(0.0021, 0.0034), turn = rnd(-1.3, 1.3), tilt = rnd(-0.5, 0.9);   // how long the nerve is, how it twists, which way it's looking
  const g = eyeball(0.0168, 18, 18), pos = [], col = []; g.rotateX(tilt); g.rotateY(turn); const P = g.attributes.position, C = g.attributes.color, put = (x, y, z, k) => { pos.push(x, y, z); col.push(...k); };
  for (const i of g.index.array) put(P.getX(i), P.getY(i) - 0.008 - 0.044 * L, P.getZ(i) + 0.004, [C.getX(i), C.getY(i), C.getZ(i)]);
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, 0.003, -0.030), new V3(0, 0.001, 0.003), new V3(0.003 + wx, -0.016 * L, 0.013 + wz), new V3(0.001 - wx * 0.8, -0.034 * L, 0.006 - wz * 0.5), new V3(0, -0.042 * L, -0.002)]), 12, thick, 6), T = tube.attributes.position;
  for (const i of tube.index.array) put(T.getX(i), T.getY(i), T.getZ(i), [0.30, 0.055, 0.045]);
  eyeShape = new THREE.BufferGeometry(); eyeShape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eyeShape.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); eyeShape.computeVertexNormals();
  const N = eyeShape.attributes.normal.array; for (let i = 0; i < g.index.count; i++) { a.set(pos[i * 3], pos[i * 3 + 1] + 0.008 + 0.044 * L, pos[i * 3 + 2] - 0.004).normalize(); N[i * 3] = a.x; N[i * 3 + 1] = a.y; N[i * 3 + 2] = a.z; }
  return eyeShape;
}

// ---------------------------------------------------------------- the parts of a head
// where, how big a patch it opens into, how tough it is, and whether there's a brain behind it
const PARTS = {
  nose: [0, -0.010, 0.112, 0.021, 0.75, 0], mouth: [0, -0.062, 0.096, 0.023, 0.8, 0], chin: [0, -0.094, 0.064, 0.025, 1, 0],
  cheekL: [-0.062, -0.024, 0.093, 0.029, 0.9, 0], cheekR: [0.062, -0.024, 0.093, 0.029, 0.9, 0], jawL: [-0.074, -0.066, 0.056, 0.028, 1, 0], jawR: [0.074, -0.066, 0.056, 0.028, 1, 0],
  eyeL: [-0.041, 0.017, 0.106, 0.022, 1, 0], eyeR: [0.041, 0.017, 0.106, 0.022, 1, 0], browL: [-0.036, 0.052, 0.096, 0.026, 0.95, 1], browR: [0.036, 0.052, 0.096, 0.026, 0.95, 1],
  top: [0, 0.096, 0.063, 0.036, 1.25, 1], crown: [0, 0.112, -0.026, 0.040, 1.3, 1], sideL: [-0.106, 0.040, 0.012, 0.034, 1.1, 1], sideR: [0.106, 0.040, 0.012, 0.034, 1.1, 1],
  back: [0, 0.040, -0.107, 0.042, 1.35, 1], nape: [0, -0.040, -0.107, 0.034, 1.35, 0],
};
const FRONT = ['nose', 'mouth', 'chin', 'cheekL', 'cheekR', 'jawL', 'jawR', 'eyeL', 'eyeR', 'browL', 'browR'];
// how much each stage takes (a good hard punch, square on, is 1): split, torn open, down to the bone, bone broken
// [v64] how much of the front has to be torn open, and how much down to the bone, before the face comes off (by gore level)
// [v64] or, the way a beating really goes (mostly on one spot): this much damage to the front all told, with somewhere down to the bone
// [v65] easier again (Atlas: "make the face smashing easier"): the total, with one spot split open (not down to the bone)
export const OFF_AT = [[99, 99, 1e9], [99, 99, 1e9], [9, 5, 11], [7, 2, 10]];
const STAGE = [2.2, 4.3, 7.0, 10.5], LEVELS = [[0.5, 0], [0.7, 1], [1, 4], [1.45, 4]];   // what each gore setting does to that, and how far it's let go
const G3 = (o, n, k) => new THREE.BufferAttribute(o, n).setUsage(k ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage);

export class Face {
  // d: whose. parts: the nose and ears as they're modelled
  constructor(d, parts) {
    if (!REST) build(parts.nose, parts.ears);
    this.d = d; this.head = d.headMesh; this.soak = d.soaks.get(d.headMesh);
    const N = REST.N, I = REST.inner;
    this.black = new Float32Array(N); this.tear = new Float32Array(N); this.meat = new Float32Array(N); this.lump = new Float32Array(N);   // bruised, skin torn, muscle gone, and how far it's swollen or sunk
    this.hurt = {}; this.stage = {}; for (const k in PARTS) { this.hurt[k] = 0; this.stage[k] = 0; } this.tough = Object.fromEntries(Object.keys(PARTS).map(k => [k, PARTS[k][4] * rnd(0.8, 1.25)]));
    this.teeth = new Float32Array(24); this.eyes = new THREE.Vector4(0, 0, 0, 0); this.mouth = new THREE.Vector4(0, 0, 0, 0);
    this.patches = []; this.holes = []; this.bend = 0; this.jaw = 0; this.jawTo = 0; this.off = false; this.hangs = []; this.far = false; this.own = [];

    const g = this.geo = new THREE.BufferGeometry(); this.own.push(g);
    this.hurtA = G3(new Float32Array(N * 3), 3, true);
    g.setAttribute('position', G3(REST.pos.slice(), 3, true)); g.setAttribute('normal', G3(REST.aNormal.array.slice(), 3, true)); g.setAttribute('uv', REST.aUv); g.setAttribute('aTint', REST.aTint); g.setAttribute('aHurt', this.hurtA); g.setAttribute('aBone', REST.aBone);
    g.setIndex(REST.index); g.setDrawRange(0, REST.near_n); g.boundingSphere = new THREE.Sphere(new V3(), 0.2);
    this.head.geometry = g; this.before = [d.faceMesh.geometry, d.faceMesh.children[0].geometry]; d.faceMesh.geometry = NONE; d.faceMesh.children[0].geometry = NONE;
    this.soak.face = this; for (const m of new Set(this.soak.mats)) this.soak.attach(m, m.defines?.BURN_KIND ?? 0); this.soak.mats = [...new Set(this.soak.mats)];
    if (d.headOpen) for (const i of [0, 1]) d.headOpen.group.children[i].geometry = g;

    // hair and beard come away with whatever they're growing out of
    const hair = d.hairMesh, P = hair?.geometry.attributes.position;
    if (P) {
      const h = this.hair = new THREE.BufferGeometry(), old = hair.geometry; this.own.push(h); for (const k in old.attributes) h.setAttribute(k, old.attributes[k]); h.setIndex(old.index); h.userData = old.userData; hair.geometry = h;
      this.hairNear = new Uint16Array(P.count); for (let i = 0; i < P.count; i++) this.hairNear[i] = gridAt(REST.U, REST.T, P.getX(i), P.getY(i), P.getZ(i));
      h.setAttribute('aHurt', G3(new Float32Array(P.count * 3), 3, true)); h.setAttribute('aTint', G3(new Float32Array(P.count), 1));
    }
    const G = this.group = new THREE.Group(); this.head.add(G); G.visible = false;
    this.meatMat = meatMat(this); const m = new THREE.Mesh(g, this.meatMat); m.scale.setScalar(0.957);
    const ig = this.ig = new THREE.BufferGeometry(); this.own.push(ig); ig.setAttribute('position', G3(I.pos.slice(), 3, true)); ig.setAttribute('normal', I.aNormal); ig.setAttribute('color', I.aCol); ig.setAttribute('aWet', G3(new Float32Array(I.N * 2).fill(0.25), 2, true)); ig.setIndex(I.aIdx); ig.boundingSphere = g.boundingSphere;
    this.inner = new THREE.Mesh(ig, innerMat()); this.rags = new THREE.Mesh(new THREE.BufferGeometry(), tornMat); this.rags.visible = false; G.add(m, this.inner, this.rags);
  }

  // One blow. at: where on the head (any point, head space), dir: which way it was going (unit), force: 1 is a good hard
  // punch, w: how wide what hit it is, level: the gore setting, 0 bruises only .. 3 all of it. Returns what gave way:
  // { steps: [{ part, stage, at }], teeth, eye, off, smashed }
  hit(at, dir, force, w, level) {
    const F = { steps: [], teeth: 0, eye: null, off: false, smashed: false }, [gain, most] = LEVELS[level], f = Math.min(4, force), G = REST.pos;
    const n = a.copy(at).normalize().multiplyScalar(0.75).addScaledVector(dir, -0.55).normalize(), X = n.x * R, Y = n.y * R, Z = n.z * R, wide = w + 0.014, w2 = wide * wide;
    const tight = w < 0.03 ? 1.35 : 1;
    for (let i = 0; i < REST.skinN; i++) {
      const k = i * 3, d2 = (G[k] - X) ** 2 + (G[k + 1] - Y) ** 2 + (G[k + 2] - Z) ** 2; if (d2 > w2 * 8) continue;
      const e = Math.exp(-d2 / w2), e2 = Math.exp(-d2 / (w2 * 1.05));
      this.black[i] = Math.min(1.5, this.black[i] + 0.26 * f * e2);
      this.lump[i] = Math.min(0.0030, this.lump[i] + 0.0007 * f * e2 * Math.max(0.2, n.z));              // it only ever swells a little
      if (level > 0) this.tear[i] = Math.max(this.tear[i], Math.min(0.20, this.tear[i] + 0.035 * f * tight * e));   // scraped
    }
    for (const name in PARTS) {
      const B = PARTS[name], d2 = (B[0] - X) ** 2 + (B[1] - Y) ** 2 + (B[2] - Z) ** 2, e = Math.exp(-d2 / ((B[3] + w * 0.45) ** 2)); if (e < 0.08) continue;
      this.hurt[name] += f * e * gain * tight;
      if (name[0] === 'e') { const s = name === 'eyeL' ? 0 : 1; if (!this.eyes.getComponent(2 + s)) this.eyes.setComponent(s, Math.min(1, this.eyes.getComponent(s) + 0.2 * f * e)); }
      if (name === 'mouth') { this.mouth.y = Math.min(0.55, this.mouth.y + 0.14 * f * e); }
      if (name === 'nose') this.bend = Math.max(-0.16, Math.min(0.16, this.bend + (dir.x * 0.07 + rnd(-0.02, 0.02)) * f * e));
      if ((name === 'mouth' || name.startsWith('jaw') || name === 'chin') && this.hurt[name] > 1.6 && level > 0) F.teeth += this._teethOut(X, f * e * (name === 'mouth' ? 1 : 0.4));
      // the steps
      const q = this.hurt[name] / this.tough[name]; let s = 0; while (s < 4 && q >= STAGE[s]) s++; s = Math.min(s, most);
      while (this.stage[name] < s) { const st = ++this.stage[name]; c.set(X, Y, Z).lerp(b.set(B[0], B[1], B[2]), 0.55).setLength(R); const did = this._step(name, st, c.clone(), dir); if (did) F.steps.push({ part: name, stage: st, at: c.clone() }); if (did === 'eye') F.eye = name === 'eyeL' ? 0 : 1; }
    }
    const open = FRONT.reduce((t, k) => t + (this.stage[k] >= 2 ? 1 : 0), 0), bare = FRONT.reduce((t, k) => t + (this.stage[k] >= 3 ? 1 : 0), 0);
    const [needO, needB, needSum] = OFF_AT[Math.min(level, 3)], sum = FRONT.reduce((t, k) => t + this.hurt[k] / this.tough[k], 0);
    if (!this.off && most > 3 && (open >= needO && bare >= needB || sum >= needSum && open >= 1)) F.off = true;   // [v64] easier (it took 40 to 80+ punches)
    if (this.holes.length >= 4 || this.holes.reduce((t, h) => t + h.r, 0) > 0.135) F.smashed = true;
    this.update();
    return F;
  }
  // One part of it gives way. stage: 1 split, 2 torn open, 3 down to the bone, 4 the bone's broken
  _step(name, stage, at, dir) {
    const B = PARTS[name], G = REST.pos, eye = name[0] === 'e', skull = B[5];
    if (stage === 1) { this._patch(at, B[3] * 0.85, (i, e) => { this.tear[i] = Math.max(this.tear[i], 0.52 * e); }); return true; }
    if (stage === 2) {
      const r = B[3] * rnd(0.72, 0.92); this._patch(at, r, (i, e, d) => { this.tear[i] = Math.max(this.tear[i], d < 1 ? 1.35 : 1.35 * Math.exp(-(((d - 1) * 2.1) ** 2))); });
      if (name === 'nose') this.noseGone = true;
      if (name === 'mouth') this.mouth.w = 1;
      this.patches.push({ at, r, kind: 1 });
      return true;
    }
    if (stage === 3) {
      const ph = rnd(0, 6);
      this._patch(at, B[3] * rnd(1.0, 1.15), (i, e, d) => { this.tear[i] = Math.max(this.tear[i], d < 1 ? 1.35 : 1.35 * Math.exp(-(((d - 1) * 2.1) ** 2))); const an = Math.atan2(G[i * 3 + 1] - at.y, G[i * 3] - at.x), q = d * (1 + 0.30 * Math.sin(an * 2 + ph) + 0.22 * Math.sin(an * 5 + ph * 2)); this.meat[i] = Math.max(this.meat[i], 1.25 * Math.exp(-((q / 0.82) ** 2))); });
      const p = this.patches.find(p => p.at.distanceTo(at) < B[3]); if (p) p.r = Math.max(p.r, B[3] * 1.02); else this.patches.push({ at, r: B[3], kind: 1 });
      if (eye) { const s = name === 'eyeL' ? 0 : 1; this._eyeOut(s, dir); return 'eye'; }
      if (name.startsWith('jaw') || name === 'chin') this.jawTo = Math.max(this.jawTo, 0.10);
      return true;
    }
    if (!skull) { if (name.startsWith('jaw') || name === 'chin') { this.jawTo = Math.max(this.jawTo, 0.34); this.roll = (name === 'jawL' ? 1 : name === 'jawR' ? -1 : 0) * 0.12; } return name.startsWith('jaw') || name === 'chin'; }
    // a hole in the skull
    const h = this.holes.find(h => h.at.distanceTo(at) < h.r + 0.014);
    if (h) { h.at.lerp(at, 0.35); h.r = Math.min(0.062, h.r + 0.012); } else this.holes.push({ at, r: B[3] * rnd(0.92, 1.1) });
    this._patch(at, B[3] * 1.15, (i, e, d) => { if (d < 1) { this.tear[i] = 1.4; this.meat[i] = 1.4; } });
    return true;
  }
  _patch(at, r, f) { const G = REST.pos; for (let i = 0; i < REST.skinN; i++) { const k = i * 3, d = Math.sqrt((G[k] - at.x) ** 2 + (G[k + 1] - at.y) ** 2 + (G[k + 2] - at.z) ** 2) / r; if (d < 2.6) f(i, Math.exp(-d * d), d); } }
  oddAt(i) { const W = COLS + 1; return (Math.floor((i % W) / 8) * 8 + Math.floor(i / W / 6)) % 64; }
  _teethOut(x, f) {
    let n = 0; const i0 = 5.5 + x / 0.034 * 4;
    for (let k = 0; k < 24; k++) { if (this.teeth[k]) continue; const d = Math.abs((k % 12) - i0); if (Math.random() < 0.20 * f * Math.exp(-((d / 2.6) ** 2))) { this.teeth[k] = Math.random() < 0.3 ? 0.5 : 1; if (++n >= 3) break; } }   // some only snap off
    return n;
  }
  _eyeOut(s, dir) {
    if (this.eyes.getComponent(2 + s)) return;
    this.eyes.setComponent(2 + s, 1); this.eyes.setComponent(s, 0);
    const g = eyeGeo(); this.own.push(g); const m = new THREE.Mesh(g, EYE_MAT); this.head.add(m); this.hangs.push({ m, s, ax: 0, az: 0, vx: -2, vz: (dir?.x ?? 0) * 4, cut: false });
  }
  // What's left of the face comes away. Returns the pieces to drop: [{ geo, mat, at, flat, from }], each about its own middle.
  takeOff() {
    const N = REST.skinN, P = this.geo.attributes.position.array, out = [], mat = maskMat(this); this.mat = mat;
    const lean = rnd(-0.018, 0.018), cutY = rnd(0.39, 0.46), zone = (u, v) => v < cutY + 0.9 * (u - 0.25) * Math.sign(lean) ? 2 : u < 0.25 + lean + (v - 0.5) * 0.12 ? 0 : 1;   // left side, right side, forehead
    for (let z = 0; z < 3; z++) {
      const idx = []; for (let t = 0; t < REST.front.length; t += 3) { const i = REST.front[t]; if (zone(REST.uv[i * 2], 1 - REST.uv[i * 2 + 1]) === z) idx.push(REST.front[t], REST.front[t + 1], REST.front[t + 2]); }
      const used = [...new Set(idx)], at = new V3(); let left = 0; for (const i of used) { at.x += P[i * 3]; at.y += P[i * 3 + 1]; at.z += P[i * 3 + 2]; if (this.tear[i] < 0.9) left++; } at.multiplyScalar(1 / used.length);
      if (left < used.length * 0.12) continue;   // there's nothing left of that bit
      const map = new Map(used.map((i, k) => [i, k])), M = used.length, pos = new Float32Array(M * 3), H = new Float32Array(M * 3), flat = new Float32Array(M * 3), uv = new Float32Array(M * 2), edge = new Map();
      for (let t = 0; t < idx.length; t += 3) for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) { const A = idx[t + p], C = idx[t + q], k = A < C ? A * 65536 + C : C * 65536 + A; edge.set(k, (edge.get(k) ?? 0) + 1); }
      const rim = new Set(); for (const [k, c2] of edge) if (c2 === 1) { rim.add(Math.floor(k / 65536)); rim.add(k % 65536); }
      let su = 0, sv = 0; for (const i of used) { su += REST.uv[i * 2]; sv += 1 - REST.uv[i * 2 + 1]; } su /= M; sv /= M;
      for (const [i, k] of map) {
        const u = REST.uv[i * 2], v = 1 - REST.uv[i * 2 + 1];
        pos[k * 3] = P[i * 3] - at.x; pos[k * 3 + 1] = P[i * 3 + 1] - at.y; pos[k * 3 + 2] = P[i * 3 + 2] - at.z; uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
        H[k * 3] = this.black[i]; H[k * 3 + 1] = this.tear[i]; H[k * 3 + 2] = Math.max(rim.has(i) ? 1 : 0.2, this.tear[i] > 0.9 ? 1 : 0);
        flat[k * 3] = (u - su) * TAU * R * Math.sin(v * Math.PI) ** 0.5 * 0.95 + 0.005 * Math.sin(v * 31 + z); flat[k * 3 + 1] = (sv - v) * Math.PI * R; flat[k * 3 + 2] = 0.007 + 0.006 * Math.sin(u * 70 + v * 22 + z * 2) * Math.sin(v * 37);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', G3(pos, 3, true)); g.setAttribute('aHurt', G3(H, 3)); g.setAttribute('uv', G3(uv, 2)); g.setAttribute('aTint', G3(new Float32Array(M), 1)); g.setIndex(idx.map(i => map.get(i))); g.computeVertexNormals();
      out.push({ geo: g, mat, at, flat, from: pos.slice(), k: 0 });
    }
    // and what that leaves on the skull: scraps of muscle, the jaw hanging a little
    const odd = Array.from({ length: 64 }, Math.random);
    for (let i = 0; i < N; i++) {
      const u = REST.uv[i * 2], v = 1 - REST.uv[i * 2 + 1], e = Math.hypot((u - 0.25) / 0.185, v < 0.53 ? (0.53 - v) / 0.29 : (v - 0.53) / 0.31), k = 1 - sm(0.90, 1.02, e);
      this.tear[i] = Math.max(this.tear[i], 1.4 * k); if (k <= 0) continue;
      const x = Math.abs(REST.pos[i * 3]), y = REST.pos[i * 3 + 1], z = REST.pos[i * 3 + 2], at2 = (X, Y, w) => Math.exp(-((x - X) ** 2 + (y - Y) ** 2) / (w * w));
      const bare = Math.min(1, 1.15 * at2(0.028, 0.062, 0.030) + 1.0 * at2(0, 0.058, 0.026) + 1.25 * at2(0, -0.014, 0.024) + 1.1 * at2(0.058, -0.012, 0.018) + 1.2 * at2(0.034, 0.016, 0.020) + 1.15 * at2(0.0, -0.060, 0.034) + 0.8 * at2(0.0, -0.100, 0.034)) * (z > 0 ? 1 : 0);
      this.meat[i] = Math.max(this.meat[i], k * (0.40 + 0.80 * bare + (odd[this.oddAt(i)] - 0.5) * 0.30));
    }
    for (const s of [0, 1]) this.eyes.setComponent(s, 0);
    this.off = this.noseGone = true; this.mouth.w = this.mouth.z = 1; this.jawTo = Math.max(this.jawTo, 0.16); this.patches = this.patches.filter(p => p.at.z < 0.02); this.update();
    const hm = this.d.hairMesh?.material; if (hm && hm.side !== THREE.DoubleSide) { hm.side = THREE.DoubleSide; hm.needsUpdate = true; }   // (you can see up under what's left of the scalp now)
    return out;
  }
  // everything worked out afresh. Only after a blow.
  update() {
    const g = this.geo, P = g.attributes.position.array, H = this.hurtA.array, G = REST.pos;
    let raw = 0;
    for (let i = 0; i < REST.N; i++) {
      const k = i * 3, j = REST.near[i], part = REST.part[i], l = this.lump[j], out = part === 1 ? Math.max(0, G[k + 2] - 0.104) : 0;
      P[k] = G[k] * (1 + l / R) + this.bend * out; P[k + 1] = G[k + 1] * (1 + l / R); P[k + 2] = G[k + 2] * (1 + l / R);
      const nose = part === 1 && this.noseGone;
      H[k] = this.black[j]; H[k + 1] = nose ? 3 : this.tear[j]; H[k + 2] = nose ? 3 : this.meat[j]; if (H[k + 1] > raw) raw = H[k + 1];
    }
    this._normals(); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = this.hurtA.needsUpdate = true; this.raw = raw;
    this.open = raw > 0.25 || this.mouth.w > 0 || this.eyes.z + this.eyes.w > 0; this.group.visible = this.open && !this.hidden;
    if (this.open) { this._inside(); this._rags(); }
    if (this.hair) { const A = this.hair.attributes.aHurt, HH = A.array; for (let i = 0; i < this.hairNear.length; i++) HH[i * 3 + 1] = this.tear[this.hairNear[i]]; A.needsUpdate = true; }
  }
  // (the ball's normals only: it barely moves, so the nose and ears keep theirs)
  _normals() {
    const P = this.geo.attributes.position.array, N = this.geo.attributes.normal.array, W = COLS + 1;
    for (let j = 1; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const o = (j * W + i) * 3, r = (j * W + i + 1) * 3, l = (j * W + (i ? i - 1 : COLS - 1)) * 3, u = ((j - 1) * W + i) * 3, d = ((j + 1) * W + i) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, q = 1 / (Math.hypot(x, y, z) || 1); N[o] = x * q; N[o + 1] = y * q; N[o + 2] = z * q;
      if (i === 0) { const s = (j * W + COLS) * 3; N[s] = N[o]; N[s + 1] = N[o + 1]; N[s + 2] = N[o + 2]; }
    }
  }
  // the skull: teeth gone, jaw hanging, holes in it
  _inside() {
    const I = REST.inner, P = this.ig.attributes.position.array, W = this.ig.attributes.aWet.array, cs = Math.cos(this.jaw), sn = Math.sin(this.jaw), hy = -0.022, hz = 0.004, roll = (this.roll ?? 0) * Math.min(1, this.jaw * 4);
    for (let i = 0; i < I.N; i++) {
      const k = i * 3, kind = I.kind[i], x0 = I.pos[k], y0 = I.pos[k + 1], z0 = I.pos[k + 2]; let x = x0, y = y0, z = z0;
      if (kind === 2 || kind === 3) { const w = kind === 3 ? 0.85 : 1, yy = y - hy, zz = z - hz; y += (yy * cs - zz * sn + hy - y) * w - roll * x0; z += (yy * sn + zz * cs + hz - z) * w; x += roll * 0.05; }
      const t = I.tooth[i]; if (t >= 0 && this.teeth[t] > 0) { if (this.teeth[t] >= 1) { x = y = 0; z = 0.03; } else { const gum = t < 12 ? -0.0490 : -0.0745; y += (gum - y0) * 0.6; } }
      if ((kind === 4 && this.eyes.z) || (kind === 5 && this.eyes.w)) { x = y = 0; z = 0.03; }
      if (!this.off && (kind === 2 || kind === 3)) { const l = Math.hypot(x, y, z); if (l > 0.1035) { const q = 0.1035 / l; x *= q; y *= q; z *= q; } }
      P[k] = x; P[k + 1] = y; P[k + 2] = z;
      // how bloody, and how far from the nearest hole (above 0: gone)
      let gone = -1; if (kind === 0 || kind === 7) for (const h of this.holes) { const l = Math.hypot(x0, y0, z0) || 1, d = Math.hypot(x0 / l * R - h.at.x, y0 / l * R - h.at.y, z0 / l * R - h.at.z); gone = Math.max(gone, (h.r - d) / 0.03); }
      W[i * 2] = kind === 4 || kind === 5 ? 0.12 : kind === 6 ? 0.55 : Math.min(0.95, 0.30 + (gone > -0.9 ? 0.55 * (1 + gone) : 0)); W[i * 2 + 1] = kind === 6 ? -2 : kind === 4 || kind === 5 ? -3 : Math.max(-1, Math.min(1, gone));
    }
    this.ig.attributes.position.needsUpdate = this.ig.attributes.aWet.needsUpdate = true;
  }
  // tongues of skin round a patch, following the curve of the head
  _flap(p, skin) {
    const o = p.at.clone().normalize(), x = new V3(0, 1, 0).cross(o); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = new V3().crossVectors(o, x);
    return flaps((u, v, at, n) => { n.copy(o).multiplyScalar(R).addScaledVector(x, u).addScaledVector(y, v).normalize(); at.copy(n).multiplyScalar(R * 1.004); }, p.r * 0.97, p.r * 0.97, skin, 0.82, () => 1, 0.30);
  }
  // the torn edges: skin folded back round each patch, splinters round each hole, all one shape
  _rags() {
    const pos = [], col = [], nor = [], skin = this.d.skin, hair = this.d.hair;
    for (const p of this.patches) p.g ??= this._flap(p, skin);
    for (const h of this.holes) if (h.g0 !== h.r) { h.g?.dispose(); h.g = scalpFlaps(0.0985, b.copy(h.at), h.r * 1.10, skin, 2); h.g0 = h.r; }
    const put = (o, skinny) => {
      const P = o.g.attributes.position.array, C = o.g.attributes.color.array, M = o.g.attributes.normal.array;
      for (let t = 0; t < P.length; t += 9) {
        c.set(P[t] + P[t + 3] + P[t + 6], P[t + 1] + P[t + 4] + P[t + 7], P[t + 2] + P[t + 5] + P[t + 8]).setLength(R);
        // nothing hangs over somewhere that's been torn away since
        let over = skinny && this.off && c.z > 0.035 && c.y > -0.095 && c.y < 0.088; for (const q of skinny ? this.patches : this.holes) if (q !== o && c.distanceTo(q.at) < q.r * 0.96) over = true;
        if (over) continue;
        for (let i = 0; i < 9; i++) { pos.push(P[t + i]); col.push(C[t + i]); nor.push(M[t + i]); }
      }
    };
    for (const p of this.patches) put(p, true); for (const h of this.holes) put(h, false); void hair;
    this.rags.geometry.dispose(); const g = this.rags.geometry = new THREE.BufferGeometry(); this.rags.visible = pos.length > 0; if (!pos.length) return;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.boundingSphere = this.geo.boundingSphere;
  }
  // every frame. h: seconds, eye: where the player's looking from
  tick(h, eye) {
    const d2 = eye ? eye.distanceToSquared(this.head.position) : 0, far = d2 > (this.far ? 9 : 12.5);
    if (far !== this.far) { this.far = far; this.geo.setDrawRange(far ? REST.near_n : 0, far ? REST.farN : REST.near_n); }
    const hide = !!this.shut || d2 > 140; if (hide !== !!this.hidden) { this.hidden = hide; this.group.visible = !!this.open && !hide; }
    if (this.jaw < this.jawTo - 0.003) { this.jaw += (this.jawTo - this.jaw) * Math.min(1, h * 9); this.tick_ = (this.tick_ ?? 0) + 1; if (this.tick_ % 2 && !this.hidden) this._inside(); }
    for (const k of this.hangs) {
      // swings about the socket; down is wherever down is
      k.m.visible = !this.hidden; if (this.hidden) continue;
      q0.copy(this.head.quaternion).invert(); c.set(0, -1, 0).applyQuaternion(q0); const tx = Math.atan2(-c.z, -c.y), tz = Math.atan2(c.x, -c.y), aw = h * 60;
      k.vx += (tx - k.ax) * 60 * h; k.vz += (tz - k.az) * 60 * h; k.vx *= 0.94 ** aw; k.vz *= 0.94 ** aw; k.ax = Math.max(-1.7, Math.min(0.35, k.ax + k.vx * h)); k.az = Math.max(-1.5, Math.min(1.5, k.az + k.vz * h));
      k.m.position.set(k.s ? 0.0385 : -0.0385, 0.0115, 0.0985); k.m.rotation.set(k.ax, 0, k.az);
    }
  }
  finish() { this.jaw = this.jawTo; if (this.open) this._inside(); }
  // which of the remembered points is nearest
  near(p) { return gridAt(REST.U, REST.T, p.x, p.y, p.z); }
  // back to the ball it was made from (bruises and all), for anything that's about to cut it up
  plain() { this.hide(); const f = this.d.faceMesh; if (f.geometry === NONE) { f.geometry = this.before[0]; f.children[0].geometry = this.before[1]; } if (this.head.geometry === this.geo) this.head.geometry = PLAINHEAD; }
  hide() { this.shut = this.hidden = true; this.group.visible = false; for (const k of this.hangs) k.m.visible = false; }
  dispose() { for (const g of this.own) g.dispose(); this.rags.geometry.dispose(); for (const o of [...this.patches, ...this.holes]) o.g?.dispose(); this.meatMat.dispose(); this.mat?.dispose(); this.group.removeFromParent(); for (const k of this.hangs) k.m.removeFromParent(); }
}
// a piece of face on its way to the floor: it goes limp and lies flat. Returns false once there's no more to do.
export function limp(o, h) {
  if (o.k >= 1) return false;
  o.k = Math.min(1, o.k + h * 2.2); const P = o.geo.attributes.position, A = P.array, k = o.k * o.k * (3 - 2 * o.k);
  for (let i = 0; i < A.length; i++) A[i] = o.from[i] + (o.flat[i] - o.from[i]) * k;
  P.needsUpdate = true; o.geo.computeVertexNormals(); return true;
}
const PLAINHEAD = new THREE.SphereGeometry(R, 34, 26);
const NONE = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) NONE.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3));
const EYE_MAT = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xb0a0a0, shininess: 110 });
Soak.faceGlsl = { vert: FACE_VERT, main: FACE_VERT_MAIN, frag: FACE_FRAG, map: FACE_MAP, skin: FACE_SKIN, hair: FACE_HAIR };
