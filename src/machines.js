// [v71] The big machines in the maps, all of them live: the through train at Halloran St. (and the third rail),
// Kessler Packing's hook line, conveyor, grinder and band saw, Mercy General's strap-down tables. Each has
// buttons you press with a hand (or E, or a click with nothing in your hand).
import * as THREE from '../vendor/three.module.js';
let C = null, BX = [], G = null, L = [], key = null;   // G: this map's group, L: its machines
const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), a0 = V(), a1 = V(), a2 = V(), a3 = V(), UP = V(0, 1, 0), PI = Math.PI, HP = PI / 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
export const stats = { trains: 0, hit: 0, zapped: 0, hooked: 0, ground: 0, sawn: 0, strapped: 0, pressed: 0 };
export const buttons = [];
export function init(ctx) { C = ctx; }
export const list = () => L;
const mats = {};
const mat = (k, hex, o = {}) => mats[k] ??= new THREE.MeshStandardMaterial({ color: hex, roughness: o.r ?? 0.55, metalness: o.m ?? 0, map: o.map ?? null, emissive: o.e ?? 0, side: o.side ?? THREE.FrontSide });
const steel = () => mat('steel', 0x9aa0a4, { r: 0.42, m: 0.55 }), dark = () => mat('dark', 0x2b2d30, { r: 0.7, m: 0.3 }), iron = () => mat('iron', 0x55585a, { r: 0.6, m: 0.5 }), yellow = () => mat('yellow', 0xd9a514, { r: 0.55 }), red = () => mat('red', 0xb81a14, { r: 0.4 }), green = () => mat('green', 0x1d7a34, { r: 0.4 }), leather = () => mat('leather', 0x4a2c17, { r: 0.8 });
function add(geo, m, x = 0, y = 0, z = 0, p = G) { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }
const box = (m, w, h, d, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const solid = (x0, y0, z0, x1, y1, z1, o = {}) => { const b = { min: V(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), max: V(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)), ...o }; BX.push(b); return b; };

