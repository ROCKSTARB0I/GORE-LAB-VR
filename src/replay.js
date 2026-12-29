// [v71] KILL REPLAY. The last few seconds are always being written down: where every part of everyone near you was, your
// own body, what was in your hands, the blood in the air. A kill keeps its two seconds either side; KILL REPLAY (0, or the
// pause menu) stops the world and plays it back in slow motion. On the flatscreen the camera goes round it and S saves it
// as a video. In a headset it happens life size in front of you, and you walk round it.
// Nothing is simulated again: the same things are put back where they were, then everything's put back as it is now.
import * as THREE from '../vendor/three.module.js';
import { clock } from './blood.js?v=66';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, V = (x, y, z) => new V3(x, y, z), cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const STEP = 1 / 40, KEEP = 5, BEFORE = 1.9, AFTER = 1.35, W = 10, MOST = 6;
let C = null, gt = 0, lastT = -9, ring = [], pool = [], pend = null, clip = null, P = null, plate = null, told = false, shape = null;
export const stats = { kept: 0, played: 0, saved: 0 };
export const opts = { on: true };
export function init(ctx) { C = ctx; }
export const on = () => !!P;
export const has = () => !!clip || !!pend;

// ------------------------------------------------------------ writing it down
const fresh = () => pool.pop() ?? { t: 0, n: 0, o: [], g: [], m: [], p: [], k: new Float32Array(W * 256), ix: null, dn: 0, di: new Int32Array(0), dk: new Float32Array(0), gib: [], cam: new Float32Array(7), who: [], wp: [] };
const _p = V(), _q = new Q4(), _s = V(), _m = new THREE.Matrix4();
function put(f, o) {
  const i = f.n++; f.o[i] = o; f.g[i] = o.geometry ?? null; f.m[i] = o.material ?? null; f.p[i] = o.parent;
  if (f.k.length < f.n * W) { const k = new Float32Array(f.k.length * 2); k.set(f.k); f.k = k; }
  let p = o.position, q = o.quaternion, s = o.scale; if (!o.matrixAutoUpdate) { o.matrix.decompose(_p, _q, _s); p = _p; q = _q; s = _s; }
  const k = f.k, a = i * W; k[a] = p.x; k[a + 1] = p.y; k[a + 2] = p.z; k[a + 3] = q.x; k[a + 4] = q.y; k[a + 5] = q.z; k[a + 6] = q.w; k[a + 7] = s.x; k[a + 8] = s.y; k[a + 9] = s.z;
}
function tree(f, o) { if (!o.visible) return; put(f, o); for (const c of o.children) tree(f, c); }
function bloodOf(f) {
  const G = C.gore, n = G.life.length; let k = 0; if (f.di.length < n * 4) { f.di = new Int32Array(n * 4); f.dk = new Float32Array(n * 8); }
  if (G.alive > 0) for (let i = 0; i < n; i++) if (G.life[i] > 0) { const a = k * 4, b = k * 8, c = i * 3; f.di[a] = i; f.di[a + 1] = G.id[i]; f.di[a + 2] = G.link[i]; f.di[a + 3] = G.spark[i] | (G.kid[i] + 1) << 1; f.dk[b] = G.pos[c]; f.dk[b + 1] = G.pos[c + 1]; f.dk[b + 2] = G.pos[c + 2]; f.dk[b + 3] = G.vel[c]; f.dk[b + 4] = G.vel[c + 1]; f.dk[b + 5] = G.vel[c + 2]; f.dk[b + 6] = G.size[i]; f.dk[b + 7] = G.thin[i]; k++; }
  f.dn = k; f.gib.length = 0; G.gibKinds.forEach((K, j) => K.parts.forEach((g, i) => { if (g) f.gib.push([j, i, g, g.pos.x, g.pos.y, g.pos.z, g.q.x, g.q.y, g.q.z, g.q.w]); }));
}
// once a frame, while the game's running (dt: how much game time went by)
export function record(dt) {
  if (!C || !opts.on || C.online()) { if (ring.length) forget(); return; }
  const L = C.gore.floor.log ??= []; let cut = 0; while (cut < L.length && L[cut] < clock.value - KEEP) cut += 9; if (cut > 900) L.splice(0, cut);
  gt += dt; if (pend && gt >= pend.till) keep(); if (gt - lastT < STEP) return; lastT = gt;
  const f = fresh(); f.t = gt; f.ck = clock.value; f.n = 0; f.ix = null; f.who.length = f.wp.length = 0; const h = C.head(), near = [];
  for (const d of C.dummies()) { if (d.gone || !d.group?.visible) continue; const c = d.p.chest.pos, L = (c.x - h.x) ** 2 + (c.z - h.z) ** 2; if (L < 121) near.push([pend?.d === d ? -1 : d.asleep ? L + 200 : L, d]); }
  near.sort((a, b) => a[0] - b[0]); if (near.length > MOST) near.length = MOST;
  for (const [, d] of near) { tree(f, d.group); f.who.push(d); f.wp.push(d.p.chest.pos.x, d.p.chest.pos.y, d.p.chest.pos.z); }
  for (const o of C.mine()) if (o) tree(f, o);
  for (const o of C.things()) if (o?.visible) put(f, o);
  bloodOf(f); C.camera.getWorldPosition(_p); C.camera.getWorldQuaternion(_q); f.cam.set([_p.x, _p.y, _p.z, _q.x, _q.y, _q.z, _q.w]);
  f.o.length = f.g.length = f.m.length = f.p.length = f.n;
  ring.push(f); while (ring.length && ring[0].t < gt - KEEP) pool.push(ring.shift());
}
export function kill(d) {
  if (!C || !opts.on || C.online() || P) return; if (pend && gt - pend.t < 0.5) { pend.till = gt + AFTER; pend.n++; return; } if (pend) keep();
  pend = { d, t: gt, till: gt + AFTER, n: 1, boss: !!d.brain };
}
function keep() {
  const k = pend; pend = null; if (!k) return; const F = ring.filter(f => f.t >= k.t - BEFORE); if (F.length < 12) return; if (clip) for (const f of clip.F) pool.push(f);
  const st = [], L = C.gore.floor.log ?? []; for (let i = 0; i < L.length; i += 9) if (L[i] >= F[0].ck && L[i] <= F[F.length - 1].ck + 0.05) for (let j = 0; j < 9; j++) st.push(L[i + j]);
  ring = ring.filter(f => f.t < k.t - BEFORE); while (pool.length > 60) pool.pop(); clip = { F, d: k.d, t: k.t, n: k.n, boss: k.boss, st }; stats.kept++;
  if (!told || k.boss) { told = true; C.note(C.inVR() ? 'KILL REPLAY is in the pause menu' : 'Press 0 for the KILL REPLAY', 3.5); }
}
export function forget() { if (P) stop(); ring.length = 0; pend = null; clip = null; pool.length = 0; }

