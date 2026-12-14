// What comes up, once it's on the floor: one thin sheet of thick liquid, not a lot of round patches. Each pool is a small
// grid of depths (6 mm squares). What lands is poured into it, it runs downhill and outwards over an uneven floor until
// it's too thin to move, and it's drawn from the depth: see-through and yellow at the rim, thick and pale in the middle,
// standing up at the edge and shining like anything wet. At most three pools, one draw call each, and no work once
// they've stopped moving.
import * as THREE from '../vendor/three.module.js';
const N = 160, CELL = 0.006, SIZE = N * CELL, POOLS = 3, LIFE = 90, NN = N * N, half = THREE.DataUtils.toHalfFloat;
const pools = []; let C = null, root = null, warm = 4;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function material(tex) {
  const u = { uF: { value: tex }, uTint: { value: new THREE.Color(0x9c8236) }, uFade: { value: 1 }, uSeed: { value: 0 } };
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x8c8c80, shininess: 120, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec2 vF; varying vec2 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vF = uv; vW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = /* glsl */`uniform sampler2D uF; uniform vec3 uTint; uniform float uFade, uSeed; varying vec2 vF; varying vec2 vW;
      float sH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float sN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sH(i), sH(i + vec2(1, 0)), f.x), mix(sH(i + vec2(0, 1)), sH(i + vec2(1, 1)), f.x), f.y); }
      // how high it stands: rounded over at the rim, flat inside, with the soft lumps under the surface
      float sT(vec2 p) { vec2 f = texture2D(uF, p).rg; return 2.1 * sqrt(max(f.r, 0.0)) + f.g * smoothstep(0.1, 0.7, f.r + f.g); }
      ` + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
        const float q = 0.0035; vec2 fd = 0.25 * (texture2D(uF, vF + vec2(q, q)).rg + texture2D(uF, vF + vec2(-q, q)).rg + texture2D(uF, vF + vec2(q, -q)).rg + texture2D(uF, vF - vec2(q, q)).rg); float sh = fd.r + fd.g * 0.6, sw = max(fwidth(sh), 0.04), sE = smoothstep(0.26 - sw, 0.26 + sw, sh); if (sE < 0.02) discard;
        vec2 sp = vW + uSeed; float m1 = sN(sp * 34.0 + 3.0 * sN(sp * 11.0)), m2 = sN(sp * 95.0 + 2.0 * m1), m3 = sN(sp * 260.0);`)
      .replace('#include <color_fragment>', /* glsl */`
        float mush = smoothstep(0.10, 0.75, fd.g * (0.55 + 0.9 * m1) + (m2 - 0.5) * 0.12), deep = max(mush, smoothstep(1.2, 4.0, sh) * 0.6), lumpK = smoothstep(1.1, 2.4, fd.g);
        vec3 thin = mix(vec3(0.22, 0.112, 0.014), uTint * 0.45, 0.30), thick = mix(vec3(0.40, 0.255, 0.085), uTint, 0.18);
        vec3 sc = mix(thin, thick, deep) * (0.84 + 0.26 * m1 + 0.10 * (m2 - 0.5) * deep);
        sc = mix(sc, mix(vec3(0.46, 0.33, 0.16), vec3(0.34, 0.13, 0.035), smoothstep(0.45, 0.6, sN(sp * 17.0 + 40.0))), lumpK * 0.6);
        diffuseColor.rgb = sc * (0.90 + 0.10 * smoothstep(0.26, 0.8, sh)); diffuseColor.a = sE * uFade * mix(mix(0.40, 0.80, smoothstep(0.3, 2.6, sh + (m1 - 0.5) * 0.4)), 0.97, mush);`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        const float e = ${(1.1 / N).toFixed(6)}; vec2 g = vec2(sT(vF + vec2(e, 0.0)) - sT(vF - vec2(e, 0.0)), sT(vF + vec2(0.0, e)) - sT(vF - vec2(0.0, e))) / ${(CELL * 2000).toFixed(1)};
        g = g * 1.5 + (vec2(m2, sN(sp * 95.0 + 9.0)) - 0.5) * 0.10 * deep + (vec2(m1, sN(sp * 34.0 + 21.0)) - 0.5) * 0.10;
        vec3 uy = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), ux = (viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz, uz = (viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;
        normal = normalize(uy - ux * g.x + uz * g.y);`)
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 wI = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.01)), wV = normalize(vViewPosition), wR = inverseTransformDirection(reflect(-wV, normal), viewMatrix);
        float wF = 0.035 + 0.75 * pow(1.0 - clamp(dot(wV, normal), 0.0, 1.0), 4.0), wL = sin(wR.x * 6.0 + 1.1) * sin(wR.z * 4.5 + 0.4);
        float wE = 0.25 + smoothstep(0.1, 0.95, wR.y) * (0.5 + 1.3 * smoothstep(0.1, 0.55, wL) + 5.0 * smoothstep(0.90, 0.985, wL));
        outgoingLight += diffuseColor.rgb * (vec3(dot(wI, vec3(0.333))) - wI) * 0.6;   // (coloured lights don't turn it green)
        outgoingLight += wI * wF * wE; diffuseColor.a = min(1.0, diffuseColor.a + sE * uFade * wF * wE * 0.5);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clubsick'; return m;
}
export function init(ctx, parent) {
  C = ctx; root = parent; const geo = new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2);
  for (let i = 0; i < POOLS; i++) {
    const data = new Uint16Array(NN * 2), tex = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, material(tex)); mesh.renderOrder = 1; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.position.y = -60; root.add(mesh);
    pools.push({ on: false, mesh, tex, data, h: new Float32Array(NN), l: new Float32Array(NN), bed: new Float32Array(NN), min: new Float32Array(NN), no: new Uint8Array(NN), t: 0, move: 0, acc: 0, x: 0, y: 0, z: 0, i0: N, i1: 0, j0: N, j1: 0 });
  }
}
const vnoise = (s) => { const g = new Float32Array(81); for (let i = 0; i < 81; i++) g[i] = Math.random(); return (u, v) => { u *= s; v *= s; let i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const k = (p, q) => g[((q % 9) * 9 + p % 9)]; return (k(i, j) * (1 - a) + k(i + 1, j) * a) * (1 - b) + (k(i, j + 1) * (1 - a) + k(i + 1, j + 1) * a) * b; }; };
function start(x, y, z, col) {
  let p = pools.find(p => !p.on); if (!p) { p = pools.reduce((a, b) => a.t > b.t ? a : b); if (p.t < 12) return null; }
  p.on = true; p.throw = 0.15; p.reach = vnoise(4); p.x = x; p.y = y; p.z = z; p.t = 0; p.move = 0; p.acc = 0; p.h.fill(0); p.l.fill(0); p.i0 = p.j0 = N; p.i1 = p.j1 = 0;
  const a = vnoise(5), b = vnoise(8), c = vnoise(8), sx = (Math.random() - 0.5) * 0.028, sz = (Math.random() - 0.5) * 0.028;   // (no floor's quite flat: mm of fall per cell)
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) { const u = k / N, v = j / N; p.bed[i] = a(u, v) * 2.4 + b(u * 2, v * 2) * 1.7 + k * sx + j * sz; p.min[i] = 0.40 + c(u * 2.6, v * 2.6) * 0.75; }
  // where it can't go: up a wall, or off the edge of what it's on
  const S = 40, q = N / S; for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) { const wx = x + ((k + 0.5) / S - 0.5) * SIZE, wz = z + ((j + 0.5) / S - 0.5) * SIZE; let f = 0, no = 0; for (const o of C.world.boxesNear(wx, wz)) if (wx > o.min.x && wx < o.max.x && wz > o.min.z && wz < o.max.z) { if (o.max.y > y + 0.012 && o.min.y < y + 0.04) no = 1; else if (o.max.y <= y + 0.012 && o.max.y > f) f = o.max.y; } if (Math.abs(f - y) > 0.02) no = 1; for (let m = 0; m < q; m++) p.no.fill(no, (j * q + m) * N + k * q, (j * q + m) * N + k * q + q); }
  const m = p.mesh; m.position.set(x, y + 0.0022, z); m.material.userData.u.uSeed.value = Math.random() * 40; m.material.userData.u.uTint.value.copy(col); m.material.userData.u.uFade.value = 1; return p;
}
const inside = (p, x, y, z) => p.on && Math.abs(p.y - y) < 0.03 && Math.abs(x - p.x) < SIZE / 2 - 0.05 && Math.abs(z - p.z) < SIZE / 2 - 0.05;
const cell = (p, x, z) => clamp(Math.floor((z - p.z) / CELL + N / 2), 0, N - 1) * N + clamp(Math.floor((x - p.x) / CELL + N / 2), 0, N - 1);
function dab(p, A, x, z, r, top) {   // a rounded dab, r across and top mm high
  const u = (x - p.x) / CELL + N / 2 - 0.5, v = (z - p.z) / CELL + N / 2 - 0.5, s = r / CELL, e = Math.ceil(s * 2.4), i0 = Math.max(2, Math.floor(u - e)), i1 = Math.min(N - 3, Math.ceil(u + e)), j0 = Math.max(2, Math.floor(v - e)), j1 = Math.min(N - 3, Math.ceil(v + e));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; if (p.no[k]) continue; const d = ((i - u) * (i - u) + (j - v) * (j - v)) / (s * s); if (d < 5.8) A[k] += top * (Math.exp(-d) - 0.003); }
  p.i0 = Math.min(p.i0, i0); p.i1 = Math.max(p.i1, i1); p.j0 = Math.min(p.j0, j0); p.j1 = Math.max(p.j1, j1); p.dirty = true;
}
// some of it lands. ml of it, going (vx, vz); bit: a soft lump of radius r. true: it went into a pool
export function land(x, y, z, ml, col, vx = 0, vz = 0, bit = 0) {
  let p = null; for (const q of pools) if (inside(q, x, y, z)) { p = q; break; }
  const small = ml < 0.6; if (!p) { if (small || bit) return false; p = start(x + clamp(vx, -1.5, 1.5) * 0.06, y, z + clamp(vz, -1.5, 1.5) * 0.06, col); if (!p) return false; }
  const wet = p.h[cell(p, x, z)] > 0.3; if (bit) { if (!wet) return false; dab(p, p.l, x, z, Math.max(0.0075, bit * 1.5), clamp(bit * 420, 1.4, 2.6)); p.t = 0; return true; }
  if (small) { if (!wet) return false; dab(p, p.h, x, z, 0.007, ml * 1000 / (Math.PI * 49)); return true; }
  // it hits and slides on a little way, the way it was going
  const n = 3; for (let i = 0; i < n; i++) { const s = i * 0.016, r = 0.010 + Math.random() * 0.007, a = Math.random() * 6.28, e = i ? Math.random() ** 1.6 * p.throw * (0.55 + 0.75 * p.reach(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5)) : 0.012; dab(p, p.h, x + vx * s + Math.cos(a) * e, z + vz * s + Math.sin(a) * e, r, ml / n * 1000 / (Math.PI * r * r * 1e6)); }
  if (Math.random() < 0.30) { const a = Math.random() * 6.28, e = Math.random() * 0.05; dab(p, p.l, x + vx * 0.02 + Math.cos(a) * e, z + vz * 0.02 + Math.sin(a) * e, 0.008 + Math.random() ** 2 * 0.020, 0.35 + Math.random() * 0.55); }   // (the thick part of it: it stays about where it fell)
  p.move = 3; p.t = 0; return true;
}
function flow(p) {
  const { h, bed, min, no } = p, i0 = Math.max(2, p.i0 - 2), i1 = Math.min(N - 3, p.i1 + 2), j0 = Math.max(2, p.j0 - 2), j1 = Math.min(N - 3, p.j1 + 2); let a0 = N, a1 = 0, b0 = N, b1 = 0; const M = 0.085 * Math.min(1, p.move / 0.9);
  for (let j = j0; j <= j1; j++) for (let i = i0, k = j * N + i0; i <= i1; i++, k++) {
    const hk = h[k]; if (hk > 0.02) { if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < b0) b0 = j; if (j > b1) b1 = j; }
    for (let s = 0; s < 2; s++) { const n = s ? k + N : k + 1; const hn = h[n]; if (hk <= 0 && hn <= 0 || no[n] || no[k]) continue; const dL = h[k] + bed[k] - hn - bed[n], f = dL > 0 ? k : n, free = h[f] - (h[f === k ? n : k] > 0.3 ? 0.3 : min[f]); if (free <= 0) continue; const q = clamp(M * free * dL, -free * 0.21, free * 0.21); h[k] -= q; h[n] += q; }
  }
  if (a1 >= a0) { p.i0 = Math.min(p.i0, a0); p.i1 = Math.max(p.i1, a1); p.j0 = Math.min(p.j0, b0); p.j1 = Math.max(p.j1, b1); } p.dirty = true;
}
export const _p = pools;
export function clear() { for (const p of pools) { p.on = false; p.mesh.visible = false; } }
export function tick(dt) {
  if (warm > 0) { if (--warm === 0) for (const p of pools) if (!p.on) p.mesh.visible = false; }   // (drawn once out of sight, so the first time isn't a hitch)
  for (const p of pools) {
    if (!p.on) continue; p.t += dt; p.mesh.visible = true; if (p.t > LIFE) { p.on = false; p.mesh.visible = false; continue; } p.mesh.material.userData.u.uFade.value = clamp((LIFE - p.t) / 15, 0, 1);
    if (p.move > 0) { p.move -= dt; p.acc = Math.min(p.acc + dt * 110, 4); while (p.acc >= 1) { p.acc -= 1; flow(p); } }
    if (p.dirty) { p.dirty = false; const D = p.data; for (let j = Math.max(0, p.j0 - 3); j <= Math.min(N - 1, p.j1 + 3); j++) for (let i = Math.max(0, p.i0 - 3), k = j * N + i; i <= Math.min(N - 1, p.i1 + 3); i++, k++) { const t = (N - 1 - j) * N + i; D[t * 2] = half(p.h[k] < 0 ? 0 : p.h[k]); D[t * 2 + 1] = half(p.l[k] < 0 ? 0 : p.l[k]); } p.tex.needsUpdate = true; }
  }
}
