// Muzzle flashes, gun smoke and ejected brass, for every shot (yours and everyone else's).
//  - The flash: a few crossed additive quads with flame textures drawn on canvas here (a star
//    of petals from the front, a plume from the side; a wide conical bloom for shotguns; side
//    jets for guns with a brake; the cylinder gap spitting on revolvers). Lives two frames
//    (about 30-40 ms) with a random roll and size, the second frame bigger and cooler.
//  - One point light, made once and moved to the latest shot, pops for those two frames and
//    lights the walls and your hand. (Made at load so shaders never have to be rebuilt.)
//  - Smoke: soft wisps that drift out of the muzzle, rise and fade; the barrel keeps smoking
//    for a moment after. Sparks from the ejection port. All camera-facing quads in two
//    instanced meshes (one draw call each), from a fixed pool.
//  - Brass (and red shotgun hulls) thrown out of the ejection port, bouncing on the floor;
//    the first bounce makes the tinkle (sfx.brass), so you hear it where it lands.
// Updates itself from scene.onBeforeRender (no frame hook needed in main.js). o.camera: the
// game's camera, so other views (mirrors, CCTV) don't age the flash twice in one frame.
import * as THREE from '../vendor/three.module.js';

const TAU = Math.PI * 2, rand = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();

// ---------------------------------------------------------------- textures (drawn once)
function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const flame = (g, x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const HOT = [[0, 'rgba(255,252,240,1)'], [0.25, 'rgba(255,226,150,0.95)'], [0.6, 'rgba(255,150,50,0.55)'], [1, 'rgba(210,70,10,0)']];
const WARM = [[0, 'rgba(255,214,120,0.85)'], [0.5, 'rgba(255,130,40,0.4)'], [1, 'rgba(190,50,10,0)']];
// the flash seen from the front: petals of burning gas round a white-hot core
function starTex(petals, seed) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return tex(128, 128, (g, S) => {
    const c = S / 2; g.globalCompositeOperation = 'lighter';
    const a0 = r() * TAU;
    for (let i = 0; i < petals; i++) {
      const a = a0 + i / petals * TAU + (r() - 0.5) * 0.35, L = c * (0.6 + r() * 0.4), w = 0.16 + r() * 0.12;
      for (let k = 0; k < 2; k++) {   // each petal twice: a hot narrow one in a wider, cooler one
        const LL = L * (k ? 0.7 : 1), ww = w * (k ? 0.55 : 1);
        g.beginPath(); g.moveTo(c, c);
        g.quadraticCurveTo(c + Math.cos(a - ww) * LL * 0.45, c + Math.sin(a - ww) * LL * 0.45, c + Math.cos(a) * LL, c + Math.sin(a) * LL);
        g.quadraticCurveTo(c + Math.cos(a + ww) * LL * 0.45, c + Math.sin(a + ww) * LL * 0.45, c, c);
        const gr = g.createRadialGradient(c, c, 0, c, c, LL);
        for (const [o, col] of (k ? HOT : WARM)) gr.addColorStop(o, col);
        g.fillStyle = gr; g.fill();
      }
    }
    for (let i = 0; i < 14; i++) {   // ragged sparks of flame between the petals
      const a = r() * TAU, d = c * (0.2 + r() * 0.45);
      flame(g, c + Math.cos(a) * d, c + Math.sin(a) * d, c * (0.05 + r() * 0.08), WARM);
    }
    flame(g, c, c, c * 0.42, HOT); flame(g, c, c, c * 0.18, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,240,200,0)']]);
  });
}
// the flash from the side: a jet from the muzzle (bottom) with a bright Mach disc in it
function plumeTex(seed, wide = false) {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return tex(64, 128, (g, W, H) => {
    g.globalCompositeOperation = 'lighter';
    const cx = W / 2, n = wide ? 26 : 20;
    for (let i = 0; i < n; i++) {   // blobs of flame up the jet, widest a third of the way, ragged
      const u = i / n, y = H * (1 - u * 0.95), spread = (wide ? 0.42 : 0.26) * W * Math.sin(Math.PI * Math.min(1, u * 1.35 + 0.08));
      const x = cx + (r() - 0.5) * spread * 0.9, rad = W * (wide ? 0.26 : 0.17) * (1 - u * 0.6) * (0.7 + r() * 0.6);
      flame(g, x, y, rad, u < 0.45 ? HOT : WARM);
    }
    flame(g, cx, H * 0.97, W * 0.22, HOT);                                   // the muzzle itself
    const md = H * (wide ? 0.55 : 0.68); flame(g, cx, md, W * (wide ? 0.3 : 0.2), HOT);   // the Mach disc
    flame(g, cx, md, W * 0.08, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,240,210,0)']]);
  });
}
const GLOW = tex(64, 64, (g, S) => flame(g, S / 2, S / 2, S / 2, [[0, 'rgba(255,225,170,0.9)'], [0.3, 'rgba(255,160,70,0.35)'], [1, 'rgba(255,90,20,0)']]));
const SMOKE = tex(64, 64, (g, S) => {
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * TAU, d = i ? S * rand(0.06, 0.16) : 0;
    flame(g, S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * (i ? rand(0.18, 0.28) : 0.34), [[0, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]);
  }
}, false);
const SPARK = tex(16, 16, (g, S) => flame(g, S / 2, S / 2, S / 2, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]), false);
let STARS, PLUMES, CONES;
const texturesOnce = () => {
  STARS ??= [4, 5, 6, 4, 5].map((n, i) => starTex(n, 101 + i * 37));
  PLUMES ??= [0, 1, 2].map(i => plumeTex(7 + i * 131));
  CONES ??= [0, 1, 2].map(i => plumeTex(911 + i * 77, true));
};

