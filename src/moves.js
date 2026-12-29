// [v71] The moves. A weapon you throw goes in (or bounces off their skull); a body you throw takes others
// down with it; a swing met with steel is turned aside; a blow to the gun arm loses them the gun. And
// anybody rocked badly enough is OPEN for a moment (a red ring on them): whatever you do to them then
// finishes it.
import * as THREE from '../vendor/three.module.js';
let C = null;
const V = () => new THREE.Vector3(), a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
export const stats = { stuck: 0, bashed: 0, bowled: 0, parried: 0, blocked: 0, disarmed: 0, opened: 0, finished: 0 };
const flying = new Set(), bodies = new Map();
export function init(ctx) { C = ctx; }
export function reset() { flying.clear(); bodies.clear(); }

// ---- open: rocked, and yours for the taking
export function open(d, secs = 1.8) {
  if (!d.alive || d.boss || C.online() || (d.openCd ?? 0) > 0) return;
  if (!(d.open > 0)) stats.opened++; d.open = Math.max(d.open ?? 0, secs); d.stun = Math.max(d.stun, Math.min(1.4, secs * 0.7)); if (d.fight) { d.fight.phase = 'guard'; d.fight.t = 0; d.fight.combo = []; d.fight.cd = secs; }
}
// the finish: what it is depends on what you did it with
function finish(d, how, h, at, dir) {
  if (!d.alive || d.finishing) return false;
  d.finishing = true; d.open = 0; d.openCd = 3; C.credit(d); stats.finished++; const D = dir.clone(), A = at.clone();
  try {
    if (how === 'neck') { d.snapNeck(D.x > 0 ? 1 : -1); C.trick('NECK SNAP FINISH', 40, d, true); }
    else if (how === 'arm') { const b = d.bone.rUpperArm.severed || h?.held?.p?.name?.[0] === 'l' ? d.bone.lUpperArm : d.bone.rUpperArm; if (!b.severed) d.ripLimb(b); if (d.alive) { d.hp = 0; d.die(); } C.trick('ARM TORN OFF', 42, d, true); }
    else if (how === 'blade') { const low = A.y < d.p.chest.pos.y - 0.04; if (low) { d.disembowel(A); if (d.alive) { d.hp = 0; d.die(); } C.trick('OPENED UP', 44, d, true); } else { d.sever(d.bone.head); if (d.alive) d.die(); C.trick('OFF WITH THEIR HEAD', 46, d, true); } }
    else if (how === 'blunt') { d.explodeHead(); if (d.alive) d.die(); C.trick('BRAINED', 44, d, true); }
    else if (how === 'gun') { d.explodeHead(); if (d.alive) d.die(); C.trick('EXECUTED', 38, d, true); }
    else { // a fist: straight through the ribs
      if (A.y < d.p.neck.pos.y - 0.04 && !d.heartOut) { d.ripHeart(); if (d.alive) { d.hp = 0; d.die(); } C.trick('HEART PUNCH', 48, d, true); } else { d.snapNeck(D.x > 0 ? 1 : -1); if (d.alive) { d.hp = 0; d.die(); } C.trick('KNOCKED COLD, FOREVER', 40, d, true); }
    }
  } catch (e) { console.error(e); } finally { d.finishing = false; }
  C.freeze(0.13, 1, d); C.pulse(1, 160); C.spray(A, D); return true;
}
// from cool.js, before a blow is counted: does it finish them? (true: it's been dealt with)
export function blow(d, how, h, at, dir, speed) { return d.open > 0 && speed > (how === 'fist' ? 3 : 2) && finish(d, how, h, at, dir); }

