// Blood as a liquid. Three things live here, all original and procedural:
//  - the stuff in the air: ropes, droplets and torn sheets, drawn as flat cards that are shaded as round wet liquid
//  - BloodFloor: the floor remembers how thick the blood is everywhere, so pools grow, join, smear and dry
//  - the spatter pictures' material (splashes on floors and walls, that run and dry)
import * as THREE from '../vendor/three.module.js';
import { spatterPic, sheetPic } from './insides.js?v=66';

export const clock = { value: 0 };   // game seconds: what wet blood dries by
// Work that can wait for the next picture or two: what a blow does to the parts next door, mostly. A little is done
// each frame, so one shot that breaks a bone and opens three parts never stops the game.
const LATER = [];
export const later = f => { LATER.push(f); };
export function catchUp(ms = 1.2) { const t = performance.now(); while (LATER.length) { const f = LATER.shift(); try { f(); } catch (e) { console.error(e); } if (performance.now() - t > ms) break; } }
const NOISE2 = /* glsl */`
float bH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bH(i), bH(i + vec2(1, 0)), f.x), mix(bH(i + vec2(0, 1)), bH(i + vec2(1, 1)), f.x), f.y); }
`;
// What a wet surface mirrors, without a real reflection: the room's own light, more of it at a low angle,
// broken up the way lamps and walls would be. Added after the lights, so it's dark in the dark.
const SHEEN = /* glsl */`
  vec3 gIrr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.004));
  vec3 gV = normalize(vViewPosition), gR = inverseTransformDirection(reflect(-gV, normal), viewMatrix);
  float gF = 0.035 + 0.55 * pow(1.0 - clamp(dot(gV, normal), 0.0, 1.0), 4.0);
  float gE = 0.30 + 0.9 * smoothstep(0.1, 0.95, gR.y) * (0.45 + 0.55 * smoothstep(-0.25, 0.45, sin(gR.x * 7.0 + 1.3) * sin(gR.z * 5.0 + 0.6)));
  outgoingLight += gIrr * gF * gE * WETNESS;
`;

