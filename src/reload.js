// Reloading your guns, with your hands. Each gun holds so many rounds; dry, the trigger just clicks.
// The ammo's on your belt (belt.js), and it never runs out: only the gun counts rounds.
//  - Magazine guns (pistols, SMGs, rifles, the sniper, the minigun's box): run it dry and the slide
//    locks back and the empty drops out (or pull the right stick down to drop it any time). Reach
//    your free hand to a pouch on your belt and squeeze: a fresh magazine. Bring it to the bottom of
//    the gun: it lines up, slides home and locks, and if the slide was locked back it runs forward.
//    (Slide forward on an empty gun? grab the back of the slide and pull it.) Push a fresh one in with
//    the old one still in and the old one drops out first.
//  - Pump shotgun, lever gun, grenade launcher: take shells off the belt (up to three in the hand) and
//    push them into the loading port under the receiver (the lever gun: the gate on its right side;
//    the launcher: the back of the drum), one click each. An empty shotgun then wants a pump: your other
//    hand on the forend, pull it back and push it forward. (Or just pull the trigger: it cycles one in.)
//  - Sawn-off: right stick down or flick it muzzle-down and it breaks open, the spent hulls fly out.
//    Drop two shells in the barrels; flick it up (or stick down) and it snaps shut.
//  - Revolvers: right stick down or a flick to the left and the cylinder swings out, the empties fall.
//    Bring a speed loader from your belt to the back of the cylinder, then flick right (or stick down)
//    to close it: it closes by itself a moment after it's loaded.
//  - Rocket launcher, crossbow, taser: take a rocket, bolt or cartridge off the belt and push it in
//    (the rocket into the front of the tube, the bolt back along the rail, the cartridge onto the nose).
//  - Desktop (and in a headset with no hand free): R / the stick does the whole thing for you.
// Settings can turn the whole thing off (infinite ammo, no belt).
import * as BELT from './belt.js?v=66';
import { audioCtx } from './audio.js?v=66';

let C = null;   // { THREE, scene, sfx, hands, inVR, pulse, S, onEject, floorAt, headPos, bodyYaw, camera, holsters, holsterPos, started }
const KIND = {
  pistol: ['mag', 15, 1.2], service: ['mag', 17, 1.2], compact: ['mag', 10, 1.1], handcannon: ['mag', 7, 1.5], mpistol: ['mag', 20, 1.3],
  smg: ['mag', 30, 1.6], rifle: ['mag', 30, 1.9], bullpup: ['mag', 30, 2.0], sniper: ['mag', 5, 2.0],
  revolver: ['cyl', 6, 2.0], snub: ['cyl', 5, 1.8], hunter: ['cyl', 6, 2.2],
  shotgun: ['shell', 7, 0.42], lever: ['shell', 8, 0.42], launcher: ['shell', 6, 0.55], sawnoff: ['break', 2, 1.5],
  rocket: ['single', 1, 2.3], crossbow: ['single', 1, 1.5], minigun: ['box', 200, 3.2], taser: ['cart', 1, 1.1],
};
const MAGLIKE = new Set(['mag', 'single', 'box', 'cart']);
export const reloadable = t => !!t && !!KIND[t.kind] && !t.def?.melee;
const on = () => C && C.S.reload !== false;
let THREE, V3, Q, tv, tv2, tv3, tq, tq2, EUL;
const falling = [];   // dropped magazines, hulls and brass
const carriers = [];  // rounds on their way into a gun: in a hand, or (desktop) going in by themselves
const posed = new Set();   // guns with a piece moved (pump back, cylinder out...)
export function init(ctx) {
  C = ctx; THREE = C.THREE;
  V3 = THREE.Vector3; Q = THREE.Quaternion; tv = new V3(); tv2 = new V3(); tv3 = new V3(); tq = new Q(); tq2 = new Q(); EUL = new THREE.Euler(); holdQ = new Q(); hv = new V3();
  BELT.init(C.scene);
}
function info(t) {
  if (!t.rl) {
    const k = KIND[t.kind];
    t.rl = { type: k[0], cap: k[1], time: k[2], st: null, chambered: true, magIn: true, locked: false, open: false, ch: ['live', 'live'],
      sw: 0, bk: 0, pump: 0, cyc: 0, flick: 0, loadT: 0, shutT: -1, auto: null, prevQ: null, w: new V3() };
    t.ammo ??= k[1];
    if (k[0] === 'break') t.rl.ch = [t.ammo > 0 ? 'live' : null, t.ammo > 1 ? 'live' : null];
  }
  return t.rl;
}
const handOf = t => C.hands().find(h => h.held?.type === 'tool' && h.held.tool === t) ?? null;
const otherHand = h => C.inVR() ? C.hands().find(o => o !== h) : null;
const gunIn = h => { const t = h?.held?.type === 'tool' ? h.held.tool : null; return reloadable(t) ? t : null; };
// a hand that can go to the belt for this gun: empty, or steadying this same gun
const canFetch = (o, t) => o && o.active !== false && !o.lost && (!o.held || (o.held.type === 'support' && o.held.tool === t));

