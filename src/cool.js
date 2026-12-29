// [v71] COOL: the feel of a fight. This file watches what you do to people and answers it.
//
//   COOL.init(ctx)          once, from main.js
//   COOL.event(m, d, was, r, a)   every blow, break and death, straight from the bodies (main.js's wrap)
//   COOL.tick(dt)           every frame, real seconds
//   COOL.flow()             how fast the physics clock should run this frame (1 = normal)
//
// Impact freeze: a heavy hit of yours hangs for a few hundredths of a second, with a thump you feel
// in your hands. Only the physics clock is held. Your head, hands and the picture never stop (that
// would make people sick in a headset), and no speeds are changed, so whoever you're holding isn't
// flung when it lets go.
import * as THREE from '../vendor/three.module.js';
let C = null;
const F = { t: 0, len: 0, cd: 0, n: 0, last: null };

// how long each thing hangs (seconds), and how hard it thumps (0..1)
const FREEZE = {
  die: [0.085, 0.8], explodeHead: [0.12, 1], ripHead: [0.12, 1], cutHead: [0.1, 0.85], crushHead: [0.12, 1], crackHead: [0.07, 0.8],
  snapNeck: [0.11, 0.9], breakBone: [0.06, 0.65], sever: [0.07, 0.7], ripLimb: [0.09, 0.85], cutLimbAt: [0.07, 0.7],
  splitWaist: [0.12, 1], splitVertical: [0.13, 1], cleave: [0.11, 1],
};
const GAP = 0.32;   // the least time between two, so a machine gun or a chainsaw doesn't stutter

export function init(ctx) { C = ctx; buildFocus(); buildStyle(); }

// was it you? A round you've just fired, or somebody in reach that one of your hands is holding or swinging at
function mine(d) {
  if (performance.now() - C.shotAt() < 120 || d.mineT > performance.now()) return true;
  const h0 = C.head(), c = d.p?.chest?.pos; if (!c) return false;
  if (Math.hypot(c.x - h0.x, c.z - h0.z) > 2.6) return false;
  for (const h of C.hands()) {
    if (h.held?.p?.body === d || d.heldBy === h) return true;
    const t = h.held?.type === 'tool' ? h.held.tool : null;
    if (t?.def.melee || (h.vel && h.vel.length() > 1.4)) return true;
  }
  return false;
}

// something of yours got them, though you weren't near (a thrown knife, a trap): it counts as you
export const credit = (d, ms = 1800) => { d.mineT = performance.now() + ms; };
// a move with a name of its own (moves.js, traps...): it's what the style meter calls whatever comes of it
export function trick(name, worth, d, kill = false) {
  if (!C.styleOn() || C.online()) return; const p = ST.pend;
  if (p && p.d === d) { if (!p.fixed || worth >= p.worth) { p.name = name; p.fixed = true; } p.worth = Math.max(p.worth, worth); p.kill ||= kill; }
  else { if (p) styleLand(p); ST.pend = { d, name, worth, t: 0.16, kill, fixed: true }; }
}
const BEATS = { wall: ['WALL SLAM', 15], floor: ['FLOOR SLAM', 12], knee: ['KNEE TO THE FACE', 12], stomp: ['STOMP', 11] };
export function event(m, d, was, r, a) {
  if (!C || r === false || !C.playing()) return;
  if (was && (m === 'hit' || m === 'beat') && mine(d)) {
    if (m === 'beat') { const B = BEATS[a[4]], v = a[3] || 0; if (B && v > 3.4) { trick(B[0], B[1], d); if (a[4] === 'wall' && v > 3.8) C.rocked(d, 1.8); else if (a[4] === 'knee') C.rocked(d, 1.4); } }
    C.landed(m, d, a);
  }
  if (STYLE[m]) styleEvent(m, d, was, a);
  let f = FREEZE[m];
  if (m === 'die' && (!was || d.alive)) return;
  if (m === 'hit') { if (was) weakHit(d, a); const k = Math.min(1, (a[1] || 0) / 4); if (!was || k < 0.5) return; f = [0.03 + 0.04 * k, 0.35 + 0.4 * k]; }   // (a pistol round is about 1, a sledge or a sniper round 3 and up)
  if (m === 'beat') { const v = a[3] || 0; if (!was || v < 4.2) return; const k = Math.min(1, v / 8); f = [0.03 + 0.045 * k, 0.4 + 0.5 * k]; }   // a proper punch
  if (!f || !mine(d)) return;
  if (m === 'die') focusGain(0.35 + 0.04 * ST.rank); else if (m === 'sever' || m === 'ripLimb' || m === 'snapNeck') focusGain(0.12);
  freeze(f[0], f[1], d);
}