// ------------------------------------------------------------ playing it
const speedAt = t => { const s = t - clip.t; return s < -0.55 ? 0.75 : s < -0.25 ? 0.75 - (s + 0.55) / 0.3 * 0.6 : s < 0.45 ? 0.15 : s < 0.8 ? 0.15 + (s - 0.45) / 0.35 * 0.35 : 0.5; };
export function play() {
  if (!C || P) return false; if (pend) keep(); if (!clip) return false; const F = clip.F, live = new Map(), G = C.gore; stats.played++;
  const note = o => { if (live.has(o)) return; if (!o.matrixAutoUpdate) o.matrix.decompose(_p, _q, _s); live.set(o, { v: o.visible, g: o.geometry, m: o.material, par: o.parent, p: (o.matrixAutoUpdate ? o.position : _p).clone(), q: (o.matrixAutoUpdate ? o.quaternion : _q).clone(), s: (o.matrixAutoUpdate ? o.scale : _s).clone() }); };
  for (const f of F) { f.ix = new Map(); for (let i = 0; i < f.n; i++) { f.ix.set(f.o[i], i); note(f.o[i]); } }
  // whatever's on these people now that wasn't yet (a hole, a stump, half of them)
  for (const f of [F[0], F[F.length - 1]]) for (const d of f.who) d.group?.traverse?.(note); const head = C.selfHead();
  P = { t: F[0].t, i: 0, live, a: 0, y: 0.3, r: 1.9, hold: false, spin: 0.22, F, hit: false, head, focus: V(), gore: { life: G.life.slice(), pos: G.pos.slice(), vel: G.vel.slice(), id: G.id.slice(), link: G.link.slice(), kid: G.kid.slice(), size: G.size.slice(), spark: G.spark.slice(), thin: G.thin.slice(), alive: G.alive, sh: G.sh.map(s => s.t) }, gib: G.gibKinds.map(K => K.parts.slice()), cam: C.saveCam(), rec: null, end: 0, ck: clock.value, floor: G.floor.rewind(F[0].ck, clip.st) };
  for (const s of G.sh) s.t = 1; focusAt(clip.t, P.focus); const c = F[0].cam; P.a = Math.atan2(c[0] - P.focus.x, c[2] - P.focus.z) + 0.9; if (C.inVR()) C.stand(P.focus, P.a, 1.9); C.quiet(); C.sfx.whoosh?.(P.focus); return true;
}
function focusAt(t, out) { const F = clip.F; let f = F[0]; for (const q of F) if (q.t <= t) f = q; const i = f.who.indexOf(clip.d); if (i >= 0) return out.set(f.wp[i * 3], f.wp[i * 3 + 1], f.wp[i * 3 + 2]); return f.wp.length ? out.set(f.wp[0], f.wp[1], f.wp[2]) : out.set(f.cam[0], f.cam[1] - 0.4, f.cam[2]); }
const q0 = new Q4(), q1 = new Q4();
function show(t) {
  const F = P.F; let i = P.i; if (F[i].t > t) i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; P.i = i; const a = F[i], b = F[Math.min(i + 1, F.length - 1)], u = b === a ? 0 : cl((t - a.t) / Math.max(1e-4, b.t - a.t));
  for (const [o, L] of P.live) {
    const n = a.ix.get(o); if (n === undefined) { if (o.visible && !o.isBone) o.visible = false; continue; } o.visible = true;
    if (a.g[n] && o.geometry !== a.g[n]) o.geometry = a.g[n]; const mat = a.m[n]; if (mat && o.material !== mat) o.material = mat; if (o.pooled && o.material === C.ghost && !C.gore.shared.some(r => r.o === o)) o.material = o.userData.realM ?? o.material;
    if (o.parent !== a.p[n] && a.p[n]) a.p[n].add(o);
    const A = a.k, x = n * W, m = b.ix.get(o); let B = A, y = x; if (m !== undefined && b.p[m] === a.p[n]) { B = b.k; y = m * W; }
    let v = u; if (v && (B[y] - A[x]) ** 2 + (B[y + 1] - A[x + 1]) ** 2 + (B[y + 2] - A[x + 2]) ** 2 > 1) v = 0;   // (it was moved, it didn't fly)
    o.position.set(A[x] + (B[y] - A[x]) * v, A[x + 1] + (B[y + 1] - A[x + 1]) * v, A[x + 2] + (B[y + 2] - A[x + 2]) * v); q0.set(A[x + 3], A[x + 4], A[x + 5], A[x + 6]); q1.set(B[y + 3], B[y + 4], B[y + 5], B[y + 6]); o.quaternion.copy(q0.slerp(q1, v)); o.scale.set(A[x + 7] + (B[y + 7] - A[x + 7]) * v, A[x + 8] + (B[y + 8] - A[x + 8]) * v, A[x + 9] + (B[y + 9] - A[x + 9]) * v); if (!o.matrixAutoUpdate) { o.updateMatrix(); o.matrixWorldNeedsUpdate = true; }
  }
  // the blood that was in the air
  const G = C.gore; G.life.fill(0); const at = new Map(); for (let j = 0; j < b.dn; j++) at.set(b.di[j * 4] + ':' + b.di[j * 4 + 1], j * 8);
  for (let j = 0; j < a.dn; j++) { const e = j * 4, x = j * 8, s = a.di[e], c = s * 3, y = at.get(s + ':' + a.di[e + 1]), A = a.dk, B = y === undefined ? A : b.dk, z = y ?? x, v = y === undefined ? 0 : u; G.life[s] = 1; G.id[s] = a.di[e + 1]; G.link[s] = a.di[e + 2]; G.spark[s] = a.di[e + 3] & 1; G.kid[s] = (a.di[e + 3] >> 1) - 1; for (let k = 0; k < 3; k++) { G.pos[c + k] = A[x + k] + (B[z + k] - A[x + k]) * v; G.vel[c + k] = A[x + 3 + k]; } G.size[s] = A[x + 6]; G.thin[s] = A[x + 7]; }
  clock.value = a.ck + (b.ck - a.ck) * u; P.floor.to(clock.value); G.alive = a.dn; for (const K of G.gibKinds) K.parts.fill(null); C.scene.updateMatrixWorld(); G.sync();
  for (const K of G.gibKinds) K.mesh.count = 0; for (const [j, i2, g, x, y, z, qx, qy, qz, qw] of a.gib) { const K = G.gibKinds[j]; let px = x, py = y, pz = z; if (u) { const nb = b.gib.find(r => r[2] === g); if (nb) { px += (nb[3] - x) * u; py += (nb[4] - y) * u; pz += (nb[5] - z) * u; } } K.mesh.setMatrixAt(K.mesh.count++, _m.compose(_p.set(px, py, pz), _q.set(qx, qy, qz, qw), _s.set(g.shape[0], g.shape[1], g.shape[2]))); K.mesh.instanceMatrix.needsUpdate = true; } for (const K of G.gibKinds) K.mesh.visible = K.mesh.count > 0;
  // your own head, on your own shoulders
  const c = a.cam, e = b.cam; q0.set(c[3], c[4], c[5], c[6]).slerp(q1.set(e[3], e[4], e[5], e[6]), u); _s.set(c[0] + (e[0] - c[0]) * u, c[1] + (e[1] - c[1]) * u, c[2] + (e[2] - c[2]) * u); P.head.visible = true; P.head.position.set(0, -0.11, 0.085).applyQuaternion(q0).add(_s); P.head.quaternion.copy(q0); C.neck(P.head);
}
// how far back it can go: down the middle and either side, so a pillar never takes half the picture
const _o = V();
function clear(at, d, max) { let t = C.ray(at, d, max); for (const s of [-0.32, 0.32]) { const L = Math.hypot(d.x, d.z) || 1; t = Math.min(t, C.ray(_o.set(at.x + d.z / L * s, at.y, at.z - d.x / L * s), d, max)); } return t; }
// a frame of it, instead of the game's
export function frame(dt) {
  const F = P.F, end = F[F.length - 1].t; if (!P.hold && !(P.end > 0)) P.t += dt * speedAt(P.t);
  if (!P.hit && P.t >= clip.t - 0.02) { P.hit = true; C.sfx.slam?.(P.focus); C.sfx.squish?.(P.focus); C.sfx.splat?.(P.focus); }
  if (P.t >= end) { P.t = end; P.end += dt; if (P.end > 0.9) { if (P.rec) saved(); P.t = F[0].t; P.i = 0; P.hit = false; P.end = 0; } }
  const s = C.stick(dt); if (s) P.t = cl(P.t + s * dt * 0.8, F[0].t, end);
  show(P.t);
  if (!C.inVR()) {   // round it, a little above, never through a wall
    if (!P.hold || P.rec) P.a += P.spin * dt; focusAt(P.t, _p); P.focus.lerp(_p, 1 - Math.exp(-dt * 3)); const cy = Math.cos(P.y), dir = V(Math.sin(P.a) * cy, Math.sin(P.y), Math.cos(P.a) * cy), r = Math.max(0.7, Math.min(P.r, clear(P.focus, dir, P.r + 0.3) - 0.3)); P.rr = P.rr === undefined ? r : r < P.rr ? r : P.rr + (r - P.rr) * Math.min(1, dt * 2.5); C.aim(P.focus.clone().addScaledVector(dir, P.rr), P.focus);
  }
  panel();
}
export function look(dx, dy) { if (!P) return false; P.a -= dx * 0.006; P.y = cl(P.y + dy * 0.005, -0.12, 1.25); return true; }
export function zoom(d) { if (!P) return false; P.r = cl(P.r + d * 0.3, 1.0, 5); return true; }
export function key(k) {
  if (!P) return false; if (k === 'Digit0' || k === 'Escape' || k === 'KeyM' || k === 'grip') stop(); else if (k === 'Space' || k === 'trigger') { P.hold = !P.hold; C.sfx.tick?.(); } else if (k === 'KeyS' && !C.inVR()) save(); else if (k === 'KeyR') { P.t = P.F[0].t; P.i = 0; P.hit = false; P.end = 0; } return true;
}
export function stop() {
  const k = P; if (!k) return; if (k.rec) { k.rec.r.onstop = null; try { k.rec.r.stop(); } catch { /* it had */ } } P = null; const G = C.gore, was = new Set();
  for (const [o, L] of k.live) { if (o.geometry !== L.g) { if (o.geometry) was.add(o.geometry); o.geometry = L.g; } if (o.material !== L.m) o.material = L.m; o.visible = L.v; o.position.copy(L.p); o.quaternion.copy(L.q); o.scale.copy(L.s); if (!o.matrixAutoUpdate) { o.updateMatrix(); o.matrixWorldNeedsUpdate = true; } if (o.parent !== L.par) { if (L.par) L.par.add(o); else o.removeFromParent(); } }
  for (const g of was) g.dispose(); k.head.visible = false; const q = k.gore; for (const n of ['life', 'pos', 'vel', 'id', 'link', 'kid', 'size', 'spark', 'thin']) G[n].set(q[n]); G.alive = q.alive; G.sh.forEach((s, i) => { s.t = q.sh[i]; });
  G.gibKinds.forEach((K, j) => { K.parts = k.gib[j]; K.parts.forEach((g, i) => { if (g) K.mesh.setMatrixAt(i, _m.compose(g.pos, g.q, _s.set(g.shape[0], g.shape[1], g.shape[2]))); else K.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); }); K.mesh.instanceMatrix.needsUpdate = true; });
  k.floor.back(); clock.value = k.ck; C.loadCam(k.cam); if (plate) plate.visible = false;
}

