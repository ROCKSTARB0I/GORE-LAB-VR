// The manor's rain, as you see it: a downpour made of streaks round your head (big near drops, a mid
// layer further out, and sheets of rain on a far curtain), splash crowns and ripple rings on the
// ground, water running off the eaves and the portico and pouring off two overflowing gutters, a mist
// of lit rain round every lamp and window, wet glossy ground that mirrors the lamps and the windows
// (ripples in the puddles), and rain on the window glass (beads and running drops).
// All of it moves on the GPU: the CPU only picks the 12 lights nearest you and sets a few numbers.
//
//   const rf = new RainFX({ group, roofs, E, F0, terr, lights, puddles, edges, pours });
//   rf.update(dt, { head, flash, pix });    wetMaterials(group)  (once the map kit has made them)
import * as THREE from '../../vendor/three.module.js';
import { rng } from '../props.js?v=64';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const NL = 12;   // lights the rain and the wet ground see at once (the nearest/brightest)

// one set of numbers shared by everything wet (the drops, the splashes, the ground, the glass)
const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uFlash: { value: 0 },
  uWind: { value: new THREE.Vector2(1.3, 0.55) }, uWOff: { value: new THREE.Vector2() }, uPix: { value: 0.0012 },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -999, 0, 0.01)) },
  uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) },
  uAmb: { value: new THREE.Vector3(0.24, 0.27, 0.34) },
  uRect: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uTop: { value: Array(6).fill(-99) },
  uE: { value: 3 }, uF0: { value: 3.45 }, uTerr: { value: new THREE.Vector4(0, 0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) },
  uPud: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
export const RAIN_UNIFORMS = U;

const COMMON = `
uniform float uTime; uniform vec3 uCam; uniform float uFlash; uniform vec2 uWind; uniform vec2 uWOff; uniform float uPix;
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform vec3 uAmb;
uniform vec4 uRect[6]; uniform float uTop[6]; uniform float uE; uniform float uF0; uniform vec4 uTerr; uniform vec4 uPit;
const vec3 FLASHC = vec3(0.62, 0.68, 0.9);
float rHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rGround(vec2 q){ float g = uE * (1.0 - smoothstep(4.0, 34.0, q.y)); if (q.x > uTerr.x && q.x < uTerr.z && q.y > uTerr.y && q.y < uTerr.w) g = uF0; if (q.x > uPit.x && q.x < uPit.z && q.y > uPit.y && q.y < uPit.w) g = max(0.2, uE - (floor((q.x - uPit.x) / 0.28) + 1.0) * 0.2); return g; }   // (uPit: the steps down to the cellar)
bool rCovered(vec3 q){ for (int i = 0; i < 6; i++) { vec4 R = uRect[i]; if (q.x > R.x && q.x < R.z && q.z > R.y && q.z < R.w && q.y < uTop[i]) return true; } return false; }
// light on a drop at p seen along V (camera -> p): lamps with falloff, much brighter when the lamp is behind the drop
vec3 rLight(vec3 p, vec3 V){
  vec3 c = uAmb;
  for (int i = 0; i < ${NL}; i++) {
    vec3 d = uLP[i].xyz - p; float R = uLP[i].w, r2 = dot(d, d);
    if (r2 > R * R) continue;
    float dl = sqrt(r2), f = 1.0 - dl / R; f *= f;
    float fwd = max(0.0, dot(d / max(dl, 1e-3), V));
    c += uLC[i] * f / (1.0 + r2 * 0.6) * (0.5 + 3.0 * pow(fwd, 5.0));
  }
  return c + FLASHC * uFlash * 2.6;
}`;

