// Getting on with people. Catch someone's eye and hold it, wave, raise a glass, dance near them in time, buy them a drink.
// They answer with their faces and bodies, each in their own way, and some just aren't interested. No means no: ask again
// and they walk off, keep on and a bouncer comes over. It stays at flirting, dancing, drinks and company. Everyone's an adult.
// A map turns it on with `drinks: { charm: true }`; anyone with one of the roles below can be talked to.
import * as THREE from '../vendor/three.module.js';
import * as LQ from './liquid.js?v=64';

const V3 = THREE.Vector3, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = Math.random, pick = a => a[Math.floor(R() * a.length)];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ROLES = new Set(['dancer', 'patron', 'chatter', 'rail', 'sitter', 'phoner', 'queue', 'biker', 'local']);   // [bar] + the roadhouse's bikers and locals
const sits = f => f.role === 'sitter' || !!f.stay;   // [bar] f.stay: in the middle of something, so they answer from where they are; f.partner: here with someone
let C = null, A = null;
export function init(ctx, api) { C = ctx; A = api; }
const on = () => !!A?.conf()?.charm;
const t1 = new V3(), t2 = new V3(), t3 = new V3();

// who you're looking at, and for how long
const G = { d: null, t: 0, lost: 9 };
export const stat = { complaints: 0, bouncer: null, acts: 0 };
// their own nature: how keen on company they are tonight, and how it shows
const nature = f => f.who ??= { keen: clamp(0.75 * R() + 0.75 * R() - 0.45, -0.4, 0.95), way: pick(['shy', 'bold', 'funny', 'cool']) };
const adult = d => (d.s ?? 1) >= 0.9 && !d.folk?.minor;   // (everyone in these places is a grown-up; nobody who isn't can ever be spoken to this way)
const ok = d => d.folk && adult(d) && ROLES.has(d.folk.role) && d.alive && d.state === 'stand' && d.folk.state === 'calm' && !d.folk.fighting && !d.heldBy && !d.folk.sick;
// what puts people off you
export function badness() {
  let b = 0; const k = A.drunk(); if (k > 2.6) b += clamp((k - 2.6) / 2.2, 0, 1.2) * 0.9; let blood = 0, armed = false;
  for (const h of C.hands()) { blood = Math.max(blood, h.bloody ?? 0); if (h.held?.type === 'tool' && !h.held.tool.def.remote) armed = true; }
  if (blood > 0.15) b += 0.35 + blood * 0.7; if (armed) b += 1.4; const ht = C.heat?.() ?? 0, since = C.now() - ht; if (ht > 0 && since < 120) b += 1.5 * (1 - since / 160); if (A.D.sick || C.now() - A.D.sickAt < 60) b += 0.8; return b;
}
const gest = (d, k, dur, o) => { d.gest = { k, t: 0, dur, ...o }; };
const smile = (d, s = 2) => { d.smileT = s; };
function chm(d) { const f = d.folk; return f.chm ??= { lv: 0, like: nature(f).keen * 0.55 - 0.05, t: 0, at: C.now(), no: 0, act: -9, gT: 1 + R() * 2, L: { speed: 0.85 }, seen: 0 }; }

