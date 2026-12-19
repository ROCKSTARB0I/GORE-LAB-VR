// Glasses and what's in them. Every glass in the club is one draw call, everything in them another: the shape and the
// level of each come from a few numbers per glass, and the shader finds where the surface meets the wall.
// sim: the surface is a plane on a damped spring (it leans with the glass's movement, and swings back); whatever stands
// higher than the lowest point of the rim runs out over it, as a stream, and that's what the glass has lost.
// Units: metres, seconds; fill is 0..1 of the glass.
import * as THREE from '../vendor/three.module.js';
import * as SK from './sick.js?v=66';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export const WALL = 0.0026, BASE = 0.009;
// r0 foot, r1 rim, h height, ml when full, grip: how far up the hand goes
export const GLASS = {
  pint: { r0: 0.0305, r1: 0.0410, h: 0.146, ml: 440, grip: 0.080 },
  highball: { r0: 0.0295, r1: 0.0325, h: 0.140, ml: 330, grip: 0.074 },
  rocks: { r0: 0.0365, r1: 0.0395, h: 0.090, ml: 260, grip: 0.046 },
  shot: { r0: 0.0190, r1: 0.0245, h: 0.064, ml: 50, grip: 0.036 },
};
// col: the drink, a: how hard it is to see through, foam: a head on it (m), ice: cubes, glow: a little of its own light
// (tonic does, under a club's UV), alc: how far one of them gets you (0 = not at all, less than that sobers)
export const DRINK = {
  beer: { name: 'BEER', price: 6, glass: 'pint', col: 0xd98a1c, a: 0.80, foam: 0.013, ice: 0, alc: 1.0 },
  vodka: { name: 'HOUSE VODKA', price: 7, glass: 'rocks', col: 0xdfe8ee, a: 0.26, ice: 2, alc: 1.45 },
  gin: { name: 'GIN + TONIC', price: 9, glass: 'highball', col: 0xc9dcff, a: 0.30, ice: 3, glow: 0.10, alc: 1.3 },
  rum: { name: 'RUM + COLA', price: 9, glass: 'highball', col: 0x35140a, a: 0.94, ice: 2, alc: 1.3 },
  shot: { name: 'SHOT OF THE NIGHT', price: 5, glass: 'shot', col: 0xc4147a, a: 0.82, ice: 0, glow: 0.05, alc: 1.2 },
  yerba: { name: 'YERBA SODA', price: 5, glass: 'highball', col: 0xb9a23c, a: 0.62, ice: 2, alc: -0.25 },
  energy: { name: 'ENERGY DRINK', price: 5, glass: 'highball', col: 0xc6e02a, a: 0.66, ice: 2, glow: 0.08, alc: -0.15 },
  water: { name: 'WATER', price: 3, glass: 'pint', col: 0xdcecf2, a: 0.17, ice: 2, alc: -0.6 },
};
const MAX = 72, NDROP = 260, NPUD = 90, NSHARD = 84, NICE = 120;
let C = null, root = null;
export const glasses = [];   // every glass there is

