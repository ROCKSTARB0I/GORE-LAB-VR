// A hand round a glass, for each shape of glass: the palm laid on it and every finger and the thumb closed until it
// touches. The joints were worked out beforehand (the solver is in claude-work/club2/cuphand_solver.js): five glasses,
// five sets of numbers. The player's own jointed hand is posed with it as it is; for
// everybody else the posed hand is baked once into a plain mesh (and a light one for further away), so a patron's hand
// really is closed on the glass and costs nothing to keep there.
import * as THREE from '../vendor/three.module.js';
import * as AV from './avatar.js?v=65';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, RIG = AV.RIG, CH0 = RIG.CHAINS;
const UP = new V3(0, 1, 0), ONE = new V3(1, 1, 1);
// f: each finger's knuckle, middle joint, end joint and spread; tq t1 t2: the thumb; O: the middle of the glass at the
// height the hand goes round it, in a right hand's own space; th: how the glass lies across the palm; grip: that height
const S = (th, grip, O, tq, t1, t2, f) => ({ th, grip, O, J: { f, cup: 0.16, tq: new Q(...tq).normalize(), t1, t2, swell: 0.8 } });
const SOLVED = {
  pint: S(0.05, 0.080, [-0.0327, -0.0211, 0.049], [-0.2144, -0.3733, -0.1614, 0.888], 0.7391, 0.7316, [[0.6046, 0.8481, 0.6302, -0.001], [0.7331, 0.9063, 0.6911, -0.046], [0.7013, 0.8975, 0.6979, -0.016], [0.4779, 0.8522, 0.6203, 0.017]]),
  highball: S(0.06, 0.074, [-0.0275, -0.0211, 0.053], [-0.1749, -0.3598, -0.1077, 0.9101], 0.875, 1.0125, [[0.712, 0.9911, 0.7301, -0.001], [0.8383, 1.0286, 0.7799, -0.046], [0.801, 1.017, 0.7871, -0.016], [0.5998, 0.9539, 0.6901, 0.017]]),
  rocks: S(0.05, 0.046, [-0.0345, -0.0211, 0.049], [-0.2343, -0.3923, -0.1196, 0.8815], 0.875, 0.7406, [[0.5926, 0.8322, 0.619, -0.001], [0.7105, 0.88, 0.672, -0.046], [0.6732, 0.8638, 0.6727, -0.016], [0.3089, 0.9352, 0.6772, 0.017]]),
  shot: S(0.02, 0.036, [-0.0214, -0.0211, 0.039], [-0.0632, -0.1502, -0.1386, 0.9769], 0.475, 0.9203, [[0.6109, 1.1069, 0.8111, -0.001], [0.7903, 1.1922, 0.8986, -0.046], [0.7717, 1.1755, 0.9054, -0.016], [0.4813, 1.1072, 0.7954, 0.017]]),
  bottle: S(0.08, 0.060, [-0.0273, -0.0211, 0.057], [-0.1392, -0.4006, -0.1636, 0.8907], 0.6094, 1.0312, [[0.7436, 1.0333, 0.7596, -0.001], [0.8649, 1.0595, 0.8023, -0.046], [0.8279, 1.0494, 0.8112, -0.016], [0.7136, 0.9305, 0.674, 0.017]]),
};
const fits = new Map(), tm = new M4(), tm2 = new M4();
// side 'left' | 'right'. Glass space: foot at the origin, +y up.
export function fit(type, side) {
  const key = type + side; if (fits.has(key)) return fits.get(key);
  const o = SOLVED[type], s = side === 'left' ? 1 : -1, c = Math.cos(o.th), n = Math.sin(o.th), v = new V3();
  // the glass's own frame (A up it, F the way the fingers point before they curl, N out of the palm) against the hand's
  const A = new V3(0, 1, 0), F = new V3(0, 0, -1), N = new V3().crossVectors(A, F).multiplyScalar(-s);
  const Ar = RIG.toRoot(v.set(c, 0, -n), side, new V3(), 0), Fr = RIG.toRoot(v.set(-n, 0, -c), side, new V3(), 0), Nr = RIG.toRoot(v.set(0, -1, 0), side, new V3(), 0);
  tm.makeBasis(A, F, N); tm2.makeBasis(Ar, Fr, Nr).transpose();
  const q = new Q().setFromRotationMatrix(tm.multiply(tm2));   // hand = glass * q
  const out = { J: o.J, q, qi: q.clone().invert(), Ot: new V3(0, o.grip, 0), Or: new V3(-s * o.O[0], o.O[1], o.O[2]), side, type };
  // which way the forearm leaves the hand, seen from above the glass
  const z = new V3(0, 0, 1).applyQuaternion(q); out.az = Math.atan2(z.x, z.z);
  fits.set(key, out); return out;
}
// an open hand, for "no", "stop" and a wave
const OPEN = { f: [[0.10, 0.12, 0.08, -0.07], [0.06, 0.10, 0.07, 0.0], [0.08, 0.13, 0.08, 0.05], [0.14, 0.18, 0.10, 0.12]], tq: RIG.thumbKeys.TH_LIFT.q.clone().slerp(RIG.thumbKeys.TH_RELAX.q, 0.45), t1: 0.08, t2: 0.12, cup: 0.04, swell: 0.4 };
// the turn of a hand whose fingers point along f and whose palm faces n (world)
export function openTurn(side, f, n, out) {
  const A = t1.crossVectors(f, n), Fr = RIG.toRoot(t3.set(0, 0, -1), side, t4, 0), Nr = RIG.toRoot(t5.set(0, -1, 0), side, t6, 0), B = t2.crossVectors(Fr, Nr); tm.makeBasis(A, f, n); tm2.makeBasis(B, Fr, Nr).transpose(); return out.setFromRotationMatrix(tm.multiply(tm2));
}
const t3 = new V3(), t4 = new V3(), t5 = new V3(), t6 = new V3();
// ---- baked for the people in the room
const bakes = new Map();
export const WRIST = new V3();   // where the wrist is on it (the baked mesh has it at the origin)
// (side: 'left' for somebody's left hand. WRISTS has the wrist of each)
export const WRISTS = { right: WRIST, left: new V3() };
export function baked(type, lite = false, side = 'right') {
  const key = type + (lite ? 'l' : '') + side; if (bakes.has(key)) return bakes.get(key);
  const F = type === 'open' ? { J: OPEN } : fit(type, side), hand = AV.buildHand(side, { forearm: false }), ud = hand.userData, W = WRISTS[side];
  ud.poseJoints(F.J, 1); hand.position.set(0, 0, 0); hand.updateMatrixWorld(true);
  W.copy(ud.wristPoint); WRISTS[side === 'left' ? 'right' : 'left'].set(-W.x, W.y, W.z);
  const g = lite ? lump(F, side) : solid(ud.skinMesh, W);
  g.translate(-W.x, -W.y, -W.z); g.computeBoundingSphere();
  ud.dispose?.(); bakes.set(key, g); return g;
}
function solid(mesh, WRIST) {
  const G = mesh.geometry, n = G.attributes.position.count, I = G.index, v = new V3(), P = [], map = new Int32Array(n).fill(-1), pos = [], uv = [], idx = [], U = G.attributes.uv;
  for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); P.push(v.x, v.y, v.z); }
  const end = WRIST.z + 0.018;   // (the rest is inside their forearm)
  for (let k = 0; k < I.count; k += 3) {
    const t = [I.getX(k), I.getX(k + 1), I.getX(k + 2)]; if (t.some(i => P[i * 3 + 2] > end)) continue;
    for (const i of t) { if (map[i] < 0) { map[i] = pos.length / 3; pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); } idx.push(map[i]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); smoothSeams(g); return g;
}
// (points split for the picture share their shading again)
function smoothSeams(g) {
  const P = g.attributes.position, N = g.attributes.normal, m = new Map(), k = i => Math.round(P.getX(i) * 2e5) + ',' + Math.round(P.getY(i) * 2e5) + ',' + Math.round(P.getZ(i) * 2e5);
  for (let i = 0; i < P.count; i++) { const a = m.get(k(i)); if (a) a.push(i); else m.set(k(i), [i]); }
  const s = new V3(), t = new V3(); for (const a of m.values()) if (a.length > 1) { s.set(0, 0, 0); for (const i of a) s.add(t.fromBufferAttribute(N, i)); s.normalize(); for (const i of a) N.setXYZ(i, s.x, s.y, s.z); }
}
// the same pose in a few rounded bars, for across the room
function lump(F, side) {
  RIG.fk(F.J); RIG.thumbFK(F.J);
  const parts = [], a = new V3(), b = new V3(), d = new V3(), q = new Q(), m = new M4(), CH = CH0;
  const bar = (p0, p1, r) => { RIG.toRoot(p0, side, a); RIG.toRoot(p1, side, b); d.subVectors(b, a); const L = d.length(); const g = new THREE.CapsuleGeometry(r, L, 1, 5); q.setFromUnitVectors(UP, d.normalize()); g.applyMatrix4(m.compose(a.add(b).multiplyScalar(0.5), q, ONE)); parts.push(g); };
  const wr = new V3(0.004, -0.002, 0.004);
  for (let c = 0; c < 5; c++) { const K = RIG.FK[c].map(p => p.clone()); for (let k = 0; k < 3; k++) bar(K[k], K[k + 1], (CH[c].r[k] + CH[c].r[k + 1]) / 2 * 0.95); bar(c < 4 ? new V3((c - 1.5) * -0.008, 0, 0.0).add(wr) : new V3(0.012, -0.004, 0.02), K[0], 0.0125); }
  { const W = WRISTS[side], K = RIG.toRoot(RIG.FK[1][0].clone().add(RIG.FK[2][0]).multiplyScalar(0.5), side, new V3()).sub(W); d.copy(K); const L = d.length(), g = new THREE.CapsuleGeometry(0.0225, L * 0.5, 2, 7); q.setFromUnitVectors(UP, d.normalize()); g.applyMatrix4(m.compose(a.copy(W).addScaledVector(d, L * 0.22), q, ONE)); parts.push(g); }   // (and the wrist, into the arm)
  const pos = [], nor = [], uv = [], idx = [];
  for (const g of parts) { const o = pos.length / 3, P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(0.5, 0.5); } for (let i = 0; i < g.index.count; i++) idx.push(o + g.index.getX(i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// ---- putting them together. Where the glass is for a hand (its root) there, and the other way round.
const t1 = new V3(), t2 = new V3(), tq = new Q(), tq2 = new Q();
export function glassFromHand(F, hp, hq, pos, quat) { quat.copy(hq).multiply(F.qi); return pos.copy(F.Or).applyQuaternion(hq).add(hp).sub(t1.copy(F.Ot).applyQuaternion(quat)); }
export function handFromGlass(F, pos, quat, hp, hq) { hq.copy(quat).multiply(F.q); return hp.copy(F.Ot).applyQuaternion(quat).add(pos).sub(t1.copy(F.Or).applyQuaternion(hq)); }
// turn a glass standing along U so the hand on it comes from the way e (hand to elbow): its turn in the world
export function turnFor(F, U, e, out) {
  tq.setFromUnitVectors(UP, U); t2.copy(e).applyQuaternion(tq2.copy(tq).invert());
  return out.copy(tq).multiply(tq2.setFromAxisAngle(UP, Math.atan2(t2.x, t2.z) - F.az));
}