// ------------------------------------------------------------------ the falling rain (one instanced draw)
// kind 0: near drops in a 14 m box round your head; 1: the mid layer out to ~20 m; 2: drips off an edge
const RAIN_VS = COMMON + `
attribute vec4 aSeed; attribute vec4 aDrip; attribute float aKind;
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main(){
  vec3 head, tail; float w, a = 1.0, fade;
  if (aKind < 1.5) {
    bool near = aKind < 0.5;
    vec3 box = near ? vec3(14.0, 9.0, 14.0) : vec3(42.0, 24.0, 42.0);
    float speed = 8.0 + fract(aSeed.w * 7.13) * 3.0;
    vec3 p = aSeed.xyz * box; p.y -= uTime * speed; p.xz += uWOff;
    vec3 lo = uCam - box * vec3(0.5, near ? 0.25 : 0.35, 0.5);   // (not much below your feet: it'd be underground)
    p = mod(p - lo, box) + lo;
    vec3 vel = vec3(uWind.x, -speed, uWind.y);
    head = p; tail = p - vel * (near ? 0.05 : 0.07);
    w = near ? (0.0035 + 0.0025 * fract(aSeed.w * 31.7)) : 0.005;
    if (near) a = 1.35;
    if (rCovered(head) || rCovered(tail)) a = 0.0;
    float d = length(p - uCam);
    fade = near ? smoothstep(0.3, 1.1, d) * (1.0 - smoothstep(5.8, 7.0, d)) : smoothstep(5.5, 7.5, d) * (1.0 - smoothstep(17.0, 20.5, d));
  } else {
    // a drip falling from an edge (aDrip: x, z, top, bottom); a short pause between drops
    float fall = max(0.1, aDrip.z - aDrip.w), tf = sqrt(2.0 * fall / 9.8);
    float P = tf + 0.04 + aSeed.w * 0.5, ph = mod(uTime + aSeed.y * 17.0, P), t = min(ph, tf);
    float v = 1.0 + 9.8 * t;
    head = vec3(aDrip.x + (aSeed.x - 0.5) * 0.04 + uWind.x * t * 0.12, aDrip.z - 0.5 * 9.8 * t * t, aDrip.y + (aSeed.z - 0.5) * 0.04 + uWind.y * t * 0.12);
    tail = head + vec3(-uWind.x * 0.004, min(v * 0.045, 0.6) + 0.03, -uWind.y * 0.004);
    tail.y = min(tail.y, aDrip.z);
    w = 0.005 + aSeed.x * 0.003;
    a = step(ph, tf) * 1.3;
    float d = length(head - uCam);
    fade = smoothstep(0.25, 0.9, d) * (1.0 - smoothstep(24.0, 32.0, d));
    head.y = max(head.y, aDrip.w);
  }
  // stop at the ground
  float gh = rGround(head.xz);
  if (tail.y < rGround(tail.xz)) a = 0.0;
  head.y = max(head.y, gh);
  a *= fade;
  if (a < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; vCol = vec3(0.0); vUv = vec2(0.0); return; }
  vec3 P = mix(head, tail, position.y);
  vec3 V = P - uCam; float d = length(V); V /= max(d, 1e-3);
  vec3 dir = normalize(tail - head + vec3(0.0, 1e-4, 0.0));
  vec3 side = cross(dir, V); float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  // never thinner than a pixel and a bit (thin far drops keep their light, spread over the pixel)
  float ww = max(w, d * uPix * 1.25);
  a *= pow(w / ww, 0.45);
  P += side * position.x * ww * 0.5;
  vCol = rLight(P, V);
  vA = a * (0.55 + 0.45 * fract(aSeed.y * 91.7));
  vUv = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}`;
const RAIN_FS = `
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main(){
  float x = abs(vUv.x), a = vA * (1.0 - x * x) * (0.35 + 0.65 * (1.0 - vUv.y));
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, min(a, 1.0));
}`;