// ---------------------------------------------------------------- drawing
const inst = (n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };
// a turned shape: P = [f (0 the middle .. 1 the wall), v, dr, dy, nr, ny]
function lathe(P, seg) {
  const pos = [], nor = [], off = [], idx = [], n = P.length;
  for (let i = 0; i <= seg; i++) { const t = i / seg * PI * 2, c = Math.cos(t), s = Math.sin(t); for (const [f, v, dr, dy, nr, ny] of P) { pos.push(c * f, v, s * f); nor.push(c * nr, ny, s * nr); off.push(dr, dy); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < n - 1; k++) { if (P[k][6]) continue; const a = i * n + k, b = a + n; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(off, 2)); g.setIndex(idx);
  return g;
}
const R = {};   // the meshes and their numbers
function glassMesh() {
  const b = 0.002, W = WALL;
  const g = lathe([[0, 0, 0, 0.0012, 0, -1], [1, 0, -b, 0, 0, -1, 1], [1, 0, -b * 0.4, 0.0004, 0.7, -0.7], [1, 0, 0, b, 1, 0], [1, 0.5, 0, 0, 1, 0], [1, 1, 0, -0.001, 1, 0.1], [1, 1, -W * 0.5, 0.0004, 0, 1], [1, 1, -W, -0.001, -1, 0.1], [1, 0.5, -W, 0, -1, 0], [1, 0, -W, BASE + 0.003, -1, 0.1], [1, 0, -W - 0.003, BASE, -0.5, 0.8], [0, 0, 0, BASE, 0, 1]], 22);
  g.setAttribute('iD', R.gD = inst(MAX, 4));
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec2 aO; attribute vec4 iD; varying vec3 vGv; varying float vGh; varying float vGa;\n' + s.vertexShader
      .replace('#include <begin_vertex>', 'float gr = mix(iD.x, iD.y, position.y) + aO.x; vec3 transformed = vec3(position.x * gr, position.y * iD.z + aO.y, position.z * gr); vGh = transformed.y / iD.z; vGa = iD.w;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vGv = mvPosition.xyz;');
    s.fragmentShader = 'varying vec3 vGv; varying float vGh; varying float vGa;\n' + s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      vec3 gN = normalize(vNormal), gV = normalize(-vGv); float nv = abs(dot(gN, gV)), fr = pow(1.0 - nv, 2.4);
      vec3 gR = reflect(-gV, gN);   // the room in it: two tall soft lights and a bright band up high
      float st = smoothstep(0.10, 0.0, abs(gR.x - 0.42)) * smoothstep(-0.5, 0.2, gR.y) + 0.6 * smoothstep(0.06, 0.0, abs(gR.x + 0.55)) * smoothstep(-0.3, 0.3, gR.y);
      float lit = dot(outgoingLight, vec3(0.3, 0.5, 0.2)), foot = smoothstep(0.07, 0.0, vGh);
      outgoingLight = mix(outgoingLight, vec3(lit), 0.35) * (0.55 + 0.6 * fr) + vec3(0.92, 0.97, 1.0) * st * (0.10 + 0.75 * lit);
      diffuseColor.a = clamp((0.07 + 0.62 * fr + 0.5 * st + 0.18 * foot) * vGa, 0.0, 0.94);
      #include <opaque_fragment>`);
  };
  R.glass = new THREE.Mesh(g, m); instMat(g, 'gM');
  R.glass.renderOrder = 6;
}
// (instanceMatrix by hand, so every mesh here shares one way of filling it)
function instMat(g, key, n = MAX) { R[key] = inst(n, 16); }
const asInstanced = (mesh, key, n) => { const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, n); im.instanceMatrix = R[key]; im.renderOrder = mesh.renderOrder; im.frustumCulled = false; im.count = 0; im.raycast = () => {}; root.add(im); return im; };
const PLANE = /* glsl */`
attribute vec4 iD; attribute vec4 iP; attribute vec4 iL; attribute vec4 iC; attribute vec2 aO;
varying vec4 vLc; varying vec4 vLk; varying vec3 vLv;
float lqR(float y) { return mix(iD.x, iD.y, clamp(y / iD.z, 0.0, 1.0)); }
float lqY(vec2 d, float f, float D) { float y = iD.z * 0.5; for (int i = 0; i < 3; i++) { vec2 p = d * f * lqR(y); y = clamp((D - iP.x * p.x - iP.z * p.y) / max(iP.y, 0.06), iD.w, iD.z - 0.0012); } return y; }
`;
function liquidMesh() {
  // up the side, then across the top in rings (v: 0 the low surface, 1 the high one)
  const g = lathe([[0, 0, 0, 0, 0, -1], [1, 0, 0, 0, 0, -1, 1], [1, 0, 0, 0, 1, 0], [1, 1, 0, 0, 1, 0, 1], [1, 1, 1, 0, 0, 1], [0.82, 1, 1, 0, 0, 1], [0.45, 1, 1, 0, 0, 1], [0, 1, 1, 0, 0, 1]], 22);
  g.setAttribute('iD', R.lD = inst(MAX * 2, 4)); g.setAttribute('iP', R.lP = inst(MAX * 2, 4)); g.setAttribute('iL', R.lL = inst(MAX * 2, 4)); g.setAttribute('iC', R.lC = inst(MAX * 2, 4));
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true });
  m.onBeforeCompile = s => {
    s.vertexShader = PLANE + s.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */`
        float lf = length(position.xz); vec2 ld = lf > 0.001 ? position.xz / lf : vec2(1.0, 0.0);
        float yh = lqY(ld, lf, iP.w), yl = lqY(ld, lf, iL.x), lt = atan(ld.y, ld.x);
        float rip = iL.y * (cos(2.0 * lt + iL.z) * lf * lf + 0.45 * cos(lf * 8.0 - iL.z * 1.7));
        if (position.y > 0.5) yh = clamp(yh + rip, iD.w, iD.z - 0.0008);
        yl = min(yl, yh);
        vec3 objectNormal = aO.x > 0.5 ? normalize(vec3(iP.x, max(iP.y, 0.1), iP.z) + iL.y * 60.0 * vec3(-ld.x * sin(2.0 * lt + iL.z), 0.0, ld.y * cos(2.0 * lt + iL.z)) * lf) : normal;`)
      .replace('#include <begin_vertex>', 'float ly = position.y > 0.5 ? yh : yl; vec3 transformed = vec3(ld.x * lf * lqR(ly), ly, ld.y * lf * lqR(ly)); vLc = iC; vLk = vec4(aO.x, lf, iL.w, iL.w >= 0.0 && aO.x > 0.5 ? yh - iD.w : yh - yl);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vLv = mvPosition.xyz; if (iL.w >= 0.0) gl_Position.z -= 0.0005 * gl_Position.w;');   // (the head sits on top of the drink)
    s.fragmentShader = 'varying vec4 vLc; varying vec4 vLk; varying vec3 vLv;\nfloat lh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'if (vLk.w < 0.0002) discard; diffuseColor = vec4(vLc.rgb, vLc.a);')
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 lN = normalize(vNormal), lV = normalize(-vLv); float lnv = abs(dot(lN, lV)), lfr = pow(1.0 - lnv, 3.0), top = vLk.x;
        float foam = step(0.0, vLk.z), lum = dot(outgoingLight, vec3(0.333));
        // through the middle you look through more of it: deeper; at the edges it lets the light round
        outgoingLight *= mix(0.72 + 0.5 * (1.0 - lnv), 1.18, top);
        outgoingLight += vLc.rgb * max(0.0, -vLk.z - 1.0);                       // its own light
        outgoingLight += vec3(0.8, 0.9, 1.0) * (lfr * 0.35 + 0.30 * top * smoothstep(0.93, 1.0, vLk.y)) * (0.06 + lum);
        diffuseColor.a = mix(diffuseColor.a, min(1.0, diffuseColor.a + 0.22), top) + lfr * 0.15;
        if (foam > 0.5) { vec2 fq = gl_FragCoord.xy; outgoingLight *= 0.90 + 0.14 * lh(floor(vec2(vLk.y * 14.0, vLv.x * 900.0)) + vLk.z); diffuseColor.a = 0.97; }
        #include <opaque_fragment>`);
  };
  R.liq = new THREE.Mesh(g, m); R.lM = inst(MAX * 2, 16); R.liq.renderOrder = 5;
}
// drops and streams: a card from one end to the other, always turned to face you, shaded round
function dropMesh() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', R.dA = inst(NDROP, 4)); g.setAttribute('iB', R.dB = inst(NDROP, 4)); g.setAttribute('iC', R.dC = inst(NDROP, 4));
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec4 vDc; varying vec3 vDq; varying vec3 vDs;\n' + s.vertexShader
      .replace('#include <project_vertex>', /* glsl */`
        vec3 dA = (modelViewMatrix * vec4(iA.xyz, 1.0)).xyz, dB = (modelViewMatrix * vec4(iB.xyz, 1.0)).xyz, dd = dB - dA; float dl = length(dd);
        vec3 vw = normalize(dA), ac = dd - vw * dot(dd, vw); float pl = length(ac); vec3 ax = pl > 0.0003 ? ac / pl : normalize(vec3(0.0, 1.0, 0.0) - vw * vw.y), sd = normalize(cross(ax, vw)); float dr = mix(iA.w, iB.w, position.y); dl = pl;   // (the ends stay round however it's pointing)
        vec4 mvPosition = vec4(mix(dA - ax * iA.w, dB + ax * iB.w, position.y) + sd * position.x * dr, 1.0); gl_Position = projectionMatrix * mvPosition;
        vDc = iC; vDq = vec3(position.x, mix(-iA.w, dl + iB.w, position.y), dl); vDs = vec3(iA.w, iB.w, dr);`);
    s.fragmentShader = 'varying vec4 vDc; varying vec3 vDq; varying vec3 vDs;\n' + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        float ex = vDq.y < 0.0 ? vDq.y / vDs.x : vDq.y > vDq.z ? (vDq.y - vDq.z) / vDs.y : 0.0, dq = vDq.x * vDq.x + ex * ex; if (dq > 1.0) discard;
        float rope = step(1.5, vDc.a); diffuseColor = vec4(vDc.rgb, vDc.a - 2.0 * rope); if (rope > 0.5) dq = vDq.x * vDq.x;   // (one length of a longer stream: no shading at the joins)`)
      .replace('#include <opaque_fragment>', /* glsl */`
        float dz = sqrt(1.0 - dq), hl = mix(smoothstep(0.35, 0.0, length(vec2(vDq.x + 0.35, ex - 0.3))), smoothstep(0.22, 0.0, abs(vDq.x + 0.38)) * 0.8 + smoothstep(0.12, 0.0, abs(vDq.x - 0.55)) * 0.3, rope), dlum = dot(outgoingLight, vec3(0.333));
        outgoingLight = outgoingLight * (0.72 + 0.45 * dz) + vec3(0.9, 0.95, 1.0) * hl * (0.08 + 0.7 * dlum);
        vec3 dI = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.01)); outgoingLight = mix(outgoingLight, diffuseColor.rgb * mix(dI, vec3(dot(dI, vec3(0.333))), 0.6) * (0.50 + 0.62 * dz) + vec3(dlum) * hl * 0.7, rope); diffuseColor.a = mix(mix(min(1.0, vDc.a + 0.35), vDc.a, dz), diffuseColor.a * smoothstep(1.0, 0.90, abs(vDq.x)), rope);
        #include <opaque_fragment>`);
  };
  R.drop = new THREE.Mesh(g, m); g.instanceCount = 0; R.drop.frustumCulled = false; R.drop.renderOrder = 7; R.drop.raycast = () => {}; root.add(R.drop);
}
// a wet patch: an uneven round, thin at the edge, shining where the light catches it (kind 1: with lumps in it)
function puddleMesh() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', R.pA = inst(NPUD, 4)); g.setAttribute('iB', R.pB = inst(NPUD, 4)); g.setAttribute('iC', R.pC = inst(NPUD, 4));
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec4 vPc; varying vec4 vPk; varying vec3 vPv;\n' + s.vertexShader
      .replace('#include <begin_vertex>', 'float pc = cos(iB.x), ps = sin(iB.x); vec3 transformed = iA.xyz + vec3(position.x * pc - position.z * ps * iB.y, 0.0, position.x * ps + position.z * pc * iB.y) * iA.w; vPc = iC; vPk = vec4(position.x, position.z, iB.z, iB.w);')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vPv = mvPosition.xyz;');
    s.fragmentShader = /* glsl */`varying vec4 vPc; varying vec4 vPk; varying vec3 vPv;
      float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        vec2 pq = vPk.xy, po = vec2(vPk.z * 17.0, vPk.z * 5.0); float pr = length(pq), pw = 0.55 * pn(pq * 2.1 + po) + 0.45 * pn(pq * 5.5 + po);
        float pe = 0.98 - pr - 0.42 * pw; if (vPk.w < 0.5 && pe < 0.0) discard;
        float inn = smoothstep(0.0, 0.10, pe); vec2 pd = vec2(0.0); diffuseColor = vPc;
        if (vPk.w > 0.5) { pr = length(pq) * (1.0 + 0.16 * (pn(pq * 1.4 + po) - 0.5)); float pa = max(fwidth(pr), 0.03); pe = 0.9 - pr; if (pe < -pa) discard; inn = 1.0; pd = pq * smoothstep(0.35, 0.9, pr) * 0.9; diffuseColor = vec4(vPc.rgb * (0.62 + 0.30 * smoothstep(0.0, 0.5, pe)), vPc.a * (0.62 + 0.36 * smoothstep(0.0, 0.5, pe)) * smoothstep(-pa, pa, pe)); }   // a spot of sick: a low round dome
        if (vPk.w < 0.5) { diffuseColor.rgb *= 0.55; diffuseColor.a = min(0.34, 0.16 + 0.26 * vPc.a) * min(1.0, vPc.a * 6.0) * (0.75 + 0.25 * inn) * smoothstep(0.0, 0.03, pe); }   // a film of drink: mostly the wet floor, darker`)
      .replace('#include <opaque_fragment>', /* glsl */`
        if (vPk.w > 0.5) { vec3 dI = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.01)); outgoingLight += diffuseColor.rgb * (vec3(dot(dI, vec3(0.333))) - dI) * 0.6; }
        vec3 pV = normalize(-vPv); vec3 pN = normalize(vNormal + vec3(pn(pq * 9.0) - 0.5, 0.0, pn(pq * 9.0 + 7.0) - 0.5) * 0.25 + (viewMatrix * vec4(pd.x, 0.0, pd.y, 0.0)).xyz * 0.8);
        float pf = pow(1.0 - max(0.0, dot(pN, pV)), 3.0), pg = smoothstep(0.10, 0.02, abs(reflect(-pV, pN).x - 0.2)) * 0.5 + smoothstep(0.02, 0.06, pe) * smoothstep(0.12, 0.06, pe) * 0.35, pl = dot(outgoingLight, vec3(0.333));
        outgoingLight += vec3(0.85, 0.92, 1.0) * (pf * 0.30 + pg * (vPk.w > 0.5 ? 0.22 : 0.5)) * (0.04 + pl * 0.8); diffuseColor.a = min(0.96, diffuseColor.a + pf * 0.25 * inn + (vPk.w < 0.5 ? pg * 0.35 * min(1.0, vPc.a * 6.0) : 0.0));
        #include <opaque_fragment>`);
  };
  R.pud = new THREE.Mesh(g, m); g.instanceCount = 0; R.pud.frustumCulled = false; R.pud.renderOrder = 1; R.pud.raycast = () => {}; root.add(R.pud);
}
function bitsMesh() {
  // ice: a cube with its edges melted off
  const ib = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), P = ib.attributes.position, v = new V3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const l = v.length(); v.multiplyScalar(lerp(1, 0.62 / l, 0.42)); P.setXYZ(i, v.x, v.y, v.z); }
  ib.computeVertexNormals();
  const im = new THREE.MeshLambertMaterial({ color: 0xe6f2fa, transparent: true, opacity: 0.5 });
  im.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float iv = 1.0 - abs(normalize(vNormal).z); outgoingLight += vec3(0.8, 0.9, 1.0) * iv * iv * 0.5 * (0.05 + dot(outgoingLight, vec3(0.333))); diffuseColor.a = 0.30 + 0.5 * iv;\n#include <opaque_fragment>'); };
  R.ice = new THREE.InstancedMesh(ib, im, NICE); R.ice.frustumCulled = false; R.ice.count = 0; R.ice.renderOrder = 4; R.ice.raycast = () => {}; root.add(R.ice);
  // a curved splinter of glass
  const sg = new THREE.BufferGeometry(), sp = [], T = [[-0.5, -0.35], [0.55, -0.5], [0.2, 0.6]];
  for (const z of [0.05, -0.05]) for (const [x, y] of T) sp.push(x, y, z - 0.35 * x * x);
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex([0, 1, 2, 5, 4, 3, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]);
  const sg2 = sg.toNonIndexed(); sg2.computeVertexNormals();
  const sm = new THREE.MeshLambertMaterial({ color: 0xdcecf4, transparent: true, opacity: 0.55, depthWrite: false });
  sm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'vec3 sN = normalize(vNormal); float sv = abs(sN.z), sg = smoothstep(0.93, 1.0, sN.y * 0.8 + sv * 0.55); outgoingLight += vec3(0.9, 0.96, 1.0) * (sg * 0.8 + (1.0 - sv) * 0.3) * (0.05 + dot(outgoingLight, vec3(0.4))); diffuseColor.a = 0.32 + 0.4 * (1.0 - sv) + 0.4 * sg;\n#include <opaque_fragment>'); };
  R.shard = new THREE.InstancedMesh(sg2, sm, NSHARD); R.shard.frustumCulled = false; R.shard.count = 0; R.shard.renderOrder = 6; R.shard.raycast = () => {}; root.add(R.shard);
}
export function init(ctx) {
  C = ctx; root = new THREE.Group(); root.name = 'drinks'; C.scene.add(root);
  glassMesh(); R.glass = asInstanced(R.glass, 'gM', MAX);
  liquidMesh(); R.liq = asInstanced(R.liq, 'lM', MAX * 2);
  dropMesh(); puddleMesh(); bitsMesh(); SK.init(ctx, root);
}
export const show = on => { if (root) root.visible = on; };