// ---------------------------------------------------------------- how each gun flashes
// f: star (petals + plume), cone (shotgun bloom), vent (brake: small front flash, side jets),
// tube (grenade launcher: a dull puff), rocket (front + back-blast).
// s: front size (m), l: plume length, w: plume width, light: how bright the pop, smoke: how
// much smoke, cas: what's thrown out (and casAt: when), gap: revolver cylinder gap, sparks
const STYLE = {
  pistol: { f: 'star', s: 0.075, l: 0.1, w: 0.05, light: 1, smoke: 1, cas: 'brass', sparks: 2 },
  pocket: { f: 'star', s: 0.085, l: 0.09, w: 0.055, light: 1.1, smoke: 1, cas: 'brass', sparks: 3 },
  service: { f: 'star', s: 0.08, l: 0.11, w: 0.055, light: 1, smoke: 1.2, cas: 'brass', sparks: 2 },
  mpistol: { f: 'star', s: 0.07, l: 0.09, w: 0.045, light: 0.8, smoke: 0.5, cas: 'brass', sparks: 1, auto: true },
  handcannon: { f: 'vent', s: 0.08, l: 0.14, w: 0.07, light: 1.6, smoke: 1.6, cas: 'brassBig', sparks: 5 },
  revolver: { f: 'star', s: 0.1, l: 0.15, w: 0.07, light: 1.4, smoke: 1.5, gap: true, sparks: 6 },
  snub: { f: 'star', s: 0.11, l: 0.12, w: 0.08, light: 1.4, smoke: 1.4, gap: true, sparks: 8 },
  magnum: { f: 'star', s: 0.12, l: 0.18, w: 0.08, light: 1.6, smoke: 1.7, gap: true, sparks: 6 },
  smg: { f: 'star', s: 0.08, l: 0.12, w: 0.05, light: 0.8, smoke: 0.45, cas: 'brass', sparks: 1, auto: true },
  rifle: { f: 'star', s: 0.09, l: 0.2, w: 0.06, light: 1, smoke: 0.45, cas: 'brassRifle', sparks: 1, auto: true },
  sniper: { f: 'vent', s: 0.09, l: 0.22, w: 0.08, light: 1.8, smoke: 2, cas: 'brassRifle', casAt: 0.95, sparks: 3 },
  lever: { f: 'star', s: 0.1, l: 0.22, w: 0.07, light: 1.3, smoke: 1.3, cas: 'brassRifle', casAt: 0.56, up: true, sparks: 3 },
  shotgun: { f: 'cone', s: 0.2, l: 0.32, w: 0.17, light: 2, smoke: 2.4, cas: 'hull', casAt: 0.42, sparks: 12 },
  sawnoff: { f: 'cone', s: 0.25, l: 0.34, w: 0.22, light: 2.2, smoke: 2.6, sparks: 16 },
  minigun: { f: 'star', s: 0.1, l: 0.18, w: 0.07, light: 0.9, smoke: 0.3, cas: 'brassRifle', down: true, sparks: 1, auto: true },
  launcher: { f: 'tube', s: 0.12, l: 0.1, w: 0.1, light: 0.7, smoke: 3 },
  rocket: { f: 'rocket', s: 0.22, l: 0.4, w: 0.2, light: 3, smoke: 6 },
};
const ALIAS = { compact: 'pocket', hunter: 'magnum', bullpup: 'rifle' };
const FLASH_K = 1.45;   // (all flashes: a touch bigger than life, so a flash reads in the headset)
// where the ejection port is, as a share of the way from the grip (0) to the muzzle (1)
const PORT = { pistol: 0.33, service: 0.33, compact: 0.33, handcannon: 0.33, mpistol: 0.33, smg: 0.26, rifle: 0.08, bullpup: -0.3, sniper: 0.1, lever: 0.15, shotgun: 0.2, minigun: 0 };
// what a case looks like: [radius, length, colour]
const CASES = { brass: [0.0048, 0.019], brassBig: [0.0068, 0.033], brassRifle: [0.0048, 0.045], hull: [0.0105, 0.07] };