// ------------------------------------------------------------------ splashes: crowns and ripple rings
// aS: seed xyz, kind (0 crown, 1 ring); aEdge: a line drips land on (x0, z0, x1, z1), aEy its height (<-50: round you)
const SPL_VS = COMMON + `
uniform vec4 uPud[24];
attribute vec4 aS; attribute vec4 aEdge; attribute float aEy;
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vPh; varying float vKind;
void main(){
  float P = 0.3 + aS.z * 0.3, cyc = floor(uTime / P + aS.z * 17.0), ph = fract(uTime / P + aS.z * 17.0);
  vec2 o = vec2(rHash(aS.xy * 13.1 + cyc), rHash(aS.yx * 7.3 + cyc * 1.7));
  vec3 q; float a = 1.0, size = 1.0, pud = 0.0;
  if (aEy < -50.0) {
    float r = pow(o.x, 0.8) * 10.0, an = o.y * 6.2832;
    q.xz = uCam.xz + vec2(cos(an), sin(an)) * r;
    q.y = rGround(q.xz) + 0.035;
    if (rCovered(q + vec3(0.0, 0.5, 0.0))) a = 0.0;
    for (int i = 0; i < 24; i++) { vec4 D = uPud[i]; if (D.z > 0.0) { vec2 e = (q.xz - D.xy) / D.zw; if (dot(e, e) < 0.8) pud = 1.0; } }
    if (pud > 0.5) q.y += 0.025;
  } else {
    q.xz = mix(aEdge.xy, aEdge.zw, o.x) + (o.y - 0.5) * 0.14; q.y = aEy + 0.02; size = 1.6; pud = 0.6;
  }
  vec3 C = q - uCam; float d = length(C);
  a *= 1.0 - smoothstep(8.0, 10.0, d);
  a *= smoothstep(0.2, 0.6, d);
  vec3 off;
  if (aS.w < 0.5) {   // the crown: a little spray thrown up, facing you
    float life = 0.28;
    a *= (1.0 - smoothstep(0.0, life, ph)) * (1.0 - pud * 0.5);
    vec3 r = normalize(vec3(-C.z, 0.0, C.x) + vec3(1e-4, 0.0, 0.0));
    float s = (0.018 + 0.035 * min(ph / life, 1.0)) * size * (0.7 + aS.x * 0.6);
    off = r * position.x * s + vec3(0.0, (position.y * 2.0 - 1.0 + 1.0) * s * 0.75, 0.0);
  } else {             // the ring: spreading on the water (bigger, clearer on a puddle)
    float rr = (0.025 + ph * (0.07 + pud * 0.11)) * size;
    a *= (1.0 - ph) * (1.0 - ph) * (0.12 + pud * 0.3) * step(0.45, fract(aS.x * 7.31 + aS.y * 3.17));   // (faint, and only about half the drops leave one)
    off = vec3(position.x * rr, 0.0, (position.y * 2.0 - 1.0) * rr);
  }
  if (a < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
  vec3 Pw = q + off;
  vCol = rLight(Pw + vec3(0.0, 0.15, 0.0), normalize(Pw - uCam));
  vA = a; vPh = ph; vKind = aS.w; vUv = vec2(position.x, position.y * 2.0 - 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(Pw, 1.0);
}`;
const SPL_FS = `
varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vPh; varying float vKind;
void main(){
  float a;
  if (vKind < 0.5) {
    // a crown of droplets round a column
    vec2 p = vUv; float t = clamp(vPh / 0.28, 0.0, 1.0);
    float m = 0.0;
    for (int i = 0; i < 7; i++) { float fi = float(i), ang = -1.3 + fi * 0.43 + sin(fi * 2.7 + vPh * 3.0) * 0.15; float rr = (0.2 + 0.75 * t) * (0.7 + 0.3 * fract(fi * 0.618)); vec2 c = vec2(sin(ang) * rr, -0.85 + cos(ang) * rr * 1.2 - t * t * 0.5); m += exp(-dot(p - c, p - c) * 160.0); }
    a = min(1.0, m) * (1.0 - t * 0.5);
  } else {
    float r = length(vUv); a = (1.0 - smoothstep(0.0, 0.07, abs(r - 0.85))) * step(r, 1.0);   // (a hairline: the light catching the ring's crest)
  }
  a *= vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol, min(a, 1.0));
}`;

