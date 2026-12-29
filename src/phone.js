// [v65] Your phone (Atlas: "the phone you can take pictures with, get apps, play minigames, use real google in the
// browser app"). It's in your right breast pocket on every map. VR: grab it from there; the other hand's fingertip
// works the screen, the holding hand's trigger is the camera's shutter. Flat screen: Y takes it out and puts it away;
// the mouse works the screen (the pointer's let go while it's out), arrows / space for the games, typing in the browser.
//   apps: HOME, APP SHOP (get more), CAMERA, PHOTOS, BROWSER (searches Wikipedia, which works in the headset; on a flat
//   screen it can open the real Google too), WORM and EYEBALL FLAP (games), GORE PAY (pays at a bar's card reader), MODS
// wallet.js asks it whether it's out and where it is (paying), and tells it about the order (the pay screen).
import * as THREE from '../vendor/three.module.js';
import * as SND from './barsfx.js?v=66';
import * as GRIP from './grip.js?v=66';
import * as JB from './jobs.js?v=66';
import * as WA from './wallet.js?v=66';   // [v71]
import * as MD from './mods.js?v=66';   // [v66] the MODS app's mod.io and what's installed

const V3 = THREE.Vector3, Q = THREE.Quaternion, PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
let C = null;
// the phone: 7.1 x 14.7 cm, and its screen (drawn at 360 x 740, 1.5 pixels to the point)
export const PW = 0.071, PHT = 0.147, PD = 0.0078, SW = 0.0668, SH = 0.1374, LW = 360, LH = 740, PX = 1.5;
export const POCKET = [0.10, -0.31, -0.07];   // the right breast pocket (the wallet's in the left)
const WPOCKET = [-0.10, -0.31, -0.07];
export const P = { h: null, app: 'home', pay: null, paidT: 0, flash: 0, told: 0, dirty: true, touch: null, hover: null, toast: null, toastT: 0 };
// what's on it (saved)
const ALL = {
  jobs: { name: 'CONTRACTS', col: '#8f1019', about: 'Work, for cash. And one a day for points', keep: true },   // [v71]
  shop: { name: 'APP SHOP', col: '#2f6fe0', about: 'Get more apps', keep: true },
  camera: { name: 'CAMERA', col: '#3a3d44', about: 'Take pictures. VR: trigger on the hand holding it', keep: true },
  photos: { name: 'PHOTOS', col: '#e8a33a', about: 'The pictures you took', keep: true },
  pay: { name: 'GORE PAY', col: '#b3121b', about: 'Pay at a card reader: hold the phone on it', keep: true },
  browser: { name: 'BROWSER', col: '#1d9a6c', about: 'Search the web (results from Wikipedia)' },
  worm: { name: 'WORM', col: '#6a9b2a', about: 'Eat, grow, don\'t bite yourself' },
  flap: { name: 'EYEBALL FLAP', col: '#c74a6b', about: 'Flap an eyeball between the bones' },
  mods: { name: 'MODS', col: '#7a45c9', about: 'Maps, props and music made by other players' },
};
const SAVE = { apps: ['jobs', 'shop', 'camera', 'photos', 'pay'], best: { worm: 0, flap: 0 } };
function load() { try { const o = JSON.parse(localStorage.getItem('goreLabPhone') || 'null'); if (o) { SAVE.apps = (o.apps || SAVE.apps).filter(a => ALL[a]); for (const a of ['shop', 'camera', 'photos', 'pay']) if (!SAVE.apps.includes(a)) SAVE.apps.push(a); if (!SAVE.apps.includes('jobs')) SAVE.apps.unshift('jobs'); Object.assign(SAVE.best, o.best || {}); } } catch { /* a new phone */ } }
function save() { try { localStorage.setItem('goreLabPhone', JSON.stringify(SAVE)); } catch { /* ignore */ } }

// ---------------------------------------------------------------- the phone itself
let G = null, body = null, scr = null, scrMat = null, can = null, g = null, tex = null, ovl = null, ovCan = null, ov = null, ovTex = null;
let rt = null, pcam = null, shotRT = null;
function build() {
  G = new THREE.Group(); G.visible = false;
  // a slab with rounded corners, the glass on the front, the camera bump on the back
  const s = new THREE.Shape(), w = PW / 2, h = PHT / 2, r = 0.009; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const geo = new THREE.ExtrudeGeometry(s, { depth: PD - 0.002, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 3, curveSegments: 6 }); geo.translate(0, 0, -(PD - 0.002) / 2);
  body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.55, roughness: 0.32 })); G.add(body);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.0022, PHT - 0.0022), new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.1, roughness: 0.08 })); glass.position.z = PD / 2 + 0.0002; G.add(glass);
  can = document.createElement('canvas'); can.width = LW * PX; can.height = LH * PX; g = can.getContext('2d');
  tex = new THREE.CanvasTexture(can); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  scrMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), scrMat); scr.position.z = PD / 2 + 0.0004; G.add(scr);
  // the camera's buttons and flash, over its live picture
  ovCan = document.createElement('canvas'); ovCan.width = LW; ovCan.height = LH; ov = ovCan.getContext('2d'); ovTex = new THREE.CanvasTexture(ovCan); ovTex.colorSpace = THREE.SRGBColorSpace;
  ovl = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, toneMapped: false, depthWrite: false })); ovl.position.z = PD / 2 + 0.0006; ovl.visible = false; G.add(ovl);
  const bump = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.0016), body.material); bump.position.set(-PW / 2 + 0.019, PHT / 2 - 0.019, -PD / 2 - 0.0006); G.add(bump);
  const lensM = new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.9, roughness: 0.15 });
  for (const [x, y] of [[-0.006, 0.006], [0.006, 0.006], [-0.006, -0.006]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0012, 14), lensM); l.rotation.x = PI / 2; l.position.set(bump.position.x + x, bump.position.y + y, -PD / 2 - 0.0016); G.add(l); }
  G.traverse(o => { o.raycast = () => {}; }); C.scene.add(G);
  rt = new THREE.WebGLRenderTarget(240, 494); shotRT = new THREE.WebGLRenderTarget(LW * PX, LH * PX);
  pcam = new THREE.PerspectiveCamera(64, LW / LH, 0.03, 300);
}
const scrLocal = new V3(), t1 = new V3(), t2 = new V3(), q1 = new Q(), q2 = new Q(), E1 = new THREE.Euler(), m1 = new THREE.Matrix4();
const pocketAt = (k, out) => { const y = C.bodyYaw(), c = Math.cos(y), s = Math.sin(y), h = C.headPos(); return out.set(h.x + k[0] * c + k[2] * s, h.y + k[1], h.z - k[0] * s + k[2] * c); };
export const out = () => !!P.h;
export function worldPos(o) { return G ? G.getWorldPosition(o) : o.set(0, -99, 0); }
export const isApp = a => P.h && P.app === a;
// wallet.js: what the pay screen shows (null: nothing owed) / it went through
export function setPay(o) { const k = o ? o.price : null; if (k !== (P.pay?.price ?? null)) { P.pay = o ? { price: o.price } : null; P.dirty = true; } }
export function paid(price) { P.paidT = 2.2; P.paidP = price; P.dirty = true; buzz(0.4, 60); }

// ---------------------------------------------------------------- in and out of your pocket
function take(h) {
  if (!G) build(); P.h = h; h.held = { type: 'phone' }; G.visible = true; P.dirty = true; P.app = P.app === 'camera' ? 'home' : P.app;
  SND.sound('slide', h.pos, 0.8); buzz(0.4, 40);
  if (!h.ctrl) { try { document.exitPointerLock?.(); } catch { /* fine */ } }
  if (!P.told) { P.told = 1; C.note(h.ctrl ? 'YOUR PHONE. THE OTHER HAND\'S FINGER WORKS THE SCREEN' : 'YOUR PHONE. THE MOUSE WORKS THE SCREEN   ·   Y PUTS IT AWAY', 4); }
}
function away(h, far) {
  if (h?.held?.type === 'phone') h.held = null; P.h = null; if (G) G.visible = false; P.touch = null; if (ovl) ovl.visible = false;
  SND.sound('slide', C.headPos(), 0.6); if (far) C.note('YOUR PHONE\'S BACK IN YOUR POCKET', 2);
}
// VR: a hand by your right breast pocket. true: handled
export function grab(h) {
  if (!h.ctrl || h.held || P.h || !C.started()) return false;
  const d = pocketAt(POCKET, t1).distanceTo(h.pos); if (d > 0.13 || pocketAt(WPOCKET, t2).distanceTo(h.pos) < d) return false;
  for (const hs of C.holsters()) if (hs.tool && C.holsterPos(hs, t2).distanceTo(h.pos) < d) return false;
  take(h); return true;
}
export function letGo(h) { if (h.held?.type !== 'phone') return false; away(h, h.ctrl && pocketAt(POCKET, t1).distanceTo(h.pos) > 0.25); return true; }

