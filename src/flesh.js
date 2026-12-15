// What a beating does to everything below the head. The same steps as the face (see face.js), anywhere on a body:
//   1 bruised and split   2 torn open in flaps, red muscle under it   3 the muscle gone, down to the bone
//   4 the bone breaks, or there's a hole right through   5 smashed open
// Every part that's been hurt keeps a small picture of how torn it is at each height and each way round (like a label
// peeled off a tin), and its materials leave the torn places out. So wounds that meet join up, and nothing about the
// part's own shape changes. What's underneath is one mesh, made the first time that part opens. Nothing runs between blows.
import * as THREE from '../vendor/three.module.js';
import { tornMat, SHEEN, NOISE_GLSL, HOLE_GLSL, Soak, longBone, vertebraGeos } from './insides.js?v=64';
import { later } from './blood.js?v=64';

const V3 = THREE.Vector3, NU = 64, NV = 64, N = NU * NV, TAU = Math.PI * 2, TOP = 1.6;
const a = new V3(), b = new V3(), c = new V3(), n0 = new V3(), n1 = new V3(), q0 = new THREE.Quaternion();
const rnd = (lo, hi) => lo + (hi - lo) * Math.random(), sm = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- where the surface is
// how far out a shape goes at each height and each way round its own y axis
const kept = new WeakMap(), keep = (geo, k, make) => { let m = kept.get(geo); if (!m) { kept.set(geo, m = new Map()); geo.addEventListener('dispose', () => { for (const g of m.values()) if (g?.isBufferGeometry) g.dispose(); }); }   /* [mem] what was made from a shape goes when it does */ if (!m.has(k)) m.set(k, make()); return m.get(k); }, also = extra => extra.map(e => e[0].uuid + e[1].toFixed(3)).join();
const table = (geo, extra) => keep(geo, 'T' + also(extra), () => makeTable(geo, extra));
function makeTable(geo, extra) {
  const list = [[geo, 0, 1], ...extra]; let y0 = 9, y1 = -9;
  for (const [g, y, s] of list) { g.computeBoundingBox(); y0 = Math.min(y0, g.boundingBox.min.y * s + y); y1 = Math.max(y1, g.boundingBox.max.y * s + y); }
  const H = y1 - y0, rad = new Float32Array(N), P = new Float32Array(N * 3), A = new V3(), B = new V3(), C = new V3(), E = [A, B, C];
  for (const [g, y, s] of list) {
    const p = g.attributes.position, I = g.index, n = I ? I.count : p.count;
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) { E[k].fromBufferAttribute(p, I ? I.getX(t + k) : t + k).multiplyScalar(s); E[k].y += y; }
      const lo = Math.min(A.y, B.y, C.y), hi = Math.max(A.y, B.y, C.y), j0 = Math.max(0, Math.ceil((lo - y0) / H * NV - 0.5)), j1 = Math.min(NV - 1, Math.floor((hi - y0) / H * NV - 0.5));
      for (let j = j0; j <= j1; j++) {
        const yy = y0 + (j + 0.5) / NV * H, x = [], z = [];
        for (let k = 0; k < 3; k++) { const U = E[k], W = E[(k + 1) % 3]; if ((U.y <= yy) !== (W.y <= yy)) { const f = (yy - U.y) / (W.y - U.y); x.push(U.x + (W.x - U.x) * f); z.push(U.z + (W.z - U.z) * f); } }
        if (x.length < 2) continue;
        let a0 = Math.atan2(x[0], z[0]), a1 = Math.atan2(x[1], z[1]); if (a1 - a0 > Math.PI) a1 -= TAU; else if (a0 - a1 > Math.PI) a1 += TAU;
        const l = Math.min(a0, a1), h = Math.max(a0, a1), i0 = Math.ceil((l / TAU + 0.5) * NU - 0.5), i1 = Math.floor((h / TAU + 0.5) * NU - 0.5);
        for (let i = i0; i <= i1; i++) {
          const an = ((i + 0.5) / NU - 0.5) * TAU, sx = Math.sin(an), cz = Math.cos(an), dx = x[1] - x[0], dz = z[1] - z[0], den = dx * cz - dz * sx; if (Math.abs(den) < 1e-9) continue;
          const f = Math.max(0, Math.min(1, (z[0] * sx - x[0] * cz) / den)), r = (x[0] + dx * f) * sx + (z[0] + dz * f) * cz, o = j * NU + ((i % NU) + NU) % NU; if (r > rad[o]) rad[o] = r;
        }
      }
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {   // gaps: whatever's beside them
    const o = j * NU + i; if (rad[o] <= 0) rad[o] = Math.max(rad[j * NU + (i + 1) % NU], rad[j * NU + (i + NU - 1) % NU], 0.004);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const o = j * NU + i, an = ((i + 0.5) / NU - 0.5) * TAU; P[o * 3] = Math.sin(an) * rad[o]; P[o * 3 + 1] = y0 + (j + 0.5) / NV * H; P[o * 3 + 2] = Math.cos(an) * rad[o]; }
  return { y0, H, rad, P };
}