export function freeze(secs, k = 0.7, d = null) {
  if (!C.on() || C.online()) return;          // (online, everybody shares one clock)
  if (F.t > 0) { if (secs > F.len) { F.t += secs - F.len; F.len = secs; } return; }   // a break that turns into a kill: one longer hang, not two
  if (F.cd > 0) return;
  F.t = F.len = secs; F.cd = secs + GAP; F.n++; F.last = d;
  C.thump(k); C.pulse(0.45 + 0.55 * k, 40 + 70 * k);
}

export function flow() { return F.t > 0 ? 0.05 : 1; }
export function tick(dt) { if (F.cd > 0) F.cd -= dt; if (F.t > 0) F.t -= dt; focusTick(dt); styleTick(dt); }
export function reset() { F.t = 0; F.cd = 0; FO.meter = 1; ST.pts = 0; ST.recent.length = 0; ST.pend = null; }

// ------------------------------------------------------------ Focus
// Slow motion (B, or T on a keyboard), turned into something. The edges of your eyes go dark, the
// world goes muffled, you hear your own heart, and the places that will finish somebody glow: the
// brain, the heart, the knees. Hit one while you're in it and it does far more.
// In the sandbox it's free. In Survival and Brawl it burns down, and killing fills it back up.
const FO = { on: false, k: 0, meter: 1, beat: 0, second: 0, hits: 0, mesh: null, pts: null, bar: null, fill: null, n: 0 };
const SPOTS = 3, MAXP = 24, SECS = 6, w0 = new THREE.Vector3(), w1 = new THREE.Vector3();

function buildFocus() {
  // the dark edges: a small sphere round your eyes, clear in the middle
  const m = FO.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 }, b: { value: 0 } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float k, b; varying vec3 p; void main(){ float e = 1.0 + normalize(p).z; float a = 0.14 + 0.8 * smoothstep(0.035 - 0.02 * b, 0.36, e); gl_FragColor = vec4(mix(vec3(0.01, 0.018, 0.045), vec3(0.24, 0.0, 0.01), b * 0.6 * smoothstep(0.05, 0.3, e)), a * k); }' }));
  m.renderOrder = 996; m.visible = false; m.layers.set(C.eyes); C.camera.add(m);
  // the glows
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * SPOTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAXP * SPOTS), 1).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0);
  FO.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, h: { value: 800 } },
    vertexShader: 'attribute float size; uniform float h; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = min(size * h * projectionMatrix[1][1] / gl_Position.w, 160.0); }',
    fragmentShader: 'uniform float k; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = pow(1.0 - r, 2.2) + 0.5 * smoothstep(0.14, 0.0, abs(r - 0.62)); gl_FragColor = vec4(vec3(1.0, 0.36, 0.1) * a * k, 1.0); }' }));
  FO.pts.frustumCulled = false; FO.pts.renderOrder = 990; FO.pts.visible = false; FO.pts.layers.set(C.eyes); C.scene.add(FO.pts);
  // how much is left
  const mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  FO.bar = new THREE.Group(); const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.306, 0.016), mat(0x101317)); FO.fill = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.01), mat(0xe8792b));
  bg.renderOrder = 997; FO.fill.renderOrder = 998; FO.bar.add(bg, FO.fill); FO.bar.visible = false; FO.bar.traverse(o => o.layers.set(C.eyes)); C.camera.add(FO.bar);
}