// ---------------------------------------------------------------- billboards (smoke, sparks)
const BB_VERT = `
attribute vec3 iPos; attribute vec4 iSRA; attribute vec3 iCol;
varying vec2 vUv; varying float vA; varying vec3 vCol;
void main() {
  vUv = uv; vA = iSRA.z; vCol = iCol;
  float c = cos(iSRA.y), s = sin(iSRA.y);
  vec2 p = mat2(c, s, -s, c) * position.xy * iSRA.x;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  mv.xy += p;
  gl_Position = projectionMatrix * mv;
}`;
const BB_FRAG = `
uniform sampler2D map; varying vec2 vUv; varying float vA; varying vec3 vCol;
void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(vCol * t.rgb, t.a * vA); }`;
class Billboards {
  constructor(scene, n, map, additive) {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.getAttribute('position')); g.setAttribute('uv', base.getAttribute('uv'));
    this.pos = new Float32Array(n * 3); this.sra = new Float32Array(n * 4); this.col = new Float32Array(n * 3);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSra = new THREE.InstancedBufferAttribute(this.sra, 4).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iSRA', this.aSra); g.setAttribute('iCol', this.aCol); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: map } }, vertexShader: BB_VERT, fragmentShader: BB_FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
    this.mesh.name = additive ? 'muzzle:sparks' : 'muzzle:smoke';
    scene.add(this.mesh);
    this.n = n; this.list = [];   // live particles
    this.g = g;
  }
  add(p) {
    if (this.list.length >= this.n) this.list.shift();   // the oldest goes
    this.list.push(p);
  }
  update(dt, shade) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.age += dt;
      if (p.age >= p.life) { L.splice(i, 1); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vz *= k; p.vy += p.lift * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
    }
    let n = 0;
    for (const p of L) {
      const u = p.age / p.life, e = 1 - (1 - u) ** 2.2;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.sra[n * 4] = p.s0 + (p.s1 - p.s0) * e; this.sra[n * 4 + 1] = p.rot;
      this.sra[n * 4 + 2] = p.a * Math.min(1, p.age / p.fadeIn) * (1 - u) ** p.fade;
      if (p.hot) { const h = 1 - u; this.col[n * 3] = 1; this.col[n * 3 + 1] = 0.45 + 0.5 * h; this.col[n * 3 + 2] = 0.1 + 0.4 * h * h; }
      else { const c = shade * p.tone; this.col[n * 3] = c; this.col[n * 3 + 1] = c * 0.98; this.col[n * 3 + 2] = c * 0.95; }
      n++;
    }
    this.g.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.aPos.needsUpdate = this.aSra.needsUpdate = this.aCol.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- the effects
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const NEG_Z = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0);
export class Muzzle {
  // o: { world (for the floor under the brass), sfx (brass sounds), camera }
  constructor(scene, o = {}) {
    texturesOnce();
    this.scene = scene; this.o = o;
    // the one light: always there (intensity 0 at rest) so no shader ever has to change
    this.light = new THREE.PointLight(0xffb066, 0, 7, 2); this.light.position.set(0, -60, 0); scene.add(this.light);
    this.pop = 0; this.popI = 0;   // (frames since the last shot's pop, and how bright it was)
    this.rigs = []; this.free = [];
    for (let i = 0; i < 6; i++) this.free.push(this.makeRig());
    this.smoke = new Billboards(scene, 72, SMOKE, false);
    this.sparks = new Billboards(scene, 48, SPARK, true);
    // brass: one instanced mesh per kind of case
    this.cases = {};
    const brassMat = new THREE.MeshLambertMaterial({ color: 0xc79a3e, emissive: 0x2a1c06 }), hullMat = new THREE.MeshLambertMaterial({ color: 0xa3221c, emissive: 0x1a0503 });
    for (const [k, [r, l]] of Object.entries(CASES)) {
      const n = k === 'hull' ? 10 : 24, m = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, l, 7).rotateX(Math.PI / 2), k === 'hull' ? hullMat : brassMat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.name = 'muzzle:' + k;
      scene.add(m); this.cases[k] = { mesh: m, list: [], n };
    }
    this.pending = [];   // brass waiting for the pump/bolt/lever, barrels still smoking
    this.last = this.lastMain = performance.now(); this.hemi = null;
    // ticks with the game's own view (the headset's eyes, or the flat camera); a mirror or a
    // CCTV camera drawing the scene again doesn't count, unless nothing else is drawing it
    const prev = scene.onBeforeRender;
    scene.onBeforeRender = (...a) => {
      prev?.apply(scene, a);
      // (send every flash texture to the GPU on the first frame, not on a gun's first shot)
      if (!this.sent && a[0]?.initTexture) { this.sent = true; texturesOnce(); for (const t of [GLOW, SMOKE, SPARK, ...STARS, ...PLUMES, ...CONES]) a[0].initTexture(t); }
      const cam = a[2], now = performance.now(), main = !this.o.camera || cam === this.o.camera || cam?.isArrayCamera;
      if (main) this.lastMain = now; else if (now - this.lastMain < 150) return;
      try { this.tick(); } catch (e) { console.error(e); }
    };
  }
  makeRig() {
    const mat = (map, add = true) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
    const quad = new THREE.PlaneGeometry(1, 1), jet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2);   // (jet: from the origin along -Z)
    const r = { g: new THREE.Group(), age: 0, frames: 0 };
    r.g.name = 'muzzle:flash';
    r.front = new THREE.Mesh(quad, mat(STARS[0]));
    r.jets = [0, 1, 2].map(i => { const m = new THREE.Mesh(jet, mat(PLUMES[0])); m.rotation.z = i * Math.PI / 3; return m; });   // three planes round the bore
    r.vents = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(jet, mat(PLUMES[0])); return m; });
    r.gap = new THREE.Mesh(quad, mat(STARS[1]));
    r.glow = new THREE.Mesh(quad, mat(GLOW));
    for (const m of [r.front, ...r.jets, ...r.vents, r.gap, r.glow]) { m.frustumCulled = false; m.renderOrder = 4; r.g.add(m); }
    r.all = [r.front, ...r.jets, ...r.vents, r.gap, r.glow];
    return r;
  }
  styleOf(kind) { return STYLE[kind] ?? STYLE[ALIAS[kind]] ?? null; }
  // a gun fired: t = the tool (t.muzzle, t.def), kind = its sound
  shot(t, kind) {
    const st = this.styleOf(kind);
    if (!st || !t?.muzzle) return;
    if (t.flash) t.flash.visible = false;   // (the old flash ball)
    t.mesh.updateMatrixWorld(true);
    const mw = t.muzzle.matrixWorld;
    const pos = V().setFromMatrixPosition(mw), fwd = NEG_Z.clone().transformDirection(mw);
    this.flash(st, t.muzzle, pos, fwd, t.def?.muzzle);
    if (st.f === 'rocket') {   // the back-blast out of the rear of the tube
      const back = V().set(0, t.def.muzzle[1], 0.06).applyMatrix4(t.mesh.matrixWorld);
      this.flash({ f: 'cone', s: 0.2, l: 0.45, w: 0.3, light: 0 }, null, back, fwd.clone().negate());
      this.puffs(back, fwd.clone().negate(), 7, 1.6);
    }
    this.puffs(pos, fwd, st.smoke, 1);
    this.sparkle(pos, fwd, st.sparks ?? 0, 7, 0.06);
    if (st.cas) {
      const f = PORT[t.kind] ?? PORT[kind] ?? 0.25, m = t.def.muzzle;
      this.pending.push({ at: st.casAt ?? 0, t, port: [0.016, m[1] - 0.004, m[2] * f], cas: st.cas, up: st.up, down: st.down, sparks: st.casAt ? 0 : 2 });
    }
    if (!st.auto || Math.random() < 0.35) this.pending.push({ at: 0.12, t, smoking: 0.5 + st.smoke * 0.2, every: 0.09, k: 0 });
  }
  // a shot with no gun to hang it on (an old-style gunman, another player): at pos, towards to
  at(pos, to, kind) {
    const st = this.styleOf(kind);
    if (!st || !pos) return;
    const fwd = to ? V().subVectors(to, pos).normalize() : V().set(0, 0, -1);
    this.flash(st, null, V().copy(pos), fwd);
    this.puffs(pos, fwd, st.smoke, 1);
    if (st.cas) { const right = V().crossVectors(fwd, UP).normalize(); this.eject(V().copy(pos).addScaledVector(fwd, -0.12), right, fwd, st.cas, st); }
  }
  flash(st, parent, pos, fwd, mz) {
    const r = this.free.pop() ?? this.rigs.shift();
    if (!r) return;
    if (r.g.parent) r.g.parent.remove(r.g);
    this.rigs.push(r);
    r.age = 0; r.frames = 0; r.st = st;
    if (parent) { parent.add(r.g); r.g.position.set(0, 0, 0); r.g.quaternion.identity(); }
    else { this.scene.add(r.g); r.g.position.copy(pos); r.g.quaternion.setFromUnitVectors(NEG_Z, fwd); }
    r.g.rotateZ(Math.random() * TAU);   // a random roll every shot
    r.g.scale.setScalar(rand(0.8, 1.2) * FLASH_K);
    for (const m of r.all) { m.visible = false; m.material.opacity = rand(0.85, 1); m.material.color.setRGB(1.25, 1.1, 0.95); m.scale.set(1, 1, 1); m.position.set(0, 0, 0); }
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const len = st.l * rand(0.75, 1.25), wid = st.w * rand(0.85, 1.15);
    const jetTex = st.f === 'cone' ? CONES : PLUMES;
    if (st.f !== 'tube') {
      r.front.visible = true; r.front.material.map = pick(STARS); r.front.scale.setScalar(st.s * (st.f === 'vent' ? 0.7 : 1)); r.front.position.z = -0.004;
      for (const j of r.jets) { j.visible = true; j.material.map = pick(jetTex); j.scale.set(wid, 1, len * (st.f === 'vent' ? 0.6 : 1)); }   // (x: width, z: length along the bore)
    }
    if (st.f === 'vent') {   // the brake throws the gas out sideways (a little back)
      const y = 0, z = -0.015;
      r.vents.forEach((v, i) => {
        v.visible = true; v.material.map = pick(PLUMES);
        const side = i < 2 ? 1 : -1;
        v.position.set(0, y, z); v.rotation.set(0, side * (Math.PI / 2 + 0.25), i % 2 ? Math.PI / 2 : 0, 'YXZ');   // (two crossed planes each side)
        v.scale.set(st.w * 0.9, 1, st.l * rand(0.55, 0.8));
      });
    }
    if (st.gap && mz) { r.gap.visible = true; r.gap.material.map = pick(STARS); r.gap.position.z = -mz[2] * 0.7; r.gap.scale.setScalar(0.07 * rand(0.8, 1.2)); }
    r.glow.visible = true; r.glow.position.z = -len * 0.25; r.glow.scale.setScalar(st.s * (st.f === 'tube' ? 2.2 : 3));
    r.glow.material.opacity = st.f === 'tube' ? 0.5 : 0.55;
    r.g.updateMatrixWorld(true);
    // the light pops at the muzzle
    // (a little ahead of the muzzle, so it lights the room and the hand without burning the hand out)
    if (st.light) { this.light.position.copy(pos).addScaledVector(fwd, 0.35); this.pop = 0; this.popI = 1.6 * st.light * rand(0.85, 1.15); this.light.intensity = this.popI; }
  }
  puffs(pos, fwd, amount, big) {
    let n = Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const sp = rand(0.4, 1.4) * (big > 1 ? 1.8 : 1);
      this.smoke.add({ x: pos.x + fwd.x * 0.03, y: pos.y + fwd.y * 0.03, z: pos.z + fwd.z * 0.03,
        vx: fwd.x * sp + rand(-0.12, 0.12), vy: fwd.y * sp + rand(-0.05, 0.12), vz: fwd.z * sp + rand(-0.12, 0.12),
        drag: 3.2, lift: 0.1, age: 0, life: rand(1.2, 2.2) * (big > 1 ? 1.6 : 1), s0: 0.03 * big, s1: rand(0.18, 0.32) * big * (amount > 2 ? 1.4 : 1),
        a: rand(0.18, 0.3), fadeIn: 0.06, fade: 1.4, rot: Math.random() * TAU, spin: rand(-0.7, 0.7), tone: rand(0.85, 1.1) });
    }
  }
  sparkle(pos, dir, n, speed, spread) {
    for (let i = 0; i < n; i++) {
      const sp = speed * rand(0.5, 1.2);
      this.sparks.add({ x: pos.x, y: pos.y, z: pos.z, vx: (dir.x + rand(-1, 1) * spread * 4) * sp, vy: (dir.y + rand(-1, 1) * spread * 4) * sp, vz: (dir.z + rand(-1, 1) * spread * 4) * sp,
        drag: 2.5, lift: -3, age: 0, life: rand(0.05, 0.14), s0: rand(0.006, 0.012), s1: 0.004, a: 1, fadeIn: 0.001, fade: 1, rot: 0, spin: 0, hot: true });
    }
  }
  // a case out of the port: right, up and a little back (lever guns throw it up, the minigun down)
  eject(p, right, fwd, cas, st) {
    const C = this.cases[cas] ?? this.cases.brass;
    if (C.list.length >= C.n) C.list.shift();
    const up = V().crossVectors(right, fwd).normalize();
    const v = V().addScaledVector(right, st.down ? rand(0.2, 0.6) : st.up ? rand(0.2, 0.7) : rand(1.6, 2.8))
      .addScaledVector(up, st.down ? -rand(1, 2) : st.up ? rand(2, 3) : rand(0.8, 1.8)).addScaledVector(fwd, -rand(0, 0.5));
    C.list.push({ p: V().copy(p), v, rot: new THREE.Euler(Math.random() * TAU, Math.random() * TAU, 0), w: V().set(rand(-25, 25), rand(-25, 25), rand(-10, 10)), life: 8, rest: false, landed: false, cas });
  }
  floorAt(p) {
    let f = 0;
    for (const b of this.o.world?.boxes ?? []) if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y + 0.06 && b.max.y > f) f = b.max.y;
    return f;
  }
  tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    if (dt < 0.001) return;
    this.last = now;
    const map = globalThis.lab?.S?.map;   // (a new map: drop the old map's brass and smoke)
    if (map !== this.map) { if (this.map !== undefined) this.clear(); this.map = map; }
    // flashes: the first frame full, the second bigger and cooler, then gone
    for (let i = this.rigs.length - 1; i >= 0; i--) {
      const r = this.rigs[i]; r.age += dt; r.frames++;
      if (r.frames >= 3 || r.age > 0.05) { r.g.parent?.remove(r.g); this.rigs.splice(i, 1); this.free.push(r); continue; }
      if (r.frames === 2) {
        for (const m of r.all) { m.material.opacity *= 0.45; m.material.color.setRGB(1.3, 0.85, 0.55); }
        for (const j of r.jets) j.scale.z *= 1.25;
        r.g.scale.multiplyScalar(1.15); r.g.updateMatrixWorld(true);
      }
    }
    // the light: full for a frame, a little for the next, then off
    // (pop counts the frames drawn since the shot; the shot's own frame is the first)
    if (this.popI) { this.pop++; this.light.intensity = this.pop === 1 ? this.popI : this.pop === 2 ? this.popI * 0.3 : 0; if (this.pop > 2) this.popI = 0; }
    // things waiting: a case thrown when the action works, a barrel that keeps smoking
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const q = this.pending[i]; q.at -= dt;
      if (q.at > 0) continue;
      const t = q.t, mw = t.muzzle?.matrixWorld;
      if (!mw || !t.mesh.parent) { this.pending.splice(i, 1); continue; }
      if (q.cas) {
        const p = V().set(...q.port).applyMatrix4(t.mesh.matrixWorld);
        const fwd = NEG_Z.clone().transformDirection(t.mesh.matrixWorld), right = V().set(1, 0, 0).transformDirection(t.mesh.matrixWorld);
        this.eject(p, right, fwd, q.cas, q);
        if (q.sparks) this.sparkle(p, right, q.sparks, 1.8, 0.15);
        this.pending.splice(i, 1);
      } else {   // smoke curling off the muzzle
        const pos = V().setFromMatrixPosition(mw);
        this.smoke.add({ x: pos.x, y: pos.y + 0.01, z: pos.z, vx: rand(-0.03, 0.03), vy: rand(0.05, 0.12), vz: rand(-0.03, 0.03), drag: 1.5, lift: 0.12, age: 0, life: rand(0.8, 1.3),
          s0: 0.015, s1: rand(0.07, 0.12), a: 0.14, fadeIn: 0.1, fade: 1.2, rot: Math.random() * TAU, spin: rand(-1, 1), tone: 1 });
        q.smoking -= q.every; q.at = q.every;
        if (q.smoking <= 0) this.pending.splice(i, 1);
      }
    }
    // smoke is lit by the room: brighter in a bright map, dim in a dark one
    this.hemi ??= this.scene.children.find(o => o.isHemisphereLight) ?? false;
    const shade = Math.max(0.16, Math.min(0.62, 0.1 + 0.19 * (this.hemi ? this.hemi.intensity : 2)));
    this.smoke.update(dt, shade); this.sparks.update(dt, 1);
    // brass: falls, bounces (the first good bounce is the sound), settles, goes after a while
    for (const C of Object.values(this.cases)) {
      let n = 0;
      for (let i = C.list.length - 1; i >= 0; i--) { const b = C.list[i]; if ((b.life -= dt) <= 0) C.list.splice(i, 1); }
      for (const b of C.list) {
        if (!b.rest) {
          b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt);
          b.rot.x += b.w.x * dt; b.rot.y += b.w.y * dt; b.rot.z += b.w.z * dt;
          const fl = this.floorAt(b.p) + CASES[b.cas][0];
          if (b.p.y < fl) {
            b.p.y = fl;
            if (!b.landed && b.v.y < -0.6) { b.landed = true; this.o.sfx?.brass?.(b.p, b.cas); }
            if (b.v.y < -0.5) { b.v.y *= -0.32; b.v.x *= 0.55; b.v.z *= 0.55; b.w.multiplyScalar(0.5); }
            else { b.rest = true; b.rot.x = 0; b.rot.z = 0; }   // (lying on its side)
          }
        }
        _q.setFromEuler(b.rot); _s.setScalar(b.life < 0.5 ? b.life * 2 : 1);
        _m.compose(b.p, _q, _s); C.mesh.setMatrixAt(n++, _m);
      }
      C.mesh.count = n; C.mesh.visible = n > 0;   // (no draw call when there's none)
      if (n) C.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  // everything off (a new map)
  clear() {
    for (const r of this.rigs) { r.g.parent?.remove(r.g); this.free.push(r); }
    this.rigs.length = 0; this.pending.length = 0; this.smoke.list.length = 0; this.sparks.list.length = 0;
    for (const C of Object.values(this.cases)) C.list.length = 0;
    this.light.intensity = 0; this.popI = 0;
  }
}