// ---------------------------------------------------------------- how much is in it
// the middle of the glass cut into columns: each holds from its floor up to the surface
const COL = []; for (const [f, w, n] of [[0.0, 0.08, 1], [0.42, 0.30, 8], [0.72, 0.34, 10], [0.94, 0.28, 12]]) for (let i = 0; i < n; i++) { const a = (i + 0.5 * (n % 4)) / n * PI * 2; COL.push(Math.cos(a) * f, Math.sin(a) * f, w / n); }
function fillAt(T, n, D) {   // how full it is with its surface at plane n.p = D
  const rm = (T.r0 + T.r1) / 2 - WALL, ny = Math.max(n.y, 0.06), H = T.h - BASE; let f = 0;
  for (let i = 0; i < COL.length; i += 3) f += COL[i + 2] * clamp(((D - (n.x * COL[i] + n.z * COL[i + 1]) * rm) / ny - BASE) / H, 0, 1);
  return f;
}
function planeFor(T, n, fill) {   // ... and the other way round
  const e = (T.r1 + 0.002) * Math.hypot(n.x, n.z), ny = Math.max(n.y, 0.06); let lo = BASE * ny - e, hi = T.h * ny + e;
  for (let i = 0; i < 13; i++) { const m = (lo + hi) / 2; if (fillAt(T, n, m) < fill) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// how far over it has to go before this much reaches the lip (radians)
export function pourAngle(type, fill) {
  const T = GLASS[type], H = T.h - BASE, r = (T.r0 + T.r1) / 2 - WALL; fill = clamp(fill, 0.02, 1);
  return fill >= 0.5 ? Math.atan((1 - fill) * H / r) : Math.atan(H / (4 * fill * r) * 1.0 + 0.0);
}

// ---------------------------------------------------------------- a glass
let ID = 0;
export function makeGlass(kind, fill = 0.88) {
  const D = DRINK[kind] ?? DRINK.beer;
  const g = { id: ++ID, type: D.glass, drink: kind, fill, foam: D.foam ?? 0, col: new THREE.Color(D.col), alpha: D.a, glow: D.glow ?? 0, ice: D.ice ?? 0, alc: D.alc * 1, pos: new V3(), quat: new Q(), vel: new V3(), prev: new V3(), acc: new V3(), spin: new V3(), sx: 0, sz: 0, vx: 0, vz: 0, rip: 0, ph: Math.random() * 6, n: new V3(0, 1, 0), D: 0, mode: 'rest', t: 0, far: true, seen: true, out: 0, mouth: false, last: null, icePh: Math.random() * 6, owner: null, fresh: 3 };
  glasses.push(g); if (glasses.length > MAX) { const o = glasses.find(q => q.mode === 'rest' && !q.keep && q !== g) ?? glasses[0]; removeGlass(o); }
  return g;
}
export function removeGlass(g) { const i = glasses.indexOf(g); if (i >= 0) glasses.splice(i, 1); g.gone = true; }
export function clear() { for (const g of glasses) g.gone = true; glasses.length = 0; for (const d of drops) d.on = false; puds.length = 0; shards.length = 0; SK.clear(); }
const a1 = new V3(), a2 = new V3(), a3 = new V3(), aq = new Q(), aq2 = new Q(), am = new M4(), UP = new V3(0, 1, 0), ONE = new V3(1, 1, 1);
export const centre = (g, out) => out.set(0, GLASS[g.type].h / 2, 0).applyQuaternion(g.quat).add(g.pos);
// the lowest point of the rim, in the world
export function lip(g, out) {
  const T = GLASS[g.type]; aq.copy(g.quat).invert(); a3.set(0, -1, 0).applyQuaternion(aq); const l = Math.hypot(a3.x, a3.z) || 1;
  return out.set(a3.x / l * (T.r1 - 0.001), T.h, a3.z / l * (T.r1 - 0.001)).applyQuaternion(g.quat).add(g.pos);
}
function slosh(g, dt) {
  const T = GLASS[g.type];
  a1.subVectors(g.pos, g.prev); if (a1.lengthSq() > 0.06) g.fresh = 2;   // (moved, not carried)
  a1.divideScalar(dt); g.prev.copy(g.pos);
  if (g.fresh > 0) { g.fresh--; a1.set(0, 0, 0); if (g.mode !== 'free') g.vel.set(0, 0, 0); g.acc.set(0, 0, 0); }
  if (g.mode !== 'free') { a2.subVectors(a1, g.vel).divideScalar(dt); if (g.mode === 'folk') a2.multiplyScalar(0.4).clampLength(0, 7); else if (a2.lengthSq() > 900) a2.setLength(30); g.acc.lerp(a2, Math.min(1, dt * 22)); g.vel.copy(a1); } else g.acc.set(0, 0, 0);
  // a small glass of it swings fast: w2 = g * 1.84 / R * tanh(1.84 * depth / R)
  const r = (T.r0 + T.r1) / 2, depth = Math.max(0.004, g.fill * T.h), w2 = 9.8 * 1.84 / r * Math.tanh(1.84 * depth / r) * 0.62, w = Math.sqrt(w2), tx = clamp(g.acc.x / 11, -0.9, 0.9), tz = clamp(g.acc.z / 11, -0.9, 0.9), n = Math.max(1, Math.ceil(dt * w / 0.35)), h = dt / n;
  for (let i = 0; i < n; i++) { g.vx += ((tx - g.sx) * w2 - g.vx * w * 0.17) * h; g.vz += ((tz - g.sz) * w2 - g.vz * w * 0.17) * h; g.sx += g.vx * h; g.sz += g.vz * h; }
  const l = Math.hypot(g.sx, g.sz); if (l > 1.1) { g.sx *= 1.1 / l; g.sz *= 1.1 / l; g.vx *= 0.5; g.vz *= 0.5; }
  g.rip = Math.max(0, g.rip + (Math.min(0.0032, l * 0.0035) - g.rip) * Math.min(1, dt * (l * 0.0035 > g.rip ? 14 : 2.2))); g.ph += dt * w * 0.9;
}
// the surface in the glass's own space, what runs over, and where to
function level(g, dt) {
  const T = GLASS[g.type];
  aq.copy(g.quat).invert(); g.n.set(g.sx, 1, g.sz).normalize().applyQuaternion(aq);
  const upright = g.n.y;
  if (g.fill <= 0.002) { g.fill = 0; g.flow = 0; g.D = -1; return; }
  g.D = planeFor(T, g.n, g.fill);
  // past the rim?
  const bias = g.mouth ? 0.010 : 0, dR = Math.max(g.n.y, 0.06) * (T.h - 0.0015) - (T.r1 - WALL) * Math.hypot(g.n.x, g.n.z) - bias;
  let gone = 0;
  if ((g.mode === 'folk' || g.mode === 'rest' && g.quat.x * g.quat.x + g.quat.z * g.quat.z < 0.04) && !g.mouth) { if (g.D > dR) g.D = dR; g.flow = 0; return; }   // (people mind their drinks)
  if (upright < 0.12) gone = Math.min(g.fill, dt * (0.6 + 2.2 * (0.12 - upright)) * (0.25 + g.fill));
  else if (g.D > dR) { const cap = fillAt(T, g.n, dR), ex = Math.max(0, g.fill - cap); gone = Math.min(ex, dt * Math.min(g.mouth ? 105 / T.ml : 1.6, 0.06 + ex * 7)); if (ex > 0.0005 && gone < 0.0002) gone = Math.min(ex, 0.0002); }
  if (gone > 0) {
    g.fill -= gone; if (g.foam > 0.004) g.foam = Math.max(0.004, g.foam - gone * 0.03);
    g.D = planeFor(T, g.n, g.fill); g.lost = (g.lost ?? 0) + gone;
    if (!g.mouth) spillOver(g, gone, dt);
  }
  g.flow = gone / dt;
}
function spillOver(g, gone, dt) {
  const T = GLASS[g.type], p = lip(g, a1), q = gone / dt * T.ml;   // ml a second
  a2.subVectors(p, centre(g, a3)); a2.y = Math.min(0, a2.y); a2.normalize(); const sp = 0.16 + 0.5 * Math.min(1, q / 260);
  g.emit = (g.emit ?? 0) + dt; const ml = g.pend = (g.pend ?? 0) + gone * T.ml;
  if (ml < 0.35) return;   // (a bead hanging on the rim)
  g.pend = 0;
  const r = clamp(Math.sqrt(q * 1e-6 / (PI * (sp + 0.35))) * 1.25, 0.0012, 0.009);
  const d = addDrop(p.x, p.y, p.z, a2.x * sp + g.vel.x * 0.8 + (Math.random() - 0.5) * 0.03, a2.y * sp * 0.6 + g.vel.y * 0.8 - 0.05, a2.z * sp + g.vel.z * 0.8 + (Math.random() - 0.5) * 0.03, r, g.col, Math.max(0.4, g.alpha * 0.8), ml, 0);
  if (d && g.last?.on && g.last.born > now - 0.06 && g.last.gid === g.id) d.to = g.last;
  if (d) { d.gid = g.id; g.last = d; }
  if (C.sound && (g.snd = (g.snd ?? 0) - 0.02) <= 0) { g.snd = 0.22; C.sound('pour', p, clamp(q / 200, 0.15, 1)); }
}
let now = 0;

// ---------------------------------------------------------------- drops, puddles, broken glass
const drops = Array.from({ length: NDROP }, () => ({ on: false, p: new V3(), v: new V3(), o: new V3(), r: 0, r0: 0, c: new THREE.Color(), a: 1, ml: 0, kind: 0, to: null, born: 0, floor: 0, ft: 0, gid: 0 }));
let dropI = 0;
// kind 0 a drink, 1 sick (thick), 2 a lump in it, 3 spray (makes no patch), 4 fine drops of sick
export function addDrop(x, y, z, vx, vy, vz, r, col, a, ml, kind) {
  let d = null; for (let i = 0; i < 24; i++) { const q = drops[dropI = (dropI + 1) % NDROP]; if (!q.on) { d = q; break; } }
  d ??= drops[dropI = (dropI + 1) % NDROP];
  d.on = true; d.p.set(x, y, z); d.o.copy(d.p); d.v.set(vx, vy, vz); d.r = d.r0 = r; d.c.copy(col); d.a = a; d.ml = ml; d.kind = kind; d.to = null; d.born = now; d.ft = 0; d.gid = 0; d.ph = 0; d.floor = -9;
  return d;
}
const puds = [];   // {x, y, z, r, want, yaw, sq, seed, c, a, kind, t}
export function puddle(x, y, z, ml, col, a, kind) {
  let best = null, bd = 1e9;
  for (const p of puds) { if (Math.abs(p.y - y) > 0.03 || p.kind === 1) continue; const dd = Math.hypot(p.x - x, p.z - z); if (dd < (ml < 0.5 && kind ? p.want * 0.95 : Math.max(0.06, p.want * 1.15)) && dd < bd) { bd = dd; best = p; } }
  if (best) {   // into one that's there: it spreads
    const k = ml / (best.ml + ml); best.ml += ml; best.x += (x - best.x) * k * 0.7; best.z += (z - best.z) * k * 0.7; best.c.lerp(col, k); best.a = Math.max(best.a, a); best.t = 0; best.want = Math.min(0.55, 0.026 * Math.pow(best.ml, 0.46) + 0.012); return best;
  }
  const s = { x, y, z, r: 0.006, want: 0.026 * Math.pow(ml, 0.46) + 0.012, ml, yaw: Math.random() * 6.28, sq: 0.75 + Math.random() * 0.3, seed: Math.random(), c: col.clone(), a, kind: kind > 0 && kind < 3 ? 1 : 0, t: 0 };
  puds.push(s); if (puds.length > NPUD) puds.shift(); return s;
}
// a spot of sick beside the pool: a round drop, or drawn out the way it was going
function spot(x, y, z, r, c, vx, vz) { const s = Math.hypot(vx, vz), q = clamp(s * 0.5, 0, 0.55); puds.push({ x, y, z, r: r * 0.7, want: r, ml: 0.05, yaw: s > 0.1 ? Math.atan2(vz, vx) : Math.random() * 6.28, sq: 1 - q, seed: Math.random(), c: c.clone(), a: 0.9, kind: 1, t: 0 }); if (puds.length > NPUD) puds.shift(); }
const shards = [];   // {p, v, q, w, s: [x, y], t, rest}
export function smash(g, vel) {
  if (g.gone) return; const T = GLASS[g.type], c = centre(g, new V3()), v0 = vel ?? g.vel;
  for (let i = 0, n = g.type === 'shot' ? 9 : 16; i < n; i++) {
    if (shards.length >= NSHARD) shards.shift();
    const a = Math.random() * 6.28, sp = 0.5 + Math.random() * 1.6, big = i < 4;
    shards.push({ p: new V3(c.x + Math.cos(a) * T.r1 * 0.7, c.y + (Math.random() - 0.5) * T.h * 0.4, c.z + Math.sin(a) * T.r1 * 0.7), v: new V3(Math.cos(a) * sp + v0.x * 0.3, 0.6 + Math.random() * 1.5, Math.sin(a) * sp + v0.z * 0.3), q: new Q().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)), w: new V3((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24), s: (big ? 0.028 : 0.010) + Math.random() * (big ? 0.016 : 0.014), t: 0, rest: false, fl: null });
  }
  const ml = g.fill * T.ml + (g.ice ? 10 : 0);
  for (let i = 0, n = Math.min(26, 4 + ml / 12); i < n; i++) { const a = Math.random() * 6.28, sp = 0.3 + Math.random() * 1.4; addDrop(c.x, c.y, c.z, Math.cos(a) * sp + v0.x * 0.35, 0.3 + Math.random() * 1.3, Math.sin(a) * sp + v0.z * 0.35, 0.0025 + Math.random() * 0.004, g.col, Math.max(0.45, g.alpha * 0.8), ml / n, 0); }
  C.sound?.('smash', c, 1); C.onSmash?.(g, c); removeGlass(g);
}
// what's under a point: the top of whatever it would land on
export function under(p, tol = 0.02) { let f = 0; for (const b of C.world.boxesNear(p.x, p.z)) if (b.max.y > f && b.max.y <= p.y + tol && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z) f = b.max.y; return f; }
function dropsTick(dt) {
  let n = 0, landed = 0;
  for (const d of drops) {
    if (!d.on) continue;
    d.o.copy(d.p); d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
    if ((d.ft -= 1) <= 0) { d.ft = 3; d.floor = under(d.o); }
    // into a glass that's standing under it?
    if (d.kind === 0 && d.v.y < 0) for (const g of glasses) {
      if (g.id === d.gid && now - d.born < 0.3 || g.far || g.n.y < 0.6) continue;
      const T = GLASS[g.type], ry = g.pos.y + T.h; if (d.o.y < ry || d.p.y > ry) continue;
      if (Math.hypot(d.p.x - g.pos.x, d.p.z - g.pos.z) > T.r1 + 0.003) continue;
      const add = Math.min(d.ml / T.ml, 1 - g.fill); g.col.lerp(d.c, add / (g.fill + add + 1e-4)); g.alpha = lerp(g.alpha, d.a, add / (g.fill + add + 1e-4)); if (d.alc) g.alc += d.alc; g.fill += add; g.rip = Math.min(0.004, g.rip + 0.0012); d.on = false; break;
    }
    if (!d.on) continue;
    const fl = d.floor; C.onDrop?.(d);
    if (!d.on) continue;
    if (d.p.y <= fl + 0.004 || now - d.born > 4) {
      d.on = false; if (d.p.y > fl + 0.1 || d.kind === 3) continue;
      const big = d.r0 > 0.0035; landed++;
      if (d.kind) {   // sick: into the pool, or a spot beside it
        if (!SK.land(d.p.x, fl, d.p.z, d.ml, d.c, d.v.x, d.v.z, d.kind === 2 ? d.r0 : 0) || d.kind === 4) spot(d.p.x, fl + 0.0026, d.p.z, d.r0 * (1.1 + Math.random() * 0.9), d.c, d.v.x, d.v.z);
        if (d.kind === 1 && big && Math.random() < 0.45) { const a = Math.random() * 6.28, s = 0.35 + Math.random() ** 2 * 1.3; addDrop(d.p.x, fl + 0.006, d.p.z, d.v.x * 0.25 + Math.cos(a) * s, 0.35 + Math.random() * 0.7, d.v.z * 0.25 + Math.sin(a) * s, 0.0011 + Math.random() ** 2 * 0.0026, d.c, 0.85, 0.12, 4); }
        if (C.sound && (dropsTick.s = (dropsTick.s ?? 0) - 1) <= 0) { dropsTick.s = 7; C.sound('splat', d.p, clamp(d.ml / 3, 0.2, 1)); }
        continue;
      }
      puddle(d.p.x, fl + 0.0025, d.p.z, d.ml, d.c, clamp(0.22 + d.a * 0.45, 0.2, 0.7), 0);
      if (big && d.v.y < -1.5) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, s = 0.25 + Math.random() * 0.6; addDrop(d.p.x, fl + 0.006, d.p.z, Math.cos(a) * s, 0.4 + Math.random() * 0.8, Math.sin(a) * s, 0.0011 + Math.random() * 0.0012, d.c, d.a, 0.1, 3); }
      if (C.sound && (dropsTick.s = (dropsTick.s ?? 0) - 1) <= 0) { dropsTick.s = 7; C.sound('patter', d.p, clamp(d.ml / 3, 0.2, 1)); }
      continue;
    }
    // joined to the one before it while they're close; drawn out thin as it falls, then on its own
    let e = d.to; if (e && (!e.on || e.p.distanceToSquared(d.p) > (d.kind ? 0.0038 : 0.0036))) e = d.to = null;
    const A = R.dA.array, B = R.dB.array, K = R.dC.array, i = n * 4, st = Math.min(0.02, d.v.length() * 0.008);
    A[i] = d.p.x; A[i + 1] = d.p.y; A[i + 2] = d.p.z; A[i + 3] = d.r * (d.kind === 1 ? thin(d) : 1);
    if (e) { B[i] = e.p.x; B[i + 1] = e.p.y; B[i + 2] = e.p.z; B[i + 3] = e.r * (d.kind === 1 ? thin(e) : 1); } else { const k = st / (d.v.length() + 1e-4) * (d.kind === 2 ? 0.2 : 1); B[i] = d.p.x - d.v.x * k; B[i + 1] = d.p.y - d.v.y * k; B[i + 2] = d.p.z - d.v.z * k; B[i + 3] = d.r * 0.55; }
    K[i] = d.c.r; K[i + 1] = d.c.g; K[i + 2] = d.c.b; K[i + 3] = e && d.kind === 1 ? 2 + d.a : d.a; n++;
  }
  R.drop.geometry.instanceCount = n; R.drop.visible = n > 0; if (n) R.dA.needsUpdate = R.dB.needsUpdate = R.dC.needsUpdate = true;
  return landed;
}
const thin = d => Math.sqrt(Math.min(1, 2.2 / (d.v.length() + 0.4))) * (1 + Math.min(0.62, (now - d.born) * 1.9) * Math.sin(d.ph ?? 0));   // (a falling stream draws out, and starts to come apart into beads)
function puddlesDraw(dt) {
  const A = R.pA.array, B = R.pB.array, K = R.pC.array; let n = 0;
  for (let j = puds.length - 1; j >= 0; j--) {
    const p = puds[j]; p.t += dt; const life = p.kind ? 90 : 55; if (p.t > life) { puds.splice(j, 1); continue; }
    p.r += (p.want - p.r) * Math.min(1, dt * 3.5); const i = n * 4, dry = clamp((life - p.t) / 15, 0, 1);
    A[i] = p.x; A[i + 1] = p.y + j * 0.00002; A[i + 2] = p.z; A[i + 3] = p.r * 1.35; B[i] = p.yaw; B[i + 1] = p.sq; B[i + 2] = p.seed; B[i + 3] = p.kind ? 1 + p.r * 1.35 : 0; K[i] = p.c.r; K[i + 1] = p.c.g; K[i + 2] = p.c.b; K[i + 3] = p.a * dry; n++;
  }
  R.pud.geometry.instanceCount = n; R.pud.visible = n > 0; if (n) R.pA.needsUpdate = R.pB.needsUpdate = R.pC.needsUpdate = true;
}
function shardsTick(dt) {
  let n = 0;
  for (let j = shards.length - 1; j >= 0; j--) {
    const s = shards[j]; if ((s.t += dt) > 45) { shards.splice(j, 1); continue; }
    if (!s.rest) {
      s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); aq.set(s.w.x * dt / 2, s.w.y * dt / 2, s.w.z * dt / 2, 1).normalize(); s.q.premultiply(aq);
      const f = under(s.p, 0.05); if (s.p.y < f + 0.003) { s.p.y = f + 0.003; if (s.v.y < -0.8) { s.v.y *= -0.28; s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.5); if (Math.random() < 0.3) C.sound?.('tink', s.p, 0.4); } else { s.rest = true; a1.set(0, 0, 1).applyQuaternion(s.q); aq.setFromUnitVectors(a1, UP); s.q.premultiply(aq); } }
    }
    am.compose(s.p, s.q, a1.setScalar(s.s * clamp((45 - s.t) / 3, 0.01, 1))); R.shard.setMatrixAt(n++, am);
  }
  R.shard.count = n; R.shard.visible = n > 0; if (n) R.shard.instanceMatrix.needsUpdate = true;
}
// ---------------------------------------------------------------- one that's been let go of
export function release(g, vel, spin) { g.mode = 'free'; g.vel.copy(vel); g.owner = null; g.mouth = false; if (spin) g.spin.copy(spin); else g.spin.set(vel.z * 1.6, 0, -vel.x * 1.6); g.t = 0; }
function freeTick(g, dt) {
  const T = GLASS[g.type]; g.t += dt;
  g.vel.y -= 9.8 * dt; g.pos.addScaledVector(g.vel, dt);
  const w = g.spin.length(); if (w > 0.01) { centre(g, a1); aq.setFromAxisAngle(a2.copy(g.spin).divideScalar(w), w * dt); g.quat.premultiply(aq).normalize(); a2.subVectors(g.pos, centre(g, a3)); g.pos.copy(a1).add(a2); }   // (about its middle)
  // walls and counters: stopped dead
  centre(g, a1);
  for (const b of C.world.boxesNear(a1.x, a1.z)) {
    if (a1.x < b.min.x - T.r1 || a1.x > b.max.x + T.r1 || a1.z < b.min.z - T.r1 || a1.z > b.max.z + T.r1 || a1.y < b.min.y || a1.y > b.max.y - 0.015) continue;
    const s = g.vel.length(); if (s > 2.4) { smash(g); return; }
    const e = [a1.x - b.min.x + T.r1, b.max.x + T.r1 - a1.x, a1.z - b.min.z + T.r1, b.max.z + T.r1 - a1.z], k = e.indexOf(Math.min(...e)); if (k < 2) { g.pos.x += k ? e[1] : -e[0]; g.vel.x *= -0.2; } else { g.pos.z += k === 3 ? e[3] : -e[2]; g.vel.z *= -0.2; }
  }
  // how low does it hang, and what's there
  a2.set(0, 1, 0).applyQuaternion(g.quat); const tilt = Math.sqrt(Math.max(0, 1 - a2.y * a2.y)), low = Math.min(g.pos.y - T.r0 * tilt, g.pos.y + a2.y * T.h - T.r1 * tilt), f = under(a3.set(a1.x, low + 0.05, a1.z), 0.03);
  if (low > f) return;
  const hit = -g.vel.y, soft = C.softAt?.(a1) ?? false;
  if (hit > (soft ? 6 : a2.y > 0.95 ? 2.6 : 1.9)) { smash(g); return; }
  g.pos.y += f - low;
  if (hit > 0.25) C.sound?.('clink', a1, clamp(hit / 2, 0.15, 1));
  g.vel.y = hit > 0.5 ? hit * 0.15 : 0; const fr = Math.exp(-dt * 9); g.vel.x *= fr; g.vel.z *= fr;
  if (a2.y > 0.88) { aq.setFromUnitVectors(a2, UP); g.spin.multiplyScalar(0.5); g.quat.slerp(aq.multiply(g.quat), Math.min(1, dt * 14)); if (a2.y > 0.999 && Math.hypot(g.vel.x, g.vel.z) < 0.04) { g.mode = 'rest'; g.quat.copy(aq2.setFromUnitVectors(a2, UP).multiply(g.quat)); g.vel.set(0, 0, 0); g.pos.y = f; } }
  else {   // over it goes, and lies there
    a3.set(a2.x, 0, a2.z); if (a3.lengthSq() < 1e-4) a3.set(1, 0, 0); a3.normalize(); aq.setFromUnitVectors(a2, a3); g.spin.multiplyScalar(Math.exp(-dt * 6)); g.quat.slerp(aq.multiply(g.quat), Math.min(1, dt * 9));
    if (Math.abs(a2.y) < 0.03 && g.vel.lengthSq() < 0.003 && g.fill <= 0.01) { g.mode = 'rest'; g.vel.set(0, 0, 0); }
  }
}