// ---- a swing coming at you: is there something of yours in the way of it?
export function parry(d, wpn) {
  const head = C.head(); a0.copy(wpn ? wpn.b.pos : d.p.rHand.pos); if (a0.distanceTo(head) > 1.6) a0.copy(d.p.chest.pos).lerp(head, 0.6);
  for (const h of C.hands()) {
    const t = h.held?.type === 'tool' ? h.held.tool : null; if (!t || h.lost) continue;
    // between you and them, up where the swing is
    a1.copy(t.a.pos).lerp(t.b.pos, 0.55); a2.subVectors(a1, head); a3.subVectors(d.p.chest.pos, head); a2.y = 0; a3.y = 0; const L = a3.length() || 1, al = a2.dot(a3) / L;
    if (al < 0.12 || al > L || a1.y < head.y - 0.62) continue; const off = Math.sqrt(Math.max(0, a2.lengthSq() - al * al)); if (off > 0.38) continue;
    const v = h.vel.length(), swung = v > 1.3 || (h.jab ?? 0) > 0; a4.copy(a1);
    C.clang(a4); C.sparks(a4); C.pulseH(h, 1, 90); C.credit(d);
    a3.divideScalar(L);
    if (swung) { stats.parried++; d.atkT = 1.6; d.stagger(a3.x, a3.z, 1.6); open(d, 2.0); C.trick('PARRY', 12, d); C.freeze(0.07, 0.7, d); if (wpn && Math.random() < 0.25) disarm(d, a3, 'PARRIED IT OUT OF THEIR HAND'); return 'parry'; }
    stats.blocked++; d.stagger(a3.x, a3.z, 0.5); return 'block';
  }
  return null;
}
// ---- losing hold of it
export function disarm(d, dir, name = 'DISARMED') {
  const t = d.weapon; if (!t || d.boss) return false;
  C.dropWeapon(d); t.lostT = performance.now() + 5000; d.seekT = Math.max(d.seekT ?? 0, 2.5); d.stun = Math.max(d.stun, 0.6); a4.copy(dir).multiplyScalar(2.2); a4.y = 2.6; for (const p of [t.a, t.b]) p.prev.copy(p.pos).addScaledVector(a4, -C.dt()); t.b.prev.y -= 1.2 * C.dt();
  stats.disarmed++; C.credit(d); C.trick(name, 14, d); C.clang(t.a.pos); return true;
}
export function armHit(d, part, force, dir) { if (d.weapon && part?.name === 'rForearm' && force > 0.9 && Math.random() < Math.min(0.9, 0.35 + force * 0.2)) disarm(d, dir); }

// ---- thrown weapons
export function threwTool(t, v) { if (v.length() > 3 && !t.def.saw && !t.def.remote && !t.def.spawner) { t.fly = 1.6; t.flyAt = (t.flyAt ?? V()).copy(t.b.pos); t.flyHit = null; flying.add(t); } }
export function threwBody(d, v) { if (v > 2.4) { C.credit(d); bodies.set(d, { t: 1.4, hit: new Set([d]) }); } }