// ---------------------------------------------------------------- holding it
// the hand holding it: palm round the back, the screen to your face. true: posed and placed
// HOLD: the phone's place in the hand's frame (x toward the thumb side, y along the fingers, z out of the palm) and its turn
export const HOLD = { x: 0.028, y: 0.028, z: 0.065, ex: -0.42, ey: 0.22, ez: 0, fx: 0.075, fy: -0.035, fz: -0.255 };
// the hand is put as HOLD says (palm on the back); the fingers and thumb are solved in grip.js (phoneFingers):
// each closed until it meets the phone, so nothing goes through it
const gq = new THREE.Quaternion(), gv = new THREE.Vector3();
function gripJ(h) {
  const s = h.side === 'left' ? 1 : -1, Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(HOLD.ex, s * HOLD.ey, s * HOLD.ez));
  const Pp = new THREE.Vector3(s * HOLD.x, HOLD.y, HOLD.z).applyQuaternion(Q);
  return GRIP.phoneFingers(h.side, PW, PHT, PD, Q, Pp, GRIP.gloveThick(h), 0, [HOLD.x, HOLD.y, HOLD.z, HOLD.ex, HOLD.ey, HOLD.ez].join(','));
}
export function hand(h, dt) {
  if (h.held?.type !== 'phone' || P.h !== h) return false;
  const gl = h.glove, s = h.side === 'left' ? 1 : -1, k = Math.min(1, dt * 14);
  if (h.ctrl) {
    G.quaternion.copy(h.quat).multiply(q1.setFromEuler(E1.set(HOLD.ex, s * HOLD.ey, s * HOLD.ez)));
    G.position.copy(h.pos).add(t1.set(s * HOLD.x, HOLD.y, HOLD.z).applyQuaternion(G.quaternion));
    gl.position.copy(h.pos); gl.quaternion.copy(h.quat);
    if (h.trigger && !h.wasTrigger && P.app === 'camera') shoot();
    if (h.trigger && !h.wasTrigger && P.app === 'flap') flapTap();
  } else {
    // a flat screen: up in front of you, a bit to the right, and the hand under it
    C.camera.getWorldQuaternion(q2); G.quaternion.copy(q2).multiply(q1.setFromEuler(E1.set(0.06, -0.10, 0)));
    G.position.set(HOLD.fx, HOLD.fy, HOLD.fz).applyQuaternion(q2).add(C.headPos());
    q1.setFromEuler(E1.set(HOLD.ex, s * HOLD.ey, s * HOLD.ez)).invert(); gl.quaternion.copy(G.quaternion).multiply(q1);
    gl.position.copy(G.position).sub(t1.set(s * HOLD.x, HOLD.y, HOLD.z).applyQuaternion(G.quaternion));
  }
  gl.userData.poseJoints(gripJ(h).J, k, 0.9, 0.95);
  h.wasTrigger = h.trigger; h.hasTip = false;
  return true;
}
// the screen point (in its 360 x 740) under a world point, and how far off the glass it is
function onScreen(p) { G.updateMatrixWorld(); scr.worldToLocal(scrLocal.copy(p)); return { x: (scrLocal.x / SW + 0.5) * LW, y: (0.5 - scrLocal.y / SH) * LH, z: scrLocal.z }; }
// VR: the other hand's index fingertip
function fingers() {
  const o = C.vrHands().find(q => q !== P.h && q.ctrl && !q.held); if (!o) { P.hover = null; return; }
  const B = o.glove?.userData?.bones; if (B?.index3 && B.index2) { o.glove.updateMatrixWorld(true); B.index3.getWorldPosition(t1); B.index2.getWorldPosition(t2); t1.addScaledVector(t2.subVectors(t1, t2), 0.5); }
  else t1.set((o.side === 'left' ? 1 : -1) * 0.01, 0, -0.085).applyQuaternion(o.quat).add(o.pos);
  const at = onScreen(t1), inside = at.x > -8 && at.x < LW + 8 && at.y > -8 && at.y < LH + 8;
  P.hover = inside && at.z < 0.02 && at.z > -0.03 ? at : null;
  if (P.touch) { if (!inside || at.z > 0.011) { up(P.touch); P.touch = null; } else { move(P.touch, at.x, at.y); P.touch.x = at.x; P.touch.y = at.y; } }
  else if (P.hover && at.z < 0.005) { P.touch = { x: at.x, y: at.y, x0: at.x, y0: at.y, t: 0 }; down(at.x, at.y); buzz(0.15, 15, o); }
}
// a flat screen: the mouse on it. true: that click was the phone's
const ray = new THREE.Raycaster(), mN = new THREE.Vector2();
export function mouse(e, kind) {
  if (!P.h || P.h.ctrl) return false;
  mN.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(mN, C.camera);
  G.updateMatrixWorld(); scr.raycast = THREE.Mesh.prototype.raycast; const hit = ray.intersectObject(scr, false)[0]; scr.raycast = () => {};   // (nothing else's rays see it)
  if (kind === 'down') { if (!hit) return true; const x = hit.uv.x * LW, y = (1 - hit.uv.y) * LH; P.touch = { x, y, x0: x, y0: y, t: 0, mouse: true }; down(x, y); return true; }
  if (kind === 'move') { if (P.touch?.mouse && hit) { const x = hit.uv.x * LW, y = (1 - hit.uv.y) * LH; move(P.touch, x, y); P.touch.x = x; P.touch.y = y; } return !!P.touch; }
  if (kind === 'up') { if (P.touch?.mouse) { up(P.touch); P.touch = null; return true; } return false; }
  return false;
}
// keys. true: eaten (don't let them move you, etc.)
const EXTRA = [];   // other things that want a key first (wallet.js: C for the card while the wallet's out)
export const addKey = f => EXTRA.push(f);
export function key(e) {
  const c = e.code; if (EXTRA.some(f => f(e))) return true;
  if (c === 'KeyY' && !(typingNow() && P.h)) { if (P.h) away(P.h); else if (!C.desk().held && C.started()) take(C.desk()); else if (C.desk().held) C.note('YOUR HAND IS FULL', 1.5); return true; }
  if (!P.h || P.h.ctrl) return false;
  if (typingNow()) { typeKey(e); return true; }
  if (P.app === 'worm' && ARROWS[c]) { wormTurn(ARROWS[c]); return true; }
  if (P.app === 'flap' && (c === 'Space' || c === 'ArrowUp')) { flapTap(); return true; }
  if (P.app === 'camera' && (c === 'Space' || c === 'Enter')) { shoot(); return true; }
  if (c === 'Escape' || c === 'Backspace') { goHome(); return true; }
  return false;
}
const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function buzz(i, ms, h = P.h) { h?.src?.gamepad?.hapticActuators?.[0]?.pulse?.(i, ms); }

// ---------------------------------------------------------------- touches
let hits = [];   // [x, y, w, h, fn] this frame's buttons
const btn = (x, y, w, h, fn) => hits.push([x, y, w, h, fn]);
function down(x, y) { P.dirty = true; for (let i = hits.length - 1; i >= 0; i--) { const [bx, by, bw, bh, fn] = hits[i]; if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) { SND.sound('tap', G.position, 0.25); fn(x - bx, y - by); return; } } }
function move(t, x, y) { if (P.app === 'mods') { const k = M.view ? 'dscroll' : 'scroll', mx = M.view ? M.dmax : M.max; M[k] = clamp(M[k] - (y - t.y), 0, mx); P.dirty = true; } if (P.app === 'browser' && B.page) { B.scroll = clamp(B.scroll - (y - t.y), 0, B.max); P.dirty = true; } if (P.app === 'photos' && !PHO.view) { PHO.scroll = clamp(PHO.scroll - (y - t.y), 0, PHO.max); P.dirty = true; } }
function up(t) { const dx = t.x - t.x0, dy = t.y - t.y0; if (P.app === 'worm' && Math.hypot(dx, dy) > 30) wormTurn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); }
function open(a) { P.app = a; P.dirty = true; if (a === 'photos') PHO.load(); if (a === 'worm') wormNew(); if (a === 'flap') flapNew(); if (a === 'browser') B.typing = !B.page && !B.res; if (a === 'mods') modsOpen(); if (a === 'jobs') { K.typing = false; K.view = null; } }
function goHome() { P.app = 'home'; B.typing = false; M.typing = false; K.typing = false; P.dirty = true; }