// where somebody's weak spots are, into out[i]; false if that part of them is gone
function spot(d, i, out) {
  if (i === 0) { if (d.headGone || d.bone.head.severed) return false; out.copy(d.headMesh.position); return true; }
  if (i === 1) { if (d.heartOut || d.split) return false; out.copy(d.p.chest.pos).lerp(d.p.neck.pos, 0.25); return true; }
  const l = d.p.lKnee, r = d.p.rKnee, k = l && !l.detached ? l : r; if (!k || k.detached || d.state !== 'stand') return false; out.copy(k.pos); return true;
}
const WEAK = [0.13, 0.12, 0.12];
function weakHit(d, a) {
  if (!FO.on || !d.alive || !a[3] || FO.busy || !mine(d)) return;
  for (let i = 0; i < SPOTS; i++) {
    if (!spot(d, i, w1) || w1.distanceTo(a[3]) > WEAK[i] * d.s * (d.boss ? 0.9 : 1)) continue;
    FO.hits++; FO.busy = true;
    try {
      if (i === 2) d.knockdown?.(2.2); else { d.hp -= (d.boss ? 14 : 45) * Math.max(1, a[1] || 1); if (d.hp <= 0) d.die(); }
    } finally { FO.busy = false; }
    C.thump(0.9); return;
  }
}
function focusGain(n) { if (C.metered()) FO.meter = Math.min(1, FO.meter + n); }

function focusTick(dt) {
  const live = C.playing(), want = live && C.slow() && !C.online(), met = C.metered();
  if (want && !FO.on) { FO.on = true; FO.beat = 0; C.thump(0.6); }
  else if (!want && FO.on) FO.on = false;
  if (met) {
    if (FO.on) { FO.meter -= dt / SECS; if (FO.meter <= 0) { FO.meter = 0; C.setSlow(false); FO.on = false; } }
    else if (live) FO.meter = Math.min(1, FO.meter + dt * 0.025);
  } else FO.meter = 1;
  FO.k += ((FO.on ? 1 : 0) - FO.k) * Math.min(1, dt * (FO.on ? 7 : 10)); if (FO.k < 0.004) FO.k = 0;
  C.soften(FO.k * 0.62);
  // your heart: lub-dub, quicker when you're hurt
  const gap = 0.92 - 0.4 * (1 - Math.max(0, Math.min(1, C.hp() / 100)));
  if (FO.on) {
    if ((FO.beat -= dt) <= 0) { FO.beat = gap; FO.second = 0.2; FO.pulse = 1; C.thump(0.34); C.pulse(0.18, 35); }
    if (FO.second > 0 && (FO.second -= dt) <= 0) C.thump(0.22);
  }
  FO.pulse = Math.max(0, (FO.pulse ?? 0) - dt * 3.2);
  FO.mesh.visible = FO.k > 0; FO.mesh.material.uniforms.k.value = FO.k; FO.mesh.material.uniforms.b.value = FO.pulse;
  // the glows, on whoever's near enough and in sight
  let ringed = false; if (live) for (const d of C.dummies()) if (d.open > 0 && d.alive) { ringed = true; break; }
  FO.pts.visible = FO.k > 0.02 || ringed; let n = 0;
  if (FO.pts.visible) {
    const P = FO.pts.geometry.attributes.position, Z = FO.pts.geometry.attributes.size, h = C.head();
    for (const d of C.dummies()) {
      if (n >= MAXP * SPOTS - 2) break;
      if (d.open > 0 && d.alive && !d.gone) { FO.ring = (FO.ring ?? 0) + dt; w0.copy(d.p.chest.pos).lerp(d.p.neck.pos, 0.35); P.setXYZ(n, w0.x, w0.y, w0.z); Z.setX(n, d.s * (0.52 + 0.09 * Math.sin(FO.ring * 16))); n++; }
      if (!(FO.k > 0.02) || !d.alive || d.asleep || d.gone || d.p.chest.pos.distanceTo(h) > 14) continue;
      if ((d.focT = (d.focT ?? 0) - dt) <= 0) { d.focT = 0.2 + Math.random() * 0.1; d.focSee = C.sees(h, d.p.chest.pos); }
      if (!d.focSee) continue;
      for (let i = 0; i < SPOTS; i++) if (spot(d, i, w0)) { P.setXYZ(n, w0.x, w0.y, w0.z); Z.setX(n, [0.2, 0.17, 0.13][i] * d.s * (0.9 + 0.25 * FO.pulse)); n++; }
    }
    P.needsUpdate = Z.needsUpdate = true; FO.pts.material.uniforms.k.value = Math.max(ringed ? 0.85 : 0, FO.k * (0.55 + 0.35 * FO.pulse)); FO.pts.material.uniforms.h.value = C.viewH() * 0.5;
  }
  FO.n = n; FO.pts.geometry.setDrawRange(0, n);
  FO.bar.visible = met && live && (FO.on || FO.meter < 0.995);
  if (FO.bar.visible) { FO.bar.position.set(0, C.vr() ? -0.36 : -0.62, -1.2); FO.fill.scale.x = Math.max(0.001, FO.meter); FO.fill.position.x = -0.15 * (1 - FO.meter); FO.fill.material.color.setHex(FO.meter < 0.25 ? 0xe5484d : 0xe8792b); }
}
export const focus = FO;
export const canFocus = () => !C.metered() || FO.meter > 0.12;
export const debug = F;

