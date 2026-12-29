// [v71] Boss fights: THE BUTCHER on Kessler's kill floor, THE JUGGERNAUT at Halloran St., THE BRICK in the Pit.
// Each has its own moves, every one with a wind-up you can read and something you can do about it (step aside,
// duck, jump, parry, get something solid between you), its own weakness in the room, a second wind at half
// health, and its own lines (voice/: boss_<who>_<when>_NN; a subtitle until they're recorded).
import * as THREE from '../vendor/three.module.js';
let C = null, B = null, bar = null; const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), UP = V(0, 1, 0), PI = Math.PI;
const a0 = V(), a1 = V(), a2 = V(), a3 = V(), cl = (v, a, b) => Math.max(a, Math.min(b, v)), R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const ease = k => k * k * (3 - 2 * k), dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const stats = { fights: 0, wins: 0, losses: 0, moves: {}, landed: 0, dodged: 0, crashed: 0, hooked: 0, plates: 0, leaps: 0 };
export const fx = [], bits = [];
export const DEF = {
  butcher: { map: 'meatplant', type: 'butcher', name: 'THE BUTCHER', sub: "Kessler Packing. He's still on shift.", hp: 1500, speed: 1.35, range: 1.05, kit: ['axe', 'shotgun', 'machete'], reward: 40,
    tip: 'He throws a hook: step aside. Get him to walk into the hook line, or to charge a wall.' },
  juggernaut: { map: 'subway', type: 'juggernaut', name: 'THE JUGGERNAUT', sub: 'Halloran St. No trains but the one that kills him.', hp: 1500, speed: 1.1, range: 1.0, kit: ['shotgun', 'sledge', 'pistol'], reward: 50,
    tip: 'Bullets bounce off his plates. Make him charge into something, or get him on the tracks and call the train.' },
  brick: { map: 'ring', type: 'brick', name: 'THE BRICK', sub: 'Main event. No rules.', hp: 850, speed: 1.15, range: 0, kit: [], reward: 40,
    tip: 'Get your hands up, or knock his punches aside. When he winds up big, get out of the way.' },
};
export function init(ctx) { C = ctx; }
export const on = () => !!B && !B.over;
export const now = () => B;
export const mine = d => !!B && B.d === d;
let saved = null;
export const record = k => { try { saved ??= JSON.parse(localStorage.getItem('goreLabBosses') || '{}') || {}; } catch { saved = {}; } return saved[k] ??= { wins: 0, best: 0 }; };
const keep = () => { try { localStorage.setItem('goreLabBosses', JSON.stringify(saved)); } catch { /* private */ } };
export const label = k => { const r = record(k); return DEF[k].name + (r.wins ? '   · BEATEN' + (r.best ? ' ' + clock(r.best) : '') : ''); };
const clock = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

// ------------------------------------------------------------ the bar across the top
function buildBar() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.244), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
  m.renderOrder = 998; m.visible = false; m.layers.set(C.eyes); C.camera.add(m); bar = { g: cv.getContext('2d'), tex, m, key: '', trail: 1, a: 0 };
}
function drawBar(dt) {
  if (!bar) buildBar(); const want = B && !B.hush ? 1 : 0; bar.a += cl(want - bar.a, -dt * 1.5, dt * 2.5); bar.m.visible = bar.a > 0.01 && C.playing(); if (!bar.m.visible) return;
  bar.m.material.opacity = bar.a; bar.m.position.set(0, C.inVR() ? 0.52 : 0.98, -2.2); if (!B) return;
  const k = cl(B.d.hp / B.d.maxHp, 0, 1); bar.trail = Math.max(k, bar.trail - dt * (bar.trail - k > 0.002 ? 0.22 : 1)); const pl = B.plates ? B.plates.left : -1, key = Math.round(k * 600) + '|' + Math.round(bar.trail * 600) + '|' + pl + B.rage + (B.dazed > 0);
  if (key === bar.key) return; bar.key = key; const g = bar.g, x = 92, w = 840, y = 70, h = 26; g.clearRect(0, 0, 1024, 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = '900 40px Helvetica, Arial, sans-serif'; g.lineWidth = 9; g.strokeStyle = 'rgba(8,9,11,.9)'; g.fillStyle = B.dazed > 0 ? '#ffd45a' : B.rage ? '#ff5a42' : '#efe9df'; const t = B.dazed > 0 ? B.def.name + '  ·  WIDE OPEN' : B.def.name; g.strokeText(t, 512, 34); g.fillText(t, 512, 34);
  g.fillStyle = 'rgba(8,9,11,.82)'; g.fillRect(x - 5, y - 5, w + 10, h + 10); g.fillStyle = '#efe0c8'; g.fillRect(x, y, w * bar.trail, h);
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, B.rage ? '#ff4a30' : '#d3231c'); q.addColorStop(1, B.rage ? '#9a1208' : '#7c0f0c'); g.fillStyle = q; g.fillRect(x, y, w * k, h); g.fillStyle = 'rgba(8,9,11,.8)'; g.fillRect(x + w / 2 - 2, y, 4, h);
  if (pl > 0) for (let i = 0; i < pl; i++) { const px = 512 + (i - (pl - 1) / 2) * 46; g.fillStyle = '#9fb0c0'; g.strokeStyle = '#0a0c0f'; g.lineWidth = 5; g.beginPath(); g.moveTo(px - 15, 104); g.lineTo(px + 15, 104); g.lineTo(px + 13, 118); g.lineTo(px, 126); g.lineTo(px - 13, 118); g.closePath(); g.stroke(); g.fill(); }
  bar.tex.needsUpdate = true;
}

// ------------------------------------------------------------ what he says
export function speak(when, o = {}) { if (!B) return false; const t = C.now(); if (!o.now && B.sayT > t) return false; const ok = C.say(B.d, 'boss_' + B.key + '_' + when, { boss: true, now: true, far: 45, ...o }); if (ok) B.sayT = t + (o.gap ?? 4.5); return ok; }