// ---------------------------------------------------------------- in the air
// Each card runs from A to B (a rope's two joints, or a drop and where it was a moment ago).
export const N_SEG = 1100, N_CARD = 2000;
export function airMesh() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(N_CARD * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N_CARD * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(N_CARD), 1);
  for (const a of [A, B, C]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aA', A); g.setAttribute('aB', B); g.setAttribute('aHot', C); g.instanceCount = 0;
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x5c4c4c, shininess: 130 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec4 aA, aB;\nattribute float aHot;\nvarying vec4 vSeg;\nvarying vec2 vAt;\nvarying vec3 vS, vD;\nvarying float vHot;\n' + sh.vertexShader.replace('#include <project_vertex>', /* glsl */`
      vec3 pA = (viewMatrix * vec4(aA.xyz, 1.0)).xyz, pB = (viewMatrix * vec4(aB.xyz, 1.0)).xyz;
      vec3 ax = pB - pA; float L = length(ax); vec3 mid = (pA + pB) * 0.5;
      vD = L > 1e-5 ? ax / L : vec3(0.0, 1.0, 0.0);
      vec3 vw = normalize(-mid), sd = cross(vD, vw); float sl = length(sd);
      vS = sl > 0.02 ? sd / sl : normalize(cross(vec3(0.0, 1.0, 0.01), vw));
      // never thinner than about half a pixel, and nothing balloons right in front of your eyes
      float dist = length(mid), least = dist * 0.00055, close = smoothstep(0.10, 0.42, dist);
      float rA = max(aA.w * close, least), rB = max(aB.w * close, least), rM = max(rA, rB) * 1.12;
      vec3 mvp = mix(pA - vD * rM, pB + vD * rM, position.y * 0.5 + 0.5) + vS * position.x * rM;
      vAt = vec2(position.x * rM, (position.y * 0.5 + 0.5) * (L + 2.0 * rM) - rM);
      vSeg = vec4(L, rA, rB, dot(aA.xyz, vec3(31.0, 17.0, 23.0))); vHot = aHot;
      vec4 mvPosition = vec4(mvp, 1.0); gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying vec4 vSeg;\nvarying vec2 vAt;\nvarying vec3 vS, vD;\nvarying float vHot;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
      float sT = clamp(vAt.y, 0.0, vSeg.x), sR = mix(vSeg.y, vSeg.z, vSeg.x > 1e-5 ? sT / vSeg.x : 0.5);
      vec2 sQ = vec2(vAt.x, vAt.y - sT) / sR; float sD = dot(sQ, sQ);
      if (sD > 1.0) discard;
      float sZ = sqrt(1.0 - sD);`)
      // thin at its edges, where light gets through it; nearly black through the middle
      .replace('#include <color_fragment>', `diffuseColor.rgb = mix(vec3(0.150, 0.0022, 0.0032), vec3(0.050, 0.0007, 0.0012), sZ * smoothstep(0.0006, 0.0040, sR));`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vS * sQ.x + vD * sQ.y + normalize(vViewPosition) * sZ);')
      .replace('#include <opaque_fragment>', SHEEN.replace('WETNESS', '0.42') + 'outgoingLight = mix(outgoingLight, vec3(4.0, 2.7, 1.1), vHot);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bloodair';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false;
  return mesh;
}

// Sheets: liquid thrown out fast leaves as a film that tears into strings. Each is one picture whose
// cut-off rises as it ages, so holes open in it and it comes apart. Kind 3 is the fine mist round a shot.
export const N_SHEET = 40;
export function sheetMesh() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(N_SHEET * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N_SHEET * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(N_SHEET * 4), 4);
  for (const a of [A, B, C]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aA', A);   // where it starts, and how wide
  g.setAttribute('aB', B);   // which way and how far it reaches, and its age 0..1
  g.setAttribute('aC', C);   // cell x, cell y, mirrored, strength
  g.instanceCount = 0;
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x9a8c8c, shininess: 70, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uPic = { value: sheetPic.map }; sh.uniforms.uBump = { value: sheetPic.normalMap };
    sh.vertexShader = 'attribute vec4 aA, aB, aC;\nvarying vec2 vPic, vLocal;\nvarying vec4 vC;\nvarying vec3 vS, vD, vW;\n' + sh.vertexShader.replace('#include <project_vertex>', /* glsl */`
      vec3 pA = (viewMatrix * vec4(aA.xyz, 1.0)).xyz, reach = (viewMatrix * vec4(aB.xyz, 0.0)).xyz;
      vec3 vw = normalize(-(pA + reach * 0.4)); float L = length(reach);
      vec3 fl = reach - vw * dot(reach, vw) * 0.92; vD = normalize(fl + vec3(0.0, 1e-4, 0.0));   // flattened towards you
      float Lf = max(length(fl), aA.w * 1.1);   // coming straight at you, you see it end on: round
      float back = (1.0 - smoothstep(0.3, 0.9, length(fl) / max(L, 1e-4))) * 0.5;
      vS = normalize(cross(vD, vw)); vW = vw;
      vec3 mvp = pA + vD * (position.y - back) * Lf + vS * position.x * aA.w;
      vLocal = vec2(position.x, position.y);
      vPic = vec2((position.x * aC.z) * 0.5 + 0.5, position.y) * 0.5 + aC.xy;
      vC = vec4(aB.w, aC.w * smoothstep(0.12, 0.5, length(mvp)), aC.x + aC.y * 2.0, back);
      vec4 mvPosition = vec4(mvp, 1.0); gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'uniform sampler2D uPic, uBump;\nvarying vec2 vPic, vLocal;\nvarying vec4 vC;\nvarying vec3 vS, vD, vW;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
      float f = texture2D(uPic, vPic).a, mist = step(1.4, vC.z), cutAt = mix(0.16, 0.93, pow(vC.x, 0.62));
      float body = mix(smoothstep(cutAt - 0.025, cutAt + 0.035, f), f * f * (1.0 - vC.x) * 0.42, mist) * vC.y;
      if (body < 0.02) discard;
      float thick = clamp((f - cutAt) * 2.6, 0.0, 1.0);`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = mix(mix(vec3(0.190, 0.0028, 0.004), vec3(0.052, 0.0007, 0.0012), thick), vec3(0.15, 0.006, 0.006), mist); diffuseColor.a = body * mix(0.90 + 0.1 * thick, 1.0, mist);`)
      .replace('#include <normal_fragment_maps>', 'vec3 tn = texture2D(uBump, vPic).xyz * 2.0 - 1.0; normal = normalize(vS * tn.x * 1.2 + vD * tn.y * 1.2 + vW * (tn.z + mist));')
      .replace('#include <opaque_fragment>', SHEEN.replace('WETNESS', '0.5 * (1.0 - mist)') + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bloodsheet';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6;
  return mesh;
}

