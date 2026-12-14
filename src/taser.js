// The taser. Pull the trigger and the cartridge throws two barbed probes on thin wires, one straight
// and one a little low. Both in the same body and the current goes through: a five-second cycle that
// locks every muscle (ragdoll.js tase). One probe alone does nothing much. While the wires are in them,
// pull the trigger again for another cycle. Too far (about 7.5 m) and the wires snap.
// With the cartridge spent (or none on), the trigger arcs across the electrodes on the nose instead:
// press that into someone and they lock up for as long as it's touching them.
// Reloading (reload.js 'cart') pops the cartridge off, wires and all.
let C = null;   // { THREE, scene, sfx, hitscan, dummies, pulse, onTased }
const RANGE = 7.6, CYCLE = 5;
let V3, tv, tv2, tv3;
const shots = new Map();   // tool -> { probes: [{ d, part, off, pos }], wires, cycle, stopZap, slack }
const arcs = new Map();    // tool -> arc mesh
export function init(ctx) {
  C = ctx; const { THREE } = C; V3 = THREE.Vector3; tv = new V3(); tv2 = new V3(); tv3 = new V3(); MZ[0] = new V3(); MZ[1] = new V3();
}
// the part of the body nearest a point: the probe hangs off it
function nearestPart(d, p) {
  let best = null, bd = 1e9;
  for (const k in d.p) { const q = d.p[k]; if (q.detached) continue; const e = q.pos.distanceToSquared(p); if (e < bd) { bd = e; best = k; } }
  return best;
}
function muzzles(t, out) {   // the two probe bays, top and bottom, in the world
  t.mesh.updateMatrixWorld(true);
  out[0].set(0, 0.046, -0.162).applyMatrix4(t.mesh.matrixWorld);
  out[1].set(0, 0.024, -0.162).applyMatrix4(t.mesh.matrixWorld);
  return out;
}
const MZ = [null, null];
function wireMesh() {
  const { THREE } = C, n = 14;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.Line(g, wireMesh.mat ??= new THREE.LineBasicMaterial({ color: 0xd8cfc0 }));
  m.frustumCulled = false; C.scene.add(m); return m;
}
function barbMesh() {
  const { THREE } = C;
  const m = new THREE.Mesh(barbMesh.geo ??= new THREE.ConeGeometry(0.0025, 0.012, 6).rotateX(-Math.PI / 2), barbMesh.mat ??= new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.9, roughness: 0.3 }));
  C.scene.add(m); return m;
}
// ---- the trigger, for a taser: true if it took the pull (so nothing is fired)
export function trigger(h, t, pulled) {
  const s = shots.get(t);
  if (s && s.probes[0].d && s.probes[0].d === s.probes[1].d && s.probes[0].d.alive) {   // wired into someone: another cycle
    if (pulled && s.cycle <= 0) cycle(h, t, s);
    arcOff(t);
    return true;
  }
  if ((t.ammo ?? 1) <= 0 && C.reloadOn()) {   // spent: arc across the nose for as long as it's held
    if (h.trigger) arcOn(h, t); else arcOff(t);
    return true;
  }
  arcOff(t);
  return false;
}
// ---- the probes go (called from main.js fire())
export function fire(h, t, aimQ) {
  clearShot(t);
  C.sfx.taserPop(); C.pulse(h, 0.5, 40);
  muzzles(t, MZ);
  const up = tv3.set(0, 1, 0).applyQuaternion(aimQ), fwd = new V3(0, 0, -1).applyQuaternion(aimQ);
  const s = { probes: [], hit: [], cycle: 0, stopZap: null, h };
  for (let i = 0; i < 2; i++) {
    const dir = fwd.clone(); if (i === 1) dir.addScaledVector(up, -0.07).normalize();   // the bottom probe flies a little low
    dir.x += (Math.random() - 0.5) * 0.01; dir.y += (Math.random() - 0.5) * 0.01; dir.normalize();
    const r = C.hitscan(MZ[i], dir), dist = Math.min(r.t, RANGE);
    const at = MZ[i].clone().addScaledVector(dir, dist);
    const probe = { wire: wireMesh(), barb: barbMesh(), pos: at, dir, d: null, part: null, off: new V3(), flight: 0, dist };
    if (r.kind === 'dummy' && r.t <= RANGE) { probe.d = r.dummy; probe.part = nearestPart(r.dummy, at); if (probe.part) probe.off.subVectors(at, r.dummy.p[probe.part].pos).clampLength(0, 0.08); }
    else if (r.t > RANGE) probe.loose = true;   // out of range: it drops short, dangling
    // the low barb just under someone the top one hit: it catches them lower down (hips, a leg)
    if (i === 1 && !probe.d && s.probes[0].d) {
      const d = s.probes[0].d, low = ['pelvis', 'lHip', 'rHip', 'lKnee', 'rKnee'].filter(k => d.p[k] && !d.p[k].detached);
      let best = null, bd = 0.45;
      for (const k of low) { const q = d.p[k].pos, e = tv.subVectors(q, MZ[i]); const along = e.dot(dir), off = tv2.copy(MZ[i]).addScaledVector(dir, along).distanceTo(q); if (along > 0 && along < RANGE && off < bd) { bd = off; best = k; } }
      if (best) { probe.d = d; probe.part = best; probe.loose = false; probe.off.set(0, 0, 0); probe.pos.copy(d.p[best].pos); probe.dist = probe.pos.distanceTo(MZ[i]); }
    }
    s.probes.push(probe);
  }
  shots.set(t, s);
  // both in the same body: the circuit's made
  const [a, b] = s.probes;
  if (a.d && a.d === b.d) s.pending = true;   // the current goes as soon as both barbs land
  else for (const p of s.probes) if (p.d) { p.d.stun = Math.max(p.d.stun, 0.5); p.d.aggro = true; C.onTased?.(p.d, 0); }   // one barb: it stings, that's all
}
function cycle(h, t, s) {
  const d = s.probes[0].d;
  if (!d || s.probes[1].d !== d || !d.alive) { C.sfx.dry(); return; }
  s.cycle = CYCLE; s.stopZap?.(); s.stopZap = C.sfx.zap(CYCLE, 0.55);
  C.onTased?.(d, CYCLE);
}
export function eject(t) { clearShot(t, true); }   // the cartridge came off (reload)
function clearShot(t, drop = false) {
  const s = shots.get(t); if (!s) return;
  s.stopZap?.(); shots.delete(t);
  for (const p of s.probes) {
    if (drop) { p.dropT = 2.5; p.from = null; dropped.push(p); }
    else { p.wire.removeFromParent(); p.barb.removeFromParent(); }
  }
}
const dropped = [];   // wires left trailing after the cartridge came off: they fall and go
// ---- every frame
export function tick(dt, heldBy) {
  if (!C) return;
  for (const [t, s] of shots) {
    const h = heldBy(t);
    if (!h) { clearShot(t, true); continue; }   // let go of it: the wires go with the cartridge
    muzzles(t, MZ);
    for (let i = 0; i < 2; i++) {
      const p = s.probes[i];
      p.flight = Math.min(1, p.flight + dt * 50 / Math.max(0.5, p.dist));   // ~50 m/s out of the bay
      if (p.d && p.part && !p.d.p[p.part]?.detached) p.pos.copy(p.d.p[p.part].pos).add(p.off);
      else if (p.d) { p.d = null; }   // that bit came off
      else if (p.loose || !p.d) { if (p.pos.y > 0.01 && p.flight >= 1) p.pos.y = Math.max(0.01, p.pos.y - dt * 2.5); }
      const end = tv.copy(MZ[i]).lerp(p.pos, p.flight);
      drawWire(p.wire, MZ[i], end, p.flight);
      p.barb.position.copy(end); p.barb.lookAt(tv2.copy(end).add(p.dir));
      if (MZ[i].distanceTo(p.pos) > RANGE + 0.3) { s.snap = true; }
    }
    if (s.snap) { C.sfx.dry?.(); clearShot(t, true); continue; }   // too far: the wires part
    if (s.pending && s.probes[0].flight >= 1 && s.probes[1].flight >= 1) { s.pending = false; cycle(h, t, s); }
    if (s.cycle > 0) {
      s.cycle -= dt;
      const d = s.probes[0].d;
      if (!d || s.probes[1].d !== d) { s.cycle = 0; s.stopZap?.(); }
      else { d.tase(0.15); if (Math.random() < dt * 8) C.pulse(h, 0.15, 20); }
      if (s.cycle <= 0) s.stopZap = null;
    }
  }
  for (let i = dropped.length - 1; i >= 0; i--) {   // trailing wires: down to the floor, then gone
    const p = dropped[i]; p.dropT -= dt;
    p.pos.y = Math.max(0.01, p.pos.y - dt * 3);
    const g = p.wire.geometry.attributes.position; for (let k = 0; k < g.count; k++) g.setY(k, Math.max(0.01, g.getY(k) - dt * 2)); g.needsUpdate = true;
    p.barb.position.y = Math.max(0.01, p.barb.position.y - dt * 3);
    if (p.dropT <= 0) { p.wire.removeFromParent(); p.barb.removeFromParent(); dropped.splice(i, 1); }
  }
  for (const [t, a] of arcs) arcTick(t, a, dt);
}
// a thin wire with a little sag, from the bay to the barb
function drawWire(w, a, b, k) {
  const g = w.geometry.attributes.position, n = g.count, L = a.distanceTo(b);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), sag = Math.sin(u * Math.PI) * Math.min(0.35, L * 0.05) * k;
    g.setXYZ(i, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - sag, a.z + (b.z - a.z) * u);
  }
  g.needsUpdate = true;
}
// ---- the drive-stun arc: a jagged blue spark jumping between the electrodes on the nose
function arcOn(h, t) {
  let a = arcs.get(t);
  if (!a) {
    const { THREE } = C;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    line.frustumCulled = false; C.scene.add(line);
    const glow = new THREE.PointLight(0x7fb8ff, 0, 1.2, 2); C.scene.add(glow); C.lend?.(glow);   // [gore2] (a new light in the scene would make every material be built again)
    a = { line, glow, h, stop: null, t: 0 }; arcs.set(t, a);
  }
  a.h = h;
  if (!a.stop) { a.stop = C.sfx.zap(30, 0.45); a.t = 0; }
}
function arcOff(t) { const a = arcs.get(t); if (!a) return; a.stop?.(); a.stop = null; a.line.visible = false; a.glow.intensity = 0; }
function arcTick(t, a, dt) {
  if (!a.stop) return;
  if (!a.h.trigger || a.h.held?.tool !== t) { arcOff(t); return; }
  a.t += dt;
  t.mesh.updateMatrixWorld(true);
  const side = Math.random() < 0.5 ? -1 : 1, g = a.line.geometry.attributes.position, n = g.count;
  const p0 = tv.set(side * 0.018, 0.016, -0.118).applyMatrix4(t.mesh.matrixWorld), p1 = tv2.set(side * 0.018, 0.054, -0.118).applyMatrix4(t.mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), j = i && i < n - 1 ? 0.006 : 0;
    g.setXYZ(i, p0.x + (p1.x - p0.x) * u + (Math.random() - 0.5) * j, p0.y + (p1.y - p0.y) * u + (Math.random() - 0.5) * j, p0.z + (p1.z - p0.z) * u + (Math.random() - 0.5) * j);
  }
  g.needsUpdate = true; a.line.visible = Math.random() < 0.85;
  a.glow.position.copy(p0).lerp(p1, 0.5); a.glow.intensity = 0.6 + Math.random() * 0.8;
  if (Math.random() < dt * 20) C.pulse(a.h, 0.2, 15);
  // pressed into someone: they lock up while it's on them
  const nose = tv3.set(0, 0.035, -0.125).applyMatrix4(t.mesh.matrixWorld);
  for (const d of C.dummies()) {
    if (!d.alive) continue;
    for (const k in d.p) { const q = d.p[k]; if (q.detached) continue; if (q.pos.distanceTo(nose) < (q.r ?? 0.06) + 0.04) { if (!(d.tased > 0)) C.onTased?.(d, 1); d.tase(0.35); break; } }
  }
}
export function clear() {
  for (const t of [...shots.keys()]) clearShot(t);
  for (const p of dropped) { p.wire.removeFromParent(); p.barb.removeFromParent(); } dropped.length = 0;
  for (const t of [...arcs.keys()]) arcOff(t);
}
export const _debug = { shots, arcs };   // (for the test pages)
