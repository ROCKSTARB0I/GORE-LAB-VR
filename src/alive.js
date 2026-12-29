// [v71] THEY'RE ALIVE. What people do with themselves, and what they do about you.
//   Left alone: they talk about their lives, chat, argue.
//   Badly hurt: they crawl for the way out, beg if you stand over them, and get up and run if you
//   give them long enough.
//   Seeing it: some run, some freeze, one gets on the phone to the police, one goes for you, and one
//   goes back for a friend and drags them out.
//   Let one go and they remember you: next time you're here, so are they.
// What they say is in lines.js, by name. A line that's been recorded is heard; one that hasn't yet is a
// subtitle over their head instead (so the subtitles go away by themselves as the recordings come in).
import * as THREE from '../vendor/three.module.js';
import { SCRIPT } from './lines.js?v=66';
let C = null;
const q0 = new THREE.Quaternion(), eu = new THREE.Euler(), v0 = new THREE.Vector3(), R = Math.random, KEY = 'goreLabKnows';
const NOT = new Set(['zombie', 'crawler', 'bomber', 'giant', 'riot', 'runner', 'butcher', 'juggernaut', 'brick']);
const A = { talkT: 4, conv: null, cops: null, copsN: 0, last: {}, until: 0, caps: [], stats: { said: 0, conv: 0, froze: 0, called: 0, helped: 0, rushed: 0, crawled: 0, begged: 0, away: 0, known: 0 } };
export const alive = A;
export function init(ctx) { C = ctx; }
const human = d => !d.mute && !d.boss && !NOT.has(d.type) && !d.skeleton;
const foe = d => !d.gaveUp && (d.aggro || (C.hostile() && !d.folk));
const al = d => d.al ??= { say: 1 + R() * 3, low: 0, mode: null, hp: d.hp, seeT: 0, see: false };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------ talking
const CAP_W = 512, CAP_H = 150;
function cap() {
  let c = A.caps.find(c => c.t <= 0); if (c) return c;
  if (A.caps.length >= 4) return null;
  const cv = document.createElement('canvas'); cv.width = CAP_W; cv.height = CAP_H;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72 * CAP_H / CAP_W), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 985; m.visible = false; m.layers.set(C.eyes); C.scene.add(m);
  c = { g: cv.getContext('2d'), tex, m, t: 0, d: null }; A.caps.push(c); return c;
}
function draw(c, text, col) {
  const g = c.g; g.clearRect(0, 0, CAP_W, CAP_H); g.font = '600 33px Roboto, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rows = []; let row = '';
  for (const w of text.split(' ')) { const t = row ? row + ' ' + w : w; if (g.measureText(t).width > 460 && row) { rows.push(row); row = w; } else row = t; }
  rows.push(row); rows.length = Math.min(3, rows.length);
  const wide = Math.max(...rows.map(r => g.measureText(r).width)) + 36, h = rows.length * 40 + 18, y0 = CAP_H - h - 4;
  g.fillStyle = 'rgba(10,12,15,0.74)'; g.beginPath(); g.roundRect((CAP_W - wide) / 2, y0, wide, h, 14); g.fill();
  g.fillStyle = col; rows.forEach((r, i) => g.fillText(r, CAP_W / 2, y0 + 30 + i * 40)); c.tex.needsUpdate = true;
}
function capsTick(dt) {
  const h = C.head(); eu.setFromQuaternion(C.quat(q0), 'YXZ'); eu.z = 0; const face = q0.setFromEuler(eu);   // square on to you, and level
  for (const c of A.caps) {
    if (c.t <= 0) { c.m.visible = false; continue; }
    c.t -= dt; const d = c.d;
    if ((!d.alive && !c.boss) || d.gone || d.headGone || !C.dummies().includes(d)) { c.t = 0; c.m.visible = false; continue; }
    if ((c.see -= dt) <= 0) { c.see = 0.3; c.on = C.sees(h, d.p.head.pos); }
    const D = d.p.head.pos.distanceTo(h), k = Math.max(0.62, Math.min(c.boss ? 5 : 2.6, D / 2.3)); c.m.visible = (c.on || c.boss) && D < (c.boss ? 40 : 13);
    c.m.position.copy(d.p.head.pos); c.m.position.y += 0.2 * d.s + 0.1 * k; c.m.scale.setScalar(k); c.m.quaternion.copy(face);
    c.m.material.opacity = Math.min(1, c.t * 5, (c.t0 - c.t) * 8);
  }
}
const canTalk = d => d.alive && human(d) && d.state !== 'out' && !d.headGone && !d.neckSnapped && !d.bone.head.severed && !d.jawGone && !d.choked && !(d.fireT > 0);
// cat: which list. o.i: that one exactly; o.now: talk over whatever they were saying
export function say(d, cat, o = {}) {
  const L = SCRIPT[cat]; if (!L || !(o.boss ? !d.headGone && (d.alive || o.dead) : canTalk(d))) return false;
  const a = al(d), h = C.head(); if (a.say > 0 && !o.now) return false;
  if (d.p.head.pos.distanceTo(h) > (o.far ?? 11)) return false;
  if (d.line && !d.line.soft && d.line.end > C.now()) return false;
  if (!o.now && A.until > C.now()) return false;   // (not everybody at once)
  const used = A.last[cat] ??= [], pool = L.map((l, i) => i).filter(i => (L[i][1] || C.has(L[i][0])) && !used.includes(i) && (!o.only || o.only.includes(i)));
  const i = o.i ?? pool[Math.floor(R() * pool.length)]; if (i == null) { if (o.i == null) used.length = 0; return false; }
  used.push(i); if (used.length > L.length * 0.6) used.shift();
  const [id, text] = L[i], heard = C.line(id, d), secs = heard ? heard.end - C.now() : 1.3 + text.length * 0.052;
  if (heard) d.line = heard;
  else {
    if (C.has(id) || !text) return false;   // (recorded, but too many are talking just now)
    const c = A.caps.find(c => c.d === d && c.t > 0) ?? cap(); if (!c) return false;
    c.d = d; c.boss = !!o.boss; c.t = c.t0 = secs + 0.35; c.see = 0; c.on = false; draw(c, text, cat === 'beg' || cat === 'fade' || cat === 'crawl' ? '#ffd9c9' : o.boss ? '#ffc08a' : cat === 'police' ? '#bcd7ff' : '#ffffff');
    d.line?.stop?.(); d.line = { end: C.now() + secs, soft: true, stop() { this.end = 0; for (const c of A.caps) if (c.d === d) c.t = 0; } };
  }
  A.until = C.now() + secs * 0.6;
  a.say = secs + 0.6; A.stats.said++; return true;
}
// the old recordings and these share the work: what's already recorded for being scared, or one of these
const ALSO = { panicked: 'flee', pleading: 'beg', whimper: 'freeze' };
export const instead = (d, ev) => !!ALSO[ev] && R() < 0.55 && say(d, ALSO[ev], { only: ev === 'pleading' ? [0, 1, 6, 9, 13, 22, 23, 24, 36, 37, 38] : null });
export const sawBody = d => { say(d, 'body', { now: R() < 0.7, only: d.p.chest.pos.distanceTo(C.head()) > 5 ? [0, 1, 2, 4, 5, 6, 7, 8] : null }); al(d).saw = true; };