// ------------------------------------------------------------------ the far curtain: sheets of rain at ~18 m, lit by the lightning
const CUR_VS = `uniform vec3 uCam; varying vec3 vW; void main(){ vec3 p = position + vec3(uCam.x, uCam.y, uCam.z); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const CUR_FS = COMMON + `
varying vec3 vW;
void main(){
  if (rCovered(vW)) discard;   // (18 m from you can be another room of the house: no rain in there)
  vec3 d = vW - uCam; float az = atan(d.z, d.x);
  float acc = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k), N = k == 0 ? 110.0 : 190.0, sp = k == 0 ? 9.5 : 7.5;
    float u = (az + d.y * 0.0075) * N, id = floor(u), fx = fract(u) - 0.5, h = rHash(vec2(id, fk * 7.0 + 1.0));
    float line = exp(-pow((fx - (h - 0.5) * 0.6) * 8.0, 2.0));
    float v = (vW.y + uTime * (sp + h * 3.0)) * (0.45 + h * 0.4) + h * 31.0, s = fract(v);
    acc += line * smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.06, 0.45, s)) * (0.5 + 0.5 * h) * (k == 0 ? 1.0 : 0.6);
  }
  // the rain comes in sheets that sweep past with the wind
  float sheet = 0.55 + 0.45 * sin(az * 3.0 + uTime * 0.8 + sin(az * 5.0 - uTime * 0.37) * 1.6);
  float vf = smoothstep(-7.0, -1.5, d.y) * (1.0 - smoothstep(8.0, 20.0, d.y));
  vec3 c = uAmb * 1.25 + FLASHC * uFlash * 3.2;
  float a = (acc * 0.55 + 0.07) * sheet * vf;
  gl_FragColor = vec4(c, a);
}`;

// ------------------------------------------------------------------ mist: rain lit up round each lamp and window
const MIST_VS = `uniform float uTime; attribute vec4 aP; attribute vec4 aC; varying vec2 vUv; varying vec3 vC; varying float vSeed; varying vec3 vW;
void main(){
  vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p = aP.xyz + (r * position.x + u * position.y) * aP.w;
  vW = p; vUv = position.xy; vC = aC.rgb * aC.a; vSeed = aP.x * 3.1 + aP.z * 1.7;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const MIST_FS = `uniform float uTime; uniform float uFlash; uniform vec4 uRect[6]; uniform float uTop[6]; varying vec2 vUv; varying vec3 vC; varying float vSeed; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float r2 = dot(vUv, vUv); if (r2 > 1.0) discard;
  for (int i = 0; i < 6; i++) { vec4 R = uRect[i] + vec4(0.5, 0.5, -0.5, -0.5); if (vW.x > R.x && vW.x < R.z && vW.z > R.y && vW.z < R.w && vW.y < uTop[i]) discard; }   // (a glow on the wall outside doesn't come through into the room)
  float g = exp(-r2 * 3.2) - 0.04;
  // the drops falling through the glow
  float u = vUv.x * 26.0 + vUv.y * 2.4, id = floor(u), hh = h(vec2(id, vSeed)), s = fract((vUv.y + uTime * (2.4 + hh)) * (1.2 + hh) + hh * 9.0);
  float st = exp(-pow((fract(u) - 0.5) * 5.0, 2.0)) * smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.05, 0.4, s));
  float a = g * (0.22 + st * 0.9);
  gl_FragColor = vec4(vC * (1.0 + uFlash), a);
}`;

// ------------------------------------------------------------------ helpers
function quadGeo(n, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size, arr] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}
const addMat = (vs, fs, uniforms, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });   // (billboards turn every way)