// ------------------------------------------------------------ saving it as a video (flatscreen)
function save() {
  if (P.rec) return; const cv = C.canvas; let s, mime = ''; try { s = cv.captureStream(60); for (const m of ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']) if (MediaRecorder.isTypeSupported(m)) { mime = m; break; } const a = C.sound(); if (a) for (const t of a.stream.getAudioTracks()) s.addTrack(t);
    const r = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 14e6 }), bits = []; r.ondataavailable = e => { if (e.data.size) bits.push(e.data); }; r.onstop = () => { a?.off(); const u = URL.createObjectURL(new Blob(bits, { type: mime.split(';')[0] })), l = document.createElement('a'), d = new Date(); l.href = u; l.download = 'gore-lab-kill-' + d.toISOString().slice(0, 19).replace(/[:T]/g, '-') + (mime.includes('mp4') ? '.mp4' : '.webm'); stats.size = bits.reduce((n, b) => n + b.size, 0); stats.type = mime; C.give(l); setTimeout(() => URL.revokeObjectURL(u), 60000); stats.saved++; };
    P.rec = { r, a }; P.t = P.F[0].t; P.i = 0; P.hit = false; P.end = 0; P.hold = false; r.start(250);
  } catch (e) { console.warn('[replay] no video', e); P.rec = null; P.sad = 3; }
}
function saved() { const k = P.rec; P.rec = null; P.ok = 3; try { k.r.stop(); } catch { /* it had */ } }

