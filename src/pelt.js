// Skinning a deer (Whitetail Ridge only). Once a doe or buck is down, draw a knife along its belly to open
// the hide, then take hold of the edge and pull: it peels off round the body, muscle and fat underneath.
// More knife strokes along the edge free it too (that's how flatscreen does it). The finished pelt is a
// heavy cloth you can carry, throw and hang on the buck pole. Fawns can't be skinned.
//
// How it works: the deer's own shape is never changed. The coat's material gets a few lines of shader that
// work out, from where a point sits on the standing deer, how far round the body it is from the belly
// (0 at the belly, up over the side that's facing up, along the back, and round to 1 at the belly again).
// Anything the peel has passed is drawn as muscle. The loose hide is a small cloth of its own (not the
// game's physics world), pinned along that same line until it's free.
import * as THREE from '../vendor/three.module.js';
const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lin = h => new THREE.Color(h);

// the trunk on the standing deer (the same rings deer.js builds it from): z, the middle's height, half-width, up, down
const RINGS = [[-0.62, 0.838, 0.142, 0.096, 0.21], [-0.53, 0.826, 0.162, 0.108, 0.235], [-0.45, 0.815, 0.16, 0.112, 0.21], [-0.34, 0.808, 0.146, 0.114, 0.152], [-0.21, 0.804, 0.149, 0.118, 0.165], [-0.07, 0.804, 0.158, 0.124, 0.196], [0.07, 0.81, 0.168, 0.13, 0.238], [0.19, 0.82, 0.168, 0.14, 0.27], [0.29, 0.834, 0.16, 0.152, 0.272], [0.37, 0.852, 0.15, 0.148, 0.245]];
const Z0 = -0.6, Z1 = 0.36, AXIS = 0.8;   // (the hide comes off between these; AXIS: the height the angle is measured round)
function ring(z) {
  let i = 0; while (i < RINGS.length - 2 && RINGS[i + 1][0] < z) i++;
  const a = RINGS[i], b = RINGS[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]));
  return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t), mix(a[4], b[4], t)];
}
// the spot on the standing deer's skin, `o` (0..1) of the way round from the belly, at `z`
function skinPoint(o, z, side, out, lift = 0) {
  const a = o * TAU, [yc, w, up, dn] = ring(z), sx = Math.sin(a) * side, cy = -Math.cos(a), h = cy >= 0 ? up : dn;
  return out.set(sx * (w + lift), yc + cy * (h + lift), z);
}

// ------------------------------------------------------------------ pictures (drawn here)
let TEX = null;
function pictures() {
  if (TEX) return TEX;
  // muscle: bundles of long fibres, wet and dark between them, thin white seams, yellowish fat, a few vessels
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#6a1715'; g.fillRect(0, 0, N, N);
  const wrap = (x, y, f) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) f(x + ox, y + oy); };
  for (let b = 0; b < 46; b++) {   // the bundles: a lighter belly, a dark line on each side
    const y = b / 46 * N, h = N / 46 * (0.7 + Math.random() * 0.9), ph = Math.random() * 6, q = g.createLinearGradient(0, y, 0, y + h);
    q.addColorStop(0, 'rgba(34,4,6,.55)'); q.addColorStop(0.4, 'rgba(146,40,34,.5)'); q.addColorStop(0.6, 'rgba(128,32,28,.45)'); q.addColorStop(1, 'rgba(34,4,6,.5)');
    g.fillStyle = q; wrap(0, 0, (X, Y) => { if (X) return; g.beginPath(); for (let x = 0; x <= N; x += 16) g.lineTo(x, Y + y + Math.sin(x / N * TAU + ph) * 5); for (let x = N; x >= 0; x -= 16) g.lineTo(x, Y + y + h + Math.sin(x / N * TAU + ph) * 5); g.fill(); });
  }
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * N, y = Math.random() * N, L = 20 + Math.random() * 70, d = Math.random(), bend = (Math.random() - 0.5) * 5;
    g.strokeStyle = d < 0.5 ? `rgba(40,4,6,${0.15 + Math.random() * 0.3})` : d < 0.86 ? `rgba(178,58,48,${0.12 + Math.random() * 0.26})` : `rgba(226,170,158,${0.08 + Math.random() * 0.2})`;
    g.lineWidth = 0.5 + Math.random() * 1.1;
    wrap(x, y, (X, Y) => { if (X > N || X + L < 0 || Y > N + 8 || Y < -8) return; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + L * 0.5, Y + bend, X + L, Y + 2); g.stroke(); });
  }
  for (let i = 0; i < 150; i++) {   // fat and torn film left behind: thin streaks lying with the muscle, thicker here and there
    const big = i < 16, x = Math.random() * N, y = Math.random() * N, L = (big ? 50 : 12) + Math.random() * (big ? 60 : 34), w = big ? 5 + Math.random() * 6 : 1 + Math.random() * 2.2, fat = Math.random() < 0.55;
    wrap(x, y, (X, Y) => { if (X > N + L || X < -L || Y > N + 12 || Y < -12) return; g.save(); g.translate(X, Y); g.scale(L / 2, w); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, fat ? 'rgba(206,172,128,.42)' : 'rgba(206,176,180,.32)'); q.addColorStop(1, 'rgba(170,96,88,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); });
  }
  for (let i = 0; i < 14; i++) {
    let x = Math.random() * N, y = Math.random() * N; g.strokeStyle = 'rgba(46,8,26,.65)'; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += 8 + Math.random() * 10; y += (Math.random() - 0.5) * 18; g.lineTo(x, y); } g.stroke();
  }
  const meat = new THREE.CanvasTexture(c); meat.wrapS = meat.wrapT = THREE.RepeatWrapping; meat.colorSpace = THREE.SRGBColorSpace; meat.anisotropy = 4; meat.generateMipmaps = true;
  // the hide's outline: a trunk with a leg at each corner, ragged all the way round. x along the deer, y across
  const m = document.createElement('canvas'); m.width = m.height = 256; const h = m.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, 256, 256); h.fillStyle = '#fff'; h.beginPath();
  const pts = [[10, 118], [4, 60], [20, 8], [58, 4], [70, 34], [112, 24], [150, 30], [186, 22], [200, 4], [236, 10], [250, 62], [236, 112], [246, 128]];
  const out = [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [x, 256 - y])], fine = [];
  out.forEach((p, i) => { const q = out[(i + 1) % out.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 7)); for (let k = 0; k < n; k++) fine.push([mix(p[0], q[0], k / n) + (Math.random() - 0.5) * 5, mix(p[1], q[1], k / n) + (Math.random() - 0.5) * 5]); });
  fine.forEach(([x, y], i) => i ? h.lineTo(x, y) : h.moveTo(x, y)); h.closePath(); h.fill();
  return TEX = { meat, shape: new THREE.CanvasTexture(m) };
}