// ------------------------------------------------------------ starting and stopping
export function start(key) {
  const D = DEF[key]; if (!D || !C.maps()[D.map]) return false;
  if (C.online()) { C.banner('NOT ONLINE', 'Boss fights are for one player for now', 2.5); return false; }
  if (C.map() !== D.map) C.setMap(D.map);
  C.empty(); C.fresh(); clear(); stats.fights++;
  const A = ARENA[key](); if (A.crowd) C.crowd(); const d = C.spawn(A.boss[0], A.boss[1], D.type);
  B = { key, def: D, d, t: 0, cd: 2.4, mv: null, mt: 0, rage: false, low: false, dazed: 0, hp: 0, sayT: 0, arena: A, over: false, stuckT: 0, last: V(), told: new Set(), crash: 0, hookCd: 0, idle: 0, kit: [], lineT: 9 };
  d.brain = B; d.maxHp = d.hp = B.hp = D.hp; d.aggro = false; d.speed = D.speed; d.noPickup = true; d.hold = true;
  if (key !== 'brick') { C.fighter(d); d.fight.range = D.range * d.s; d.fight.close = 0.42 * d.s; } B.own = key !== 'brick'; d.brainBusy = true;
  d.fight.pose = {}; if (key === 'juggernaut') plateUp(d); if (key === 'butcher') apron(d);
  const P = C.P; P.hp = 100; C.place(A.you[0], A.you[1], Math.atan2(-(A.boss[0] - A.you[0]), -(A.boss[1] - A.you[1])));
  D.kit.forEach((k, i) => { const s = A.kit?.[i]; if (s) B.kit.push(C.makeTool(k, s[0], s[1], s[2])); });
  d.yaw = Math.atan2(A.you[0] - A.boss[0], A.you[1] - A.boss[1]); A.on?.(); if (bar) { bar.trail = 1; bar.key = ''; }
  B.intro = 3.4; C.banner(D.name, D.sub, 3.2); C.sfx.wave?.(); C.score('boss'); return true;
}
export function clear() {
  for (const q of fx) q.m.removeFromParent(); for (const q of bits) q.m.removeFromParent(); fx.length = bits.length = 0; if (hook) hookOff();
  if (B) { B.arena.off?.(); for (const t of B.kit) if (!t.held && C.tools().includes(t)) C.removeTool(t); if (B.d) { B.d.brain = null; B.d.brainBusy = false; B.d.fixedBase = false; B.d.drive = null; } } B = null;
}
// you went down (main.js, playerDie). true: the banner's been seen to
export function died() { if (!B || B.over) return false; B.over = true; B.lost = true; stats.losses++; B.sayT = 0; speak('kill'); C.banner('YOU LOST', B.def.name + ' had ' + Math.max(1, Math.round(B.d.hp / B.d.maxHp * 100)) + '% left', 3.5); return true; }
function won() {
  B.over = true; stats.wins++; const r = record(B.key), s = B.t, first = !r.wins; r.wins++; const best = !r.best || s < r.best; if (best) r.best = Math.round(s * 10) / 10; keep();
  const n = B.def.reward * (first ? 2 : 1); C.reward(n); B.sayT = 0; speak('death', { dead: true }); C.freeze(0.2, 1, B.d); C.trick('BOSS DOWN', 60, B.d, true);
  C.banner(B.def.name + ' IS DEAD', clock(s) + (best && !first ? ' · new best' : '') + ' · +' + n + ' kills to spend', 5); C.score('bossdown'); B.d.boss = null; B.end = 7; if (B.d.fight) B.d.fight.boss = false;
}

// ------------------------------------------------------------ moving him about
const own = n => { B.d.hp -= n; B.hp = B.d.hp; };   // (what the room does to him isn't doubled for his being dazed)
const me = () => B.d.p.pelvis.pos, yawTo = p => Math.atan2(p.x - me().x, p.z - me().z), away = () => dist2(C.head(), me()), floorOf = () => B.d.base ?? 0;
const stay = yaw => { const d = B.d; (B.at ??= V()).copy(d.root); d.drive = B.at; d.driveK = 1; d.faceYaw = yaw; };
const go = (p, k) => { const d = B.d; (B.to ??= V()).copy(p); d.drive = B.to; d.driveK = k; };
const free = () => { B.d.drive = null; B.d.goal = null; B.d.goalSpeed = 1; B.d.faceYaw = null; };
function pose(o, snap = 1.6) { const f = B.d.fight, p = f.pose; for (const k in p) if (!(k in o)) delete p[k]; for (const k in o) p[k] = o[k]; f.snap = snap; }
const mix = (a, b, k) => { const o = {}; for (const n in b) { const q = a[n] ?? b[n]; o[n] = [0, 1, 2].map(i => q[i] + (b[n][i] - q[i]) * k); } return o; };
const facing = (deg = 40) => { const d = Math.atan2(Math.sin(yawTo(C.head()) - B.d.yaw), Math.cos(yawTo(C.head()) - B.d.yaw)); return Math.abs(d) < deg * PI / 180; };
const tell = (k, text) => { if (B.told.has(k)) return; B.told.add(k); C.note(text, 3.5); };
export function daze(secs, why) {
  if (!B || B.over) return; if (B.mv?.stop) B.mv.stop(); B.mv = null; B.dazed = Math.max(B.dazed, secs); B.cd = 0.5; B.d.fixedBase = false; if (B.key === 'brick') { B.d.fight.phase = 'guard'; B.d.fight.combo.length = 0; }
  if (why) C.trick(why, 20, B.d); C.sfx.bash(B.d.p.head.pos);
}
// he's hit you (or not: turned aside, or you'd gone). n: how hard; push: which way you go
function strike(n, o = {}) {
  const was = C.parried(), h0 = C.P.hp; C.hit(B.d, o.cut ? { def: { blunt: false }, kind: 'machete', b: B.d.p.rHand } : null, n * (B.rage ? 1.2 : 1));
  if (C.parried() > was) { daze(1.9, 'PARRIED A BOSS'); return false; }
  stats.landed++; if (o.push) shove(o.push[0], o.push[1], o.push[2]); C.pulse(1, 160); return C.P.hp < h0;
}
const shove = (v, up, at = me()) => { const h = C.head(), P = C.P, dx = h.x - at.x, dz = h.z - at.z, L = Math.hypot(dx, dz) || 1; P.vx += dx / L * v; P.vz += dz / L * v; if (up) { P.vy = Math.max(P.vy, up); P.onGround = false; } };
const quake = (at, k) => { const q = C.head().distanceTo(at); if (q < 9) C.pulse(Math.min(1, k * (1 - q / 10)), 120); };

