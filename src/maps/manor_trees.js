// The manor's trees on a storm night, all made here: old oaks (a real trunk that flares at the roots,
// limbs that fork and reach, broken clumps of leaves at their ends and bare twigs between, so the crown
// is ragged against the sky) and tall dark conifers (a straight trunk, whorls of drooping needle sprigs
// that shorten up the tree to a spire). Each kind comes in a few shapes, every tree is an instance of
// one (one draw call per shape), and they're lit in the shader: the night, the nearest lamps and lit
// windows (the rain's light list), the lightning. They bend in the gusts, the crowns more than the trunks.
//
//   const T = new StormTrees(group, [{ x, y, z, s, kind: 'oak' | 'pine', ry }]);   T.update(t, gust);   T.dispose()
import * as THREE from '../../vendor/three.module.js';
import { rng } from '../props.js?v=62';
import { RAIN_UNIFORMS as U } from './manor_rain.js?v=62';

const PI = Math.PI, TAU = PI * 2;

// ------------------------------------------------------------------ the picture: bark, leaf clumps, needle sprigs, bare twigs (2 x 2)
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d'), r = rng(4711);
  // bark (top left): deep vertical furrows, ridges catching the light
  g.fillStyle = '#2a2420'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) { const x = r() * S, w = 4 + r() * 14, k = 40 + r() * 40 | 0; g.fillStyle = `rgb(${k + 8},${k},${k - 6})`; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= S; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 6 + (r() - 0.5) * 3, y); for (let y = S; y >= 0; y -= 16) g.lineTo(x + w + Math.sin(y * 0.03 + i) * 6, y); g.fill(); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(10,8,6,${0.3 + r() * 0.4})`; g.fillRect(r() * S, r() * S, 1 + r() * 2, 6 + r() * 30); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,70,50,${0.15 + r() * 0.2})`; g.beginPath(); g.ellipse(r() * S, r() * S, 4 + r() * 20, 3 + r() * 10, 0, 0, TAU); g.fill(); }   // lichen
  // a clump of oak leaves (top right): many lobed leaves round a twig, ragged edge, holes
  const leaf = (x, y, s, a, k) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${k * 0.55 | 0},${k * 0.7 | 0},${k * 0.35 | 0})`; g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 8; i++) { const t = i / 8, w = Math.sin(t * PI) * s * 0.42 * (1 + 0.25 * Math.sin(t * PI * 5)); g.lineTo(w, -t * s); } for (let i = 8; i >= 0; i--) { const t = i / 8, w = Math.sin(t * PI) * s * 0.42 * (1 + 0.25 * Math.sin(t * PI * 5)); g.lineTo(-w, -t * s); } g.fill(); g.restore(); };
  g.save(); g.translate(S, 0); g.beginPath(); g.rect(0, 0, S, S); g.clip();
  g.strokeStyle = '#2a221c'; g.lineWidth = 5; g.lineCap = 'round';
  const twig = (x, y, a, l, w, d) => { if (d > 4 || l < 10) return; const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); for (let i = 0; i < 2 + (r() * 2 | 0); i++) twig(ex, ey, a + (r() - 0.5) * 1.4, l * (0.55 + r() * 0.2), w * 0.65, d + 1); };
  twig(S / 2, S - 4, -PI / 2, 150, 7, 0);
  for (let i = 0; i < 520; i++) { const a = r() * TAU, d = Math.pow(r(), 0.6) * S * 0.44, x = S / 2 + Math.cos(a) * d, y = S * 0.46 + Math.sin(a) * d * 0.85; if (r() < 0.12) continue; leaf(x, y, 22 + r() * 26, r() * TAU, 70 + r() * 90); }
  g.restore();
  // a conifer sprig (bottom left): a stem along u with needles all along it, drooping tips
  g.save(); g.translate(0, S); g.beginPath(); g.rect(0, 0, S, S); g.clip();
  const sprig = (x0, y0, x1, y1, len, w) => { g.strokeStyle = '#2a2018'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const n = 90, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; for (let i = 0; i < n; i++) { const t = i / n, px = x0 + dx * t, py = y0 + dy * t, ll = len * (0.5 + 0.5 * Math.sin(t * PI)) * (0.7 + r() * 0.5); for (const e of [-1, 1]) { const a = Math.atan2(uy, ux) + e * (0.9 + r() * 0.4); const k = 30 + r() * 50 | 0; g.strokeStyle = `rgb(${k * 0.45 | 0},${k * 0.75 | 0},${k * 0.55 | 0})`; g.lineWidth = 2 + r() * 1.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * ll, py + Math.sin(a) * ll + ll * 0.25); g.stroke(); } } };
  sprig(10, S / 2, S - 20, S / 2 + 40, 70, 6);
  for (let i = 0; i < 7; i++) { const t = 0.15 + i * 0.11, x = 10 + (S - 30) * t, y = S / 2 + 40 * t, e = i & 1 ? 1 : -1; sprig(x, y, x + 90 + r() * 60, y + e * (90 + r() * 50) + 30, 34, 3); }
  g.restore();
  // bare twigs (bottom right): a fan of thin forking twigs, for the half-bare crowns
  g.save(); g.translate(S, S); g.beginPath(); g.rect(0, 0, S, S); g.clip();
  g.strokeStyle = '#231d18'; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) twig(S / 2 + (i - 1) * 40, S - 4, -PI / 2 + (i - 1) * 0.35, 170, 8, 0);
  for (let i = 0; i < 40; i++) leaf(S / 2 + (r() - 0.5) * S * 0.8, S * 0.15 + r() * S * 0.5, 16 + r() * 14, r() * TAU, 60 + r() * 50);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return ATLAS = t;
}
const REG = { bark: [0, 0.5, 0.5, 1], leaf: [0.5, 0.5, 1, 1], sprig: [0, 0, 0.5, 0.5], twig: [0.5, 0, 1, 0.5] };   // [u0, v0, u1, v1] (v up)

// ------------------------------------------------------------------ the shapes
// a builder: position, normal (for the light), uv, and how far it sways (0 at the root)
class TB {
  constructor() { this.P = []; this.N = []; this.UV = []; this.W = []; this.I = []; }
  v(p, n, u, w) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.UV.push(u[0], u[1]); this.W.push(w); return this.P.length / 3 - 1; }
  // a tapered tube along a path of points [x, y, z, r], sides round it, bark wrapped round
  tube(path, sides, sway) {
    const R = REG.bark, base = this.P.length / 3; let vlen = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i], q = path[Math.min(path.length - 1, i + 1)], o = path[Math.max(0, i - 1)];
      let d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; const dl = Math.hypot(...d) || 1; d = d.map(v => v / dl);
      const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], s = norm(cross(d, a)), t = cross(s, d);
      if (i) vlen += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]);
      for (let j = 0; j <= sides; j++) {
        const an = j / sides * TAU, n = [s[0] * Math.cos(an) + t[0] * Math.sin(an), s[1] * Math.cos(an) + t[1] * Math.sin(an), s[2] * Math.cos(an) + t[2] * Math.sin(an)];
        this.v([p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, [R[0] + (R[2] - R[0]) * (j / sides), R[1] + (R[3] - R[1]) * ((vlen / 2.2) % 1)], sway(p));
      }
    }
    for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j < sides; j++) { const a = base + i * (sides + 1) + j, b = a + sides + 1; this.I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  // a card: centre c, half-axes ax (along u) and ay (along v), its picture; n: the normal it's lit with
  card(c, ax, ay, reg, n, w) {
    const R = REG[reg], b = this.P.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.v([c[0] + ax[0] * s + ay[0] * t, c[1] + ax[1] * s + ay[1] * t, c[2] + ax[2] * s + ay[2] * t], n, [s < 0 ? R[0] : R[2], t < 0 ? R[1] : R[3]], w);
    this.I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.UV, 2)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.W, 1));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// an old oak, 1 unit = 1 m at scale 1 (about 10 m tall); half its leaves gone in the gale
function oakShape(seed) {
  const r = rng(seed), B = new TB(), Ht = 9 + r() * 2, lean = [(r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06];
  const sway = p => Math.max(0, p[1] - 1.5) / Ht;
  // the trunk: a flare at the roots, thick, a little crooked, to where the limbs split off
  const trunk = []; for (let i = 0; i <= 6; i++) { const t = i / 6, y = -0.2 + t * Ht * 0.55; trunk.push([lean[0] * y + Math.sin(t * 3 + seed) * 0.08, y, lean[2] * y + Math.cos(t * 2.3 + seed) * 0.08, (0.42 - t * 0.17) * (i === 0 ? 1.5 : i === 1 ? 1.12 : 1)]); }
  B.tube(trunk, 7, sway);
  const top = trunk[trunk.length - 1], clumps = [];
  // the limbs: out and up from the top of the trunk and lower down it; each forks once or twice
  const limb = (p0, dir, len, r0, depth) => {
    const path = [[...p0, r0]]; let p = p0, d = dir;
    for (let i = 1; i <= 3; i++) { d = norm([d[0] + (r() - 0.5) * 0.35, d[1] + (r() - 0.6) * 0.25, d[2] + (r() - 0.5) * 0.35]); p = add(p, d, len / 3); path.push([...p, r0 * (1 - i / 3 * 0.75)]); }
    B.tube(depth === 2 ? [path[0], path[2], path[3]] : path, depth ? 3 : 5, sway);   // (the small boughs: three-sided, two lengths; the leaves hide them)
    if (depth < 2) { const nk = depth ? 2 : 2 + (r() * 2 | 0); for (let k = 0; k < nk; k++) { const at = path[1 + (r() * 2 | 0) + (depth ? 1 : 0)] ?? path[path.length - 1], a = r() * TAU; limb([at[0], at[1], at[2]], norm([d[0] + Math.cos(a) * 0.9, d[1] + 0.35, d[2] + Math.sin(a) * 0.9]), len * (0.5 + r() * 0.2), at[3] * 0.75, depth + 1); } }
    if (depth >= 1) clumps.push(p);
  };
  const nl = 4 + (r() * 2 | 0);
  for (let i = 0; i < nl; i++) { const a = i / nl * TAU + r() * 0.8, up = 0.45 + r() * 0.5, src = i < 2 ? trunk[3 + (r() * 2 | 0)] : top; limb([src[0], src[1], src[2]], norm([Math.cos(a), up, Math.sin(a)]), 3.0 + r() * 1.8, src[3] * 0.62, 0); }
  // the crown: clumps of leaf cards round the ends (some ends left bare), bare twig fans between
  const C = clumps.reduce((a, p) => add(a, p, 1 / clumps.length), [0, 0, 0]);
  for (const p of clumps) {
    const bare = r() < 0.3, n = bare ? 2 : 5 + (r() * 3 | 0), sz = 0.9 + r() * 0.6;
    for (let i = 0; i < n; i++) {
      const c = add(p, [(r() - 0.5) * 1.6, (r() - 0.3) * 1.2, (r() - 0.5) * 1.6]), a = r() * TAU, tilt = (r() - 0.5) * 1.2;
      const ax = [Math.cos(a) * sz, 0, Math.sin(a) * sz], ay = [Math.sin(a) * Math.sin(tilt) * sz, Math.cos(tilt) * sz, -Math.cos(a) * Math.sin(tilt) * sz];
      const nn = norm([c[0] - C[0], (c[1] - C[1]) + 0.6, c[2] - C[2]]);
      B.card(c, ax, ay, bare || r() < 0.25 ? 'twig' : 'leaf', nn, sway(c) + 0.25);
    }
  }
  return { geo: B.geo(), h: Ht };
}
// a conifer: straight up, whorls of sprigs drooping from the trunk, shorter towards the spire
function pineShape(seed) {
  const r = rng(seed), B = new TB(), Ht = 11 + r() * 4, base = 0.24;
  const sway = p => Math.max(0, p[1] - 1) / Ht;
  B.tube([[0, -0.2, 0, base * 1.35], [0, 0.6, 0, base], [0, Ht * 0.5, 0, base * 0.62], [0, Ht * 0.85, 0, base * 0.25], [0, Ht, 0, 0.02]], 6, sway);
  const y0 = Ht * 0.2, step = 0.55 + r() * 0.15;
  for (let y = y0, w = 0; y < Ht - 0.3; y += step * (1 - (y - y0) / Ht * 0.4), w++) {
    const f = (y - y0) / (Ht - y0), L = (2.6 + r() * 0.5) * (1 - f) ** 0.95 + 0.35, n = 5 + (r() * 2 | 0), a0 = r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + (r() - 0.5) * 0.4, droop = -0.25 - r() * 0.25 - (1 - f) * 0.15, d = norm([Math.cos(a), droop, Math.sin(a)]), side = norm(cross(d, [0, 1, 0]));
      const c = add([0, y, 0], d, L * 0.5), ax = d.map(v => v * L * 0.55), wid = L * 0.42;
      const up = norm(cross(side, d)), n1 = norm([d[0], 0.7, d[2]]);
      B.card(c, ax, side.map(v => v * wid * 0.55), 'sprig', n1, sway(c) + L * 0.06);          // flat: the sprig seen from above or below
      B.card(add(c, up, -0.05), ax, up.map(v => v * wid * 0.35), 'sprig', n1, sway(c) + L * 0.06);   // and on edge, so it has body from the side
    }
  }
  return { geo: B.geo(), h: Ht };
}

// ------------------------------------------------------------------ the material: lit by the night, the lamps, the lightning; sways
const VS = `
attribute float aSway;
uniform float uTime; uniform vec2 uWind; uniform float uGust;
varying vec2 vUv; varying vec3 vN; varying vec3 vWP; varying float vDepth;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  float ph = dot(instanceMatrix[3].xz, vec2(0.37, 0.53));
  float k = aSway * aSway;
  vec2 bend = uWind * (0.06 + uGust * 0.22) * k * (1.0 + 0.45 * sin(uTime * 1.7 + ph)) + vec2(sin(uTime * 4.3 + ph * 3.0 + position.y), cos(uTime * 3.7 + ph * 2.0 + position.x)) * k * (0.03 + uGust * 0.05);
  wp.xz += bend * 0.8; wp.y -= dot(bend, bend) * 0.3;
  vWP = wp.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 mv = viewMatrix * wp; vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D map; uniform vec4 uLP[12]; uniform vec3 uLC[12]; uniform float uFlash; uniform vec3 uAmb; uniform vec3 uFog;