// ---- the little sound that isn't in audio.js: nylon and Velcro as something comes out of a pouch
let nb = null;
function pouchSound() {
  try {
    const ac = audioCtx(); if (!ac) return;
    nb ??= (() => { const b = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.12 ? 1 : 0.3); return b; })();
    const t0 = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = nb; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(2600, t0); f.frequency.exponentialRampToValueAtTime(900, t0 + 0.18);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.22, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    src.connect(f).connect(g).connect(ac.destination); src.start(t0); src.stop(t0 + 0.25);
  } catch (e) { /* no sound is fine */ }
}

// ---- where things go in. Each socket: a point in the gun's space (or a moving part's), the way the
// round travels as it goes in (the socket's -Z), and how far it travels.
const sockCache = new Map();
function rotTo(axis) { return new Q().setFromUnitVectors(new V3(0, 0, -1), axis.clone().normalize()); }
function magBox(t) { const b = new THREE.Box3(); for (const o of t.mesh.userData.mag.children) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox); } return b; }
function sockets(t) {
  let s = sockCache.get(t.kind);
  if (s) return s;
  const type = KIND[t.kind][0], mk = (lead, axis, depth, part = null, extra = {}) => ({ lead, axis: axis.clone().normalize(), S: rotTo(axis), depth, part, ...extra });
  if (MAGLIKE.has(type) && t.mesh.userData.mag) {
    const b = magBox(t), c = b.getCenter(new V3());
    if (t.kind === 'minigun') s = [mk(new V3(b.min.x + 0.02, c.y, c.z), new V3(-1, 0, 0), 0.05)];
    else if (type === 'mag') s = [mk(new V3(c.x, b.max.y, c.z), new V3(0, 1, 0), 0.035)];
    else s = [mk(new V3(c.x, c.y, b.max.z), new V3(0, 0, 1), t.kind === 'crossbow' ? 0.12 : t.kind === 'rocket' ? 0.08 : 0.03)];   // rocket, bolt, cartridge: they go in backwards
  } else if (type === 'cyl') { const c = BELT.CYL[t.kind]; s = [mk(new V3(0, c.y, -c.f0), new V3(0, 0, -1), 0.026, 'cyl')]; }
  else if (type === 'break') s = [-1, 1].map(x => mk(new V3(x * 0.0124, 0.050, -0.040), new V3(0, 0, -1), 0.06, 'barrels', { ch: x < 0 ? 0 : 1 }));
  else if (t.kind === 'shotgun') s = [mk(new V3(0, 0.012, -0.010), new V3(0, 0.30, -1), 0.06)];   // the loading port under the receiver
  else if (t.kind === 'lever') s = [mk(new V3(0.0170, 0.024, -0.046), new V3(-0.42, 0.05, -1), 0.055)];   // the gate on the right
  else if (t.kind === 'launcher') s = [mk(new V3(0.0245, 0.0725, -0.022), new V3(0, 0, -1), 0.05)];   // the top-right chamber of the drum
  else s = [];
  sockCache.set(t.kind, s);
  return s;
}
// a socket in the world now: { pos, q, axis, entry }
function sockWorld(t, s, out = {}) {
  const base = s.part ? t.mesh.userData.parts?.[s.part] : t.mesh;
  if (!base) return null;
  base.updateMatrixWorld(true);
  out.pos = (out.pos ?? new V3()).copy(s.lead).applyMatrix4(base.matrixWorld);
  base.getWorldQuaternion(out.q ??= new Q()); out.q.multiply(s.S);
  out.axis = (out.axis ?? new V3()).set(0, 0, -1).applyQuaternion(out.q);
  out.entry = (out.entry ?? new V3()).copy(out.pos).addScaledVector(out.axis, -s.depth);
  return out;
}
// ammo shown on the belt / taken off it for this gun
function lookFor(t) { const r = info(t), am = BELT.ammoOf(t.kind); return { key: am, type: r.type, kind: t.kind, t, sock: sockets(t)[0] }; }