// ---------------------------------------------------------------- what's underneath: one mesh for each kind of part
// aK: 0 the muscle just under the skin, 1 deeper muscle, 2 bone, cord and pipe (coloured at the corners)
const BONE = [0.50, 0.34, 0.215], CORD = [0.30, 0.115, 0.085], RED = [0.30, 0.012, 0.014], BLUE = [0.075, 0.018, 0.040], GRISTLE = [0.50, 0.30, 0.25];
const under = (mesh, kind, name, len, r, s, extra) => keep(mesh.geometry, 'U' + kind + name.slice(1) + also(extra), () => makeUnder(mesh, kind, name, len, r, s, extra));
function makeUnder(mesh, kind, name, len, r, s, extra) {
  const pos = [], nor = [], col = [], K = [], idx = [];
  const add = (g, k, color, f) => {
    const P = g.attributes.position, M = g.attributes.normal, base = pos.length / 3, ix = g.index ? g.index.array : null;
    for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i); n0.fromBufferAttribute(M, i); if (f) f(a, n0); pos.push(a.x, a.y, a.z); nor.push(n0.x, n0.y, n0.z); col.push(...color); K.push(k); }
    if (ix) for (const i of ix) idx.push(base + i); else for (let i = 0; i < P.count; i++) idx.push(base + i);
  };
  const tube = (pts, rr, color, seg = 8, sides = 6) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), seg, rr, sides), 2, color);
  add(mesh.geometry, 0, [1, 1, 1], (p, n) => p.addScaledVector(n, kind === 'trunk' ? -0.0065 : -0.0040 * s));
  if (kind !== 'trunk') add(mesh.geometry, 1, [1, 1, 1], p => { p.x *= 0.72; p.z *= 0.72; });
  for (const [g, y, gs, k] of extra) {   // a hand or a foot: muscle under the skin, and its small bones under that
    const deep = k === 'foot' ? [0.005, 0.011] : [0.0013, 0.0034];
    add(g, 0, [1, 1, 1], (p, n) => { p.addScaledVector(n, -deep[0]).multiplyScalar(gs); p.y += y; });
    if (k === 'foot') add(g, 2, BONE, (p, n) => { p.addScaledVector(n, -deep[1]).multiplyScalar(gs); p.y += y; });
    else {
      const m = name[0] === 'l' ? -1 : 1, at = p => p.multiplyScalar(gs).setY(p.y + y), bone = (A, B, r0, r1) => { const A1 = new V3(...A), B1 = new V3(...B), d = B1.clone().sub(A1), L = d.length(), c1 = new THREE.CylinderGeometry(r1, r0, L, 7, 4), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), M = A1.clone().add(B1).multiplyScalar(0.5); { const P = c1.attributes.position; for (let i = 0; i < P.count; i++) { const t = Math.abs(P.getY(i) / L * 2), w = 0.72 + 0.55 * t * t; P.setX(i, P.getX(i) * w); P.setZ(i, P.getZ(i) * w); } } add(c1, 2, BONE, (p, n) => { at(p.applyQuaternion(q).add(M)); n.applyQuaternion(q); }); for (const E of [A1, B1]) add(new THREE.SphereGeometry(r0 * 1.22, 7, 5), 2, GRISTLE, p => at(p.add(E))); };
      for (const [z, l] of [[-0.026, 0.044], [-0.009, 0.049], [0.008, 0.046], [0.024, 0.038]]) { const K = [m * 0.001, 0.092, z], J = [m * -0.010, 0.095 + l * 0.46, z], T = [m * -0.022, 0.095 + l * 0.82, z]; bone([0, 0.006, z * 0.42], K, 0.0044, 0.0048); bone(K, J, 0.0042, 0.0036); bone(J, T, 0.0036, 0.0030); }
      bone([m * -0.002, 0.010, -0.020], [m * -0.009, 0.034, -0.037], 0.0050, 0.0046); bone([m * -0.009, 0.034, -0.037], [m * -0.016, 0.062, -0.054], 0.0044, 0.0036);
      for (const [x, yy, z, r0] of [[0, 0.004, -0.012, 0.0085], [0, 0.002, 0.004, 0.0090], [0, 0.006, 0.016, 0.0075]]) add(new THREE.SphereGeometry(r0, 7, 5), 2, BONE, p => at(p.set(p.x * 0.8 + x, p.y + yy, p.z + z)));
    }
  }
  const move = (x, y, z, k = 1) => p => { p.x = p.x * k + x; p.y += y; p.z = p.z * k + z; };
  if (kind === 'limb') {
    const leg = /Thigh|Shin/.test(name);
    if (/Thigh|Upper/.test(name)) add(longBone((leg ? 0.0215 : 0.0165) * s, len), 2, BONE);
    else if (leg) { add(longBone(0.0195 * s, len), 2, BONE, move(-0.004 * s, 0, 0)); add(longBone(0.0085 * s, len), 2, BONE, move(0.021 * s, 0, -0.006 * s)); }
    else { add(longBone(0.0110 * s, len), 2, BONE, move(-0.0115 * s, 0, 0)); add(longBone(0.0095 * s, len), 2, BONE, move(0.0115 * s, 0, 0.002 * s)); }
    const h = len / 2, R = r * 0.62;
    for (const [an, w] of [[0.6, 1], [2.3, 0.8], [4.1, 1.1], [5.3, 0.7]]) { const x = Math.sin(an) * R, z = Math.cos(an) * R; tube([[x * 0.8, -h, z * 0.8], [x * 1.05, -h * 0.4, z * 1.05], [x, h * 0.3, z], [x * 0.75, h, z * 0.75]], 0.0030 * s * w, CORD, 8, 5); }
    tube([[-R * 0.5, -h, R * 0.2], [-R * 0.7, 0, R * 0.4], [-R * 0.45, h, R * 0.2]], 0.0030 * s, RED, 8, 5); tube([[-R * 0.3, -h, R * 0.45], [-R * 0.5, 0, R * 0.65], [-R * 0.3, h, R * 0.4]], 0.0034 * s, BLUE, 8, 5);
  } else if (kind === 'neck') {
    const h = len / 2 + 0.03 * s, S = s;
    for (let i = 0; i < 4; i++) for (const g of vertebraGeos) add(g, 2, BONE, p => { p.multiplyScalar(0.62 * S); p.y += (-0.052 + i * 0.034) * S; p.z -= 0.016 * S; });
    const pipe = new THREE.CylinderGeometry(0.0125 * S, 0.0125 * S, h * 2, 14, 40, true); { const P = pipe.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 1 + 0.13 * Math.max(0, Math.sin(y * 780 / S)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } pipe.computeVertexNormals(); }
    add(pipe, 2, GRISTLE, move(0, 0, 0.0235 * S)); const apple = new THREE.SphereGeometry(0.0150 * S, 10, 8); add(apple, 2, GRISTLE, p => { p.x *= 0.95; p.z = p.z * 0.75 + 0.0265 * S; p.y = p.y * 1.1 + 0.012 * S; });
    for (const m of [-1, 1]) { tube([[m * 0.020 * S, -h, 0.012 * S], [m * 0.023 * S, 0, 0.016 * S], [m * 0.026 * S, h, 0.008 * S]], 0.0042 * S, RED); tube([[m * 0.028 * S, -h, 0.014 * S], [m * 0.031 * S, 0, 0.016 * S], [m * 0.033 * S, h, 0.006 * S]], 0.0050 * S, BLUE); tube([[m * 0.012 * S, -h, 0.037 * S], [m * 0.026 * S, 0, 0.028 * S], [m * 0.037 * S, h, -0.004 * S]], 0.0065 * S, [0.26, 0.022, 0.022]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- how it looks
// how wide and how deep a trunk is, a dozen places up it (just inside the skin)
const OUT = new WeakMap();
function outline(g) {
  let o = OUT.get(g); if (o) return o; o = Array.from({ length: 12 }, () => new THREE.Vector2(0, 0)); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const v = (P.getY(i) + 0.30) / 0.60 * 11; for (const k of [Math.floor(v), Math.ceil(v)]) if (k >= 0 && k < 12) { o[k].x = Math.max(o[k].x, Math.abs(P.getX(i))); o[k].y = Math.max(o[k].y, Math.abs(P.getZ(i))); } }
  for (let k = 0; k < 12; k++) if (!o[k].x) o[k].copy(o[k - 1] ?? o.find(q => q.x)); for (const q of o) { q.x = Math.max(0.01, q.x * 0.968); q.y = Math.max(0.01, q.y * 0.95); } OUT.set(g, o); return o;
}
const DMG = /* glsl */`
uniform sampler2D uDmg;
uniform vec4 uDmgR; // where on the picture: moved by, 1 over how tall, from; and 1 when it's too far off to need the holes
uniform vec3 uSkin;
uniform vec4 uFing; // how much is left of each finger
uniform vec4 uHand; // where the hand starts, how big, is there one
// above 0: past where this finger's gone
float fingerOff(vec3 p) { if (uHand.z < 0.5) return -1.0; float h = (p.y - uHand.x) / uHand.y, z = p.z / uHand.y; return h < 0.088 ? -1.0 : h - (z < -0.0175 ? uFing.x : z < -0.0005 ? uFing.y : z < 0.016 ? uFing.z : uFing.w); }
vec4 dmgAt(vec3 p) { return texture2D(uDmg, vec2(atan(p.x, p.z) * 0.1591549 + 0.5, (p.y + uDmgR.x) * uDmgR.y + uDmgR.z)) * ${TOP.toFixed(1)}; }
`;
// goes on the end of a part's own material (see Soak). Cloth tears first and shows the skin, then the skin goes.
const SKIN = /* glsl */`
{
  const mat3 TN = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.0, 0.48, 0.64, 0.60); float hw = 0.0;
#ifdef INTRUNK
  if (uInTrunk > 0.5) { vec3 tk = vTrunk; float tv = clamp((tk.y + 0.30) / 0.60, 0.0, 0.999) * 11.0; int ti = int(tv); vec2 tr = mix(uTrunkR[ti], uTrunkR[ti + 1], fract(tv)); if (abs(tk.y) < 0.295 && dot(tk.xz / tr, tk.xz / tr) < 1.0) discard; }
#endif
  vec4 dm = dmgAt(vSoak); float fo = fingerOff(vSoak); if (fo > 0.0016 * sin(vSoak.x * 900.0) && uHand.z > 0.5) { if (uHand.z > 0.5 && fo > -0.5) discard; }
#ifdef HOLES
  { float hh = holeAt(vSoak, 1.0); dm.y = max(dm.y, 1.05 * smoothstep(0.020, 0.003, hh)); hw = 1.4 * smoothstep(0.052, 0.014, hh); dm.w = max(dm.w, hw); }   // the shirt's torn back from a hole, never left hanging over it
#endif
  if (fo > -0.02) { dm.y = max(dm.y, 0.24 + 0.5 * smoothstep(-0.014, 0.0, fo)); dm.x = 1.2; }
  if (dm.x + dm.y + dm.w > 0.04) {
    vec3 fq = vSoak + 50.0;
    vec3 fr = TN * fq, fs = TN * fr; float f1 = sN(fr * 34.0), f0 = sN(fs * 19.0); fs += (vec3(f1, f0, f1 + f0 - 0.5) - 0.5) * 0.012; float f2 = sN(fs * 104.0), f3 = sN((TN * fs) * 317.0), fn = 0.5 * f1 + 0.32 * f2 + 0.18 * f3, t = dm.y, bare = 1.0;
  #if BURN_KIND == 0
    // it rips along the weave, up and down, and leaves loose threads
    { float fw = sN(fr * 23.0 + 31.0); dm.w = max(hw, dmgAt(vSoak + vec3(f0 - 0.5, (fw - 0.5) * 1.8, f0 + fw - 1.0) * 0.050).w); }
    float thr = sN(fq * vec3(760.0, 40.0, 760.0)), cl = dm.w - 0.62 + 0.30 * (f1 - 0.5) + 0.32 * (sN(fq * vec3(190.0, 22.0, 190.0)) - 0.5) + 0.17 * (thr - 0.5) * smoothstep(0.2, 0.6, dm.w); bare = step(0.0, cl);
    if (cl > 0.0) { float fb = 0.34 * f1 + 0.30 * sN(fs * 61.0 + 13.0) + 0.22 * f2 + 0.14 * f3 + 0.05 + 0.17 * smoothstep(0.05, 0.6, t), film = smoothstep(0.27, 0.64, fb), thick = smoothstep(0.49, 0.67, fb); vec3 under = uSkin * (0.92 + 0.12 * f3) * mix(vec3(1.0), vec3(0.88, 0.56, 0.52), smoothstep(0.15, 0.9, 0.6 * f0 + 0.7 * t)); under = mix(under, uSkin * vec3(0.46, 0.050, 0.045) + vec3(0.025, 0.0, 0.0), film * 0.88); diffuseColor.rgb = mix(under, vec3(0.105, 0.0040, 0.0048) * (0.75 + 0.5 * f3), thick * 0.92) * mix(0.16, 1.0, smoothstep(0.0, 0.16, cl)); soakWet = 0.10 * film + 0.45 * thick * f2; burnH = -0.0026; }
    else { float ed = smoothstep(-0.10, 0.0, cl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.003, 0.004) + 0.35 * diffuseColor.rgb * thr, ed * 0.85); }
  #endif
  #if BURN_KIND == 0
    if (bare < 0.5) { float sf = smoothstep(0.35, 1.1, dm.x * (0.5 + fn)); diffuseColor.rgb *= 1.0 - 0.30 * sf * f2; float seep = smoothstep(0.60, 0.72, 0.55 * f1 + 0.30 * f2 + 0.15 * f3 + 0.16 * (dm.x - 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.003, 0.005), seep * 0.85); soakWet = max(soakWet, seep * 0.2); }   // blood coming through before it tears
  #endif
    float br = dm.x * (0.72 + 0.56 * fn) * bare;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.96, 0.62, 0.57), smoothstep(0.10, 0.40, br));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.48, 0.66), smoothstep(0.30, 0.70, br + 0.2 * (f2 - 0.5)));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.33, 0.44), smoothstep(0.80, 1.50, br + 0.4 * (f1 - 0.5)));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.95, 0.93, 0.70), smoothstep(0.03, 0.12, br) * smoothstep(0.34, 0.18, br) * 0.8);
    float ridge = abs(0.62 * sN(fq * vec3(52.0, 40.0, 52.0) + 7.0) + 0.38 * f2 - 0.5), gone = t - 0.80 + (fn - 0.5) * 0.62;
    float scr = bare * smoothstep(0.06, 0.30, t) * smoothstep(0.46, 0.62, 0.45 * f2 + 0.55 * f3 + 0.35 * smoothstep(0.1, 0.5, t));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.030, 0.026) * (0.5 + f3), scr * 0.80);
    float cut = ridge - (t - 0.22) * 0.135, open = min(cut * 0.055, -gone * 0.05);
    if (t > 0.22 && open < 0.0 && bare > 0.5) { if (uDmgR.w < 0.5) discard; diffuseColor.rgb = vec3(0.17, 0.010, 0.010) * (0.6 + 0.8 * f2); }
    float lip = t > 0.18 ? smoothstep(0.0042, 0.0004, open) * smoothstep(0.18, 0.34, t) * bare : 0.0, wetR = smoothstep(0.30, 0.72, t + 0.45 * (f1 - 0.5) + 0.25 * (f2 - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.0018, 0.003), vec3(0.22, 0.016, 0.014), f3), max(lip, wetR * 0.88));
    soakWet = max(soakWet, max(lip * 0.55, wetR * 0.55 * f2));
  }
}
`;
Soak.fleshGlsl = { frag: DMG, skin: SKIN };
function meat(F) {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x3a2c2c, shininess: 60, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, F.uniforms, { uSoakInv: { value: F.soak.inv }, uShift: { value: F.shift }, uTrunk: { value: F.kind === 'trunk' ? 1 : 0 }, uSink: { value: new THREE.Vector2(...(F.kind === 'trunk' ? [0.010, 0.006] : F.kind === 'neck' ? [0.005, 0.004] : [(F.bone?.r ?? 0.05) * 0.20, (F.bone?.r ?? 0.05) * 0.14])) } });
    if (F.soak.cut) { sh.uniforms.uHoleA = { value: F.soak.cut.a }; sh.uniforms.uHoleB = { value: F.soak.cut.b }; }
    sh.vertexShader = 'uniform mat4 uSoakInv;\nuniform vec3 uShift;\nuniform sampler2D uDmg;\nuniform vec4 uDmgR;\nuniform vec2 uSink;\nattribute float aK;\nvarying vec3 vSoak;\nvarying float vK;\n' + sh.vertexShader.replace('#include <project_vertex>', 'if (aK > 1.5) transformed += uShift; else { vec3 sp = (uSoakInv * modelMatrix * vec4(transformed, 1.0)).xyz; vec4 dv = texture2D(uDmg, vec2(atan(sp.x, sp.z) * 0.1591549 + 0.5, (sp.y + uDmgR.x) * uDmgR.y + uDmgR.z)) * 1.6; float ln = length(transformed.xz); transformed.xz *= 1.0 - min(0.42 * ln, uSink.x * smoothstep(0.45, 1.30, dv.y) + uSink.y * smoothstep(0.1, 1.1, dv.z)) * (aK > 0.5 ? 0.45 : 1.0) / max(ln, 0.001); }\n#include <project_vertex>\nvSoak = (uSoakInv * modelMatrix * vec4(transformed, 1.0)).xyz; vK = aK;');
    sh.fragmentShader = 'varying vec3 vSoak;\nvarying float vK;\nuniform float uTrunk;\nfloat meatW, meatH;\n' + NOISE_GLSL + (F.soak.cut ? HOLE_GLSL : '') + DMG + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
vec3 fq = vSoak + 50.0; float f1 = sN(fq * 38.0), f2 = sN(fq * 110.0), f3 = sN(fq * 330.0); vec4 dm = dmgAt(vSoak); meatH = 0.0; { float fo = fingerOff(vSoak); if (fo > (vK > 1.5 ? 0.006 : -0.001) + 0.002 * sin(vSoak.z * 1500.0 + vSoak.x * 1100.0)) discard; if (fo > -0.02) dm.yz = max(dm.yz, vec2(1.2, 0.9)); }
#ifdef HOLES
if (holeAt(vSoak, 0.90) + (0.5 * f1 + 0.32 * f2 + 0.18 * f3 - 0.5) * min(0.045, holeR) < 0.0) discard;
#endif
if (vK < 1.5) {
  if (vK < 0.5 && dm.y < 0.03
#ifdef HOLES
    && holeAt(vSoak, 1.0) > 0.03
#endif
  ) discard;
  float lump = 0.66 * f1 + 0.24 * f2 + 0.10 * f3 - 0.5, worn = dm.z - (vK > 0.5 ? 1.04 : 0.70) + lump * 0.52; if (worn > 0.0) discard;
  // which way the strands run: down a limb; across the chest to the shoulder; down the belly; slanting over the back
  vec3 fd = vec3(0.0, 1.0, 0.0);
  float calmF = 1.0;
  if (uTrunk > 0.5) { float up = smoothstep(-0.05, 0.05, vSoak.y), sx = clamp(vSoak.x * 22.0, -1.0, 1.0); calmF = smoothstep(0.25, 0.9, abs(sx)); fd = vSoak.z > 0.0 ? normalize(mix(vec3(0.0, 1.0, 0.0), vec3(sx, 0.42, 0.0), up)) : normalize(vec3(sx * 0.8, mix(0.9, -0.5, smoothstep(0.0, 0.10, vSoak.y)), 0.0)); }
  vec3 wq = vSoak + 0.0075 * vec3(sN(fq * 17.0) - 0.5, sN(fq * 17.0 + 5.0) - 0.5, sN(fq * 17.0 + 9.0) - 0.5); float al = dot(wq, fd); vec3 pr = wq - fd * al + 50.0;
  float bun = sN(pr * 135.0 + fd * al * 9.0), str = mix(0.5, sN(pr * 430.0 + fd * al * 24.0), calmF), fib = 0.64 * bun + 0.36 * str;
  vec3 cc = mix(vec3(0.120, 0.005, 0.008), vec3(0.43, 0.050, 0.042), smoothstep(0.22, 0.75, fib)) * (1.0 - 0.6 * smoothstep(0.34, 0.16, bun));
  cc = mix(cc, vec3(0.50, 0.24, 0.19), smoothstep(0.62, 0.80, str) * smoothstep(0.56, 0.76, sN(fq * 46.0 + 4.0)) * 0.26); cc *= 0.62 + 0.55 * sN(fq * 27.0 + 2.0);
  // fat under the skin: beads of it round the edge, a thick layer on the belly
  float rim = smoothstep(1.28, 0.80, dm.y), low = uTrunk * smoothstep(-0.02, -0.08, vSoak.y), bead = sN(fq * 250.0 + 3.0), fat = rim * smoothstep(0.62 - 0.30 * low, 0.74 - 0.26 * low, 0.65 * sN(fq * 70.0 + 9.0) + 0.35 * bead) * (1.0 - step(0.5, vK)); cc = mix(cc, mix(vec3(0.24, 0.045, 0.018), vec3(0.50, 0.28, 0.085), bead), fat * 0.80);
  cc = mix(cc, vec3(0.085, 0.0016, 0.0026), smoothstep(0.34, 0.62, 0.6 * f1 + 0.4 * f2) * 0.86);
  cc = mix(cc, vec3(0.045, 0.0008, 0.0016), smoothstep(-0.20, -0.01, worn) * 0.85);
  if (vK > 0.5) cc *= 0.50; if (!gl_FrontFacing) cc = cc * 0.22 + vec3(0.010, 0.0004, 0.0006);
  meatW = 0.08 + 0.60 * smoothstep(0.42, 0.66, 0.5 * f1 + 0.5 * f2); meatH = 0.0011 * bun + 0.0003 * str + 0.0012 * fat; diffuseColor.rgb = cc;
} else {
  if (dm.z < 0.10 && dm.y < 0.5) discard;
  diffuseColor.rgb *= 0.72 + 0.28 * f2 + 0.2 * sN(fq * 620.0);
  float run = 0.55 * sN(fq * vec3(95.0, 22.0, 95.0)) + 0.45 * sN(fq * vec3(240.0, 70.0, 240.0)), pale = step(0.42, vColor.g / max(0.001, vColor.r)), bl = smoothstep(0.74, 0.36, run + 0.02 * pale);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.030, 0.022), bl * 0.60); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.095, 0.0018, 0.003), bl * bl * 0.85); meatW = 0.18 + 0.45 * bl;
}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (meatH > 0.0) { vec3 bX = dFdx(-vViewPosition), bY = dFdy(-vViewPosition), r1 = cross(bY, normal), r2 = cross(normal, bX); float bD = dot(bX, r1) * faceDirection; normal = normalize(abs(bD) * normal - sign(bD) * (dFdx(meatH) * r1 + dFdy(meatH) * r2)); }`)
      .replace('#include <opaque_fragment>', SHEEN('meatW', '110.0') + '#include <opaque_fragment>');
  };
  const key = 'flesh' + (F.soak.cut ? 'h' : ''); m.defines = F.soak.cut ? { HOLES: 1 } : {}; m.customProgramCacheKey = () => key;
  return m;
}

// ---------------------------------------------------------------- skin torn back round a wound
const SI = new Uint16Array(N), SD = new Float32Array(N), SX = new Float32Array(N), SY = new Float32Array(N), RAG = new Float32Array(256);   // (what step() found near the wound)
const tC = new THREE.Color(), key3 = (x, y, z) => ((Math.round(x * 2e4) + 65536) * 131072 + Math.round(y * 2e4) + 65536) * 131072 + Math.round(z * 2e4) + 65536;
// Tongues of skin with some thickness to them: most rolled back on themselves, raw side out; a few still hanging over
// the hole. put(across, along, p, n): the point on the surface that far from the middle, and which way is out there.
// rx, ry: how big the hole is each way.
export function flaps(put, rx, ry, skin, size = 1, edgeAt = () => 1, hang = 0.34) {
  const pos = [], col = [], big = Math.min(rx, ry), most = Math.min(0.024, 0.005 + big * 0.46) * size, K = Math.max(4, Math.round(3 + big * 62)), p = new V3(), n = new V3();
  tC.setHex(skin); const sk = [tC.r * 0.95, tC.g * 0.78, tC.b * 0.72], stain = [0.13, 0.005, 0.006], raw = [0.17, 0.007, 0.007], fat = [0.34, 0.12, 0.035], edge = [0.17, 0.010, 0.010], dark = [0.070, 0.0015, 0.0022], mix = (x, y, k) => [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
  let an = rnd(0, TAU); const end = an + TAU;
  while (an < end - 0.15) {
    const wide = Math.min(end - an, TAU / K * rnd(0.55, 1.7)), mid = an + wide / 2; an += wide * rnd(1.0, 1.25); if (Math.random() < 0.34) continue;   // (a stretch that's torn clean)
    const over = Math.random() < hang, NL = 6, NW = 5, big1 = Math.random() ** 1.7, L = most * (0.22 + 0.95 * big1) * Math.min(1.2, 0.45 + wide), lift = over ? rnd(-0.5, 0.05) : rnd(0.10, 0.75), curl = over ? rnd(-0.5, 0.4) : rnd(0.5, 2.6), lean = rnd(-0.75, 0.75), th = 0.0011 * size, ph = rnd(0, 6), top = [], bot = [], tip = rnd(-0.6, 0.6);
    const len = []; for (let w = 0; w <= NW; w++) { const q = w / NW * 2 - 1; len.push(L * Math.max(0.10, (1 - Math.min(1, Math.abs(q - tip) / (1 + Math.abs(tip))) ** 1.4) * rnd(0.62, 1.12))); }   // ragged along its end
    for (let l = 0; l <= NL; l++) { const u = [], v = []; for (let w = 0; w <= NW; w++) {
      const q = w / NW * 2 - 1, s = l / NL, reach = len[w], hw = wide / 2 * (1 - 0.40 * s ** 1.6), aa = mid + q * hw + lean * s * wide * 0.5;
      let o = 0, h = -0.0010; const M = 6; for (let i = 0; i < M; i++) { const t = lift + curl * (i + 0.5) / M * s + 0.22 * Math.sin(q * 3.3 + ph) * s; o += Math.cos(t) * reach * s / M; h += Math.sin(t) * reach * s / M; }
      const t = lift + curl * s, nx = -Math.sin(t), nh = Math.cos(t), k = over ? -1 : 1, T = th * (1 - 0.5 * s) + 0.0003, wav = (0.0017 * Math.sin(q * 5 + s * 6 + ph) + 0.0010 * Math.sin(q * 11 - s * 9 + ph * 2)) * s * size;
      const at = (dO, dH) => { const out = edgeAt(aa) + (k * (o + dO)) / big; put(Math.cos(aa) * rx * out, Math.sin(aa) * ry * out, p, n); return [p.x + n.x * (h + dH + wav), p.y + n.y * (h + dH + wav), p.z + n.z * (h + dH + wav)]; };
      const skinSide = over ? T : -T; u.push(at(nx * skinSide * 0.5, nh * skinSide * 0.5)); v.push(at(-nx * skinSide * 0.5, -nh * skinSide * 0.5));
    } top.push(u); bot.push(v); }
    const blot = Array.from({ length: (NL + 1) * (NW + 1) }, () => Math.random()), cs = (l, w) => { const s = l / NL, e = Math.max(s, Math.abs(w / NW * 2 - 1)), b = blot[l * (NW + 1) + w]; return mix(mix(sk, stain, b > 0.72 ? 0.8 : 0.22 * b + 0.15 * (1 - s)), edge, sm(0.80, 1, e) * 0.85); }, cr = (l, w) => { const s = l / NL, b = blot[(l * 7 + w * 3) % blot.length]; return mix(mix(dark, mix(raw, fat, b > 0.72 ? 0.8 : 0.1), sm(0, 0.4, s)), dark, b < 0.25 ? 0.7 : 0); };
    const quad = (A1, B1, C1, D1, ca, cb, cc, cd, flip) => { const put3 = (q, k) => { pos.push(q[0], q[1], q[2]); col.push(k[0], k[1], k[2]); }; if (flip) { put3(A1, ca); put3(C1, cc); put3(B1, cb); put3(B1, cb); put3(C1, cc); put3(D1, cd); } else { put3(A1, ca); put3(B1, cb); put3(C1, cc); put3(B1, cb); put3(D1, cd); put3(C1, cc); } };
    for (let l = 0; l < NL; l++) for (let w = 0; w < NW; w++) { quad(top[l][w], top[l][w + 1], top[l + 1][w], top[l + 1][w + 1], cs(l, w), cs(l, w + 1), cs(l + 1, w), cs(l + 1, w + 1), over); quad(bot[l][w], bot[l][w + 1], bot[l + 1][w], bot[l + 1][w + 1], cr(l, w), cr(l, w + 1), cr(l + 1, w), cr(l + 1, w + 1), !over); }
    for (let l = 0; l < NL; l++) for (const w of [0, NW]) quad(top[l][w], bot[l][w], top[l + 1][w], bot[l + 1][w], edge, edge, edge, edge, w === 0);
    for (let w = 0; w < NW; w++) quad(top[NL][w], top[NL][w + 1], bot[NL][w], bot[NL][w + 1], edge, edge, edge, edge, false);
  }
  if (!pos.length) { pos.push(0, 0, 0, 0, 0, 0, 0, 0, 0); col.push(0, 0, 0, 0, 0, 0, 0, 0, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  // rounded off
  const P = g.attributes.position.array, M = g.attributes.normal.array, sum = new Map();
  for (let i = 0; i < P.length; i += 3) { const k = key3(P[i], P[i + 1], P[i + 2]), v = sum.get(k); if (v) { v[0] += M[i]; v[1] += M[i + 1]; v[2] += M[i + 2]; } else sum.set(k, [M[i], M[i + 1], M[i + 2]]); }
  for (let i = 0; i < P.length; i += 3) { const v = sum.get(key3(P[i], P[i + 1], P[i + 2])), l = Math.hypot(v[0], v[1], v[2]) || 1; M[i] = v[0] / l; M[i + 1] = v[1] / l; M[i + 2] = v[2] / l; }
  return g;
}

// ---------------------------------------------------------------- one part of one body
const STAGE = [2.0, 3.6, 6.0, 9.0, 13.5], LEVELS = [[0.5, 0], [0.7, 1], [1, 5], [1.45, 5]];   // (good hard punches it takes; what each gore setting does to that, and how far it's let go)
export class Flesh {
  // kind: 'trunk', 'limb' or 'neck'. extra: [[shape, height, scale, 'hand' | 'foot']] that moves with it
  constructor(d, mesh, kind, bone, extra = []) {
    this.d = d; this.mesh = mesh; this.kind = kind; this.bone = bone; this.extra = extra; this.soak = d.soaks.get(mesh); this.T = table(mesh.geometry, extra); this.dy = 0;
    this.black = new Float32Array(N); this.tear = new Float32Array(N); this.gone = new Float32Array(N); this.rip = new Float32Array(N); this.hurt = new Float32Array(N); this.stage = new Uint8Array(N);
    this._wire(); this.patches = []; this.shift = new V3(); this.open = false; this.far = false; this.most = 0;
  }
  _wire() {
    this.data = new Uint8Array(N * 4); const t = this.tex = new THREE.DataTexture(this.data, NU, NV, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.at = new THREE.Vector4(this.dy, 1 / this.T.H, -this.T.y0 / this.T.H, 0); this.uniforms = { uDmg: { value: t }, uDmgR: { value: this.at }, uSkin: { value: new THREE.Color(this.d.skin) }, uFing: { value: this.fing = new THREE.Vector4(9, 9, 9, 9) }, uHand: { value: this.hand = new THREE.Vector4(0, 1, 0, 0) }, uInTrunk: this.inT = { value: 0 }, uTrunkInv: { value: this.d.soaks.get(this.d.torsoMesh).inv }, uTrunkR: { value: outline(this.d.torsoMesh.geometry) } };
    { const h = this.extra.find(e => e[3] === 'hand'); if (h) this.hand.set(h[1], h[2], 1, 0); }
    const k = this.soak; k.flesh = this; for (const m of new Set(k.mats)) k.attach(m, m.defines?.BURN_KIND ?? 0); k.mats = [...new Set(k.mats)];
  }
  // a finger (or more) gone
  // [gore2] the small bones of a hand or foot crushed: snapped in several places, driven into each other and pushed sideways
  pulp() { if (this.crushed) return; this.crushed = 1 + Math.random() * 50; if (this.under) { const o = this.under; this.under = null; o.removeFromParent(); this.ownUnder?.dispose(); this.ownUnder = null; this._under(); } }
  _pulped(g0) {
    const e = this.extra[0]; if (!e) return g0; const g = this.ownUnder = g0.index ? g0.toNonIndexed() : g0.clone(), P = g.attributes.position, K = g.attributes.aK, s = e[2], foot = e[3] === 'foot', H = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + this.crushed) * 43758.5; return v - Math.floor(v) - 0.5; };
    const step = foot ? 0.030 : 0.020, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (let t = 0; t < P.count; t += 3) {
      for (let k = 0; k < 3; k++) { X[k] = P.getX(t + k) / s; Y[k] = (P.getY(t + k) - e[1]) / s; Z[k] = P.getZ(t + k) / s; }
      if (Math.min(...Y) < 0.010) continue;   // (the arm or leg above it)
      const my = (Math.min(...Y) + Math.max(...Y)) / 2, mz = (Math.min(...Z) + Math.max(...Z)) / 2, mx = (Math.min(...X) + Math.max(...X)) / 2;
      if (K.getX(t) > 1.5) {   // a bit of bone: it moves and tilts as one piece
        const f = foot ? Math.floor((mz + 0.1) / 0.03) : mz < -0.030 - 0.12 * Math.max(0, 0.05 - my) ? 4 : Math.max(0, Math.min(3, Math.floor((mz * Math.max(1, 0.092 / Math.max(0.03, my)) ** 0.8 + 0.0345) / 0.017))), n = Math.floor((my + step * 0.5 * H(f, 9)) / step), q = foot ? 0.6 : 1, k = Math.min(1, my / 0.045) * q, y0 = (n + 0.5) * step, tx = H(f + 3, n) * 1.5 * k, tz = H(f + 5, n) * 1.2 * k, ox = H(f, n) * 0.015 * k, oz = H(f + 7, n) * 0.013 * k, oy = (0.14 * y0 + (0.5 + H(f + 13, n)) * 0.008) * q;
        for (let c = 0; c < 3; c++) { const dy = Y[c] - y0; X[c] += ox + tx * dy; Z[c] += oz + tz * dy; Y[c] -= oy; }
      } else for (let c = 0; c < 3; c++) { const k = Math.min(1, Math.max(0, Y[c] - 0.012) / 0.03); X[c] = X[c] * (1 - 0.30 * k) + 0.006 * k * H(Math.round(Y[c] * 90), Math.round(Z[c] * 90)); Z[c] *= 1 + 0.14 * k; Y[c] *= 1 - 0.08 * k; }
      for (let k = 0; k < 3; k++) P.setXYZ(t + k, X[k] * s, Y[k] * s + e[1], Z[k] * s);
    }
    P.needsUpdate = true; g.computeBoundingSphere(); return g;
  }
  finger(n = 1) { const F = this.fing, k = ['x', 'y', 'z', 'w'].filter(q => F[q] > 1); let lost = 0; while (n-- > 0 && k.length) { F[k.splice(Math.floor(Math.random() * k.length), 1)[0]] = 0.093 + Math.random() ** 2 * 0.035; lost++; } if (lost && !this.under) this._under(); return lost; }
  // the trunk's been opened: don't draw the bit of this limb that's inside it
  inTrunk() { if (this.inside) return; this.inside = true; this.inT.value = 1; }
  // the nearest remembered spot to p (in the part's own space)
  near(p) { const i = Math.floor((Math.atan2(p.x, p.z) / TAU + 0.5) * NU), j = Math.floor((p.y + this.dy - this.T.y0) / this.T.H * NV); return Math.max(0, Math.min(NV - 1, j)) * NU + ((i % NU) + NU) % NU; }
  // p put on the surface; o: which way is out there
  onto(p, o) {
    const u = (Math.atan2(p.x, p.z) / TAU + 0.5) * NU - 0.5, v = Math.max(0, Math.min(NV - 1.001, (p.y + this.dy - this.T.y0) / this.T.H * NV - 0.5)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, R = this.T.rad, w = k => ((k % NU) + NU) % NU;
    const r00 = R[j * NU + w(i)], r10 = R[j * NU + w(i + 1)], j1 = Math.min(NV - 1, j + 1), r01 = R[j1 * NU + w(i)], r11 = R[j1 * NU + w(i + 1)], r0 = r00 + (r10 - r00) * fu, r1 = r01 + (r11 - r01) * fu, r = r0 + (r1 - r0) * fv;
    const l = Math.hypot(p.x, p.z) || 1, x = p.x / l, z = p.z / l, dv = (r1 - r0) / (this.T.H / NV), du = ((r10 + r11) - (r00 + r01)) / 2 / (TAU / NU * Math.max(0.01, r));
    p.x = x * r; p.z = z * r; if (o) o.set(x - z * du, -Math.max(-1.2, Math.min(1.2, dv)), z + x * du).normalize();
    return p;
  }
  // One blow, at (on or near the surface) in the part's own space. f: 1 is a good hard punch, w: how wide, tough: how much
  // it takes here. Returns the steps it went through: [{ stage, at }]
  hit(at, f, w, level, tough) {
    const [gain, most] = LEVELS[level], o = this.near(at), P = this.T.P, p = c.copy(at), steps = []; this.onto(p); const X = p.x, Y = p.y + this.dy, Z = p.z, wide = (w + 0.018) ** 2, tight = w < 0.03 ? 1.35 : 1;
    for (let i = 0; i < N; i++) {
      const k = i * 3, d2 = (P[k] - X) ** 2 + (P[k + 1] - Y) ** 2 + (P[k + 2] - Z) ** 2; if (d2 > wide * 9) continue; const e = Math.exp(-d2 / wide);
      this.black[i] = Math.min(1.5, this.black[i] + 0.50 * f * Math.exp(-d2 / (wide * 1.9))); this.hurt[i] += f * e * gain * tight; if (level > 0) this.tear[i] = Math.max(this.tear[i], Math.min(0.20, this.tear[i] + 0.035 * f * tight * e));
    }
    const q = this.hurt[o] / tough; let s = 0; while (s < 5 && q >= STAGE[s]) s++; s = Math.min(s, most);
    while (this.stage[o] < s) { const st = this.stage[o] + 1, r = this.size(w, p); this.step(st, p, r); this.stage[o] = Math.max(this.stage[o], st); steps.push({ stage: st, at: p.clone(), r }); }
    this.flush(); return steps;
  }
  size(w, p) { const r = this.T.rad[this.near(p)]; return this.kind === 'trunk' ? 0.034 + w * 0.40 : Math.min(0.020 + w * 0.36, r * 0.78); }
  // how far out this wound's edge is, each way round (1 on average)
  ragged_(ph, an) { return 1 + 0.17 * Math.sin(an * 2 + ph) + 0.13 * Math.sin(an * 3 + ph * 2.3) + 0.09 * Math.sin(an * 5 + ph * 4.1) + 0.05 * Math.sin(an * 9 + ph * 7.7); }
  // One step at a place. near: it's come from the part next door, so no flaps of its own
  step(stage, at, r, near = false) {
    const small = stage < 3 && this.extra.length && at.y > (this.bone?.len ?? 1) * 0.48; if (small) r *= stage === 1 ? 0.45 : 0.70;   // (a hand's first split is a small one)
    const P = this.T.P, tear = this.tear, gone = this.gone, rip = this.rip, Y = at.y + this.dy, limb = this.kind === 'limb' && at.y < (this.bone?.len ?? 1) / 2, long = this.long = limb ? 0.54 : 0.78, old = this.patches.find(q => q.at.distanceTo(at) < r * 0.8), ph = old?.ph ?? rnd(0, 6), A0 = Math.atan2(at.x, at.z), ca = Math.cos(A0), sa = Math.sin(A0);
    for (let i = 0; i < 256; i++) RAG[i] = this.ragged_(ph, (i + 0.5) / 40 - 3.15);
    let n = 0; const reach = r * 5.2, r2 = reach * reach, row = this.T.H / NV, j0 = Math.max(0, Math.floor((Y - reach / long - this.T.y0) / row) - 1), j1 = Math.min(NV - 1, Math.ceil((Y + reach / long - this.T.y0) / row) + 1);
    for (let i = j0 * NU, e = (j1 + 1) * NU; i < e; i++) { const k = i * 3, dx = P[k] - at.x, dy = (P[k + 1] - Y) * long, dz = P[k + 2] - at.z, h2 = dx * dx + dz * dz, d2 = h2 + dy * dy; if (d2 > r2) continue; const g = RAG[((Math.atan2(dy, dx * ca - dz * sa) + 3.15) * 40) | 0]; SI[n] = i; SD[n] = Math.sqrt(d2) / g; SX[n] = Math.sqrt(h2) / g; SY[n++] = dy / g; }
    const each = (R, f) => { const m = 1 / R; for (let q = 0; q < n; q++) { const d = SD[q] * m; if (d < 4) f(SI[q], d, SX[q] * m, SY[q] * m); } }, wound = (i, d) => { tear[i] = Math.max(tear[i], d < 1 ? 1.35 : 1.35 * Math.exp(-(((d - 1) * 2.4) ** 2))); };
    // the cloth over it goes further than the skin does, up and down most of all
    const cloth = (R, how) => each(R, (i, d, x, y) => { const e = Math.sqrt(x * x * 0.81 + y * y * 0.3844); rip[i] = Math.max(rip[i], how * (e < 1 ? 1 : Math.exp(-(((e - 1) * 2.0) ** 2)))); });
    cloth(r * (stage === 1 ? 0.62 : stage < 3 ? 0.98 : stage === 3 ? 1.12 : 1.3), stage === 1 ? 0.92 : 1.4);
    if (stage === 1) each(r * 0.95, (i, d) => { tear[i] = Math.max(tear[i], 0.55 * Math.exp(-d * d)); });
    else if (stage === 2) each(r * rnd(0.72, 0.86), wound);
    else { const R = r * (stage === 3 ? 1 : stage === 4 ? 1.16 : 1.4); each(R, (i, d, x, y) => { wound(i, d); const q = limb ? Math.sqrt(x * x * 2.1025 + y * y * 0.9216) : d; gone[i] = Math.max(gone[i], (stage === 3 ? 1.32 : 1.5) * Math.exp(-((q / 0.80) ** 4))); }); }
    each(r * 0.85, (i, d) => { if (d < 1) this.stage[i] = Math.max(this.stage[i], stage); });
    if (stage >= 3 && this.kind === 'limb') { n1.set(at.x, 0, at.z).normalize(); this.shift.copy(n1).multiplyScalar((this.bone?.r ?? 0.05) * 0.40); }
    this.most = Math.max(this.most, stage);
    if (stage >= 2 && !near) { const R = r * (stage === 2 ? 0.80 : stage === 3 ? 1 : 1.16), o = old; if (o) { o.deep = stage > 2; o.r = Math.max(o.r, R); o.g?.dispose(); o.g = null; } else this.patches.push({ at: at.clone(), r: R, long, ph, deep: stage > 2, g: null }); if (this.patches.length > 6) this.patches.shift().g?.dispose(); this.ragged = true; }
    this.fresh = true;
  }
  // how torn it is at a place
  tornAt(p) { return this.tear[this.near(p)]; }
  stageAt(p) { return this.stage[this.near(p)]; }
  flush() {
    const D = this.data, k = 255 / TOP; let raw = 0;
    const { tear, black, gone, rip } = this; for (let i = 0, j = 0; i < N; i++, j += 4) { const t = tear[i], b = black[i] * k, u = t * k, g = gone[i] * k, w = rip[i] * k; D[j] = b > 255 ? 255 : b; D[j + 1] = u > 255 ? 255 : u; D[j + 2] = g > 255 ? 255 : g; D[j + 3] = w > 255 ? 255 : w; if (t > raw) raw = t; }
    this.tex.needsUpdate = true; this.raw = raw;
    // (the shapes it needs can come a frame or two behind the blow: they're the slow part)
    if (raw > 0.22 && !this.under && !this.due) { this.due = true; later(() => { this.due = false; if (!this.dead) this._under(); }); }
    if (this.ragged && !this.sew) { this.sew = true; later(() => { this.sew = false; if (!this.dead && this.ragged) { this.ragged = false; this._rags(); } }); }
  }
  _under() { if (this.under) return;
    const b0 = this.bone, g = under(this.mesh, this.kind, b0?.name ?? '', b0?.len ?? 0.1 * this.d.s, b0?.r ?? 0.05, this.d.s, this.extra);
    this.mat ??= meat(this); this.under = new THREE.Mesh(this.crushed ? this._pulped(g) : g, this.mat); this.under.userData.flesh = true; this.under.visible = !this.far && !this.shut; this.mesh.add(this.under); if (this.kind === 'trunk') this.d.vit?.look_();
  }
  // the trunk's been opened up behind it: the muscle has to have the same holes
  rewire() { if (this.mat) { this.mat.dispose(); this.mat = meat(this); if (this.under) this.under.material = this.mat; } }
  _rags() {
    const pos = [], col = [], nor = []; this.seam ??= this.d.skin;
    for (const q of this.patches) if (!q.g) {
      this.onto(a.copy(q.at), n0); const N0 = n0.clone(), side = new V3().crossVectors(b.set(0, 1, 0), N0).normalize(), up = new V3().crossVectors(N0, side), C = a.clone();
      q.g = flaps((x, y, p, o) => { p.copy(C).addScaledVector(side, x).addScaledVector(up, y); this.onto(p, o); }, q.r * 0.96, q.r * 0.96 / q.long, this.d.skin, 1, an => this.ragged_(q.ph, an), q.deep ? 0.06 : 0.34);
    }
    for (const q of this.patches) {
      const P = q.g.attributes.position.array, C = q.g.attributes.color.array, M = q.g.attributes.normal.array;
      for (let t = 0; t < P.length; t += 9) { c.set((P[t] + P[t + 3] + P[t + 6]) / 3, (P[t + 1] + P[t + 4] + P[t + 7]) / 3, (P[t + 2] + P[t + 5] + P[t + 8]) / 3); let over = false; for (const z of this.patches) if (z !== q && Math.hypot(c.x - z.at.x, (c.y - z.at.y) * z.long, c.z - z.at.z) < z.r * 0.82) over = true; if (over) continue; for (let i = 0; i < 9; i++) { pos.push(P[t + i]); col.push(C[t + i]); nor.push(M[t + i]); } }
    }
    if (!this.rags) { this.rags = new THREE.Mesh(new THREE.BufferGeometry(), tornMat); this.rags.userData.flesh = true; this.mesh.add(this.rags); this.rags.visible = !this.far && !this.shut; }
    this.rags.geometry.dispose(); const g = this.rags.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  // The part's been broken in two: this half's middle has moved by dy along it. Returns what the other half needs.
  halved(far, farBone, dn, uq) {
    const o = new Flesh(this.d, far, this.kind, farBone, this.extra.map(([g, y, s, k]) => [g, y - dn, s, k]));
    // (the other half keeps the whole limb's picture, read from further down it)
    o.T = this.T; for (const k of ['black', 'tear', 'gone', 'rip', 'hurt', 'stage']) o[k] = this[k].slice(); o.dy = this.dy + dn; o.at.set(o.dy, 1 / o.T.H, -o.T.y0 / o.T.H, 0); o.shift.copy(this.shift); o.most = this.most;
    o.crushed = this.crushed; this.crushed = 0; this.ownUnder?.dispose(); this.ownUnder = null;
    o.fing.copy(this.fing); this.hand.z = 0; this.dy += uq; this.at.x = this.dy; this.extra = [];
    for (const q of this.patches) { const g = q.g; if (q.at.y > dn - (farBone.len ?? 0) / 2) { o.patches.push({ at: q.at.clone().setY(q.at.y - dn), r: q.r, long: q.long, ph: q.ph, deep: q.deep, g: null }); q.off = true; g?.dispose(); } else { q.at.y -= uq; g?.translate(0, -uq, 0); } }
    this.patches = this.patches.filter(q => !q.off);
    if (this.under) { this.under.removeFromParent(); this.under = null; } this.ragged = o.ragged = true; this.flush(); o.flush(); return o;
  }
  // now and then. eye: where the player's looking from
  tick(eye) {
    if (!this.under && !this.raw) return; const m = this.mesh.position, d2 = eye ? eye.distanceToSquared(this.kind === 'trunk' || !this.bone ? m : m) : 0, far = d2 > (this.far ? 49 : 64);
    if (far !== this.far) { this.far = far; this.at.w = far ? 1 : 0; if (this.under) this.under.visible = !far && !this.shut; } if (this.rags) this.rags.visible = !this.shut && d2 < 30;
  }
  hide() { this.shut = true; if (this.under) this.under.visible = false; if (this.rags) this.rags.visible = false; }
  dispose() { this.dead = true; this.tex.dispose(); this.ownUnder?.dispose(); this.mat?.dispose(); this.rags?.geometry.dispose(); this.under?.removeFromParent(); this.rags?.removeFromParent(); for (const q of this.patches) q.g?.dispose(); if (this.soak.flesh === this) this.soak.flesh = null; }
}