// ------------------------------------------------------------ the way out
function exitFor(d) {
  const me = d.p.pelvis.pos, h = C.head(); let best = null, bs = -1e9;
  for (const [x, z] of C.exits()) {
    const fromMe = Math.hypot(x - me.x, z - me.z), fromYou = Math.hypot(x - h.x, z - h.z), s = fromYou * 1.0 - fromMe * 0.45; if (fromYou < 4 || (x - me.x) * (h.x - me.x) + (z - me.z) * (h.z - me.z) > 0.8 * fromMe * flat(me, h)) continue;   // (not past you)
    if (s > bs) { const p = C.path(me.x, me.z, x, z); if (p) { bs = s; best = { x, z, p }; } }
  }
  if (!best) { const s = C.flee(d, h); if (s) best = { ...s, p: [s] }; }
  return best;
}
// the next point on somebody's way to the exit; true once they're there
function follow(d, a, dt) {
  const me = d.p.pelvis.pos;
  if (!a.ex || (a.exT -= dt) <= 0) { a.ex = exitFor(d); a.exT = 5 + R() * 3; a.exI = 0; if (!a.ex) return null; }
  const P = a.ex.p; while (a.exI < P.length - 1 && flat(P[a.exI], me) < 0.6) a.exI++;
  a.there = a.exI >= P.length - 1 && flat(P[P.length - 1], me) < 0.9; return P[a.exI];
}
const gotAway = d => { const h = C.head(); return d.folk && d.p.pelvis.pos.distanceTo(h) > 9 && !C.sees(h, d.p.chest.pos); };
function leave(d) { A.stats.away++; remember(d); C.remove(d); }