// ------------------------------------------------------------ dust, and the ring that runs out along the floor
let dustT = null, ringT = null;
const tex = (w, fn) => { const c = document.createElement('canvas'); c.width = c.height = w; fn(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const dustTex = () => dustT ??= tex(128, (g, w) => { for (let i = 0; i < 26; i++) { const x = w / 2 + R(-26, 26), y = w / 2 + R(-26, 26), r = R(12, 34), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(178,170,158,.16)'); q.addColorStop(1, 'rgba(178,170,158,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); } });
const ringTex = () => ringT ??= tex(512, (g, w) => { for (let i = 0; i < 420; i++) { const a = R(0, PI * 2), r = R(0.74, 0.95) * w / 2, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, s = R(6, 22) * (1.2 - Math.abs(r / (w / 2) - 0.88) * 3), q = g.createRadialGradient(x, y, 0, x, y, Math.max(2, s)); q.addColorStop(0, 'rgba(196,188,174,.30)'); q.addColorStop(1, 'rgba(196,188,174,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); } });
function dust(at, n = 6, k = 1) { for (let i = 0; i < n && fx.length < 60; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex(), transparent: true, depthWrite: false, opacity: 0.7, rotation: R(0, 6) })); m.position.copy(at).add(a3.set(R(-0.3, 0.3), 0.1, R(-0.3, 0.3))); C.scene.add(m); const a = R(0, PI * 2), v = R(0.5, 1.9) * k; fx.push({ m, t: 0, T: R(0.7, 1.3), v: V(Math.cos(a) * v, R(0.2, 0.9) * k, Math.sin(a) * v), s0: 0.3 * k, s1: R(0.9, 1.6) * k }); } }
function wave(at, max, n, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, opacity: 0.95, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.copy(at); m.position.y += 0.03; m.scale.setScalar(0.4); m.renderOrder = 4; C.scene.add(m); fx.push({ m, t: 0, T: max / 6.2, ring: true, max, n, hit: false, at: at.clone(), ...o }); }
function fxTick(dt) {
  for (let i = fx.length - 1; i >= 0; i--) { const q = fx[i]; q.t += dt; const k = q.t / q.T; if (k >= 1) { q.m.removeFromParent(); q.m.material.dispose(); if (q.ring) q.m.geometry.dispose(); fx.splice(i, 1); continue; }
    if (q.ring) { const r = 0.4 + (q.max - 0.4) * k; q.m.scale.setScalar(r); q.m.material.opacity = 0.95 * (1 - k * k); const h = C.head(), L = dist2(h, q.at), P = C.P; if (!q.hit && r >= L && L < q.max) { q.hit = true; if (Math.abs(P.y - q.at.y) < 0.7) { if (P.onGround && P.y - q.at.y < 0.16) { C.hurt(q.n); shove(3.4, 2.6, q.at); C.pulse(1, 220); stats.landed++; } else { stats.dodged++; C.trick('JUMPED IT', 10, B?.d); } } } continue; }
    q.m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.exp(-dt * 2.4)); q.m.scale.setScalar(q.s0 + (q.s1 - q.s0) * Math.sqrt(k)); q.m.material.opacity = 0.7 * (1 - k); }
  // plates knocked off him: they fall, clatter and lie there
  for (const q of bits) { if (q.still) continue; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotateOnWorldAxis(q.ax, q.w * dt); const f = C.floorAt(q.m.position) + 0.05; if (q.m.position.y < f) { q.m.position.y = f; if (q.v.y < -0.8) C.sfx.impact('metal', q.m.position, cl(-q.v.y / 7, 0.15, 0.8)); q.v.y *= -0.3; q.v.x *= 0.55; q.v.z *= 0.55; q.w *= 0.4; if (Math.abs(q.v.y) < 0.35) { q.still = true; } } }
}

// ------------------------------------------------------------ the moves. go(t, dt): true when it's done
const RPOSE = { lHand: [-0.3, 1.12, 0.34], lElbow: [-0.36, 1.18, 0.04], rHand: [0.3, 1.2, 0.36], rElbow: [0.36, 1.2, 0.05] };
const sp = () => B.rage ? 1.32 : 1;
const M = {
  // straight down with the cleaver. Step to one side, or catch it.
  chop: { min: 0, max: 2.5, w: 3, make: () => { let hit = false, sw = false; const W = 0.82 / sp(), up = { rHand: [0.2, 2.05, -0.1], rElbow: [0.34, 1.78, -0.02], lHand: [-0.24, 1.42, 0.5], lElbow: [-0.32, 1.28, 0.2], chest: [0, 1.36, -0.07], head: [0, 1.7, -0.06] }, dn = { rHand: [0.02, 0.62, 0.78], rElbow: [0.17, 0.98, 0.5], lHand: [-0.3, 1.0, 0.1], lElbow: [-0.36, 1.16, -0.1], chest: [0, 1.2, 0.26], head: [0, 1.48, 0.42], neck: [0, 1.36, 0.32] };
    return t => { if (t < W) { stay(yawTo(C.head())); pose(mix(RPOSE, up, ease(t / W)), 1.8); if (t < 0.05) speak('attack', { gap: 6 }); return; } const s = t - W; if (!sw) { sw = true; C.sfx.whoosh(me()); a0.set(Math.sin(B.d.yaw), 0, Math.cos(B.d.yaw)); B.to2 = me().clone().addScaledVector(a0, 0.6); }
      if (s < 0.2) go(B.to2, 2); else stay(B.d.yaw); pose(mix(up, dn, ease(cl(s / 0.15, 0, 1))), 4);
      if (!hit && s > 0.1) { hit = true; a0.copy(B.d.p.rHand.pos); if (away() < 1.18 * B.d.s && facing(34)) strike(34, { cut: true, push: [2.5, 0] }); else { stats.dodged++; } a1.set(Math.sin(B.d.yaw), 0, Math.cos(B.d.yaw)).multiplyScalar(1.4).add(me()); a1.y = floorOf(); C.sfx.impact('metal', a1, 0.9); C.sparks(a1, 14); quake(a1, 0.5); }
      return s > 1.05 / sp(); }; } },
  // round in a flat arc at head height: duck it, or be somewhere else
  sweep: { min: 0, max: 2.6, w: 2, make: () => { let hit = false, sw = false; const W = 0.66 / sp(), s0 = { rHand: [0.66, 1.2, -0.28], rElbow: [0.48, 1.32, -0.22], lHand: [-0.1, 1.2, 0.42], lElbow: [-0.3, 1.2, 0.2], chest: [0.06, 1.36, 0] }, s1 = { rHand: [0.3, 0.98, 0.76], rElbow: [0.34, 1.12, 0.4], lHand: [-0.42, 1.16, 0.06], lElbow: [-0.4, 1.2, -0.1], chest: [0, 1.32, 0.1] }, s2 = { rHand: [-0.56, 0.98, 0.42], rElbow: [-0.1, 1.12, 0.42], lHand: [-0.5, 1.1, -0.2], lElbow: [-0.42, 1.2, -0.2], chest: [-0.05, 1.3, 0.08] };
    return t => { if (t < W) { stay(yawTo(C.head())); pose(mix(RPOSE, s0, ease(t / W)), 1.8); return; } const s = t - W; if (!sw) { sw = true; C.sfx.whoosh(me()); tell('duck', 'DUCK the swing, or back off'); } stay(B.d.yaw); pose(s < 0.11 ? mix(s0, s1, s / 0.11) : mix(s1, s2, cl((s - 0.11) / 0.12, 0, 1)), 4);
      if (!hit && s > 0.1) { hit = true; if (away() < 1.3 * B.d.s && facing(75)) { if (C.head().y - C.P.y < 1.24) { stats.dodged++; C.trick('DUCKED IT', 10, B.d); } else strike(24, { cut: B.key === 'butcher', push: [3.4, 0] }); } else stats.dodged++; }
      return s > 0.8 / sp(); }; } },
  // a hook on a chain, and you on the end of it
  hook: { min: 3, max: 11, w: 3, make: () => { let out = false; const W = 0.95 / sp(), bk = { lHand: [-0.4, 1.78, -0.32], lElbow: [-0.44, 1.5, -0.2], rHand: [0.24, 1.2, 0.4], rElbow: [0.34, 1.2, 0.1], chest: [0, 1.36, -0.04] }, th = { lHand: [-0.1, 1.42, 0.78], lElbow: [-0.2, 1.36, 0.42], rHand: [0.34, 1.1, 0.0], rElbow: [0.38, 1.2, -0.12], chest: [0, 1.32, 0.12] }, rl = { lHand: [-0.2, 1.16, 0.36], lElbow: [-0.34, 1.2, 0], rHand: [0.05, 1.2, 0.5], rElbow: [0.26, 1.2, 0.2] };
    return Object.assign((t, dt) => { stay(yawTo(C.head())); if (t < W) { pose(mix(RPOSE, bk, ease(t / W)), 1.7); if (!hook) hookOn(); hook.spin = t; hookHeld(t); tell('hook', 'HOOK: step aside, or knock it out of the air'); return; }
      if (!out) { out = true; hookThrow(); C.sfx.whoosh(me()); } pose(hook?.ph === 'pull' || hook?.ph === 'back' ? rl : th, 3); hookTick(dt); if (!hook) return true; return t > W + 5; }, { stop: hookOff }); } },
  // everything he weighs, in a straight line. Get something solid behind you, then don't be there.
  charge: { min: 3.2, max: 16, w: 3, make: () => { let dir = null, hit = false, slow = 0, run = 0; const W = 1.05 / sp(), j = B.key === 'juggernaut', br = B.key === 'brick', lo = { lHand: [-0.2, 1.2, 0.36], lElbow: [-0.36, 1.12, 0.24], rHand: [0.2, 1.14, 0.3], rElbow: [0.4, 1.06, 0.16], chest: [0, 1.22, 0.22], neck: [0, 1.36, 0.32], head: [0, 1.42, 0.44] }, arm = { lHand: [-0.7, 1.3, 0.24], lElbow: [-0.46, 1.32, 0.12], rHand: [0.7, 1.3, 0.24], rElbow: [0.46, 1.32, 0.12], chest: [0, 1.34, 0.12] };
    return (t, dt) => { const d = B.d; if (t < W) { stay(yawTo(C.head())); pose(mix(RPOSE, br ? arm : lo, ease(t / W)), 1.8); B.scuff = (B.scuff ?? 0) - dt; if (B.scuff <= 0) { B.scuff = 0.32; const p = d.p.rFoot.pos; C.sfx.stepBig(p, 0.8); a0.copy(p); a0.y = floorOf(); dust(a0, 3, 0.7); } if (t < 0.05) { speak(j ? 'attack' : 'taunt', { gap: 6 }); tell('charge', br ? 'He comes off the ropes: get out of the way' : 'CHARGE: move at the last moment. Walls hurt him'); } return; }
      if (!dir) { const h = C.head(); dir = V(h.x - me().x, 0, h.z - me().z).normalize(); B.last.copy(d.root); B.chT = 0; }
      const s = t - W; pose(br ? arm : lo, 2.4); d.stun = Math.min(d.stun, 0.15); go(a0.copy(me()).addScaledVector(dir, 5), (j ? 6.2 : 6.6) / (1.3 * d.speed));
      const v = dist2(d.root, B.last) / Math.max(dt, 1e-3); B.last.copy(d.root); run += v * dt; slow = s > 0.3 && v < 2.3 ? slow + dt : 0;
      if ((B.chT -= dt) <= 0) { B.chT = 0.24; a0.copy(me()); a0.y = floorOf(); C.sfx.stepBig(a0, 1); dust(a0, 2, 0.8); quake(a0, 0.35); }
      if (!hit && away() < 0.62 * d.s && Math.abs(C.P.y - floorOf()) < 1.0) { a0.copy(C.head()).sub(me()); if (a0.x * dir.x + a0.z * dir.z > -0.2) { hit = true; C.sfx.bash(C.head()); strike(j ? 38 : 30, {}); if (!B) return true; C.P.vx += dir.x * 7; C.P.vz += dir.z * 7; C.P.vy = Math.max(C.P.vy, 3.2); C.P.onGround = false; if (B.dazed > 0) return true; } }
      if (B.saw?.(d)) return true;
      if (slow > 0.09) { if (run > 1.6) crash(dir); else { free(); B.cd = 0.6; } return true; }
      if (run > 15 || s > 2.6 || (hit && s > 0.7)) { if (!hit) stats.dodged++; free(); B.cd = 0.8; return true; } }; } },
  // up on one leg and down: it runs out along the floor. Jump.
  stomp: { min: 0, max: 4.6, w: 2, make: () => { let hit = false; const W = 0.95 / sp(), br = B.key === 'brick', up = br ? { lHand: [-0.12, 2.0, 0.06], lElbow: [-0.3, 1.76, 0.02], rHand: [0.12, 2.0, 0.06], rElbow: [0.3, 1.76, 0.02], chest: [0, 1.4, -0.06], head: [0, 1.7, -0.06] } : { lHand: [-0.5, 1.36, 0.1], lElbow: [-0.42, 1.36, -0.02], rHand: [0.5, 1.36, 0.1], rElbow: [0.42, 1.36, -0.02], rFoot: [0.13, 0.6, 0.26], rKnee: [0.12, 0.98, 0.36], chest: [-0.05, 1.36, -0.05] },
      dn = br ? { lHand: [-0.1, 0.42, 0.6], lElbow: [-0.26, 0.72, 0.44], rHand: [0.1, 0.42, 0.6], rElbow: [0.26, 0.72, 0.44], chest: [0, 1.0, 0.36], neck: [0, 1.1, 0.5], head: [0, 1.16, 0.62], pelvis: [0, 0.76, -0.04], lKnee: [-0.16, 0.44, 0.24], rKnee: [0.16, 0.44, 0.24] } : { lHand: [-0.36, 0.94, 0.2], lElbow: [-0.38, 1.1, 0], rHand: [0.36, 0.94, 0.2], rElbow: [0.38, 1.1, 0], rFoot: [0.12, 0.05, 0.26], rKnee: [0.12, 0.46, 0.28], chest: [0, 1.26, 0.14] };
    return t => { stay(yawTo(C.head())); if (t < W) { pose(mix(RPOSE, up, ease(t / W)), 1.8); tell('jump', 'JUMP when it lands'); if (t < 0.05) speak('attack', { gap: 6 }); return; } const s = t - W; pose(mix(up, dn, ease(cl(s / 0.13, 0, 1))), 4); if (!hit && s > 0.13) { hit = true; a0.copy(me()).addScaledVector(a1.set(Math.sin(B.d.yaw), 0, Math.cos(B.d.yaw)), 0.3 * B.d.s); a0.y = floorOf(); land(a0, 5, 18); } return s > 0.9 / sp(); }; } },
  // one very big right hand (the Brick's). Miss it and he's wide open.
  haymaker: { min: 0, max: 2.0, w: 3, make: () => { let hit = false, sw = false; const W = 0.95 / sp(), bk = { rHand: [0.5, 1.34, -0.42], rElbow: [0.48, 1.36, -0.12], lHand: [-0.16, 1.46, 0.34], lElbow: [-0.28, 1.22, 0.16], chest: [0.06, 1.35, -0.05] }, th = { rHand: [-0.06, 1.34, 0.8], rElbow: [0.2, 1.4, 0.44], lHand: [-0.34, 1.14, -0.06], lElbow: [-0.36, 1.2, -0.16], chest: [-0.03, 1.32, 0.16], head: [0, 1.6, 0.2] };
    return t => { if (t < W) { stay(yawTo(C.head())); pose(mix(RPOSE, bk, ease(t / W)), 1.8); tell('hay', 'BIG RIGHT HAND: step back or knock it aside'); if (t < 0.05) speak('attack', { gap: 5 }); return; } const s = t - W; if (!sw) { sw = true; C.sfx.whoosh(me()); a0.set(Math.sin(B.d.yaw), 0, Math.cos(B.d.yaw)); B.to2 = me().clone().addScaledVector(a0, 0.7); } if (s < 0.22) go(B.to2, 2.4); else stay(B.d.yaw); pose(mix(bk, th, ease(cl(s / 0.14, 0, 1))), 4);
      if (!hit && s > 0.1) { hit = true; if (away() < 1.08 * B.d.s && facing(36)) { C.sfx.punch(10, true, C.head()); strike(28, { push: [5, 1.6] }); } else { stats.dodged++; daze(1.5, 'MADE HIM MISS'); return true; } } return s > 0.6; }; } },
  // you've got up somewhere he can't walk to: he comes anyway
  leap: { w: 0, make: () => { let d = B.d, from = null, to = null, y0, y1, last = V(), T = 0; const cr = { lHand: [-0.34, 0.9, -0.2], lElbow: [-0.38, 1.06, -0.2], rHand: [0.34, 0.9, -0.2], rElbow: [0.38, 1.06, -0.2], chest: [0, 1.16, 0.2], head: [0, 1.4, 0.34], pelvis: [0, 0.76, -0.06] }, fl = { lHand: [-0.3, 1.86, 0.2], lElbow: [-0.38, 1.6, 0.1], rHand: [0.3, 1.9, 0.2], rElbow: [0.38, 1.62, 0.1], lKnee: [-0.13, 0.66, 0.26], rKnee: [0.13, 0.7, 0.28], lFoot: [-0.13, 0.34, 0.02], rFoot: [0.13, 0.36, 0.02] };
    return Object.assign(t => { if (t < 0.5) { stay(yawTo(C.head())); pose(mix(RPOSE, cr, ease(t / 0.5)), 1.8); return; }
      if (!from) { const s = spot(); if (!s) { B.cd = 1; return true; } stats.leaps++; from = V(d.root.x, 0, d.root.z); to = s; y0 = d.base ?? 0; y1 = s.y; last.set(from.x, y0, from.z); T = 0.62 + dist2(from, to) * 0.055; d.fixedBase = true; d.seated = true; C.sfx.whoosh(me()); C.sfx.stepBig(me(), 1); a0.copy(me()); a0.y = y0; dust(a0, 6, 1); }
      const k = cl((t - 0.5) / T, 0, 1), H = 0.7 + Math.max(0, y1 - y0) * 0.55; a0.set(from.x + (to.x - from.x) * k, y0 + (y1 - y0) * k + Math.sin(k * PI) * H, from.z + (to.z - from.z) * k); a1.subVectors(a0, last); last.copy(a0); for (const p of d.all) if (!p.gone && !p.detached) { p.pos.add(a1); p.prev.add(a1); } d.root.x = a0.x; d.root.z = a0.z; d.base = a0.y; stay(yawTo(C.head())); pose(fl, 2.5);
      if (k >= 1) { d.fixedBase = false; d.seated = false; free(); a0.y = y1; land(a0, 4.2, 16); B.stuckT = 0; B.cd = 0.8; return true; } }, { stop: () => { d.fixedBase = false; d.seated = false; } }); } },
};
const LIST = { butcher: ['chop', 'sweep', 'hook', 'charge'], juggernaut: ['sweep', 'stomp', 'charge'], brick: ['haymaker', 'charge', 'stomp'] };
function land(at, r, n) { wave(at, r, n); dust(at, 10, 1.3); C.sfx.slam(at); C.sfx.thud(at); quake(at, 1); }
// head first into something that doesn't move
function crash(dir) {
  stats.crashed++; const at = B.d.p.chest.pos.clone().addScaledVector(dir, 0.3 * B.d.s); C.sfx.slam(at); C.sfx.bash(at); C.sparks(at, 12); a0.copy(at); a0.y = floorOf(); dust(a0, 10, 1.4); quake(at, 1);
  if (B.key === 'brick') { daze(1.4); return; } own(B.d.maxHp * 0.06); if (B.plates) crack('THROUGH HIS ARMOR'); daze(B.rage ? 2.8 : 3.4, 'RAN HIM INTO A WALL'); B.d.stagger(-dir.x, -dir.z, 0.6);
}
// somewhere next to you he can come down
function spot() {
  const h = C.head(), y = C.P.y, m = me(); let best = null, bd = 1e9; for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; for (const r of [1.5, 2.2]) { const x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, f = C.groundAt(x, z); if (Math.abs(f - C.groundAt(h.x, h.z)) > 0.45 || !C.navFree(x, z) || !C.clear(a0.set(x, f + 1.0, z), a1.copy(h).setY(f + 1.0))) continue; const q = Math.hypot(x - m.x, z - m.z); if (q < bd) { bd = q; best = V(x, f, z); } } }
  return best && Math.abs(best.y - y) < 1.4 ? best : null;
}

// ------------------------------------------------------------ the hook on its chain
let hook = null, hookG = null, linkG = null, ironM = null;
function hookOn() {
  hookG ??= (() => { const J = [[0, 0.16, 0], [0, 0.06, 0], [0, -0.04, 0.01], [0, -0.12, 0.06], [0, -0.13, 0.13], [0, -0.06, 0.18], [0, 0.02, 0.17]].map(p => V(...p)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(J), 36, 0.014, 9); })(); linkG ??= new THREE.TorusGeometry(0.022, 0.0065, 6, 12).scale(1, 1.5, 1);
  ironM ??= new THREE.MeshStandardMaterial({ color: 0x8b8f90, roughness: 0.42, metalness: 0.6 }); const m = new THREE.Mesh(hookG, ironM), ch = new THREE.InstancedMesh(linkG, ironM, 240); ch.frustumCulled = false; ch.count = 0; C.scene.add(m, ch); hook = { m, ch, ph: 'held', pos: V(), v: V(), t: 0, n: 0 };
}
function hookOff() { if (!hook) return; hook.m.removeFromParent(); hook.ch.removeFromParent(); hook.ch.dispose(); C.sfx.machine('chain', 'motor', null, 0); hook = null; }
const hm = new THREE.Matrix4(), hq = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), h1 = V(), h2 = V(), one = V(1, 1, 1);
function chain(a, b, sag) { const L = a.distanceTo(b), n = Math.min(240, Math.max(2, Math.floor(L / 0.05))); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; h1.lerpVectors(a, b, k); h1.y -= Math.sin(k * PI) * sag; h2.subVectors(b, a).normalize(); hq.setFromUnitVectors(UP, h2); hq2.setFromAxisAngle(UP, i & 1 ? PI / 2 : 0); hq.multiply(hq2); hook.ch.setMatrixAt(i, hm.compose(h1, hq, one)); } hook.ch.count = n; hook.ch.instanceMatrix.needsUpdate = true; }
function hookHeld(t) { const p = B.d.p.lHand.pos, a = t * 11, c = Math.cos(B.d.yaw), s = Math.sin(B.d.yaw); hook.pos.set(p.x + s * Math.cos(a) * 0.42, p.y + Math.sin(a) * 0.42, p.z + c * Math.cos(a) * 0.42); hook.m.position.copy(hook.pos); h2.subVectors(p, hook.pos).normalize(); hook.m.quaternion.setFromUnitVectors(UP, h2); chain(p, hook.pos, 0); }
function hookThrow() { const h = C.head(); hook.ph = 'out'; hook.t = 0; hook.pos.copy(B.d.p.lHand.pos); hook.v.set(h.x, h.y - 0.35, h.z).sub(hook.pos).normalize().multiplyScalar(B.rage ? 14 : 11.5); }
function hookTick(dt) {
  if (!hook) return; const H = hook, p = B.d.p.lHand.pos, h = C.head(); H.t += dt;
  if (H.ph === 'out') {
    a2.copy(H.pos); H.pos.addScaledVector(H.v, dt); H.v.y -= 1.2 * dt;
    for (const q of C.hands()) { const t = q.held?.type === 'tool' ? q.held.tool : null; if (!t || q.lost) continue; if (C.segSeg(a2, H.pos, t.a.pos, t.b.pos) < 0.024) { C.sfx.impact('metal', H.pos, 1); C.sparks(H.pos, 16); C.pulseH(q, 1, 90); C.trick('SWATTED THE HOOK', 18, B.d); H.ph = 'back'; H.t = 0; stats.dodged++; return hookDraw(p); } }
    a0.set(h.x, h.y - 0.72, h.z); if (C.segSeg(a2, H.pos, h, a0) < 0.075) { H.ph = 'pull'; H.t = 0; H.hits = B.hp; C.sfx.splat(H.pos); C.hurt(12); C.pulse(1, 260); stats.landed++; tell('pull', 'Hit him to make him let go'); speak('attack', { only: [1], gap: 3 }); }
    else if (!C.clear(a2, H.pos) || H.pos.y < floorOf() + 0.05 || H.t > 1.05) { if (H.t <= 1.05) { C.sfx.impact('metal', H.pos, 0.8); C.sparks(a2, 8); } H.ph = 'back'; H.t = 0; stats.dodged++; }
  } else if (H.ph === 'pull') {
    H.pos.set(h.x, h.y - 0.42, h.z); const L = away(), P = C.P, k = 5.2; if (L > 1.6) { P.vx = (me().x - h.x) / L * k; P.vz = (me().z - h.z) / L * k; if (P.onGround && Math.random() < dt * 3) { P.vy = 1.2; P.onGround = false; } }
    if (H.t > 1.7 || L <= 1.7 || H.hits - B.d.hp > B.d.maxHp * 0.03 || C.P.dead) { const got = L <= 1.8 && !C.P.dead; P.vx *= 0.2; P.vz *= 0.2; hookOff(); if (got) { B.next = 'chop'; B.cd = 0; } return; }
  } else { a0.subVectors(p, H.pos); const L = a0.length(), s = 15 * dt; if (L <= s + 0.15) { hookOff(); return; } H.pos.addScaledVector(a0, s / L); }
  hookDraw(p);
}
function hookDraw(p) { hook.m.position.copy(hook.pos); h2.subVectors(p, hook.pos).normalize(); hook.m.quaternion.setFromUnitVectors(UP, h2); chain(p, hook.pos, hook.ph === 'pull' ? 0.02 : 0.12); }