// ---------------------------------------------------------------- [v71] CONTRACTS (what they are and how they pay: jobs.js)
const K = { tab: 'jobs', view: null, q: '', typing: false, shift: false, what: '', msg: '' };
export const jobsDirty = () => { if (P.h && P.app === 'jobs') P.dirty = true; };
function jobsTyped() { K.typing = false; if (K.what === 'name') { const n = K.q.replace(/[^\w .'-]/g, '').trim().slice(0, 12); if (n) { JB.SAVE.name = n; toast('That\'s you, then'); } } else { const e = JB.enter(K.q); toast(e || 'Added to the board', 2.6); } P.dirty = true; }
const HV = (px, w = 400) => w + ' ' + px + 'px Helvetica, Arial, sans-serif', JRED = '#c8202c', JCARD = '#191b20', JDIM = '#8d919b';
const starRow = (n, x, y, px, of = 5) => { for (let i = 0; i < of; i++) T('★', x + i * px * 1.05, y, HV(px), i < n ? '#ffb52e' : '#3a3d45'); };
function jobsTop(title) { g.fillStyle = '#0c0d10'; g.fillRect(0, 0, LW, LH); statusBar(false); T(title, 20, 78, HV(26, 800), '#fff'); T(JB.cash(), LW - 20, 77, HV(17, 700), '#5fd38a', 'right'); }
function drawJobs() {
  const r = JB.result(), j = JB.job(); if (JB.on()) return drawOnJob(j); if (r) return drawJobDone(r); if (K.view) return drawJobView(K.view);
  jobsTop('Contracts'); [['jobs', 'JOBS'], ['daily', 'THE DAILY'], ['gear', 'GEAR']].forEach(([k, t], i) => pill(t, 20 + i * 108, 94, 102, K.tab === k, () => { K.tab = k; P.dirty = true; }, JRED));
  if (K.tab === 'jobs') {
    const rk = JB.rank(), nx = JB.RANKS[rk + 1]; T(JB.RANKS[rk][1], 20, 148, HV(14, 800), '#ffb52e'); T(nx ? JB.SAVE.stars + ' / ' + nx[0] + ' ★ to ' + nx[1] : JB.SAVE.stars + ' ★', LW - 20, 148, HV(12), JDIM, 'right');
    g.fillStyle = '#26282f'; rr(20, 156, LW - 40, 5, 2.5); g.fill(); if (nx) { g.fillStyle = '#ffb52e'; rr(20, 156, Math.max(5, (LW - 40) * (JB.SAVE.stars - JB.RANKS[rk][0]) / (nx[0] - JB.RANKS[rk][0])), 5, 2.5); g.fill(); }
    JB.board().forEach((q, i) => { const y = 174 + i * 150; g.fillStyle = JCARD; rr(16, y, LW - 32, 140, 14); g.fill(); pic('maps/' + q.map + '.jpg', 26, y + 10, 96, 120, 10);
      T(q.name + (q.crew > 1 ? ' +' + (q.crew - 1) : ''), 134, y + 30, HV(17, 700), '#fff', 'left', 200); T(JB.placeName(q.map), 134, y + 50, HV(12), JDIM, 'left', 200); T(JB.HOW[q.how].ask, 134, y + 74, HV(13, 600), '#ff8d85', 'left', 200); T((q.guards ? q.guards + ' guard' + (q.guards > 1 ? 's' : '') : 'No guards') + (q.armed ? ' · armed' : ''), 134, y + 94, HV(12), JDIM, 'left', 200); T('$' + q.pay, 134, y + 122, HV(19, 800), '#5fd38a'); T('5★ $' + Math.round(q.pay * 1.75 / 5) * 5, LW - 30, y + 122, HV(12), JDIM, 'right');
      btn(16, y, LW - 32, 140, () => { K.view = q; P.dirty = true; }); });
    T('Show me different jobs', LW / 2, 648, HV(14, 600), '#7fb0ff', 'center'); btn(70, 628, LW - 140, 32, () => { JB.reroll(); P.dirty = true; });
  } else if (K.tab === 'gear') {
    let y = 142; for (const [k, name, price, about] of JB.GEAR) { const n = JB.SAVE.gear[k], own = k === 'vest' && n; g.fillStyle = JCARD; rr(16, y, LW - 32, 96, 14); g.fill(); T(name, 30, y + 28, HV(16, 700), '#fff'); wrap(about, 30, y + 49, 190, 16, HV(12.5), JDIM, 3); T(own ? 'YOURS' : k === 'vest' ? '' : 'YOU HAVE ' + n, LW - 30, y + 26, HV(11, 700), n ? '#ffb52e' : '#5c606a', 'right'); if (!own) { const ok = JB.cash() === 'UNLIMITED' || WA.total() >= price; bigBtn('$' + price, LW - 118, y + 42, 88, ok ? '#2a8f55' : '#30333b', () => { toast(JB.buy(k) ? name + ' bought' : 'Not enough cash', 1.8); }); } y += 106; }
    wrap('Gear works on jobs, never on the daily.', 24, y + 16, LW - 48, 16, HV(12), JDIM);
  } else drawDaily();
  if (K.typing) { typeBox(); drawKB(); } else homeBar(false);
}
function typeBox() { g.fillStyle = 'rgba(12,13,16,.96)'; g.fillRect(0, LH - 330, LW, 94); T(K.what === 'name' ? 'Your name on the board' : 'A friend\'s code', 20, LH - 304, HV(13), JDIM); g.fillStyle = '#26282f'; rr(16, LH - 294, LW - 32, 44, 10); g.fill(); T((K.q || '') + ((performance.now() / 500 | 0) % 2 ? '|' : ''), 30, LH - 266, HV(20, 600), '#fff', 'left', LW - 60); btn(0, 96, LW, LH - 430, () => { K.typing = false; P.dirty = true; }); P.dirty = true; }
function ask(what) { K.what = what; K.q = what === 'name' ? JB.SAVE.name : ''; K.typing = true; P.dirty = true; }
function drawDaily() {
  const q = JB.daily(), m = JB.mine(), L = JB.table(), left = 86400 - (Date.now() / 1000 | 0) % 86400; g.fillStyle = JCARD; rr(16, 136, LW - 32, 150, 14); g.fill(); pic('maps/' + q.map + '.jpg', 26, 146, 96, 130, 10);
  T(q.name + (q.crew > 1 ? ' +' + (q.crew - 1) : ''), 134, 166, HV(17, 700), '#fff', 'left', 200); T(JB.placeName(q.map), 134, 185, HV(12), JDIM, 'left', 200); T(JB.HOW[q.how].ask, 134, 207, HV(13, 600), '#ff8d85', 'left', 200); T('Same job for everybody', 134, 225, HV(12), JDIM); T('New one in', 134, 247, HV(11), JDIM); T(Math.floor(left / 3600) + 'h ' + Math.floor(left % 3600 / 60) + 'm', 134, 262, HV(12, 700), '#fff'); bigBtn(m ? 'GO AGAIN' : 'PLAY', 232, 234, 102, JRED, () => { JB.start(q); }); T(JB.SAVE.streak > 1 ? JB.SAVE.streak + ' days running' : '', 62, 314, HV(12, 700), '#ffb52e', 'left', 110);
  T('TODAY', 16, 314, HV(12, 800), '#fff'); T('Name: ' + (JB.SAVE.name || 'set one') + ' ✎', LW - 20, 314, HV(12), '#7fb0ff', 'right'); btn(LW - 170, 296, 160, 28, () => ask('name'));
  if (!L.length) wrap('Nobody\'s on the board yet. People you meet in a multiplayer room turn up here by themselves, and so does anybody who sends you their code.', 24, 346, LW - 48, 18, HV(13), JDIM);
  L.slice(0, 9).forEach((o, i) => { const y = 326 + i * 30; g.fillStyle = o.me ? '#3a1418' : i % 2 ? '#121317' : '#16181c'; rr(16, y, LW - 32, 28, 7); g.fill(); T(String(i + 1), 34, y + 19, HV(13, 800), i ? JDIM : '#ffb52e', 'center'); T(o.n, 54, y + 19, HV(13, o.me ? 800 : 600), '#fff', 'left', 110); starRow(o.st, 168, y + 19, 11); T(JB.clock(o.t), 262, y + 19, HV(12), JDIM, 'right'); T(String(o.s), LW - 28, y + 19, HV(14, 800), '#5fd38a', 'right'); });
  const c = JB.code(); if (c) { T('YOUR CODE', 24, 618, HV(11, 700), JDIM); T(c, 24, 640, '700 19px Menlo, Consolas, monospace', '#fff'); if (!P.h?.ctrl) { T('copy', LW - 24, 640, HV(13, 600), '#7fb0ff', 'right'); btn(16, 604, LW - 32, 44, () => { navigator.clipboard?.writeText('GORE LAB daily: ' + c).then(() => toast('Copied'), () => toast('Couldn\'t copy')); }); } }
  bigBtn('ADD A FRIEND\'S CODE', 60, 654, LW - 120, '#26282f', () => ask('code'));
}
const jobRows = (j, got) => ['Do it', ...JB.asks(j)].map((t, i) => [t, got ? got[i] : null]);
function drawJobView(q) {
  jobsTop('The job'); T('‹ Back', 20, 104, HV(15), '#7fb0ff'); btn(0, 84, 110, 34, () => { K.view = null; P.dirty = true; }); pic('maps/' + q.map + '.jpg', 16, 118, LW - 32, 150, 14);
  T(q.name + (q.crew > 1 ? ' and ' + (q.crew - 1) + ' more' : ''), 20, 300, HV(22, 800), '#fff', 'left', LW - 40); T(JB.placeName(q.map), 20, 322, HV(13), JDIM); let y = 350; y += wrap('“' + q.why + '”', 20, y, LW - 40, 19, 'italic 15px Georgia, serif', '#d8d4cc', 3) * 19 + 8;
  T(JB.looks(q) + (q.crew > 1 ? ' (all of them)' : ''), 20, y + 4, HV(14, 600), '#ff8d85', 'left', LW - 40); y += 28; T((q.guards ? q.guards + ' guard' + (q.guards > 1 ? 's' : '') + ' with a gun' : 'No guards') + (q.armed ? ' · they carry too' : ''), 20, y, HV(13), JDIM); y += 28;
  for (const [t] of jobRows(q)) { T('☆', 20, y, HV(15), '#ffb52e'); T(t, 42, y, HV(14), '#fff', 'left', LW - 62); y += 23; } T('$' + Math.round(q.pay * 0.6 / 5) * 5 + ' to $' + Math.round(q.pay * 1.75 / 5) * 5, 20, y + 14, HV(20, 800), '#5fd38a'); bigBtn('TAKE THE JOB', 20, LH - 100, LW - 40, JRED, () => { K.view = null; JB.start(q); }); homeBar(false);
}
function drawOnJob(j) {
  const q = j.j, dead = j.T.filter(d => !d.alive).length; jobsTop(q.daily ? 'The daily' : 'On a job'); if (j.pic) { g.save(); g.translate(LW / 2, 212); g.rotate(-0.03); g.fillStyle = '#e9e6de'; g.fillRect(-98, -114, 196, 250); g.drawImage(j.pic, -88, -104, 176, 211); g.restore(); T(q.name, LW / 2 + 1, 338, 'italic 700 17px Georgia, serif', '#1a1a1c', 'center', 180); }
  T(JB.looks(q), LW / 2, 378, HV(16, 700), '#ff8d85', 'center', LW - 30); T(JB.placeName(q.map) + (j.need > 1 ? '  ·  ' + dead + ' of ' + j.need + ' done' : ''), LW / 2, 400, HV(13), JDIM, 'center', LW - 30);
  const st = [null, null, j.others ? false : null, j.t > q.par ? false : null, j.hurt >= 1 ? false : null]; let y = 432; for (const [t, ok] of jobRows(q, st)) { T(ok === false ? '✕' : '☆', 28, y, HV(15), ok === false ? '#e5484d' : '#ffb52e'); T(t, 52, y, HV(14), ok === false ? '#6b6f78' : '#fff', 'left', LW - 72); y += 25; }
  T(JB.clock(j.t), LW / 2, 602, HV(34, 200), j.t > q.par ? '#e5484d' : '#fff', 'center'); const tp = JB.SAVE.gear.tip; if (!q.daily) bigBtn(j.tip ? 'MARKED' : 'TIP-OFF (' + tp + ')', 20, LH - 116, 154, j.tip || !tp ? '#26282f' : '#2a5fb0', () => { if (!JB.tip()) toast(j.tip ? 'They\'re marked already' : 'Buy one under GEAR', 1.8); P.dirty = true; }); bigBtn('DROP IT', q.daily ? 103 : 186, LH - 116, 154, '#3a1418', () => { JB.drop(); P.dirty = true; }); homeBar(false);
}
function drawJobDone(r) {
  jobsTop(r.ok ? r.j.daily ? 'The daily' : 'Paid' : 'It went wrong'); if (r.pic) { g.save(); g.translate(LW / 2, 190); g.rotate(0.03); g.fillStyle = '#e9e6de'; g.fillRect(-78, -92, 156, 184); g.drawImage(r.pic, -70, -84, 140, 168); if (r.ok) { g.strokeStyle = 'rgba(200,24,30,.9)'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(-54, -66); g.lineTo(54, 66); g.moveTo(54, -66); g.lineTo(-54, 66); g.stroke(); } g.restore(); }
  if (r.ok) starRow(r.n, LW / 2 - 112, 340, 42); else T(r.why || 'Failed', LW / 2, 332, HV(20, 700), '#e5484d', 'center'); T(r.ok ? r.j.daily ? r.god ? 'No points with god mode on' : r.pts + ' points' : '$' + r.pay : r.j.name + ' is still walking', LW / 2, 384, HV(r.ok ? 28 : 16, 800), r.ok ? '#5fd38a' : JDIM, 'center', LW - 30); if (r.ok) T(JB.clock(r.t) + (r.rec ? '  ·  your best today' : ''), LW / 2, 408, HV(13), JDIM, 'center');
  let y = 446; if (r.ok) for (const [t, ok] of jobRows(r.j, r.got)) { T(ok ? '★' : '✕', 40, y, HV(16), ok ? '#ffb52e' : '#e5484d'); T(t, 66, y, HV(14), ok ? '#fff' : '#6b6f78', 'left', LW - 86); y += 27; } if (r.up) T('You\'re ' + r.up + ' now', LW / 2, 600, HV(16, 800), '#ffb52e', 'center');
  bigBtn(r.ok ? 'WHAT ELSE IS THERE' : 'BACK', 20, LH - 100, LW - 40, JRED, () => { K.tab = r.j.daily ? 'daily' : 'jobs'; JB.seen(); P.dirty = true; }); if (!r.ok || r.j.daily) bigBtn('AGAIN', 20, LH - 156, LW - 40, '#26282f', () => { const q = r.j; JB.seen(); JB.start(q); }); homeBar(false);
}