// ------------------------------------------------------------ remembering you
let knows = null;
const load = () => { if (!knows) { try { knows = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { knows = []; } } return knows; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(knows.slice(-8))); } catch { /* full, or not allowed */ } };
function remember(d) {
  const f = d.folk; if (!f?.look || d.al?.kept) return; load(); al(d).kept = true;
  let look; try { look = JSON.parse(JSON.stringify(f.look)); } catch { return; }
  knows = knows.filter(k => !(k.map === C.map() && k.role === f.role)); knows.push({ map: C.map(), role: f.role, look }); save();
}
export function returning(role) { const k = load().find(k => k.map === C.map() && k.role === role && !k.here); if (k) k.here = true; return k?.look ?? null; }
export function isBack(d) { al(d).knows = true; }
// you're off somewhere else: whoever you hurt and left alive has that to tell
export function reset(keep = true) {
  if (C && knows) for (const k of knows) delete k.here;
  if (C && keep) for (const d of C.dummies()) if (d.alive && d.folk && d.al && (d.al.hurt || d.al.begged)) remember(d);
  A.conv = null; A.cops = null; A.talkT = 4; A.caller = null; A.until = 0; for (const c of A.caps) { c.t = 0; c.m.visible = false; c.d = null; }
}
export function died(d) { if (!knows || !d.al?.knows) return; knows = knows.filter(k => !(k.map === C.map() && k.role === d.folk?.role)); save(); }