// ---------------------------------------------------------------- splashes
// One picture with sixteen different marks in it. aCell: which one, when it landed, and how it behaves:
// 0 just lies there, 1 spreads out slowly (a small puddle), 2 runs down a wall.
export const splatGeo = new THREE.PlaneGeometry(2, 2);
export const spatterMat = new THREE.MeshPhongMaterial({ color: new THREE.Color(0.50, 0.42, 0.42), map: spatterPic.map, normalMap: spatterPic.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), specular: 0x6a5c5c, shininess: 75, alphaTest: 0.42,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
spatterMat.onBeforeCompile = sh => {
  sh.uniforms.uNow = clock;
  sh.vertexShader = 'attribute vec4 aCell;\nuniform float uNow;\nvarying float vAge, vRun, vYet;\nvarying vec2 vIn;\n' + sh.vertexShader.replace('#include <uv_vertex>', /* glsl */`#include <uv_vertex>
    vAge = max(0.0, uNow - aCell.z); vYet = aCell.z - uNow; vIn = uv; vRun = aCell.w;
    vMapUv = uv * 0.25 + aCell.xy; vNormalMapUv = vMapUv;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    if (aCell.w > 0.5 && aCell.w < 1.5) transformed.xy *= 0.35 + 0.65 * (1.0 - exp(-vAge * 0.35));
    else transformed.xy *= 0.55 + 0.45 * min(1.0, vAge * 14.0);`);
  sh.fragmentShader = 'varying float vAge, vRun, vYet;\nvarying vec2 vIn;\n' + sh.fragmentShader
    .replace('#include <map_fragment>', /* glsl */`
    vec4 sampledDiffuseColor = texture2D(map, vMapUv);
    // a run comes down the wall a bit at a time, slower and slower
    if (vYet > 0.001) discard;   // [v71] (a replay: it hasn't landed yet)
    if (vRun > 1.5) sampledDiffuseColor.a *= smoothstep(0.0, 0.035, vIn.y - (0.80 - 0.80 * (1.0 - exp(-vAge * 0.30))));
    diffuseColor *= sampledDiffuseColor;
    float dry = smoothstep(8.0, 75.0, vAge);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.30, 0.42, 0.34) + vec3(0.006, 0.0022, 0.001), dry);`)
    .replace('#include <specularmap_fragment>', 'float specularStrength = 1.0 - 0.93 * dry;')
    .replace('#include <opaque_fragment>', SHEEN.replace('WETNESS', '(1.0 - dry)') + '#include <opaque_fragment>');
};
spatterMat.customProgramCacheKey = () => 'spatter2';

// ---------------------------------------------------------------- the floor
// The floor is cut into squares. The first time blood lands on one it gets a small picture of its own:
// red = how thick the blood is, green = how wet, blue = a thin smeared film. New blood is added to what's
// there, so two pools that meet become one. The picture is only touched while something's changing.
const TILE = 4, PX = 512, N_TILES = 10, N_STAMP = 48;
const ST_GEO = new THREE.InstancedBufferGeometry();
ST_GEO.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); ST_GEO.setIndex([0, 1, 2, 0, 2, 3]);
const S0 = new THREE.InstancedBufferAttribute(new Float32Array(N_STAMP * 4), 4), S1 = new THREE.InstancedBufferAttribute(new Float32Array(N_STAMP * 4), 4);
S0.setUsage(THREE.DynamicDrawUsage); S1.setUsage(THREE.DynamicDrawUsage);
ST_GEO.setAttribute('aS0', S0); ST_GEO.setAttribute('aS1', S1); ST_GEO.instanceCount = 0;
export const BLOB = 0, SMEAR = 1, SHOE = 2, HAND = 3, SPLASH = 4;
const stampMat = new THREE.ShaderMaterial({
  uniforms: { uTile: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: /* glsl */`attribute vec4 aS0, aS1; uniform vec2 uTile; varying vec2 vP, vW; varying vec4 vS; varying vec2 vH;
void main() { vP = position.xy; vS = aS1; vH = aS0.zw; float c = cos(aS1.x), s = sin(aS1.x); vec2 p = position.xy * aS0.zw; p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + aS0.xy; vW = p;
  gl_Position = vec4((p - uTile) / ${(TILE / 2).toFixed(1)}, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`precision highp float; varying vec2 vP, vW; varying vec4 vS; varying vec2 vH;
${NOISE2}
float cap(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)) - r; }
void main() {
  float l = length(vP), n = bN(vW * 34.0) * 0.6 + bN(vW * 90.0 + 7.0) * 0.4; vec3 o = vec3(0.0);
  if (vS.z < 0.5) { float k = exp(-l * l * 3.4) - 0.034; o = vec3(max(0.0, k) * vS.y, step(0.04, k) * 0.5, 0.0); }   // blood arriving
  else if (vS.z < 1.5) {
    // something wet dragged across: streaks along the way it went
    float along = vP.y * vH.y, across = vP.x, st = 0.55 * bN(vec2(across * vH.x * 170.0 + vS.w * 9.0, along * 4.0)) + 0.45 * bN(vec2(across * vH.x * 420.0, along * 9.0 + vS.w));
    float m = smoothstep(1.0, 0.62, abs(across) + 0.34 * bN(vec2(along * 11.0 + vS.w * 5.0, sign(across) * 3.0))) * smoothstep(1.0, max(0.0, 1.0 - 0.03 / vH.y), abs(vP.y)) * smoothstep(0.28, 0.62, st + 0.25 * vS.y);
    o = vec3(0.02 * m * vS.y, m * 0.55, m * vS.y);
  } else if (vS.z < 2.5) {
    // the sole of a shoe, with a tread, not all of it inked
    vec2 p = vP * vec2(0.5, 1.2); p.x += 0.07 * p.y * vS.w;
    float ball = cap(p, vec2(0.02 * vS.w, 0.28), vec2(0.0, 0.72), 0.33), heel = cap(p, vec2(0.0, -0.92), vec2(0.0, -0.72), 0.25), d = min(ball, heel);
    float tread = smoothstep(0.15, 0.45, abs(fract(p.y * 7.0 + 0.6 * abs(p.x) * 3.0) - 0.5) * 2.0), m = smoothstep(0.03, -0.03, d) * max(tread, smoothstep(-0.07, -0.03, d) * 0.9) * smoothstep(0.22, 0.5, n + 0.22 * vS.y);
    o = vec3(0.0, m * 0.5, m * vS.y);
  } else if (vS.z < 3.5) {
    vec2 p = vP * 1.1; float d = cap(p, vec2(-0.12, -0.42), vec2(0.14, -0.40), 0.34);
    for (int i = 0; i < 4; i++) { float f = float(i) - 1.5; d = min(d, cap(p, vec2(f * 0.21, 0.02), vec2(f * 0.31, 0.62 - 0.07 * f * f), 0.085)); }
    d = min(d, cap(p, vec2(0.36 * vS.w, -0.30), vec2(0.74 * vS.w, 0.05), 0.10));
    float m = smoothstep(0.03, -0.04, d) * smoothstep(0.2, 0.5, n + 0.25 * vS.y); o = vec3(0.0, m * 0.5, m * vS.y);
  } else {
    vec2 dr = vP / max(l, 0.001); float e = 0.46 + 0.13 * bN(dr * 1.4 + vS.w * 13.0) + 0.03 * bN(dr * 5.0 + vS.w * 7.0), k = smoothstep(e, e - 0.20, l);
    for (int i = 0; i < 9; i++) {
      float f = float(i), ha = fract(sin(f * 12.9 + vS.w * 78.2) * 43758.5), hb = fract(sin(f * 39.3 + vS.w * 11.1) * 24634.6), an = (f + ha) * 0.698, far = 0.56 + 0.36 * hb, rr = (0.085 - 0.070 * hb) * (0.6 + 0.7 * ha);
      k = max(k, smoothstep(rr, rr * 0.45, length(vP - far * vec2(cos(an), sin(an)))));
    }
    o = vec3(k * vS.y, step(0.1, k) * 0.6, 0.0);
  }
  gl_FragColor = vec4(o, 0.0);
}` });
// drying: take a little off the green, everywhere on one square
const dryMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 2.2 / 255.0, 0.0, 0.0); }' });
const quadGeo = new THREE.PlaneGeometry(2, 2);
const tileGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function tileMat(rt) {
  const at = { value: new THREE.Vector2() };
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x3c3434, shininess: 160, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -60 });
  m.userData.at = at; const field = m.userData.field = { value: rt.texture };
  m.onBeforeCompile = sh => {
    sh.uniforms.uField = field; sh.uniforms.uTile = at;
    sh.vertexShader = 'varying vec2 vW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'uniform sampler2D uField;\nuniform vec2 uTile;\nvarying vec2 vW;\n' + NOISE2 + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', /* glsl */`#include <clipping_planes_fragment>
      vec2 fu = vec2(vW.x - uTile.x, vW.y - uTile.y) / ${TILE.toFixed(1)} + 0.5; vec3 fd = texture2D(uField, fu).rgb;
      if (fd.r + fd.b < 0.02) discard;
      float n1 = bN(vW * 26.0), n2 = bN(vW * 83.0 + 5.0), rag = (n1 - 0.5) * 0.16 + (n2 - 0.5) * 0.08;
      float h = fd.r + rag * smoothstep(0.02, 0.3, fd.r), pool = smoothstep(0.165, 0.185, h);
      float film = clamp(fd.b, 0.0, 1.0) * (0.55 + 0.6 * n2) * (1.0 - pool);
      float a0 = max(pool * (0.86 + 0.14 * smoothstep(0.17, 0.26, h)), film * 0.90);
      if (a0 < 0.03) discard;
      float wetK = smoothstep(0.02, 0.55, fd.g + 0.25 * fd.r);`)
      .replace('#include <color_fragment>', /* glsl */`
      float deep = smoothstep(0.17, 0.62, h);
      vec3 fresh = mix(vec3(0.085, 0.0012, 0.0018), vec3(0.030, 0.0003, 0.0007), deep * pool), old = mix(vec3(0.060, 0.013, 0.007), vec3(0.018, 0.0035, 0.0022), deep);
      // a dry edge goes dark first, like a coffee ring
      old *= 1.0 - 0.45 * pool * smoothstep(0.24, 0.175, h);
      diffuseColor.rgb = mix(old, fresh, wetK); diffuseColor.a = a0;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
      vec2 e = vec2(${(1.2 / PX).toFixed(6)}, 0.0);
      vec2 g = vec2(texture2D(uField, fu + e.xy).r - texture2D(uField, fu - e.xy).r, texture2D(uField, fu + e.yx).r - texture2D(uField, fu - e.yx).r) + vec2(dFdx(0.0));
      // it stands up at its edge and lies flat in the middle
      vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), tx = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), tz = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
      float lip = pool * (1.0 - smoothstep(0.18, 0.42, h)); g = g * (9.0 * lip) + (vec2(n2, n1) - 0.5) * (0.05 + 0.30 * (1.0 - wetK) + 0.4 * (1.0 - pool));
      normal = normalize(up - tx * g.x - tz * g.y);`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = wetK * (0.25 + 0.75 * pool);')
      .replace('#include <opaque_fragment>', SHEEN.replace('WETNESS', 'wetK * 0.34 * (0.1 + 0.9 * pool * smoothstep(0.17, 0.30, h))') + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bloodfloor';
  return m;
}

export class BloodFloor {
  constructor(scene) {
    this.scene = scene; this.tiles = []; this.byKey = new Map(); this.q = new Map(); this.cells = new Map(); this.dryT = 0; this.turn = 0;
    this.stampScene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.stamps = new THREE.Mesh(ST_GEO, stampMat); this.stamps.frustumCulled = false; this.dry = new THREE.Mesh(quadGeo, dryMat); this.dry.frustumCulled = false;
    this.stampScene.add(this.stamps, this.dry); this.renderer = null;
  }
  _tile(key, kx, kz) {
    let t = this.byKey.get(key);
    if (t) return t;
    t = this.tiles.find(k => k.key === null);
    if (t) { /* one that's been cleaned */ }
    else if (this.tiles.length < N_TILES) {
      const rt = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const mesh = new THREE.Mesh(tileGeo, tileMat(rt)); mesh.position.y = 0.0045; mesh.visible = false; mesh.renderOrder = -1; this.scene.add(mesh);
      t = { rt, mesh }; this.tiles.push(t);
    } else { t = this.tiles.reduce((a, b) => b.used < a.used ? b : a); this.byKey.delete(t.key); this.q.delete(t.key); }   // the one left alone longest
    t.key = key; t.x = kx * TILE; t.z = kz * TILE; t.fresh = true; t.born = clock.value; t.lo = [1e9, 1e9]; t.hi = [-1e9, -1e9]; t.used = clock.value; t.wetT = 0; t.mesh.visible = false;
    t.mesh.material.userData.at.value.set(t.x, t.z); this.byKey.set(key, t);
    return t;
  }
  // Put a mark on the floor. (x, z) its middle, hx by hz half its size, turned by rot.
  stamp(x, z, hx, hz, rot, amount, kind = BLOB, seed = Math.random()) {
    if (!this.renderer) return;
    if (this.log) this.log.push(clock.value, x, z, hx, hz, rot, amount, kind, seed);   // [v71] what a replay puts back
    const r = Math.max(hx, hz) * (hx === hz ? 1 : 1.42), k0 = Math.round((x - r) / TILE), k1 = Math.round((x + r) / TILE), j0 = Math.round((z - r) / TILE), j1 = Math.round((z + r) / TILE);
    for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) {
      const key = (i + 2048) * 4096 + j + 2048; let q = this.q.get(key); if (!q) this.q.set(key, q = { i, j, n: 0, a: [] });
      if (q.n < 160) { q.a.push(x, z, hx, hz, rot, amount, kind, seed); q.n++; }
    }
  }
  // blood arriving at a spot: r metres across, amount 0..1 thick
  pour(x, z, r, amount) { this.stamp(x, z, r, r, 0, amount, BLOB); this._wet(x, z, amount * r * 9); }
  _wet(x, z, k) { const key = (Math.floor(x * 5) + 4096) * 8192 + Math.floor(z * 5) + 4096, c = this.cells.get(key); if (c) { c.k = Math.min(1.5, c.k + k); c.t = clock.value; } else { if (this.cells.size > 900) this.cells.delete(this.cells.keys().next().value); this.cells.set(key, { k, t: clock.value }); } }
  // how much wet blood there is to step in (0 dry .. 1.5)
  wetAt(x, z) { const c = this.cells.get((Math.floor(x * 5) + 4096) * 8192 + Math.floor(z * 5) + 4096); return c ? c.k * Math.max(0, 1 - (clock.value - c.t) / 70) : 0; }
  // once a frame, before the picture's drawn
  update(dt) {
    const R = this.renderer; if (!R) return;
    this.turn ^= 1; this.dryT += dt;
    let job = null, most = 0;
    if (this.turn) for (const [key, q] of this.q) { const n = q.n * (this.byKey.has(key) ? 1 : 1.5) + (q.wait = (q.wait ?? 0) + 1) * 0.5; if (n > most) { most = n; job = key; } }
    const dry = !job && this.dryT > 0.5 / Math.max(1, this.tiles.length) ? this.tiles.filter(t => t.byWet > 0).sort((a, b) => a.wetT - b.wetT)[0] : null;
    if (!job && !dry) return;
    const rt0 = R.getRenderTarget(), xr = R.xr.enabled, ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.xr.enabled = false; R.autoClear = false; R.shadowMap.autoUpdate = false;
    if (job) {
      const q = this.q.get(job), t = this._tile(job, q.i, q.j), n = Math.min(N_STAMP, q.n);
      for (let i = 0; i < n; i++) {
        const a = i * 8, A = q.a; S0.setXYZW(i, A[a], A[a + 1], A[a + 2], A[a + 3]); S1.setXYZW(i, A[a + 4], A[a + 5], A[a + 6], A[a + 7]);
        const r = Math.max(A[a + 2], A[a + 3]) * (A[a + 2] === A[a + 3] ? 1 : 1.42);
        t.lo[0] = Math.min(t.lo[0], A[a] - r); t.lo[1] = Math.min(t.lo[1], A[a + 1] - r); t.hi[0] = Math.max(t.hi[0], A[a] + r); t.hi[1] = Math.max(t.hi[1], A[a + 1] + r);
      }
      if (n === q.n) this.q.delete(job); else { q.a.splice(0, n * 8); q.n -= n; q.wait = 0; }
      S0.needsUpdate = S1.needsUpdate = true; ST_GEO.instanceCount = n;
      stampMat.uniforms.uTile.value.set(t.x, t.z); this.stamps.visible = true; this.dry.visible = false;
      R.setRenderTarget(t.rt);
      if (t.fresh) { t.fresh = false; const c = R.getClearColor(this.cc ??= new THREE.Color()).clone(), al = R.getClearAlpha(); R.setClearColor(0, 0); R.clear(true, false, false); R.setClearColor(c, al); }
      R.render(this.stampScene, this.cam);
      t.used = clock.value; t.byWet = 110;
      // only as big as the blood on it
      const x0 = Math.max(t.lo[0], t.x - TILE / 2), x1 = Math.min(t.hi[0], t.x + TILE / 2), z0 = Math.max(t.lo[1], t.z - TILE / 2), z1 = Math.min(t.hi[1], t.z + TILE / 2);
      t.mesh.visible = x1 > x0 && z1 > z0; t.mesh.position.set((x0 + x1) / 2, t.mesh.position.y, (z0 + z1) / 2); t.mesh.scale.set(Math.max(0.01, x1 - x0), 1, Math.max(0.01, z1 - z0));
    } else {
      this.dryT = 0; dry.wetT = clock.value; dry.byWet--;
      this.stamps.visible = false; this.dry.visible = true; R.setRenderTarget(dry.rt); R.render(this.stampScene, this.cam);
    }
    R.setRenderTarget(rt0); R.xr.enabled = xr; R.autoClear = ac; R.shadowMap.autoUpdate = sh;
  }
  clear() { this.q.clear(); this.cells.clear(); this.byKey.clear(); for (const t of this.tiles) { t.mesh.visible = false; t.key = null; t.used = -1e9; t.byWet = 0; } this.free(); }
  // [v71] a replay: the floor as it was at `since`, on spare pictures for whatever's been bled on since then. Gives back
  // what to call with the time (to put down what had landed by then) and what puts it all back as it is now
  rewind(since, log) {
    const mine = this.tiles.filter(t => t.key !== null && t.born >= since), q0 = this.q, log0 = this.log, keep = mine.map(t => ({ t, rt: t.rt, lo: t.lo, hi: t.hi, fresh: t.fresh, byWet: t.byWet, v: t.mesh.visible, p: t.mesh.position.clone(), s: t.mesh.scale.clone() })), keys = new Set(mine.map(t => t.key)); let i = 0, was = -1e9;
    this.log = null; this.q = new Map(); for (const t of mine) { t.rt = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.mesh.material.userData.field.value = t.rt.texture; }
    const wipe = () => { this.q.clear(); i = 0; for (const t of mine) { t.fresh = true; t.lo = [1e9, 1e9]; t.hi = [-1e9, -1e9]; t.mesh.visible = false; t.byWet = 0; } }; wipe();
    return { to: now => { if (now < was - 0.001) wipe(); was = now; for (; i < log.length && log[i] <= now; i += 9) this.stamp(log[i + 1], log[i + 2], log[i + 3], log[i + 4], log[i + 5], log[i + 6], log[i + 7], log[i + 8]); for (const k of this.q.keys()) if (!keys.has(k)) this.q.delete(k); },
      back: () => { for (const k of keep) { const t = k.t; t.rt.dispose(); t.rt = k.rt; t.mesh.material.userData.field.value = k.rt.texture; t.lo = k.lo; t.hi = k.hi; t.fresh = k.fresh; t.byWet = k.byWet; t.mesh.visible = k.v; t.mesh.position.copy(k.p); t.mesh.scale.copy(k.s); } this.q = q0; this.log = log0; } };
  }
  // keep the pictures but forget what's on them
  free() { for (const t of this.tiles) t.fresh = true; }
}