// ---- the trigger: true if it fires (and a round is used)
export function canFire(h, t) {
  if (!on() || !reloadable(t)) return true;
  const r = info(t);
  if (r.auto) {
    if (r.type === 'shell' && t.ammo > 0 && r.chambered) stopAuto(t);   // shells: firing stops the loading
    else { dry(h, t); return false; }
  }
  const vr = C.inVR();
  switch (r.type) {
    case 'mag': case 'box':
      if (!r.chambered || t.ammo <= 0) { dry(h, t); if (!vr && !h.wasTrigger) auto(h, t); return false; }
      t.ammo--;
      r.chambered = t.ammo > 0;
      if (t.ammo === 0) {   // the last one: the slide locks back
        r.locked = r.type === 'mag';
        if (vr && r.magIn) setTimeout(() => { const o = handOf(t); if (r.magIn && t.ammo === 0 && o) eject(o, t); }, 140);   // and the empty drops out
      }
      return true;
    case 'single': case 'cart':
      if (t.ammo <= 0) { dry(h, t); if (!vr && !h.wasTrigger && r.type === 'single') auto(h, t); return false; }
      t.ammo--;
      return true;
    case 'shell':
      if (t.ammo <= 0) { dry(h, t); if (!vr && !h.wasTrigger) auto(h, t); return false; }
      if (!r.chambered) { cycle(h, t, true); return false; }   // nothing in the chamber: this pull works the action instead
      t.ammo--;
      r.chambered = t.ammo > 0;
      if (t.ammo > 0 && t.kind !== 'launcher') setTimeout(() => cycle(handOf(t), t, false), 230);
      return true;
    case 'cyl':
      if (r.open || r.sw > 0.05) { dry(h, t); return false; }
      if (t.ammo <= 0) { dry(h, t); if (!h.wasTrigger) { if (vr) open(h, t); else auto(h, t); } return false; }
      t.ammo--;
      return true;
    case 'break': {
      if (r.open || r.bk > 0.05) { dry(h, t); return false; }
      const c = r.ch.indexOf('live');
      if (c < 0) { dry(h, t); if (!h.wasTrigger) { if (vr) open(h, t); else auto(h, t); } return false; }
      r.ch[c] = 'spent'; t.ammo--;
      return true;
    }
  }
  return true;
}
function dry(h, t) { if (!h || h.wasTrigger && !t.def.auto) return; if ((t.dryT ?? 0) <= 0) { C.sfx.dry(); C.pulse(h, 0.15, 15); t.dryT = 0.25; } }
// work the action: the pump goes back and forward (or the lever down and up), a round goes in
function cycle(h, t, chamber) {
  const r = info(t);
  r.cyc = 1; posed.add(t);
  if (t.kind === 'shotgun') C.sfx.pump(); else if (t.kind === 'lever') C.sfx.rack();
  if (h) C.pulse(h, 0.35, 30);
  if (chamber && t.ammo > 0) r.chambered = true;
}
// ---- the reload button (right stick down, or R)
export function wants(h) { const t = h.held?.type === 'tool' ? h.held.tool : null; return on() && reloadable(t); }
export function press(h) {
  const t = h.held?.tool; if (!wants(h)) return false;
  const r = info(t);
  if (!C.inVR() || !canFetch(otherHand(h), t)) { auto(h, t); return true; }   // no hand free (or a flat screen): it's done for you
  switch (r.type) {
    case 'mag': case 'box': case 'cart': if (r.magIn) eject(h, t); else C.sfx.dry(); break;
    case 'cyl': case 'break': r.open ? shut(h, t) : open(h, t); break;
    default: C.pulse(h, 0.2, 20);   // nothing to take out: load it from your belt
  }
  return true;
}
// ---- the magazine (box, cartridge) comes out and falls
function eject(h, t) {
  const r = info(t), m = t.mesh.userData.mag;
  if (!r.magIn) return;
  r.magIn = false;
  C.sfx.magOut(); if (h) C.pulse(h, 0.4, 30);
  if (r.type === 'cart') C.onEject?.(t);
  if (m && m.visible) dropCopy(t, pushFor(r.type));
  if (m) m.visible = false;
  if (r.type === 'mag') t.ammo = r.chambered ? 1 : 0; else t.ammo = 0;
}
const pushFor = type => type === 'cart' ? new V3(0, 0.6, -1.4) : type === 'box' ? new V3(1.2, -0.4, 0) : null;
function dropCopy(t, push) {   // a copy of the magazine, falling from where it was
  const m = t.mesh.userData.mag, c = m.clone(); c.visible = true; C.scene.add(c);
  t.mesh.updateMatrixWorld(true); m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
  const down = new V3(0, -1, 0).applyQuaternion(c.quaternion);
  const v = push ? push.clone().applyQuaternion(c.quaternion) : down.clone().multiplyScalar(1.2);
  falling.push({ o: c, v, w: new V3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6), life: 20, slide: push ? 0 : 0.06, dir: down });
}
// ---- cylinders and break-actions
function open(h, t) {
  const r = info(t); if (r.open) return;
  r.open = true; r.flick = 0.5; r.shutT = -1; posed.add(t);
  C.sfx.cylOpen(); if (h) C.pulse(h, 0.45, 30);
  if (r.type === 'cyl') { const n = r.cap; t.ammo = 0; setTimeout(() => empties(t, n), 160); }
  else {   // the spent hulls kick out (live ones stay)
    const out = []; r.ch.forEach((c, i) => { if (c === 'spent') { r.ch[i] = null; out.push(i); } }); t.ammo = r.ch.filter(c => c === 'live').length;
    if (out.length) setTimeout(() => { for (const i of out) hull(t, i); C.sfx.casings(0); }, 120);
  }
}
function shut(h, t) {
  const r = info(t); if (!r.open) return;
  r.open = false; r.flick = 0.5; r.shutT = -1;
  C.sfx.cylClose(); if (h) C.pulse(h, 0.6, 35);
}
// the empties out of the swung-out cylinder
function empties(t, n) {
  C.sfx.casings(n);
  const geo = empties.geo ??= new THREE.CylinderGeometry(0.0048, 0.0048, 0.03, 8).rotateX(Math.PI / 2), mat = empties.mat ??= new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.8, roughness: 0.35 });
  const s = sockets(t)[0], w = sockWorld(t, s); if (!w) return;
  const c = BELT.CYL[t.kind];
  for (let i = 0; i < Math.min(n, 8); i++) {
    const a = c.a0 + i * 2 * Math.PI / c.n, m = new THREE.Mesh(geo, mat);
    m.position.set(Math.cos(a) * c.ring, Math.sin(a) * c.ring, 0.01).applyQuaternion(w.q).add(w.pos); m.quaternion.copy(w.q); C.scene.add(m);
    falling.push({ o: m, v: new V3(0, 0, 0.6 + Math.random() * 0.4).applyQuaternion(w.q).add(new V3(0, -0.3, 0)), w: new V3(Math.random() * 10, Math.random() * 10, 0), life: 12, small: true });
  }
}
// a spent hull kicked out of the sawn-off, back over your shoulder
function hull(t, i) {
  const s = sockets(t)[i], w = sockWorld(t, s); if (!w) return;
  const o = BELT.spentShell(); o.quaternion.copy(w.q).multiply(tq.setFromAxisAngle(tv.set(1, 0, 0), Math.PI / 2)); o.position.copy(w.pos); C.scene.add(o);
  falling.push({ o, v: w.axis.clone().multiplyScalar(-2.2).add(new V3(0, 1.6, 0)), w: new V3(14, Math.random() * 6, 0), life: 10, small: true });
}