varying vec2 vUv; varying vec3 vN; varying vec3 vWP; varying float vDepth;
void main(){
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.45) discard;
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n * 0.6 + vec3(0.0, 0.4, 0.0);
  vec3 alb = t.rgb * t.rgb;   // (sRGB-ish to linear)
  vec3 L = uAmb * (0.55 + 0.45 * max(n.y, 0.0)) * 0.9;
  for (int i = 0; i < 12; i++) {
    vec3 d = uLP[i].xyz - vWP; float r = length(d), R = uLP[i].w * 1.25;
    if (r < R) { float f = 1.0 - r / R; L += uLC[i] * f * f / (1.0 + r * r * 0.35) * (0.35 + 0.65 * max(dot(n, d / r), 0.0)) * 1.6; }
  }
  L += vec3(0.62, 0.7, 0.95) * uFlash * (0.5 + 0.5 * max(n.y, 0.0)) * 1.4;
  vec3 c = alb * L;
  c = pow(c, vec3(0.4545));
  float fg = smoothstep(14.0, 88.0, vDepth);
  gl_FragColor = vec4(mix(c, uFog, fg), 1.0);
}`;

export class StormTrees {
  // list: [{ x, y, z, s, kind, ry }]
  constructor(group, list) {
    this.group = group; this.meshes = [];
    this.uni = { map: { value: atlas() }, uTime: { value: 0 }, uGust: { value: 0.3 }, uWind: U.uWind, uLP: U.uLP, uLC: U.uLC, uFlash: U.uFlash, uAmb: { value: new THREE.Vector3(0.05, 0.06, 0.09) }, uFog: { value: new THREE.Vector3(0x07 / 255, 0x09 / 255, 0x0f / 255) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide });
    this.mat.name = 'manor:trees';
    // each kind in three shapes, and each shape stands in one patch of the grounds round the house, so
    // the trees behind you aren't drawn (an instanced draw is skipped only when all of it is out of view)
    const shapes = { oak: [11, 23, 37].map(oakShape), pine: [5, 17, 29].map(pineShape) };
    // (the patches: west, east, and the lawns in front of the house; the few behind it go with the side
    // they're nearer)
    const groups = new Map(), patch = t => t.x < -16 ? 0 : t.x > 12 ? 1 : t.z < -12 ? (t.x < -2 ? 0 : 1) : 2;
    list.forEach(t => { const sh = shapes[t.kind] ?? shapes.oak, v = patch(t) % sh.length, key = t.kind + v; if (!groups.has(key)) groups.set(key, { shape: sh[v], items: [] }); groups.get(key).items.push(t); });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    for (const [key, { shape, items }] of groups) {
      const m = new THREE.InstancedMesh(shape.geo, this.mat, items.length); m.name = 'manor:trees:' + key;
      items.forEach((t, i) => { q.setFromAxisAngle(up, t.ry ?? 0); sc.setScalar(t.s); pos.set(t.x, t.y, t.z); m4.compose(pos, q, sc); m.setMatrixAt(i, m4); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere?.(); m.matrixAutoUpdate = false;
      group.add(m); this.meshes.push(m);
    }
    this.tris = this.meshes.reduce((a, m) => a + m.geometry.index.count / 3 * m.count, 0);
  }
  update(t, gust) { this.uni.uTime.value = t; this.uni.uGust.value += ((gust ?? 0.3) - this.uni.uGust.value) * 0.1; }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); this.group.remove(m); } this.mat.dispose(); }
}