// ---------------------------------------------------------------- drawing
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const T = (t, x, y, font, col, al = 'left', maxW) => { g.font = font; g.fillStyle = col; g.textAlign = al; g.fillText(t, x, y, maxW); };
function wrap(t, x, y, w, lh, font, col, maxLines = 99) { g.font = font; g.fillStyle = col; g.textAlign = 'left'; const words = String(t).split(/\s+/); let line = '', n = 0; for (const wd of words) { const tt = line ? line + ' ' + wd : wd; if (g.measureText(tt).width > w && line) { g.fillText(line, x, y + n * lh); line = wd; if (++n >= maxLines) return n; } else line = tt; } if (line) { g.fillText(line, x, y + n * lh); n++; } return n; }
function icon(a, x, y, s) {
  const A = ALL[a]; rr(x, y, s, s, s * 0.24); const gr = g.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, A.col); gr.addColorStop(1, shade(A.col, -0.35)); g.fillStyle = gr; g.fill();
  g.save(); g.translate(x + s / 2, y + s / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = s * 0.06; g.lineCap = g.lineJoin = 'round'; const u = s * 0.22;
  if (a === 'shop') { g.beginPath(); g.moveTo(-u * 1.3, -u * 0.6); g.lineTo(u * 1.3, -u * 0.6); g.lineTo(u, u * 1.2); g.lineTo(-u, u * 1.2); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, -u * 0.6, u * 0.7, PI, 0); g.stroke(); }
  else if (a === 'camera') { rr(-u * 1.4, -u * 0.8, u * 2.8, u * 1.9, u * 0.4); g.stroke(); g.beginPath(); g.arc(0, u * 0.15, u * 0.62, 0, 7); g.stroke(); g.fillRect(-u * 0.5, -u * 1.15, u, u * 0.4); }
  else if (a === 'photos') { for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * PI / 3); g.globalAlpha = 0.85; g.beginPath(); g.ellipse(0, -u * 0.75, u * 0.42, u * 0.75, 0, 0, 7); g.fill(); g.restore(); } g.globalAlpha = 1; }
  else if (a === 'pay') { rr(-u * 1.45, -u * 0.95, u * 2.9, u * 1.9, u * 0.3); g.stroke(); g.fillRect(-u * 1.45, -u * 0.45, u * 2.9, u * 0.35); g.fillRect(-u * 1.0, u * 0.35, u * 0.8, u * 0.18); }
  else if (a === 'browser') { g.beginPath(); g.arc(0, 0, u * 1.25, 0, 7); g.stroke(); g.beginPath(); g.ellipse(0, 0, u * 0.55, u * 1.25, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(-u * 1.25, 0); g.lineTo(u * 1.25, 0); g.moveTo(-u * 1.1, -u * 0.6); g.lineTo(u * 1.1, -u * 0.6); g.moveTo(-u * 1.1, u * 0.6); g.lineTo(u * 1.1, u * 0.6); g.stroke(); }
  else if (a === 'worm') { g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(-u * 1.3, u * 0.9); g.lineTo(-u * 1.3, -u * 0.3); g.lineTo(0, -u * 0.3); g.lineTo(0, u * 0.6); g.lineTo(u * 1.1, u * 0.6); g.stroke(); g.fillStyle = '#ffdd55'; g.beginPath(); g.arc(u * 1.1, -u * 1.0, u * 0.3, 0, 7); g.fill(); }
  else if (a === 'flap') { g.fillStyle = '#f4efe6'; g.beginPath(); g.arc(0, 0, u * 1.15, 0, 7); g.fill(); g.strokeStyle = '#c0283a'; g.lineWidth = s * 0.02; for (let i = 0; i < 7; i++) { const b = i * 0.9; g.beginPath(); g.moveTo(Math.cos(b) * u * 1.1, Math.sin(b) * u * 1.1); g.quadraticCurveTo(Math.cos(b + 0.3) * u * 0.8, Math.sin(b + 0.3) * u * 0.8, Math.cos(b + 0.1) * u * 0.6, Math.sin(b + 0.1) * u * 0.6); g.stroke(); } g.fillStyle = '#3a7fb5'; g.beginPath(); g.arc(u * 0.3, 0, u * 0.5, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(u * 0.35, 0, u * 0.24, 0, 7); g.fill(); }
  else if (a === 'jobs') { g.beginPath(); g.arc(0, 0, u * 0.95, 0, 7); g.stroke(); g.beginPath(); for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.moveTo(x * u * 0.55, y * u * 0.55); g.lineTo(x * u * 1.45, y * u * 1.45); } g.stroke(); g.beginPath(); g.arc(0, 0, u * 0.16, 0, 7); g.fill(); }
  else if (a === 'mods') { g.beginPath(); for (let i = 0; i < 8; i++) { const b = i / 8 * PI * 2; g.lineTo(Math.cos(b) * u * 1.25, Math.sin(b) * u * 1.25); g.lineTo(Math.cos(b + PI / 8) * u * 0.95, Math.sin(b + PI / 8) * u * 0.95); } g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, u * 0.45, 0, 7); g.stroke(); }
  g.restore();
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = c => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function statusBar(dark) {
  const d = new Date(), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
  T(t, 34, 30, '600 15px Helvetica, Arial, sans-serif', dark ? '#111' : '#fff');
  const c = dark ? '#111' : '#fff'; g.fillStyle = c; for (let i = 0; i < 4; i++) g.fillRect(262 + i * 6, 26 - i * 3, 4, 4 + i * 3);
  g.strokeStyle = c; g.lineWidth = 1.5; rr(292, 16, 28, 13, 3.5); g.stroke(); g.fillRect(294.5, 18.5, 19, 8); g.fillRect(321, 20, 2.5, 5);
  // the camera hole
  g.fillStyle = '#000'; rr(146, 12, 68, 22, 11); g.fill();
}
function homeBar(dark) { g.fillStyle = dark ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.8)'; rr(124, LH - 14, 112, 5, 2.5); g.fill(); btn(80, LH - 40, 200, 40, () => goHome()); }
function header(title, back = true) {
  g.fillStyle = '#f4f4f6'; g.fillRect(0, 0, LW, 96); statusBar(true); T(title, LW / 2, 76, '700 19px Helvetica, Arial, sans-serif', '#111', 'center');
  if (back) { T('‹ Home', 14, 76, '17px Helvetica, Arial, sans-serif', '#1a6be0'); btn(0, 50, 110, 46, () => goHome()); }
  g.fillStyle = '#d9d9de'; g.fillRect(0, 95, LW, 1);
}
let wallG = null;
function wallpaper() {
  if (!wallG) { wallG = document.createElement('canvas'); wallG.width = LW; wallG.height = LH; const w = wallG.getContext('2d'); const gr = w.createLinearGradient(0, 0, LW * 0.3, LH); gr.addColorStop(0, '#2a0508'); gr.addColorStop(0.55, '#5c0c14'); gr.addColorStop(1, '#14070a'); w.fillStyle = gr; w.fillRect(0, 0, LW, LH);
    for (let i = 0; i < 40; i++) { const x = Math.random() * LW, y = Math.random() * LH, r = 20 + Math.random() * 90; const q = w.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(160,20,30,0.16)'); q.addColorStop(1, 'rgba(160,20,30,0)'); w.fillStyle = q; w.fillRect(x - r, y - r, r * 2, r * 2); }
    w.globalAlpha = 0.10; w.fillStyle = '#fff'; w.font = '900 64px "Arial Black", Impact, sans-serif'; w.textAlign = 'center'; w.save(); w.translate(LW / 2, LH * 0.80); w.rotate(-0.12); w.fillText('GORE', 0, 0); w.fillText('LAB', 0, 62); w.restore(); }
  g.drawImage(wallG, 0, 0);
}
function draw() {
  hits = []; g.setTransform(PX, 0, 0, PX, 0, 0); g.textBaseline = 'alphabetic'; g.globalAlpha = 1;
  const a = P.paidT > 0 ? 'paid' : P.pay && P.app !== 'camera' && (P.app === 'pay' || P.app === 'home') ? 'payNow' : P.app;
  g.fillStyle = '#000'; g.fillRect(0, 0, LW, LH);
  if (a === 'home') drawHome(); else if (a === 'shop') drawShop(); else if (a === 'photos') drawPhotos(); else if (a === 'browser') drawBrowser(); else if (a === 'worm') drawWorm(); else if (a === 'flap') drawFlap();
  else if (a === 'pay') drawPay(); else if (a === 'payNow') drawPayNow(); else if (a === 'paid') drawPaid(); else if (a === 'mods') drawMods(); else if (a === 'jobs') drawJobs(); else if (a === 'camera') { g.fillStyle = '#000'; g.fillRect(0, 0, LW, LH); }
  if (P.toastT > 0 && P.toast) { g.fillStyle = 'rgba(20,20,24,.92)'; rr(30, LH - 120, LW - 60, 44, 12); g.fill(); T(P.toast, LW / 2, LH - 92, '600 15px Helvetica, Arial, sans-serif', '#fff', 'center', LW - 80); }
  if (P.hover && P.h?.ctrl) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(P.hover.x, P.hover.y, 9, 0, 7); g.fill(); }
  tex.needsUpdate = true;
}
function toast(t, s = 2) { P.toast = t; P.toastT = s; P.dirty = true; }
function drawHome() {
  wallpaper(); statusBar(false);
  const d = new Date(); T(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''), LW / 2, 128, '200 64px Helvetica, Arial, sans-serif', '#fff', 'center');
  T(d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }), LW / 2, 154, '500 15px Helvetica, Arial, sans-serif', 'rgba(255,255,255,.85)', 'center');
  const s = 66, gap = (LW - 4 * s) / 5; SAVE.apps.forEach((ap, i) => { const x = gap + (i % 4) * (s + gap), y = 196 + Math.floor(i / 4) * (s + 34); icon(ap, x, y, s); T(ALL[ap].name, x + s / 2, y + s + 16, '500 10.5px Helvetica, Arial, sans-serif', '#fff', 'center', s + gap - 4); btn(x - 4, y - 4, s + 8, s + 24, () => open(ap)); });
  homeBar(false);
}
function drawShop() {
  g.fillStyle = '#fff'; g.fillRect(0, 0, LW, LH); header('App Shop');
  let y = 112; for (const [k, A] of Object.entries(ALL)) {
    if (A.keep) continue; icon(k, 18, y, 54); T(A.name, 86, y + 22, '700 16px Helvetica, Arial, sans-serif', '#111'); wrap(A.about, 86, y + 41, 180, 15, '13px Helvetica, Arial, sans-serif', '#777', 2);
    const have = SAVE.apps.includes(k), ing = SHOP.k === k; g.fillStyle = have ? '#eef0f4' : '#1a6be0'; rr(270, y + 13, 74, 30, 15); g.fill();
    if (ing) { g.fillStyle = '#9ac0f5'; rr(270, y + 13, 74 * SHOP.t, 30, 15); g.fill(); }
    T(ing ? '…' : have ? 'OPEN' : 'GET', 307, y + 33, '700 14px Helvetica, Arial, sans-serif', have ? '#1a6be0' : '#fff', 'center');
    btn(262, y + 6, 92, 44, () => { if (have) open(k); else if (!SHOP.k) { SHOP.k = k; SHOP.t = 0; } });
    g.fillStyle = '#ececf0'; g.fillRect(86, y + 68, LW - 86, 1); y += 82;
  }
  wrap('Installed apps stay on your phone. Mods made by other players are in the MODS app.', 20, y + 18, LW - 40, 17, '13px Helvetica, Arial, sans-serif', '#999');
  homeBar(true);
}
const SHOP = { k: null, t: 0 };
// drawMods: the MODS app, below
function card(x, y, w) { const h = w * 0.63; rr(x, y, w, h, w * 0.06); const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#3a0d12'); gr.addColorStop(1, '#14060a'); g.fillStyle = gr; g.fill(); T('GORE LAB', x + w * 0.07, y + h * 0.2, `900 ${w * 0.075}px "Arial Black", Impact, sans-serif`, '#f2e6e6'); g.fillStyle = '#c9a44a'; rr(x + w * 0.08, y + h * 0.38, w * 0.13, h * 0.17, 4); g.fill(); T('•••• 0013', x + w * 0.07, y + h * 0.86, `600 ${w * 0.06}px Menlo, monospace`, '#d8c9c9'); }
function drawPay() { g.fillStyle = '#0d0d10'; g.fillRect(0, 0, LW, LH); statusBar(false); T('Gore Pay', 20, 80, '800 26px Helvetica, Arial, sans-serif', '#fff'); card(30, 110, LW - 60); wrap('At a bar, when they ask you to pay: hold the phone on the card reader. No change, no fuss.', 30, 330, LW - 60, 21, '15px Helvetica, Arial, sans-serif', '#aaa'); T('‹ Home', LW - 20, 80, '16px Helvetica, Arial, sans-serif', '#ff6b6b', 'right'); btn(LW - 110, 50, 110, 46, () => goHome()); homeBar(false); }
function drawPayNow() { g.fillStyle = '#0d0d10'; g.fillRect(0, 0, LW, LH); statusBar(false); card(30, 120, LW - 60); T('$' + P.pay.price + '.00', LW / 2, 380, '200 52px Helvetica, Arial, sans-serif', '#fff', 'center'); const t = performance.now() / 1000; g.strokeStyle = '#fff'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.globalAlpha = 0.3 + 0.7 * ((Math.sin(t * 4 - i) + 1) / 2); g.beginPath(); g.arc(LW / 2 - 16, 470, 14 + i * 12, -0.7, 0.7); g.stroke(); } g.globalAlpha = 1; T('Hold near the reader', LW / 2, 540, '600 18px Helvetica, Arial, sans-serif', '#ddd', 'center'); homeBar(false); P.dirty = true; }
function drawPaid() { g.fillStyle = '#0d0d10'; g.fillRect(0, 0, LW, LH); statusBar(false); g.fillStyle = '#2ec05c'; g.beginPath(); g.arc(LW / 2, 300, 70, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(LW / 2 - 32, 302); g.lineTo(LW / 2 - 8, 326); g.lineTo(LW / 2 + 34, 276); g.stroke(); T('Done', LW / 2, 420, '700 26px Helvetica, Arial, sans-serif', '#fff', 'center'); T('$' + (P.paidP ?? 0) + '.00', LW / 2, 456, '18px Helvetica, Arial, sans-serif', '#aaa', 'center'); }

// ---------------------------------------------------------------- the camera
const CAMLENS = new V3(-PW / 2 + 0.019, PHT / 2 - 0.019, -PD / 2 - 0.003);
let camN = 0;
function camRender(target) {
  const R = C.renderer, xr = R.xr.enabled, old = R.getRenderTarget(); G.updateMatrixWorld(true);
  pcam.position.copy(CAMLENS).applyMatrix4(G.matrixWorld); G.getWorldQuaternion(pcam.quaternion); pcam.updateMatrixWorld(true);
  const was = G.visible; G.visible = false; R.xr.enabled = false; R.setRenderTarget(target); R.clear(); R.render(C.scene, pcam); R.setRenderTarget(old); R.xr.enabled = xr; G.visible = was;
}
function camTick(dt) {
  if (P.app !== 'camera') { if (scrMat.map !== tex) { scrMat.map = tex; scrMat.needsUpdate = true; } ovl.visible = false; return; }
  if (scrMat.map !== rt.texture) { scrMat.map = rt.texture; scrMat.needsUpdate = true; } ovl.visible = true;
  if (++camN % (C.inVR() ? 3 : 2) === 0) camRender(rt);
  P.flash = Math.max(0, P.flash - dt * 3); drawCamUI();
}
function drawCamUI() {
  const o = ov; o.clearRect(0, 0, LW, LH); o.fillStyle = 'rgba(0,0,0,.45)'; o.fillRect(0, 0, LW, 70); o.fillRect(0, LH - 150, LW, 150);
  o.fillStyle = '#ffd54a'; o.font = '600 13px Helvetica, Arial, sans-serif'; o.textAlign = 'center'; o.fillText('PHOTO', LW / 2, LH - 128);
  o.fillStyle = '#fff'; o.beginPath(); o.arc(LW / 2, LH - 70, 34, 0, 7); o.fill(); o.strokeStyle = '#000'; o.lineWidth = 3; o.beginPath(); o.arc(LW / 2, LH - 70, 28, 0, 7); o.stroke();
  if (PHO.last) { o.save(); o.beginPath(); o.roundRect(34, LH - 96, 52, 52, 8); o.clip(); o.drawImage(PHO.last, 34, LH - 96, 52, 52 * PHO.last.height / PHO.last.width); o.restore(); }
  o.fillStyle = '#fff'; o.textAlign = 'left'; o.fillText('‹ Home', 14, 52);
  if (P.h?.ctrl) { o.textAlign = 'center'; o.fillStyle = 'rgba(255,255,255,.8)'; o.font = '12px Helvetica, Arial, sans-serif'; o.fillText('TRIGGER TAKES A PICTURE', LW / 2, 52); }
  if (P.flash > 0) { o.fillStyle = `rgba(255,255,255,${P.flash})`; o.fillRect(0, 0, LW, LH); }
  ovTex.needsUpdate = true;
  hits = []; btn(LW / 2 - 44, LH - 114, 88, 88, () => shoot()); btn(0, 20, 120, 50, () => goHome()); btn(24, LH - 106, 72, 72, () => open('photos'));
}
// take one: the scene from the back camera at full size, into the photos
const LUT = new Uint8Array(256).map((_, i) => { const c = i / 255, s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.round(clamp(s, 0, 1) * 255); });
function shoot() {
  if (P.app !== 'camera' || !G) return; camRender(shotRT);
  const w = shotRT.width, h = shotRT.height, px = new Uint8Array(w * h * 4); C.renderer.readRenderTargetPixels(shotRT, 0, 0, w, h, px);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let yy = 0; yy < h; yy++) { const src = (h - 1 - yy) * w * 4, dst = yy * w * 4; for (let i = 0; i < w * 4; i += 4) { im.data[dst + i] = LUT[px[src + i]]; im.data[dst + i + 1] = LUT[px[src + i + 1]]; im.data[dst + i + 2] = LUT[px[src + i + 2]]; im.data[dst + i + 3] = 255; } }
  x.putImageData(im, 0, 0); PHO.add(c); P.flash = 1; SND.sound('shutter', G.position, 0.9); buzz(0.5, 30);
}
// the photos: kept in the browser (IndexedDB), newest first, 80 at most
const PHO = { list: [], loaded: false, view: null, scroll: 0, max: 0, last: null,
  db() { return this._db ??= new Promise((ok, no) => { const r = indexedDB.open('goreLabPhone', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async load() { if (this.loaded) return; this.loaded = true; try { const db = await this.db(), all = await new Promise(ok => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); }); for (const r of all.sort((a, b) => b.id - a.id)) this.list.push({ id: r.id, img: await img(r.blob) }); this.last = this.list[0]?.img ?? null; P.dirty = true; } catch { /* no storage: they'll last till you leave */ } },
  add(c) { const e = { id: null, img: c }; this.list.unshift(e); this.last = c; P.dirty = true; c.toBlob(async b => { try { const db = await this.db(); const q = db.transaction('photos', 'readwrite').objectStore('photos').add({ blob: b, t: Date.now() }); q.onsuccess = () => { e.id = q.result; }; } catch { /* kept for now */ } while (this.list.length > 80) this.del(this.list[this.list.length - 1]); }, 'image/jpeg', 0.86); },
  async del(e) { this.list.splice(this.list.indexOf(e), 1); if (this.view === e) this.view = null; this.last = this.list[0]?.img ?? null; P.dirty = true; try { if (e.id != null) (await this.db()).transaction('photos', 'readwrite').objectStore('photos').delete(e.id); } catch { /* fine */ } },
};
const img = b => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(document.createElement('canvas')); i.src = URL.createObjectURL(b); });
function drawPhotos() {
  if (PHO.view) { const e = PHO.view, im = e.img, s = Math.min(LW / im.width, (LH - 160) / im.height); g.fillStyle = '#000'; g.fillRect(0, 0, LW, LH); g.drawImage(im, (LW - im.width * s) / 2, 80 + (LH - 160 - im.height * s) / 2, im.width * s, im.height * s); statusBar(false);
    T('‹ Photos', 14, 64, '17px Helvetica, Arial, sans-serif', '#4d9bff'); btn(0, 40, 120, 40, () => { PHO.view = null; P.dirty = true; });
    T('Delete', LW - 16, LH - 40, '17px Helvetica, Arial, sans-serif', '#ff5a5a', 'right'); btn(LW - 100, LH - 70, 100, 50, () => PHO.del(e));
    if (!P.h?.ctrl) { T('Save', 16, LH - 40, '17px Helvetica, Arial, sans-serif', '#4d9bff'); btn(0, LH - 70, 90, 50, () => saveOut(e)); }
    return; }
  g.fillStyle = '#fff'; g.fillRect(0, 0, LW, LH); const s = (LW - 4) / 3, rows = Math.ceil(PHO.list.length / 3); PHO.max = Math.max(0, rows * (s + 2) - (LH - 150));
  g.save(); g.beginPath(); g.rect(0, 96, LW, LH - 96); g.clip();
  PHO.list.forEach((e, i) => { const x = (i % 3) * (s + 2), y = 98 + Math.floor(i / 3) * (s + 2) - PHO.scroll; if (y > LH || y + s < 96) return; const im = e.img, k = Math.max(s / im.width, s / im.height); g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.drawImage(im, x + (s - im.width * k) / 2, y + (s - im.height * k) / 2, im.width * k, im.height * k); g.restore(); btn(x, Math.max(96, y), s, s, () => { PHO.view = e; P.dirty = true; }); });
  g.restore(); if (!PHO.list.length) wrap('No photos yet. Open the camera and take one.', 40, 300, LW - 80, 22, '16px Helvetica, Arial, sans-serif', '#999');
  header('Photos'); homeBar(true);
}
function saveOut(e) { const c = document.createElement('canvas'); c.width = e.img.width; c.height = e.img.height; c.getContext('2d').drawImage(e.img, 0, 0); c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'gore-lab-photo-' + Date.now() + '.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/jpeg', 0.92); toast('Saved to your Downloads'); }