// ------------------------------------------------------------ seeing it happen
// Called for a townsperson on their feet, before their usual reactions; true if this is what they're doing.
const free = a => { a.mode = null; if (a.friend) { a.friend.dragBy = null; a.friend = null; } if (A.caller === a) A.caller = null; };
export function mind(d, f, me, dist, toYou, dt, aimed) {
  if (C.online() || C.metered() || !human(d) || f.fighting || d.ga) return false;
  const a = al(d), head = C.head();
  if (a.knows && !a.told && f.state === 'calm' && dist < 7 && C.sees(head, d.p.head.pos)) { a.told = true; A.stats.known++; say(d, 'known', { now: true }); f.fear = Math.max(f.fear, 0.85); f.src = { x: head.x, z: head.z }; }
  if (f.fear < 0.12) { a.react = false; if (a.mode) free(a); return false; }
  if (!a.react && f.fear >= 0.45 && !f.up) {
    a.react = true; const armed = C.armed(), r = R();
    const pal = dist > 3 ? C.dummies().find(o => o !== d && o.alive && human(o) && !foe(o) && (o.state === 'crawl' || o.state === 'down') && !o.dragBy && !o.heldBy && o.al?.hurt && o.p.chest.pos.distanceTo(d.p.chest.pos) < 10 && !C.walls(d.p.head.pos, o.p.chest.pos)) : null;
    if (pal && r < 0.5) { a.mode = 'help'; a.friend = pal; pal.dragBy = d; a.ex = null; a.modeT = 0; }
    else if (C.copsOn() && !A.cops && !A.caller && dist > 4 && r > 0.62) { a.mode = 'cops'; a.call = 0; a.modeT = 0; A.caller = a; a.ex = null; a.hid = false; }
    else if (!armed && !d.female && dist < 7 && !a.knows && r < 0.09) { A.stats.rushed++; say(d, 'fight', { now: true }); C.provoke(d, f); return true; }
    else if (r < 0.24 && dist < 10) { a.mode = 'freeze'; a.modeT = 0; a.len = 3 + R() * 4.5; A.stats.froze++; say(d, 'freeze', { now: true }); }
  }
  if (!a.mode) return false;
  if (f.struck || (aimed && dist < 9) || (a.mode !== 'freeze' && dist < 2)) { free(a); f.fear = Math.max(f.fear, 0.7); return false; }
  a.modeT += dt; f.state = 'alarm'; f.st = 0; d.goal = null; d.goalSpeed = 1; d.hold = true; d.pose = null; d.seated = false; f.fear = Math.max(f.fear, 0.5);
  if (a.mode === 'freeze') {
    d.faceYaw = f.src ? Math.atan2(f.src.x - me.x, f.src.z - me.z) : toYou; d.stun = Math.max(d.stun, 0.12);
    if (a.modeT > a.len) { free(a); f.fear = Math.max(f.fear, 0.8); f.state = 'calm'; }
    return true;
  }
  if (a.mode === 'cops') {
    if (!a.hid) {   // out of sight first, if there's anywhere
      a.to ??= C.flee(d, head); if (a.to && flat(a.to, me) > 0.7 && a.modeT < 6) { d.goal = a.to; d.goalSpeed = 1.9; return true; }
      a.hid = true; a.to = null;
    }
    d.faceYaw = toYou + Math.PI; d.pose = 'phone'; a.call += dt; say(d, 'cops', { far: 14 });
    if (a.call > 9) { free(a); A.cops = { t: 20 + R() * 12, n: 2 + (A.copsN > 1 ? 1 : 0) }; A.stats.called++; C.note('Somebody called the police'); f.fear = 0.9; }
    return true;
  }
  if (a.mode === 'help') {
    const o = a.friend; if (!o || !o.alive || o.gone || o.heldBy || !C.dummies().includes(o) || o.state === 'stand' || a.modeT > 45) { free(a); return false; }
    const hand = !o.p.lHand.detached ? o.p.lHand : !o.p.rHand.detached ? o.p.rHand : o.p.neck;
    if (!a.has) { d.goal = { x: hand.pos.x, z: hand.pos.z }; d.goalSpeed = 1.9; if (flat(hand.pos, me) < 0.85) { a.has = true; A.stats.helped++; say(d, 'friend', { now: true }); } return true; }
    const w = follow(d, a, dt); if (!w) { free(a); return false; }
    say(d, 'friend');
    // hauled along by the arm: only as hard as an arm can pull
    v0.set(me.x - Math.sin(d.yaw) * 0.34, (d.base ?? 0) + 0.62, me.z - Math.cos(d.yaw) * 0.34).sub(hand.pos); const L = v0.length();
    if (L > 1.7) { a.has = false; return true; }
    if (L > 0.05) { const k = Math.min(1, dt * 14); hand.pos.addScaledVector(v0, k); hand.prev.addScaledVector(v0, k * 0.93); for (const q of ['chest', 'pelvis', 'neck']) { const p = o.p[q]; p.pos.x += v0.x * k * 0.24; p.pos.z += v0.z * k * 0.24; p.prev.x += v0.x * k * 0.2; p.prev.z += v0.z * k * 0.2; } }
    d.goal = w; d.goalSpeed = L > 0.55 ? 0.28 : 0.55;
    if (a.there && gotAway(d)) { const fr = o; free(a); leave(fr); leave(d); }
    return true;
  }
  return false;
}