export class RainFX {
  // o.lights: [{x,y,z,r,g,b,p,R, win?}] (outdoor lamps and lit windows); o.edges: [[x0,z0,x1,z1,yTop,yBot,count]];
  // o.pours: [[x, z, yTop, yBot]] (a gutter overflowing); o.puddles: [[x, z, rx, rz]]
  constructor(o) {
    const g = this.group = new THREE.Group(); g.name = 'manor:rainfx'; o.group.add(g);
    const r = rng(77);
    const roofs = o.roofs ?? [];
    for (let i = 0; i < 6; i++) { const q = roofs[i]; U.uRect.value[i].set(q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 0); U.uTop.value[i] = q ? q[4] : -99; }
    U.uE.value = o.E ?? 0; U.uF0.value = o.F0 ?? 0;
    if (o.terr) U.uTerr.value.set(...o.terr); else U.uTerr.value.set(0, 0, 0, 0); U.uPit.value.set(...(o.pit ?? [0, 0, 0, 0]));
    (o.puddles ?? []).slice(0, 24).forEach((p, i) => U.uPud.value[i].set(p[0], p[1], p[2], p[3]));
    for (let i = (o.puddles ?? []).length; i < 24; i++) U.uPud.value[i].set(0, 0, 0, 0);
    this.lights = (o.lights ?? []).map(L => { const m = (L.r + L.g + L.b) / 3 * 0.42, q = 0.58; return { ...L, r: L.r * q + m, g: L.g * q + m, b: L.b * q + m }; });   // (water takes the lamp's light but not all of its orange)

    // the drops
    const NN = o.near ?? 7000, NM = o.mid ?? 7000, drips = [];
    for (const [x0, z0, x1, z1, yT, yB, n] of o.edges ?? []) for (let i = 0; i < n; i++) { const t = (i + r()) / n; drips.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yT, yB]); }
    for (const [x, z, yT, yB] of o.pours ?? []) for (let i = 0; i < 26; i++) drips.push([x + (r() - 0.5) * 0.06, z + (r() - 0.5) * 0.06, yT, yB, 1]);
    const N = NN + NM + drips.length, seed = new Float32Array(N * 4), drip = new Float32Array(N * 4), kind = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      seed.set([r(), r(), r(), r()], i * 4);
      if (i < NN) kind[i] = 0; else if (i < NN + NM) kind[i] = 1;
      else { const d = drips[i - NN - NM]; kind[i] = 2; drip.set([d[0], d[1], d[2], d[3]], i * 4); if (d[4]) seed[i * 4 + 3] = r() * 0.02; }   // (a pour: no pause between drops)
    }
    this.rainMat = addMat(RAIN_VS, RAIN_FS, U);
    const rain = this.rain = new THREE.Mesh(quadGeo(N, [['aSeed', 4, seed], ['aDrip', 4, drip], ['aKind', 1, kind]]), this.rainMat);
    rain.name = 'manor:rain'; rain.frustumCulled = false; rain.renderOrder = 6; g.add(rain);

    // splashes round you, and where the drips land
    const SR = o.splashes ?? 2400, edges = [...(o.edges ?? []).map(e => [e[0], e[1], e[2], e[3], e[5]]), ...(o.pours ?? []).map(p => [p[0] - 0.05, p[1], p[0] + 0.05, p[1], p[3]])];
    const SE = edges.length * 24, SN = SR + SE, sS = new Float32Array(SN * 4), sE = new Float32Array(SN * 4), sY = new Float32Array(SN);
    for (let i = 0; i < SN; i++) {
      sS.set([r(), r(), r(), i & 1], i * 4);
      if (i < SR) sY[i] = -99; else { const e = edges[Math.floor((i - SR) / 24)]; sE.set([e[0], e[1], e[2], e[3]], i * 4); sY[i] = e[4]; }
    }
    this.splMat = addMat(SPL_VS, SPL_FS, U);
    const spl = this.spl = new THREE.Mesh(quadGeo(SN, [['aS', 4, sS], ['aEdge', 4, sE], ['aEy', 1, sY]]), this.splMat);
    spl.name = 'manor:splash'; spl.frustumCulled = false; spl.renderOrder = 6; g.add(spl);

    // the far curtain: an open cylinder round you
    const cg = new THREE.CylinderGeometry(18, 18, 30, 40, 1, true); cg.translate(0, 6, 0);
    this.curMat = addMat(CUR_VS, CUR_FS, U, { side: THREE.BackSide });
    const cur = this.cur = new THREE.Mesh(cg, this.curMat); cur.name = 'manor:curtain'; cur.frustumCulled = false; cur.renderOrder = 5; g.add(cur);

    // mist round the lights
    const under = L => roofs.some(q => q && L.x > q[0] && L.x < q[2] && L.z > q[1] && L.z < q[3] && L.y < q[4]);   // (no rain falling through a lamp's glow under a roof)
    const ML = this.lights.filter(L => L.mist !== false && !under(L)), MN = ML.length, mP = new Float32Array(MN * 4), mC = new Float32Array(MN * 4);
    ML.forEach((L, i) => { mP.set([L.x + (L.nx ?? 0) * 0.5, L.y, L.z + (L.nz ?? 0) * 0.5, L.win ? 1.4 : 2.4], i * 4); mC.set([L.r, L.g, L.b, (L.win ? 0.5 : 0.55) * Math.min(1.5, L.p)], i * 4); });
    this.mistU = { uTime: U.uTime, uFlash: U.uFlash, uRect: U.uRect, uTop: U.uTop };
    const mg = new THREE.InstancedBufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]);
    mg.setAttribute('aP', new THREE.InstancedBufferAttribute(mP, 4)); mg.setAttribute('aC', new THREE.InstancedBufferAttribute(mC, 4)); mg.instanceCount = MN;
    this.mistMat = addMat(MIST_VS, MIST_FS, this.mistU);
    const mist = this.mist = new THREE.Mesh(mg, this.mistMat); mist.name = 'manor:mist'; mist.frustumCulled = false; mist.renderOrder = 5; if (MN) g.add(mist);

    this.t = 0; this.pickT = 0; this.wind = 0;
  }
  update(dt, o) {
    this.t += dt;
    U.uTime.value = this.t % 600;
    const head = o.head; U.uCam.value.copy(head);
    U.uFlash.value = o.flash ?? 0;
    if (o.pix) U.uPix.value = o.pix;
    // the wind gusts: the drops lean more; their drift is integrated so nothing jumps
    const gust = o.gust ?? 0.3, wx = 0.9 + gust * 1.6, wz = 0.35 + gust * 0.6;
    U.uWind.value.set(wx, wz); U.uWOff.value.x = (U.uWOff.value.x + wx * dt) % 4200; U.uWOff.value.y = (U.uWOff.value.y + wz * dt) % 4200;
    // the lights that matter most from here
    if ((this.pickT -= dt) <= 0) {
      this.pickT = 0.2;
      const s = this.lights.map(L => { const d2 = (L.x - head.x) ** 2 + (L.y - head.y) ** 2 + (L.z - head.z) ** 2; return [L.p / (4 + d2 * 0.05) * (L.win ? 0.8 : 1), L]; }).sort((a, b) => b[0] - a[0]);
      for (let i = 0; i < NL; i++) {
        const L = s[i]?.[1];
        if (!L) { U.uLP.value[i].set(0, -999, 0, 0.01); U.uLC.value[i].set(0, 0, 0); continue; }
        U.uLP.value[i].set(L.x + (L.nx ?? 0) * 0.6, L.y, L.z + (L.nz ?? 0) * 0.6, L.R); U.uLC.value[i].set(L.r * L.p, L.g * L.p, L.b * L.p);
      }
    }
  }
  destroy() {
    for (const m of [this.rain, this.spl, this.cur, this.mist]) { m.geometry.dispose(); m.material.dispose(); }
    this.group.parent?.remove(this.group);
  }
}