// ---- carriers: rounds on their way in
// { t: gun, type, kind, ammo (family), hand (or null), auto (desktop), obj, pieces, n, phase: 'hand'|'auto'|'seat', k, from, fromQ, sock }
function carrier(t, n, hand) {
  const r = info(t), s0 = sockets(t)[0];
  const m = BELT.inHand(r.type, t.kind, t, s0, n);
  C.scene.add(m.obj);
  const c = { t, type: r.type, kind: t.kind, ammo: BELT.ammoOf(t.kind), hand, wasHand: !!hand, auto: !hand, obj: m.obj, pieces: m.pieces, rounds: m.rounds, n, phase: hand ? 'hand' : 'auto', k: 0, cool: 0, from: new V3(), fromQ: new Q(), sock: 0 };
  carriers.push(c);
  return c;
}
function freeCarrier(c, fall = false) {
  const i = carriers.indexOf(c); if (i >= 0) carriers.splice(i, 1);
  if (c.hand && c.hand.rlA === c) c.hand.rlA = null;
  if (fall && c.obj.children.length) falling.push({ o: c.obj, v: c.hand?.vel ? c.hand.vel.clone().multiplyScalar(0.6) : new V3(), w: new V3(Math.random() * 6, Math.random() * 6, 0), life: 8 });
  else c.obj.removeFromParent();
}
// how far forward of the hand the lead end sits, and the hand's hold on it
const REACH = { mag: 0.06, box: 0.08, cart: 0.04, single: 0.1, cyl: 0.05, shell: 0.045, break: 0.045 };
let holdQ = null, hv = null;   // (made in init)
function handPose(c, pos, q) {
  const h = c.hand;
  q.copy(h.quat).multiply(holdQ.setFromAxisAngle(hv.set(1, 0, 0), c.type === 'mag' ? -0.25 : -0.12));
  pos.copy(h.pos).addScaledVector(hv.set(0, 0, -1).applyQuaternion(h.quat), c.kind === 'crossbow' ? 0.2 : REACH[c.type] ?? 0.05);
}
// the gun this carrier is for: in the other hand (or, done for you, its own gun)
function targetGun(c) {
  if (c.auto) return c.t;
  const o = otherHand(c.hand), t = gunIn(o);
  return t && BELT.ammoOf(t.kind) === c.ammo ? t : null;
}
// which socket on this gun will take a round now (index), or -1
function wantsRound(t, c) {
  const r = info(t), S = sockets(t);
  switch (r.type) {
    case 'mag': case 'box': return 0;
    case 'single': case 'cart': return t.ammo < 1 ? 0 : -1;
    case 'shell': return t.ammo < r.cap ? 0 : -1;
    case 'cyl': return r.open && r.sw > 0.85 && t.ammo < r.cap ? 0 : -1;
    case 'break': {
      if (!r.open || r.bk < 0.85) return -1;
      let best = -1, bd = 1e9;
      for (let i = 0; i < 2; i++) if (!r.ch[i]) { const w = sockWorld(t, S[i], sw1); const d = w ? w.entry.distanceTo(c.obj.position) : 1e9; if (d < bd) { bd = d; best = i; } }
      return best;
    }
  }
  return -1;
}
const SNAP = 0.09;
const ease = k => k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const sw0 = {}, sw1 = {};
function stepCarrier(c, dt) {
  c.cool -= dt;
  const t = targetGun(c);
  if (c.phase === 'hand') {
    handPose(c, c.obj.position, c.obj.quaternion);
    c.hand.magHeld = true;
    if (!t || c.cool > 0) return;
    const i = wantsRound(t, c); if (i < 0) return;
    const w = sockWorld(t, sockets(t)[i], sw0); if (!w) return;
    if (Math.min(w.entry.distanceTo(c.obj.position), w.pos.distanceTo(c.obj.position)) < SNAP) {
      c.phase = 'seat'; c.k = 0; c.sock = i; c.from.copy(c.obj.position); c.fromQ.copy(c.obj.quaternion);
      C.pulse(c.hand, 0.3, 20);
    }
    return;
  }
  if (!t || !C.hands().some(h => h.held?.tool === t)) { freeCarrier(c, true); return; }   // the gun's gone
  if (c.phase === 'auto') {   // (done for you) up from below the gun, or in from in front of it
    c.k += dt / 0.28;
    const i = wantsRound(t, c);
    if (i < 0) { if (c.k > 3) freeCarrier(c); return; }
    const w = sockWorld(t, sockets(t)[i], sw0); if (!w) return;
    const k = ease(Math.min(1, c.k));
    c.obj.quaternion.copy(w.q); c.obj.position.copy(w.entry).addScaledVector(w.axis, -0.14 * (1 - k));
    c.obj.visible = c.k > 0.05;
    if (c.k >= 1) { c.phase = 'seat'; c.k = 0; c.sock = i; c.from.copy(c.obj.position); c.fromQ.copy(c.obj.quaternion); }
    return;
  }
  // seating: lines up with the way in (under a tenth of a second), then slides home
  c.k += dt;
  const w = sockWorld(t, sockets(t)[c.sock], sw0); if (!w) return;
  const A = 0.08, B = 0.1;
  if (c.k < A) { const k = ease(c.k / A); c.obj.position.lerpVectors(c.from, w.entry, k); c.obj.quaternion.slerpQuaternions(c.fromQ, w.q, k); }
  else { const k = ease(Math.min(1, (c.k - A) / B)); c.obj.quaternion.copy(w.q); c.obj.position.lerpVectors(w.entry, w.pos, k); if (k >= 1) accept(t, c); }
  if (c.hand) c.hand.magHeld = true;
}
// it's in
function accept(t, c) {
  const r = info(t), gh = handOf(t);
  const tick = (a, b) => { if (c.hand) C.pulse(c.hand, a, 30); if (gh) C.pulse(gh, b, 25); };
  posed.add(t);
  switch (r.type) {
    case 'mag': case 'box': case 'single': case 'cart': {
      const m = t.mesh.userData.mag;
      if (r.magIn && m?.visible && r.type !== 'single') { dropCopy(t, pushFor(r.type)); if (r.type === 'cart') C.onEject?.(t); C.sfx.magOut(); }   // the old one's pushed out
      r.magIn = true; if (m) m.visible = true;
      C.sfx.magIn(); tick(0.6, 0.5);
      if (r.type === 'mag') {
        t.ammo = r.cap + (r.chambered ? 1 : 0);
        if (r.locked) { r.locked = false; r.chambered = true; t.ammo = r.cap; setTimeout(() => C.sfx.rack(), 120); }   // the slide runs forward
      } else { t.ammo = r.type === 'box' ? r.cap : 1; r.chambered = true; }
      freeCarrier(c);
      break;
    }
    case 'shell': {
      t.ammo++; r.loadT = 1.6;
      if (t.kind === 'launcher') r.chambered = true;
      C.sfx.shellIn(); tick(0.35, 0.25);
      c.pieces.pop()?.removeFromParent(); c.n--;
      if (c.n <= 0 || t.ammo >= r.cap && !c.hand) freeCarrier(c, c.n > 0);
      else if (!c.hand && c.wasHand) freeCarrier(c, true);   // (let go while one went in: the rest drop)
      else { c.phase = c.hand ? 'hand' : 'auto'; c.k = 0; c.cool = 0.14; }
      break;
    }
    case 'break': {
      r.ch[c.sock] = 'live'; t.ammo = r.ch.filter(x => x === 'live').length;
      C.sfx.shellIn(); tick(0.35, 0.25);
      c.pieces.pop()?.removeFromParent(); c.n--;
      if (!r.ch.includes(null) && !c.auto) r.shutT = 1.1;   // both in: it snaps shut by itself in a moment, if you don't
      if (c.n <= 0 || !c.hand && c.wasHand) freeCarrier(c, c.n > 0); else { c.phase = c.hand ? 'hand' : 'auto'; c.k = 0; c.cool = 0.1; }
      break;
    }
    case 'cyl': {
      t.ammo = r.cap; if (!c.auto) r.shutT = 0.8;
      C.sfx.shellIn(); setTimeout(() => C.sfx.shellIn(), 50); tick(0.5, 0.35);
      // the rounds stay in the cylinder; the empty loader comes away and drops
      c.rounds?.removeFromParent();
      if (c.hand) c.hand.rlA = null;
      const i = carriers.indexOf(c); if (i >= 0) carriers.splice(i, 1);
      falling.push({ o: c.obj, v: new V3(0, -0.4, 0), w: new V3(3, 2, 0), life: 6 });
      break;
    }
  }
}

