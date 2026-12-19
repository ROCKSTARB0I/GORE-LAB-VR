// [gore2] What's worth drawing. A hurt body is fifty separate things, and a headset draws every one of them twice. Just
// before each picture is drawn this works out which of them you could tell apart, and puts everything back straight
// after, so nothing else in the game ever sees the difference:
//   further than about five metres (nearer if it's lying still): the whole person is one thing, in their own clothes, with
//     their own face and their own blood
//   further than two and a half: the same shapes with fewer corners
//   the inside of a trunk or a head: only if one of its holes is on your side
//   shoes, belts, bits of bone, strands, torn skin and wounds: everybody's are drawn together
import * as THREE from '../vendor/three.module.js';
import { later } from './blood.js?v=66';
import { gutMat, rawBoneMat, tornMat, ragMat, woundMats, stabMat, slashMat, gashMat, chestHoleMat, stainMat } from './insides.js?v=66';

const V3 = THREE.Vector3, eye = new V3(), a = new V3(), b = new V3(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4();
// what's drawn together with everybody else's: wounds and torn bits ('wound': too small to make out from five metres), guts and strands, shoes and belts
export const TOGETHER = new Map([[gutMat, 'gut'], [tornMat, 'wound'], [rawBoneMat, 'wound'], ...[...woundMats.flat(), stabMat, slashMat, gashMat, chestHoleMat, stainMat].map(m => [m, 'wound'])]);
export const VIEW = { on: true, one: false, limbs: 6.2, limbsBack: 5.8, tiny: 5.2, far: 5.2, back: 4.7, still: 4.6, stillBack: 4.2, lite: 2.4, organ: 1.7, inside: 9, most: 8, crowd: 4.3 };   // (one: whole people in a single draw past far. Off: at 5 m the hole in a chest, a beaten face and the hems changed as you walked up. tiny: how far off guts get by on the fewest corners. most: this many people in full at once, the nearest. Anybody after them is done in one from 4.3 m)

// ---------------------------------------------------------------- the same shape with fewer corners
// Corners close together become one of them (never a new one), so it shares everything with the full shape but the list of
// triangles, and if that's pushed in or torn, so is this.
const lites = new WeakMap();
function makeLite(g, keep) {
  const P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal, I = g.index, n = I ? I.count : P.count, at = i => I ? I.getX(i) : i; let area = 0;
  const A = new V3(), B = new V3(), C = new V3();
  for (let t = 0; t < n; t += 3) { A.fromBufferAttribute(P, at(t)); B.fromBufferAttribute(P, at(t + 1)).sub(A); C.fromBufferAttribute(P, at(t + 2)).sub(A); area += B.cross(C).length() / 2; }
  const R = g.attributes.aRoot, W = g.attributes.aWay, strip = i => R ? ',' + R.getX(i).toFixed(3) + ',' + R.getY(i).toFixed(3) + ',' + R.getZ(i).toFixed(3) + (R.getW(i) > 0 ? Math.round(R.getW(i) / 0.06) : '') + (W.getW(i) < 0 ? '-' : '') : '';
  const cell = Math.sqrt(area / Math.max(1, n / 3 * keep) * 1.5), cells = new Map(), of = new Int32Array(P.count).fill(-1);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N?.getX(i) ?? 0, ny = N?.getY(i) ?? 0, nz = N?.getZ(i) ?? 0, side = Math.abs(nx) > Math.abs(ny) ? Math.abs(nx) > Math.abs(nz) ? nx > 0 ? 0 : 1 : nz > 0 ? 4 : 5 : Math.abs(ny) > Math.abs(nz) ? ny > 0 ? 2 : 3 : nz > 0 ? 4 : 5;
    const q = ((Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512) * 8 + (keep < 0.5 ? side & 6 : 0), k = R ? q + strip(i) : q; let c = cells.get(k); if (!c) cells.set(k, c = { x: 0, y: 0, z: 0, l: [] }); c.x += x; c.y += y; c.z += z; c.l.push(i);
  }
  for (const c of cells.values()) {
    const L = c.l.length; c.x /= L; c.y /= L; c.z /= L; const d = (i, x, y, z) => (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2;
    const pick = (list, x, y, z) => { let m = list[0], bd = 9; for (const i of list) { const q = d(i, x, y, z); if (q < bd - 1e-12) { bd = q; m = i; } } return m; };
    if (!U) { const m = pick(c.l, c.x, c.y, c.z); for (const i of c.l) of[i] = m; continue; }
    // where the picture's edges meet, each side keeps its own corner, at the same spot
    const parts = []; for (const i of c.l) { const u = U.getX(i), v = U.getY(i), p = parts.find(q => Math.abs(q.u - u) < 0.3 && Math.abs(q.v - v) < 0.3); if (p) p.l.push(i); else parts.push({ u, v, l: [i] }); }
    let x = c.x, y = c.y, z = c.z; if (parts.length > 1) { let bd = 9, m = c.l[0]; for (const i of parts[0].l) if (parts[1].l.some(j => d(j, P.getX(i), P.getY(i), P.getZ(i)) < 1e-10)) { const q = d(i, x, y, z); if (q < bd) { bd = q; m = i; } } if (bd < 9) { x = P.getX(m); y = P.getY(m); z = P.getZ(m); } }
    for (const p of parts) { const m = pick(p.l, x, y, z); for (const i of p.l) of[i] = m; }
  }
  const idx = [], had = new Set();
  for (let t = 0; t < n; t += 3) { const i = of[at(t)], j = of[at(t + 1)], k = of[at(t + 2)]; if (i === j || j === k || i === k) continue; const lo = Math.min(i, j, k), q = lo === i ? [i, j, k] : lo === j ? [j, k, i] : [k, i, j], key = q.join(); if (had.has(key)) continue; had.add(key); idx.push(i, j, k); }
  if (idx.length > n * 0.75 || idx.length < 12) return null;
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(idx); g.boundingSphere ?? g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox;
  g.addEventListener('dispose', () => { o.dispose(); lites.delete(g); }); return o;
}
export function setLite(g, o) { lites.set(g, o); g.addEventListener('dispose', () => { o.dispose(); lites.delete(g); }); }   // (one that's been made specially)
// null: there isn't one (or not yet: it's made when there's a moment)
export function liteOf(g, now = false) {
  if (g.userData.lite) return g.userData.lite;
  const was = lites.get(g); if (was !== undefined) { if (was === 0 && now) lites.set(g, makeLite(g, 0.3)); return lites.get(g) || null; }
  const n = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3; if (n < 600 || g.isInstancedBufferGeometry || g.morphAttributes.position || g.attributes.piece) { lites.set(g, null); return null; }   // [v64] piece: each part moved on its own (the bar's crowd), all made round one spot, so merging corners took legs off
  if (now) { lites.set(g, makeLite(g, 0.3)); return lites.get(g); }
  lites.set(g, 0); later(() => { if (lites.get(g) === 0) try { lites.set(g, makeLite(g, 0.3)); } catch (e) { lites.set(g, null); } }); return null;
}

// and fewer still, for five metres and up
const tinies = new WeakMap();
export function tinyOf(g, now = false) {
  if (g.userData.lite) return g.userData.lite;
  if (g.attributes.piece) return null;   // [v64] (see liteOf)
  let t = tinies.get(g); if (t) return t; if (t === undefined || now && t === 0) { const n = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3; if (n < 350) { tinies.set(g, null); return null; } const go = () => { if (tinies.get(g)) return; try { t = makeLite(g, 0.10); } catch (e) { t = null; } tinies.set(g, t); if (t) g.addEventListener('dispose', () => tinies.delete(g)); }; if (now) go(); else { tinies.set(g, 0); later(go); } }
  return tinies.get(g) || null;
}

// ---------------------------------------------------------------- a whole person in one go
const PARTS = 22, MATS = 28, TEX = 7, blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
function farMat() {
  const u = { uPart: { value: Array.from({ length: PARTS }, () => new THREE.Matrix4()) }, uMat: { value: Array.from({ length: MATS }, () => new THREE.Vector4(1, 1, 1, -1)) }, uWet: { value: Array.from({ length: PARTS * 3 }, () => new THREE.Vector4()) } };
  for (let i = 0; i < TEX; i++) u['uTex' + i] = { value: blank };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: VIEW.one ? THREE.DoubleSide : THREE.FrontSide }); m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = `attribute vec2 aId;\nattribute vec2 aUv;\nattribute float aRaw;\nuniform mat4 uPart[${PARTS}];\nuniform vec4 uMat[${MATS}];\nvarying vec3 vAt;\nvarying vec2 vFarUv;\nvarying vec4 vTint;\nvarying vec2 vWho;\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat4 fP = uPart[int(aId.x + 0.5)]; vec4 fM = uMat[int(aId.y + 0.5)];\nvec3 objectNormal = normalize(mat3(fP) * (normal / vec3(dot(fP[0].xyz, fP[0].xyz), dot(fP[1].xyz, fP[1].xyz), dot(fP[2].xyz, fP[2].xyz))));')
      .replace('#include <begin_vertex>', 'vec3 transformed = (fP * vec4(position, 1.0)).xyz; vAt = position; vFarUv = aUv; vTint = fM; vWho = vec2(aId.x, aRaw);');
    sh.fragmentShader = `varying vec3 vAt;\nvarying vec2 vFarUv;\nvarying vec4 vTint;\nvarying vec2 vWho;\nuniform vec4 uWet[${PARTS * 3}];\n` + Array.from({ length: TEX }, (_, i) => `uniform sampler2D uTex${i};\n`).join('') + `
float fN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0)), k = fract(sin(h) * 43758.5453), j = fract(sin(h + 1.0) * 43758.5453); vec4 x = mix(k, j, f.x); vec2 y = mix(x.xz, x.yw, f.y); return mix(y.x, y.y, f.z); }
` + sh.fragmentShader.replace('#include <color_fragment>', `
{ vec2 dx = dFdx(vFarUv), dy = dFdy(vFarUv); vec4 tx = vec4(1.0); float q = vTint.w;
  if (q > -0.5) { ${Array.from({ length: TEX }, (_, i) => `${i ? 'else ' : ''}if (q < ${i}.5) tx = textureGrad(uTex${i}, vFarUv, dx, dy);`).join(' ')} }
  diffuseColor.rgb = vTint.rgb * tx.rgb * vColor; float raw = vWho.y;
  int w = int(vWho.x + 0.5) * 3; float n = 0.6 * fN((vAt + 9.0) * 26.0) + 0.4 * fN((vAt + 9.0) * 78.0), s = 0.0, deep = 0.0;
  for (int i = 0; i < 3; i++) { vec4 o = uWet[w + i]; if (o.w > 0.0) { float d = length(vAt - o.xyz) / o.w + (n - 0.5) * 1.05; s = max(s, 1.0 - smoothstep(0.70, 0.90, d)); deep = max(deep, 1.0 - smoothstep(0.25, 0.75, d)); } }
  vec3 bl = mix(vec3(0.130, 0.0026, 0.0038), vec3(0.034, 0.0005, 0.001), deep * 0.85 + 0.15 * n); diffuseColor.rgb = mix(diffuseColor.rgb, bl, s * 0.93);
  raw = smoothstep(0.35, 0.65, raw + (n - 0.5) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.060, 0.0015, 0.002), vec3(0.20, 0.012, 0.012), n), raw); }`);
  };
  m.customProgramCacheKey = () => 'farbody'; return m;
}
const plain = m => (m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial) && !m.transparent && !m.alphaTest && m.opacity === 1;
// what this body's made of just now: [thing, the part it moves with]. Returns null if it can't be done in one.
function listOf(d, out) {
  out.length = 0; let ok = true, sig = 0; const roots = out.roots ??= []; roots.length = 0; (out.deep ??= []).length = 0;
  const go = (o, r) => {
    if (!o.visible) return; const m = o.material; if (o === d.vit?.cut?.group || o === d.headOpen?.group) { out.deep.push(o); return; }
    if (m && o.geometry) {
      if (o.pooled || o.isInstancedMesh || m.visible === false || !o.geometry.attributes.position?.count) return;
      const T = TOGETHER.get(m), kind = o.isSkinnedMesh || Array.isArray(m) ? -1 : o.userData.flesh || T === 'wound' || m === ragMat ? 2 : T === 'gut' || !plain(m) ? 0 : 1;   // 1 drawn into it, 2 too small or too deep to see from there, 0 left as it is
      if (kind < 0) { ok = false; return; } if (kind) { out.push([o, r, kind]); if (kind === 1) sig = (sig * 31 + o.geometry.id * 7 + m.id) % 1e9; }
    }
    for (const c of o.children) go(c, r);
  };
  for (const r of [d.torsoMesh, d.headMesh, d.neckMesh]) if (r?.parent === d.group && r.visible) { roots.push(r); go(r, roots.length - 1); }
  for (const q of d.bones) if (q.mesh?.parent === d.group && q.mesh.visible) { roots.push(q.mesh); go(q.mesh, roots.length - 1); }
  if (roots.length > PARTS || !roots.length) ok = false; let raw = d.vit?.cut ? d.vit.cut.n * 7 + d.vit.cut.a.reduce((s, v) => s + Math.round(v.w * 200), 0) : 0; for (const f of d.fleshes?.values() ?? []) raw += f.version_ ?? Math.round((f.most ?? 0) * 8) + f.patches.length * 3; if (d.headOpen) raw += d.headOpen.n * 5;
  out.sig = sig * 4096 + raw % 4096; return ok;
}
// [gore2] only the arms and legs that haven't a mark on them: plain cloth and skin, so one draw of them all is the same picture
const clean = k => !k.on.value && !(k.burn.value > 0) && !(k.peeled.value > 0.5) && !(k.bruised.value > 0.5) && !(k.flush.value.x > 0.003) && !(k.kerfK?.value.y > 0) && !k.flesh && !k.cut && !k.face;
const bareLambert = m => m.isMeshLambertMaterial && plain(m) && m.side === THREE.FrontSide && m.colorWrite && m.visible && !m.flatShading && !m.wireframe && !m.bumpMap && !m.normalMap && !m.emissiveMap && !m.aoMap && !m.lightMap && !m.specularMap && !m.envMap && m.emissive.getHex() === 0 && !(m.map?.channel > 0);
function limbsOf(d, L) {
  L.length = 0; const roots = L.roots ??= []; roots.length = 0; (L.deep ??= []).length = 0; L.exact = true; let sig = 7, maps = 0; const seen = limbsOf.maps ??= []; seen.length = 0;
  for (const q of d.bones) {
    const r = q.mesh; if (!r || r.parent !== d.group || !r.visible || roots.length >= PARTS) continue; const k = d.soaks.get(r); if (!k || !clean(k) || d.fleshes?.has(r)) continue; let any = false;
    const go = o => {
      if (!o.visible) return; const m = o.material, g = o.geometry;
      if (m && g && (o.layers.mask & 1) && !Array.isArray(m) && !o.pooled && !o.isInstancedMesh && !o.isSkinnedMesh && !TOGETHER.has(m) && (g.attributes.position?.count ?? 0) > 3 && bareLambert(m) && (k.mats.includes(m) || !Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'))) {
        if (m.map && !seen.includes(m.map)) { if (seen.length >= TEX) return; seen.push(m.map); }
        if (!any) { any = true; roots.push(r); } L.push([o, roots.length - 1, 1]); sig = (sig * 31 + o.id * 13 + g.id * 7 + g.attributes.position.version * 3 + m.id) % 1e9;
      }
      for (const c of o.children) go(c);
    };
    go(r);
  }
  L.sig = sig; return L.length > 2;
}
const tick = () => performance.now();
function* buildFar(d, L, F) {
  const P = [], N = [], C = [], U = [], ID = [], RAW = [], I = [], mats = []; let n = 0, t0 = tick(); const cutN = d.vit?.cut, vA = new V3(), vn = new V3(), m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3();   // (its own: it stops half way and carries on later)
  for (const [o, r, kind] of L) {
    if (kind !== 1) continue; const root = L.roots[r]; let mi = mats.indexOf(o.material); if (mi < 0) { mi = mats.length; mats.push(o.material); } if (mi >= MATS) return false; if (tick() - t0 > 1.2) { yield; t0 = tick(); }
    const g = (L.exact ? liteOf(o.geometry, true) : tinyOf(o.geometry, true)) ?? o.geometry, p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, co = o.material.vertexColors ? g.attributes.color : null, ix = g.index, cnt = ix ? Math.min(ix.count, g.drawRange.count) : Math.min(p.count, g.drawRange.count), of = new Int32Array(p.count).fill(-1);
    m4.identity(); for (let q = o; q !== root && q; q = q.parent) m4.premultiply(q.matrix); n3.getNormalMatrix(m4); const tm = o.material.map; if (tm) { if (tm.matrixAutoUpdate) tm.updateMatrix(); }
    const fl = o === root && !L.exact ? d.fleshes?.get(root) : null, isT = root === d.torsoMesh && cutN, isH = root === d.headMesh && d.headOpen, H = isT ? cutN : isH ? d.headOpen : null;
    for (let t = 0; t < cnt; t++) {
      const i = ix ? ix.getX(t) : t; let k = of[i];
      if (k < 0) {
        of[i] = k = n++; if (!(n & 255) && tick() - t0 > 1.2) { yield; t0 = tick(); } vA.fromBufferAttribute(p, i).applyMatrix4(m4); P.push(vA.x, vA.y, vA.z); if (nn) vn.fromBufferAttribute(nn, i).applyMatrix3(n3).normalize(); else vn.set(0, 1, 0); N.push(vn.x, vn.y, vn.z);
        if (co) C.push(co.getX(i), co.getY(i), co.getZ(i)); else C.push(1, 1, 1); if (uv) { const u = uv.getX(i), v = uv.getY(i); if (tm) { const e = tm.matrix.elements; U.push(e[0] * u + e[3] * v + e[6], e[1] * u + e[4] * v + e[7]); } else U.push(u, v); } else U.push(0, 0);
        let raw = 0; if (fl?.near) { const q = fl.near(vA); raw = Math.max(fl.tear?.[q] ?? 0, fl.gone?.[q] ?? 0); } if (H) { const e = H.edge(vA); raw = Math.max(raw, e < 0 ? 1 : e < 0.02 ? 0.6 : 0); } RAW.push(Math.min(1, raw)); ID.push(r, mi);
      }
      I.push(k);
    }
  }
  if (n < 3) return false; yield; const g = new THREE.BufferGeometry();
  for (const [k, arr, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aUv', U, 2], ['aId', ID, 2], ['aRaw', RAW, 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(arr), s)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1));
  g.boundingSphere = new THREE.Sphere(); F.g?.dispose(); F.g = g; F.mats = mats; F.roots = L.roots.slice(); F.sig = L.sig; F.mesh.geometry = g; return true;
}
function poseFar(d, L, F) {
  const u = F.m.userData.u, S = F.g.boundingSphere, T = []; d.torsoMesh.getWorldPosition(S.center); S.radius = 0.5;
  m5.copy(F.mesh.matrixWorld).invert(); S.center.applyMatrix4(m5);
  L.roots.forEach((r, i) => {
    u.uPart.value[i].multiplyMatrices(m5, r.matrixWorld); a.setFromMatrixPosition(u.uPart.value[i]); S.radius = Math.max(S.radius, a.distanceTo(S.center) + 0.45);
    const k = d.soaks.get(r), w = u.uWet.value; for (let j = 0; j < 3; j++) w[i * 3 + j].w = 0; if (!k || !k.on.value) return;
    const o = k.spots.map((s, q) => q).filter(q => k.spots[q].w > 0.008).sort((x, y) => k.spots[y].w - k.spots[x].w); for (let j = 0; j < 3 && j < o.length; j++) { w[i * 3 + j].copy(k.spots[o[j]]); w[i * 3 + j].w *= 1.06; }
  });
  F.mats.forEach((m, i) => { let s = -1; if (m.map) { s = T.indexOf(m.map); if (s < 0 && T.length < TEX) { s = T.length; T.push(m.map); } } u.uMat.value[i].set(m.color.r, m.color.g, m.color.b, s); });
  for (let i = 0; i < TEX; i++) u['uTex' + i].value = T[i] ?? blank;
}

// ---------------------------------------------------------------- lots of small things at once
// Each keeps its own corners in one long list and moves by its own matrix (kept in a small picture), so nothing but the
// matrix is sent when it moves. All of them are one draw, and the ones behind you are left out of it.
const box = new THREE.Frustum(), ball = new THREE.Sphere();
// [gore2] how many corners, and lines of three, each kind gets to begin with: what a heavy fight comes to
const ROOM = new Map([[tornMat, [40000, 56000]], [gutMat, [30000, 96000]], [rawBoneMat, [9000, 32000]]]);
class Heap {
  constructor(scene, o) { this.scene = scene; this.o = o; this.slots = new Map(); this.max = 0; this.maxI = 0; this.many = 0; this.frame = 0; this.mesh = null; }
  // start the list again, with room to spare
  make(list) {
    let v = 0, i = 0; for (const q of list) { const g = q.g; v += g.attributes.position.count; i += g.index ? g.index.count : g.attributes.position.count; } const room = ROOM.get(this.o.material) ?? [5200, 16000]; this.max = Math.max(room[0], Math.ceil(v * 1.8)); this.maxI = Math.max(room[1], Math.ceil(i * 1.8)); this.many = Math.max(128, list.length * 2);
    const was = this.mesh, g = new THREE.BufferGeometry(), src = list[0].g.attributes; for (const k in src) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this.max * src[k].itemSize), src[k].itemSize).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('batchId', new THREE.BufferAttribute(new Float32Array(this.max), 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.maxI), 1));
    const side = 4 * Math.ceil(Math.sqrt(this.many * 4) / 4), t = new THREE.DataTexture(new Float32Array(side * side * 4), side, side, THREE.RGBAFormat, THREE.FloatType); this.many = side * side / 4; this.mat = t;
    const m = this.mesh = new THREE.Mesh(g, this.o.material); m.isBatchedMesh = true; m._matricesTexture = t; m._multiDrawStarts = new Int32Array(this.many); m._multiDrawCounts = new Int32Array(this.many); m._multiDrawCount = 0; m.raycast = () => {};
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = this.o.renderOrder; m.name = 'together'; this.scene?.add(m); if (was) { was.removeFromParent(); was.geometry.dispose(); was._matricesTexture.dispose(); }
    this.slots.clear(); this.nv = this.ni = this.n = 0; this.fresh = true;
  }
  // list: [{ o, g }]
  fill(list) {
    this.frame++; let v = 0, i = 0, c = 0; for (const q of list) { const s = this.slots.get(q.o); if (!s || s.g !== q.g || s.cnt !== q.g.attributes.position.count) { const g = q.g; v += g.attributes.position.count; i += g.index ? g.index.count : g.attributes.position.count; c++; } }
    if (!this.mesh || this.nv + v > this.max || this.ni + i > this.maxI || this.n + c > this.many) {
      let V = 0, I = 0; for (const { g } of list) { V += g.attributes.position.count; I += g.index ? g.index.count : g.attributes.position.count; }
      if (this.mesh && V * 1.3 < this.max && I * 1.3 < this.maxI && list.length * 1.3 < this.many) { this.slots.clear(); this.nv = this.ni = this.n = 0; this.redo = true; } else this.make(list);
    }
    if (this.scene && this.mesh.parent !== this.scene) this.scene.add(this.mesh); const part = !this.fresh && !this.redo;
    const m = this.mesh, G = m.geometry, A = G.attributes, X = G.index, M = this.mat.image.data; let k = 0, moved = false;
    for (const { o, g } of list) {
      const P = g.attributes.position, cnt = P.count; let s = this.slots.get(o); const add = !s || s.g !== g || s.cnt !== cnt;
      if (add) { this.slots.set(o, s = { g, cnt, v: this.nv, i: this.ni, n: g.index ? g.index.count : cnt, id: this.n++, ver: -1 }); this.nv += cnt; this.ni += s.n; const x = X.array, q = g.index?.array; for (let j = 0; j < s.n; j++) x[s.i + j] = s.v + (q ? q[j] : j); A.batchId.array.fill(s.id, s.v, s.v + cnt); if (part) { X.addUpdateRange(s.i, s.n); X.needsUpdate = true; A.batchId.addUpdateRange(s.v, cnt); A.batchId.needsUpdate = true; } }
      if (s.ver !== P.version) { s.ver = P.version; for (const a in g.attributes) { if (!add && a !== 'position' && a !== 'normal') continue; const t = A[a], z = t.itemSize; t.array.set(g.attributes[a].array.length === cnt * z ? g.attributes[a].array : g.attributes[a].array.subarray(0, cnt * z), s.v * z); if (part) { t.addUpdateRange(s.v * z, cnt * z); t.needsUpdate = true; } } }
      s.f = this.frame; const E = o.matrixWorld.elements, e = s.id * 16; let same = true; for (let j = 0; j < 16; j++) { const f = Math.fround(E[j]); if (M[e + j] !== f) { M[e + j] = f; same = false; } } if (!same) moved = true;
      if (P.usage !== THREE.DynamicDrawUsage && o.frustumCulled) { if (!g.boundingSphere) g.computeBoundingSphere(); if (!box.intersectsSphere(ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld))) continue; }
      const dr = g.drawRange, n = Math.min(s.n, dr.count); m._multiDrawStarts[k] = s.i * 4; m._multiDrawCounts[k++] = n;
    }
    if (this.redo) { for (const a of [...Object.values(A), X]) { a.clearUpdateRanges(); a.addUpdateRange(0, (a === X ? this.ni : this.nv) * a.itemSize); a.needsUpdate = true; } this.redo = false; moved = true; }
    m._multiDrawCount = k; m.visible = k > 0; if (moved || this.fresh) this.mat.needsUpdate = true; this.fresh = false;
  }
  drop() { if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh = null; this.slots.clear(); } }
}
const fits = g => { let f = g.userData.fits_; if (f === undefined) { f = !g.isInstancedBufferGeometry && g.attributes.position && g.attributes.position.count < 8000 && !g.morphAttributes.position; const names = Object.keys(g.attributes); for (const k of names) { const a = g.attributes[k]; if (a.isInterleavedBufferAttribute || a.normalized || !(a.array instanceof Float32Array)) f = false; } f = g.userData.fits_ = f ? names.sort().map(k => k + g.attributes[k].itemSize).join() : ''; } return f; };

export class Shown {
  constructor(scene) {
    this.scene = scene; this.people = new Set(); this.depth = 0; this.heaps = new Map(); this.undo = []; this.eye = new V3(0, 1.6, 0); this.stats = { far: 0, lite: 0, shut: 0, together: 0 };
    const b0 = scene.onBeforeRender, a0 = scene.onAfterRender;
    scene.onBeforeRender = (r, s, cam, t) => { b0?.call(scene, r, s, cam, t); this.before(cam); }; scene.onAfterRender = (r, s, cam) => { this.after(); a0?.call(scene, r, s, cam); };
  }
  add(d) { this.people.add(d); }
  drop(d) { this.people.delete(d); const F = d.far_; if (F) { F.mesh.removeFromParent(); F.g?.dispose(); F.m.dispose(); d.far_ = null; } }
  // (in case drawing ever stopped half way)
  tidy() { if (this.depth) { this.depth = 1; this.after(); } }
  hide(o) { if (o.layers.mask) { this.undo.push(o, 'l', o.layers.mask); o.layers.mask = 0; } }
  farOf(d) { if (d.far_) return d.far_; const m = farMat(), F = d.far_ = { m, g: null, sig: -1, mats: [], list: [], mesh: new THREE.Mesh(blankGeo, m), t: 0, on: false }; F.mesh.visible = false; F.mesh.matrixAutoUpdate = false; F.mesh.name = 'all of them'; F.mesh.pooledFar = true; this.scene.add(F.mesh); return F; }
  before(cam) {
    if (this.depth++ || !VIEW.on) return; this.turn = (this.turn ?? 0) + 1; this.no1 = this.no2 = null; const S = this.stats; S.far = S.lite = S.shut = S.together = 0; const tight = new Map();
    try {
      eye.setFromMatrixPosition(cam.matrixWorld); box.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (cam.isPerspectiveCamera) this.eye.copy(eye);
      const near = this.near_ ??= []; near.length = 0; for (const d of this.people) if (!d.gone && d.group.visible) { const c = d.torsoMesh.matrixWorld.elements; near.push((c[12] - eye.x) ** 2 + (c[13] - eye.y) ** 2 + (c[14] - eye.z) ** 2); } const last = near.length > VIEW.most ? Math.sqrt(near.sort((x, y) => x - y)[VIEW.most - 1]) : 99;
      for (const d of this.people) {
        if (d.gone || d.group.parent !== this.scene) { if (d.gone || !d.group.parent) this.drop(d); continue; } if (!d.group.visible) { if (d.far_) d.far_.mesh.visible = false; continue; }
        const c = d.torsoMesh.matrixWorld.elements, dist = Math.hypot(c[12] - eye.x, c[13] - eye.y, c[14] - eye.z), F = d.far_;
        // lying still? (for a second or so)
        if (!d.seen_) d.seen_ = { x: 0, y: 0, z: 0, n: 0 }; const q = d.seen_; if (Math.abs(q.x - c[12]) + Math.abs(q.y - c[13]) + Math.abs(q.z - c[14]) > 0.004) { q.x = c[12]; q.y = c[13]; q.z = c[14]; q.n = 0; } else q.n++;
        const still = q.n > 70 && (!d.alive || d.state === 'out'), big = d.vit?.cut && d.vit.cut.b.some((v, i) => v.w > 0.5 && i < d.vit.cut.n) ? 3 : 0, after = dist > last + (F?.on ? -0.35 : 0.02) ? VIEW.crowd - (F?.on ? 0.25 : 0) : 99, lim = Math.min(after, F?.on ? still ? VIEW.stillBack : VIEW.back : still ? VIEW.still : VIEW.far) + big;
        if (VIEW.one && dist > lim && !d.heldBy && this.one(d, tight)) { S.far++; continue; }
        if (F && VIEW.one) { F.on = false; F.mesh.visible = false; }
        this.near(d, dist, tight);
      }
      for (const [k, l] of tight) { let h = this.heaps.get(k); if (!h) this.heaps.set(k, h = new Heap(this.scene, l[0].o)); for (const q of l) this.hide(q.o); h.fill(l); S.together += l.length; } for (const [k, h] of this.heaps) if (!tight.has(k) && h.mesh) h.mesh.visible = false;
    } catch (e) { VIEW.on = false; console.error(e); this.after(); this.depth = 1; for (const h of this.heaps.values()) if (h.mesh) h.mesh.visible = false; for (const d of this.people) if (d.far_) d.far_.mesh.visible = false; }
  }
  after() { if (this.depth === 0 || --this.depth) return; const U = this.undo; for (let i = U.length - 3; i >= 0; i -= 3) if (U[i + 1] === 'l') U[i].layers.mask = U[i + 2]; else U[i].geometry = U[i + 2]; U.length = 0; }
  // all of them in one
  one(d, tight) {
    if (d.split || d.skeleton || d.burnT > 0 || d.headL || d.pieces || d.halves?.length || d.noFar) return false;
    const F = this.farOf(d), L = F.list; if (!(F.t++ % 6) || !F.on) { if (!listOf(d, L)) return false; }
    if (L.sig !== F.sig && !F.job && this.busy !== this.turn) F.job = buildFar(d, L.slice ? Object.assign(L.slice(), { roots: L.roots.slice(), deep: L.deep.slice(), sig: L.sig }) : L, F);
    if (F.job && this.busy !== this.turn) { this.busy = this.turn; const q = F.job.next(); if (q.done) { F.job = null; if (!q.value) d.noFar = true; } }   // (one person at a time, a millisecond or so each frame)
    if (!F.g || F.roots.length !== L.roots.length || F.roots.some((r, i) => r !== L.roots[i])) return false;
    poseFar(d, L, F); for (const [o] of L) if (o.material && !TOGETHER.get(o.material)?.startsWith('gut')) this.hide(o); for (const g of L.deep) { g.userData.unseen = true; all(g, this); } F.on = F.mesh.visible = true;
    for (const c of d.group.children) if (!L.roots.includes(c)) this.walk(c, true, tight); return true;
  }
  // their clean arms and legs in one
  limbs(d, dist) {
    let F = d.far_; const off = () => { if (F) { F.on = false; F.mesh.visible = false; } }; if (dist < (F?.on ? VIEW.limbsBack : VIEW.limbs) || d.skeleton || d.burnT > 0) { off(); return; }
    F = this.farOf(d); const L = F.list; if (!limbsOf(d, L)) { off(); return; }
    if (L.sig !== F.sig && !F.job && this.busy !== this.turn) F.job = buildFar(d, Object.assign(L.slice(), { roots: L.roots.slice(), deep: [], sig: L.sig, exact: true }), F);
    if (F.job && this.busy !== this.turn) { this.busy = this.turn; if (F.job.next().done) F.job = null; }
    if (!F.g || F.sig !== L.sig) { off(); return; }   // (something's changed: each on its own again till that's ready, and it looks the same)
    poseFar(d, L, F); for (const [o] of L) this.hide(o); F.on = F.mesh.visible = true; this.stats.far++;
  }
  near(d, dist, tight) {
    if (!VIEW.one) this.limbs(d, dist);
    const S = this.stats, lite = dist > VIEW.lite, shut = G => { if (G && G.group.visible && G.group.parent) { const see = dist < VIEW.inside && faces(G, G.group.parent); G.group.userData.unseen = !see; if (!see) { S.shut++; return G.group; } } return null; };
    const no1 = shut(d.vit?.cut), no2 = shut(d.headOpen);
    this.no1 = no1; this.no2 = no2; this.walk(d.group, lite, tight);
  }
  walk(o, lite, tight) {
    if (!o.visible) return; if (o === this.no1 || o === this.no2) { all(o, this); return; } const m = o.material, g = o.geometry;
    if (m && g && o.layers.mask && !o.pooled && m.visible !== false && g.attributes.position?.count) {
      if (g.attributes.position.count < 4 && nothing(g)) { this.hide(o); for (const c of o.children) this.walk(c, lite, tight); return; }   // (a head that's been taken to pieces leaves an empty shape behind)
      const s = lite ? liteOf(g) : null, f = TOGETHER.has(m) && fits(g);
      if (f) { const k = m.id + ',' + o.renderOrder + ',' + f; let l = tight.get(k); if (!l) tight.set(k, l = []); l.push({ o, g: s ?? g }); if (s) s.userData.fits_ = f; } else if (s) { this.undo.push(o, 'g', g); o.geometry = s; this.stats.lite++; }
    }
    const C = o.children; for (let i = 0; i < C.length; i++) this.walk(C[i], lite, tight);
  }
  // for the loading screen: one of everything this makes, so it's all been drawn once
  rehearse(made) {
    const G = new THREE.Group(), had = new Map(); G.visible = true;
    for (const d of made) { d.group.updateMatrixWorld(true); d.group.traverse(o => { const g = o.geometry, m = o.material; if (!g || !m) return; liteOf(g, true); const f = TOGETHER.has(m) && !o.pooled && fits(g); if (f) { const k = m.id + ',' + o.renderOrder + ',' + f; if (!had.has(k)) had.set(k, { o, g }); } }); }
    for (const [k, q] of had) { const h = new Heap(null, q.o); h.fill([q]); if (!this.heaps.has(k)) { h.scene = this.scene; this.heaps.set(k, h); } h.mesh.visible = true; h.mesh._multiDrawCount = 1; h.mesh._multiDrawCounts[0] = 3; G.add(h.mesh); }
    if (VIEW.one) for (const d of made) { const F = this.farOf(d); if (!listOf(d, F.list)) { this.drop(d); continue; } const j = buildFar(d, F.list, F); while (!j.next().done); if (!F.g) { this.drop(d); continue; } poseFar(d, F.list, F); F.mesh.removeFromParent(); F.mesh.visible = true; G.add(F.mesh); break; }
    if (!VIEW.one) for (const d of made) { d.group.updateMatrixWorld(true); const F = this.farOf(d); if (!limbsOf(d, F.list)) { this.drop(d); continue; } const L = F.list, j = buildFar(d, Object.assign(L.slice(), { roots: L.roots.slice(), deep: [], sig: L.sig, exact: true }), F); while (!j.next().done); if (!F.g) { this.drop(d); continue; } poseFar(d, L, F); F.mesh.removeFromParent(); F.mesh.visible = true; G.add(F.mesh); break; }
    for (const d of made) this.people.delete(d); return G;
  }
}
const nothing = g => g.userData.nil_ ??= g.attributes.position.array.every(v => v === 0);
const blankGeo = new THREE.BufferGeometry(); blankGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
const all = (o, S) => { if (o.material && o.geometry) S.hide(o); for (const c of o.children) all(c, S); };
// is any of its holes on your side? (a little early, so it's there before you can see in)
function faces(G, body) {
  if (!G.n) return true; m5.copy(body.matrixWorld).invert(); b.copy(eye).applyMatrix4(m5);
  for (let i = 0; i < G.n; i++) for (const q of [G.a[i], G.b[i]]) { const r = G.a[i].w, hd = G.gone !== undefined; a.set(q.x, hd ? q.y : 0, q.z); const l = a.length(); if (l < 0.02) return true; a.divideScalar(l); if (a.x * (b.x - q.x) + a.y * (b.y - q.y) + a.z * (b.z - q.z) > -0.06 - r) return true; }
  return false;
}