// ------------------------------------------------------------ the words along the bottom (and the game's name on a saved clip)
let words = '';
function panel() {
  if (!plate) { const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.1406), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); plate.renderOrder = 999; plate.layers.set(C.eyes); plate.userData.c = c; C.camera.add(plate); }
  P.ok = (P.ok ?? 0) - 0.016; P.sad = (P.sad ?? 0) - 0.016; plate.visible = true; const vr = C.inVR(), w = P.rec ? '@' : P.ok > 0 ? 'SAVED TO YOUR DOWNLOADS' : P.sad > 0 ? "THIS BROWSER CAN'T SAVE VIDEO" : vr ? 'KILL REPLAY   ·   WALK ROUND IT   ·   TRIGGER ' + (P.hold ? 'PLAY' : 'PAUSE') + '   ·   GRIP BACK' : 'KILL REPLAY   ·   DRAG TO LOOK   ·   SPACE ' + (P.hold ? 'PLAY' : 'PAUSE') + '   ·   S SAVE VIDEO   ·   0 BACK';
  plate.position.set(0, vr ? -0.42 : -0.6, -1.2); if (P.rec) plate.position.set(0.62, -0.6, -1.2);
  if (w === words) return; words = w; const c = plate.userData.c, g = c.getContext('2d'); g.clearRect(0, 0, 1024, 96); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (w === '@') { g.font = '900 58px "Arial Black", Helvetica, Arial, sans-serif'; g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,8,10,.85)'; g.strokeText('GORE LAB VR', 512, 50); g.fillStyle = '#e2281c'; g.fillText('GORE LAB VR', 512, 50); }
  else { let px = 30; g.font = `bold ${px}px Helvetica, Arial, sans-serif`; const L = g.measureText(w).width; if (L > 940) { px = Math.floor(px * 940 / L); g.font = `bold ${px}px Helvetica, Arial, sans-serif`; } const q = g.measureText(w).width + 56; g.fillStyle = 'rgba(12,14,18,.78)'; g.beginPath(); g.roundRect(512 - q / 2, 18, q, 60, 16); g.fill(); g.fillStyle = '#f2f4f7'; g.fillText(w, 512, 49); }
  plate.material.map.needsUpdate = true;
}