// ---------------------------------------------------------------- every frame
export const stat = { near: 0, n: 0, ms: 0 };
export function tick(dt, head) {
  if (!root) return; const t0 = performance.now(); now += dt; dt = Math.min(dt, 0.05); if (dt <= 0) dt = 0.001;
  let n = 0, ln = 0, ic = 0; stat.near = 0;
  for (let i = glasses.length - 1; i >= 0; i--) if (glasses[i].mode === 'free') freeTick(glasses[i], dt);
  for (const g of glasses) {
    if (n >= MAX) break; const T = GLASS[g.type], dx = g.pos.x - head.x, dy = g.pos.y - head.y, dz = g.pos.z - head.z, d2 = dx * dx + dy * dy + dz * dz;
    // close to, the real thing; further off a level surface will do
    g.far = !(g.mode === 'player' || g.mode === 'free' || g.mode === 'bottle' || d2 < 20 && (g.awake || g.rip > 0.0002));
    if (!g.far) { slosh(g, dt); level(g, dt); stat.near++; }
    else { aq.copy(g.quat).invert(); g.n.set(0, 1, 0).applyQuaternion(aq); g.D = BASE * g.n.y + (T.h - BASE) * g.fill * g.n.y; g.prev.copy(g.pos); g.vel.set(0, 0, 0); g.fresh = 2; g.sx = g.sz = g.vx = g.vz = 0; if (d2 < 20) g.rip = Math.max(0, g.rip - dt * 0.002); }
    if (g.gone || !g.seen || d2 > 700) continue;
    if (g.squash) continue;
    am.compose(g.pos, g.quat, ONE); am.toArray(R.gM.array, n * 16);
    let k = n * 4; const D = R.gD.array; D[k] = T.r0; D[k + 1] = T.r1; D[k + 2] = T.h; D[k + 3] = 1; n++;
    if (g.ghost && n < MAX) { const w = g.ghost; am.elements[12] += w.x; am.elements[13] += w.y; am.elements[14] += w.z; am.toArray(R.gM.array, n * 16); k = n * 4; D[k] = T.r0; D[k + 1] = T.r1; D[k + 2] = T.h; D[k + 3] = w.a; n++; }   // (seeing double)
    if (g.fill > 0.003) { put(ln++, g, T, g.D, -9, g.col, g.alpha, g.glow > 0 ? -1 - g.glow : -1); if (g.foam > 0.002) put(ln++, g, T, g.D + g.foam * Math.max(0.2, g.n.y), g.D - 0.0004, FOAM, 0.97, g.id % 17); }
    // ice, riding in the top of it
    if (g.ice && d2 < 60) for (let j = 0; j < g.ice && ic < NICE; j++) {
      const s = 0.0185 + 0.002 * (j % 2), rr = T.r0 * 0.38, a = g.icePh + j * 2.3 + (g.far ? 0 : g.sx * 2), y = clamp((g.D) / Math.max(0.2, g.n.y) - s * 0.28 - (j === 2 ? s * 0.95 : 0), BASE + s * 0.5, T.h - s * 0.4);
      a1.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); a1.y = clamp(y - (g.n.x * a1.x + g.n.z * a1.z) / Math.max(0.25, g.n.y) * (j === 2 ? 0.3 : 1), BASE + s * 0.45, T.h - s * 0.4); a1.applyQuaternion(g.quat).add(g.pos);
      aq.set(0, 0, 0, 1).setFromAxisAngle(a2.set(0.3 + j, 1, 0.4 - j * 0.5).normalize(), a * 1.7); aq2.setFromUnitVectors(UP, a2.copy(g.n)); aq.premultiply(aq2).premultiply(g.quat);
      am.compose(a1, aq, a3.setScalar(s)); R.ice.setMatrixAt(ic++, am);
    }
  }
  R.glass.count = n; R.glass.visible = n > 0; R.liq.count = ln; R.liq.visible = ln > 0; R.ice.count = ic; R.ice.visible = ic > 0;
  if (n) R.gM.needsUpdate = R.gD.needsUpdate = true; if (ln) R.lM.needsUpdate = R.lD.needsUpdate = R.lP.needsUpdate = R.lL.needsUpdate = R.lC.needsUpdate = true; if (ic) R.ice.instanceMatrix.needsUpdate = true;
  dropsTick(dt); SK.tick(dt); puddlesDraw(dt); shardsTick(dt); stat.n = n; stat.ms = performance.now() - t0;
}
const FOAM = new THREE.Color(0xf4ead2);
function put(i, g, T, D, lo, col, a, kind) {
  am.toArray(R.lM.array, i * 16); const k = i * 4, A = R.lD.array, B = R.lP.array, L = R.lL.array, K = R.lC.array;
  A[k] = T.r0 - WALL - 0.0003; A[k + 1] = T.r1 - WALL - 0.0003; A[k + 2] = T.h; A[k + 3] = BASE + 0.0002;
  B[k] = g.n.x; B[k + 1] = g.n.y; B[k + 2] = g.n.z; B[k + 3] = D; L[k] = lo; L[k + 1] = g.rip; L[k + 2] = g.ph; L[k + 3] = kind; K[k] = col.r; K[k + 1] = col.g; K[k + 2] = col.b; K[k + 3] = a;
}
export const _d = { R, drops, puds, shards, pools: SK._p, fillAt, planeFor };
export const upright = g => { a2.set(0, 1, 0).applyQuaternion(g.quat); g.quat.premultiply(aq.setFromUnitVectors(a2, UP)); };