// ------------------------------------------------------------------ wet ground and rain on the glass (patches on the map kit's own materials)
const WET_FS = `
uniform float uWet; uniform float uAzK; uniform float uElK; uniform float uSpec; uniform float uRip;
varying vec3 vWP;
float ripples(vec2 xz, float sc, float sp){
  vec2 g = xz / sc, id = floor(g), f = fract(g) - 0.5;
  float h = rHash(id), ph = fract(uTime * sp + h * 7.0);
  vec2 c = (vec2(rHash(id + 3.7), rHash(id + 9.1)) - 0.5) * 0.4;
  float r = length(f - c);
  return (1.0 - smoothstep(0.0, 0.022, abs(r - ph * 0.45))) * (1.0 - ph) * (1.0 - ph) * step(0.55, h);
}`;
const WET_MAIN = `
{
  float wet = uWet;
  if (rCovered(vWP + vec3(0.0, 0.3, 0.0))) wet *= vWP.y < uE - 0.3 && vWP.z > -26.0 ? 0.0 : 0.12;   // (bone dry down in the cellar)
  outgoingLight *= 1.0 - 0.3 * wet;
  vec3 V = normalize(vWP - cameraPosition);
  float rip = 0.0;
  if (uRip > 0.0) rip = (ripples(vWP.xz, 0.21, 1.9) + ripples(vWP.xz + 0.37, 0.29, 1.5) * 0.8 + ripples(vWP.xz - 0.61, 0.13, 2.3) * 0.6) * uRip;
  vec3 spec = vec3(0.0);
  vec2 hv = normalize(V.xz + 1e-5);
  for (int i = 0; i < 8; i++) {
    vec3 L = uLP[i].xyz;
    vec3 M = vec3(L.x, 2.0 * vWP.y - L.y, L.z) - cameraPosition; float dm = length(M); M /= dm;
    float az = 1.0 - dot(hv, normalize(M.xz + 1e-5));
    float el = V.y - M.y + rip * 0.03;
    spec += uLC[i] * exp(-az * uAzK) * exp(-el * el * uElK) / (1.0 + dm * dm * 0.004);
  }
  float graze = pow(1.0 - abs(V.y), 3.0);
  // (this is linear light, before the screen's curve: small numbers here show up a lot)
  outgoingLight += (spec * uSpec + FLASHC * uFlash * 0.22 * graze + uAmb * 0.035 * graze) * wet;
  outgoingLight += rip * (uAmb * 0.025 + spec * 0.4 + FLASHC * uFlash * 0.2) * wet;
}
#include <opaque_fragment>`;
// beads on the glass and drops running down it (world-space, so every window gets its own)
const GLASS_FS = `
varying vec3 vWP;
vec4 rGlass(vec3 wp){
  float u = wp.x + wp.z, v = wp.y;
  vec2 g = vec2(u, v) / 0.028, id = floor(g), f = fract(g) - 0.5;
  float h = rHash(id);
  vec2 c = (vec2(rHash(id + 3.1), rHash(id + 7.7)) - 0.5) * 0.45;
  // sparse beads of every size (most tiny), each a little lens: a dark rim and a pin of light, not a white dot
  float sz = rHash(id + 1.3), life = fract(uTime * 0.07 + h * 5.0);
  float rad = (0.07 + 0.36 * sz * sz * sz) * smoothstep(0.0, 0.1, life) * step(0.62, h);
  vec2 dv = (f - c) / max(rad, 1e-3); float r2 = dot(dv, dv), bead = (1.0 - smoothstep(0.8, 1.0, r2)) * step(0.01, rad);
  vec2 off = bead * dv * rad * 0.025;
  float rim = bead * smoothstep(0.35, 0.95, r2);
  vec2 hq = dv - vec2(-0.3, 0.35); float pin = bead * exp(-dot(hq, hq) * 18.0);
  // running drops: one per column, each leaving a wet trail
  float cu = u / 0.075, cid = floor(cu), hc = rHash(vec2(cid, 5.0));
  float x = fract(cu) - 0.5 - sin(v * 7.0 + hc * 20.0) * 0.15 - sin(v * 23.0 + hc * 3.0) * 0.04;
  float s = fract((v + uTime * (0.12 + hc * 0.3)) / (1.1 + hc) + hc * 9.0);
  float dropM = exp(-x * x * 90.0) * (1.0 - smoothstep(0.0, 0.035, s)) * step(0.4, hc);
  float trail = exp(-x * x * 260.0) * exp(-s * 5.0) * step(0.035, s) * step(0.4, hc) * 0.6;
  off += vec2(-x, 0.0) * dropM * 0.03;
  // (x, y: refraction; z: dark lens edge; w: glint along the beads and trails)
  return vec4(off, max(rim, dropM * 0.6) * 0.8, pin * 0.9 + rim * 0.12 + dropM * 0.4 + trail * 0.45);
}`;

