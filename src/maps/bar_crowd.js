// The roadhouse crowd, made cheap. Twenty-odd people who are always up to something would be five hundred draw calls
// and five hundred physics joints, so while nobody has laid a hand on them:
//   Puppet   puts a sleeping body's joints exactly where a pose says (two-bone arms and legs), so a hand really is
//            on the string, the cue or the glass, and costs no physics. The body is still all there to be shot or hit.
//   Look     draws a whole, clean person as two meshes (clothes and head) that follow the same joints. The moment
//            they're hurt, marked or burning, their own full body shows instead and everything the game does to
//            bodies happens to them as usual.
//   Hands    draws everybody's hands, each in the pose it's in, a few instanced meshes between them.
import * as THREE from '../../vendor/three.module.js';
import * as AV from '../avatar.js?v=64';
import * as CU from '../cuphand.js?v=64';
const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, PI = Math.PI, TAU = PI * 2, RIG = AV.RIG;
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), ONE = new V3(1, 1, 1);
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const wrapPi = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };

// ------------------------------------------------------------------ hands
// (the game's "r" limbs are on the body's +x side, which is a person's LEFT when they face +z: L and R here are the
// person's own left and right, and LIMB says which limbs those are)
export const LIMB = { R: 'l', L: 'r' };
const sideOf = s => s === 'L' ? 'left' : 'right';
// every joint of every pose: [knuckle, middle, end, spread] for index, middle, ring, little; the thumb is one of the
// rig's own thumb places, or a blend of two
const th = (a, b = null, t = 0) => { const K = RIG.thumbKeys, q = K[a].q.clone(); if (b) q.slerp(K[b].q, t); return q; };
const J = (f, tq, t1, t2, o = {}) => ({ f: f.map((a, i) => [...a, ...(a.length < 4 ? [[-0.02, 0, 0.02, 0.05][i]] : [])]), tq, t1, t2, cup: o.cup ?? 0.08, swell: o.swell ?? 0.5 });
const POSES = {
  relax: () => J([[0.32, 0.45, 0.25], [0.42, 0.52, 0.3], [0.5, 0.56, 0.32], [0.56, 0.55, 0.32]], th('TH_RELAX'), 0.2, 0.25),
  flat: () => J([[0.1, 0.14, 0.08], [0.1, 0.12, 0.08], [0.1, 0.14, 0.08], [0.12, 0.16, 0.1]], th('TH_LIFT', 'TH_RELAX', 0.6), 0.08, 0.1, { cup: 0.02 }),
  clap: () => J([[0.12, 0.2, 0.12], [0.12, 0.18, 0.12], [0.13, 0.2, 0.12], [0.16, 0.22, 0.14]], th('TH_RELAX'), 0.1, 0.15, { cup: 0.1 }),
  fist: () => J([[1.2, 1.5, 0.95], [1.28, 1.55, 1.0], [1.32, 1.52, 1.0], [1.35, 1.45, 0.95]], th('TH_GRIP', 'TH_OVER', 0.6), 0.7, 0.7, { cup: 0.2, swell: 0.9 }),
  cue: () => J([[0.85, 1.35, 0.8], [0.95, 1.4, 0.85], [1.0, 1.4, 0.85], [1.0, 1.35, 0.85]], th('TH_GRIP'), 0.55, 0.6, { cup: 0.2, swell: 0.8 }),
  stick: () => J([[0.72, 1.15, 0.75], [0.95, 1.4, 0.85], [1.05, 1.42, 0.9], [1.1, 1.38, 0.9]], th('TH_GRIP', 'TH_ALONG', 0.35), 0.45, 0.45, { cup: 0.2, swell: 0.8 }),
  bridge: () => J([[0.1, 0.35, 0.3, 0.1], [0.35, 0.4, 0.2, 0.03], [0.35, 0.4, 0.22, -0.04], [0.32, 0.4, 0.25, -0.14]], th('TH_LIFT', 'TH_RELAX', 0.3), 0.1, 0.05, { cup: 0.12 }),
  dart: () => J([[0.75, 0.85, 0.45], [0.85, 0.85, 0.5], [0.8, 1.0, 0.6], [0.7, 0.95, 0.6]], th('TH_GRIP', 'TH_RELAX', 0.25), 0.5, 0.55, { cup: 0.1 }),
  point: () => J([[0.12, 0.12, 0.08], [1.1, 1.45, 0.9], [1.25, 1.5, 0.95], [1.3, 1.4, 0.9]], th('TH_GRIP'), 0.6, 0.6, { cup: 0.16 }),
  fret: () => J([[0.62, 0.85, 0.5], [0.72, 0.95, 0.55], [0.8, 1.0, 0.6], [0.85, 1.0, 0.6]], th('TH_ALONG', 'TH_GRIP', 0.4), 0.2, 0.25, { cup: 0.12 }),
  pick: () => J([[0.95, 1.1, 0.55], [0.85, 1.0, 0.55], [0.8, 0.95, 0.5], [0.75, 0.9, 0.5]], th('TH_GRIP', 'TH_ALONG', 0.3), 0.3, 0.2, { cup: 0.12 }),
};
export const poseOf = n => POSES[n]();
const WR = { left: new V3(-0.012, -0.03, 0.125), right: new V3(0.012, -0.03, 0.125) };
const tm = new M4(), tq = new Q(), a3 = new V3(), b3 = new V3(), c3 = new V3(), d3 = new V3(), e3 = new V3(), col = new THREE.Color();
// hands share one picture-less skin; colours come per person
const skinGrain = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,70,50,${Math.random() * 0.09})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
let SKM = null; const skinMat = () => SKM ??= new THREE.MeshLambertMaterial({ map: skinGrain() });
// the rig's real hand in a pose, as a plain mesh: wrist at the origin, fingers along -z, palm +x (left) or -x (right)
function bakeFull(side, j) {
  const h = AV.buildHand(side, { forearm: false }), ud = h.userData; ud.poseJoints(j, 1); h.updateMatrixWorld(true);
  const m = ud.skinMesh, G = m.geometry, n = G.attributes.position.count, I = G.index, W = ud.wristPoint, v = new V3(), P = [], map = new Int32Array(n).fill(-1), pos = [], idx = [], keyed = new Map();
  for (let i = 0; i < n; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).sub(W); P.push(v.x, v.y, v.z); }
  const at = i => { if (map[i] >= 0) return map[i]; const k = Math.round(P[i * 3] * 5e3) + ',' + Math.round(P[i * 3 + 1] * 5e3) + ',' + Math.round(P[i * 3 + 2] * 5e3); let q = keyed.get(k); if (q === undefined) { q = pos.length / 3; pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); keyed.set(k, q); } return map[i] = q; };
  for (let k = 0; k < I.count; k += 3) { const t = [I.getX(k), I.getX(k + 1), I.getX(k + 2)]; if (t.some(i => P[i * 3 + 2] > 0.022)) continue; const [a, b, c] = t.map(at); if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  ud.dispose?.(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 < 2).map(x => x * 12 + 0.5), 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// the same in rounded bars, for across the room
function bakeLow(side, j) {
  RIG.fk(j); RIG.thumbFK(j); const W = WR[side], pos = [], nor = [], idx = [], A = new V3(), B = new V3(), D = new V3(), q = new Q(), m = new M4();
  const bar = (p, r, s, t = r) => { RIG.toRoot(p, side, A); RIG.toRoot(s, side, B); D.subVectors(B, A); const L = D.length(), g = new THREE.CapsuleGeometry(1, 1, 1, 5), P = g.attributes.position, N = g.attributes.normal, o = pos.length / 3; q.setFromUnitVectors(Y, D.normalize()); m.compose(A.clone().add(B).multiplyScalar(0.5).sub(W), q, ONE); for (let i = 0; i < P.count; i++) { const up = P.getY(i) > 0, rr = up ? t : r, y = P.getY(i); const v = new V3(P.getX(i) * rr, (up ? L / 2 + (y - 0.5) * rr : -L / 2 + (y + 0.5) * rr), P.getZ(i) * rr).applyMatrix4(m), k = new V3().fromBufferAttribute(N, i).applyQuaternion(q); pos.push(v.x, v.y, v.z); nor.push(k.x, k.y, k.z); } for (let i = 0; i < g.index.count; i++) idx.push(o + g.index.getX(i)); };
  for (let c = 0; c < 5; c++) { const K = RIG.FK[c].map(p => p.clone()), R = RIG.CHAINS[c].r; for (let k = 0; k < 3; k++) if (k < 2 || c < 5) bar(K[k], R[k] * 0.96, K[k + 1], R[k + 1] * 0.96); bar(c < 4 ? new V3(0.006 - c * 0.008, -0.001, 0.045) : new V3(0.014, -0.006, 0.035), 0.0145, K[0], c < 4 ? 0.0125 : 0.013); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0.5), 2)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
const GEO = new Map();
const CUPS = ['pint', 'highball', 'rocks', 'shot', 'bottle'];
export function handGeometry(name, side, low) {
  const key = name + side + (low ? '~' : ''); let g = GEO.get(key); if (g) return g;
  const j = CUPS.includes(name) ? CU.fit(name, sideOf(side)).J : POSES[name](); g = (low ? bakeLow : bakeFull)(sideOf(side), j); GEO.set(key, g); return g;
}
export class Hands {
  constructor(group) { this.group = group; this.M = new Map(); }
  begin() { for (const m of this.M.values()) m.count = 0; }
  put(name, side, pos, quat, scale, color, low) {
    const key = name + side + (low ? '~' : ''); let m = this.M.get(key);
    if (!m) { m = new THREE.InstancedMesh(handGeometry(name, side, low), skinMat(), 44); m.name = 'kit:bar:hand:' + key; m.frustumCulled = false; m.count = 0; m.setColorAt(0, col.setHex(0xffffff)); this.M.set(key, m); this.group.add(m); }
    if (m.count >= 44) return; m.setMatrixAt(m.count, tm.compose(pos, quat, a3.setScalar(scale))); m.setColorAt(m.count, color); m.count++;
  }
  end() { for (const m of this.M.values()) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } } }
}
// how a hand lies: fingers pointing along f, palm facing n (world directions)
export function handQuat(side, f, n, out = new Q()) { const z = c3.copy(f).normalize().negate(), x = d3.copy(n).addScaledVector(z, -n.dot(z)).normalize(); if (side !== 'L') x.negate(); return out.setFromRotationMatrix(tm.makeBasis(x, e3.crossVectors(z, x), z)); }