// ---------------------------------------------------------------- the browser (Wikipedia's search, so it works in the headset)
const B = { q: '', typing: false, res: null, page: null, busy: false, err: '', scroll: 0, max: 0, shift: false };
const KB = ['qwertyuiop', 'asdfghjkl', '⇧zxcvbnm⌫', ' ⏎'];
const KT = () => P.app === 'mods' ? M : P.app === 'jobs' ? K : B, typingNow = () => (P.app === 'browser' || P.app === 'mods' || P.app === 'jobs') && KT().typing, go = () => P.app === 'mods' ? modsSearch() : P.app === 'jobs' ? jobsTyped() : search();
function typeKey(e) { const t = KT(); if (e.key === 'Enter') return go(); if (e.key === 'Backspace') { t.q = t.q.slice(0, -1); P.dirty = true; return; } if (e.key === 'Escape') { t.typing = false; P.dirty = true; return; } if (e.key.length === 1 && t.q.length < 60) { t.q += e.key; P.dirty = true; } }
function kbPress(k) { const t = KT(); if (k === '⌫') t.q = t.q.slice(0, -1); else if (k === '⏎') return go(); else if (k === '⇧') t.shift = !t.shift; else if (t.q.length < 60) { t.q += t.shift ? k.toUpperCase() : k; t.shift = false; } P.dirty = true; }
async function search() {
  const q = B.q.trim(); if (!q || B.busy) return; B.typing = false; B.busy = true; B.err = ''; B.res = null; B.page = null; P.dirty = true;
  try { const r = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=10&srsearch=' + encodeURIComponent(q)); const j = await r.json(); B.res = (j.query?.search ?? []).map(s => ({ title: s.title, snip: s.snippet.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'") })); }
  catch { B.err = 'No connection'; } B.busy = false; P.dirty = true;
}
async function article(t) {
  B.busy = true; B.page = { title: t, text: 'Loading…' }; B.scroll = 0; P.dirty = true;
  try { const r = await fetch('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&format=json&origin=*&titles=' + encodeURIComponent(t)); const j = await r.json(), p = Object.values(j.query?.pages ?? {})[0]; B.page = { title: t, text: (p?.extract || 'Nothing here.').slice(0, 9000) }; }
  catch { B.page = { title: t, text: 'No connection.' }; } B.busy = false; P.dirty = true;
}
function drawBrowser() {
  g.fillStyle = '#fff'; g.fillRect(0, 0, LW, LH); statusBar(true);
  // the address / search bar
  g.fillStyle = '#eef0f3'; rr(14, 46, LW - 28, 40, 12); g.fill(); T(B.q || 'Search or type', 30, 72, '16px Helvetica, Arial, sans-serif', B.q ? '#111' : '#999', 'left', LW - 70);
  if (B.typing && (performance.now() / 500 | 0) % 2) { g.font = '16px Helvetica, Arial, sans-serif'; g.fillStyle = '#1a6be0'; g.fillRect(31 + Math.min(g.measureText(B.q).width, LW - 72), 56, 2, 21); } if (B.typing) P.dirty = true;
  btn(14, 46, LW - 28, 40, () => { B.typing = true; P.dirty = true; });
  let y = 100;
  if (B.page) {
    const top = 96, bottom = B.typing ? LH - 250 : LH - 44; g.save(); g.beginPath(); g.rect(0, top, LW, bottom - top); g.clip();
    let yy = top + 30 - B.scroll; T(B.page.title, 18, yy, '700 22px Georgia, serif', '#111', 'left', LW - 36); yy += 30; g.fillStyle = '#ddd'; g.fillRect(18, yy - 14, LW - 36, 1); yy += 8;
    let n = 0; for (const para of B.page.text.split('\n')) { if (!para.trim()) continue; n = wrap(para, 18, yy, LW - 36, 20, '15px Georgia, serif', '#222'); yy += n * 20 + 10; } B.max = Math.max(0, yy + B.scroll - bottom + 20);
    g.restore(); T('‹ Results', 18, LH - 54, '15px Helvetica, Arial, sans-serif', '#1a6be0'); btn(0, LH - 80, 110, 40, () => { B.page = null; P.dirty = true; });
  } else if (B.busy) T('Searching…', LW / 2, 200, '16px Helvetica, Arial, sans-serif', '#888', 'center');
  else if (B.err) T(B.err, LW / 2, 200, '16px Helvetica, Arial, sans-serif', '#c33', 'center');
  else if (B.res) {
    T('Results from Wikipedia', 18, y + 14, '12px Helvetica, Arial, sans-serif', '#888'); y += 26;
    if (!B.res.length) T('Nothing found', 18, y + 20, '15px Helvetica, Arial, sans-serif', '#666');
    for (const r of B.res) { if (y > (B.typing ? LH - 320 : LH - 150)) break; T(r.title, 18, y + 18, '600 17px Helvetica, Arial, sans-serif', '#1a0dab', 'left', LW - 36); const n = wrap(r.snip, 18, y + 38, LW - 36, 17, '13px Helvetica, Arial, sans-serif', '#4d5156', 2); btn(0, y, LW, 30 + n * 17, () => article(r.title)); y += 34 + n * 17 + 10; }
  } else { T('Search the web', LW / 2, 240, '700 24px Helvetica, Arial, sans-serif', '#222', 'center'); wrap('Tap the bar, type, and press return. Results come from Wikipedia so they work in the headset too.', 40, 280, LW - 80, 20, '14px Helvetica, Arial, sans-serif', '#888'); }
  // a flat screen can open the real thing
  if (!P.h?.ctrl && B.q.trim() && !B.typing) { g.fillStyle = '#1a6be0'; rr(LW - 168, LH - 82, 150, 34, 17); g.fill(); T('Open in Google ↗', LW - 93, LH - 60, '600 14px Helvetica, Arial, sans-serif', '#fff', 'center'); btn(LW - 172, LH - 86, 158, 42, () => { window.open('https://www.google.com/search?q=' + encodeURIComponent(B.q.trim()), '_blank', 'noopener'); }); }
  if (B.typing) drawKB(); else homeBar(true);
}
function drawKB() {
  const y0 = LH - 236; g.fillStyle = '#d1d4da'; g.fillRect(0, y0, LW, 236); const kw = (LW - 8) / 10;
  KB.forEach((row, r) => { const keys = [...row], wide = r === 3, off = r === 1 ? kw / 2 : 0; let x = 4 + off; for (const k of keys) { const w = wide ? (k === ' ' ? kw * 7 : kw * 3 - 4) : (k === '⇧' || k === '⌫' ? kw * 1.5 - 4 : kw - 4), x0 = wide && k === ' ' ? 4 : x, y = y0 + 8 + r * 54;
    const sh = KT().shift; g.fillStyle = k.length === 1 && /[a-z ]/.test(k) ? '#fff' : (k === '⇧' && sh ? '#fff' : '#aeb3bc'); rr(x0, y, w, 44, 6); g.fill(); T(k === ' ' ? 'space' : k === '⏎' ? 'go' : sh && /[a-z]/.test(k) ? k.toUpperCase() : k, x0 + w / 2, y + 28, (k.length === 1 && /[a-z]/.test(k) ? '20px' : '600 15px') + ' Helvetica, Arial, sans-serif', '#111', 'center');
    btn(x0, y, w, 44, () => kbPress(k)); x = wide ? (k === ' ' ? 4 + kw * 7 + 4 : x) : x0 + w + 4; if (wide && k === ' ') x = 8 + kw * 7; } });
}

// ---------------------------------------------------------------- WORM
const WG = { w: 16, h: 24, c: 20, body: [], dir: [1, 0], next: [1, 0], food: null, t: 0, dead: false, score: 0 };
function wormNew() { WG.body = [[6, 12], [5, 12], [4, 12]]; WG.dir = [1, 0]; WG.next = [1, 0]; WG.dead = false; WG.score = 0; WG.t = 0; wormFood(); }
function wormFood() { do { WG.food = [Math.floor(Math.random() * WG.w), Math.floor(Math.random() * WG.h)]; } while (WG.body.some(b => b[0] === WG.food[0] && b[1] === WG.food[1])); }
function wormTurn(d) { if (WG.dead) { wormNew(); return; } if (d[0] !== -WG.dir[0] || d[1] !== -WG.dir[1]) WG.next = d; }
function wormTick(dt) {
  if (WG.dead) return; WG.t += dt; const step = Math.max(0.075, 0.16 - WG.score * 0.004); if (WG.t < step) return; WG.t = 0; WG.dir = WG.next;
  const h = WG.body[0], n = [h[0] + WG.dir[0], h[1] + WG.dir[1]];
  if (n[0] < 0 || n[1] < 0 || n[0] >= WG.w || n[1] >= WG.h || WG.body.some(b => b[0] === n[0] && b[1] === n[1])) { WG.dead = true; buzz(0.7, 120); if (WG.score > SAVE.best.worm) { SAVE.best.worm = WG.score; save(); } P.dirty = true; return; }
  WG.body.unshift(n); if (n[0] === WG.food[0] && n[1] === WG.food[1]) { WG.score++; buzz(0.2, 20); wormFood(); } else WG.body.pop(); P.dirty = true;
}
function drawWorm() {
  g.fillStyle = '#16210c'; g.fillRect(0, 0, LW, LH); statusBar(false); const c = WG.c, ox = (LW - WG.w * c) / 2, oy = 92;
  T('WORM   ' + WG.score, 18, 80, '800 18px Helvetica, Arial, sans-serif', '#cfe8a0'); T('BEST ' + SAVE.best.worm, LW - 18, 80, '600 14px Helvetica, Arial, sans-serif', '#8fae5d', 'right');
  g.fillStyle = '#22320f'; g.fillRect(ox, oy, WG.w * c, WG.h * c); g.fillStyle = '#e8c547'; g.beginPath(); g.arc(ox + WG.food[0] * c + c / 2, oy + WG.food[1] * c + c / 2, c * 0.36, 0, 7); g.fill();
  WG.body.forEach((b, i) => { g.fillStyle = i ? '#b5d86a' : '#e0f59b'; rr(ox + b[0] * c + 1, oy + b[1] * c + 1, c - 2, c - 2, 5); g.fill(); });
  if (WG.dead) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(ox, oy, WG.w * c, WG.h * c); T('BIT YOURSELF', LW / 2, oy + 200, '800 26px Helvetica, Arial, sans-serif', '#fff', 'center'); T('tap to go again', LW / 2, oy + 230, '15px Helvetica, Arial, sans-serif', '#ddd', 'center'); btn(ox, oy, WG.w * c, WG.h * c, () => wormNew()); }
  else btn(ox, oy, WG.w * c, WG.h * c, (x, y) => { const h = WG.body[0], dx = x - (h[0] + 0.5) * c, dy = y - (h[1] + 0.5) * c; wormTurn(WG.dir[0] ? [0, Math.sign(dy) || 1] : [Math.sign(dx) || 1, 0]); });
  T(P.h?.ctrl ? 'tap beside its head to turn, or swipe' : 'arrow keys, or click beside its head', LW / 2, oy + WG.h * c + 26, '13px Helvetica, Arial, sans-serif', '#8fae5d', 'center'); homeBar(false);
}