// something you did at them
export function act(d, what, v) {
  if (!ok(d)) return; const f = d.folk, q = chm(d), n = C.now(), soon = n - q.act < 2.2; q.act = n; q.at = n; stat.acts++; if (d.asleep) C.wake(d);
  if (q.lv < 0) { push(d, q); return; }
  if (soon && what !== 'offer' && what !== 'clink') return;   // (one wave is one wave)
  const again = (q.did ??= new Set()).has(what); q.did.add(what); if (again && !q.lv) v *= 0.3;   // (the same thing over and over doesn't win anyone round)
  const bad = badness(), W = nature(f), taken = !!(f.partner || f.life?.mate || f.life?.act === 'couple'); let s = q.like + v - bad - (taken ? 0.7 : 0) + (R() - 0.5) * 0.24; if (q.lv > 0) s += 0.25;
  if (f.partner || s < 0.13 || W.keen < 0.04 && !q.lv) { refuse(d, q, bad); return; }
  q.like += again ? 0 : v * 0.55; smile(d, 2.5 + R());
  if (s > 0.42 || q.lv > 0) { const was = q.lv; q.lv = Math.min(2, q.lv + 1); q.t = 0; if (!was) answer(d, what, W); else { gest(d, W.way === 'funny' || R() < 0.4 ? 'laugh' : W.way === 'shy' && d.female ? 'hair' : 'nod', 1.8); } C.lifeEnd(d); }
  else { q.seen = 2.5; gest(d, 'nod', 0.9); }   // a friendly nod, no more than that yet
}
function answer(d, what, W) { if (what === 'toast' && d.cup) { d.cup.toast = 1.5; if (d.cup.next > 2) d.cup.next = 1.7; } else if (what === 'wave') gest(d, 'wave', 1.7); else gest(d, W.way === 'shy' ? 'hair' : W.way === 'funny' ? 'laugh' : 'nod', 1.8); }
function refuse(d, q, bad) {
  q.lv = -1; q.no = 1; q.t = 0; d.smileT = 0; gest(d, bad > 0.6 ? 'ew' : 'no', bad > 0.6 ? 2.2 : 1.7); d.folk.chmSide = R() < 0.5 ? 1 : -1; C.later(1.6, () => { if (d.alive && !d.gest) gest(d, 'away', 2.6, { side: d.folk?.chmSide }); });
}
// asked again after a no
function push(d, q) {
  if (q.t < 1.2) return; q.no++; q.t = 0; gest(d, 'no', 1.6);
  if (q.no >= 2) { q.leave = true; stat.complaints++; }
  if (q.no >= 3 || stat.complaints >= 3) bouncer();
}
export function wronged(d, n) { if (!on() || !d.folk) return; const q = chm(d); q.lv = -1; q.no = Math.max(q.no, n); q.t = 0; }
function bouncer() {
  if (stat.bouncer) return; const h = C.headPos(); let b = null, bd = 40; for (const d of C.dummies()) if (d.folk?.role === 'bouncer' && d.alive && d.state === 'stand' && d.folk.state === 'calm' && !d.folk.fighting && Math.abs((d.base ?? 0) - (h.y - 1.6)) < 1) { const dd = Math.hypot(d.root.x - h.x, d.root.z - h.z); if (dd < bd) { bd = dd; b = d; } }
  if (!b) return; if (b.asleep) C.wake(b); stat.bouncer = b; b.folk.chm = { lv: 9, t: 0, L: { speed: 1.3 }, ph: 'come' }; stat.complaints = 0;
}
// handing someone the glass you're holding. true: they took it
export function offerTo(h, g) {
  if (!on() || g.fill < 0.12) return false; let b = null, bd = 9; const o = C.headPos();
  for (const d of C.dummies()) { if (!ok(d) || Math.abs(d.root.x - o.x) > 2.4 || Math.abs(d.root.z - o.z) > 2.4) continue; if (h.ctrl) { const dd = Math.min(g.pos.distanceTo(d.p.rHand.pos), g.pos.distanceTo(d.p.lHand.pos), g.pos.distanceTo(d.p.chest.pos) - 0.12); if (dd < 0.36 && dd < bd) { bd = dd; b = d; } } else { C.look(t1); t2.subVectors(d.p.chest.pos, o); t2.y += 0.15; const k = t2.dot(t1), dd = t2.addScaledVector(t1, -k).length(); if (k > 0.3 && k < 1.9 && dd < 0.34 && dd < bd) { bd = dd; b = d; } } }
  if (!b) return false; const d = b, q = chm(d);
  act(d, 'offer', g.fill > 0.5 ? 0.62 : 0.2); if (q.lv < 0 || q.lv === 0 && R() < 0.5) { C.hint?.('THEY DON\'T WANT IT', 1.8); h.held = { type: 'glass', g, k: 1, p0: g.pos.clone(), q0: g.quat.clone() }; g.held = h; return true; }
  if (d.cup) { const old = d.cup.g; A.dropCup(d, 'put'); if (old && !old.gone && old.mode === 'free') LQ.removeGlass(old); }
  const a = g.pos.clone(); if (!A.give(d, g.drink, g.fill, g)) return false; d.cup.next = 1.6; d.cup.glide = { a, t: 0 }; q.lv = 2; q.t = 0; smile(d, 5); C.sound('tink', g.pos, 0.6); return true;
}
// a flat screen: O. With a glass: raise it. Empty hands: a wave, or on the dance floor, a move (on the beat)
export function key() {
  if (!on()) return false; const h = C.desk(); const d = target();
  if (h.held?.type === 'glass') { C.toast = 1.1; if (d) act(d, 'toast', 0.42); }
  else if (!h.held) { C.waveT = 1.1; if (d && d.folk.role === 'dancer' && dist(d) < 2.6) beatMove(d); else if (d) act(d, 'wave', 0.3); }
  if (!d) C.hint('LOOK AT SOMEONE FIRST, AND HOLD IT', 2); else if (!G.told) { G.told = 1; C.hint('A DRINK IN YOUR HAND HELPS. NO MEANS NO', 3.5); }
  return true;
}
const dist = d => { const h = C.headPos(); return Math.hypot(d.root.x - h.x, d.root.z - h.z); };
const target = () => G.d && G.lost < 1.5 && G.t > 0.25 ? G.d : null;
let good = 0, goodD = null;
function beatMove(d) { const p = C.beat.phase, off = Math.min(p, 1 - p); if (goodD !== d) { goodD = d; good = 0; } if (off < 0.2) good++; else good = Math.max(0, good - 1); if (good === 3) { good = 0; act(d, 'dance', 0.5); } else if (good === 1) smile(d, 1.2); }