// ------------------------------------------------------------ what they wear
const std = (hex, r = 0.5, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: r, metalness: m, ...o });
// a plate bent round the body: w across, h tall, d the depth it's bent to, seen from both sides
function shell(w, h, dep, t = 0.012, o = {}) {
  const nx = 14, ny = 8, P = [], I = [], U = []; for (const k of [0, 1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, v = j / ny * 2 - 1, tp = 1 - (o.taper ?? 0) * (v < 0 ? -v : 0) - (o.top ?? 0) * Math.max(0, v), a = u * (o.wrap ?? 1.15), r = 1 + k * t / dep; P.push(Math.sin(a) / Math.sin(o.wrap ?? 1.15) * w / 2 * tp * (1 + k * t / (w / 2)), v * h / 2 + (o.neck ?? 0) * Math.max(0, v - 0.55) * -(1 - Math.abs(u)) * h * 0.4, (Math.cos(a) - Math.cos(o.wrap ?? 1.15)) / (1 - Math.cos(o.wrap ?? 1.15)) * dep * r + (o.belly ?? 0) * (1 - v * v) * (1 - u * u)); U.push((u + 1) / 2, (v + 1) / 2); }
  const n = (nx + 1) * (ny + 1), at = (k, i, j) => k * n + j * (nx + 1) + i; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [at(1, i, j), at(1, i + 1, j), at(1, i + 1, j + 1), at(1, i, j + 1)]; I.push(q[0], q[1], q[2], q[0], q[2], q[3]); const e = q.map(x => x - n); I.push(e[0], e[2], e[1], e[0], e[3], e[2]); }
  const edge = (a, b) => I.push(a, b, b + n, a, b + n, a + n); for (let i = 0; i < nx; i++) { edge(at(0, i, 0), at(0, i + 1, 0)); edge(at(0, i + 1, ny), at(0, i, ny)); } for (let j = 0; j < ny; j++) { edge(at(0, 0, j + 1), at(0, 0, j)); edge(at(0, nx, j), at(0, nx, j + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const G = {}, geo = (k, f) => G[k] ??= f();
let scuffT = null, apronT = null;
const scuffs = () => scuffT ??= tex(512, (g, w) => { g.fillStyle = '#5b636b'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,24,28' : '150,158,166'},${R(0.03, 0.14)})`; g.fillRect(R(0, w), R(0, w), R(1, 40), R(0.6, 2)); } for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(190,198,204,${R(0.2, 0.6)})`; g.lineWidth = R(0.8, 2.4); g.beginPath(); const x = R(0, w), y = R(0, w); g.moveTo(x, y); g.lineTo(x + R(-70, 70), y + R(-34, 34)); g.stroke(); } g.strokeStyle = '#23282d'; g.lineWidth = 9; g.strokeRect(14, 14, w - 28, w - 28); for (const [x, y] of [[34, 34], [w - 34, 34], [34, w - 34], [w - 34, w - 34], [w / 2, 34], [w / 2, w - 34]]) { g.fillStyle = '#20252a'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.fillStyle = '#8f999f'; g.beginPath(); g.arc(x - 1, y - 1, 8, 0, 7); g.fill(); } g.fillStyle = 'rgba(210,180,40,.85)'; g.font = '900 60px Helvetica'; g.textAlign = 'center'; g.fillText('J-09', w / 2, w * 0.6); });
function plateUp(d) {
  const S = { left: 3, hp: 26, list: [[], [], []] }; B.plates = S; const pm = std(0xffffff, 0.46, 0.45, { map: scuffs() }), dk = std(0x24292e, 0.6, 0.35), glass = std(0x0a0d10, 0.15, 0.3), lens = new THREE.MeshBasicMaterial({ color: 0xff4a22 });
  for (const m of [d.headMesh, d.torsoMesh]) for (const c of [...m.children]) if (c.geometry?.type === 'SphereGeometry' && Math.abs(c.geometry.parameters.radius - 0.13) < 0.004 || c.geometry?.type === 'BoxGeometry' && c.geometry.parameters.width === 0.44) c.visible = false;
  const put = (i, parent, g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { if (!parent) return; const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = true; parent.add(q); S.list[i].push(q); return q; };
  // 0: arms and legs. 1: the chest and back. 2: the helmet
  const pad = geo('pad', () => new THREE.SphereGeometry(0.098, 18, 10, 0, PI * 2, 0, PI * 0.56).scale(1, 0.95, 1.08)), bone = (b, r, h) => geo('sl' + b, () => { const q = shell(r * 2.3, h, r * 1.25, 0.012, { wrap: 1.35, taper: 0.12 }); return q; });
  for (const s of ['l', 'r']) for (const [n, r, h] of [['UpperArm', 0.062, 0.15], ['Forearm', 0.052, 0.18], ['Thigh', 0.09, 0.27], ['Shin', 0.066, 0.27]]) { const b = d.bone[s + n]; if (!b?.mesh) continue; const q = put(0, b.mesh, bone(n, r, h), pm, 0, 0, n === 'Forearm' ? 0.006 : 0.012); q.userData.ln = n; if (n === 'UpperArm') { const c = put(0, b.mesh, pad, pm, 0, 0, 0); c.userData.cap = true; } }
  for (const m of S.list[0]) { const p = m.parent.geometry; p.computeBoundingBox(); const bb = p.boundingBox, up = bb.max.y; if (m.userData.cap) { m.position.y = up - 0.05; } }
  put(1, d.torsoMesh, geo('chest', () => shell(0.43, 0.44, 0.17, 0.02, { wrap: 1.3, taper: 0.16, neck: 1, belly: 0.012 })), pm, 0, 0.045, 0.012); put(1, d.torsoMesh, geo('back', () => shell(0.43, 0.46, 0.155, 0.02, { wrap: 1.3, taper: 0.12 })), pm, 0, 0.045, -0.004, 0, PI); put(1, d.torsoMesh, geo('tass', () => shell(0.36, 0.12, 0.165, 0.016, { wrap: 1.2 })), dk, 0, -0.235, 0.01);
  put(2, d.headMesh, geo('helm', () => new THREE.SphereGeometry(0.142, 28, 16, 0, PI * 2, 0, PI * 0.6).scale(0.96, 1.08, 1.1)), pm, 0, 0.018, -0.004); put(2, d.headMesh, geo('mask', () => shell(0.21, 0.2, 0.118, 0.012, { wrap: 1.35, taper: 0.34 })), dk, 0, -0.052, 0.04); put(2, d.headMesh, geo('slit', () => shell(0.225, 0.042, 0.124, 0.014, { wrap: 1.3 })), glass, 0, 0.028, 0.045); for (const x of [-0.034, 0.034]) put(2, d.headMesh, geo('lens', () => new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 14).rotateX(PI / 2)), lens, x, 0.028, 0.176);
}
// a layer of it comes off
export function crack(why) {
  const S = B?.plates; if (!S?.left) return false; S.left--; S.hp = 26; stats.plates++; const d = B.d, L = S.list[2 - S.left]; const at = d.p.chest.pos.clone(); C.sfx.impact('metal', at, 1); C.sfx.clunk?.(at); C.sparks(at, 24);
  for (const m of L) { m.updateWorldMatrix(true, false); C.scene.attach(m); m.traverse(o => { o.layers.mask = 1; }); const v = a0.subVectors(m.position, me()).setY(0).normalize(); bits.push({ m, v: V(v.x * R(1, 3) + R(-0.6, 0.6), R(1, 3.4), v.z * R(1, 3) + R(-0.6, 0.6)), w: R(-9, 9), ax: V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize() }); }
  L.length = 0; if (S.left === 1) d.vestOff = true; if (S.left === 0) d.armor = 0; C.trick(why ?? 'BROKE HIS ARMOR', 25, d); C.note(S.left === 2 ? 'His arms and legs are bare now' : S.left === 1 ? 'His chest is open: shoot him there' : 'No armor left', 3); speak('hit', { only: [2], gap: 3 }); return true;
}
// a round that didn't get through (main.js). true: it's still stopped
export function plated(d, dmg, at) { if (!mine(d) || !B.plates?.left) return true; B.plates.hp -= dmg; if (B.plates.hp <= 0) crack('SHOT HIS ARMOR OFF'); return true; }
function apron(d) {
  apronT ??= tex(512, (g, w) => { g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,80,64' : '240,236,226'},${R(0.02, 0.07)})`; g.fillRect(R(0, w), R(0, w), R(1, 3), R(4, 26)); } for (let i = 0; i < 46; i++) { const x = w / 2 + R(-1, 1) * w * 0.4, y = w * R(0.12, 0.95), r = R(6, 46) * (0.5 + y / w), q = g.createRadialGradient(x, y, r * 0.2, x, y, r); const c = pick(['92,10,8', '64,8,7', '120,18,12']); q.addColorStop(0, `rgba(${c},${R(0.5, 0.9)})`); q.addColorStop(0.7, `rgba(${c},.45)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r, r * R(0.7, 1.6), R(-0.4, 0.4), 0, 7); g.fill(); if (Math.random() < 0.4) g.fillRect(x - 2, y, R(2, 5), R(20, 90)); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(84,10,8,${R(0.4, 0.9)})`; g.beginPath(); g.arc(R(0, w), R(0, w), R(0.8, 4), 0, 7); g.fill(); } g.strokeStyle = 'rgba(80,70,54,.7)'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, w - 18); });
  const m = std(0xffffff, 0.62, 0, { map: apronT, side: THREE.DoubleSide }), st = std(0x6a5a44, 0.8), T = d.torsoMesh, add = (p, g, mm, x, y, z) => { const q = new THREE.Mesh(g, mm); q.position.set(x, y, z); q.castShadow = true; p.add(q); return q; };
  add(T, geo('bib', () => shell(0.36, 0.42, 0.155, 0.006, { wrap: 1.2, top: 0.34, belly: 0.012 })), m, 0, 0.02, 0.0); const piv = new THREE.Group(); piv.position.set(0, -0.19, 0.05); T.add(piv); add(piv, geo('skirt', () => { const q = shell(0.42, 0.52, 0.15, 0.006, { wrap: 1.2, taper: -0.16 }); q.translate(0, -0.25, -0.045); return q; }), m, 0, 0, 0); B.skirt = piv;
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * 0.115, 0.215, 0.13), V(s * 0.1, 0.27, 0.07), V(s * 0.075, 0.285, -0.02), V(s * 0.03, 0.27, -0.09)]); add(T, geo('strap' + s, () => new THREE.TubeGeometry(c, 14, 0.008, 6)), st, 0, 0, 0); }
}
function dressTick() { const p = B.skirt; if (!p) return; const d = B.d, T = d.torsoMesh; let mx = 0; for (const s of ['l', 'r']) { const b = d.bone[s + 'Thigh']; if (!b || b.severed) continue; a0.subVectors(b.b.pos, b.a.pos).applyQuaternion(hq.copy(T.quaternion).invert()); mx = Math.max(mx, Math.atan2(a0.z, -a0.y)); } const want = -cl(mx * 0.8 + 0.03, 0, 0.95); p.rotation.x += (want - p.rotation.x) * 0.45; }

// ------------------------------------------------------------ where
const ARENA = {
  butcher: () => ({ boss: [-7.5, 5.0], you: [3.0, 5.0], kit: [[4.2, 2.0, 5.9], [4.0, 2.0, 4.4], [4.8, 2.0, 5.2]], ...C.extra?.butcher }),
  juggernaut: () => ({ boss: [-8.6, 5.9], you: [6.6, 6.0], kit: [[7.8, 1.9, 5.5], [7.8, 1.9, 6.3], [8.5, 1.9, 5.9]], ...C.extra?.juggernaut }),
  brick: () => ({ crowd: true, boss: [-1.9, 0], you: [1.9, 0], on: () => C.maps().ring.gate?.(true), off: () => C.maps().ring.gate?.(false), ...C.extra?.brick }),
};
// what the room does to him
function room(dt) {
  const d = B.d; B.hookCd -= dt; if (B.key === 'butcher') {
    const H = C.machines().find(m => m.hooks); if (H && B.hookCd <= 0 && H.v > 0.2) for (const h of H.hooks) { if (h.d) continue; const c = d.p.chest.pos, q = d.p.pelvis.pos; if (Math.hypot(h.tip.x - (c.x + q.x) / 2, h.tip.z - (c.z + q.z) / 2) < 0.3 * d.s && h.tip.y < c.y + 0.3) { B.hookCd = 9; stats.hooked++; const at = h.tip.clone(); d.addWound(null, at, a0.set(Math.sin(d.yaw), 0, Math.cos(d.yaw)).negate().clone(), 'blade'); C.gore.spray(at, UP, 40, 4, 0.8); C.sfx.splat(at); own(d.maxHp * 0.11); h.sw = 0.5; daze(3.0, 'CAUGHT ON HIS OWN HOOK'); break; } }
    B.saw = b => { const s = C.machines().find(m => m.sawAt); if (!s?.on || dist2(me(), s.sawAt) > 1.0) return false; C.gore.spray(d.p.chest.pos, UP, 60, 5, 0.9); C.sfx.splat(d.p.chest.pos); own(d.maxHp * 0.2); daze(3.2, 'INTO THE BAND SAW'); return true; };
  }
}
// the train got him (machines.js). true: he's still in one piece
export function train(d) { if (!mine(d) || B.over) return false; while (B.plates?.left) crack('HIT BY THE TRAIN'); own(d.maxHp * 0.6); if (d.hp <= 0) return false; const at = d.p.chest.pos.clone(); C.sfx.slam(at); C.sfx.bash(at); C.gore.spray(at, UP, 60, 6, 0.9); C.freeze(0.16, 1, d); daze(4.5, 'HIT BY THE TRAIN'); d.stagger(0, -1, 5); d.knockdown?.(2.6); return true; }

// ------------------------------------------------------------ every frame
export function tick(dt) {
  if (!C) return; if (fx.length || bits.length) fxTick(dt); if (B || bar?.a > 0.01) drawBar(dt || 0.016); if (!B) return; const d = B.d, f = d.fight;
  if (d.gone || !C.dummies().includes(d)) { clear(); return; }
  if (B.over) { free(); d.aggro = false; d.brainBusy = true; pose(B.lost ? { lHand: [-0.3, 1.0, 0.1], lElbow: [-0.32, 1.14, 0], rHand: [0.3, 1.0, 0.1], rElbow: [0.32, 1.14, 0] } : {}, 1); if (hook) hookOff(); if (B.end && (B.end -= dt) <= 0) { const k = B; k.arena.off?.(); d.brain = null; B = null; } return; }
  if (!d.alive) { if (hook) hookOff(); d.fixedBase = false; d.drive = d.goal = null; won(); return; }
  if (B.skirt) dressTick(); if (d.hp <= 0) { d.hp = 0; d.die(); return; }
  const lost = B.hp - d.hp; if (lost > 0.01) { if (B.dazed > 0) d.hp -= lost * 0.8; B.hurtN = (B.hurtN ?? 0) + lost; if (B.plates?.left && lost > 45) { B.plates.hp -= lost / 22; if (B.plates.hp <= 0) crack(); } if (B.hurtN > d.maxHp * 0.05) { B.hurtN = 0; if (B.lineT <= 0 && speak('hit')) B.lineT = 5; } if (d.hp <= 0) { d.hp = 0; d.die(); return; } } B.hp = d.hp; B.lineT -= dt;
  d.gaveUp = false; d.bleeding = Math.min(d.bleeding, 1.2); if (d.vit) d.vit.agony = 0;
  if (B.intro > 0) { B.intro -= dt; stay(yawTo(C.head())); if (B.own) pose(RPOSE, 1.4); else pose({ lHand: [-0.1, 1.36, 0.3], rHand: [0.1, 1.36 + Math.sin(B.intro * 9) * 0.05, 0.3], lElbow: [-0.3, 1.2, 0.1], rElbow: [0.3, 1.2, 0.1] }, 2); if (B.intro < 2.9 && !B.hi) { B.hi = true; speak('intro'); } if (B.intro <= 0) { d.aggro = true; d.hold = false; free(); C.note(B.def.tip, 6); if (B.key === 'brick') C.sfx.bell?.(me()); } return; }
  B.t += dt; d.aggro = true;
  if (!B.rage && d.hp < d.maxHp * 0.5) { B.rage = true; B.sayT = 0; if (B.mv?.stop) B.mv.stop(); B.mv = null; B.roar = 1.5; B.dazed = 0; d.speed = B.def.speed * 1.28; if (B.key === 'brick') f.aggr = 1.9; speak('enraged'); C.banner('SECOND WIND', '', 1.5); quake(me(), 0.8); C.score('hurt', 0.6); }
  if (!B.low && d.hp < d.maxHp * 0.18) { B.low = true; B.sayT = 0; speak('low'); }
  room(dt); if (!B || B.over) return;
  if (d.state !== 'stand') { if (B.mv?.stop) B.mv.stop(); B.mv = null; if (hook) hookOff(); d.brainBusy = true; free(); B.cd = Math.max(B.cd, 0.6); d.crawlHit = d.state === 'crawl'; if (d.state === 'crawl' && d.canStand?.() && (B.upT = (B.upT ?? 0) + dt) > 1.5) { B.upT = 0; d.state = 'down'; d.downT = 0; } return; }
  if (B.roar > 0) { B.roar -= dt; d.brainBusy = true; stay(yawTo(C.head())); pose({ lHand: [-0.56, 1.2, 0.22], lElbow: [-0.46, 1.3, 0.0], rHand: [0.56, 1.2, 0.22], rElbow: [0.46, 1.3, 0.0], chest: [0, 1.38, -0.05], head: [0, 1.72, -0.07] }, 2); return; }
  if (B.dazed > 0) { B.dazed -= dt; d.brainBusy = true; stay(d.yaw); d.stun = Math.max(d.stun, 0.35); const w = Math.sin(B.t * 3.1) * 0.05; pose({ lHand: [-0.12, 1.5, 0.2], lElbow: [-0.3, 1.26, 0.2], rHand: [0.26, 0.95, 0.24], rElbow: [0.32, 1.1, 0.02], chest: [w, 1.28, 0.12], head: [w * 2, 1.52, 0.24], neck: [w * 1.4, 1.4, 0.2] }, 1.2); if (B.dazed <= 0) { free(); B.cd = 0.4; } return; }
  if (B.mv) { d.brainBusy = true; B.mt += dt; if (B.mv(B.mt, dt)) { if (!B) return; B.mv = null; if (B.dazed <= 0) free(); B.cd = Math.max(B.cd, R(0.5, 1.3) / sp() * (B.key === 'brick' ? 2.6 : 1)); if (B.key === 'brick') { f.pose = {}; f.phase = 'guard'; f.t = 0; f.cd = 0.5; for (const k of ['lHand', 'rHand', 'lElbow', 'rElbow']) f.pose[k] = [0, 1.3, 0.3]; } } return; }
  // walking you down
  d.brainBusy = B.own; const L = away(), P = C.P, up = Math.abs(P.y - floorOf()); if (B.own) { free(); pose(RPOSE, 1.3); f.range = B.def.range * d.s; f.close = 0.4 * d.s; f.lunge = 0; f.strafe = 0; }
  B.stuckT = L > 2.6 && dist2(d.root, B.last) < 0.25 * dt ? B.stuckT + dt : Math.max(0, B.stuckT - (up > 0.55 ? 0 : dt)); B.last.copy(d.root); if (up > 0.55 && P.onGround) B.stuckT += dt * 0.8;
  B.cd -= dt; if (L > 5) { B.idle += dt; if (B.idle > 6) { B.idle = 0; speak('taunt', { gap: 7 }); } } else B.idle = Math.max(0, B.idle - dt * 0.3);
  if (B.stuckT > 1.5 || (B.stuckT > 0.6 && L > 13)) { begin('leap'); return; }
  if (B.cd > 0 || P.dead) return;
  if (B.next) { const n = B.next; B.next = null; begin(n); return; }
  const seen = C.clear(a0.copy(d.p.chest.pos), a1.copy(C.head())), can = LIST[B.key].filter(n => { const m = M[n]; return L >= m.min && L <= m.max * (d.s / 1.6) ** 0.5 && (n === B.lastMv ? Math.random() < 0.25 : true) && (!/hook|charge/.test(n) || (seen && up < 0.5)); });
  if (!can.length) return; const tot = can.reduce((s, n) => s + M[n].w, 0); let r = Math.random() * tot; for (const n of can) if ((r -= M[n].w) <= 0) { begin(n); break; }
}
export function begin(n) { if (!B || !M[n]) return; B.lastMv = n; B.mt = 0; B.mv = M[n].make(); B.name = n; stats.moves[n] = (stats.moves[n] ?? 0) + 1; if (B.key === 'brick') { B.d.fight.phase = 'guard'; B.d.fight.combo.length = 0; } B.d.brainBusy = true; }