// ---------------------------------------------------------------- EYEBALL FLAP
const FG = { y: 300, vy: 0, pipes: [], t: 0, dead: true, score: 0, started: false };
function flapNew() { FG.y = 300; FG.vy = 0; FG.pipes = []; FG.t = 0; FG.dead = false; FG.started = false; FG.score = 0; }
function flapTap() { if (P.app !== 'flap') return; if (FG.dead) { flapNew(); return; } FG.started = true; FG.vy = -300; SND.sound('tap', G?.position, 0.3); }
function flapTick(dt) {
  if (FG.dead || !FG.started) return; dt = Math.min(dt, 0.05); FG.vy += 900 * dt; FG.y += FG.vy * dt; FG.t += dt;
  if (FG.t > 1.45) { FG.t = 0; FG.pipes.push({ x: LW + 30, gap: 170 + Math.random() * 300, done: false }); }
  for (const p of FG.pipes) { p.x -= 130 * dt; if (!p.done && p.x < 70) { p.done = true; FG.score++; } if (p.x < 110 && p.x > 30 && (FG.y - 18 < p.gap - 78 || FG.y + 18 > p.gap + 78)) FG.dead = true; }
  FG.pipes = FG.pipes.filter(p => p.x > -60); if (FG.y > LH - 70 || FG.y < 40) FG.dead = true;
  if (FG.dead) { buzz(0.7, 120); if (FG.score > SAVE.best.flap) { SAVE.best.flap = FG.score; save(); } } P.dirty = true;
}
function drawFlap() {
  const gr = g.createLinearGradient(0, 0, 0, LH); gr.addColorStop(0, '#3b0b12'); gr.addColorStop(1, '#0e0306'); g.fillStyle = gr; g.fillRect(0, 0, LW, LH);
  for (const p of FG.pipes) for (const [y0, y1] of [[0, p.gap - 78], [p.gap + 78, LH]]) { g.fillStyle = '#e9e1cf'; g.fillRect(p.x - 26, y0, 52, y1 - y0); g.fillStyle = '#d3c8b0'; g.fillRect(p.x + 14, y0, 12, y1 - y0); g.fillStyle = '#f4eedf'; const ky = y0 === 0 ? y1 - 18 : y0; g.beginPath(); g.ellipse(p.x - 18, ky + 9, 18, 13, 0, 0, 7); g.ellipse(p.x + 18, ky + 9, 18, 13, 0, 0, 7); g.fill(); }
  const x = 70, y = FG.y; g.save(); g.translate(x, y); g.rotate(clamp(FG.vy / 900, -0.5, 0.8)); g.fillStyle = '#f6f1e8'; g.beginPath(); g.arc(0, 0, 19, 0, 7); g.fill(); g.strokeStyle = '#c0283a'; g.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const b = PI * 0.6 + i * 0.5; g.beginPath(); g.moveTo(Math.cos(b) * 18, Math.sin(b) * 18); g.quadraticCurveTo(Math.cos(b + 0.4) * 12, Math.sin(b + 0.4) * 12, Math.cos(b + 0.2) * 8, Math.sin(b + 0.2) * 8); g.stroke(); }
  g.fillStyle = '#3a7fb5'; g.beginPath(); g.arc(7, 0, 9, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(9, 0, 4.5, 0, 7); g.fill(); g.fillStyle = '#7a1420'; g.beginPath(); g.moveTo(-19, 0); g.quadraticCurveTo(-30, 6, -36, 2 + Math.sin(performance.now() / 80) * 4); g.lineWidth = 3; g.strokeStyle = '#7a1420'; g.stroke(); g.restore();
  statusBar(false); T(String(FG.score), LW / 2, 110, '800 44px Helvetica, Arial, sans-serif', '#fff', 'center');
  if (!FG.started && !FG.dead) T(P.h?.ctrl ? 'tap the screen or pull the trigger to flap' : 'click or press space to flap', LW / 2, 470, '15px Helvetica, Arial, sans-serif', '#f2d0d5', 'center');
  if (FG.dead) { T('SPLAT', LW / 2, 300, '900 40px Helvetica, Arial, sans-serif', '#fff', 'center'); T('BEST ' + SAVE.best.flap + '   ·   tap to go again', LW / 2, 336, '15px Helvetica, Arial, sans-serif', '#f2d0d5', 'center'); }
  btn(0, 90, LW, LH - 150, () => flapTap()); homeBar(false);
}