// ---- a button on a steel box: at (x, y, z), facing n
function button(x, y, z, n, label, fn, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.quaternion.setFromUnitVectors(V(0, 0, 1), n); G.add(g);
  box(yellow(), 0.17, 0.25, 0.07, 0, 0, 0.035, g); const ring = add(new THREE.CylinderGeometry(0.047, 0.052, 0.014, 26).rotateX(HP), steel(), 0, 0.045, 0.076, g);
  const cap = add(new THREE.CylinderGeometry(0.036, 0.040, 0.034, 26).rotateX(HP), o.green ? green() : red(), 0, 0.045, 0.094, g);
  const tex = canvas(256, 128, (c, w, h) => { c.fillStyle = '#14161a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8d4c4'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#ece8da'; c.textAlign = 'center'; c.textBaseline = 'middle'; const ls = label.split('|'); let s = 46; c.font = `bold ${s}px Helvetica, Arial, sans-serif`; const W = Math.max(...ls.map(l => c.measureText(l).width)); if (W > w - 30) { s *= (w - 30) / W; c.font = `bold ${s}px Helvetica, Arial, sans-serif`; } ls.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (ls.length - 1) / 2) * s * 1.06)); });
  add(new THREE.PlaneGeometry(0.142, 0.071), new THREE.MeshBasicMaterial({ map: tex }), 0, -0.068, 0.0712, g);
  const b = { pos: V(0, 0.045, 0.1).applyQuaternion(g.quaternion).add(g.position), n: n.clone(), cap, fn, cd: 0, down: 0, g, tex }; buttons.push(b); return b;
}
function press(b, h) { if (b.cd > 0) return; b.cd = 0.6; b.down = 1; stats.pressed++; C.sfx.beep?.(); C.sfx.impact('metal', b.pos, 0.25); C.pulse(h, 0.6, 45); b.fn(b); }
// the desktop: E or a click at one you're looking at
export function use(o, d, max = 2.6) { let best = null, bt = Math.min(max, 2.6); for (const b of buttons) { a0.subVectors(b.pos, o); const t = a0.dot(d); if (t > 0 && t < bt && a0.addScaledVector(d, -t).length() < 0.14) { bt = t; best = b; } } if (!best) return false; press(best, null); return true; }
function buttonTick(dt) {
  for (const b of buttons) { b.cd -= dt; b.down = Math.max(0, b.down - dt * 5); b.cap.position.z = 0.094 - 0.014 * Math.min(1, b.down * 2); if (b.cd <= 0) for (const h of C.hands()) if (h.ctrl && !h.lost && h.pos.distanceTo(b.pos) < 0.085) { press(b, h); break; } }
}
// what a body's made of, in the way of a machine
const LIMB = ['lForearm', 'rForearm', 'lUpperArm', 'rUpperArm', 'lShin', 'rShin', 'lThigh', 'rThigh'];
const bonesOf = d => d.bones.filter(b => !b.severed && !b.a.gone && !b.b.gone);
const push = (p, x, y, z, k = 1) => { const w = C.dt(); p.prev.x += (p.pos.x - x * w - p.prev.x) * k; p.prev.y += (p.pos.y - y * w - p.prev.y) * k; p.prev.z += (p.pos.z - z * w - p.prev.z) * k; };
const kill = (d, name, worth) => { const was = d.alive; if (was) { d.hp = 0; d.die(); } C.trick(name, worth, d, was); };

// ================================================================ the subway
const TS = 2.45, TN = -2.45, PLAT = 1.15;
function trainMesh() {
  const g = new THREE.Group(), CL = 14.9, H = 2.75, W = 2.92, y0 = 0.92;
  const side = canvas(2048, 384, (c, w, h) => {
    c.fillStyle = '#8f9599'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 9) { c.fillStyle = y > h * 0.52 ? 'rgba(40,44,48,.28)' : 'rgba(255,255,255,.10)'; c.fillRect(0, y, w, 3); } c.fillStyle = '#a82019'; c.fillRect(0, h * 0.53, w, 14);
    const dw = 170; for (const u of [0.16, 0.5, 0.84]) { const x = u * w; c.fillStyle = '#7d8387'; c.fillRect(x - dw / 2, h * 0.08, dw, h * 0.88); c.strokeStyle = '#17191b'; c.lineWidth = 4; c.strokeRect(x - dw / 2, h * 0.08, dw, h * 0.88); c.beginPath(); c.moveTo(x, h * 0.08); c.lineTo(x, h * 0.96); c.stroke(); }
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(25,20,14,${Math.random() * 0.13})`; c.fillRect(Math.random() * w, h * R(0.5, 1), R(4, 40), R(10, 120)); }
  });
  const glow = canvas(2048, 384, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const win = (x, ww) => {   // a lit window: the far wall and its ad cards, the rail and straps, whoever's riding
      const y = h * 0.14, H2 = h * 0.34; c.save(); c.beginPath(); c.roundRect(x, y, ww, H2, 7); c.clip(); const q = c.createLinearGradient(0, y, 0, y + H2); q.addColorStop(0, '#f2eed8'); q.addColorStop(0.3, '#cfcab4'); q.addColorStop(1, '#8d8876'); c.fillStyle = q; c.fillRect(x, y, ww, H2);
      c.fillStyle = '#4a4e50'; c.fillRect(x + ww * 0.12, y + 30, ww * 0.76, 48); c.fillStyle = '#20262c'; c.fillRect(x + ww * 0.12 + 4, y + 34, ww * 0.76 - 8, 40); c.fillStyle = pick(['#7a3a2a', '#2a5a7a', '#8a7a2a']); c.fillRect(x, y + 5, ww * 0.6, 14); c.fillStyle = '#b45a24'; c.fillRect(x, y + H2 - 20, ww, 20);
      c.strokeStyle = '#6d6f6c'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + 23); c.lineTo(x + ww, y + 23); c.stroke(); c.lineWidth = 2; for (let u = x + 9; u < x + ww; u += 24) { c.beginPath(); c.moveTo(u, y + 23); c.lineTo(u, y + 34); c.stroke(); c.beginPath(); c.arc(u, y + 39, 5, 0, 7); c.stroke(); }
      for (let n = Math.random() < 0.5 ? 0 : ww > 80 && Math.random() < 0.4 ? 2 : 1, u = x + ww * R(0.25, 0.5); n > 0; n--, u += R(40, 56)) { const r = R(11, 13.5), hy = y + R(56, 70), ln = R(-4, 4), skin = pick(['#8a644c', '#6b4a36', '#a67d62', '#51382a']), coat = pick(['#23272e', '#39322c', '#2b3a31', '#4b2a2a', '#30343f']), hair = pick(['#17120e', '#33241a', '#4a4642']); c.fillStyle = coat; c.beginPath(); c.moveTo(u - r * 2.3, y + H2); c.bezierCurveTo(u - r * 2.4, hy + r * 1.9, u - r * 1.6, hy + r * 1.35, u - r * 0.5, hy + r * 1.1); c.lineTo(u + r * 0.5, hy + r * 1.1); c.bezierCurveTo(u + r * 1.6, hy + r * 1.35, u + r * 2.4, hy + r * 1.9, u + r * 2.3, y + H2); c.fill(); c.fillStyle = skin; c.fillRect(u - r * 0.42, hy + r * 0.5, r * 0.84, r * 0.9); c.beginPath(); c.ellipse(u + ln * 0.4, hy, r * 0.78, r * 1.06, ln * 0.02, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); c.ellipse(u + ln * 0.4, hy - r * 0.42, r * 0.84, r * 0.72, 0, PI, 0); c.fill(); c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(u + ln * 0.4 + r * 0.4, hy, r * 0.4, r, 0, 0, 7); c.fill(); }
      c.restore(); };
    for (const u of [0.16, 0.5, 0.84]) { win(u * w - 70, 56); win(u * w + 14, 56); } for (const u of [0.04, 0.255, 0.35, 0.605, 0.7, 0.93]) win(u * w - 62, 124);
  });
  const front = canvas(512, 512, (c, w, h) => { c.fillStyle = '#7b8185'; c.fillRect(0, 0, w, h); c.fillStyle = '#a82019'; c.fillRect(0, h * 0.62, w, 26); c.fillStyle = '#101214'; c.fillRect(34, 70, 170, 190); c.fillRect(308, 70, 170, 190); c.fillStyle = '#5e6468'; c.fillRect(216, 60, 80, 420); c.fillStyle = '#101214'; c.fillRect(230, 80, 52, 150); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(20,14,8,${Math.random() * 0.16})`; c.fillRect(Math.random() * w, h * R(0.4, 1), R(5, 50), R(5, 70)); } });
  const fglow = canvas(512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffa224'; c.font = 'bold 34px Helvetica'; c.textAlign = 'center'; c.fillText('9  NOT IN SERVICE', w / 2, 44); c.fillStyle = '#1b1c16'; c.fillRect(34, 70, 170, 190); });
  const sm = new THREE.MeshStandardMaterial({ map: side, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.05, roughness: 0.45, metalness: 0.4 }), fm = new THREE.MeshStandardMaterial({ map: front, emissiveMap: fglow, emissive: 0xffffff, roughness: 0.5, metalness: 0.3 }), top = dark();
  for (let i = 0; i < 3; i++) {
    const x = -CL / 2 - i * CL, body = add(new THREE.BoxGeometry(CL - 0.3, H, W), [fm, i === 2 ? fm : top, top, top, sm, sm], x, y0 + H / 2, 0, g); body.name = 'train';
    box(top, CL - 1.2, 0.42, 2.4, x, 0.62, 0, g); box(top, 5.5, 0.26, 1.7, x, y0 + H + 0.12, 0, g); for (const s of [-1, 1]) { box(iron(), 2.5, 0.34, 2.2, x + s * 4.9, 0.44, 0, g); for (const q of [-0.9, 0.9]) for (const z of [-0.72, 0.72]) add(new THREE.CylinderGeometry(0.4, 0.4, 0.13, 20).rotateX(HP), iron(), x + s * 4.9 + q, 0.4, z, g); }
  }
  box(steel(), 0.16, 0.24, 2.6, 0, 0.86, 0, g); box(yellow(), 0.1, 0.1, 2.5, 0.02, 0.62, 0, g);
  const lamps = []; for (const z of [-1.05, 1.05]) { add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 18).rotateZ(HP), new THREE.MeshBasicMaterial({ color: 0xfffbe8 }), -0.12, 1.32, z, g); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.halo(), color: 0xfff2cc, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 })); s.scale.setScalar(2.9); s.position.set(0.15, 1.32, z); g.add(s); lamps.push(s); }
  // their light thrown down the track ahead
  const beam = canvas(256, 128, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = (y / h - 0.5) * 2, wd = 0.45 + 0.5 * u, f = Math.max(0, 1 - Math.abs(v) / wd), a = Math.pow(1 - u, 1.5) * f * f * (3 - 2 * f) * Math.min(1, u * 12), k = (y * w + x) * 4; im.data[k] = 255 * a; im.data[k + 1] = 236 * a; im.data[k + 2] = 196 * a; im.data[k + 3] = 255; } c.putImageData(im, 0, 0); });
  const bm = add(new THREE.PlaneGeometry(13, 4.2).rotateX(-HP), new THREE.MeshBasicMaterial({ map: beam, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }), 6.5, 0.27, 0, g); bm.renderOrder = 3;
  return { g, len: CL * 3, lamps };
}
const splatTex = () => mats.splat ??= canvas(256, 256, (c, w) => { const blob = (x, y, r) => { c.beginPath(); const k = R(0, 6), m = R(0, 6); for (let i = 0; i <= 60; i++) { const a = i / 60 * PI * 2, q = r * (1 + 0.13 * Math.sin(a * 3 + k) + 0.08 * Math.sin(a * 7 + m) + 0.05 * Math.sin(a * 11 + k * 2)); c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); }; c.fillStyle = 'rgba(92,6,6,.93)'; blob(128, 104, 60); for (let i = 0; i < 34; i++) { const a = R(0, 7), q = R(50, 118); blob(128 + Math.cos(a) * q, 104 + Math.sin(a) * q, R(2, 12)); } for (let i = 0; i < 9; i++) { const x = R(80, 176); c.fillRect(x, 120, R(3, 8), R(50, 130)); } });
function subway() {
  const T = { ph: 'wait', t: 26, x: 0, v: 17.5, mesh: null, hit: new Set(), zap: 0, called: false };
  T.call = () => { if (T.ph !== 'wait') return; T.t = Math.min(T.t, 0.4); T.called = true; };
  button(5.0, PLAT + 1.3, 6.73, V(0, 0, -1), 'CALL|TRAIN', T.call); button(-5.0, PLAT + 1.3, -7.13, V(0, 0, 1), 'CALL|TRAIN', T.call);
  T.mesh = trainMesh(); T.mesh.g.visible = false; T.mesh.g.position.set(-60, 0, TS); G.add(T.mesh.g);
  const far = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.halo(), color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); far.position.set(-23.2, 1.5, TS); far.scale.setScalar(4); G.add(far);
  T.tick = dt => {
    const m = T.mesh; T.t -= dt;
    if (T.ph === 'wait') { C.sfx.machine('train', 'train', a0.set(-22, 1, TS), 0); if (T.t <= 0) { T.ph = 'warn'; T.t = 4.2; C.sfx.horn(a0.set(-20, 2, TS)); } far.material.opacity = 0; }
    else if (T.ph === 'warn') { const k = 1 - T.t / 4.2; far.material.opacity = k * 0.95; far.scale.setScalar(1.5 + k * 5); C.sfx.machine('train', 'train', a0.set(-24 - T.t * 10, 1, TS), 0.25 + 0.6 * k); if (T.t <= 0) { T.ph = 'run'; T.x = -23.4; T.hit.clear(); m.g.visible = true; stats.trains++; C.sfx.horn(a0.set(-14, 2, TS)); } }
    else { T.x += T.v * dt; far.material.opacity = Math.max(0, far.material.opacity - dt * 3); m.g.position.x = T.x; const tail = T.x - m.len, hx = C.head().x; C.sfx.machine('train', 'train', a0.set(clamp(hx, tail, T.x), 1, TS), 1); trainHits(T, tail, dt); if (Math.random() < dt * 5) C.gore.sparks(a1.set(clamp(T.x - R(2, 30), -22, 22), 0.24, TS + pick([-0.72, 0.72])), 5); if (tail > 24.5) { T.ph = 'wait'; T.t = R(45, 80); T.called = false; m.g.visible = false; } }
    thirdRail(T, dt);
  };
  L.push(T); return T;
}
function trainHits(T, tail, dt) {
  const nose = T.x, inside = p => p.x > tail && p.x < nose && Math.abs(p.z - TS) < 1.46 && p.y > 0.42 && p.y < 3.7;
  for (const d of C.dummies()) {
    if (d.gone) continue; const q = d.p.pelvis.pos; if (Math.abs(q.z - TS) > 2.6 || q.x < tail - 1.5 || q.x > nose + 1.5) continue;
    let n = 0; for (const p of d.all) if (!p.gone && inside(p.pos)) { n++; if (p.pos.x > nose - 2.2) p.pos.x = nose + 0.04; push(p, T.v * 0.95, 1.2, (p.pos.z - TS) * 1.4, 0.8); }
    if (n && !T.hit.has(d)) {
      T.hit.add(d); if (d.brain && C.boss?.(d)) { stats.hit++; continue; } stats.hit++; C.wake(d); if (T.called) C.credit(d, 4000); const at = d.p.chest.pos.clone(), was = d.alive; C.strike(d, null, at, V(1, 0, 0), 9); C.sfx.bash(at); C.sfx.thud(at); C.sfx.splat(at); C.sfx.snap?.(at);
      const bs = bonesOf(d).filter(b => LIMB.includes(b.name)); for (let i = 0; i < 3 && bs.length; i++) { const b = bs.splice(Math.floor(Math.random() * bs.length), 1)[0]; if (!b.severed) d.sever(b); } if (Math.random() < 0.55) d.splitWaist(); if (Math.random() < 0.4 && !d.headGone) d.explodeHead();
      for (let i = 0; i < 4; i++) C.gore.spray(at, V(R(0.2, 1), R(0, 0.9), R(-1, 1)).normalize(), 40, 9, 0.8); C.gore.gibs(at, 14, undefined, 2.6); kill(d, was ? 'HIT BY THE TRAIN' : 'TRAIN', was ? 50 : 12); if (d.alive) { d.hp = 0; d.die(); }
      for (const p of d.all) if (!p.gone && p.pos.x > nose - 3) push(p, R(7, 13), R(1, 5), R(-2.5, 2.5), 0.9);
      const s = add(new THREE.PlaneGeometry(1.5, 1.5), mats.splatM ??= new THREE.MeshBasicMaterial({ map: splatTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), -0.13, clamp(at.y, 1.2, 2.8), clamp(at.z - TS, -0.8, 0.8), T.mesh.g); s.rotation.set(0, HP, 0); (T.marks ??= []).push(s); if (T.marks.length > 8) { const o = T.marks.shift(); o.removeFromParent(); o.geometry.dispose(); } const near = C.head().distanceTo(at); if (near < 5) C.splash(at, near < 2.5 ? 26 : 10); C.pulse(null, 1, 220); C.freeze(0.12, 1, d);
    }
    // whatever's lying across a rail when the wheels come over it
    if ((d.railT = (d.railT ?? 0) - dt) <= 0) for (const s of [-0.7175, 0.7175]) { const z = TS + s; for (const b of bonesOf(d)) { const A = b.a.pos, B = b.b.pos; if (Math.max(A.y, B.y) > 0.55 || (A.z - z) * (B.z - z) > 0 || A.x < tail || A.x > nose || b.name === 'head') continue; const at = a2.copy(A).lerp(B, clamp((z - A.z) / (B.z - A.z || 1e-5), 0.1, 0.9)).clone(); d.railT = 0.12; d.cutLimbAt(b, at); C.gore.spray(at, UP, 26, 4, 0.8); C.sfx.squish(at); if (d.alive) { d.hp -= 60; if (d.hp <= 0) kill(d, 'RUN OVER', 40); } break; }
      const A = d.p.neck.pos, B = d.p.pelvis.pos; if (!d.split && Math.max(A.y, B.y) < 0.55 && (A.z - z) * (B.z - z) < 0 && A.x > tail && A.x < nose) { d.railT = 0.3; d.splitWaist(); C.gore.spray(B, UP, 40, 5, 0.8); C.sfx.splat(B); kill(d, 'CUT IN HALF BY THE TRAIN', 50); } }
  }
  for (const t of C.tools()) if (!t.held && !t.npc && !t.stuck) for (const p of [t.a, t.b]) if (inside(p.pos)) push(p, T.v, R(1, 4), R(-3, 3));
  const h = C.head(), P = C.P; if (h.x > tail - 0.2 && h.x < nose + 0.5 && Math.abs(h.z - TS) < 1.62 && P.y < 0.85) { P.vx = T.v; P.vy = 4; P.onGround = false; if (!(T.me > performance.now())) { T.me = performance.now() + 1500; C.sfx.bash(h); C.pulse(null, 1, 300); C.hurtMe(400); } }
}
function thirdRail(T, dt) {
  for (const d of C.dummies()) { if (d.gone || d.asleep || (d.railZ = (d.railZ ?? 0) - dt) > 0 || d.p.pelvis.pos.y > 1.4 || Math.abs(d.p.pelvis.pos.z) > 2.6) continue;
    for (const n of ['lFoot', 'rFoot', 'lHand', 'rHand', 'head', 'chest']) { const p = d.p[n]; if (p.gone || p.pos.y > 0.4 || Math.min(Math.abs(p.pos.z - 1.1), Math.abs(p.pos.z + 1.1)) > 0.1) continue; d.railZ = 1.1; const at = p.pos.clone(); C.zap(at); C.gore.sparks(at, 24); if (d.alive) { stats.zapped++; d.tase(1.4); d.hp -= 45; if (d.hp <= 0) kill(d, 'THIRD RAIL', 34); else C.trick('THIRD RAIL', 16, d); } else for (const q of d.all) if (!q.pinned) push(q, R(-1, 1), R(0, 2.4), R(-1, 1), 0.5); break; } }
  const h = C.head(), P = C.P; if (P.y < 0.3 && Math.min(Math.abs(h.z - 1.1), Math.abs(h.z + 1.1)) < 0.13 && Math.abs(h.x) < 23 && !(T.shock > performance.now())) { T.shock = performance.now() + 1300; C.zap(h); C.pulse(null, 1, 400); C.hurtMe(35); P.vz = (h.z > 0 ? 1 : -1) * 4; P.vy = 2.5; P.onGround = false; }
}
// ================================================================ the meat plant
const FL = 1.2;
function hookLine() {
  const M = { on: true, s: 0, v: 0, hooks: [] }, X0 = -8.2, X1 = 6.2, ZA = -6.75, ZB = -7.75, r = 0.5, LS = X1 - X0, P = LS * 2 + PI * 2 * r, HY = FL + 1.56, top = FL + 3.2;
  const at = (s, o) => { s = ((s % P) + P) % P; if (s < LS) return o.set(X0 + s, 0, ZA); s -= LS; if (s < PI * r) { const a = s / r; return o.set(X1 + Math.sin(a) * r, 0, (ZA + ZB) / 2 + Math.cos(a) * r); } s -= PI * r; if (s < LS) return o.set(X1 - s, 0, ZB); s -= LS; const a = s / r; return o.set(X0 - Math.sin(a) * r, 0, (ZA + ZB) / 2 - Math.cos(a) * r); };
  const pts = Array.from({ length: 80 }, (_, i) => at(i / 80 * P, V()).setY(top)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, 0.028, 7, true), steel());
  for (const x of [-7, -2.4, 2.2, 5.6]) for (const z of [ZA, ZB]) box(steel(), 0.04, 1.6, 0.04, x, top + 0.8, z);
  const J = [[0, 0.34, 0], [0, 0.16, 0], [0, 0.02, 0.004], [0, -0.085, 0.036], [0, -0.115, 0.095], [0, -0.075, 0.15], [0, 0.02, 0.168]].map(p => V(...p)), hg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(J), 40, 0.0105, 9), tip = new THREE.ConeGeometry(0.0105, 0.05, 9).translate(0, 0.044, 0.168), chain = new THREE.TorusGeometry(0.019, 0.0048, 5, 10);
  for (let i = 0; i < 8; i++) { const g = new THREE.Group(); G.add(g); add(hg, steel(), 0, 0, 0, g); add(tip, steel(), 0, 0, 0, g); box(iron(), 0.1, 0.09, 0.05, 0, top - HY - 0.02, 0, g); for (let y = 0.36, k = 0; y < top - HY - 0.05; y += 0.052, k++) { const c = add(chain, steel(), 0, y, 0, g); c.scale.y = 1.5; c.rotation.y = k % 2 ? HP : 0; } M.hooks.push({ g, s: i * P / 8, d: null, sw: 0, w: 0, tip: V() }); }
  button(-9.2, FL + 1.35, -7.2, V(1, 0, 0), 'HOOK LINE|START / STOP', () => { M.on = !M.on; C.sfx.clunk(a0.set(-1, top, -7.2)); }); box(iron(), 0.07, FL + 0.35, 0.07, -9.24, FL + 0.65, -7.2);
  M.tick = dt => {
    M.v += ((M.on ? 0.55 : 0) - M.v) * Math.min(1, dt * 2.5); const hd = C.head(); C.sfx.machine('hooks', 'motor', a0.set(clamp(hd.x, X0, X1), top, -7.2), M.v / 0.55 * 0.22);
    for (const h of M.hooks) {
      h.s += M.v * dt; const x0 = h.g.position.x, z0 = h.g.position.z; at(h.s, a0); h.w += (-h.sw * 16 - h.w * 1.6 + (M.on ? 0 : 0.0)) * dt; h.sw += h.w * dt; h.g.position.set(a0.x, HY, a0.z); if (x0 || z0) h.g.rotation.y = Math.atan2(a0.x - x0, a0.z - z0) + PI; h.g.rotation.z = h.sw * 0.4; h.tip.set(0, 0.02, 0.168).applyAxisAngle(UP, h.g.rotation.y).add(h.g.position);
      const d = h.d; if (d) { if (d.gone || !C.pins().includes(h.pin)) { h.d = null; h.pin = null; h.cd = 1.5; continue; } h.pin.at.copy(h.tip); h.pin.at.y -= 0.03; if (d.alive) { d.hp -= dt * 5; d.downT = Math.max(d.downT ?? 0, 1); d.bleeding = Math.max(d.bleeding ?? 0, 0.5); if (Math.random() < dt * 0.35) C.say(d, 'hurtBad'); if (Math.random() < dt * 0.8) push(d.p[pick(['lFoot', 'rFoot', 'lHand', 'rHand'])], R(-3, 3), R(0, 2), R(-3, 3), 0.7); if (d.hp <= 0) kill(d, 'BLED OUT ON THE HOOK', 24); } continue; }
      if ((h.cd = (h.cd ?? 0) - dt) > 0) continue;
      for (const e of C.dummies()) { if (e.gone || e.asleep || e.onHook || e.boss || !(e.heldBy || e.mineT > performance.now())) continue; const c = e.p.chest; if (c.gone || c.detached || Math.hypot(c.pos.x - h.tip.x, c.pos.z - h.tip.z) > 0.24 || c.pos.y < h.tip.y - 0.35 || c.pos.y > h.tip.y + 0.35) continue;
        C.letGo(e); stats.hooked++; C.credit(e, 3000); const at2 = c.pos.clone(), dir = a1.set(0, 0, -1).applyAxisAngle(UP, h.g.rotation.y).clone(); e.addWound(null, at2, dir, 'stab', true); C.gore.spray(at2, dir, 34, 4, 0.7); C.sfx.stab(at2); C.sfx.squish(at2); h.d = e; h.w += 2.5; h.pin = C.pin(e, c, h.tip, { str: 99, trap: h }); if (e.alive) { C.topple(e, 0.3, 0); e.hp -= 30; C.say(e, 'hurtBad'); if (e.hp <= 0) e.die(); } C.trick('ON THE HOOK', 30, e, !e.alive); C.pulse(null, 0.8, 120); break; }
    }
  };
  L.push(M); return M;
}
function grinder() {
  const gx = 5.95, gz = -1.2, B = { on: true, v: 0, eat: 0, pile: 0, a: 0, load: 0 }, x0 = -15.9, x1 = 5.05, Y = FL + 0.89;
  const bt = canvas(128, 128, (c, w, h) => { c.fillStyle = '#26282a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '120,120,118'},.12)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = '#3c3f41'; c.fillRect(0, 0, 9, h); c.fillStyle = '#121314'; c.fillRect(9, 0, 4, h); }); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(42, 1);
  add(new THREE.PlaneGeometry(x1 - x0, 0.6).rotateX(-HP), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.85 }), (x0 + x1) / 2, Y + 0.003, gz);
  // the hopper: an open steel box with sloping throat plates, two toothed rolls turning in at the bottom
  const hx = canvas(512, 512, (c, w, h) => { c.fillStyle = '#a9afb3'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '30,34,38'},${R(0.02, 0.09)})`; c.fillRect(R(-60, w), R(0, h), R(30, 190), 1); } for (let i = 0; i < 13; i++) { const x = R(0, w), y = R(-20, h * 0.3), l = R(40, 260), g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(70,12,8,${R(0.25, 0.7)})`); g.addColorStop(1, 'rgba(70,12,8,0)'); c.fillStyle = g; c.fillRect(x, y, R(3, 13), l); } const q = c.createLinearGradient(0, h * 0.7, 0, h); q.addColorStop(0, 'rgba(38,20,12,0)'); q.addColorStop(1, 'rgba(38,20,12,.6)'); c.fillStyle = q; c.fillRect(0, h * 0.7, w, h * 0.3); });
  const S = new THREE.MeshStandardMaterial({ map: hx, roughness: 0.38, metalness: 0.35 }), th = 0.05, w = 0.82, l = 0.74, hT = 1.12, hW = 0.86; box(S, th, hW, l * 2, gx - w, FL + hW / 2, gz); box(S, th, hT, l * 2, gx + w, FL + hT / 2, gz); for (const s of [-1, 1]) box(S, w * 2 + th, hT, th, gx, FL + hT / 2, gz + s * l);
  for (const s of [-1, 1]) { const p = box(S, 0.03, 0.62, l * 2 - 0.06, gx + s * 0.62, FL + 0.62, gz); p.rotation.z = -s * 0.5; box(yellow(), th * 1.4, 0.05, l * 2 + 0.1, gx + s * w, FL + (s < 0 ? hW : hT), gz); box(yellow(), w * 2 + 0.1, 0.05, th * 1.4, gx, FL + hT, gz + s * l); }
  box(dark(), w * 2 - 0.1, 0.05, l * 2 - 0.1, gx, FL + 0.1, gz); solid(gx - w - 0.03, 0, gz - l, gx - w + 0.03, FL + hW, gz + l); solid(gx + w - 0.03, 0, gz - l, gx + w + 0.03, FL + hT, gz + l); for (const s of [-1, 1]) solid(gx - w, 0, gz + s * l - 0.03, gx + w, FL + hT, gz + s * l + 0.03);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(S, 0.045, hT - 0.06, 0.035, gx - w + 0.14 + i * (w * 2 - 0.28) / 3, FL + hT / 2 - 0.02, gz + s * (l + 0.035)); for (const s of [-1, 1]) box(S, w * 2 + 0.06, 0.05, 0.05, gx, FL + 0.6, gz + s * (l + 0.04));
  const warn = canvas(256, 192, (c, w, h) => { c.fillStyle = '#e0aa18'; c.fillRect(0, 0, w, h); c.fillStyle = '#16150f'; c.fillRect(8, 8, w - 16, 58); c.fillStyle = '#e0aa18'; c.font = 'bold 44px Helvetica, Arial'; c.textAlign = 'center'; c.fillText('DANGER', w / 2, 53); c.fillStyle = '#16150f'; c.font = 'bold 27px Helvetica, Arial'; c.fillText('ROTATING ROLLS', w / 2, 104); c.fillText('KEEP HANDS', w / 2, 140); c.fillText('CLEAR', w / 2, 172); });
  for (const s of [-1, 1]) { const q = add(new THREE.PlaneGeometry(0.34, 0.255), new THREE.MeshStandardMaterial({ map: warn, roughness: 0.6 }), gx, FL + 0.84, gz + s * (l + 0.028)); if (s < 0) q.rotation.y = PI; }
  const rolls = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(gx + s * 0.235, FL + 0.46, gz); G.add(g); add(new THREE.CylinderGeometry(0.165, 0.165, l * 2 - 0.1, 26).rotateX(HP), iron(), 0, 0, 0, g); const n = 9, m = 9, I = new THREE.InstancedMesh(new THREE.ConeGeometry(0.036, 0.085, 5), S, n * m), q = new THREE.Object3D(); let k = 0; for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = j / n * PI * 2 + i * 0.35 * s; q.position.set(Math.cos(a) * 0.195, Math.sin(a) * 0.195, -l + 0.12 + i * (l * 2 - 0.24) / (m - 1)); q.rotation.set(0, 0, a - HP); q.updateMatrix(); I.setMatrixAt(k++, q.matrix); } g.add(I); return { g, s }; });
  // the spout on the side and what comes out of it
  const sp = add(new THREE.CylinderGeometry(0.15, 0.2, 0.34, 20).rotateZ(HP), S, gx + w + 0.16, FL + 0.4, gz), spg = new THREE.SphereGeometry(0.93, 28, 12, 0, PI * 2, 0, HP);
  // the pile: ground meat, worm after worm of it, red with fat through it
  const pile = new THREE.Group(); pile.position.set(gx + w + 0.44, FL, gz); G.add(pile); add(spg, mats.mince ??= new THREE.MeshStandardMaterial({ color: 0x5e1412, roughness: 0.45 }), 0, 0, 0, pile);
  { const N = 420, wg = [0, 1, 2].map(k => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, i) => V((i / 5 - 0.5) * 0.62, Math.sin(i * 1.7 + k * 2) * 0.05 - Math.pow(i / 5 - 0.5, 2) * 0.32, Math.cos(i * (1.3 + k * 0.4) + k) * 0.11))), 14, 0.052, 6)), o = new THREE.Object3D(), cl = new THREE.Color(), n = V(), t = V(), bm = new THREE.Matrix4(), wm = mats.worm ??= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34 });
    for (let k = 0; k < 3; k++) { const I = new THREE.InstancedMesh(wg[k], wm, N / 3); for (let i = 0; i < N / 3; i++) { const th = R(0, PI * 2), y = Math.pow(Math.random(), 0.8), rr = Math.sqrt(1 - y * y); n.set(Math.cos(th) * rr, y, Math.sin(th) * rr); t.set(R(-1, 1), R(-1, 1), R(-1, 1)).cross(n).normalize(); a3.crossVectors(t, n); bm.makeBasis(t, n, a3); o.quaternion.setFromRotationMatrix(bm); const lump = 0.95 + 0.10 * Math.sin(th * 3 + y * 5); o.position.copy(n).multiplyScalar(lump); o.position.y = Math.max(0.03, o.position.y); o.scale.setScalar(R(0.75, 1.15)); o.updateMatrix(); I.setMatrixAt(i, o.matrix); const q = Math.random(); I.setColorAt(i, q < 0.16 ? cl.setRGB(0.72, 0.52, 0.44) : q < 0.5 ? cl.setRGB(0.50, 0.085, 0.07) : cl.setRGB(0.36, 0.045, 0.04)); } pile.add(I); } }
  pile.visible = false; const spout = V(gx + w + 0.34, FL + 0.4, gz);
  button(4.6, FL + 1.35, -0.62, V(0, 0, 1), 'GRINDER|START / STOP', () => { B.on = !B.on; C.sfx.clunk(a0.set(gx, FL + 1, gz)); }); box(iron(), 0.07, FL + 0.4, 0.07, 4.6, FL + 0.65, -0.66);
  const inHop = p => p.x > gx - w && p.x < gx + w && Math.abs(p.z - gz) < l && p.y > FL && p.y < FL + 0.95;
  B.tick = dt => {
    B.v += ((B.on ? 1 : 0) - B.v) * Math.min(1, dt * 2); B.load = Math.max(0, B.load - dt * 1.6); bt.offset.x -= B.v * 1.1 * dt / ((x1 - x0) / 42); B.a += B.v * dt * (2.6 - B.load); for (const r of rolls) r.g.rotation.z = -r.s * -B.a * 1; C.sfx.machine('grinder', B.load > 0.2 ? 'grind' : 'motor', a0.set(gx, FL + 0.6, gz), B.v * (0.42 + B.load * 0.5), 1 - B.load * 0.2); C.sfx.machine('belt', 'belt', a0.set(clamp(C.head().x, x0, x1), Y, gz), B.v * 0.16);
    if (B.v < 0.3) return; const bv = 1.1 * B.v, onBelt = p => p.x > x0 - 0.1 && p.x < x1 + 0.35 && Math.abs(p.z - gz) < 0.36 && p.y > Y - 0.05 && p.y < Y + 0.3;
    for (const d of C.dummies()) {
      if (d.gone || Math.abs(d.p.pelvis.pos.z - gz) > 2 || d.p.pelvis.pos.y < FL - 0.4) continue; let n = 0, k = 0; for (const p of d.all) { if (p.gone) continue; if (onBelt(p.pos)) n++; if (inHop(p.pos)) k++; }
      if (n >= 3 && !d.heldBy) { const f = Math.min(1, dt * 7); for (const p of d.all) if (!p.gone && !p.pinned) { const wv = C.dt(); p.prev.x += ((p.pos.x - bv * wv) - p.prev.x) * f; const q = p.pos, oz = q.z - gz; if (Math.abs(oz) < 1 && q.y > FL + 0.2) { const kz = Math.min(1, dt * 9); if (Math.abs(oz) > 0.26) { const m = (Math.sign(oz) * 0.26 - oz) * kz; q.z += m; p.prev.z += m; } if (q.y < Y + 0.06 && q.x < x1) { const m = (Y + 0.06 - q.y) * kz; q.y += m; p.prev.y += m; } } } if (d.alive) { d.downT = Math.max(d.downT ?? 0, 1.2); if (d.state === 'stand') C.topple(d, 0.3, 0); if (d.belt !== B) { d.belt = B; C.say(d, 'hurtBad'); } } }
      if (!k) continue; if (!d.gr) { d.gr = { t: 0.25, n: 0 }; C.wake(d); C.letGo(d); C.credit(d, 5000); stats.ground++; if (d.alive) { C.topple(d, 0.4, 0); C.say(d, 'agony'); } } const g = d.gr; B.load = 1; C.credit(d, 1500);
      for (const p of d.all) { if (p.gone || p.pinned || Math.hypot(p.pos.x - gx, p.pos.z - gz) > 1.5) continue; if (inHop(p.pos) || p.pos.y > FL + 0.9) push(p, (gx - p.pos.x) * 2.2 + R(-0.5, 0.5), p.pos.y > FL + 0.5 ? -1.25 : 0.1, (gz - p.pos.z) * 1.4 + R(-0.5, 0.5), Math.min(1, dt * 10)); }
      if (Math.random() < dt * 26) C.gore.spray(a1.set(gx + R(-0.2, 0.2), FL + 0.68, gz + R(-0.5, 0.5)), V(R(-0.6, 0.6), 1, R(-0.6, 0.6)).normalize(), 14, 3.6, 0.8); if (Math.random() < dt * 14) C.gore.gibs(spout, 2, undefined, 0.6);
      if ((g.t -= dt) > 0) continue; g.t = R(0.26, 0.44); g.n++; const bs = bonesOf(d).filter(b => LIMB.includes(b.name) && Math.min(b.a.pos.y, b.b.pos.y) < FL + 1.0 && (inHop(b.a.pos) || inHop(b.b.pos))).sort((p, q) => Math.min(p.a.pos.y, p.b.pos.y) - Math.min(q.a.pos.y, q.b.pos.y)); const c = a2.set(gx, FL + 0.62, gz).clone(); C.sfx.snap(c, 0.9); C.sfx.squish(c); C.gore.gibs(c, 6, undefined, 1.6); if (C.head().distanceTo(c) < 2) C.splash(c, 8); if (B.pile < 1) B.pile = Math.min(1, B.pile + 0.035);
      if (bs.length) { d.sever(bs[0]); if (d.alive) { d.hp -= 22; C.say(d, 'agony'); if (d.hp <= 0) kill(d, 'FED TO THE GRINDER', 55); } }
      else { if (d.alive) kill(d, 'FED TO THE GRINDER', 55); if (!d.split) d.splitWaist(); else if (!d.headGone) d.explodeHead(); g.done = (g.done ?? 0) + 1; if (g.done > 3) { C.gore.gibs(c, 26, undefined, 2); for (let i = 0; i < 3; i++) C.gore.spray(c, UP, 40, 5, 0.9); C.sfx.splat(c); B.pile = Math.min(1, B.pile + 0.16); C.vanish(d); } }
    }
    for (const t of C.tools()) if (!t.held && !t.npc && !t.stuck) for (const p of [t.a, t.b]) { if (onBelt(p.pos)) push(p, bv, 0, 0, 0.3); if (inHop(p.pos)) { push(p, R(-2, 2), R(4, 6), R(-2, 2)); C.gore.sparks(p.pos, 6); C.sfx.impact('metal', p.pos, 0.7); } }
    for (const it of C.items().list) { if (it.held || !it.parts) continue; const p = it.pos; if (onBelt(p)) { C.items().wake?.(it); for (const q of it.parts) push(q, bv, 0, 0, 0.3); } else if (inHop(p)) { C.items().wake?.(it); if (Math.random() < dt * 3) C.sfx.impact('metal', p, 0.3); } }
    const h = C.head(), P = C.P; if (Math.abs(h.x - gx) < w && Math.abs(h.z - gz) < l && P.y < FL + 0.8 && P.y > FL - 0.5 && !(B.me > performance.now())) { B.me = performance.now() + 450; B.load = 1; C.pulse(null, 1, 300); C.hurtMe(30); C.sfx.squish(h); }
    if (B.pile > 0.01) { pile.visible = true; const q = 0.10 + 0.36 * Math.cbrt(B.pile); pile.scale.set(q * 1.15, q * 0.62, q); }
  };
  L.push(B); return B;
}
function bandSaw() {
  const B = { on: false, v: 0, sawAt: V(-5.9, 0, -18.05) }, x = -5.9, z = -18.05, top = V(x, FL + 1.8, z), bot = V(x, FL + 0.98, z);
  const bt = canvas(32, 128, (c, w, h) => { c.fillStyle = '#b9bec2'; c.fillRect(0, 0, w, h); c.fillStyle = '#6a6f73'; for (let y = 0; y < h; y += 16) { c.beginPath(); c.moveTo(w, y); c.lineTo(w - 12, y + 12); c.lineTo(w, y + 16); c.fill(); } }); bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(1, 5); const bl = box(new THREE.MeshStandardMaterial({ map: bt, roughness: 0.3, metalness: 0.7 }), 0.004, 0.86, 0.026, x, FL + 1.39, z);
  button(-5.35, FL + 1.35, -18.08, V(0, 0, 1), 'BAND SAW|START / STOP', () => { B.on = !B.on; C.sfx.clunk(top); }); box(iron(), 0.06, FL + 0.3, 0.06, -5.35, FL + 0.6, -18.12);
  B.tick = dt => {
    B.v += ((B.on ? 1 : 0) - B.v) * Math.min(1, dt * 1.7); if (B.v > 0.02) bt.offset.y += dt * B.v * 23; let cut = false;
    if (B.v > 0.5) for (const d of C.dummies()) {
      if (d.gone || d.p.chest.pos.distanceToSquared(top) > 4.5) continue; let hit = null; for (const b of bonesOf(d)) { const hd = b.name === 'head', s2 = C.segSeg(bot, top, hd ? b.b.pos : b.a.pos, b.b.pos); if (Math.sqrt(s2) < (hd ? 0.085 : b.r * 0.75 + 0.012)) { hit = b; break; } }
      const trunk = !hit && !d.split && Math.sqrt(C.segSeg(bot, top, d.p.pelvis.pos, d.p.neck.pos)) < 0.12; if (!hit && !trunk) { d.sawT = Math.max(0, (d.sawT ?? 0) - dt * 0.4); continue; }
      cut = true; C.credit(d); C.wake(d); d.sawT = (d.sawT ?? 0) + dt; const at = hit ? a2.copy(hit.a.pos).lerp(hit.b.pos, hit.name === 'head' ? 1 : 0.5).setX(x).clone() : a2.set(x, clamp(d.p.chest.pos.y, bot.y, top.y), z).clone(); at.z = z; if (hit && hit.name !== 'head') { a1.subVectors(hit.b.pos, hit.a.pos); const t = clamp(a3.subVectors(at, hit.a.pos).dot(a1) / a1.lengthSq(), 0.05, 0.95); at.copy(hit.a.pos).addScaledVector(a1, t); }
      if (Math.random() < dt * 40) C.gore.spray(at, V(R(-0.3, 0.3), -0.4, R(0.3, 1)).normalize(), 9, 5, 0.8); if ((d.sawW = (d.sawW ?? 0) - dt) <= 0) { d.sawW = 0.16; d.addWound(hit, at, V(0, -1, 0), 'slash'); if (d.alive) { d.hp -= 9; C.say(d, 'agony'); if (d.hp <= 0) d.die(); } for (const h of C.hands()) C.pulse(h, 0.4, 40); if (C.head().distanceTo(at) < 1.4) C.splash(at, 5); }
      if (d.sawT < (hit ? hit.name === 'head' ? 0.7 : 0.36 : 1.1)) continue; d.sawT = 0; stats.sawn++; C.gore.spray(at, UP, 30, 4, 0.9); C.sfx.splat(at); if (hit) { if (hit.name === 'head') { d.sever(hit); kill(d, 'OFF AT THE NECK', 40); } else { d.cutLimbAt(hit, at); if (d.alive) d.hp -= 20; C.trick('SAWN OFF', 24, d, !d.alive); } } else { a1.subVectors(d.p.neck.pos, d.p.pelvis.pos).normalize(); if (Math.abs(a1.z) > 0.72) d.splitVertical(); else d.splitWaist(); kill(d, 'BAND SAWED IN HALF', 50); }
    }
    C.sfx.machine('bandsaw', 'bandsaw', top, B.v * (cut ? 0.6 : 0.34), cut ? 0.8 : B.v);
    if (B.v > 0.5) for (const h of C.hands()) if (h.ctrl && !h.lost && h.pos.y > bot.y && h.pos.y < top.y && Math.hypot(h.pos.x - x, h.pos.z - z) < 0.04 && !(B.me > performance.now())) { B.me = performance.now() + 500; C.pulse(h, 1, 250); C.cutMe(h, 30); C.gore.spray(h.pos, UP, 20, 4, 0.6); }
  };
  L.push(B); return B;
}
// ================================================================ the hospital
function strapTable(tx, y, tz, arms, bx, bn) {
  const T = { d: null, pins: [], t: 0, beep: 0 }, sg = new THREE.Group(); G.add(sg); sg.visible = false; const arc = (w, h, z, r = 0.02) => { const c = new THREE.CatmullRomCurve3([V(-w, 0, z), V(-w * 0.98, h * 0.55, z), V(-w * 0.55, h, z), V(0, h * 1.07, z), V(w * 0.55, h, z), V(w * 0.98, h * 0.55, z), V(w, 0, z)]), q = new THREE.TubeGeometry(c, 30, r, 6); q.translate(0, 0, -z); q.scale(1, 1, 2.1); q.translate(0, 0, z * 1); return q; };
  sg.position.set(tx, y, tz); for (const [w, h, z] of [[0.27, 0.25, -0.42], [0.25, 0.22, 0.02], [0.25, 0.17, 0.62]]) { add(arc(w, h, z, 0.013), leather(), 0, 0, 0, sg); box(steel(), 0.07, 0.014, 0.05, 0.05, h * 1.05 + 0.012, z, sg); }
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.045, 0.013, 7, 18).scale(1, 1, 2.2).rotateY(arms.board ? HP : 0), leather(), s * arms.x, 0.035, arms.z, sg);
  const spots = s => ({ lHand: [-arms.x, 0.05, arms.z], rHand: [arms.x, 0.05, arms.z], lFoot: [-0.13, 0.08, 0.86 * s], rFoot: [0.13, 0.08, 0.86 * s], pelvis: [0, 0.12, 0.02], lSh: [-0.17 * s, 0.13, -0.44 * s], rSh: [0.17 * s, 0.13, -0.44 * s] });
  T.free = () => { if (!T.d) return; for (const P of T.pins) if (C.pins().includes(P)) C.unpin(P); T.last = T.d; T.d = null; T.pins = []; sg.visible = false; T.cd = 2; C.sfx.cloth?.(sg.position); };
  T.strap = d => { T.d = d; stats.strapped++; C.letGo(d); C.wake(d); C.credit(d, 2500); if (d.alive) { C.topple(d, 0.05, 0); d.tooHurt = true; } const S = spots(d.s ?? 1); T.pins = Object.entries(S).filter(([n]) => !d.p[n].gone && !d.p[n].detached).map(([n, q]) => C.pin(d, d.p[n], V(tx + q[0], y + q[1], tz + q[2]), { str: 99, trap: T })); sg.visible = true; C.sfx.clunk(sg.position); C.pulse(null, 0.6, 90); C.trick('STRAPPED DOWN', 12, d); if (d.alive) C.say(d, 'grabbed'); T.was = d.alive; T.beep = 0.4; };
  button(bx[0], bx[1], bx[2], bn, 'RELEASE|STRAPS', () => T.free());
  T.tick = dt => {
    T.cd = (T.cd ?? 0) - dt; const d = T.d;
    if (d) { if (d.gone || !T.pins.some(P => C.pins().includes(P))) { T.free(); return; } T.t += dt; if (d.alive) { d.downT = Math.max(d.downT ?? 0, 1); d.tooHurt = true; if (Math.random() < dt * 1.5) push(pick([d.p.chest, d.p.lKnee, d.p.rKnee, d.p.head]), R(-1, 1), R(0, 1.6), R(-1, 1), 0.5); }
      if (arms.board && (T.beep -= dt) <= 0) { if (d.alive) { const k = clamp(d.hp / (d.maxHp || 100), 0, 1); T.beep = 0.42 + 0.5 * k; C.sfx.ecg(sg.position, false); } else if (T.was) { T.was = false; T.beep = 1e9; C.sfx.ecg(sg.position, true); } } return; }
    if (T.last && (T.last.gone || Math.hypot(T.last.p.pelvis.pos.x - tx, T.last.p.pelvis.pos.z - tz) > 1.2)) T.last = null;   // (let go: not strapped straight back in)
    if (T.cd > 0) return; for (const e of C.dummies()) { if (e === T.last) continue; if (e.gone || e.boss || e.split || e.asleep || e.headGone || e.nailed || (e.alive && e.state === 'stand' && !e.heldBy)) continue; const c = e.p.chest.pos, p = e.p.pelvis.pos; if (Math.abs(c.x - tx) > 0.4 || Math.abs(c.z - tz) > 0.8 || Math.abs(p.x - tx) > 0.5 || Math.abs(p.z - tz) > 0.8 || c.y < y - 0.06 || c.y > y + 0.62 || p.y < y - 0.12) continue; if (e.p.chest.pos.distanceTo(e.p.chest.prev) / C.dt() > 3.2) continue; T.strap(e); return; }
  };
  L.push(T); return T;
}
// ================================================================
export function enter(map, group, boxes) {
  leave(); BX = boxes; if (!C || !/^(subway|meatplant|hospital)$/.test(map)) return; key = map; G = new THREE.Group(); G.name = 'machines'; group.add(G);
  if (map === 'subway') subway();
  else if (map === 'meatplant') { hookLine(); grinder(); bandSaw(); }
  else { const F = 3.6; strapTable(-13.4, F + 0.95, -12.4, { x: 0.74, z: -0.4, board: true }, [-12.72, F + 0.74, -11.9], V(1, 0, 0)); strapTable(-8.6, 0.92, 13.6, { x: 0.33, z: 0.06 }, [-8.15, 0.72, 14.0], V(1, 0, 0)); }
  G.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.frustumCulled = true; });
}
// what's lying about for you to use (once the map's up)
export function kit(map) { if (map !== 'hospital') return; const F = 3.6; for (const [k, x, y, z] of [['bonesaw', -15.7, F + 1.05, -9.0], ['defib', -15.6, F + 1.16, -1.55], ['bonesaw', -10.6, 1.05, 12.2]]) C.makeTool(k, x, y, z); }
export function leave() { for (const k of ['train', 'hooks', 'grinder', 'belt', 'bandsaw']) C?.sfx.machine(k, null, null, 0); buttons.length = 0; L = []; key = null; if (G) { G.removeFromParent(); const keep = new Set(Object.values(mats)); G.traverse(o => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) if (!keep.has(m)) { m.map?.dispose?.(); m.emissiveMap?.dispose?.(); m.dispose?.(); } }); G = null; } }
export function tick(dt) { if (!L.length && !buttons.length) return; buttonTick(dt); for (const m of L) m.tick(dt); }