// ------------------------------------------------------------ human shield
// Hold somebody between you and a gun and the rounds go into them. While they're alive the others
// don't like it: most of the time they won't take the shot. Kill your shield for you and whoever
// did it stops dead for a moment. A blade or a fist meant for you lands on them too.
const SH = { took: 0, held: 0 }, s0 = new THREE.Vector3(), s1 = new THREE.Vector3(), s2 = new THREE.Vector3();
export const shieldStats = SH;
export function shield() {
  const h = C.head();
  for (const d of C.dummies()) if (d.heldBy && !d.gone && !d.split && Math.hypot(d.p.chest.pos.x - h.x, d.p.chest.pos.z - h.z) < 1.6) return d;
  return null;
}
// they're about to fire: do they dare?
export function hesitates(who) {
  const d = shield(); if (!d || d === who || !d.alive || who.boss) return false;
  s0.copy(C.head()); s0.y -= 0.25; if (!d.raycast(who.p.head.pos, s0)) return false;
  if (Math.random() > 0.65) return false;
  SH.held++; if (Math.random() < 0.35) C.say(who, 'taunt'); return true;
}
// a round on its way to you: if your shield's in the way it stops there. Returns where, or null
export function takes(who, from, to, dmg = 1) {
  const d = shield(); if (!d || d === who) return null;
  const r = d.raycast(from, to); if (!r) return null;
  s1.subVectors(to, from); const at = s2.copy(from).addScaledVector(s1, r.s); s1.normalize();
  const was = d.alive; SH.took++;
  d.addWound(r.bone, at, s1, 'bullet', false);
  d.hit(r.bone, Math.min(1.6, dmg), s0.copy(s1).multiplyScalar(2.2), at, { bullet: true, dir: s1.clone() });
  C.spray(at, s1); C.pulse(0.9, 70);
  if (was && !d.alive && who.cb) { who.cb.shotT = 1.6; who.cb.burst = 1; C.say(who, 'startled'); }
  return at;
}
// a swing meant for you
export function takesBlow(who, blade) {
  const d = shield(); if (!d || d === who) return false;
  s0.copy(C.head()); s0.y -= 0.3; const r = d.raycast(who.p.chest.pos, s0); if (!r) return false;
  s1.subVectors(s0, who.p.chest.pos); const at = s2.copy(who.p.chest.pos).addScaledVector(s1, r.s); s1.normalize(); SH.took++;
  if (blade) d.addWound(r.bone, at, s1, 'slash', false);
  d.hit(r.bone, blade ? 1.4 : 0.7, s0.copy(s1).multiplyScalar(1.6), at, { blunt: !blade }); C.spray(at, s1); C.pulse(0.8, 80);
  return true;
}