// ---------------------------------------------------------------- MODS [v66] (mods.js does the work: mod.io, the zip, what's installed)
const M = { tab: 'browse', sort: 'popular', tag: '', q: '', typing: false, shift: false, list: null, total: 0, busy: false, err: '', scroll: 0, max: 0, dscroll: 0, dmax: 0, view: null, tags: [], confirm: null, confirmT: 0, msg: '' };
const PURPLE = '#7a45c9', MBG = '#120a1e', MCARD = '#1d1330', MDIM = '#b9a6d8';
function modsOpen() { M.typing = false; if (!M.list && !M.busy) modsLoad(); MD.gameTags().then(t => { M.tags = t.slice(0, 4); P.dirty = true; }); }
async function modsLoad(more = false) {
  if (M.busy) return; M.busy = true; M.err = ''; P.dirty = true;
  try { const r = await MD.browse({ sort: M.sort, q: M.q, tag: M.tag, offset: more ? M.list?.length ?? 0 : 0 }); M.list = more ? [...(M.list ?? []), ...r.list] : r.list; M.total = r.total; if (!more) M.scroll = 0; }
  catch (e) { M.err = navigator.onLine === false ? 'No connection' : 'Couldn\'t reach mod.io: ' + e.message; }
  M.busy = false; P.dirty = true;
}
function modsSearch() { M.typing = false; M.tab = 'browse'; modsLoad(); }
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
function pic(src, x, y, w, h, r = 8) {
  const im = MD.picture(src); g.save(); rr(x, y, w, h, r); g.clip(); g.fillStyle = '#2a1d42'; g.fillRect(x, y, w, h);
  if (im) { const k = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * k) / 2, y + (h - im.height * k) / 2, im.width * k, im.height * k); }
  else { g.globalAlpha = 0.5; icon('mods', x + w / 2 - h * 0.3, y + h * 0.2, h * 0.6); g.globalAlpha = 1; }
  g.restore();
}
function pill(t, x, y, w, on, fn, col = PURPLE) { g.fillStyle = on ? col : '#2a1d42'; rr(x, y, w, 28, 14); g.fill(); T(t, x + w / 2, y + 19, '600 13px Helvetica, Arial, sans-serif', on ? '#fff' : MDIM, 'center', w - 8); btn(x - 2, y - 6, w + 4, 40, fn); }
function sw(x, y, on, fn) { g.fillStyle = on ? '#2ec05c' : '#4a4058'; rr(x, y, 50, 28, 14); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(on ? x + 36 : x + 14, y + 14, 11, 0, 7); g.fill(); btn(x - 8, y - 8, 66, 44, fn); }
function bigBtn(t, x, y, w, col, fn, sub) { g.fillStyle = col; rr(x, y, w, 44, 12); g.fill(); T(t, x + w / 2, y + (sub ? 21 : 28), '700 16px Helvetica, Arial, sans-serif', '#fff', 'center', w - 16); if (sub) T(sub, x + w / 2, y + 37, '11px Helvetica, Arial, sans-serif', 'rgba(255,255,255,.8)', 'center', w - 16); btn(x, y - 4, w, 52, fn); }
function drawMods() {
  g.fillStyle = MBG; g.fillRect(0, 0, LW, LH);
  if (M.view) drawModPage(); else if (M.tab === 'mine') drawModsMine(); else drawModsBrowse();
  // the top: home, the title, the two tabs (drawn last, over what scrolls under it)
  if (!M.view) {
    g.fillStyle = MBG; g.fillRect(0, 0, LW, 124); statusBar(false);
    T('‹ Home', 14, 64, '16px Helvetica, Arial, sans-serif', '#b996ff'); btn(0, 40, 100, 40, () => goHome());
    T('MODS', LW / 2, 66, '800 22px Helvetica, Arial, sans-serif', '#fff', 'center');
    const n = MD.MODS.list.length;
    pill('Get mods', 16, 84, 160, M.tab === 'browse', () => { M.tab = 'browse'; M.scroll = 0; P.dirty = true; });
    pill('Installed' + (n ? ' (' + n + ')' : ''), 184, 84, 160, M.tab === 'mine', () => { M.tab = 'mine'; M.scroll = 0; M.typing = false; P.dirty = true; });
  }
  if (M.typing) drawKB(); else homeBar(false);
  if (M.confirmT > 0 || MD.MODS.busy) P.dirty = true;
}
function drawModsBrowse() {
  const top = 124, bottom = M.typing ? LH - 240 : LH - 44;
  // the search bar and the sorts
  g.fillStyle = '#241838'; rr(16, top + 4, LW - 32, 36, 10); g.fill(); T(M.q || 'Search mods', 30, top + 28, '15px Helvetica, Arial, sans-serif', M.q ? '#fff' : '#7f6e9c', 'left', LW - 90);
  if (M.typing && (performance.now() / 500 | 0) % 2) { g.font = '15px Helvetica, Arial, sans-serif'; g.fillStyle = '#b996ff'; g.fillRect(31 + Math.min(g.measureText(M.q).width, LW - 92), top + 12, 2, 20); } if (M.typing) P.dirty = true;
  if (M.q) { T('✕', LW - 34, top + 28, '15px Helvetica, Arial, sans-serif', MDIM, 'center'); btn(LW - 56, top + 4, 40, 36, () => { M.q = ''; M.typing = false; modsLoad(); }); }
  btn(16, top + 4, LW - 76, 36, () => { M.typing = true; P.dirty = true; });
  let x = 16; const chips = [['Popular', () => M.sort === 'popular' && !M.tag, () => { M.sort = 'popular'; M.tag = ''; }], ['New', () => M.sort === 'new' && !M.tag, () => { M.sort = 'new'; M.tag = ''; }], ...M.tags.map(t => [t, () => M.tag === t, () => { M.tag = M.tag === t ? '' : t; }])];
  for (const [t, on, fn] of chips) { g.font = '600 13px Helvetica, Arial, sans-serif'; const w = Math.min(110, g.measureText(t).width + 26); if (x + w > LW - 8) break; pill(t, x, top + 48, w, on(), () => { fn(); modsLoad(); }); x += w + 8; }
  // the list
  const y0 = top + 86; g.save(); g.beginPath(); g.rect(0, y0, LW, bottom - y0); g.clip();
  let y = y0 - M.scroll;
  if (M.busy && !M.list?.length) T('Loading…', LW / 2, y0 + 60, '15px Helvetica, Arial, sans-serif', MDIM, 'center');
  else if (M.err) { wrap(M.err, 30, y0 + 50, LW - 60, 20, '15px Helvetica, Arial, sans-serif', '#ff8a8a'); bigBtn('Try again', 100, y0 + 120, LW - 200, PURPLE, () => modsLoad()); }
  else if (M.list && !M.list.length) {
    T(M.q || M.tag ? 'Nothing found' : 'No mods yet', LW / 2, y0 + 50, '700 18px Helvetica, Arial, sans-serif', '#fff', 'center');
    wrap(M.q || M.tag ? 'Try other words, or Popular.' : 'Be the first to make one: maps, props and music. The Gore Lab mod kit tells you how, at mod.io/g/gore-lab.', 34, y0 + 84, LW - 68, 20, '14px Helvetica, Arial, sans-serif', MDIM);
  }
  for (const m of M.list ?? []) {
    if (y > bottom) break;
    if (y + 82 > y0) {
      g.fillStyle = MCARD; rr(12, y + 4, LW - 24, 76, 12); g.fill(); pic(m.logo, 20, y + 12, 104, 60);
      T(m.name, 134, y + 30, '700 15px Helvetica, Arial, sans-serif', '#fff', 'left', LW - 160); T('by ' + (m.author || 'someone'), 134, y + 49, '12px Helvetica, Arial, sans-serif', MDIM, 'left', LW - 160);
      const have = MD.installed(m.id), dl = MD.MODS.busy === m.id;
      T(dl ? 'Downloading ' + Math.round(MD.MODS.progress * 100) + '%' : have ? (have.version !== m.file?.id ? 'UPDATE READY' : 'INSTALLED') : '⬇ ' + fmtN(m.downloads) + (m.file ? '   ·   ' + MD.mb(m.file.size) : ''), 134, y + 68, '600 12px Helvetica, Arial, sans-serif', have || dl ? '#6fe08f' : '#8f7fb0', 'left', LW - 160);
      btn(12, Math.max(y0, y + 4), LW - 24, 76, () => { M.view = { id: m.id, m }; M.dscroll = 0; M.typing = false; P.dirty = true; });
    }
    y += 84;
  }
  if (M.list && M.list.length < M.total && !M.err) { if (y < bottom) bigBtn(M.busy ? 'Loading…' : 'More', 100, y + 8, LW - 200, '#3a2a58', () => modsLoad(true)); y += 64; }
  M.max = Math.max(0, y + M.scroll - bottom + 10);
  g.restore();
}
function drawModsMine() {
  const top = 124, bottom = LH - 44, list = MD.MODS.list; g.save(); g.beginPath(); g.rect(0, top, LW, bottom - top); g.clip();
  let y = top + 8 - M.scroll;
  if (!list.length) { T('Nothing installed', LW / 2, top + 60, '700 18px Helvetica, Arial, sans-serif', '#fff', 'center'); wrap('Get mods from the Get mods tab. They stay on this device, and you can switch each one off.', 34, top + 94, LW - 68, 20, '14px Helvetica, Arial, sans-serif', MDIM); y = top + 170; }
  for (const r of list) {
    g.fillStyle = MCARD; rr(12, y + 4, LW - 24, 76, 12); g.fill(); pic(r.thumb, 20, y + 12, 104, 60);
    T(r.name, 134, y + 30, '700 15px Helvetica, Arial, sans-serif', r.enabled ? '#fff' : '#8f7fb0', 'left', LW - 220);
    const live = MD.MODS.live.get(r.id), what = live ? [live.maps.length && live.maps.length + ' map' + (live.maps.length > 1 ? 's' : ''), live.props.length && live.props.length + ' prop' + (live.props.length > 1 ? 's' : ''), live.tracks.length && live.tracks.length + ' song' + (live.tracks.length > 1 ? 's' : '')].filter(Boolean).join(' · ') : r.err ? 'Problem: ' + r.err : 'Off';
    T(what, 134, y + 50, '12px Helvetica, Arial, sans-serif', r.err ? '#ff8a8a' : MDIM, 'left', LW - 220); T((r.local ? 'from this computer' : MD.mb(r.size)), 134, y + 68, '11px Helvetica, Arial, sans-serif', '#7f6e9c', 'left', LW - 220);
    btn(12, Math.max(top, y + 4), LW - 96, 76, () => { M.view = { id: r.id, m: null }; M.dscroll = 0; P.dirty = true; if (!r.local) MD.getMod(r.id).then(m => { if (M.view?.id === r.id) { M.view.m = m; P.dirty = true; } }).catch(() => {}); });
    sw(LW - 76, y + 28, r.enabled, () => MD.setEnabled(r.id, !r.enabled).then(() => toast(r.name + (r.enabled ? ' on' : ' off'))));
    y += 84;
  }
  // a modder testing their own: a zip from this computer (a flat screen only)
  if (!P.h?.ctrl) { bigBtn(MD.MODS.busy === 'local' ? 'Loading…' : 'Load a mod zip from this computer', 24, y + 14, LW - 48, '#3a2a58', () => pickZip(), 'for modders testing a mod'); y += 76; }
  if (MD.MODS.err && !MD.MODS.busy) { const n = wrap(MD.MODS.err, 24, y + 18, LW - 48, 18, '13px Helvetica, Arial, sans-serif', '#ff8a8a', 4); y += n * 18 + 10; }
  M.max = Math.max(0, y + M.scroll - bottom + 20); g.restore();
}
function pickZip() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.zip,application/zip';
  inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; MD.sideload(f).then(id => { toast('Loaded ' + (MD.installed(id)?.name ?? 'the mod')); M.tab = 'mine'; }).catch(e => toast('Couldn\'t load it: ' + e.message, 4)); };
  inp.click();
}
function drawModPage() {
  const id = M.view.id, m = M.view.m, rec = MD.installed(id), live = MD.MODS.live.get(id), busy = MD.MODS.busy === id, top = 84, bottom = LH - 44;
  statusBar(false); T('‹ Mods', 14, 64, '16px Helvetica, Arial, sans-serif', '#b996ff'); btn(0, 40, 110, 40, () => { M.view = null; P.dirty = true; });
  g.save(); g.beginPath(); g.rect(0, top, LW, bottom - top); g.clip();
  let y = top + 6 - M.dscroll;
  pic(m?.logo ?? rec?.thumb, 16, y, LW - 32, (LW - 32) * 0.5625, 12); y += (LW - 32) * 0.5625 + 34;
  T(m?.name ?? rec?.name ?? 'Mod', 18, y, '800 21px Helvetica, Arial, sans-serif', '#fff', 'left', LW - 36); y += 22;
  T('by ' + ((m?.author ?? rec?.author) || 'someone') + (m ? '   ·   ⬇ ' + fmtN(m.downloads) : '') + (m?.file ? '   ·   ' + MD.mb(m.file.size) : rec ? '   ·   ' + MD.mb(rec.size) : ''), 18, y, '13px Helvetica, Arial, sans-serif', MDIM, 'left', LW - 36); y += 22;
  // get / update / on, off, remove
  if (busy) { g.fillStyle = '#2a1d42'; rr(18, y, LW - 36, 44, 12); g.fill(); g.fillStyle = PURPLE; rr(18, y, (LW - 36) * Math.max(0.04, MD.MODS.progress), 44, 12); g.fill(); T('Downloading… ' + Math.round(MD.MODS.progress * 100) + '%', LW / 2, y + 28, '700 15px Helvetica, Arial, sans-serif', '#fff', 'center'); y += 58; }
  else if (!rec) {
    if (m?.file) bigBtn('GET', 18, y, LW - 36, PURPLE, () => MD.install(m).then(() => toast(m.name + ' installed')).catch(e => toast('Didn\'t install: ' + e.message, 4)), MD.mb(m.file.size));
    else T(m ? 'This mod has no file to download yet' : 'Loading…', 18, y + 26, '14px Helvetica, Arial, sans-serif', MDIM);
    y += 58;
  } else {
    if (m?.file && rec.version !== m.file.id && !rec.local) { bigBtn('UPDATE', 18, y, LW - 36, PURPLE, () => MD.install(m).then(() => toast('Updated')).catch(e => toast('Didn\'t update: ' + e.message, 4)), MD.mb(m.file.size)); y += 58; }
    T(rec.enabled ? 'On' : 'Off', 18, y + 26, '700 17px Helvetica, Arial, sans-serif', rec.enabled ? '#6fe08f' : MDIM); sw(70, y + 8, rec.enabled, () => MD.setEnabled(id, !rec.enabled));
    const sure = M.confirm === id && M.confirmT > 0;
    g.fillStyle = sure ? '#c0283a' : '#3a2238'; rr(LW - 158, y + 4, 140, 38, 10); g.fill(); T(sure ? 'Tap to remove' : 'Remove', LW - 88, y + 28, '600 14px Helvetica, Arial, sans-serif', '#fff', 'center');
    btn(LW - 162, y, 148, 46, () => { if (sure) { MD.remove(id).then(() => { toast('Removed'); M.view = null; }); M.confirm = null; } else { M.confirm = id; M.confirmT = 3; } P.dirty = true; });
    y += 58;
    if (rec.err) { const n = wrap('Problem: ' + rec.err, 18, y + 4, LW - 36, 18, '13px Helvetica, Arial, sans-serif', '#ff8a8a', 4); y += n * 18 + 8; }
  }
  if (MD.MODS.err && !busy && !rec) { const n = wrap(MD.MODS.err, 18, y, LW - 36, 18, '13px Helvetica, Arial, sans-serif', '#ff8a8a', 4); y += n * 18 + 8; }
  // what's in it, ready to use
  if (live && rec?.enabled) {
    T('IN THIS MOD', 18, y + 16, '700 12px Helvetica, Arial, sans-serif', '#8f7fb0'); y += 26;
    const row = (label, sub, col, fn) => { g.fillStyle = MCARD; rr(14, y, LW - 28, 46, 10); g.fill(); T(label, 28, y + 21, '700 15px Helvetica, Arial, sans-serif', col, 'left', LW - 60); T(sub, 28, y + 38, '12px Helvetica, Arial, sans-serif', MDIM, 'left', LW - 60); btn(14, y, LW - 28, 46, fn); y += 52; };
    for (const k of live.maps) { const d = C.maps()[k]; if (!d) continue; const here = C.mapNow() === k; row((here ? '● ' : '▶ ') + d.name.replace(/ ★$/, ''), here ? 'You\'re on this map' : 'Map: tap to go there', here ? '#6fe08f' : '#fff', () => { if (!here) { C.playMap(k); toast('Going to ' + d.name); } }); }
    for (const kind of live.props) { const pp = MD.liveProps().find(q => q.kind === kind); row('+ ' + (pp?.name ?? 'Prop'), 'Prop: tap to put one in front of you', '#fff', () => { if (C.spawnProp(kind)) { toast('Spawned'); buzz(0.3, 20); } }); }
    for (const t of live.tracks) { const i = C.trackIndex(id, t.name), on = i >= 0 && C.trackNow() === i; row((on ? '■ ' : '♪ ') + t.name, on ? 'Playing: tap to stop' : 'Song: tap to play', on ? '#6fe08f' : '#fff', () => { C.playTrack(on ? -1 : i); P.dirty = true; }); }
  }
  const about = m?.desc || m?.summary || rec?.summary || '';
  if (about) { y += 8; for (const para of about.split('\n')) { if (!para.trim()) continue; const n = wrap(para, 18, y + 16, LW - 36, 19, '14px Helvetica, Arial, sans-serif', '#d8cdea', 60); y += n * 19 + 8; } }
  if (m && !rec?.local) { y += 8; T('mod.io/g/gore-lab', 18, y + 14, '12px Helvetica, Arial, sans-serif', '#7f6e9c'); y += 20; }
  M.dmax = Math.max(0, y + M.dscroll - bottom + 20); g.restore();
}