// ---- the free hand squeezes: true if it took something (off the belt, or the slide)
export function grab(h) {
  if (!on() || !C.inVR() || h.held || h.rlA) return false;
  const o = otherHand(h), t = gunIn(o);
  if (!t) return false;
  const r = info(t);
  // the back of the slide (or the charging handle), to work it by hand
  if (r.type === 'mag' && (r.locked || !r.chambered)) {
    t.mesh.updateMatrixWorld(true);
    const mz = t.def.muzzle ?? [0, 0.04, -0.2], p = tv.set(0, mz[1], 0.02).applyMatrix4(t.mesh.matrixWorld);
    if (p.distanceTo(h.pos) < 0.07) { h.rlA = { rack: true, t, at: h.pos.clone(), done: false }; C.pulse(h, 0.3, 20); return true; }
  }
  const p = BELT.nearest(h.pos);
  if (!p) return false;
  // a full holster nearer than the pouch: that's what you're reaching for
  for (const hs of C.holsters?.() ?? []) if (hs.tool && C.holsterPos(hs, tv2).distanceTo(h.pos) < p.d) return false;
  const room = r.type === 'shell' ? Math.max(1, r.cap - t.ammo) : r.type === 'break' ? Math.max(1, r.ch.filter(x => x !== 'live').length) : 1;
  const n = r.type === 'shell' ? Math.min(3, room) : r.type === 'break' ? Math.min(2, room) : 1;
  const c = carrier(t, n, h);
  h.rlA = c;
  handPose(c, c.obj.position, c.obj.quaternion);
  BELT.pull(p.i); pouchSound(); C.pulse(h, 0.5, 35);
  return true;
}
// grip let go: true if it was holding something of ours
export function letGo(h) {
  const c = h.rlA; if (!c) return false;
  h.rlA = null; h.magHeld = false;
  if (c.rack) return true;
  if (c.phase === 'seat') { c.auto = true; c.hand = null; return true; }   // already going in: it finishes
  if (BELT.nearest(h.pos, 0.1)) { freeCarrier(c); pouchSound(); return true; }   // back in the pouch
  freeCarrier(c, true);   // dropped (the belt has more)
  return true;
}
function stepRack(h, a) {
  h.magHeld = true;
  const t = a.t, r = info(t); if (a.done || handOf(t) !== otherHand(h)) return;
  t.mesh.updateMatrixWorld(true); t.mesh.getWorldQuaternion(tq);
  const pulled = tv2.subVectors(h.pos, a.at).dot(tv.set(0, 0, 1).applyQuaternion(tq));
  if (pulled > 0.03) {
    a.done = true; r.locked = false; C.sfx.rack(); C.pulse(h, 0.5, 30); const g = handOf(t); if (g) C.pulse(g, 0.4, 25);
    if (r.magIn && t.ammo > 0) r.chambered = true;
  }
}