function patchOnce(mat, key, uniforms, vert, frag) {
  if (!mat || mat.userData.manorWet) return;
  mat.userData.manorWet = key;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = COMMON + frag + '\n' + sh.fragmentShader;
    for (const [a, b] of vert) sh.fragmentShader = sh.fragmentShader.replace(a, b);
  };
  mat.customProgramCacheKey = () => 'manor-' + key;
  mat.needsUpdate = true;
}
// (wetness, how mirror-like: azK/elK (sharp side to side, stretched up and down when rough), brightness, ripples)
const WET = {
  m_puddle: [1.0, 5000, 700, 1.2, 0.35],
  m_mud: [0.85, 1400, 90, 0.45, 0.1],
  m_grav: [0.7, 1000, 60, 0.3, 0.05],
  m_flag: [0.8, 1600, 110, 0.5, 0.12],
  m_turf: [0.4, 800, 40, 0.12, 0.0],
};
// the stone of the house out in the rain: darker where it's soaked, water running down the faces in
// thin moving rivulets, and a wet sheen that catches the lamps on every edge and moulding (the face's
// own normal, from the screen-space slope of its position, so every chamfer and fillet catches it
// differently); the mortar and the rough of the stone stay dull (from the texture's own light and dark)
const WALL_FS = `
uniform float uWallWet;
varying vec3 vWP;`;
const WALL_MAIN = `
{
  vec3 V = normalize(vWP - cameraPosition);
  if (!rCovered(vWP + vec3(0.0, 0.25, 0.0) - V * 0.35) && uWallWet > 0.0) {
    vec3 N = normalize(cross(dFdx(vWP), dFdy(vWP))); if (dot(N, V) > 0.0) N = -N;
    float vert = 1.0 - abs(N.y), up = max(N.y, 0.0);
    vec2 hz = normalize(vec2(N.z, -N.x) + 1e-5);
    float col = floor(dot(vWP.xz, hz) * 14.0 + vWP.y * 0.0), h = rHash(vec2(col, 3.7));
    float s = fract(vWP.y * 0.22 + uTime * (0.35 + h * 0.5) + h * 9.0);
    float streak = step(0.8, h) * smoothstep(0.0, 0.1, s) * (1.0 - smoothstep(0.1, 0.9, s)) * vert;
    float lum = dot(diffuseColor.rgb, vec3(0.333)), smooth_ = smoothstep(0.25, 0.6, lum);
    float wet = uWallWet * (0.6 + 0.4 * max(vert, up));
    outgoingLight *= 1.0 - 0.2 * wet - 0.18 * streak * wet;
    vec3 spec = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      vec3 L = uLP[i].xyz - vWP; float d = length(L); L /= d;
      float nh = max(dot(N, normalize(L - V)), 0.0);
      spec += uLC[i] * (pow(nh, 60.0) * 1.4 + pow(nh, 12.0) * 0.12) / (1.0 + d * d * 0.06);
    }
    outgoingLight += (spec * (0.35 + 0.65 * smooth_) * (1.0 + streak * 3.0) + FLASHC * uFlash * (0.05 + 0.1 * up)) * wet;
  }
}
#include <opaque_fragment>`;
export function wetWalls(group, find) {
  for (const [name, w] of [['m_ashlar', 0.8], ['m_dress', 1.0]]) patchOnce(find(group, name), 'wall-' + name, { uWallWet: { value: w } }, [['#include <opaque_fragment>', WALL_MAIN]], WALL_FS);
}
export function wetMaterials(group, find) {
  for (const [name, [wet, az, el, sp, rip]] of Object.entries(WET)) {
    const m = find(group, name);
    patchOnce(m, name, { uWet: { value: wet }, uAzK: { value: az }, uElK: { value: el }, uSpec: { value: sp }, uRip: { value: rip } }, [['#include <opaque_fragment>', WET_MAIN]], WET_FS);
  }
  // the lit windows (seen from outside): the drops bend the warm light behind them
  const lit = find(group, 'm_lit');
  patchOnce(lit, 'lit', {}, [['#include <map_fragment>', `
  vec4 gq = rGlass(vWP);
  vec4 sampledDiffuseColor = texture2D(map, vMapUv + gq.xy);
  diffuseColor *= sampledDiffuseColor;
  diffuseColor.rgb *= 1.0 - gq.z * 0.35 + gq.w * 0.25;`], ['#include <opaque_fragment>', `outgoingLight += (gq.z + gq.w) * FLASHC * uFlash * 0.6;\n#include <opaque_fragment>`]], GLASS_FS);
  // the plain glass (every window from inside, the dark ones from outside): you can see through it now
  const pane = find(group, 'm_pane');
  patchOnce(pane, 'pane', {}, [['#include <map_fragment>', `
  vec4 gq = rGlass(vWP);
  vec4 sampledDiffuseColor = texture2D(map, vMapUv + gq.xy);
  diffuseColor *= sampledDiffuseColor;`], ['#include <opaque_fragment>', `
  float ga = 0.24 + gq.z * 0.3 + gq.w * 0.2;
  outgoingLight = outgoingLight * (0.8 - gq.z * 0.4) + gq.w * vec3(0.16, 0.18, 0.21) + (gq.z + gq.w) * FLASHC * uFlash * 1.2;
  diffuseColor.a = ga;
#include <opaque_fragment>`]], GLASS_FS);
  if (pane && !pane.transparent) { pane.transparent = true; pane.depthWrite = false; pane.needsUpdate = true; }
  group.traverse(o => { if (o.material === pane) o.renderOrder = 4; });
}