// ---------------------------------------------------------------- every frame
export function init(ctx) {
  C = ctx; load(); MD.onChange(() => { P.dirty = true; });
  // ahead of the game's own handlers (window, capture): the phone gets the mouse and keys first when it wants them
  const live = () => C.started() && !C.paused() && !C.inVR();
  addEventListener('keydown', e => { if (!live() || e.repeat && e.code === 'KeyY') return; if (key(e)) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  addEventListener('mousedown', e => { if (live() && e.button === 0 && mouse(e, 'down')) e.stopImmediatePropagation(); }, true);
  addEventListener('mousemove', e => { if (live() && P.h && !P.h.ctrl && P.touch) { mouse(e, 'move'); e.stopImmediatePropagation(); } }, true);
  addEventListener('mouseup', e => { if (live() && mouse(e, 'up')) e.stopImmediatePropagation(); }, true);
}
let drawT = 0;
export function tick(dt) {
  if (P.h && P.h.held?.type !== 'phone') { P.h = null; if (G) G.visible = false; }
  if (!P.h) return;
  if (P.h.ctrl) fingers();
  if (SHOP.k) { SHOP.t += dt / 1.6; P.dirty = true; if (SHOP.t >= 1) { if (!SAVE.apps.includes(SHOP.k)) SAVE.apps.push(SHOP.k); save(); toast(ALL[SHOP.k].name + ' installed'); SHOP.k = null; } }
  if (P.paidT > 0 && (P.paidT -= dt) <= 0) P.dirty = true;
  if (P.toastT > 0 && (P.toastT -= dt) <= 0) P.dirty = true;
  if (M.confirmT > 0 && (M.confirmT -= dt) <= 0) { M.confirm = null; P.dirty = true; }
  if (P.app === 'worm') wormTick(dt); if (P.app === 'flap') flapTick(dt);
  camTick(dt);
  // the clock ticks over; otherwise only redraw when something changed (and not more than 30 times a second)
  if ((drawT += dt) > 15) { drawT = 0; P.dirty = true; }
  if (P.dirty && P.app !== 'camera' && (P.lastDraw = (P.lastDraw ?? 0) + dt) > 1 / 30) { P.dirty = false; P.lastDraw = 0; draw(); }
  else if (P.app !== 'camera') P.lastDraw = (P.lastDraw ?? 0) + dt;
}
export const _d = { tap: (x, y) => { down(x, y); }, P, B, M, MD, get can() { return can; }, get hits() { return hits; }, get C() { return C; }, WG, FG, PHO, SAVE, open, goHome, shoot, search, draw: () => draw(), take, away, get G() { return G; } };