// ---- your eyes and hands, every frame
const hist = { y: [], n: -1, up: 0, lo: 9, hi: -9 }, waveH = new WeakMap();
export function clear() { G.d = null; G.t = 0; stat.bouncer = null; stat.complaints = 0; goodD = null; }
export function tick(dt) {
  if (!on()) return; const h = C.headPos(); C.look(t1); let best = null, ba = 0.988;
  for (const d of C.dummies()) { if (!d.folk || !d.alive || !adult(d) || !ROLES.has(d.folk.role) || d.state !== 'stand') continue; t2.copy(d.p.head.pos).sub(h); const L = t2.length(); if (L > 6.5 || L < 0.3) continue; const a = t2.dot(t1) / L, lim = L < 1.6 ? 0.93 : 0.984; if (a > lim && a > ba - (L < 1.6 ? 0.05 : 0)) { ba = a; best = d; } }
  if (best && best === G.d) { G.t += dt; G.lost = 0; } else if (best && (!G.d || G.lost > 0.5)) { G.d = best; G.t = 0; G.lost = 0; } else G.lost += dt; if (G.lost > 4) G.d = null;
  // held long enough: they notice
  if (G.d && G.lost < 0.1 && G.t > 0.7 && !G.d.folk.chm && ok(G.d) && Math.abs(wrap(Math.atan2(h.x - G.d.root.x, h.z - G.d.root.z) - G.d.yaw)) < 1.9) { const q = chm(G.d); q.seen = 2.2 + R() * 1.5; if (G.d.asleep) C.wake(G.d); if (q.like > 0.18) C.later(0.5 + R() * 0.5, () => smile(G.d ?? best, 1.8)); }
  // a headset: waving, raising a glass, moving to the music
  const d = target(); if (C.inVR()) {
    for (const q of C.hands()) { if (!q.active) continue; const w = waveH.get(q) ?? { s: 0, n: 0, t: 0, up: 0 }; waveH.set(q, w); w.t += dt; if (w.t > 1.6) { w.n = 0; w.t = 0; } t3.copy(q.vel); const c = C.camera.matrixWorld.elements, lat = t3.x * c[0] + t3.y * c[1] + t3.z * c[2];
      if (!q.held && q.pos.y > h.y - 0.32 && Math.abs(lat) > 0.35) { const s = Math.sign(lat); if (s !== w.s) { w.s = s; w.n++; w.t = Math.min(w.t, 1); } if (w.n >= 4) { w.n = 0; if (d) act(d, 'wave', 0.3); } }
      if (q.held?.type === 'glass' && q.pos.y > h.y - 0.28 && Math.hypot(q.pos.x - h.x, q.pos.z - h.z) > 0.33 && !q.held.g.mouth) { if ((w.up += dt) > 0.35 && !w.did) { w.did = true; C.toast = 1.2; if (d) act(d, 'toast', 0.42); } } else { w.up = 0; w.did = false; } }
    hist.lo = Math.min(hist.lo, h.y); hist.hi = Math.max(hist.hi, h.y); if (C.beat.n !== hist.n) { hist.n = C.beat.n; const amp = hist.hi - hist.lo; hist.lo = hist.hi = h.y; const near = d && dist(d) < 2.4 && d.folk.role === 'dancer' ? d : null; if (near && amp > 0.025 && amp < 0.4) { if (goodD !== near) { goodD = near; good = 0; } if (++good === 8) { good = 0; act(near, 'dance', 0.5); } } else good = Math.max(0, good - 1); }
  }
  // glasses touched together
  for (const q of C.hands()) if (q.held?.type === 'glass') for (const o of C.dummies()) if (o.cup && o.cup.k > 0.9 && C.now() - (o.clinkT ?? -9) > 3 && o.folk.state === 'calm') { const g = q.held.g, b = o.cup.g, dx = g.pos.x - b.pos.x, dz = g.pos.z - b.pos.z; if (Math.hypot(dx, dz) < LQ.GLASS[g.type].r1 + LQ.GLASS[b.type].r1 + 0.014 && Math.abs(g.pos.y - b.pos.y) < 0.1) { o.clinkT = C.now(); C.sound('clink', g.pos, 1); C.pulse(q, 0.5, 30); b.rip = g.rip = 0.003; act(o, 'clink', 0.4); o.cup.toast = 0.3; o.cup.next = 0.8; smile(o, 3); } }
  if (C.waveT > 0) C.waveT -= dt;
  // faces and turned heads
  for (const o of C.dummies()) { if (o.smileT > 0) { o.smileT -= dt; if (o.mood == null || o.mood === 'smile') o.mood = 'smile'; if (o.smileT <= 0 && o.mood === 'smile') o.mood = null; } else if (o.mood === 'smile') o.mood = null;
    const q = o.folk?.chm, look = q && o.alive && o.state === 'stand' && (q.lv > 0 || q.seen > 0) && o.folk.state === 'calm'; if (!look && !o.look2) continue; const l = o.look2 ??= { y: 0, p: 0 }; let y = 0, p = 0; if (look) { y = clamp(wrap(Math.atan2(h.x - o.root.x, h.z - o.root.z) - o.yaw), -1.05, 1.05); p = clamp(-(h.y - o.p.head.pos.y) / Math.max(0.5, dist(o)), -0.35, 0.35); if (o.mood === 'sip') p = y = 0; } const k = Math.min(1, dt * 5); l.y += (y - l.y) * k; l.p += (p - l.p) * k; if (!look && Math.abs(l.y) < 0.01) o.look2 = null; }
  for (const o of C.dummies()) { const q = o.cup?.glide; if (q) { q.t += dt / 0.4; if (q.t >= 1) o.cup.glide = null; } }
}
// what someone who's noticed you does. true: that's them busy this frame
export function mind(d, f, me, ds, toYou, dt) {
  const q = f.chm; if (!q) return false; q.t += dt; if (q.seen > 0) q.seen -= dt; const n = C.now(), h = C.headPos();
  if (q.lv === 9) return guard(d, f, q, me, ds, toYou, dt);
  if (q.lv < 0) {   // not interested
    if (q.leave) { q.lt = (q.lt ?? 0) + dt; d.hold = true; if (sits(f) || q.lt > 14) { if (q.lt > 14) { q.leave = false; f.home = { x: me.x, z: me.z, yaw: toYou + PI }; } else return false; }
      if (!q.to || q.lt > 5 && ds < 2) { const a = toYou + PI + (R() - 0.5) * 1.2; q.to = { x: me.x + Math.sin(a) * 4.5, z: me.z + Math.cos(a) * 4.5 }; q.L.path = null; }
      if (Math.hypot(q.to.x - me.x, q.to.z - me.z) > 0.5 && !q.L.fail) { C.walk(d, q.L, me, dt, q.to); d.faceYaw = Math.atan2(q.to.x - me.x, q.to.z - me.z); } else { q.leave = false; f.home = { x: me.x, z: me.z, yaw: toYou + PI }; } return true; }
    if (n - q.at > 90) f.chm = null; return false;
  }
  if (q.lv === 0) { if (q.seen <= 0 && n - q.at > 12) f.chm = null; return false; }
  if (badness() > 1.1) { refuse(d, q, 1); return false; }
  if (sits(f)) { if (n - q.at > 40) { f.chm = null; return false; } if (ds < 3.2 && (q.gT -= dt) <= 0) { q.gT = 3 + R() * 4; gest(d, pick(['laugh', 'nod', 'lean']), 2.2); smile(d, 2.5); } return false; }
  // interested: turns to you, talks, laughs; comes closer, and stays with you if you move on
  d.hold = true; d.seated = false; d.faceYaw = toYou; const W = nature(f), dancing = f.role === 'dancer' || !!(A.conf().floor && inside(h, A.conf().floor));
  if (G.d === d && G.lost < 0.5) q.at = n; const idle = n - q.at; if (idle > 30 || ds > 12) { gest(d, 'wave', 1.6); f.home = { x: me.x, z: me.z, yaw: toYou }; if (f.role !== 'dancer') f.role = 'chatter'; f.chm = null; return true; }
  const want = q.lv > 1 ? 1.0 : 1.9; let walking = false; if (ds > want + 0.55 || q.go && ds > want + 0.1) { if (q.lv > 1 || ds < 4) { q.go = true; walking = true; if ((q.re = (q.re ?? 0) - dt) <= 0) { q.re = 0.8; q.L.path = null; } q.L.speed = ds > 3 ? 1.15 : 0.8; C.walk(d, q.L, me, dt, t1.set(h.x - Math.sin(toYou) * want * 0.9, 0, h.z - Math.cos(toYou) * want * 0.9)); } } else q.go = false; if (ds < 0.75) { d.goal = { x: me.x - Math.sin(toYou) * 0.5, z: me.z - Math.cos(toYou) * 0.5 }; d.goalSpeed = 0.5; }
  if (walking) return true; if (!(ds < 0.75)) d.goal = null;
  if (dancing && !d.cup) { f.style ??= pick(['pump', 'sway', 'shuffle']); d.pose = f.style; if ((q.gT -= dt) <= 0) { q.gT = 3 + R() * 4; smile(d, 2.5); if (R() < 0.3) gest(d, 'laugh', 1.6); } return true; }
  d.pose = q.t % 11 < 6 ? 'chat' : null;
  if (C.toast > 0.2 && d.cup && ds < 1.9 && !d.cup.sip) { d.cup.toast = 0.6; }
  if ((q.gT -= dt) <= 0) { q.gT = 2.6 + R() * 3.5; const L = W.way === 'shy' ? ['hair', 'nod', 'laugh'] : W.way === 'bold' ? ['lean', 'touch', 'laugh'] : W.way === 'funny' ? ['laugh', 'laugh', 'lean'] : ['nod', 'lean', 'laugh'], k = pick(L); if (k === 'hair' && !d.female) gest(d, 'nod', 0.9); else if (k === 'touch') { if (ds < 1.0 && q.lv > 1) gest(d, 'touch', 1.3, { p: t2.set(h.x + Math.cos(toYou) * 0.2, h.y - 0.35, h.z - Math.sin(toYou) * 0.2).clone() }); } else gest(d, k, k === 'nod' ? 0.9 : 2.4); if (R() < 0.75) smile(d, 2.2); }
  return true;
}
const inside = (p, r) => p.x > r[0] && p.x < r[2] && p.z > r[1] && p.z < r[3];
// the bouncer, having a word: walks up, hands up, shakes his head, stands there till you've backed off
function guard(d, f, q, me, ds, toYou, dt) {
  d.hold = true; d.faceYaw = toYou; const h = C.headPos();
  if (q.ph === 'come') { if (q.t > 30) { f.chm = null; stat.bouncer = null; return false; } if (ds > 1.35) { if ((q.re = (q.re ?? 0) - dt) <= 0) { q.re = 1; q.L.path = null; } C.walk(d, q.L, me, dt, t1.set(h.x, 0, h.z)); return true; } q.ph = 'word'; q.t = 0; C.note('LEAVE THEM ALONE, OR YOU\'RE OUT', 3); }
  d.goal = null; if (q.ph === 'word') { if (!d.gest) gest(d, q.n ? 'ask' : 'no', 2.0); if (d.gest && d.gest.t < dt * 1.5) q.n = (q.n ?? 0) + 1; d.pose = 'folded'; if (q.t > 7) { f.chm = null; stat.bouncer = null; d.gest = null; return false; } } return true;
}