// ---- desktop (or no hand free): the whole reload done for you
function auto(h, t) {
  const r = info(t);
  if (r.auto) return;
  const full = r.type === 'mag' ? r.magIn && t.ammo >= r.cap + 1 : r.type === 'box' ? r.magIn && t.ammo >= r.cap : r.type === 'single' || r.type === 'cart' ? t.ammo >= 1 && r.magIn : r.type === 'cyl' ? t.ammo >= r.cap && !r.open : r.type === 'break' ? t.ammo >= 2 && !r.open : t.ammo >= r.cap;
  if (full) { C.sfx.dry(); return; }
  r.auto = { h, k: 0, stage: 0, c: null };
}
function stopAuto(t) { const r = t.rl; if (!r?.auto) return; if (r.auto.c && carriers.includes(r.auto.c)) freeCarrier(r.auto.c); r.auto = null; }
function stepAuto(t, r, dt) {
  const a = r.auto; a.k += dt;
  const busy = a.c && carriers.includes(a.c);
  const go = n => { a.c = carrier(t, n, null); a.k = 0; };
  switch (r.type) {
    case 'mag': case 'box': case 'cart': case 'single':
      if (a.stage === 0) { if (r.magIn && r.type !== 'single' && !(r.type === 'cart' && t.ammo > 0)) eject(a.h, t); a.stage = 1; a.k = 0; }
      else if (a.stage === 1 && a.k > 0.25) { go(1); a.stage = 2; }
      else if (a.stage === 2 && !busy) r.auto = null;
      break;
    case 'shell':
      if (!busy && a.k > 0.08) { if (t.ammo >= r.cap) { r.auto = null; if (!r.chambered) cycle(a.h, t, true); } else go(1); }
      break;
    case 'cyl': case 'break':
      if (a.stage === 0) { if (!r.open) open(a.h, t); a.stage = 1; a.k = 0; }
      else if (a.stage === 1 && a.k > 0.4) { go(r.type === 'cyl' ? 1 : r.ch.filter(x => !x).length || 1); a.stage = 2; }
      else if (a.stage === 2 && !busy) { a.stage = 3; a.k = 0; }
      else if (a.stage === 3 && a.k > 0.25) { shut(a.h, t); r.auto = null; }
      break;
  }
}