// ------------------------------------------------------------ style
// How well you're doing it, not how much. Everything you do to somebody has a name and a worth; the
// same thing again is worth less each time, so mix it up. It drains if you stop, and getting hit
// costs you. Up the ranks the fight music stays on and kills give back more Focus.
const STYLE = {
  hit: null, beat: ['HEAVY PUNCH', 5], breakBone: ['BONE BREAK', 9], snapNeck: ['NECK SNAP', 24], sever: ['DISMEMBERED', 13], ripLimb: ['LIMB RIPPED OFF', 22], cutLimbAt: ['DISMEMBERED', 13], sawOff: ['SAWN OFF', 16],
  explodeHead: ['HEAD POPPED', 32], ripHead: ['HEAD RIPPED OFF', 42], cutHead: ['BEHEADED', 30], crushHead: ['SKULL CRUSHED', 30], ripHeart: ['HEART RIPPED OUT', 45], disembowel: ['GUTTED', 28],
  splitWaist: ['CUT IN HALF', 36], splitVertical: ['SPLIT DOWN THE MIDDLE', 44], cleave: ['CLEAVED', 36], slitThroat: ['THROAT CUT', 26], ignite: ['SET ON FIRE', 16], die: ['KILL', 11],
};
const RANKS = [['', 0, '#8b94a1'], ['MESSY', 18, '#b9c0c8'], ['NASTY', 50, '#ffd06a'], ['BRUTAL', 95, '#ff9a3c'], ['SAVAGE', 150, '#ff5a2a'], ['GORE GOD', 215, '#ff2a1e']];
const TOP = 265, ST = { pts: 0, rank: 0, best: 0, recent: [], pend: null, lines: [], idle: 9, show: 0, hp: 100, dirty: true, drawT: 0, pop: 0, mood: 0, mesh: null, g: null, tex: null };
export const style = ST;