// ------------------------------------------------------------------ the carcass: the coat's own material, plus muscle where the hide is gone
const GLSL = `
  float hideRound(vec3 p, float s){ float a = atan(p.x * s, -(p.y - ${AXIS.toFixed(2)})); return (a < 0.0 ? a + 6.2831853 : a) / 6.2831853; }
  float hideArea(vec3 p){ return smoothstep(${(Z0 - 0.03).toFixed(3)}, ${Z0.toFixed(3)}, p.z) * (1.0 - smoothstep(${Z1.toFixed(3)}, ${(Z1 + 0.03).toFixed(3)}, p.z)) * smoothstep(0.5, 0.53, p.y); }`;
function carcass(d) {
  const from = d.mesh.material[0], m = from.clone(), u = { uPeel: { value: 0 }, uSide: { value: d.side }, uCut: { value: new THREE.Vector2(9, -9) }, uMeat: { value: pictures().meat } };
  m.color.copy(from.color);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uPeel, uSide;' + GLSL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; transformed -= normal * 0.007 * hideArea(position) * step(hideRound(position, uSide), uPeel);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uPeel, uSide; uniform vec2 uCut; uniform sampler2D uMeat; float gMeat = 0.0, gFibre = 0.0;' + GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float wob = (sin(vRest.z * 61.0) + sin(vRest.z * 23.0 + 1.7)) * 0.006, r = hideRound(vRest, uSide);
          vec3 rag = vRest + ((texture2D(uMeat, vec2(r * 1.3 + vRest.y * 0.6, vRest.z * 0.9)).rgr - 0.3) * vec3(0.0, 0.05, 0.07)); float area = hideArea(rag);   // (a torn edge, not a ruled one)
          float gone = step(0.5, area) * step(r, uPeel + wob);
          // the first cut: a thin line down the belly before any of it is off
          float mid = min(r, 1.0 - r) * 6.2831853, cut = smoothstep(0.1, 0.045, mid + wob) * step(uCut.x, vRest.z) * step(vRest.z, uCut.y) * step(vRest.y, ${AXIS.toFixed(2)}) * step(0.5, area);
          gMeat = max(gone, cut);
          float up = 1.0 - abs(r - 0.5) * 2.0;   // 0 at the belly, 1 along the back
          float ham = smoothstep(-0.3, -0.42, vRest.z), sho = smoothstep(0.1, 0.22, vRest.z) * smoothstep(0.25, 0.4, up);
          // the fibres run different ways over the ham, the shoulder and the side
          vec2 side = vec2(vRest.z * 1.5 + up * 0.5, up * 1.7 + vRest.z * 0.35), slant = vec2(up * 1.3 + vRest.z * 0.9, vRest.z * 2.2 - up * 0.7);
          vec3 meat = mix(texture2D(uMeat, side).rgb, texture2D(uMeat, slant).rgb, max(ham, sho));
          meat *= 0.72 + 0.5 * smoothstep(0.05, 0.5, up);
          // seams where the big muscles meet, and the silvery film over the loin
          float seam = smoothstep(0.02, 0.0, abs(vRest.z + 0.34 + up * 0.1 - 0.05)) + smoothstep(0.016, 0.0, abs(vRest.z - 0.16 + (up - 0.5) * 0.16)) * step(0.2, up);
          meat = mix(meat, vec3(0.2, 0.02, 0.02), min(1.0, seam) * 0.65);
          float film = smoothstep(0.72, 0.86, up) * (1.0 - smoothstep(0.95, 1.0, up)) * (0.55 + 0.45 * sin(vRest.z * 40.0 + up * 30.0));
          meat = mix(meat, vec3(0.5, 0.36, 0.36), film * 0.42);
          // ribs showing faintly through the side
          float rib = smoothstep(0.55, 1.0, sin(vRest.z * 88.0 + abs(r - 0.5) * 5.0)) * smoothstep(-0.12, 0.0, vRest.z) * (1.0 - smoothstep(0.24, 0.32, vRest.z)) * smoothstep(0.2, 0.34, up) * (1.0 - smoothstep(0.66, 0.8, up)) * (1.0 - sho * 0.7);
          meat = mix(meat, vec3(0.5, 0.33, 0.27), rib * 0.4);
          gFibre = clamp(1.0 - meat.r * 1.8, 0.0, 1.0); meat *= 1.25;
          // a pale rim of cut skin where the hide still holds on
          float rim = step(0.5, area) * smoothstep(0.018, 0.0, abs(r - uPeel - wob)) * step(0.001, uPeel) * step(uPeel, 0.995);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(meat, vec3(0.1, 0.008, 0.008), cut * (1.0 - gone)) * diffuse, gMeat);
          rim = max(rim, step(r, uPeel) * step(0.25, area) * step(area, 0.5)); // (and round the ends of it)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.4, 0.36) * diffuse, rim * 0.6); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.46 + 0.3 * gFibre, gMeat);')
      .replace('#include <normal_fragment_maps>', 'vec3 nSmooth = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nSmooth, gMeat * 0.85));');
  };
  m.customProgramCacheKey = () => 'deer-carcass';
  return { mat: m, u, from };
}

