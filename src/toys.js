// [v71] The toys: a nail gun (it nails people to walls, floors and each other's furniture), a grapple
// hook (it pulls you up to things, or people to you), a gravity glove, and traps: bear traps, tripwire
// charges and a swinging log.
import * as THREE from '../vendor/three.module.js';
let C = null;
const V3 = THREE.Vector3, V = () => new V3(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), q0 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), UP = new V3(0, 1, 0), FWD = new V3(0, 0, -1), ZERO = new V3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const stats = { nails: 0, pinned: 0, torn: 0, hooks: 0, reeled: 0, lifted: 0, hurled: 0, snapped: 0, tripped: 0, logs: 0 };
export const pins = [], logs = [];
const nails = [];
const geo = {}, mat = {};
export function init(ctx) {
  C = ctx;
  geo.nail = new THREE.CylinderGeometry(0.0017, 0.0017, 0.07, 6).rotateX(Math.PI / 2); geo.head = new THREE.CylinderGeometry(0.0044, 0.0044, 0.0016, 10).rotateX(Math.PI / 2); geo.rope = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  mat.nail = new THREE.MeshLambertMaterial({ color: 0xb9bdc2 }); mat.rope = new THREE.MeshLambertMaterial({ color: 0x3b3a34 });
  mat.beam = new THREE.MeshBasicMaterial({ color: 0x67c8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  mat.wire = new THREE.MeshBasicMaterial({ color: 0xff2a1c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
}
// a straight run of rope (or light) from one point to another
function run(m, a, b, r) { a5.subVectors(b, a); const L = a5.length() || 1e-4; m.position.copy(a); m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, a5.divideScalar(L)); }
const line = material => { const m = new THREE.Mesh(geo.rope, material); m.frustumCulled = false; C.scene.add(m); return m; };
// ---- what's solid along a ray, and which way it faces (walls, floors, ceilings: not people)
const hitR = { t: 0, n: new V3(), box: null };
export function solid(o, d, max) {
  hitR.t = max; hitR.box = null; let ok = false; const H = C.half(), top = C.ceil();
  const face = (t, x, y, z, box = null) => { if (t > 1e-4 && t < hitR.t) { hitR.t = t; hitR.n.set(x, y, z); hitR.box = box; ok = true; } };
  if (d.x > 1e-6) face((H - o.x) / d.x, -1, 0, 0); else if (d.x < -1e-6) face((-H - o.x) / d.x, 1, 0, 0);
  if (d.z > 1e-6) face((H - o.z) / d.z, 0, 0, -1); else if (d.z < -1e-6) face((-H - o.z) / d.z, 0, 0, 1);
  if (d.y < -1e-6) face(-o.y / d.y, 0, 1, 0); else if (d.y > 1e-6 && top) face((top - o.y) / d.y, 0, -1, 0);
  for (const b of C.world.boxes) {
    if (b.walk) continue; let t0 = -1e9, t1 = 1e9, ax = -1, sg = 0;
    for (let i = 0; i < 3; i++) { const k = 'xyz'[i], D = d[k], O = o[k]; if (Math.abs(D) < 1e-7) { if (O < b.min[k] || O > b.max[k]) { t0 = 1e9; break; } continue; } let p = (b.min[k] - O) / D, q = (b.max[k] - O) / D, s = -1; if (p > q) { [p, q] = [q, p]; s = 1; } if (p > t0) { t0 = p; ax = i; sg = s; } t1 = Math.min(t1, q); }
    if (t0 <= t1 && t0 > 1e-4 && ax >= 0) face(t0, ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0, b);
  }
  return ok ? hitR : null;
}
const aim = (h, t, o, d) => { d.copy(FWD).applyQuaternion(t.aimQ); if (h.ctrl) t.muzzle.getWorldPosition(o); else o.copy(h.aimFrom); };

// ================================================================ held where they are
// A bit of somebody fixed to a spot: a nail, a trap's jaws. Pulled hard enough, it comes away.
export function pin(d, p, at, o = {}) {
  const was = pins.find(q => q.p === p); if (was) { was.str = Math.max(was.str, o.str ?? 1); return was; }
  const b = d.bones?.find(b => b.b === p || b.a === p), P = { d, p, at: at.clone(), str: o.str ?? 1, over: 0, t: 0, other: b ? (b.b === p ? b.a : b.b) : null, trap: o.trap ?? null }; P.rest = P.other ? P.other.pos.distanceTo(p.pos) : 0;
  p.pinned = true; pins.push(P); if (pins.length > 40) unpin(pins[0]); d.nailed = (d.nailed ?? 0) + 1; return P;
}
export function unpin(P, torn = false) {
  const i = pins.indexOf(P); if (i >= 0) pins.splice(i, 1); if (!P.p.gone && !C.grabbed(P.p)) P.p.pinned = false; P.d.nailed = Math.max(0, (P.d.nailed ?? 1) - 1);
  if (torn && !P.d.gone) { stats.torn++; P.d.bleeding = (P.d.bleeding ?? 0) + 0.6; a0.subVectors(P.p.pos, P.at).normalize(); C.gore.spray(P.p.pos, a0, 16, 3, 0.6); C.sfx.squish(P.p.pos); if (P.d.alive) { P.d.hp -= 8; C.say(P.d, 'hurtBad'); if (P.d.hp <= 0) P.d.die(); } }
}
function pinTick(dt) {
  for (let i = pins.length - 1; i >= 0; i--) {
    const P = pins[i], { d, p } = P; if (d.gone || p.gone) { pins.splice(i, 1); continue; }
    if (C.grabbed(p)) { P.at.copy(p.pos); if (P.over++ > 2) unpin(P, true); continue; }   // you've got hold of that very bit, and pulled it off
    p.pinned = true; p.pos.lerp(P.at, Math.min(1, dt * 14)); p.prev.copy(p.pos); P.t += dt;
    if (P.other && !P.other.detached && !P.trap) { const L = P.other.pos.distanceTo(p.pos); P.over = L > P.rest * 1.22 + 0.035 ? P.over + dt : 0; if (P.over > 0.16 * P.str) { unpin(P, true); continue; } }
    // somebody alive fights it, and one nail through a hand won't keep them for ever
    if (d.alive && !P.trap && d.nailed === 1 && !d.boss && P.t > 7 * P.str + (d.seedT ??= Math.random() * 5)) unpin(P, true); else if (d.boss && P.t > 1.2) unpin(P, true);
  }
}
// ================================================================ the nail gun
function nailMesh(at, dir, part, out) {
  const g = new THREE.Mesh(geo.nail, mat.nail), h = new THREE.Mesh(geo.head, mat.nail); h.position.z = 0.035; g.add(h);
  a0.copy(at).addScaledVector(dir, 0.035 - out); q0.setFromUnitVectors(FWD, dir);
  if (part) { const qi = part.quaternion.clone().invert(); g.position.copy(a0).sub(part.position).applyQuaternion(qi).divide(part.scale); g.quaternion.copy(qi).multiply(q0); part.add(g); } else { g.position.copy(a0); g.quaternion.copy(q0); C.scene.add(g); }
  nails.push(g); if (nails.length > 90) nails.shift().removeFromParent();
}
function fireNail(h, t) {
  aim(h, t, a1, a2); a2.x += (Math.random() - 0.5) * 0.012; a2.y += (Math.random() - 0.5) * 0.012; a2.z += (Math.random() - 0.5) * 0.012; a2.normalize(); const o = a1.clone(), dir = a2.clone();
  t.cool = 0.13; t.recoil = 0.09; C.sfx.nail(); C.pulse(h, 0.6, 35); C.fired(o, dir); stats.nails++;
  const r = C.hitscan(o, dir); if (r.t > 28 || r.kind === 'none') return; const at = o.clone().addScaledVector(dir, r.t);
  if (r.kind !== 'dummy') { nailMesh(at, dir, null, 0.02); if (r.kind === 'barrel') { if ((r.barrel.hp -= 0.5) <= 0) C.explode(r.barrel); } else if (r.kind === 'grenade') r.grenade.fuse = 0.02; else C.sfx.impact('wall', at, 0.35); return; }
  const d = r.dummy, b = r.bone, head = b?.name === 'head', part = b ? head ? d.headMesh : b.mesh : d.torsoMesh; C.credit(d); C.wake(d);
  nailMesh(at, dir, part, 0.012); C.gore.spray(at, dir.clone().negate(), 5, 2.2, 0.5); C.sfx.stab(at); d.addWound(b, at, dir, 'stab'); if (head) { d.hp -= 48; d.stun = Math.max(d.stun, 0.8); d.stagger(dir.x, dir.z, 0.7); if (d.hp <= 0 && d.alive) d.die(); else if (d.alive) C.say(d, 'hurtBad'); } else d.hit(b, 0.3, dir.clone().multiplyScalar(0.8), at, { quiet: Math.random() < 0.6 }); if (d.gone) return;   // (a nail in the skull stays in the skull: it doesn't take it off)
  // anything solid close behind them? then that's where they stay
  const w = solid(at, dir, head ? 0.32 : b ? 0.34 : 0.48); if (!w || pins.filter(p => p.d === d).length > 7) return;
  const near = (b ? head ? [d.p.head] : [b.a, b.b] : [d.p.chest, d.p.lSh, d.p.rSh, d.p.pelvis, d.p.lHip, d.p.rHip]).filter(p => p && !p.gone).sort((x, y) => x.pos.distanceToSquared(at) - y.pos.distanceToSquared(at))[0]; if (!near) return;
  const room = b && !head ? 0.05 : 0.13, go = Math.max(0, w.t - room), n = w.n.clone(); pin(d, near, a3.copy(near.pos).addScaledVector(dir, go), { str: b ? 1 : 1.8 }); stats.pinned++;
  C.trick(n.y > 0.7 ? 'NAILED TO THE FLOOR' : 'NAILED TO THE WALL', 22, d, !d.alive); if (d.alive) C.say(d, 'hurtBad');
}
// ================================================================ the grapple hook
const REACH = 26;
function fireHook(h, t) {
  if (t.hk) return; aim(h, t, a1, a2); t.cool = 0.35; t.recoil = 0.35; C.sfx.hookShot(); C.pulse(h, 0.9, 70); stats.hooks++;
  const r = C.hitscan(a1, a2), k = t.hk = { ph: 'fly', from: t.muzzle.getWorldPosition(V()), to: a1.clone().addScaledVector(a2, Math.min(r.t, REACH)), pos: V(), dir: a2.clone(), t: 0, r: r.t <= REACH ? { ...r } : null, rope: line(mat.rope), v: 0 };
  k.pos.copy(k.from); const hm = t.mesh.userData.parts?.hook; if (hm) { k.mesh = hm.clone(); k.mesh.position.set(0, 0, 0); k.pivot = new THREE.Group(); k.mesh.position.set(0, -0.036, 0.315); k.pivot.add(k.mesh); C.scene.add(k.pivot); hm.visible = false; }
}
function dropHook(t) { const k = t.hk; if (!k) return; k.rope.removeFromParent(); k.pivot?.removeFromParent(); const hm = t.mesh.userData.parts?.hook; if (hm) hm.visible = true; t.hk = null; }
function hookTick(t, dt) {
  const k = t.hk, h = t.held; if (!h || t.npc) { dropHook(t); return; } const mz = t.muzzle.getWorldPosition(a1), P = C.P, on = !!h.trigger; k.t += dt;
  if (k.ph === 'fly') {
    a2.subVectors(k.to, k.pos); const L = a2.length(), s = 55 * dt; if (L > s) k.pos.addScaledVector(a2, s / L);
    else { k.pos.copy(k.to); const r = k.r, d = r?.kind === 'dummy' ? r.dummy : null;
      if (d && !d.gone) { const b = r.bone; k.d = d; k.p = b ? b.name === 'head' ? d.p.head : b.b : d.p.chest; k.off = k.pos.clone().sub(k.p.pos); C.credit(d, 3000); C.wake(d); d.addWound(b, k.pos, k.dir, 'stab'); d.hit(b, 0.7, k.dir.clone().multiplyScalar(-1), k.pos.clone(), {}); C.gore.spray(k.pos, k.dir.clone().negate(), 14, 3, 0.6); C.sfx.stab(k.pos); C.pulse(h, 1, 90); k.ph = d.gone ? 'back' : 'body'; }
      else if (r && r.kind !== 'none' && r.kind !== 'player') { if (r.kind === 'barrel') C.explode(r.barrel); C.sfx.impact('metal', k.pos, 0.9); C.gore.sparks(k.pos, 6); C.pulse(h, 0.8, 60); k.ph = 'wall'; k.v = 0; k.top = null; a3.copy(k.pos).addScaledVector(k.dir, 0.06); for (const b of C.world.boxes) if (!b.walk && a3.x > b.min.x && a3.x < b.max.x && a3.y > b.min.y - 0.05 && a3.y < b.max.y && a3.z > b.min.z && a3.z < b.max.z) k.top = Math.max(k.top ?? 0, b.max.y); }
      else k.ph = 'back'; }
  } else if (k.ph === 'wall') {
    if (!on) k.ph = 'back';
    else { const hd = C.head(); a2.copy(k.pos).sub(a3.set(hd.x, hd.y - 0.25, hd.z)); const L = a2.length(); k.v = Math.min(11.5, k.v + 26 * dt);
      if (L > 0.85) { a2.multiplyScalar(Math.min(k.v, L * 7) / L); P.vx = a2.x; P.vz = a2.z; P.vy = a2.y + 9.8 * dt; P.onGround = false; k.last = P.y; }
      else if (k.top != null && k.top - P.y > 0.3 && k.top - k.pos.y < 1.1 && (k.top < (C.ceil() || 99) - 1.2)) { P.vy = Math.sqrt(2 * 9.8 * (k.top - P.y + 0.45)); P.vx = k.dir.x * 3.4; P.vz = k.dir.z * 3.4; P.onGround = false; k.ph = 'back'; k.over = true; }   // over the edge
      else { P.vx = P.vz = 0; P.vy = 9.8 * dt; } }   // hanging there
  } else if (k.ph === 'body') {
    const d = k.d; if (d.gone || k.p.gone) k.ph = 'back';
    else { k.pos.copy(k.p.pos).addScaledVector(k.off, 0.6); a2.subVectors(mz, d.p.chest.pos); const L = a2.length();
      if (!on || k.p.detached && L < 0.5) { k.ph = 'back'; d.bleeding = (d.bleeding ?? 0) + 0.3; C.gore.spray(k.pos, a2.normalize(), 12, 3, 0.5); C.sfx.squish(k.pos); }
      else if (L > 1.15 && !k.done) { a2.y = Math.max(a2.y, 0) + 0.25; a2.normalize(); if (!k.went) { k.went = true; if (d.alive) C.topple(d, a2.x * 2, a2.z * 2); C.say(d, 'hurtBad'); stats.reeled++; C.trick('REELED IN', 16, d); C.threw(d, 5); }
        const sp = d.boss ? 3.5 : 9.5, m = Math.min(1, dt * 12), w = C.dt(); for (const p of d.all) { if (p.pinned || p.gone || p.detached) continue; for (const c of ['x', 'y', 'z']) { const v = (p.pos[c] - p.prev[c]) / w; p.prev[c] = p.pos[c] - (v + (a2[c] * sp - v) * m) * w; } } if (d.alive) d.downT = Math.max(d.downT ?? 0, 0.8); }
      else if (!k.done) { k.done = true; for (const p of d.all) if (!p.pinned) p.prev.lerp(p.pos, 0.75); if (d.alive) C.open(d, 1.8); } }
  } else { a2.subVectors(mz, k.pos); const L = a2.length(), s = 45 * dt; if (L <= s || k.t > 6) { dropHook(t); return; } k.pos.addScaledVector(a2, s / L); }
  run(k.rope, mz, k.pos, 0.0035); if (k.pivot) { k.pivot.position.copy(k.pos); if (k.ph === 'fly' || k.ph === 'wall') k.pivot.quaternion.setFromUnitVectors(FWD, k.dir); else k.pivot.quaternion.setFromUnitVectors(FWD, a2.subVectors(k.pos, mz).normalize()); }
}
// ================================================================ the gravity glove
const psOf = g => g.kind === 'body' ? g.d.all.filter(p => !p.gone && !p.detached) : g.ps;
function findThing(o, d) {
  let best = null, bs = 0.24; const see = (pos, make, w = 1) => { a3.subVectors(pos, o); const L = a3.length(); if (L > 18 || L < 0.3) return; const al = a3.dot(d); if (al <= 0) return; const off = Math.sqrt(Math.max(0, L * L - al * al)) / al * w; if (off < bs) { bs = off; best = make; } };
  for (const e of C.dummies()) if (!e.gone && !e.heldBy) { if (e.asleep) see(e.p.chest.pos, () => ({ kind: 'body', d: e })); else for (const p of [e.p.chest, e.p.pelvis, e.p.head]) if (!p.gone && !p.detached) see(p.pos, () => ({ kind: 'body', d: e })); }
  for (const it of C.items().list) if (!it.held && it.parts) see(it.pos, () => ({ kind: 'item', it, ps: it.parts }), 0.9);
  for (const t of C.tools()) if (!t.held && !t.stuck && !t.holster && !t.npc && !t.npcHol && !t.npcHand && !t.wire && !t.sprung) see(t.a.pos, () => ({ kind: 'tool', t, ps: [t.a, t.b] }), 0.9);
  for (const b of C.barrels()) see(b.a.pos, () => ({ kind: 'barrel', ps: [b.a, b.b] }));
  const g = best?.(); if (!g) return null; a3.copy(g.kind === 'body' ? g.d.p.chest.pos : g.ps[0].pos).sub(o); const L = a3.length(), w = solid(o, a3.divideScalar(L).clone(), L); return w && w.t < L - 0.6 ? null : g;   // (not through walls)
}
function letGo(t, h, fling) {
  const g = t.gv; t.gv = null; t.beam?.removeFromParent(); t.beam = null; if (!g) return;
  const v = a4.set(0, 0, 0); if (fling && h) { if (h.ctrl) { if (h.vel.length() > 1.4) v.copy(h.vel).multiplyScalar(3.2).clampLength(0, 15); } else if (g.t > 0.3) v.copy(FWD).applyQuaternion(t.aimQ).multiplyScalar(13); }
  const w = C.dt(), sp = v.length(); if (sp > 2) { stats.hurled++; C.sfx.gravGo(); C.pulse(h, 1, 110); t.recoil = 0.3; }
  if (g.kind === 'body') { if (sp > 2) { C.credit(g.d, 3000); C.launch(g.d, v.clone(), ZERO, a3.set(0, 0.05, 0)); C.threw(g.d, sp); C.trick('HURLED', 10, g.d); } return; }
  if (sp > 2) for (const p of g.ps) p.prev.copy(p.pos).addScaledVector(v, -w); if (g.kind === 'tool' && sp > 2) C.threwTool(g.t_, v); if (g.kind === 'item') g.it.thrownAt = performance.now();
}
function gloveTick(h, t, dt) {
  t.cool -= dt; aim(h, t, a1, a2); const o = a1.clone(), dir = a2.clone(), core = t.mesh.userData.parts?.core;
  if (!t.gv && h.trigger && !h.wasTrigger && t.cool <= 0) { const g = findThing(o, dir); if (!g) { C.sfx.tick(); t.cool = 0.2; } else { t.gv = g; if (g.kind === 'tool') g.t_ = g.t; g.t = 0; g.dist = clamp((g.kind === 'body' ? g.d.p.chest.pos : g.ps[0].pos).distanceTo(o), 0.7, 18); stats.lifted++; C.sfx.gravOn(); C.pulse(h, 0.7, 80); if (g.kind === 'body') { C.wake(g.d); C.credit(g.d, 3000); if (g.d.alive) { C.topple(g.d, 0.01, 0.01); C.say(g.d, 'grabbed'); } } if (g.kind === 'item') C.items().wake?.(g.it); t.beam = line(mat.beam); } }
  const g = t.gv; if (!g) { if (core) core.scale.setScalar(1); return; }
  if (!h.trigger || (g.kind === 'body' && g.d.gone) || (g.kind === 'item' && g.it.held) || g.ps?.some(p => p.gone)) { letGo(t, h, !h.trigger); t.cool = 0.15; return; }
  g.t += dt; const body = g.kind === 'body', want = body ? 2.3 : 1.1; g.dist += (Math.min(g.dist, want) - g.dist) * Math.min(1, dt * 3.5); const ps = psOf(g), w = C.dt();
  a3.set(0, 0, 0); if (body) a3.copy(g.d.p.chest.pos).add(g.d.p.pelvis.pos).multiplyScalar(0.5); else { for (const p of ps) a3.add(p.pos); a3.divideScalar(ps.length); }
  a4.copy(o).addScaledVector(dir, g.dist).sub(a3).multiplyScalar(body ? 8 : 12).clampLength(0, 15); if (body) a4.y += Math.sin(g.t * 2.2) * 0.12; const m = Math.min(1, dt * (body ? 11 : 20));
  if (body && g.d.boss) a4.clampLength(0, 4);
  for (const p of ps) { if (p.pinned) continue; for (const c of ['x', 'y', 'z']) { const v = (p.pos[c] - p.prev[c]) / w; p.prev[c] = p.pos[c] - (v + (a4[c] + (c === 'y' ? 9.8 * dt : 0) - v) * m) * w; } }
  if (body) { if (g.d.alive) { g.d.downT = Math.max(g.d.downT ?? 0, 0.8); g.d.mineT = performance.now() + 1500; } } else if (g.kind === 'item') C.items().wake?.(g.it);
  t.muzzle.getWorldPosition(a1); run(t.beam, a1, a3, 0.012 + 0.005 * Math.sin(g.t * 31)); mat.beam.opacity = 0.26 + 0.1 * Math.sin(g.t * 23); if (core) core.scale.setScalar(1.15 + 0.12 * Math.sin(g.t * 27)); if (Math.random() < 0.3) C.pulse(h, 0.12, 20);
}
// ================================================================ traps
function bearTick(t, dt) {
  const J = t.mesh.userData.parts; t.jaw ??= 0; t.jaw += ((t.shut ? 1 : 0) - t.jaw) * Math.min(1, dt * (t.shut ? 40 : 7)); if (J?.jawA) { J.jawA.rotation.z = t.jaw * 1.42; J.jawB.rotation.z = -t.jaw * 1.42; }
  if (t.held) { if (t.sprung) { for (const P of pins.filter(P => P.trap === t)) unpin(P, true); t.sprung = null; t.a.pinned = t.b.pinned = true; } t.calm = 0; return; }
  if (t.stuck || t.holster || t.npc) return;
  if (t.sprung) { if (t.sprung.gone || !pins.some(P => P.trap === t)) { t.sprung = null; t.a.pinned = t.b.pinned = false; } else { flat(t); return; } }
  const v = t.a.pos.distanceTo(t.a.prev) / C.dt(); t.calm = v < 0.35 ? (t.calm ?? 0) + dt : 0; if (t.calm < 0.25) return; flat(t); if (t.shut) return;
  const c = a0.copy(t.a.pos).lerp(t.b.pos, 0.5);
  for (const d of C.dummies()) { if (d.gone || !d.alive || d.asleep || Math.abs(d.p.pelvis.pos.x - c.x) > 1.4 || Math.abs(d.p.pelvis.pos.z - c.z) > 1.4) continue;
    for (const s of ['l', 'r']) for (const n of ['Foot', 'Hand']) { const p = d.p[s + n]; if (!p || p.detached || p.gone || Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > 0.16 || Math.abs(p.pos.y - c.y) > 0.2) continue;
      t.shut = true; t.sprung = d; stats.snapped++; C.credit(d, 4000); C.sfx.trapSnap(c); const b = d.bone[s + (n === 'Foot' ? 'Shin' : 'Forearm')], at = c.clone(); at.y += 0.07;
      const side = V().set(1, 0, 0).applyQuaternion(t.mesh.quaternion); if (b && !b.severed) { d.addWound(b, at, side, 'cut'); d.addWound(b, at, side.clone().negate(), 'cut'); d.hit(b, 0.9, a3.set(0, -0.3, 0).clone(), at, {}); if (!b.broken && !b.severed) d.breakBone(b, 0.72, true); }
      if (!d.gone && !p.detached) { pin(d, p, a3.set(c.x, c.y + 0.03, c.z), { trap: t }); t.a.pinned = t.b.pinned = true; if (d.alive) { const f = d.p.pelvis.pos.clone().sub(d.p.pelvis.prev).divideScalar(C.dt()); C.topple(d, f.x || 0.4, f.z || 0.4); d.tooHurt = true; C.say(d, 'hurtBad'); } }
      C.gore.spray(at, UP, 22, 2.6, 0.7); C.trick('TRAPPED', 24, d, !d.alive); C.pulse(null, 0.5, 60); return; } }
}
function flat(t) { a4.subVectors(t.b.pos, t.a.pos); a4.y = 0; if (a4.lengthSq() < 1e-5) return; a4.normalize(); m0.lookAt(ZERO, a4, UP); t.mesh.quaternion.setFromRotationMatrix(m0); t.mesh.position.copy(t.a.pos); t.mesh.position.y = Math.min(t.a.pos.y, t.b.pos.y) - 0.034; }
// a charge on the wall with a wire out to the other side
function setWire(h, t) {
  aim(h, t, a1, a2); const w = solid(a1, a2, 2.6); if (!w || Math.abs(w.n.y) > 0.5) { C.note('POINT IT AT A WALL', 1.6); C.sfx.tick(); return; }
  const at = a1.clone().addScaledVector(a2, w.t).addScaledVector(w.n, 0.004), n = w.n.clone(); at.y = Math.min(at.y, C.floor(at) + 0.55); const o = at.clone().addScaledVector(n, 0.05), f = solid(o, n, 9), L = f ? f.t : 9;
  h.held = null; t.held = null; h.hasTip = false; t.a.pinned = t.b.pinned = true; t.a.pos.copy(at); t.b.pos.copy(at).addScaledVector(n, t.def.len); t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
  q0.setFromRotationMatrix(m0.lookAt(ZERO, n, UP)); t.wire = { at, n, o, end: o.clone().addScaledVector(n, L), q: q0.clone(), t: 0, m: line(mat.wire) }; C.sfx.impact('metal', at, 0.4); C.pulse(h, 0.6, 50);
}
function noWire(t) { t.wire?.m.removeFromParent(); t.wire = null; }
const segDist = (p, a, b) => { a5.subVectors(b, a); const L = a5.lengthSq(), k = clamp(a4.subVectors(p, a).dot(a5) / L, 0, 1); return a4.copy(a).addScaledVector(a5, k).distanceTo(p); };
function wireTick(t, dt) {
  const w = t.wire; if (t.held) { noWire(t); return; } w.t += dt; t.mesh.position.copy(w.at); t.mesh.quaternion.copy(w.q); t.a.pinned = t.b.pinned = true; run(w.m, w.o, w.end, 0.0022); w.m.visible = w.t > 0.7; if (w.t < 0.9) return;
  for (const d of C.dummies()) { if (d.gone || d.asleep) continue; for (const n of ['lFoot', 'rFoot', 'lKnee', 'rKnee', 'pelvis', 'chest', 'head']) { const p = d.p[n]; if (p.gone || p.detached || segDist(p.pos, w.o, w.end) > 0.13 || p.pos.distanceTo(p.prev) / C.dt() < 0.05) continue; stats.tripped++; for (const e of C.dummies()) if (e.p.chest.pos.distanceTo(w.at) < 6) C.credit(e, 2500); C.trick('TRIPPED THE WIRE', 26, d); const at = w.o.clone().addScaledVector(w.n, 0.12); noWire(t); C.removeTool(t); C.boom(at); return; } }
}
// ---- the log
function barkTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#4b3726'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) { const x = Math.random() * 128, y = Math.random() * 256, l = 18 + Math.random() * 60; g.strokeStyle = ['rgba(20,13,8,.55)', 'rgba(110,86,62,.4)', 'rgba(58,42,28,.6)'][i % 3]; g.lineWidth = 0.8 + Math.random() * 3; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 5 * Math.random() - 2, y + l * 0.3, x - 5 * Math.random() + 2, y + l * 0.6, x + 3 * Math.random(), y + l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.5); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#b08a5c'; g.fillRect(0, 0, 128, 128); for (let r = 62; r > 2; r -= 2.6 + Math.random() * 2) { g.strokeStyle = `rgba(${84 + Math.random() * 30},${56 + Math.random() * 20},30,.7)`; g.lineWidth = 1 + Math.random(); g.beginPath(); g.ellipse(64 + Math.random(), 64, r, r * (0.95 + Math.random() * 0.05), 0, 0, 7); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function hangLog(p) {
  if (!geo.log) { geo.log = new THREE.CylinderGeometry(0.17, 0.185, 1.7, 20).rotateX(Math.PI / 2); mat.bark = new THREE.MeshLambertMaterial({ map: barkTex() }); mat.ring = new THREE.MeshLambertMaterial({ map: ringTex() }); }
  const f0 = C.floor(p), top = C.ceil() ? Math.min(C.ceil(), f0 + 4.4) : f0 + 4.4, f = C.facing(); f.y = 0; f.normalize();
  const g = { at: V().set(p.x, f0, p.z), top, L: top - f0 - 1.22, dir: f.clone(), th: -1.2, w: 0, ph: 'set', t: 0, hit: new Set(), mesh: new THREE.Mesh(geo.log, [mat.bark, mat.ring, mat.ring]), ropes: [line(mat.rope), line(mat.rope)] };
  C.scene.add(g.mesh); logs.push(g); if (logs.length > 4) cutLog(logs[0]); logTick(g, 0); return g;
}
function cutLog(g) { const i = logs.indexOf(g); if (i >= 0) logs.splice(i, 1); g.mesh.removeFromParent(); for (const r of g.ropes) r.removeFromParent(); }
function logTick(g, dt) {
  g.t += dt; const { at, dir, L } = g;
  if (g.ph === 'set') { g.th = -1.2; g.w = 0; if (g.t > 0.8) for (const d of C.dummies()) { if (d.gone || !d.alive || d.asleep) continue; const x = d.p.pelvis.pos.x - at.x, z = d.p.pelvis.pos.z - at.z, al = x * dir.x + z * dir.z, sd = Math.abs(x * dir.z - z * dir.x); if (Math.abs(al - 0.2) < 0.55 && sd < 0.5 && Math.abs(d.p.pelvis.pos.y - at.y - 0.9) < 1) { g.ph = 'swing'; g.t = 0; g.hit.clear(); C.sfx.creak(at); break; } } }
  else if (g.ph === 'swing') { const n = 4; for (let i = 0; i < n; i++) { g.w += (-9.8 / L * Math.sin(g.th) - g.w * 0.16) * dt / n; g.th += g.w * dt / n; } if (g.t > 7) { g.ph = 'rise'; g.t = 0; } }
  else { g.th += (-1.2 - g.th) * Math.min(1, dt * 1.6); g.w = 0; if (g.th < -1.17) { g.ph = 'set'; g.t = 0; } }
  const s = Math.sin(g.th) * L, c = a0.set(at.x + dir.x * s, g.top - Math.cos(g.th) * L, at.z + dir.z * s); g.mesh.position.copy(c); m0.lookAt(ZERO, dir, UP); g.mesh.quaternion.setFromRotationMatrix(m0);
  for (const [i, k] of [[0, -0.55], [1, 0.55]]) run(g.ropes[i], a1.copy(c).addScaledVector(dir, k), a2.set(at.x + dir.x * k, g.top, at.z + dir.z * k), 0.011);
  const v = g.w * L; if (g.ph !== 'swing' || Math.abs(v) < 1.3) return; const D = a3.copy(dir).multiplyScalar(Math.sign(v)).clone(), e0 = c.clone().addScaledVector(dir, -0.85), e1 = c.clone().addScaledVector(dir, 0.85);
  for (const d of C.dummies()) { if (d.gone || g.hit.has(d)) continue; let hp = null; for (const n of ['chest', 'head', 'pelvis', 'neck']) { const p = d.p[n]; if (!p.gone && !p.detached && segDist(p.pos, e0, e1) < 0.34) { hp = p; break; } } if (!hp) continue;
    g.hit.add(d); stats.logs++; C.wake(d); C.credit(d, 4000); const at2 = hp.pos.clone().addScaledVector(D, -0.12), sp = Math.min(9, Math.abs(v) * 1.55); C.strike(d, hp === d.p.head ? d.bone.head : null, at2, D, sp); if (d.alive) { d.hp -= sp * 5; if (d.hp <= 0) d.die(); } if (!d.gone) { C.launch(d, D.clone().multiplyScalar(Math.abs(v) * 1.35).setY(1.6), ZERO, a5.set(0, 0.1, 0)); C.threw(d, Math.abs(v)); } C.sfx.bash(at2); C.sfx.thud(at2); C.trick('LOGGED', 28, d, !d.alive); g.w *= 0.82; }
  const hd = C.head(); if (!g.hit.has(0) && segDist(a4.set(hd.x, hd.y - 0.35, hd.z).clone(), e0, e1) < 0.36) { g.hit.add(0); C.P.vx += D.x * 5; C.P.vz += D.z * 5; C.P.vy = Math.max(C.P.vy, 2); C.hurtMe(18); C.sfx.thud(c); }
}
// ================================================================
// main.js asks these: the trigger, and every frame a toy's in somebody's hand
// ---- the defibrillator: it stops hearts, and now and then it starts one
function shock(h, t) {
  aim(h, t, a1, a2); t.cool = 1.4; t.recoil = 0.22; const o = a1.clone(), dir = a2.clone(), max = h.ctrl ? 0.34 : 2.3; let best = null, bt = max, at = null;
  const r = C.hitscan(o, dir); if (r.kind === 'dummy' && r.t < max) { best = r.dummy; at = o.clone().addScaledVector(dir, r.t); } else for (const d of C.dummies()) if (!d.gone) { const q = d.p.chest.pos.distanceTo(o); if (q < Math.min(bt, 0.45)) { bt = q; best = d; at = d.p.chest.pos.clone(); } }
  C.sfx.defib(); C.pulse(h, 1, 130); if (!best) { C.gore.sparks(o, 6); return; } const d = best; C.credit(d, 2500); C.wake(d); C.gore.sparks(at, 8); stats.shocks = (stats.shocks ?? 0) + 1;
  for (const [n, y] of [['chest', 2.6], ['pelvis', 1.2], ['lKnee', 1.6], ['rKnee', 1.6]]) { const p = d.p[n]; if (!p.pinned && !p.gone) p.prev.y -= y * C.dt(); }
  if (d.alive) { d.tase(1.0); d.hp -= 24; if (d.hp <= 0) d.die(); C.trick(d.alive ? 'CLEAR!' : 'HEART STOPPED', d.alive ? 12 : 28, d, !d.alive); return; }
  if (Math.random() < 0.75 && C.revive(d)) { stats.revived = (stats.revived ?? 0) + 1; C.trick('BACK FROM THE DEAD', 30, d); C.say(d, 'agony'); }
}
export function fire(h, t) { if (t.kind === 'defib') shock(h, t); else if (t.kind === 'nailgun') fireNail(h, t); else if (t.kind === 'grapple') fireHook(h, t); else if (t.kind === 'tripwire') { t.cool = 0.4; setWire(h, t); } else if (t.kind === 'beartrap') { t.cool = 0.35; t.shut = !t.shut; C.sfx.impact('metal', h.pos, 0.6); C.pulse(h, 0.5, 40); } }
export function hold(h, t, dt) { if (t.kind !== 'gravglove') return false; gloveTick(h, t, dt); return true; }
export function gone(t) { dropHook(t); letGo(t, null, false); if (t.wire) noWire(t); for (const P of pins.filter(P => P.trap === t)) unpin(P); }
export function clear() { for (const P of [...pins]) unpin(P); for (const g of [...logs]) cutLog(g); for (const n of nails) n.removeFromParent(); nails.length = 0; for (const t of C.tools()) if (t.def.toy) { dropHook(t); letGo(t, null, false); noWire(t); } }
export function tick(dt) {
  if (!C) return; pinTick(dt); for (const g of logs) logTick(g, dt);
  for (const t of [...C.tools()]) { if (!t.def.toy) continue; if (t.hk) hookTick(t, dt); if (t.gv && !t.held) letGo(t, null, false); if (t.kind === 'beartrap') bearTick(t, dt); if (t.wire) wireTick(t, dt); }
}