function buildStyle() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; ST.g = c.getContext('2d');
  ST.tex = new THREE.CanvasTexture(c); ST.tex.colorSpace = THREE.SRGBColorSpace;
  ST.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.22), new THREE.MeshBasicMaterial({ map: ST.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  ST.mesh.renderOrder = 997; ST.mesh.visible = false; ST.mesh.layers.set(C.eyes); C.camera.add(ST.mesh);
}
// one blow can set off several of these at once (a head comes off, and he dies): only the best of them counts
function styleEvent(m, d, was, a) {
  if (!C.styleOn() || C.online() || !mine(d)) return;
  if (m === 'beat' && !((a[3] || 0) >= 4.2 && was)) return;
  if (m === 'sever' && a[0]?.name === 'head') m = 'cutHead';
  let [name, worth] = STYLE[m]; if (!was && m !== 'die') worth *= 0.35;   // (they were already dead)
  const p = ST.pend;
  if (p && p.d === d) { p.kill ||= m === 'die'; if (worth > p.worth) { p.worth = worth; if (!p.fixed) p.name = name; } }
  else { if (p) styleLand(p); ST.pend = { d, name, worth, t: 0.14, kill: m === 'die' }; }
}
function styleLand(p) {
  ST.pend = null;
  if (p.kill && p.name !== 'KILL') p.worth += 8;
  let name = p.name; const tags = [];
  if (p.kill) { if (FO.on) { tags.push('FOCUS'); p.worth *= 1.25; } const sh = shield(); if (sh && sh !== p.d) { tags.push('SHIELD'); p.worth *= 1.4; } }
  const same = ST.recent.filter(n => n === name).length, k = [1, 0.6, 0.35, 0.18][Math.min(3, same)];
  ST.recent.push(name); if (ST.recent.length > 6) ST.recent.shift();
  const got = Math.max(1, Math.round(p.worth * k));
  ST.pts = Math.min(TOP, ST.pts + got); ST.idle = 0; ST.show = 4; ST.pop = 1;
  ST.lines.unshift([name + (tags.length ? '  ' + tags.join(' + ') : ''), got, same >= 2]); ST.lines.length = Math.min(3, ST.lines.length); ST.dirty = true;
}
function styleTick(dt) {
  const live = C.playing() && C.styleOn();
  if (ST.pend && (ST.pend.t -= dt) <= 0) styleLand(ST.pend);
  if (live) {
    const hp = C.hp(); if (hp < ST.hp - 2 && ST.pts > 0) { ST.pts = Math.max(0, ST.pts - Math.min(40, 8 + (ST.hp - hp))); ST.dirty = true; } ST.hp = hp;
    ST.idle += dt * (FO.on ? 0.4 : 1);
    if (ST.idle > 3.5 && ST.pts > 0) { ST.pts = Math.max(0, ST.pts - dt * (5 + 4 * ST.rank)); ST.dirty = true; }
  }
  let r = 0; for (let i = 1; i < RANKS.length; i++) if (ST.pts >= RANKS[i][1]) r = i;
  if (r !== ST.rank) { if (r > ST.rank) { ST.pop = 1.6; if (r >= 3) C.thump(0.3 + 0.12 * r); C.pulse(0.3 + 0.1 * r, 90); } ST.rank = r; ST.best = Math.max(ST.best, r); ST.dirty = true; }
  if (r >= 3 && live && (ST.mood -= dt) <= 0) { ST.mood = 0.5; C.mood(0.1 * (r - 1)); }
  ST.pop = Math.max(0, ST.pop - dt * 4); ST.show = Math.max(0, ST.show - dt); if (ST.pts > 0) ST.show = Math.max(ST.show, 0.6); else if (ST.show <= 0) ST.lines.length = 0;
  const M = ST.mesh; M.visible = live && ST.show > 0; if (!M.visible) return;
  M.material.opacity = Math.min(1, ST.show * 2);
  const vr = C.vr(), half = 1.3 * Math.tan(C.camera.fov * Math.PI / 360) * C.camera.aspect;
  if (vr) M.position.set(0.36, 0.24, -1.3); else M.position.set(Math.max(0, Math.min(0.95, half - 0.24)), 0.62, -1.3);
  M.scale.setScalar((vr ? 0.8 : 1) * (1 + 0.09 * Math.min(1, ST.pop)));
  if (ST.dirty && (ST.drawT -= dt) <= 0) { ST.drawT = 0.07; ST.dirty = false; styleDraw(); }
}
function styleDraw() {
  const g = ST.g, [name, lo, col] = RANKS[ST.rank], hi = RANKS[ST.rank + 1]?.[1] ?? TOP, F1 = 'Roboto, Helvetica, Arial, sans-serif';
  g.clearRect(0, 0, 512, 256); g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,9,11,0.85)';
  const put = (t, x, y, font, c, w) => { g.font = font; g.lineWidth = w; g.strokeText(t, x, y, 490); g.fillStyle = c; g.fillText(t, x, y, 490); };
  if (name) put(name, 500, 44, `italic 900 72px ${F1}`, col, 14);
  g.fillStyle = 'rgba(8,9,11,0.7)'; g.fillRect(212, 88, 288, 12); g.fillStyle = col; const w = 284 * Math.max(0, Math.min(1, (ST.pts - lo) / (hi - lo))); g.fillRect(498 - w, 90, w, 8);
  ST.lines.forEach(([t, n, stale], i) => put(`${t}   +${n}`, 500, 126 + i * 40, `700 ${i ? 26 : 32}px ${F1}`, stale ? '#8b94a1' : i ? '#c9ced4' : '#ffffff', 8));
  ST.tex.needsUpdate = true;
}