// ---- every frame, after the hands have moved
const FLICK = 7.5;
let lastLook = null;
export function tick(dt) {
  if (!C) return;
  for (let i = falling.length - 1; i >= 0; i--) {   // things falling: a little bounce, then they lie there
    const f = falling[i], o = f.o;
    if (f.slide > 0) { const s = Math.min(f.slide, dt * 0.5); f.slide -= s; o.position.addScaledVector(f.dir, s); if (f.slide > 0) continue; }
    f.v.y -= 9.8 * dt; o.position.addScaledVector(f.v, dt);
    tq.setFromEuler(EUL.set(f.w.x * dt, f.w.y * dt, f.w.z * dt)); o.quaternion.multiply(tq);
    const fl = C.floorAt?.(o.position) ?? 0;
    if (o.position.y < fl + 0.015) { o.position.y = fl + 0.015; if (Math.abs(f.v.y) > 0.6) { f.v.y *= -0.3; f.v.x *= 0.5; f.v.z *= 0.5; f.w.multiplyScalar(0.4); if (f.small) C.sfx.casings?.(0); } else { f.v.set(0, 0, 0); f.w.set(0, 0, 0); } }
    if ((f.life -= dt) <= 0 || falling.length > 40 && i === 0) { o.removeFromParent(); falling.splice(i, 1); }
  }
  const hs = C.hands();
  for (const h of hs) h.magHeld = false;
  if (!on()) {   // reloading off: everything back as it was, no belt
    for (const c of [...carriers]) freeCarrier(c);
    for (const h of hs) { h.rlA = null; hideCount(h); const t = gunIn(h); if (t?.rl) { t.rl = null; t.ammo = undefined; if (t.mesh.userData.mag) t.mesh.userData.mag.visible = true; } }   // (switched back on: full and shut)
    for (const t of posed) { reset(t); t.rl = null; t.ammo = undefined; }
    posed.clear();
    BELT.update(dt, null, 0, false);
    return;
  }
  // the belt: the ammo for the gun in your hand (or the last one you held)
  for (const h of hs) { const t = gunIn(h); if (t) { lastLook = lookFor(t); break; } }
  if (C.inVR() && C.started?.()) BELT.update(dt, C.headPos(), beltYaw(), true, lastLook ?? null);
  else BELT.update(dt, null, 0, false);

  for (const h of hs) {
    const t = h.held?.type === 'tool' ? h.held.tool : null;
    if (t) { t.dryT = (t.dryT ?? 0) - dt; if (reloadable(t)) { info(t); gunTick(h, t, t.rl, dt); drawCount(h, t); } } else hideCount(h);
    if (h.rlA?.rack) stepRack(h, h.rlA);
  }
  for (const c of [...carriers]) stepCarrier(c, dt);
  for (const t of [...posed]) pose(t, dt);
}
// your body's facing, held steady while you look straight down at the belt
function beltYaw() {
  const d = C.camera.getWorldDirection(tv3);
  if (Math.abs(d.y) < 0.92 || beltYaw.y === undefined) beltYaw.y = C.bodyYaw();
  return beltYaw.y;
}
// a held gun: flicks, the pump, timers, what the tutorial sees
function gunTick(h, t, r, dt) {
  if (r.auto) { r.auto.h = h; stepAuto(t, r, dt); }
  // how fast the gun's turning, in its own frame (flicks)
  const q = t.aimQ ?? h.quat;
  if (r.prevQ && dt > 0) {
    tq.copy(r.prevQ).invert().premultiply(q);   // this frame's turn, in the world
    if (tq.w < 0) { tq.x = -tq.x; tq.y = -tq.y; tq.z = -tq.z; tq.w = -tq.w; }
    const ang = 2 * Math.acos(Math.min(1, tq.w)), s = Math.sqrt(Math.max(1e-9, 1 - tq.w * tq.w));
    tv.set(tq.x / s, tq.y / s, tq.z / s).multiplyScalar(ang / dt);
    tq2.copy(q).invert(); tv.applyQuaternion(tq2);   // into the gun's frame
    r.w.lerp(tv, 0.6);
  }
  (r.prevQ ??= new Q()).copy(q);
  r.flick = Math.max(0, r.flick - dt);
  if (C.inVR() && r.flick <= 0 && !r.auto) {
    if (r.type === 'cyl') {
      if (!r.open && t.ammo < r.cap && (r.w.z > FLICK || r.w.y > FLICK)) open(h, t);   // a flick to the left: out it swings
      else if (r.open && r.sw > 0.6 && (r.w.z < -FLICK || r.w.y < -FLICK)) shut(h, t);   // to the right: in
    } else if (r.type === 'break') {
      if (!r.open && t.ammo < 2 && r.w.x < -FLICK) open(h, t);   // muzzle snapped down: it breaks open
      else if (r.open && r.bk > 0.6 && r.w.x > FLICK) shut(h, t);   // and up: shut
    }
  }
  if (r.shutT > 0 && (r.shutT -= dt) <= 0 && r.open) shut(h, t);
  // the shotgun's pump under your other hand
  if (t.kind === 'shotgun' && t.support && C.inVR()) {
    tv.set(0, 0, -1).applyQuaternion(q);
    const along = tv2.subVectors(t.support.pos, h.pos).dot(tv);
    if (r.supH !== t.support) { r.supH = t.support; r.pumpBase = along; r.pumpSt = 0; }
    r.pumpBase = Math.max(r.pumpBase, along);
    const off = Math.max(0, Math.min(0.075, r.pumpBase - along));
    r.pump = off;
    if (r.pumpSt === 0 && off > 0.045) { r.pumpSt = 1; C.sfx.pump(); C.pulse(t.support, 0.45, 30); }
    else if (r.pumpSt === 1 && off < 0.018) { r.pumpSt = 0; C.pulse(t.support, 0.5, 30); C.pulse(h, 0.3, 20); if (!r.chambered && t.ammo > 0) r.chambered = true; }
    if (off > 0) posed.add(t);
  } else if (t.kind === 'shotgun') { r.supH = null; r.pump = 0; }
  if (r.type === 'single' && !r.auto && t.mesh.userData.mag) t.mesh.userData.mag.visible = t.ammo > 0;   // fired: the rocket (bolt) is gone
  r.loadT = Math.max(0, r.loadT - dt);
  // what the tutorial (and the readout) sees: a reload under way
  const loading = carriers.some(c => c.t === t || (c.hand && targetGun(c) === t));
  r.st = r.auto ? 'auto' : !r.magIn && MAGLIKE.has(r.type) ? 'out' : r.open ? 'open' : r.type === 'single' && t.ammo < 1 && loading ? 'load' : (r.type === 'shell' && (r.loadT > 0 || !r.chambered && t.ammo > 0)) ? 'load' : loading ? 'load' : null;
}
// move the gun's pieces to match: pump, lever, cylinder, barrels
function pivot(g, px, py, pz, axis, ang) {
  const R = tq2.setFromAxisAngle(axis, ang); g.quaternion.copy(R);
  g.position.set(px, py, pz).sub(tv3.set(px, py, pz).applyQuaternion(R));
}
let AX = null, AZ = null;
function pose(t, dt) {
  const r = t.rl, P = t.mesh.userData.parts; if (!r) { posed.delete(t); return; }
  AX ??= new V3(1, 0, 0); AZ ??= new V3(0, 0, 1);
  if (t.npc || t.npcHand || t.npcHol) { reset(t); posed.delete(t); return; }
  const cyc = r.cyc > 0 ? Math.sin((1 - r.cyc) * Math.PI) : 0;
  r.cyc = Math.max(0, r.cyc - dt / 0.32);
  if (P?.pump) P.pump.position.z = Math.max(r.pump, cyc * 0.07);
  if (P?.lever) pivot(P.lever, 0, 0.004, -0.076, AX, cyc * 0.8);
  if (P?.cyl) { r.sw += ((r.open ? 1 : 0) - r.sw) * Math.min(1, dt * 22); if (Math.abs(r.sw - (r.open ? 1 : 0)) < 0.002) r.sw = r.open ? 1 : 0; const c = BELT.CYL[t.kind]; pivot(P.cyl, -c.R * 0.72, c.y - c.R, 0, AZ, 1.45 * ease(r.sw)); }
  if (P?.barrels) { r.bk += ((r.open ? 1 : 0) - r.bk) * Math.min(1, dt * 20); if (Math.abs(r.bk - (r.open ? 1 : 0)) < 0.002) r.bk = r.open ? 1 : 0; pivot(P.barrels, 0, 0.024, -0.066, AX, -0.62 * ease(r.bk)); }
  if (!r.open && r.sw === 0 && r.bk === 0 && r.cyc <= 0 && r.pump <= 0) { reset(t); posed.delete(t); }
}
function reset(t) {
  const P = t.mesh.userData.parts;
  if (P) for (const g of Object.values(P)) { g.position.set(0, 0, 0); g.quaternion.identity(); }
  if (t.rl) { t.rl.sw = t.rl.bk = 0; t.rl.pump = 0; }
  if (!on() && t.mesh.userData.mag) t.mesh.userData.mag.visible = true;
}
// let go of the gun: it stays as it is (magazine out, cylinder open...); a reload being done for you stops
export function dropped(t) { if (t?.rl?.auto) stopAuto(t); }
// ---- how many are left: a little readout on the back of the gun (yellow while it's being reloaded)
const counts = new Map();
function countFor(h) {
  let c = counts.get(h);
  if (!c) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.022), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.renderOrder = 5; C.scene.add(mesh);
    c = { cv, tex, mesh, key: '' }; counts.set(h, c);
  }
  return c;
}
function drawCount(h, t) {
  const c = countFor(h), r = t.rl;
  c.mesh.visible = true;
  const text = String(t.ammo), busy = !!r.st, key = text + (busy ? '*' : '');
  if (key !== c.key) {
    c.key = key; const g = c.cv.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.roundRect?.(14, 6, 100, 52, 12); g.fill();
    const low = t.ammo <= Math.max(1, Math.floor(r.cap / 4));
    g.fillStyle = busy ? '#ffd24a' : low ? '#ff5040' : '#f2f2ee';
    g.font = 'bold 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 34);
    c.tex.needsUpdate = true;
  }
  // on the back of the gun, just above it, facing you
  t.mesh.updateMatrixWorld(true);
  const mz = t.def.muzzle ?? [0, 0.04, -0.2];
  c.mesh.position.set(0, mz[1] + 0.035, 0.035).applyMatrix4(t.mesh.matrixWorld);
  t.mesh.getWorldQuaternion(c.mesh.quaternion);
}
function hideCount(h) { const c = counts.get(h); if (c) c.mesh.visible = false; }
export function clear() {
  for (const f of falling) f.o.removeFromParent(); falling.length = 0;
  for (const c of [...carriers]) freeCarrier(c);
  for (const h of C?.hands?.() ?? []) h.rlA = null;
}
// (for tests)
export const belt = BELT;
export { KIND, sockets, sockWorld, carriers };