// ------------------------------------------------------------------ the loose hide
const NU = 9, NV = 13, SU = 2, SV = 2, RU = (NU - 1) * SU + 1, RV = (NV - 1) * SV + 1;   // cloth points along and across; the drawn mesh is finer
const _a = new V3(), _b = new V3(), _c = new V3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4();
const DT = 1 / 72;
let HIDEMAT = null;
function hideMaterial(hair) {
  if (HIDEMAT) return HIDEMAT;
  const P = pictures(), m = new THREE.MeshStandardMaterial({ map: hair.map, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, alphaMap: P.shape, alphaTest: 0.5 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uMeat = { value: P.meat };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMeat;')
      // the flesh side: pale, wet skin with scraps of red still on it
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (!gl_FrontFacing) { vec3 t = texture2D(uMeat, vAlphaMapUv * vec2(2.0, 3.0)).rgb; diffuseColor.rgb = mix(vec3(0.5, 0.31, 0.26), t * 1.2, 0.3 + 0.5 * smoothstep(0.25, 0.5, abs(vAlphaMapUv.y - 0.5)) * smoothstep(0.1, 0.5, t.r)) * diffuse; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (!gl_FrontFacing) roughnessFactor = 0.42;');
  };
  m.customProgramCacheKey = () => 'deer-hide';
  return HIDEMAT = m;
}
const COLS = { doe: [0xece5d9, 0x9e8b74, 0x8f7a64, 0x665545], buck: [0xe7dfd2, 0x917e68, 0x84705b, 0x564739] };

class Pelt {
  constructor(sys, d) {
    this.sys = sys; this.d = d; this.s = d.scale; this.side = d.side; this.p = 0.05; this.free = false; this.still = 0; this.asleep = false; this.hung = null; this.grips = []; this.acc = 0;
    const n = NU * NV; this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 3);
    this.lu = (Z1 - Z0) / (NU - 1) * this.s;
    this.lv = []; for (let i = 0; i < NU; i++) { const [, w, up, dn] = ring(mix(Z0, Z1, i / (NU - 1))), h = (up + dn) / 2; this.lv.push(PI * (3 * (w + h) - Math.sqrt((3 * w + h) * (w + 3 * h))) / (NV - 1) * this.s); }
    this.ld = this.lv.map((l, i) => Math.hypot((l + this.lv[Math.min(NU - 1, i + 1)]) / 2, this.lu));
    const g = this.geo = new THREE.BufferGeometry(), rn = RU * RV, uv = new Float32Array(rn * 2), col = new Float32Array(rn * 3), idx = [], C = COLS[d.kind].map(lin), k = new THREE.Color();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rn * 3), 3)); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    for (let j = 0; j < RV; j++) for (let i = 0; i < RU; i++) {
      const q = j * RU + i, o = j / (RV - 1), up = 1 - Math.abs(o - 0.5) * 2;   // (0 at the belly, 1 along the back)
      uv[q * 2] = i / (RU - 1); uv[q * 2 + 1] = o;
      up < 0.22 ? k.copy(C[0]).lerp(C[1], sstep(0.1, 0.22, up)) : up < 0.6 ? k.copy(C[1]).lerp(C[2], (up - 0.22) / 0.38) : k.copy(C[2]).lerp(C[3], sstep(0.6, 0.92, up));
      const v = 1.18 * (0.94 + 0.12 * Math.random()); col[q * 3] = k.r * v; col[q * 3 + 1] = k.g * v; col[q * 3 + 2] = k.b * v;
      if (i < RU - 1 && j < RV - 1) { const a = q, b = q + 1, c = q + RU, e = c + 1; if (this.side > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c); }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, hideMaterial(sys.hair)); this.mesh.name = 'deer:pelt'; this.mesh.frustumCulled = false; sys.group.add(this.mesh);
    this._root(); const w = _c;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { this._edge(Math.max(this.p, 0), i, w); const q = (j * NU + i) * 3; this.P[q] = this.O[q] = w.x; this.P[q + 1] = this.O[q + 1] = w.y; this.P[q + 2] = this.O[q + 2] = w.z; }
    this._draw();
  }
  _root() { const b = this.d.B.root; this.root = this.root ?? new THREE.Matrix4(); this.root.multiplyMatrices(b.matrixWorld, this.d.bindInv[0]); }
  _edge(o, i, out, lift = 0.012) { skinPoint(o, mix(Z0, Z1, i / (NU - 1)), this.side, out, lift).applyMatrix4(this.root); if (out.y < 0.02) out.y = 0.02; return out; }
  // the loose point nearest a hand (or a ray): [index, distance]
  near(p) { let b = -1, bd = 1e9; for (let j = 0; j < NV; j++) { if (!this.free && j / (NV - 1) > this.p) break; for (let i = 0; i < NU; i++) { const q = (j * NU + i) * 3, d = Math.hypot(this.P[q] - p.x, this.P[q + 1] - p.y, this.P[q + 2] - p.z); if (d < bd) { bd = d; b = j * NU + i; } } } return [b, bd]; }
  nearRay(o, dir, L) {
    let b = -1, bd = 0.14, at = 0;
    for (let j = 0; j < NV; j++) { if (!this.free && j / (NV - 1) > this.p) break; for (let i = 0; i < NU; i++) { const q = (j * NU + i) * 3; _a.set(this.P[q] - o.x, this.P[q + 1] - o.y, this.P[q + 2] - o.z); const t = _a.dot(dir); if (t < 0 || t > L) continue; const d = _a.addScaledVector(dir, -t).length(); if (d < bd) { bd = d; b = j * NU + i; at = t; } } }
    return [b, at];
  }
  grip(k, pos) { const g = { k, pos: pos.clone(), prev: pos.clone(), vel: new V3() }; this.grips.push(g); this.wake(); if (this.hung) this.sys.unhang(this); return g; }
  letGo(g) {
    const i = this.grips.indexOf(g); if (i >= 0) this.grips.splice(i, 1);
    this.wake();
    if (this.free && !this.grips.length) {
      if (this.sys.tryHang(this)) return;
      for (let q = 0; q < this.P.length; q += 3) { const v = clamp(g.vel.length(), 0, 7) / Math.max(1e-4, g.vel.length()); this.O[q] = mix(this.O[q], this.P[q] - g.vel.x * v * DT, 0.6); this.O[q + 1] = mix(this.O[q + 1], this.P[q + 1] - g.vel.y * v * DT, 0.6); this.O[q + 2] = mix(this.O[q + 2], this.P[q + 2] - g.vel.z * v * DT, 0.6); }
    }
  }
  wake() { this.asleep = false; this.still = 0; }
  // how hard it's being pulled past the hide that's already loose (metres)
  pull() {
    if (this.free || !this.grips.length) return 0;
    let most = 0;
    for (const g of this.grips) { const i = g.k % NU, j = Math.floor(g.k / NU); this._edge(this.p, i, _a); most = Math.max(most, g.pos.distanceTo(_a) - (this.p * (NV - 1) - j) * this.lv[i] * 1.02); }
    return most;
  }
  tick(dt) {
    if (this.asleep) return;
    for (const g of this.grips) { g.vel.lerp(_a.subVectors(g.pos, g.prev).divideScalar(Math.max(dt, 1e-3)), 0.35); g.prev.copy(g.pos); }
    if (!this.free) this._root();
    this.acc = Math.min(this.acc + dt, DT * 3.5);
    while (this.acc >= DT) { this.acc -= DT; this._step(); }
    this._draw();
    if (this.grips.length) { this.still = 0; return; }
    if ((this.still += dt) < 0.6) return;
    const w = this.was ??= new Float32Array(this.P.length); let most = 0; for (let i = 0; i < w.length; i++) { most = Math.max(most, Math.abs(w[i] - this.P[i])); w[i] = this.P[i]; }
    this.still = 0; if (most < 0.006) this.asleep = true;
  }
  _step() {
    const P = this.P, O = this.O, pv = this.p * (NV - 1), last = this.free ? NV - 1 : Math.min(NV - 1, Math.floor(pv)), s = this.s;
    for (let j = 0; j <= last; j++) for (let i = 0; i < NU; i++) { const q = (j * NU + i) * 3; for (let c = 0; c < 3; c++) { const v = (P[q + c] - O[q + c]) * 0.985; O[q + c] = P[q + c]; P[q + c] += v - (c === 1 ? 9.8 * DT * DT : 0); } }
    // the rows still on the deer sit on the line it's peeling along
    if (!this.free) for (let i = 0; i < NU; i++) { this._edge(this.p, i, _a); for (let j = last + 1; j < NV; j++) { const q = (j * NU + i) * 3; P[q] = O[q] = _a.x; P[q + 1] = O[q + 1] = _a.y; P[q + 2] = O[q + 2] = _a.z; } }
    const held = this.mark ??= new Uint8Array(NU * NV); held.fill(0); for (const g of this.grips) held[g.k] = 1; if (this.hung) for (const k of this.hung.keys) held[k] = 1;
    if (!this.free) held.fill(1, (last + 1) * NU);
    const link = (a, b, len, k = 1) => {
      const A = a * 3, B = b * 3, dx = P[B] - P[A], dy = P[B + 1] - P[A + 1], dz = P[B + 2] - P[A + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz); if (L < 1e-6 || (k < 1 && L > len)) return;
      const fa = held[a], fb = held[b]; if (fa && fb) return; const e = (L - len) / L * (fa || fb ? 1 : 0.5) * (k < 1 ? k : 1);
      if (!fa) { P[A] += dx * e; P[A + 1] += dy * e; P[A + 2] += dz * e; } if (!fb) { P[B] -= dx * e; P[B + 1] -= dy * e; P[B + 2] -= dz * e; }
    };
    const body = this.d.mesh.visible && !this.d.alive && Math.hypot(P[0] - this.d.x, P[2] - this.d.z) < 3; if (body) { this._root(); _mi.copy(this.root).invert(); }
    for (let it = 0; it < 5; it++) {
      for (const g of this.grips) { const q = g.k * 3; P[q] = g.pos.x; P[q + 1] = g.pos.y; P[q + 2] = g.pos.z; }
      if (this.hung) this.hung.keys.forEach((k, n) => { const h = this.hung.at[n]; P[k * 3] = h[0]; P[k * 3 + 1] = h[1]; P[k * 3 + 2] = h[2]; });
      for (let j = 0; j <= last; j++) for (let i = 0; i < NU; i++) {
        const k = j * NU + i, edge = !this.free && j === last;
        if (i < NU - 1) { link(k, k + 1, this.lu); if (j < NV - 1 && !edge) { link(k, k + NU + 1, this.ld[i]); link(k + 1, k + NU, this.ld[i]); } }
        if (j < NV - 1) link(k, k + NU, edge ? Math.max(0.004, (pv - j) * this.lv[i]) : this.lv[i]);
        if (i < NU - 2) link(k, k + 2, this.lu * 1.7, 0.25);   // (hide is stiff: it doesn't fold up flat)
        if (j < NV - 2 && this.free) link(k, k + NU * 2, this.lv[i] * 1.7, 0.25);
      }
      if (it === 2 || it === 4) for (let j = 0; j <= last; j++) for (let i = 0; i < NU; i++) {
        const k = j * NU + i, q = k * 3; if (held[k]) continue;
        if (body) {   // lying over the carcass
          _a.set(P[q], P[q + 1], P[q + 2]).applyMatrix4(_mi);
          if (_a.z > Z0 - 0.06 && _a.z < 0.5) { const [yc, w, up, dn] = ring(_a.z), h = _a.y > yc ? up : dn, nx = _a.x / (w + 0.014), ny = (_a.y - yc) / (h + 0.014), r = Math.hypot(nx, ny); if (r < 1 && r > 1e-3) { _a.x /= r; _a.y = yc + (_a.y - yc) / r; _a.applyMatrix4(this.root); P[q] = _a.x; P[q + 1] = _a.y; P[q + 2] = _a.z; } }
        }
        for (const b of this.boxes(P[q], P[q + 2])) {
          if (P[q] < b.min.x || P[q] > b.max.x || P[q + 2] < b.min.z || P[q + 2] > b.max.z || P[q + 1] < b.min.y || P[q + 1] > b.max.y + 0.012) continue;
          const t = b.max.y + 0.012 - P[q + 1], x0 = P[q] - b.min.x, x1 = b.max.x - P[q], z0 = P[q + 2] - b.min.z, z1 = b.max.z - P[q + 2], least = Math.min(t, x0, x1, z0, z1);
          if (least === t) P[q + 1] += t; else if (least === x0) P[q] -= x0; else if (least === x1) P[q] += x1; else if (least === z0) P[q + 2] -= z0; else P[q + 2] += z1;
        }
        const floor = 0.014 + ((i * 7 + j * 5) % 4) * 0.002; if (P[q + 1] < floor) { P[q + 1] = floor; O[q] = mix(O[q], P[q], 0.6); O[q + 2] = mix(O[q + 2], P[q + 2], 0.6); }
      }
    }
  }
  boxes(x, z) { return this.sys.ctx?.world?.boxesNear?.(x, z) ?? []; }
  _draw() {   // the cloth, smoothed in between its points (Catmull-Rom both ways)
    const P = this.P, out = this.geo.attributes.position.array, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    const row = this._row ??= new Float32Array(NV * RU * 3);
    for (let j = 0; j < NV; j++) for (let i = 0; i < RU; i++) { const b = Math.min(NU - 2, Math.floor(i / SU)), t = i / SU - b, at = k => (j * NU + clamp(k, 0, NU - 1)) * 3, A = at(b - 1), B = at(b), C = at(b + 1), D = at(b + 2), o = (j * RU + i) * 3; for (let c = 0; c < 3; c++) row[o + c] = cr(P[A + c], P[B + c], P[C + c], P[D + c], t); }
    for (let j = 0; j < RV; j++) { const b = Math.min(NV - 2, Math.floor(j / SV)), t = j / SV - b, at = k => clamp(k, 0, NV - 1) * RU * 3, A = at(b - 1), B = at(b), C = at(b + 1), D = at(b + 2); for (let i = 0; i < RU * 3; i++) out[j * RU * 3 + i] = cr(row[A + i], row[B + i], row[C + i], row[D + i], t); }
    for (let k = 1; k < out.length; k += 3) if (out[k] < 0.011) out[k] = 0.011;
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); }
}