// ------------------------------------------------------------ everybody, each frame
export function tick(dt) {
  if (!C) return; capsTick(dt); if (C.online() || !C.playing()) return;
  const head = C.head(); A.talkT -= dt;
  if (A.cops && (A.cops.t -= dt) <= 0) { const n = A.cops.n; A.cops = null; A.copsN++; for (const c of C.sendCops(n) ?? []) { al(c).say = 0; } C.note('The police are here'); A.shout = 1.2; }
  if (A.shout > 0 && (A.shout -= dt) <= 0) { const c = C.dummies().find(d => d.cop && d.alive); if (c) say(c, 'police', { now: true, far: 40 }); }
  for (const d of [...C.dummies()]) {
    if (!d.alive || d.gone) { if (d.al && !d.al.dead) { d.al.dead = true; died(d); if (d.al.mode) free(d.al); d.crawlTo = d.begTo = null; } continue; }
    if (d.asleep || d.story || !human(d)) continue;   // [v72] (somebody in the story has their own things to say)
    const a = al(d), c = d.p.chest.pos, pd = flat(c, head); a.say -= dt;
    if ((a.seeT -= dt) <= 0) { a.seeT = 0.35 + R() * 0.2; a.see = pd < 14 && C.sees(head, c); }
    const lost = a.hp - d.hp; a.hp = d.hp; if (lost > 3) { a.hurt = true; a.quiet = 0; } else a.quiet = (a.quiet ?? 0) + dt;
    if (d.heldBy) { a.heldT = (a.heldT ?? 0) + dt; if (a.heldT > 1.6 && !foe(d)) say(d, 'held'); a.low = 0; d.crawlTo = d.begTo = null; continue; }
    a.heldT = 0;
    if (d.state === 'down' || d.state === 'crawl') lying(d, a, dt, pd, head);
    else { a.low = 0; d.crawlTo = d.begTo = null; if (d.state === 'stand' && !foe(d)) standing(d, a, dt, pd, head); }
  }
  if (A.conv) conv(dt); else if (A.talkT <= 0) chatter(head);
}

function lying(d, a, dt, pd, head) {
  a.low += dt;
  if (foe(d)) {   // somebody who came for you, legs gone and nothing to shoot with: that's the fight gone out of them
    if (!C.metered() && d.state === 'crawl' && !d.weapon && !d.gunner && !d.fight?.boss && a.low > 1.5) { if (a.give ??= R() < 0.75) { d.gaveUp = true; d.aggro = false; } else return; } else return;
  }
  if (!C.metered() && a.hurt && !a.rolled && d.hp < d.maxHp * 0.5) { a.rolled = true; if (R() < 0.7) { d.tooHurt = true; a.upT = 18 + R() * 20; } }
  if (d.tooHurt && a.quiet > 6 && (a.upT -= dt) <= 0) {   // enough left in them to try and get up
    d.tooHurt = false; if (d.canStand() && d.hp > d.maxHp * 0.1) { d.state = 'down'; d.downT = 0.4; a.rolled = false; a.mode = null; d.crawlTo = d.begTo = null; return; }
  }
  if (d.dragBy) { if (!d.dragBy.alive || d.dragBy.al?.friend !== d) d.dragBy = null; d.crawlTo = d.begTo = null; if (R() < dt * 0.2) say(d, 'beg', { only: [21, 28, 30, 47] }); return; }
  if (d.state !== 'crawl') { d.crawlTo = null; d.begTo = null; if (a.low > 0.8 && pd < 2.6 && a.hurt) say(d, 'beg'); return; }
  const fading = d.vit?.blood < 0.5;
  if (pd < 2.4 && a.see) {   // you're standing over them
    if (!a.begged) { a.begged = true; A.stats.begged++; } a.over = (a.over ?? 0) + dt; d.crawlTo = null; d.begTo = head; say(d, fading ? 'fade' : 'beg'); return;
  }
  d.begTo = null;
  if ((a.over ?? 0) > 2.5 && pd > 4 && a.quiet > 3) { a.over = 0; say(d, 'spared', { now: true, far: 14 }); }
  if (fading && d.vit.blood < 0.38) { d.crawlTo = null; say(d, 'fade'); return; }
  const w = follow(d, a, dt); if (w && !a.there) { if (!d.crawlTo) A.stats.crawled++; d.crawlTo = w; if (R() < dt * 0.22) say(d, 'crawl'); }
  else { d.crawlTo = null; if (a.there && gotAway(d)) leave(d); }
}