// ------------------------------------------------------------------ a person as two meshes
const N = 20;   // joints: trunk, head, neck, 8 limbs, 2 shoes, hair and face with the head, spare
const PIECE = { torso: 0, head: 1, neck: 2, lUpperArm: 3, lForearm: 4, rUpperArm: 5, rForearm: 6, lThigh: 7, lShin: 8, rThigh: 9, rShin: 10, lShoe: 11, rShoe: 12 };
export const CELL = { shirt: [0, 0, 512, 256], upper: [0, 256, 128, 256], fore: [128, 256, 128, 256], thigh: [256, 256, 128, 128], shin: [256, 384, 128, 128], hair: [384, 256, 128, 64], shoe: [384, 320, 128, 64], white: [384, 384, 32, 32], cloth: [416, 384, 96, 64], leather: [384, 448, 128, 64], wrap: [0, 512, 512, 256] };
const _d = { pos: null };
function bodyMaterial(map, um) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uPm = um;
    sh.vertexShader = `attribute float piece;\nuniform vec4 uPm[${N * 3}];\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `int pi3 = int(piece + 0.5) * 3; vec4 pA = uPm[pi3], pB = uPm[pi3 + 1], pC = uPm[pi3 + 2]; vec3 objectNormal = vec3(dot(pA.xyz, normal), dot(pB.xyz, normal), dot(pC.xyz, normal));`)
      .replace('#include <begin_vertex>', 'vec4 pv = vec4(position, 1.0); vec3 transformed = vec3(dot(pA, pv), dot(pB, pv), dot(pC, pv));');
  };
  m.customProgramCacheKey = () => 'barbody'; return m;
}
// thin out the trunk's grid (27 rings of 37): the shape holds with half of them
function thin(g, rs, ss) {
  const P = g.attributes.position; if (P.count !== 27 * 37 + 2) return g;
  const rings = []; for (let j = 0; j < 26; j += rs) rings.push(j); rings.push(26); const segs = []; for (let i = 0; i <= 36; i += ss) segs.push(i);
  const src = []; for (const j of rings) for (const i of segs) src.push(j * 37 + i); const w = segs.length, idx = [];
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < w; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const [r, f, c] of [[0, 1, 27 * 37], [rings.length - 1, 0, 27 * 37 + 1]]) { const k = src.length; src.push(c); for (let i = 0; i + 1 < w; i++) { const a = r * w + i; f ? idx.push(k, a, a + 1) : idx.push(k, a + 1, a); } }
  const o = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = g.attributes[n], v = []; for (const i of src) for (let q = 0; q < s; q++) v.push(A.array[i * s + q]); o.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); } o.setIndex(idx); return o;
}
// a limb with fewer sides, from the shape the body kept
export function limbGeo([r0, r1, bulge, at, L], seg = 9, fat = 0, wrist = false) {
  const cap = wrist ? r1 * 0.12 : r1; if (wrist) r1 *= 0.93;
  const pts = []; for (let i = 0; i <= 2; i++) { const a = -PI / 2 + i / 2 * PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * (r0 + fat)), -L / 2 + Math.sin(a) * r0)); }
  for (let i = 1; i < 6; i++) { const t = i / 6; pts.push(new THREE.Vector2(r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / 0.22) ** 2)) + fat, -L / 2 + t * L)); }
  for (let i = 0; i <= 2; i++) { const a = i / 2 * PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * (r1 + fat)), L / 2 + Math.sin(a) * cap - (wrist ? 0.004 : 0))); }
  const g = new THREE.LatheGeometry(pts, seg), uv = g.attributes.uv, P = g.attributes.position;
  for (let i = 0; i < uv.count; i++) { const y = P.getY(i); uv.setY(i, y < -L / 2 ? 0.25 * (1 + (y + L / 2) / r0) : y > L / 2 ? 0.75 + 0.25 * (y - L / 2) / r1 : 0.25 + 0.5 * (y / L + 0.5)); } return g;
}
const SOLID = { color: new THREE.Color(1, 1, 1) };
export class Look {
  // d: the dummy. w: { shirt, upper, fore, thigh, shin: canvases (or nothing: the body's own look), wrap: canvas,
  //   kit: [{ on: 'torso' | 'head' | limb, geo, cell }] } ; kit shapes are in that part's own space, with their colours
  constructor(d, w, group) {
    this.d = d; this.group = group; this.w = w; this.light = new THREE.Color(1, 1, 1); this.hidden = false; this.dirtyT = 0;
    const tall = !!w.wrap, c = document.createElement('canvas'); c.width = 512; c.height = tall ? 768 : 512; const g = c.getContext('2d'), AH = c.height; g.fillStyle = '#fff'; g.fillRect(0, 0, 512, AH);
    const paste = (name, img, fill) => { const [x, y, cw, ch] = CELL[name]; g.fillStyle = fill ?? '#fff'; g.fillRect(x, y, cw, ch); if (img) g.drawImage(img, x, y, cw, ch); };
    const im = m => m?.material?.map?.image ?? null, B = d.bone, mesh = n => B[n].mesh;
    paste('shirt', w.shirt ?? im(d.torsoMesh)); paste('upper', w.upper ?? im(mesh('lUpperArm'))); paste('fore', w.fore ?? im(mesh('lForearm'))); paste('thigh', w.thigh ?? im(mesh('lThigh'))); paste('shin', w.shin ?? im(mesh('lShin'))); paste('hair', im(d.hairMesh)); paste('shoe', d.shoes?.[0]?.material.map?.image); if (w.cloth) paste('cloth', w.cloth); if (w.leather) paste('leather', w.leather); if (tall) paste('wrap', w.wrap);
    const tex = this.tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const P = [], Nn = [], U = [], C = [], K = [], I = [];
    const put = (geo, piece, cell, color, pre = null, o = {}) => {
      const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv, vc = geo.attributes.color, [cx, cy, cw, ch] = CELL[cell ?? 'white'], rep = o.map?.repeat, base = P.length / 3, v = new V3(), nm = new THREE.Matrix3(); if (pre) nm.getNormalMatrix(pre);
      const uvs = []; let lo = 9, hi = -9; for (let i = 0; i < p.count; i++) { const uu = (u ? u.getX(i) : 0.5) * (rep?.x ?? 1), vv = (u ? u.getY(i) : 0.5) * (rep?.y ?? 1); uvs.push(uu, vv); lo = Math.min(lo, uu, vv); hi = Math.max(hi, uu, vv); }
      const src = geo.index ? Array.from(geo.index.array) : Array.from({ length: p.count }, (_, i) => i), wrap = lo < -0.02 || hi > 1.02, seen = new Map();
      const add = (i, su, sv) => { const key = i + ',' + su + ',' + sv; let k = seen.get(key); if (k !== undefined) return k; k = P.length / 3; seen.set(key, k); v.fromBufferAttribute(p, i); if (pre) v.applyMatrix4(pre); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i); if (pre) v.applyMatrix3(nm).normalize(); Nn.push(v.x, v.y, v.z); const uu = clamp(uvs[i * 2] - su), vv = clamp(uvs[i * 2 + 1] - sv); U.push((cx + 1 + uu * (cw - 2)) / 512, 1 - (cy + ch - 1 - vv * (ch - 2)) / AH); C.push(color.r * (vc ? vc.getX(i) : 1), color.g * (vc ? vc.getY(i) : 1), color.b * (vc ? vc.getZ(i) : 1)); K.push(piece); return k; };
      for (let t = 0; t < src.length; t += 3) { const q = [src[t], src[t + 1], src[t + 2]]; let su = 0, sv = 0; if (wrap) { su = Math.floor(Math.min(...q.map(i => uvs[i * 2])) + 1e-4); sv = Math.floor(Math.min(...q.map(i => uvs[i * 2 + 1])) + 1e-4); } I.push(...q.map(i => add(i, su, sv))); }
      return base;
    };
    const white = SOLID.color, mc = m => m.material.color, local = m => { m.updateMatrix(); return m.matrix; };
    const [seat, belt] = d.torsoMesh.children;
    put(thin(d.torsoMesh.geometry, 2, 2), PIECE.torso, 'shirt', w.shirt ? white : mc(d.torsoMesh), null, { map: w.shirt ? { repeat: d.torsoMesh.material.map.repeat } : d.torsoMesh.material.map });
    if (seat) put(thin(seat.geometry, 6, 2), PIECE.torso, 'thigh', w.thigh ? white : mc(seat)); if (belt?.visible !== false && belt) put(belt.geometry, PIECE.torso, 'white', white, local(belt));
    put(new THREE.CylinderGeometry(0.054 * d.s, 0.058 * d.s, 0.16 * d.s, 10, 1, true), PIECE.neck, 'white', mc(d.neckMesh));
    for (const b of d.bones) { if (!b.mesh) continue; const up = b.name.endsWith('UpperArm'), fo = b.name.endsWith('Forearm'), cell = up ? 'upper' : fo ? 'fore' : b.name.endsWith('Thigh') ? 'thigh' : 'shin'; put(limbGeo(up && !w.fore ? [b.shape[0], (Math.max(b.shape[1], B.lForearm.shape[0]) + 0.007) / 0.93, ...b.shape.slice(2)] : b.shape, b.leg ? 10 : 9, w.fat?.[cell] ?? 0, fo || up && !w.fore), PIECE[b.name], cell, w[cell] ? white : mc(b.mesh)); if (b.name.endsWith('Shin') && b.extra) put(b.extra.geometry, PIECE[b.name[0] + 'Shoe'], 'shoe', b.extra.material.color); }
    if (d.hairMesh?.visible) put(d.hairMesh.geometry, PIECE.head, 'hair', mc(d.hairMesh), local(d.hairMesh), { map: d.hairMesh.material.map });
    const nose = d.faceMesh?.children[0]; if (d.faceMesh) { const L0 = local(d.faceMesh).clone(); put(d.faceMesh.geometry, PIECE.head, 'white', mc(d.faceMesh), L0); if (nose) put(nose.geometry, PIECE.head, 'white', mc(nose), L0.clone().multiply(local(nose))); }
    for (const k of w.kit ?? []) put(k.geo, PIECE[k.on], k.cell ?? 'white', white);
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('piece', new THREE.Float32BufferAttribute(K, 1)); geo.setIndex(I); geo.boundingSphere = new THREE.Sphere(new V3(), 1.25);
    this.um = { value: Array.from({ length: N * 3 }, () => new THREE.Vector4()) }; this.mat = bodyMaterial(tex, this.um);
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.name = 'bar:person'; group.add(this.mesh);
    this.head = new THREE.Mesh(d.headMesh.geometry, d.headMesh.material); this.head.matrixAutoUpdate = false; this.head.name = 'kit:bar:head'; group.add(this.head);
    // the same kit on the real body, for when that's what is showing
    const km = this.kmat = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide }), on = { torso: d.torsoMesh, head: d.headMesh }, rk = {};
    for (const k of w.kit ?? []) { const g2 = k.geo.clone(); if (!g2.attributes.color) g2.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g2.attributes.position.count * 3).fill(1), 3)); const uv = g2.attributes.uv, [cx, cy, cw, ch] = CELL[k.cell ?? 'white']; for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 1 + clamp(uv.getX(i)) * (cw - 2)) / 512, 1 - (cy + ch - 1 - clamp(uv.getY(i)) * (ch - 2)) / AH); const m = new THREE.Mesh(g2, km); (on[k.on] ?? B[k.on].mesh).add(m); (rk[k.on] ??= []).push(m); }
    // and its sleeves and shirt
    this.own = []; const cloth = (cv, ms) => { if (!cv) return; for (const m of ms) { const M = m.material, o = M.map, t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; if (o) { t.repeat.copy(o.repeat); t.offset.copy(o.offset); } m.traverse(q => { if (q !== m && q.material === M) { const h = q.material = M.clone(); h.onBeforeCompile = M.onBeforeCompile; if (M.defines) h.defines = { ...M.defines }; h.customProgramCacheKey = M.customProgramCacheKey; } }); M.map = t; M.color.setHex(0xffffff); M.needsUpdate = true; this.own.push(t); } };
    cloth(w.shirt, [d.torsoMesh]); for (const [c, n] of [['upper', 'UpperArm'], ['fore', 'Forearm'], ['thigh', 'Thigh'], ['shin', 'Shin']]) cloth(w[c], [B['l' + n].mesh, B['r' + n].mesh]);
    this.real = rk; this.tris = I.length / 3; this.full(false, true);
  }
  // is anything wrong with them?
  hurt() { const d = this.d; if (!d.alive || d.hp < d.maxHp - 0.01 || d.wounds.length || d.fireT > 0 || d.burnT > 0 || d.face || d.split || d.headGone || d.headPieces || d.stumps.length || d.neckSnapped || d.state === 'out' || d.bruise > 0) return true; for (const s of d.soaks.values()) if (s.on.value || s.bruised?.value || s.peeled?.value) return true; return false; }
  // show the real body (on) or the two light meshes
  full(on, first = false) {
    if (this.isFull === on) return; this.isFull = on; const d = this.d;
    d.group.traverse(o => { if (o.isMesh && o !== this.mesh && o !== this.head) o.layers.set(on ? 0 : 31); });
    this.mesh.visible = this.head.visible = !on; if (on) d.headMesh.material.color.copy(this.skin0 ?? SOLID.color); else this.skin0 ??= d.headMesh.material.color.clone();
  }
  // follow the joints (after the body's own sync)
  update(headQ) {
    const d = this.d, T = d.torsoMesh, H = d.headMesh; if (headQ) H.quaternion.copy(headQ), d.neckMesh.quaternion.slerp(headQ, 0.5);
    const set = (i, m) => { const e = m.elements, u = this.um.value; u[i * 3].set(e[0], e[4], e[8], e[12]); u[i * 3 + 1].set(e[1], e[5], e[9], e[13]); u[i * 3 + 2].set(e[2], e[6], e[10], e[14]); };
    T.updateMatrix(); set(0, T.matrix); H.updateMatrix(); set(1, H.matrix); this.head.matrix.copy(H.matrix); this.head.matrixWorldNeedsUpdate = true; d.neckMesh.updateMatrix(); set(2, d.neckMesh.matrix);
    for (const b of d.bones) if (b.mesh) { b.mesh.updateMatrix(); set(PIECE[b.name], b.mesh.matrix); if (b.extra && b.leg) { b.extra.updateMatrix(); tm.multiplyMatrices(b.mesh.matrix, b.extra.matrix); set(PIECE[b.name[0] + 'Shoe'], tm); } }
    this.geo.boundingSphere.center.copy(d.p.pelvis.pos).y += 0.1; if (this.head.geometry !== H.geometry) this.head.geometry = H.geometry;
  }
  // the light where they are
  tint(c, k) { this.light.lerp(c, k); this.mat.color.copy(this.light); this.d.headMesh.material.color.copy(this.skin0).multiply(this.light); }
  dispose() { this.mesh.removeFromParent(); this.head.removeFromParent(); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); this.kmat.dispose(); for (const t of this.own) t.dispose(); for (const l of Object.values(this.real)) for (const m of l) m.geometry.dispose(); }
}

// ------------------------------------------------------------------ putting a body in a pose
// Pose (all in metres at the person's own scale; x to their left, y up, z ahead, from where they stand):
//   pel [x, y, z], lean (forward), side, twist (shoulders), hy / hp (head turn and nod), hips (turn of the hips)
//   foot: { L: [x, y, z], R } (ankles), knee: how far the knees fall outward
//   hand: { L: { p: world V3, q: world Quaternion, n: the hand's pose, el: how far the elbow hangs out, b: [x,y,z] in the body's own frame instead of p } }
const R3 = { neck: [0, 0.52, 0], chest: [0, 0.32, 0.1], lSh: [-0.19, 0.47, 0], rSh: [0.19, 0.47, 0] };
export class Puppet {
  constructor(d) {
    this.d = d; this.x = d.root.x; this.z = d.root.z; this.y = d.base ?? 0; this.yaw = d.yaw; this.k = 1; this.q = { yaw: new Q(), t: new Q(), h: new Q() };
    this.T = Object.fromEntries(Object.keys(d.p).map(k => [k, new V3()])); this.from = null; this.hands = { L: { pos: new V3(), q: new Q(), n: 'relax' }, R: { pos: new V3(), q: new Q(), n: 'relax' } };
    this.P = { pel: [0, 0.98, 0], lean: 0, side: 0, twist: 0, hy: 0, hp: 0, hips: 0, knee: 0, foot: { L: [0.12, 0.07, 0], R: [-0.12, 0.07, 0] }, hand: { L: null, R: null } };
    this.fem = d.female ? 0.9 : 1; this.headQ = new Q(); this.R = null;
  }
  // body space -> the room
  at(v, out = new V3()) { const s = this.d.s, c = Math.cos(this.yaw), n = Math.sin(this.yaw), x = v[0] * s, z = v[2] * s; return out.set(this.x + x * c + z * n, this.y + v[1] * s, this.z - x * n + z * c); }
  // from here, ease into whatever pose comes next
  blend(secs = 0.5) { const p = this.d.p; this.from ??= {}; for (const k in p) (this.from[k] ??= new V3()).copy(p[k].pos); this.k = 0; this.kr = 1 / secs; }
  solve(dt) {
    const d = this.d, s = d.s, P = this.P, T = this.T, Qy = this.q.yaw.setFromAxisAngle(Y, this.yaw + P.hips), f = this.fem;
    this.at(P.pel, T.pelvis); const hw = 0.1 * (d.female ? 1.1 : 1);
    for (const [n, x] of [['lHip', -hw], ['rHip', hw]]) T[n].set(x * s, -0.04 * s, 0).applyQuaternion(Qy).add(T.pelvis);
    const Qt = this.q.t.setFromAxisAngle(Y, this.yaw + P.twist).multiply(tq.setFromAxisAngle(X, P.lean)).multiply(tq.setFromAxisAngle(Z, P.side));
    for (const n in R3) { const r = R3[n]; T[n].set(r[0] * s * (n[1] === 'S' ? f : 1), r[1] * s, r[2] * s).applyQuaternion(Qt).add(T.pelvis); }
    // head: carries some of the lean, then nods and turns on its own
    const Qh = this.q.h.setFromAxisAngle(Y, this.yaw + P.twist).multiply(tq.setFromAxisAngle(X, P.lean * 0.55)).multiply(tq.setFromAxisAngle(Z, P.side * 0.5));
    T.head.set(0, 0.18 * s, 0).applyQuaternion(tq.copy(Qh).multiply(_hq.setFromAxisAngle(X, P.hp * 0.45))).add(T.neck); this.headQ.copy(Qh).multiply(tq.setFromAxisAngle(Y, P.hy)).multiply(tq.setFromAxisAngle(X, P.hp));
    // arms
    for (const S of ['L', 'R']) {
      const l = LIMB[S], sg = S === 'L' ? 1 : -1, h = P.hand[S], A = T[l + 'Sh'], E = T[l + 'Elbow'], W = T[l + 'Hand'], l1 = d.bone[l + 'UpperArm'].len, l2 = d.bone[l + 'Forearm'].len, H = this.hands[S];
      if (h?.p) W.copy(h.p); else if (h?.b) this.at(h.b, W); else this.at([0.25 * sg * f + P.pel[0], P.pel[1] - 0.09, P.pel[2] + 0.05], W);
      const el = h?.el ?? 0.35, up = h?.eu ?? 0; a3.set(sg * el, -1 + up, -(h?.eb ?? 0.35)).applyQuaternion(Qt); ik(A, W, l1, l2, a3, E);
      H.n = h?.n ?? 'relax'; if (h?.q) H.q.copy(h.q); else { b3.subVectors(W, E).normalize(); a3.set(-sg, h?.palm ?? 0, 0).applyQuaternion(Qt); handQuat(S, b3, a3, H.q); }
    }
    // legs
    for (const S of ['L', 'R']) { const l = LIMB[S], sg = S === 'L' ? 1 : -1, Ft = T[l + 'Foot'], K = T[l + 'Knee']; this.at(P.foot[S], Ft); a3.set(sg * (0.12 + P.knee), 0.05, 1).applyQuaternion(Qy); ik(T[l + 'Hip'], Ft, d.bone[l + 'Thigh'].len, d.bone[l + 'Shin'].len, a3, K); }
    // write it into the body
    let k = 1; if (this.k < 1) { this.k = Math.min(1, this.k + dt * this.kr); k = ease(this.k); }
    for (const n in T) { const p = d.p[n]; if (k < 1) p.pos.lerpVectors(this.from[n], T[n], k); else p.pos.copy(T[n]); p.prev.copy(p.pos); }
    for (const S of ['L', 'R']) this.hands[S].pos.copy(d.p[LIMB[S] + 'Hand'].pos);
  }
  // the same pose as targets for the physics, should it take over
  targets() { const d = this.d; if (!this.R) { this.R = {}; for (const k in d.p) this.R[k] = [0, 0, 0]; this.R0 = d.R; } const s = d.s, c = Math.cos(this.yaw), n = Math.sin(this.yaw); for (const k in this.T) { const v = this.T[k], x = v.x - this.x, z = v.z - this.z, r = this.R[k]; r[0] = (x * c - z * n) / s; r[1] = (v.y - this.y) / s; r[2] = (x * n + z * c) / s; } d.R = this.R; }
}
const _hq = new Q(), i1 = new V3(), i2 = new V3();
// the middle joint of a two-bone limb from A to W (W is pulled in if it's out of reach), bending toward pole
export function ik(A, W, l1, l2, pole, out) {
  i1.subVectors(W, A); let L = i1.length(); const m = (l1 + l2) * 0.998; if (L > m) { W.copy(A).addScaledVector(i1, m / L); L = m; } else if (L < Math.abs(l1 - l2) + 0.02) L = Math.abs(l1 - l2) + 0.02; i1.normalize();
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); i2.copy(pole).addScaledVector(i1, -pole.dot(i1)); if (i2.lengthSq() < 1e-8) i2.set(0, -1, 0); i2.normalize();
  return out.copy(A).addScaledVector(i1, x).addScaledVector(i2, h);
}

// ------------------------------------------------------------------ clothes
// The body's own cloth, dyed its colour, with something painted over it.
export function dye(mesh, w, h, paint, color = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), m = mesh.material, im = m.map?.image;
  g.fillStyle = '#' + (color == null ? m.color : new THREE.Color(color)).getHexString(); g.fillRect(0, 0, w, h); paint?.(g, w, h);
  if (im) { g.globalCompositeOperation = 'multiply'; g.drawImage(im, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; } return c;
}
// checks: two or three colours crossing, over a whole body or down a sleeve
export const plaid = (a, b, line, n = 8) => (g, w, h) => {
  const s = w / Math.round(n * w / 512), q = s / 4; g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.55; g.fillStyle = b; for (let x = 0; x < w; x += s) g.fillRect(x, 0, s * 0.5, h); for (let y = 0; y < h; y += s) g.fillRect(0, y, w, s * 0.5);
  g.globalAlpha = 0.5; g.fillStyle = line; for (let x = 0; x < w; x += s) { g.fillRect(x + s * 0.23, 0, 1.6, h); g.fillRect(x + s * 0.74, 0, 1.6, h); } for (let y = 0; y < h; y += s) { g.fillRect(0, y + s * 0.23, w, 1.6); g.fillRect(0, y + s * 0.74, w, 1.6); }
  g.globalAlpha = 0.12; g.fillStyle = '#000'; for (let i = 0; i < w + h; i += 3) g.fillRect(i % w, 0, 1, h); g.globalAlpha = 1;
};
// a waistcoat over the shirt: the trunk's own shape a little further out, open down the front
export function vestGeo(d, o = {}) {
  const src = d.torsoMesh.geometry, P = src.attributes.position, N = src.attributes.normal, pos = [], nor = [], uv = [], idx = [], out = o.out ?? 0.011, R0 = o.from ?? 3, R1 = o.to ?? 25, open = o.open ?? 0.3, rows = []; if (P.count !== 27 * 37 + 2) return null;
  for (let j = R0; j <= R1; j += 2) rows.push(j); if (rows[rows.length - 1] !== R1) rows.push(R1);
  // round the back from one front edge to the other (9 = the middle of the front, 27 = the back)
  const gap = j => open * (0.75 + 0.9 * Math.max(0, (j - 14) / 11)) * 36 / TAU, W = 20;
  rows.forEach(j => { for (let i = 0; i <= W; i++) { const a = 9 + gap(j) + (36 - 2 * gap(j)) * i / W, i0 = Math.floor(a), t = a - i0, A = j * 37 + i0 % 36, B = j * 37 + (i0 + 1) % 36, v = k => lerp(P.array[A * 3 + k], P.array[B * 3 + k], t), n = k => lerp(N.array[A * 3 + k], N.array[B * 3 + k], t), nl = Math.hypot(n(0), n(2)) || 1, e = out + (i === 0 || i === W ? 0.002 : 0); pos.push(v(0) + n(0) / nl * e, v(1) + (j === R1 ? 0.006 : 0), v(2) + n(2) / nl * e); nor.push(n(0), n(1), n(2)); uv.push(a / 36 % 1.0001, (j - R0) / (R1 - R0)); } });
  // (the picture runs on past its own edge at the side seam: the u's are kept rising and the back patch sits in the middle)
  for (let k = 0; k < uv.length; k += 2) { const i = k / 2 % (W + 1); uv[k] = 1 - i / W; }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i, b = a + W + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// the leather (or denim) for it, with whatever goes on the back in the middle third
export function vestCloth(base, back = null, o = {}) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 900; i++) { const l = Math.random() < 0.5; g.fillStyle = l ? 'rgba(255,245,230,.05)' : 'rgba(0,0,0,.14)'; g.fillRect(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 14, 1 + Math.random() * 2); }
  for (const [x, y, r] of [[60, 120, 60], [450, 120, 60], [256, 225, 120], [150, 60, 50], [360, 60, 50]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,240,220,.09)'); q.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 256); }
  g.strokeStyle = o.stitch ?? 'rgba(0,0,0,.6)'; g.lineWidth = 2; for (const x of [4, 508, 128, 384]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.beginPath(); g.moveTo(128, 70); g.lineTo(384, 70); g.stroke(); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 248, 512, 8);
  for (const x of [34, 428]) { g.strokeRect(x, 168, 50, 46); g.strokeRect(x, 70, 50, 14); } back?.(g); return c;
}
// the CINDER HOUNDS: a top rocker, the badge, a bottom rocker (middle at 256, 120)
export const hounds = (role = 'HOLLOW PINE') => g => {
  const arc = (s, r, y, up) => { g.save(); g.translate(256, y); g.font = 'bold 21px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = s.length, st = 0.165; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * st; g.save(); g.rotate(up ? a : -a); g.translate(0, up ? -r : r); g.fillText(s[i], 0, 0); g.restore(); } g.restore(); };
  const band = (r, y, up, w) => { g.beginPath(); g.arc(256, y, r, up ? -PI / 2 - w : PI / 2 - w, up ? -PI / 2 + w : PI / 2 + w); g.lineWidth = 31; g.strokeStyle = '#e8dcc0'; g.stroke(); g.lineWidth = 26; g.strokeStyle = '#5a1410'; g.stroke(); };
  g.save(); g.translate(256, 120); g.scale(0.78, 0.94); g.translate(-256, -120); band(104, 138, true, 1.06); g.fillStyle = '#f0e6cc'; arc('CINDER HOUNDS', 104, 138, true); band(104, 92, false, 0.95); g.fillStyle = '#f0e6cc'; arc(role, 104, 92, false);
  // the hound: a lean head in profile, ears back, coals for an eye
  g.save(); g.translate(256, 116); g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(0, 0, 47, 0, TAU); g.fill(); g.fillStyle = '#16120f'; g.beginPath(); g.arc(0, 0, 43, 0, TAU); g.fill();
  g.fillStyle = '#b0a894'; g.beginPath(); g.moveTo(-36, 6); g.lineTo(-30, -4); g.lineTo(-8, -12); g.lineTo(0, -22); g.lineTo(26, -34); g.lineTo(16, -16); g.lineTo(26, 4); g.lineTo(22, 34); g.lineTo(6, 22); g.lineTo(-6, 14); g.lineTo(-14, 16); g.lineTo(-30, 14); g.closePath(); g.fill();
  g.fillStyle = '#16120f'; g.beginPath(); g.moveTo(-30, 8); g.lineTo(-8, 5); g.lineTo(-12, 10); g.lineTo(-26, 12); g.closePath(); g.fill(); g.fillStyle = '#f0e6cc'; for (const x of [-26, -21, -15]) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 3, 8); g.lineTo(x + 1.5, 12); g.fill(); }
  g.fillStyle = '#ff6a1c'; g.beginPath(); g.ellipse(-3, -8, 4.5, 2.6, -0.4, 0, TAU); g.fill(); g.fillStyle = '#c8401a'; for (let i = 0; i < 7; i++) { const x = -28 + i * 9.5; g.beginPath(); g.moveTo(x - 5, 42); g.quadraticCurveTo(x - 2, 30, x, 24 - (i % 2) * 5); g.quadraticCurveTo(x + 2, 32, x + 5, 42); g.fill(); } g.restore(); g.restore();
};
// a cap, a trucker's or a plain one; or a bandanna. In the head's own space.
export function capGeo(PB, kind, col, col2 = col) {
  const b = new PB(), R = 0.099;
  if (kind === 'band') { b.lathe('fabric', col, [[R + 0.004, 0.028], [R + 0.006, 0.05], [R * 0.93, 0.088], [R * 0.62, 0.118], [R * 0.2, 0.132], [0, 0.133]], { seg: 18, sz: 1.16, z: -0.008, wear: 1 }); b.sphere('fabric', col, 0.016, { x: 0, y: 0.03, z: -0.128, ws: 6, hs: 5 }); b.box('fabric', col, 0.03, 0.09, 0.006, { x: 0.012, y: -0.018, z: -0.134, rx: 0.15, rz: 0.2 }); b.box('fabric', col, 0.026, 0.07, 0.006, { x: -0.014, y: -0.01, z: -0.134, rx: 0.2, rz: -0.25 }); }
  else {
    b.lathe('fabric', { all: col }, [[R + 0.005, 0.034], [R + 0.007, 0.06], [R * 0.97, 0.098], [R * 0.66, 0.132], [R * 0.22, 0.147], [0, 0.148]], { seg: 18, sz: 1.15, z: -0.008, wear: 1 }); b.sphere('fabric', col2, 0.008, { y: 0.149, z: -0.008, ws: 6, hs: 4 });
    const pts = []; for (let i = 0; i <= 10; i++) { const a = -0.95 + 1.9 * i / 10; pts.push([Math.sin(a) * 0.1, 0.07 + Math.cos(a) * 0.1 + 0.018 * Math.cos(a * 1.4)]); } pts.push([0.07, 0.075], [0.035, 0.093], [0, 0.098], [-0.035, 0.093], [-0.07, 0.075]);
    b.ext('fabric', col2, pts, 0.004, { rx: PI / 2 + 0.16, y: 0.052, bevel: 0.001 });
    if (kind === 'trucker') b.box('plain', 0xe8e0cc, 0.06, 0.04, 0.003, { y: 0.083, z: 0.104, rx: -0.3 });
  } return b.done();
}

// ------------------------------------------------------------------ one of the people in tonight
const ABS = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), HQ = new Q(), w1 = new V3(), w2 = new V3(), w3 = new V3(), w4 = new V3(), q1 = new Q(), q2 = new Q();
export class Person {
  // o: { id, wear(d) -> clothes for Look, brain: { pose(p, dt), post?(p, dt), left?(p) }, exit: [x, z] a clear bit of floor to get up into }
  constructor(d, f, o) {
    this.d = d; this.f = f; this.o = o; this.id = o.id; this.brain = o.brain; this.pup = new Puppet(d); this.look = null; this.on = true; this.t = Math.random() * 50; this.seed = Math.random() * 100; this.low = false; this.vis = true; this.gone = false; this.ph = 0; this.walk = 0; this.lit = new THREE.Color(1, 1, 1); this.drink = null; this.seat = 0; this.lookAt = null; this.hy = 0; this.hp = 0; this.K = {};
    f.calm = (d, f, me, dist, toYou, dt) => { f.waveT = (f.waveT ?? 0) - dt; const L = Math.hypot(f.home.x - me.x, f.home.z - me.z); d.seated = this.on && !!this.seat; if (!this.on && L > 0.45) { d.goal = { x: f.home.x, z: f.home.z }; d.goalSpeed = 0.75; } else d.faceYaw = f.home.yaw; };
  }
  get name() { return this.id; }
  build() { const d = this.d, w = this.o.wear?.(d) ?? {}; d.sync(); this.look = new Look(d, w, d.group); this.skin = new THREE.Color(d.skin); }
  // whether they're ours to move just now
  ours(C) { const d = this.d, f = this.f; return d.alive && f.state === 'calm' && d.state === 'stand' && !d.heldBy && !(d.fireT > 0) && !f.fighting && f.fear < 0.05 && (!d.cup || this.settled(C)) && !C.busy(d, f) && !(this.moved && this.brain.once) && !this.look?.hurt(); }
  // back to what they were doing, with the drink they've been given
  settled(C) { const q = this.f.chm; return this.f.role !== 'bartender' && (this.f.stay || !(q?.lv > 0)) && !this.d.cup.sip; }
  // the glass somebody handed them becomes the one they're drinking from
  keep(C) {
    const d = this.d, g = d.cup.g, a = g.pos.clone(), o = this.drink, K = g.drink ?? 'beer'; C.unhand(d); if (g.gone) return; const was = o?.g; if (was && !was.gone) C.LQ.removeGlass(was); if (o) { o.on = false; o.g = null; }
    const n = this.drink = new Drink(this, K, { side: o?.S ?? 'R', at: o?.at?.toArray(), held: o && o.at ? null : o?.held ?? [-0.17, 1.06, 0.3], every: 9 }); n.g = g; n.F = CU.fit(g.type, sideOf(n.S)); g.mode = 'folk'; g.owner = d; g.seen = g.keep = true; n.gl = { a, t: 0 }; n.t = 0.56; n.took = false;
  }
  // noticing you, and what they do about it without leaving their place
  social(dt, C) {
    const d = this.d, q = this.f.chm, P = this.pup.P, g = d.gest, y0 = P.pel[1] - 0.97; if (q && this.f.state === 'calm' && (q.lv > 0 || q.seen > 0) || this.stareT > 0) this.watch(C.head); if (this.stareT > 0) this.stareT -= dt;
    if (!g) return; const t = g.t, k = ease(t / 0.3) * (1 - ease((t - g.dur + 0.35) / 0.35)), S = this.drink?.on && this.drink.S === 'L' && this.drink.k > 0.02 ? 'R' : this.drink?.on && this.drink.k > 0.02 ? 'L' : 'R', s = S === 'L' ? 1 : -1;
    const hand = (b, fi, n, name = 'relax', el = 0.5) => { const u = this.pup, w = P.hand[S]; u.at([b[0], b[1] + y0, b[2]], w3); if (w?.p) w3.lerp(w4.copy(w.p), 1 - k); else if (w?.b) w3.lerp(u.at(w.b, w4), 1 - k); const c = Math.cos(u.yaw), m = Math.sin(u.yaw), r = (v, o) => o.set(v[0] * c + v[2] * m, v[1], -v[0] * m + v[2] * c); const nm = k > 0.5 || !w?.n ? name : w.n; this.lay(S, w3, r(fi, w1), r(n, w2), nm, { el }); };
    switch (g.k) {
      case 'no': P.hy += Math.sin(t * 9) * 0.4 * k; hand([s * 0.2 + Math.sin(t * 8) * 0.04, 1.2, 0.36], [0, 0.95, 0.3], [0, 0, 1], 'flat'); break;
      case 'nod': P.hp += (0.5 - 0.5 * Math.cos(t * 12)) * 0.3 * k; break;
      case 'away': P.hy += (g.side ?? 1) * 0.8 * k; P.hp += 0.08 * k; this.lookAt = null; break;
      case 'ew': P.lean -= 0.12 * k; P.hy += 0.5 * k; break;
      case 'wave': hand([s * (0.3 + Math.sin(t * 9) * 0.07), 1.62, 0.2], [s * Math.sin(t * 9) * 0.4, 1, 0.1], [0, 0, 1], 'flat', 0.7); break;
      case 'hair': hand([s * 0.13, 1.58, 0.1], [-s * 0.2, 0.9, -0.4], [-s, 0, -0.1], 'relax', 0.8); P.hp += 0.1 * k; break;
      case 'laugh': P.lean -= 0.07 * k; P.hp -= 0.16 * k; P.pel[1] += Math.sin(t * 21) * 0.004 * k; break;
      case 'lean': P.lean += 0.13 * k; P.hp -= 0.08 * k; break;
    }
  }
  tick(dt, C) {
    const d = this.d, f = this.f, u = this.pup; this.t += dt; if (!this.look) this.build();
    const mine = this.ours(C), L = this.look;
    if (this.scr) this.scramble(dt);
    else if (mine && !this.on) { const p = d.p.pelvis.pos; if (Math.hypot(p.x - u.x, p.z - u.z) < 0.5) { this.on = true; u.blend(0.8); } }
    else if (!mine && this.on) this.letGo(C); if (mine && this.on && d.cup) this.keep(C);
    if (!this.on && this.back && f.state === 'calm' && f.fear < 0.05 && !(f.chm?.lv > 0) && !f.chm?.leave) { f.home.x = this.back.x; f.home.z = this.back.z; f.home.yaw = this.back.yaw; } else if (this.on) this.back = null;
    if (!this.on && this.drink?.on && (f.state !== 'calm' || f.fear > 0.05 || !d.alive)) this.drink.drop(false);
    const hd = C.head, dx = hd.x - u.x, dz = hd.z - u.z; this.dist = Math.hypot(dx, dz);
    if (this.on && !this.scr) {
      // close enough to touch: awake, so you can
      if (this.dist < 1.1 && C.reach(d)) f.waveT = Math.max(f.waveT ?? 0, 0.6);
      const P = u.P; P.hand.L = P.hand.R = null; P.lean = P.side = P.twist = P.hy = P.hp = P.hips = P.knee = 0; this.seat = 0; this.skip = null;
      this.stand(); this.brain.pose?.(this, dt, C); if (this.drink) this.drink.raise = lerp(this.drink.raise ?? 0, f.chm?.lv >= 0 && f.chm.did?.has('toast') && f.chm.act > C.clock() - 1.6 ? 1 : 0, Math.min(1, dt * 6)); this.drink?.tick(dt, C); this.social(dt, C); this.headTurn(dt, C);
      u.solve(dt); d.root.x = u.x; d.root.z = u.z; d.yaw = d.faceYaw = u.yaw; d.hold = true; d.seated = !!this.seat; f.home.x = u.x; f.home.z = u.z; f.home.yaw = u.yaw; d.goal = null;
      d.sync();
    }
    const full = L.hurt() || !!d.cup || !!d.gest && !this.on; if (full !== L.isFull) L.full(full);
    if ((this.litT = (this.litT ?? 0) - dt) <= 0) { this.litT = 0.25 + Math.random() * 0.1; const p = d.p.chest.pos; C.lightAt(p.x, p.y, p.z, this.lit); this.vis = C.sees(d.p.head.pos); L.tint(this.lit, this.lit0 ? 0.5 : 1); this.lit0 = true; this.low = C.all ? false : this.low ? this.dist > 3.1 : this.dist > 3.6; }
    if (!full) { L.mesh.visible = L.head.visible = this.vis; if (this.vis) { L.update(this.on || this.scr ? u.headQ : null); this.drawHands(C); } }
    this.brain.post?.(this, dt, C);
  }
  drawHands(C) {
    const d = this.d, u = this.pup, c = col2.copy(this.skin).multiply(this.look.light);
    for (const S of ['L', 'R']) {
      if (this.skip === S || this.skip === 'LR') continue; const l = LIMB[S];
      if (this.on) { const H = u.hands[S]; C.hands.put(H.n, S, H.pos, H.q, d.s, c, this.low); }
      else { const a = d.p[l + 'Elbow'].pos, b = d.p[l + 'Hand'].pos; w1.subVectors(b, a).normalize(); w2.subVectors(d.p.lSh.pos, d.p.rSh.pos).normalize(); if (S === 'R') w2.negate(); w2.addScaledVector(w1, -w1.dot(w2)); if (w2.lengthSq() < 1e-3) w2.set(w1.y, -w1.x, 0.1); handQuat(S, w1, w2, HQ); C.hands.put('relax', S, b, HQ, d.s, c, this.low); }
    }
  }
  // ---- leaving it all behind
  letGo(C) {
    const d = this.d, f = this.f; this.on = false; this.path = null; if (f.state === 'calm' && f.fear < 0.05 && d.alive) this.back = { x: this.pup.x, z: this.pup.z, yaw: this.pup.yaw }; this.brain.left?.(this, C);
    // wandering off to talk to you: a glass in the hand comes along, one on the table waits there
    const D = this.drink, easy = f.state === 'calm' && f.fear < 0.05 && d.alive && d.state === 'stand' && !d.heldBy; if (easy && D?.on && D.g && D.held && !d.cup && C.give) { const g = D.g; D.on = false; D.g = null; if (!C.give(d, g.drink ?? D.kind, g.fill, g)) C.LQ.removeGlass(g); } else if (!(easy && D?.on && D.at && D.k < 0.02)) D?.drop(!easy);
    d.seated = false;
    const up = this.seat || (d.base ?? 0) > 0.1, ex = this.exit ?? this.o.exit;
    if (d.alive && d.state === 'stand' && !d.heldBy && !(d.fireT > 0) && ex && up) { this.scr = { t: 0, T: 0.55 + Math.random() * 0.25, x: this.pup.x, z: this.pup.z, b: d.base ?? 0, hp: d.hp, ex, pel: this.pup.P.pel.slice(), yaw: this.pup.yaw }; this.pup.blend(0.25); this.pup.y = d.base ?? 0; }
    this.wasUp = up; this.seat = 0;
  }
  // up off the seat (or down off the stage) and on to clear floor, before their own legs take them
  scramble(dt) {
    const s = this.scr, d = this.d, u = this.pup; s.t += dt; const k = ease(s.t / s.T), P = u.P;
    if (!d.alive || d.state !== 'stand' || d.heldBy || d.hp < s.hp - 0.5 || s.t >= s.T) { const there = s.t >= s.T; d.root.x = u.x; d.root.z = u.z; if (there || k > 0.5) { d.base = 0; if (this.f.baseY) this.f.baseY = 0; } this.scr = null; this.f.home = { x: s.ex[0], z: s.ex[1], yaw: u.yaw }; this.moved = true; for (const n in d.p) d.p[n].prev.copy(d.p[n].pos); return; }
    u.x = lerp(s.x, s.ex[0], k); u.z = lerp(s.z, s.ex[1], k); u.y = lerp(s.b, 0, k * k) ; const a = Math.atan2(s.ex[0] - s.x, s.ex[1] - s.z); u.yaw = s.yaw + wrapPi(a - s.yaw) * ease(k * 1.6);
    P.hand.L = P.hand.R = null; P.pel = [0, lerp(s.pel[1], 0.95, ease(k * 1.5)), 0]; P.lean = 0.35 * Math.sin(k * PI); P.twist = P.side = P.hy = P.hp = P.hips = 0; const st = Math.sin(k * PI * 2) * 0.24; P.foot = { L: [0.11, 0.07 + Math.max(0, Math.cos(k * PI * 2)) * 0.1, st], R: [-0.11, 0.07 + Math.max(0, -Math.cos(k * PI * 2)) * 0.1, -st] };
    P.hand.L = { b: [0.28, 1.05, 0.3] }; P.hand.R = { b: [-0.28, 1.0, 0.25] }; u.solve(dt); d.root.x = u.x; d.root.z = u.z; d.yaw = d.faceYaw = u.yaw; d.base = u.y; d.sync();
  }
  // ---- things to do with a body
  stand(o = {}) { const P = this.pup.P, t = this.t, k = this.seed, w = Math.sin(t * 0.31 + k) * 0.022 + Math.sin(t * 0.13 + k * 2) * 0.014, s = o.spread ?? 0.115, f = this.d.female ? 0.85 : 1; P.pel = [w, 0.968 + Math.sin(t * 1.5 + k) * 0.002, 0]; P.side = -w * 1.1; P.hips = Math.sin(k) * 0.08; P.foot.L = [s * f, 0.07, 0.03 * Math.sin(k * 3)]; P.foot.R = [-s * f, 0.07, 0.05 * Math.cos(k * 2)]; P.knee = 0.1; P.lean = 0.015 + Math.sin(t * 1.5 + k) * 0.006; }
  // sitting at a height (a seat's top, in metres above their floor)
  sit(h, o = {}) { const P = this.pup.P, s = this.d.s, t = this.t, k = this.seed; this.seat = h; const y = h / s + 0.085, rail = o.rail ? o.rail / s + 0.07 : 0.07, kn = o.out ?? 0.40; P.pel = [0, y, o.back ?? 0]; P.lean = (o.lean ?? 0.05) + Math.sin(t * 1.4 + k) * 0.007; P.side = Math.sin(t * 0.23 + k) * 0.03; P.knee = o.knee ?? 0.22; const fx = o.fx ?? 0.13; P.foot.L = [fx, rail, (o.fz ?? kn - 0.02) + Math.sin(k) * 0.05]; P.foot.R = [-fx, rail, (o.fz ?? kn - 0.02) - Math.sin(k) * 0.05]; P.hips = 0; }
  // walking: amt 0..1 of a stride, the feet keep up with the ground
  gait(dt, v) { const P = this.pup.P; this.walk += (Math.min(1, v / 0.9) - this.walk) * Math.min(1, dt * 8); this.ph += v * dt / 1.32 * TAU / this.d.s; const a = this.walk, p = this.ph, f = (o, x) => [x, 0.07 + Math.max(0, Math.cos(p + o)) * 0.085 * a, Math.sin(p + o) * 0.31 * a]; if (a < 0.02) return; P.foot.L = f(0, 0.085); P.foot.R = f(PI, -0.085); P.pel[1] = 0.955 + Math.cos(p * 2) * 0.014 * a; P.lean = 0.05 * a; P.twist = -Math.sin(p) * 0.1 * a; P.hips = Math.sin(p) * 0.08 * a; P.hand.L ??= { b: [0.26, 0.9 + 0.02 * a, 0.04 - Math.sin(p) * 0.2 * a], eb: 0.7 }; P.hand.R ??= { b: [-0.26, 0.9 + 0.02 * a, 0.04 + Math.sin(p) * 0.2 * a], eb: 0.7 }; }
  // go somewhere; true once they're there (and facing yaw)
  go(x, z, dt, C, yaw = null, speed = 0.95) {
    const u = this.pup; if (!this.path || this.to?.[0] !== x || this.to?.[1] !== z) { this.to = [x, z]; const p = C.navPath?.(u.x, u.z, x, z) ?? [{ x, z }]; this.path = p.map(q => [q.x, q.z]); if (this.path.length > 1 && Math.hypot(this.path[0][0] - u.x, this.path[0][1] - u.z) < 0.35) this.path.shift(); this.path[this.path.length - 1] = [x, z]; }
    const n = this.path[0], dx = n[0] - u.x, dz = n[1] - u.z, L = Math.hypot(dx, dz), last = this.path.length === 1;
    if (L < (last ? 0.02 : 0.2)) { if (!last) { this.path.shift(); return this.go(x, z, dt, C, yaw, speed); } this.gait(dt, 0); this.v = 0; return yaw == null || this.face(yaw, dt, 5); }
    const a = Math.atan2(dx, dz), off = Math.abs(wrapPi(a - u.yaw)), want = speed * (last ? clamp(L / 0.35, 0.35, 1) : 1) * clamp(1.4 - off, 0.15, 1); this.v = (this.v ?? 0) + (want - (this.v ?? 0)) * Math.min(1, dt * 5); const st = Math.min(L, this.v * dt); u.x += dx / L * st; u.z += dz / L * st;
    if (last && L < 0.3 && yaw != null) this.face(yaw, dt, 4); else this.face(a, dt, 6); this.gait(dt, this.v); return false;
  }
  face(yaw, dt, k = 4) { const u = this.pup, e = wrapPi(yaw - u.yaw), m = k * dt; u.yaw = wrapPi(u.yaw + clamp(e * Math.min(1, dt * k * 1.6), -m, m)); return Math.abs(e) < 0.06; }
  // where they're looking: a point in the room, eased
  watch(v) { this.lookAt = v; }
  headTurn(dt) { const P = this.pup.P, u = this.pup, v = this.lookAt; let y = 0, p = 0; if (v) { const d = this.d, dx = v.x - u.x, dz = v.z - u.z, h = d.p.head.pos; y = clamp(wrapPi(Math.atan2(dx, dz) - u.yaw - P.twist), -1.15, 1.15); p = clamp(-Math.atan2(v.y - h.y, Math.hypot(dx, dz)), -0.5, 0.75); } else { y = Math.sin(this.t * 0.37 + this.seed) * 0.18; p = 0.04; } const k = 1 - Math.exp(-dt * 5.5); this.hy += (y - this.hy) * k; this.hp += (p - this.hp) * k; P.hy += this.hy; P.hp += this.hp; }
  // the hands and the glass
  arm(S, b, o = {}) { this.pup.P.hand[S] = { b, ...o }; }
  // a hand laid on something: the wrist at p, fingers along f, palm on n (world)
  lay(S, p, f, n, name = 'flat', o = {}) { const K = this.K[S] ??= { p: new V3(), q: new Q() }; K.p.copy(p); handQuat(S, f, n, K.q); this.pup.P.hand[S] = { ...o, p: K.p, q: K.q, n: name }; }
}
const col2 = new THREE.Color();

// ------------------------------------------------------------------ a drink of their own
const FITS = {}, F3 = new V3(), U3 = new V3(), E3 = new V3(), B0 = new V3(), B9 = new V3(), M3 = new V3(), HP = new V3(), HQ2 = new Q(), RG = new V3(), UPV = new V3(0, 1, 0), RQ = new Q();
const wristOf = { R: () => CU.WRIST, L: () => WR.left };
// how far down a longneck lies when the beer's that low
export const BOTTLE = { r: 0.0305, h: 0.23 };
export class Drink {
  // at: where it stands (foot, world) when it's put down; or held: [x, y, z] in front of them when they keep hold of it
  constructor(p, kind, o) { this.p = p; this.kind = kind; this.S = o.side ?? 'R'; this.at = o.at ? new V3(...o.at) : null; this.held = o.held ?? null; this.fill = 0.35 + Math.random() * 0.6; this.next = 1 + Math.random() * 8; this.every = o.every ?? 11; this.t = -1; this.k = 0; this.pos = new V3(); this.q = new Q(); this.g = null; this.bottle = kind === 'bottle'; this.F = CU.fit(this.bottle ? 'bottle' : 'pint', sideOf(this.S)); this.busy = false; this.on = true; if (this.at) this.pos.copy(this.at); }
  type() { return this.bottle ? 'bottle' : this.g?.type ?? 'pint'; }
  make(C) { if (this.bottle || this.g || !C.LQ) return; this.g = C.LQ.makeGlass(this.kind, this.fill); this.g.mode = 'folk'; this.g.owner = this.p.d; this.g.seen = true; this.g.keep = true; this.F = CU.fit(this.g.type, sideOf(this.S)); CU.baked(this.g.type); }
  now() { if (this.t < 0) this.next = 0; }
  drop(hard) { this.on = false; const g = this.g, held = this.k > 0.02 || this.held; if (g && !g.gone) { g.owner = null; if (!held) g.mode = 'rest'; else if (hard) this.C?.LQ.release(g, w1.set((Math.random() - 0.5) * 1.6, 0.6, (Math.random() - 0.5) * 1.6)); else { g.mode = 'free'; g.vel.set(0, 0, 0); } this.g = null; } else if (this.bottle && held) this.C?.smashBottle?.(this); }
  tick(dt, C) {
    if (!this.on) return; this.C = C; this.make(C); const p = this.p, d = p.d, u = p.pup, P = u.P, g = this.g, sg = this.S === 'L' ? 1 : -1, s = d.s; if (g?.gone) { this.on = false; return; }
    const R = this.bottle ? { h: BOTTLE.h, r1: 0.0135, grip: 0.06 } : C.LQ.GLASS[g.type], fill = this.bottle ? this.fill : g.fill;
    if (this.t < 0) { if (!this.busy && (this.next -= dt) <= 0) { if (fill > 0.04) { this.t = 0; this.took = false; } else { this.next = 25; if (!this.bottle) { g.fill = 0.95; g.foam = C.LQ.DRINK[this.kind].foam ?? 0; } else this.fill = 0.95; } } } else { this.t += dt; if (this.t > 4.6) { this.t = -1; this.next = this.every * (0.5 + Math.random()); } }
    // where it lives
    const c = Math.cos(u.yaw), n = Math.sin(u.yaw), hold = !!this.held; RG.set(c * sg, 0, -n * sg); F3.set(n, 0, c); if (hold) u.at(this.held, B0); else B0.copy(this.at);
    // reach for it, up, over, down, put back
    if (this.gl) { const G = this.gl; G.t += dt / 0.55; if (G.t >= 1) this.gl = null; else B0.lerpVectors(G.a, B9.copy(B0), ease(G.t)); }
    if (this.raise > 0.02 && hold && this.t < 0) u.at([sg * 0.19, (P.pel[1] - 0.97) + 1.36, 0.44], B9), B0.lerp(B9, ease(this.raise));
    const t = this.t, reach = hold ? 1 : t < 0 ? 0 : ease(t / 0.55) * (1 - ease((t - 3.9) / 0.55)), up = t < 0 ? 0 : ease((t - 0.6) / 0.75) * (1 - ease((t - 2.9) / 0.8)), tip = t < 0 ? 0 : ease((t - 1.35) / 0.4) * (1 - ease((t - 2.6) / 0.35)); this.k = hold ? 1 : reach; this.up = up; P.hp -= 0.26 * tip; P.lean -= 0.05 * tip;
    U3.set(0, 1, 0); E3.copy(F3).multiplyScalar(-0.85).addScaledVector(RG, 0.5); E3.y = hold ? -0.15 : 0.1;
    if (up > 0) {
      const hq = q1.copy(u.headQ); M3.set(0, -0.0655 * s, 0.1015 * s).applyQuaternion(hq).add(d.p.head.pos);   // (lips)
      const a = 0.15 + ((this.bottle ? 0.75 + (1 - fill) * 0.85 : clamp(C.LQ.pourAngle(g.type, g.fill) + 0.05, 0.3, 1.2)) - 0.15) * tip; w2.set(0, 1, 0).multiplyScalar(Math.cos(a)).addScaledVector(F3, -Math.sin(a)); w3.copy(F3).negate().addScaledVector(w2, F3.dot(w2)).normalize();
      B9.copy(M3).addScaledVector(w2, -R.h + 0.003).addScaledVector(w3, -(R.r1 - 0.004)); w4.copy(RG).multiplyScalar(0.8).addScaledVector(F3, 0.1); w4.y = -0.55; w4.normalize();
      B0.lerp(B9, up).addScaledVector(F3, Math.sin(up * PI) * 0.07); U3.lerp(w2, up).normalize(); E3.normalize().lerp(w4, up);
      if (tip > 0.9 && !this.took) { this.took = true; const take = 0.07 + Math.random() * 0.08; if (g) { g.fill = Math.max(0.01, g.fill - take); g.foam *= 0.9; } else this.fill = Math.max(0.02, this.fill - take); }
    }
    if (!hold && up > 0 && up < 1) B0.y += Math.sin(up * PI) * 0.03;
    CU.turnFor(this.F, U3, E3.normalize(), this.q); this.pos.copy(B0); CU.handFromGlass(this.F, this.pos, this.q, HP, HQ2); const W = w1.copy(this.F.side === 'left' ? WR.left : WR.right).applyQuaternion(HQ2).add(HP);
    const K = this.K ??= { p: new V3(), q: new Q() };
    if (this.k > 0) { const was = P.hand[this.S], k = this.k; if (k < 1) { const H = this.rest ??= { p: new V3() }; if (was?.p) H.p.copy(was.p); else if (was?.b) u.at(was.b, H.p); else u.at([0.25 * sg, P.pel[1] - 0.05, P.pel[2] + 0.1], H.p); K.p.lerpVectors(H.p, W, k); if (was?.q) K.q.slerpQuaternions(was.q, HQ2, ease(k * 1.4)); else K.q.copy(HQ2); P.hand[this.S] = { p: K.p, q: was?.q || k > 0.5 ? K.q : undefined, n: k > 0.72 ? this.type() : was?.n ?? 'relax', el: 0.45 + 0.35 * up, eu: 0.25 * up }; } else { K.p.copy(W); K.q.copy(HQ2); P.hand[this.S] = { p: K.p, q: K.q, n: this.type(), el: 0.5 + 0.4 * up, eu: 0.3 * up }; } }
  }
  // after the arm has gone as far as it can: the glass goes with the hand
  place(C) { if (!this.on) return; const H = this.p.pup.hands[this.S]; if (this.k >= 0.999 && this.p.on) { const w = this.F.side === 'left' ? WR.left : WR.right; HQ2.copy(H.q); w2.copy(w).applyQuaternion(HQ2); HP.copy(H.pos).sub(w2); CU.glassFromHand(this.F, HP, HQ2, this.pos, this.q); } else if (!this.held) { this.pos.copy(this.at); this.q.copy(RQ.setFromAxisAngle(UPV, this.p.seed)); } if (this.g) { this.g.pos.copy(this.pos); this.g.quat.copy(this.q); this.g.awake = this.k > 0; } else if (this.bottle) C.bottle(this.pos, this.q); }
}

// ------------------------------------------------------------------ everybody
const BEER_PTS = [[0, 0], [0.028, 0], [0.0305, 0.005], [0.0305, 0.125], [0.027, 0.145], [0.0155, 0.172], [0.0128, 0.19], [0.0122, 0.218], [0.014, 0.219], [0.014, 0.23], [0.0105, 0.2305], [0, 0.222]];
export class Crowd {
  constructor() { this.list = []; this.io = null; }
  attach(io, map, o) { this.io = io; this.map = map; this.LQ = o.LQ; this.drop = o.drop; this.give = o.give; this.k = map.kitRef; this.group = map.dyn; this.hands = new Hands(this.group); this.head = new V3(); this.walls = null; this.navPath = io.navPath; this.btl = null; this.col = new THREE.Color(); }
  busy(d, f = d.folk) { const q = f.chm; return !!(f.sick || f.ew || f.srv || q && !f.stay && (q.lv > 0 || q.leave)); }
  clock() { return performance.now() / 1000; }
  unhand(d) { this.drop(d, 'put'); }
  lightAt(x, y, z, out) { return this.k.lightAt(x, y, z, out); }
  // is a hand of yours, or you, right up against them?
  reach(d) { const P = d.p; for (const h of this.io.hands()) { const p = h.pos; if (!p) continue; for (const n of ['lHand', 'rHand', 'head', 'chest', 'lElbow', 'rElbow', 'pelvis']) if (P[n].pos.distanceToSquared(p) < 0.1) return true; } return Math.hypot(P.pelvis.pos.x - this.head.x, P.pelvis.pos.z - this.head.z) < 0.62; }
  // anything solid and tall between you and there?
  between(a, b, tall = 1.9) {
    const W = this.io.world; if (this.wsrc !== W.boxes || this.wn !== W.boxes.length) { this.wsrc = W.boxes; this.wn = W.boxes.length; this.walls = W.boxes.filter(q => q.max.y - q.min.y >= tall && Math.max(q.max.x - q.min.x, q.max.z - q.min.z) > 0.5); } let n = 0;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; for (const q of this.walls) { let t0 = 0.01, t1 = 0.985, ok = true; for (const [o, v, lo, hi] of [[a.x, dx, q.min.x, q.max.x], [a.y, dy, q.min.y, q.max.y], [a.z, dz, q.min.z, q.max.z]]) { if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; } let s = (lo - o) / v, e = (hi - o) / v; if (s > e) [s, e] = [e, s]; if (s > t0) t0 = s; if (e < t1) t1 = e; if (t0 >= t1) { ok = false; break; } } if (ok) n++; } return n;
  }
  sees(p) { return this.all || !this.between(this.head, p) || !this.between(this.head, w1.set(p.x, p.y - 0.8, p.z), 1.9); }
  bottle(pos, q) { let m = this.btl; if (!m) { const g = new THREE.LatheGeometry(BEER_PTS.map(p => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), 12), P = g.attributes.position, C = []; for (let i = 0; i < P.count; i++) { const y = P.getY(i), l = y > 0.04 && y < 0.11, t = y > 0.2; C.push(...(t ? [0.75, 0.6, 0.25] : l ? [0.8, 0.72, 0.5] : [0.16, 0.07, 0.02])); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); m = this.btl = new THREE.InstancedMesh(g, new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x998866, shininess: 60 }), 40); m.frustumCulled = false; m.name = 'kit:bar:bottles'; m.count = 0; this.group.add(m); } if (m.count < 40) { m.setMatrixAt(m.count, tm.compose(pos, q, ONE)); m.setColorAt(m.count, this.lightAt(pos.x, pos.y, pos.z, this.col)); m.count++; } }
  add(d, f, o) { const p = new Person(d, f, o); this.list.push(p); return p; }
  by(id) { return this.list.find(p => p.id === id && !p.gone); }
  frame(dt) {
    const io = this.io; if (!io || !this.k) return; this.head.copy(io.headPos()); dt = Math.min(dt, 0.05);
    if (this.list.length) { const D = io.dummies, live = new Set(typeof D === 'function' ? D() : D); this.list = this.list.filter(p => { if (live.has(p.d)) return true; p.gone = true; p.look?.dispose(); return false; }); }
    this.hands.begin(); if (this.btl) this.btl.count = 0;
    for (const p of this.list) p.tick(dt, this);
    for (const p of this.list) p.drink?.place(this);
    this.hands.end(); if (this.btl) { this.btl.visible = this.btl.count > 0; this.btl.instanceMatrix.needsUpdate = true; if (this.btl.instanceColor) this.btl.instanceColor.needsUpdate = true; }
  }
}
export const CROWD = new Crowd();