// ------------------------------------------------------------------ the whole thing, owned by the hunting map
export class Pelts {
  // o: { pole: { x, z, y, ry, w } }: the buck pole's crossbar
  constructor(herd, o = {}) { this.herd = herd; this.pole = o.pole ?? null; this.list = []; this.work = new Map(); this.ctx = null; this.count = 0; this.hungN = 0; this.on = true; this.told = false; }
  build(k) { this.group = k.group; this.hair = { map: this.herd.mat.map }; this.list = []; this.work.clear(); this.reset(); this.herd.onReset = () => this.reset(); }
  attach(ctx) { this.ctx = ctx; }
  reset() {
    for (const p of this.list) p.dispose(); this.list = [];
    for (const [d, w] of this.work) { d.mesh.material[0] = w.c.from; w.c.mat.dispose(); d.skinned = 0; } this.work.clear();
    this.count = 0; this.hungN = 0; this.told = false;
  }
  _can(d) { return this.on && !d.alive && d.fallen && d.visible && d.kind !== 'fawn' && d.dieT > 1.2; }
  _start(d) {
    let w = this.work.get(d); if (w) return w;
    const c = carcass(d); d.mesh.material[0] = c.mat;
    w = { d, c, cut: [9, -9], pelt: null, cd: 0 }; this.work.set(d, w); return w;
  }
  _say(t, s = 3) { this.ctx?.note?.(t, s); }
  // the knife's tip, every frame it's out. Skinning strokes are slow, so this doesn't wait for a slash.
  knife(h, dt) {
    if (!h.ctrl) { this._flat(h); return; }
    const tip = h.tip; if (!tip) return;
    for (const d of this.herd.deer) {
      if (d.alive || !d.fallen || !d.visible || Math.hypot(d.x - tip.x, d.z - tip.z) > 1.6) continue;
      if (d.kind === 'fawn') { if (!d.leftAlone && this.on) { d.leftAlone = true; this._say('Leave the fawn be'); } continue; }
      if (!this._can(d)) continue;
      const root = _m.multiplyMatrices(d.B.root.matrixWorld, d.bindInv[0]), s = d.scale;
      const w0 = this.work.get(d);
      if (w0?.pelt?.free) continue;
      _mi.copy(root).invert(); _a.copy(tip).applyMatrix4(_mi);
      const moved = h._peltTip ? h._peltTip.distanceTo(tip) : 0; (h._peltTip ??= new V3()).copy(tip);
      const z = clamp(_a.z, Z0, Z1);
      if (_a.z < Z0 - 0.12 || _a.z > Z1 + 0.12) continue;
      if (!w0?.pelt) {   // opening it up along the belly
        skinPoint(0, z, d.side, _b); const off = Math.hypot(_a.x - _b.x, _a.y - _b.y);
        if (off > 0.09 || moved < 0.0015) continue;
        const w = this._start(d), was = Math.max(0, w.cut[1] - w.cut[0]), r = 0.035;
        if (w.cut[1] < w.cut[0]) w.cut = [z - r, z + r];
        else if (z > w.cut[0] - 0.14 && z < w.cut[1] + 0.14) w.cut = [Math.min(w.cut[0], z - r), Math.max(w.cut[1], z + r)];
        if (this._opened(w, h, tip) > was + 0.004) this._cutFx(h, tip);
      } else {   // freeing more of it with the blade, along the edge it's peeling from
        const p = w0.pelt; skinPoint(p.p, z, d.side, _b);
        if (_a.distanceTo(_b) > 0.13 || moved < 0.0015) continue;
        this._advance(w0, Math.min(0.012, moved * 0.22 / s)); this._cutFx(h, tip);
      }
      return;
    }
  }
  // the cut along the belly so far; long enough, and the hide comes loose along it. Returns its length
  _opened(w, h, at) {
    w.cut = [Math.max(Z0, w.cut[0]), Math.min(Z1, w.cut[1])]; w.c.u.uCut.value.set(w.cut[0], w.cut[1]);
    const now = w.cut[1] - w.cut[0];
    if (now > (Z1 - Z0) * 0.72) {
      w.cut = [Z0, Z1]; w.c.u.uCut.value.set(Z0, Z1); w.pelt = new Pelt(this, w.d); this.list.push(w.pelt); w.c.u.uPeel.value = w.pelt.p;
      this.ctx?.sfx?.rip?.(at, 0.5); this._say(h.ctrl ? 'Grab the edge of the hide and pull, or keep cutting' : 'Keep cutting, or let go of the knife and pull it off', 4);
    }
    return now;
  }
  // flatscreen: the blade can't reach the ground, so each stab counts for whatever carcass you're looking at
  _flat(h) {
    const fresh = h.jab > 0 && !(h._jabWas > 0); h._jabWas = h.jab; if (!fresh) return;
    const cam = this.ctx?.camera; if (!cam) return;
    const o = cam.getWorldPosition(new V3()), dir = cam.getWorldDirection(new V3());
    for (const d of this.herd.deer) {
      if (d.alive || !d.fallen || !d.visible) continue;
      const root = _m.multiplyMatrices(d.B.root.matrixWorld, d.bindInv[0]), c = _a.set(0, 0.78, -0.1).applyMatrix4(root), t = _b.subVectors(c, o).dot(dir);
      if (t < 0.3 || t > 2.4 || _b.copy(o).addScaledVector(dir, t).distanceTo(c) > 0.6 * d.scale) continue;
      if (d.kind === 'fawn') { if (this.on && !d.leftAlone) { d.leftAlone = true; this._say('Leave the fawn be'); } return; }
      if (!this._can(d)) return;
      const w = this._start(d), at = new V3();
      if (w.pelt?.free) return;
      if (!w.pelt) {
        skinPoint(0, -0.1, d.side, at).applyMatrix4(root);
        w.cut = w.cut[1] < w.cut[0] ? [-0.24, 0.02] : [w.cut[0] - 0.12, w.cut[1] + 0.12]; this._opened(w, h, at);
      } else { w.pelt._edge(w.pelt.p, NU >> 1, at); this._advance(w, 0.07); }
      this._cutFx(h, at); return;
    }
  }
  _cutFx(h, at) {
    const t = performance.now(); if (t < (this.fxT ?? 0)) return; this.fxT = t + 130;
    this.ctx?.sfx?.[Math.random() < 0.5 ? 'cut' : 'squish']?.(at);
    this.ctx?.gore?.spray?.(at, _c.set(Math.random() - 0.5, 0.6, Math.random() - 0.5), 2, 0.8, 0.7);
    h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(0.35, 30);
  }
  _advance(w, by) {
    const p = w.pelt; if (p.free || by <= 0) return;
    p.p = Math.min(1, p.p + by); p.wake(); w.c.u.uPeel.value = p.p; w.d.skinned = p.p;
    if (p.p >= 1) {
      p.free = true; w.c.u.uPeel.value = 1.1; this.count++; this.herd.pelts = this.count; this.herd._drawBoard();
      this.ctx?.sfx?.rip?.(_a.set(w.d.x, 0.5, w.d.z), 1);
      this._say(this.pole ? 'It\'s off. Hang it on the pole at camp' : 'It\'s off', 4);
    }
  }
  // a hand closing near a loose edge. Returns what main.js holds ({ drag, release }), or null
  grabAt(pos) {
    if (!this.on) return null;
    let best = null, bd = 0.16;
    for (const p of this.list) { const [k, d] = p.near(pos); if (d < bd) { bd = d; best = [p, k]; } }
    return best && this._hold(best[0], best[1], pos);
  }
  // flatscreen: whatever hide you're looking at
  grabRay(o, dir, L = 3) {
    if (!this.on) return null;
    let best = null, bt = L;
    for (const p of this.list) { const [k, t] = p.nearRay(o, dir, bt); if (k >= 0) { bt = t; best = [p, k]; } }
    if (!best) return null;
    const cam = this.ctx?.camera, dist = clamp(bt, 0.8, 1.6), at = () => cam.getWorldDirection(_b).multiplyScalar(dist).add(cam.getWorldPosition(_c));
    return this._hold(best[0], best[1], at().clone(), at);
  }
  _hold(p, k, pos, at) {
    const g = p.grip(k, pos); this.ctx?.sfx?.squish?.(pos);
    return { pelt: p, drag: q => { g.pos.copy(at ? at() : q); return p.mesh.parent !== null; }, release: () => p.letGo(g) };
  }
  // let go of one at the pole and it goes over the crossbar
  tryHang(p) {
    const o = this.pole; if (!o) return false;
    const mid = (Math.floor(NV / 2) * NU + (NU >> 1)) * 3; if (Math.hypot(p.P[mid] - o.x, p.P[mid + 2] - o.z) > 1.9) return false;
    const used = this.list.filter(q => q.hung).map(q => q.hung.slot); let slot = 0; while (used.includes(slot)) slot++; if (slot >= o.slots) return false;
    const c = Math.cos(o.ry), s = Math.sin(o.ry), x0 = (slot - (o.slots - 1) / 2) * o.gap, keys = [], at = [], row = NV >> 1;
    for (let i = 0; i < NU; i++) { const u = x0 + (i / (NU - 1) - 0.5) * p.lu * (NU - 1); for (const n of [0, -1, 1]) { const w = n * p.side * 0.09; keys.push((row + n) * NU + i); at.push([o.x + c * u + s * w, o.y - Math.abs(n) * 0.045, o.z - s * u + c * w]); } }
    p.hung = { slot, keys, at };
    // lay it over the bar: each half starts on its own side
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const q = (j * NU + i) * 3, off = (j - row) * p.lv[i], sg = Math.sign(off) * p.side, A = at[i * 3]; p.P[q] = p.O[q] = A[0] + s * sg * 0.1; p.P[q + 1] = p.O[q + 1] = Math.max(0.1, o.y - Math.abs(off)); p.P[q + 2] = p.O[q + 2] = A[2] + c * sg * 0.1; }
    this.hungN = this.list.filter(q => q.hung).length; p.wake(); this.ctx?.sfx?.deerBrush?.(_a.set(o.x, o.y, o.z), 1); this._say(this.hungN === 1 ? 'Pelt hung' : this.hungN + ' pelts hung', 2.5);
    return true;
  }
  unhang(p) { p.hung = null; this.hungN = this.list.filter(q => q.hung).length; }

  tick(dt) {
    if (!this.ctx || dt <= 0) return;
    for (const h of this.ctx.hands?.() ?? []) { const t = h.held?.type === 'tool' && h.held.tool; if (t && t.def?.melee && !t.def.blunt && !t.def.saw) this.knife(h, dt); else if (h._peltTip) h._peltTip = null; }
    if (!this.told && this.on) for (const d of this.herd.deer) if (this._can(d) && this.herd.lastHead && Math.hypot(d.x - this.herd.lastHead.x, d.z - this.herd.lastHead.z) < 2.2) { this.told = true; this._say('Draw a knife along its belly to open the hide', 4); break; }
    for (const w of this.work.values()) {
      const p = w.pelt; if (!p || p.free) continue;
      const pull = p.pull();
      if (pull > 0.015) {
        this._advance(w, Math.min(0.3, 0.04 + pull * 0.9) * dt);
        if ((this.ripT = (this.ripT ?? 0) - dt) <= 0) { this.ripT = 0.28 + Math.random() * 0.2; const g = p.grips[0]; this.ctx.sfx?.[Math.random() < 0.6 ? 'rip' : 'squish']?.(p._edge(p.p, NU >> 1, _a), 0.3); if (g && Math.random() < 0.6) this.ctx.gore?.drop?.(_a.x, _a.y, _a.z, 0, -0.2, 0, 0.008); }
      }
    }
    for (const p of this.list) p.tick(dt);
  }
}