function toolTick(t, dt) {
  if ((t.fly -= dt) <= 0 || t.held || t.stuck || t.holster || t.npc) { flying.delete(t); return; }
  const h = C.dt(); a0.subVectors(t.a.pos, t.a.prev).add(a1.subVectors(t.b.pos, t.b.prev)).multiplyScalar(0.5 / h); const v = a0.length(); if (v < 2.2) { if (t.fly < 1.4) flying.delete(t); return; }
  a0.divideScalar(v); a1.copy(t.a.pos).lerp(t.b.pos, 0.5); a2.copy(a1).addScaledVector(a0, 0.12 + v * dt); const from = t.flyAt, sharp = t.def.melee && !t.def.blunt;
  for (const d of C.dummies()) {
    if (d.gone || d.asleep || t.flyHit === d || d.p.chest.pos.distanceTo(a1) > 2.2) continue;
    const r = d.raycast(from, a2) ?? d.raycast(t.a.pos, t.b.pos); if (!r) continue;
    const at = a3.copy(from).lerp(a2, r.s ?? 0).clone(), dir = a0.clone(), head = r.bone?.name === 'head'; t.flyHit = d; C.credit(d); d.aggro = d.folk ? d.aggro : true;
    if (sharp && v > 3.6) {   // in it goes, point first, and there it stays
      const wasAlive = d.alive, mesh = r.bone ? head ? d.headMesh : r.bone.mesh : d.torsoMesh;
      M.lookAt(a4.set(0, 0, 0), dir, Math.abs(dir.y) > 0.95 ? a2.set(1, 0, 0) : UP); Q.setFromRotationMatrix(M);
      C.setTool(t, at.clone().addScaledVector(dir, -t.def.len + Math.min(0.13, t.def.len * 0.4)), Q);
      d.addWound(r.bone, at, dir, 'stab'); d.stab(r.bone, dir.clone().multiplyScalar(Math.min(3, v * 0.35)));
      if (d.alive) { d.hp -= (head ? 80 : r.bone ? 10 : 48) * Math.min(1.6, t.def.dmg / 3 + 0.5); if (d.hp <= 0) d.die(); }
      if (mesh?.visible) C.stickIn(t, d, mesh); C.spray(at, dir.clone().negate()); C.stabSound(at); stats.stuck++; flying.delete(t);
      if (wasAlive) { if (!d.alive) C.trick(head ? 'BETWEEN THE EYES' : 'THROWN AND STUCK', head ? 40 : 26, d, true); else C.trick('THROWN AND STUCK', 12, d); d.stagger?.(dir.x, dir.z, 1); }
    } else {                  // a clout with the handle, a bat, somebody's gun
      const sp = Math.min(8, v * (t.def.heavy ? 1.1 : t.def.blunt ? 0.95 : 0.7)); const wasAlive = d.alive;
      C.strike(d, r.bone, at, dir, sp); if (d.alive && d.hp <= 0) d.die(); C.bash(at); stats.bashed++;
      for (const p of [t.a, t.b]) { a4.subVectors(p.pos, p.prev).multiplyScalar(-0.22); p.prev.copy(p.pos).sub(a4); }
      if (wasAlive) { C.trick('THREW IT AT THEM', 8, d, !d.alive); if (head && sp > 3.5) open(d, 1.6); }
    }
    return;
  }
  from.copy(a1);
}
function bodyTick(d, b, dt) {
  if ((b.t -= dt) <= 0 || d.gone || d.heldBy) { bodies.delete(d); return; }
  const h = C.dt(), c = d.p.chest, e = d.p.pelvis, vx = ((c.pos.x - c.prev.x) + (e.pos.x - e.prev.x)) / 2 / h, vz = ((c.pos.z - c.prev.z) + (e.pos.z - e.prev.z)) / 2 / h, v = Math.hypot(vx, vz); if (v < 1.9) return;
  for (const o of C.dummies()) {
    if (b.hit.has(o) || !o.alive || o.state !== 'stand' || o.boss || o.heldBy) continue;
    let near = 9; for (const p of [d.p.head, c, e, d.p.lKnee, d.p.rKnee]) if (!p.detached) { near = Math.min(near, Math.hypot(p.pos.x - o.p.chest.pos.x, p.pos.z - o.p.chest.pos.z) + (Math.abs(p.pos.y - o.p.pelvis.pos.y) > 0.75 ? 9 : 0)); }
    if (near > 0.5 * Math.max(1, o.s)) continue;
    b.hit.add(o); C.credit(o); C.wake(o); o.hp -= Math.min(24, v * 4) / (o.fight ? 1.5 : 1); if (o.hp <= 0) o.die(); else C.topple(o, vx * 0.8, vz * 0.8);
    C.thud(o.p.chest.pos); C.pulse(0.6, 80); stats.bowled++; C.trick('BOWLED OVER', 14 + 6 * (b.hit.size - 2), o); if (v > 3 && bodies.size < 6) bodies.set(o, { t: 0.7, hit: b.hit });
  }
}
// held and OPEN: a twist of the neck or a good pull on the arm and that's it
function gripTick() {
  for (const h of C.hands()) {
    const g = h.held?.grip, d = g?.d; if (!d || g.loose || !(d.open > 0) || !d.alive) continue; d.open = Math.max(d.open, 0.25);
    if (h.vel.length() < 1.5) continue; a0.copy(h.vel).normalize();
    if (g.kind === 'head' || g.kind === 'neck') finish(d, 'neck', h, d.p.neck.pos, a0); else if (g.arm && h.vel.length() > 1.9) finish(d, 'arm', h, h.pos, a0);
  }
}
export function tick(dt) {
  if (!C || C.online()) return;
  for (const t of flying) toolTick(t, dt); for (const [d, b] of bodies) bodyTick(d, b, dt); gripTick();
  for (const d of C.dummies()) { if (d.open > 0) { d.open -= dt; if (!d.alive) d.open = 0; else if (d.open <= 0) d.openCd = 2.5; } else if (d.openCd > 0) d.openCd -= dt; }
}