function standing(d, a, dt, pd, head) {
  const f = d.folk; if (f && f.state !== 'calm') return;
  if (pd < 1.5 && a.see) { a.close = (a.close ?? 0) + dt; if (a.close > 1.6 && !((a.noted ?? -99) > A.time - 35)) { a.noted = A.time; const armed = C.armed(); say(d, 'notice', { only: armed ? [6, 7, 10, 12, 13, 14] : [0, 1, 2, 3, 4, 5, 8, 9, 11] }); } } else a.close = 0;
  A.time = (A.time ?? 0) + dt / Math.max(1, C.dummies().length);
}

// ---- small talk: one at a time, near enough to hear
const idle = d => d.alive && !d.story && human(d) && d.state === 'stand' && !d.heldBy && !d.asleep && !foe(d) && !d.goal && !d.panic && (!d.folk || (d.folk.state === 'calm' && d.folk.fear < 0.1)) && (d.al?.say ?? 0) <= 0;
function chatter(head) {
  A.talkT = 3 + R() * 6;
  const near = C.dummies().filter(d => idle(d) && flat(d.p.chest.pos, head) < 9); if (!near.length) return;
  const d = near[Math.floor(R() * near.length)], o = near.find(o => o !== d && o.p.chest.pos.distanceTo(d.p.chest.pos) < 2.3);
  if (o && R() < 0.7) { const row = R() < 0.35, n = row ? 6 : 2, L = SCRIPT[row ? 'argue' : 'chat'].length / 2; A.conv = { a: d, b: o, cat: row ? 'argue' : 'chat', i: row ? (R() < 0.5 ? 0 : 6) : Math.floor(R() * L) * 2, n, k: 0, t: 0 }; A.stats.conv++; return; }
  say(d, C.boozy() && R() < 0.35 ? 'drunk' : 'idle');
}
function conv(dt) {
  const q = A.conv, ok = d => d.alive && d.state === 'stand' && !d.heldBy && !foe(d) && (!d.folk || d.folk.state === 'calm');
  if (!ok(q.a) || !ok(q.b) || !C.dummies().includes(q.a) || !C.dummies().includes(q.b)) { A.conv = null; return; }
  for (const [d, o] of [[q.a, q.b], [q.b, q.a]]) if (!d.seated && !d.goal) d.faceYaw = Math.atan2(o.p.pelvis.pos.x - d.p.pelvis.pos.x, o.p.pelvis.pos.z - d.p.pelvis.pos.z);
  if ((q.t -= dt) > 0) return;
  if (q.k >= q.n) { A.conv = null; A.talkT = 5 + R() * 7; return; }
  const d = q.k % 2 ? q.b : q.a; if (!say(d, q.cat, { i: q.i + q.k, now: true })) { A.conv = null; return; }
  q.k++; q.t = al(d).say + (q.cat === 'argue' ? 0 : 0.3);
}
