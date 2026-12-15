// Your wallet, the notes in it, and buying a drink at a bar. Made-up money: no real currency on any of it.
// A map turns it on with `drinks: { wallet: true, menu: [...], bars: [...] }` (see maps/club.js):
//   menu   which drinks (keys of DRINK in liquid.js), in the order they're on the card; prices: { beer: 4, ... } changes a price
//   bars   [{ x0, z0, x1, z1, top, floor, face, board? }]  the counter seen from above, its height, the floor, and the way
//          customers face. Behind it, anyone whose folk.role is 'bartender' serves. board: { at, w, h, face, rects } is a
//          price board on the wall that can be pointed at (rects(i) -> [u0, v0, u1, v1] of line i, from the top left)
//   cash   [[x, y, z], ...] where notes might have been dropped
import * as THREE from '../vendor/three.module.js';
import * as LQ from './liquid.js?v=64';

const V3 = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, PI = Math.PI, UP = new V3(0, 1, 0);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const { DRINK } = LQ, VALS = [1, 5, 10, 20], NW = 0.150, NH = 0.064, START = { 1: 5, 5: 3, 10: 2, 20: 1 }, MAXN = 64;
let C = null, D = null;   // the game, and drinks.js
export const W = { n: { ...START }, out: null, open: 0, want: 0, lostT: 0 };
export const total = () => VALS.reduce((t, v) => t + v * W.n[v], 0);
function load() { try { const o = JSON.parse(localStorage.getItem('goreLabWallet') || 'null'); if (o) for (const v of VALS) W.n[v] = clamp(Math.round(+o[v]) || 0, 0, 99); } catch { /* the usual sixty */ } }
export function save() { try { localStorage.setItem('goreLabWallet', JSON.stringify(W.n)); } catch { /* ignore */ } }
const on = () => !!D?.conf()?.wallet;
const priceOf = k => D.conf()?.prices?.[k] ?? DRINK[k].price;
const nameOf = k => D.conf()?.names?.[k] ?? DRINK[k].name;

// ---------------------------------------------------------------- the notes
const t1 = new V3(), t2 = new V3(), t3 = new V3(), q1 = new Q(), q2 = new Q(), m1 = new M4(), ONE = new V3(1, 1, 1), E1 = new THREE.Euler();
export const notes = [];   // { v, pos, quat, vel, mode: hand | lie | fall | fly, mine, t, h }
let nMesh = null, nUV = null, nBend = null;
const LOOK = { 1: ['ONE', '#5b7a52', '#e6e9d6', 'moth'], 5: ['FIVE', '#4b5a9a', '#e2e4f0', 'moon'], 10: ['TEN', '#b0602a', '#f3e6d4', 'light'], 20: ['TWENTY', '#1f7a78', '#dbeeea', 'anchor'] };
function drawNote(g, x, y, w, h, v) {
  const [word, ink, paper, art] = LOOK[v], cx = x + w / 2, cy = y + h / 2; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = paper; g.fillRect(x, y, w, h);
  g.strokeStyle = ink; g.fillStyle = ink;
  // fine engraved waves across it, and rosettes behind the numbers
  g.lineWidth = 0.7; g.globalAlpha = 0.32; for (let i = -4; i < 26; i++) { g.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 60 * w, yy = y + i * h / 20 + Math.sin(u * 0.045 + i * 0.35) * 9 + Math.sin(u * 0.11 + i) * 3; k ? g.lineTo(x + u, yy) : g.moveTo(x + u, yy); } g.stroke(); }
  g.globalAlpha = 0.55; for (const ox of [0.15, 0.85]) for (let i = 0; i < 18; i++) { g.beginPath(); g.ellipse(x + w * ox, cy, h * 0.30, h * 0.13, i / 18 * PI, 0, PI * 2); g.stroke(); }
  g.globalAlpha = 1; g.lineWidth = 3; g.strokeRect(x + 9, y + 9, w - 18, h - 18); g.lineWidth = 1; g.strokeRect(x + 14, y + 14, w - 28, h - 28);
  // the picture: an oval with something from the night in it
  g.fillStyle = paper; g.beginPath(); g.ellipse(cx, cy, h * 0.40, h * 0.33, 0, 0, PI * 2); g.fill(); g.lineWidth = 2.5; g.stroke(); g.save(); g.clip(); g.fillStyle = ink; g.lineWidth = 2;
  const s = h * 0.30;
  if (art === 'moth') { for (const m of [-1, 1]) { g.globalAlpha = 0.85; g.beginPath(); g.moveTo(cx, cy - s * 0.2); g.bezierCurveTo(cx + m * s * 0.5, cy - s * 0.95, cx + m * s * 1.25, cy - s * 0.7, cx + m * s * 1.0, cy - s * 0.05); g.bezierCurveTo(cx + m * s * 0.8, cy + s * 0.2, cx + m * s * 0.3, cy + s * 0.15, cx, cy + s * 0.1); g.fill(); g.globalAlpha = 0.6; g.beginPath(); g.moveTo(cx, cy + s * 0.05); g.bezierCurveTo(cx + m * s * 0.8, cy + s * 0.1, cx + m * s * 0.7, cy + s * 0.85, cx + m * s * 0.2, cy + s * 0.65); g.fill(); g.globalAlpha = 1; g.fillStyle = paper; g.beginPath(); g.arc(cx + m * s * 0.68, cy - s * 0.38, s * 0.13, 0, 7); g.fill(); g.fillStyle = ink; } g.beginPath(); g.ellipse(cx, cy + s * 0.1, s * 0.1, s * 0.5, 0, 0, 7); g.fill(); }
  else if (art === 'moon') { g.beginPath(); g.arc(cx + s * 0.25, cy - s * 0.35, s * 0.42, 0, 7); g.fill(); g.fillStyle = paper; g.beginPath(); g.arc(cx + s * 0.42, cy - s * 0.45, s * 0.36, 0, 7); g.fill(); g.fillStyle = ink; for (let i = -4; i < 5; i++) { const px = cx + i * s * 0.34, hh = s * (0.7 + 0.35 * Math.abs(Math.sin(i * 2.3))); for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(px, cy + s * 1.1 - hh - k * -hh * 0.25); g.lineTo(px - s * (0.12 + k * 0.06), cy + s * 1.1 - hh * (0.6 - k * 0.25)); g.lineTo(px + s * (0.12 + k * 0.06), cy + s * 1.1 - hh * (0.6 - k * 0.25)); g.fill(); } } }
  else if (art === 'light') { g.beginPath(); g.moveTo(cx - s * 0.2, cy + s * 0.75); g.lineTo(cx - s * 0.12, cy - s * 0.45); g.lineTo(cx + s * 0.12, cy - s * 0.45); g.lineTo(cx + s * 0.2, cy + s * 0.75); g.fill(); g.fillRect(cx - s * 0.18, cy - s * 0.5, s * 0.36, s * 0.07); g.fillRect(cx - s * 0.09, cy - s * 0.72, s * 0.18, s * 0.22); g.beginPath(); g.arc(cx, cy - s * 0.72, s * 0.1, PI, 0); g.fill(); g.globalAlpha = 0.35; for (const m of [-1, 1]) { g.beginPath(); g.moveTo(cx, cy - s * 0.62); g.lineTo(cx + m * s * 1.5, cy - s * 1.05); g.lineTo(cx + m * s * 1.5, cy - s * 0.35); g.fill(); } g.globalAlpha = 1; g.fillStyle = paper; g.fillRect(cx - s * 0.17, cy - s * 0.1, s * 0.34, s * 0.2); g.fillStyle = ink; for (let i = 0; i < 3; i++) { g.beginPath(); for (let k = 0; k <= 30; k++) { const u = (k / 30 - 0.5) * s * 3; k ? g.lineTo(cx + u, cy + s * (0.8 + i * 0.12) + Math.sin(k * 0.9 + i) * 2) : g.moveTo(cx + u, cy + s * 0.8); } g.stroke(); } }
  else { g.lineWidth = s * 0.15; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy - s * 0.55); g.lineTo(cx, cy + s * 0.75); g.moveTo(cx - s * 0.35, cy - s * 0.25); g.lineTo(cx + s * 0.35, cy - s * 0.25); g.stroke(); g.beginPath(); g.arc(cx, cy + s * 0.05, s * 0.68, 0.25, PI - 0.25); g.stroke(); g.lineWidth = s * 0.09; g.beginPath(); g.arc(cx, cy - s * 0.7, s * 0.14, 0, 7); g.stroke(); }
  g.restore();
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${h * 0.30}px Georgia, serif`; g.lineWidth = 5; g.strokeStyle = paper; for (const ox of [0.15, 0.85]) { g.strokeText(v, x + w * ox, cy + 2); g.fillText(v, x + w * ox, cy + 2); }
  g.font = `bold ${h * 0.125}px Georgia, serif`; for (const [ox, oy] of [[0.06, 0.17], [0.94, 0.17], [0.06, 0.84], [0.94, 0.84]]) { g.lineWidth = 4; g.strokeText(v, x + w * ox, y + h * oy); g.fillText(v, x + w * ox, y + h * oy); }
  g.font = `bold ${h * 0.082}px Georgia, serif`; g.lineWidth = 5; g.strokeText('THE NIGHT BANK OF NOWHERE', cx, y + h * 0.125); g.fillText('THE NIGHT BANK OF NOWHERE', cx, y + h * 0.125);
  g.font = `bold ${h * 0.085}px Georgia, serif`; g.strokeText(word, cx, y + h * 0.885); g.fillText(word, cx, y + h * 0.885);
  g.font = `${h * 0.04}px Georgia, serif`; g.fillText('GAME MONEY', x + w * 0.30, y + h * 0.885); g.fillText('SPENDS ONLY HERE', x + w * 0.71, y + h * 0.885);
  g.restore();
}
function buildNotes() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 872; const g = c.getContext('2d');
  VALS.forEach((v, i) => drawNote(g, (i % 2) * 512, Math.floor(i / 2) * 218, 512, 218, v));
  // the backs: the same, a shade darker and turned round
  VALS.forEach((v, i) => { g.save(); g.translate((i % 2) * 512 + 512, 436 + Math.floor(i / 2) * 218); g.scale(-1, 1); g.drawImage(c, (i % 2) * 512, Math.floor(i / 2) * 218, 512, 218, 0, 0, 512, 218); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#d8d8cc'; g.fillRect(0, 0, 512, 218); g.restore(); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // a front and a back, sharing one curve
  const geo = new THREE.PlaneGeometry(NW, NH, 10, 1), b = geo.clone(); b.rotateY(PI); const P = [], N = [], U = [], I = [];
  for (const [G, o] of [[geo, 0], [b, 0.5]]) { const k = P.length / 3, p = G.attributes.position, n = G.attributes.normal, u = G.attributes.uv; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(0, 0, n.getZ(i)); U.push(u.getX(i) * 0.5, 1 - (1 - u.getY(i)) * 0.25 - o); } for (const i of G.index.array) I.push(i + k); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); gg.setIndex(I);
  nUV = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 2), 2); nBend = new THREE.InstancedBufferAttribute(new Float32Array(MAXN), 1); nUV.setUsage(THREE.DynamicDrawUsage); nBend.setUsage(THREE.DynamicDrawUsage);
  gg.setAttribute('iU', nUV); gg.setAttribute('iB', nBend);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  mat.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec2 iU; attribute float iB;\n' + s.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv += iU;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-2.0 * iB * position.x * sign(normal.z), 0.0, normal.z));')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y, iB * (position.x * position.x - 0.0018) + sign(normal.z) * 0.0001);');
  };
  nMesh = new THREE.InstancedMesh(gg, mat, MAXN); nMesh.count = 0; nMesh.frustumCulled = false; nMesh.raycast = () => {}; nMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); C.scene.add(nMesh);
}
let drawN = 0;
function put(v, pos, quat, bend = 1.2) {
  if (drawN >= MAXN) return; const i = drawN++, k = VALS.indexOf(v);
  m1.compose(pos, quat, ONE); nMesh.setMatrixAt(i, m1); nUV.array[i * 2] = (k % 2) * 0.5; nUV.array[i * 2 + 1] = -Math.floor(k / 2) * 0.25; nBend.array[i] = bend;
}
export function makeNote(v, pos, mine = true) { const n = { v, pos: pos.clone(), quat: new Q(), vel: new V3(), mode: 'lie', mine, t: 0, h: null, bend: 0.4 + Math.random() * 1.4, yaw: Math.random() * 6.28, ph: Math.random() * 6 }; notes.push(n); if (notes.length > MAXN - 14) { const o = notes.find(q => q.mode === 'lie' && q !== n); if (o) gone(o); } return n; }
function gone(n) { const i = notes.indexOf(n); if (i >= 0) notes.splice(i, 1); }
const flat = n => n.quat.setFromEuler(E1.set(-PI / 2, 0, n.yaw, 'YXZ'));
// anything of yours that's lying about or in your hand goes back in the wallet
export function gather() { for (const n of [...notes]) if (n.mine || n.mode === 'hand') W.n[n.v]++; notes.length = 0; save(); }

// ---------------------------------------------------------------- the wallet
let wal = null, leafL = null, leafR = null, idCard = null;
function buildWallet() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4a2c1a'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 2600; i++) { const a = Math.random(); g.fillStyle = `rgba(${a > 0.5 ? '110,70,44' : '30,16,9'},${0.05 + Math.random() * 0.13})`; g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 3, Math.random() * 3, 0, 7); g.fill(); }
  for (const x0 of [0, 256]) { g.strokeStyle = 'rgba(20,10,5,.55)'; g.lineWidth = 5; g.strokeRect(x0 + 6, 6, 244, 244); g.strokeStyle = '#c9a878'; g.lineWidth = 2; g.setLineDash([8, 5]); g.strokeRect(x0 + 12, 12, 232, 232); g.setLineDash([]); }
  // the inside half has card slots
  for (let i = 0; i < 3; i++) { const y = 70 + i * 48; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(270, y - 4, 228, 5); g.fillStyle = 'rgba(160,110,74,.35)'; g.fillRect(270, y + 1, 228, 3); g.strokeStyle = '#c9a878'; g.lineWidth = 1.5; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(272, y + 9); g.lineTo(496, y + 9); g.stroke(); g.setLineDash([]); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 });
  const w = 0.108, h = 0.088, r = 0.009, leaf = side => {   // from the fold (x = 0) outward
    const sh = new THREE.Shape(), x0 = 0, x1 = w * side, s = side; sh.moveTo(x0, 0); sh.lineTo(x1 - r * s, 0); sh.quadraticCurveTo(x1, 0, x1, r); sh.lineTo(x1, h - r); sh.quadraticCurveTo(x1, h, x1 - r * s, h); sh.lineTo(x0, h); sh.lineTo(x0, 0);
    const G = new THREE.ExtrudeGeometry(sh, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0011, bevelThickness: 0.0011, bevelSegments: 2, curveSegments: 5 }), p = G.attributes.position, n = G.attributes.normal, u = G.attributes.uv;
    for (let i = 0; i < p.count; i++) { const a = clamp(Math.abs(p.getX(i)) / w, 0, 1) * 0.48 + 0.01, b = clamp(p.getY(i) / h, 0, 1), inside = n.getZ(i) > 0.5; u.setXY(i, inside && side > 0 ? 0.5 + a : a, b); }
    return new THREE.Mesh(G, mat);
  };
  wal = new THREE.Group(); leafL = leaf(-1); leafR = leaf(1);
  // the pocket behind, that the notes sit in
  const back = side => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.0022), mat); b.position.set(side * w / 2, h / 2 + 0.001, -0.0062); return b; };
  leafL.add(back(-1)); leafR.add(back(1));
  const ic = document.createElement('canvas'); ic.width = 256; ic.height = 160; const k = ic.getContext('2d'); k.fillStyle = '#d9e4ea'; k.fillRect(0, 0, 256, 160); k.fillStyle = '#2b5d74'; k.fillRect(0, 0, 256, 34); k.fillStyle = '#fff'; k.font = 'bold 20px Helvetica'; k.fillText('MEMBER  21 AND OVER', 12, 24); k.fillStyle = '#8fa6b2'; k.fillRect(14, 48, 70, 90); k.fillStyle = '#5c7480'; k.beginPath(); k.arc(49, 82, 18, 0, 7); k.fill(); k.beginPath(); k.ellipse(49, 130, 28, 24, 0, PI, 0); k.fill(); k.fillStyle = '#3a4a52'; for (let i = 0; i < 4; i++) k.fillRect(100, 56 + i * 22, 130 - i * 18, 8);
  const it = new THREE.CanvasTexture(ic); it.colorSpace = THREE.SRGBColorSpace; idCard = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.049), new THREE.MeshLambertMaterial({ map: it })); idCard.position.set(-w / 2, h * 0.47, 0.0050); leafL.add(idCard);
  wal.add(leafL, leafR); wal.visible = false; wal.traverse(o => { o.raycast = () => {}; }); C.scene.add(wal);
}
// where the notes in it are: fanned like a hand of cards, small ones at the front
const FAN = [[-0.052, 0.074, 0.0035, 0.20], [-0.018, 0.083, 0.0010, 0.07], [0.018, 0.092, -0.0015, -0.07], [0.052, 0.101, -0.0040, -0.20]];
const fanAt = (i, out, oq) => { const f = FAN[i]; out.set(f[0] * 0.75, f[1] - 0.012, f[2] - 0.0035); oq?.setFromAxisAngle(t3.set(0, 0, 1), f[3]); return out; };
// [v64] the left breast pocket (Atlas: "the wallet should be the left breast pocket"): across your chest on the left, a hand's width down
export const POCKET = [-0.10, -0.31, -0.07];
export function pocketPos(out) { const y = C.bodyYaw(), c = Math.cos(y), s = Math.sin(y), h = C.headPos(); return out.set(h.x + POCKET[0] * c + POCKET[2] * s, h.y + POCKET[1], h.z - POCKET[0] * s + POCKET[2] * c); }
const LG = { glove: null };   // (on a flat screen: the left hand that holds it)

function away(quiet) { if (!W.out) return; const h = W.out.h; if (h?.held?.type === 'wallet') h.held = null; W.out = null; W.open = W.want = 0; wal.visible = false; if (LG.glove) LG.glove.visible = false; if (!quiet) C.sound('leather', null, 0.8); save(); }
export const isOut = () => !!W.out;
export function putAway() { away(true); }
// a flat screen: U
export function key() {
  if (!on()) return false;
  if (W.out) { const n = D.desk.cash(); if (n.length) { for (const q of n) { W.n[q.v]++; gone(q); } C.desk().held = null; } away(); return true; }
  W.out = { h: null, k: 0 }; W.want = 1; W.open = 0; wal.visible = true; C.sound('leather', null, 0.8); C.hint(`$${total()}:  6 = $1   7 = $5   8 = $10   9 = $20   ·   U puts it away`, 6); return true;
}
// take one out with this hand
function pull(h, i) {
  const v = VALS[i]; if (!W.n[v]) { C.hint('NO $' + v + ' NOTES LEFT', 1.6); return false; }
  if (h.held && h.held.type !== 'cash') { C.hint('YOUR HAND IS FULL', 1.6); return false; }
  W.n[v]--; const n = makeNote(v, wal.localToWorld(fanAt(i, t1))); n.mode = 'hand'; n.h = h; n.t = 0; n.quat.copy(wal.quaternion); n.from = n.pos.clone();
  h.held ??= { type: 'cash', notes: [] }; h.held.notes.push(n); C.sound('paper', n.pos, 0.8); C.pulse(h, 0.25, 20);
  if (!C.inVR()) C.hint(`$${h.held.notes.reduce((t, q) => t + q.v, 0)} IN YOUR HAND` + (SV.order ? ` OF $${SV.order.price}` : '') + '   ·   E: put it down', 3);
  return true;
}
export function digit(code) { const i = ['Digit6', 'Digit7', 'Digit8', 'Digit9'].indexOf(code); if (i < 0 || !W.out || !on()) return false; pull(C.desk(), i); return true; }

// ---------------------------------------------------------------- your hands on it. true: handled
export function grab(h) {
  if (!on()) return false; const vr = !!h.ctrl;
  if (vr && W.out?.h && W.out.h !== h) {   // the other hand: open it, or take a note
    if (W.want < 0.5) { if (wal.position.distanceTo(h.pos) < 0.13) { W.want = 1; C.sound('leather', h.pos, 0.8); C.pulse(h, 0.3, 30); h.opened = true; return true; } }
    else { const i = nearFan(h); if (i >= 0) return pull(h, i) || true; }
  }
  if (vr && !W.out) {
    const d = pocketPos(t1).distanceTo(h.pos); let nearer = false; for (const hs of C.holsters()) if (hs.tool && C.holsterPos(hs, t2).distanceTo(h.pos) < d) nearer = true;
    if (d < 0.13 && !nearer) { W.out = { h, k: 0 }; W.open = W.want = 0; wal.visible = true; h.held = { type: 'wallet' }; C.sound('leather', h.pos, 0.8); C.pulse(h, 0.6, 50); if (!W.told) { W.told = 1; C.note(`YOUR WALLET ($${total()}). TRIGGER OR YOUR OTHER HAND OPENS IT`, 4); } return true; }
  }
  // a note lying about
  const n = vr ? nearNote(h.pos, 0.12) : C.lookAt ? rayNote() : null;
  if (n) {
    const all = notes.filter(q => q.mode === 'lie' && !q.bt && Math.hypot(q.pos.x - n.pos.x, q.pos.z - n.pos.z) < (vr ? 0.10 : 0.22) && Math.abs(q.pos.y - n.pos.y) < 0.05), was = !n.mine;
    if (!vr) { let t = 0; for (const q of all) { W.n[q.v]++; t += q.v; gone(q); } C.hint(`$${t}${was ? ' FOUND' : ''}. $${total()} IN YOUR WALLET`, 2.5); C.sound('paper', null, 0.8); save(); return true; }
    for (const q of all) { q.mode = 'hand'; q.h = h; q.t = 0; q.from = q.pos.clone(); q.mine = true; } if (was) C.note(`$${all.reduce((t, q) => t + q.v, 0)} FOUND. LET GO OF IT AT YOUR POCKET`, 2.5); h.held = { type: 'cash', notes: all }; C.sound('paper', n.pos, 0.8); C.pulse(h, 0.3, 25); return true;
  }
  return false;
}
function nearFan(h) { let b = -1, bd = 0.11; C.tip(h, t2); for (let i = 0; i < 4; i++) { if (!W.n[VALS[i]]) continue; fanAt(i, t1); t1.x += FAN[i][0] * 0.5; t1.y += 0.03; const dd = wal.localToWorld(t1).distanceTo(t2); if (dd < bd) { bd = dd; b = i; } } return b; }
function nearNote(p, r) { let b = null, bd = r; for (const n of notes) if (n.mode === 'lie' && !n.bt) { const d = n.pos.distanceTo(p); if (d < bd) { bd = d; b = n; } } return b; }
function rayNote() { const o = C.headPos(), d = C.look(t1); let b = null, bd = 0.12; for (const n of notes) if (n.mode === 'lie' && !n.bt) { t2.subVectors(n.pos, o); const k = t2.dot(d); if (k < 0.2 || k > 2.6) continue; const dd = t2.addScaledVector(d, -k).length(); if (dd < bd) { bd = dd; b = n; } } return b; }
export const lookingAtNote = () => on() && !!rayNote();
// let go. true: handled
export function drop(h) {
  const held = h.held; if (held?.type === 'wallet') {
    h.held = null; const d = pocketPos(t1).distanceTo(h.pos);
    if (d < 0.26) { W.out = null; wal.visible = false; C.sound('leather', h.pos, 0.8); C.pulse(h, 0.6, 50); save(); return true; }
    const top = LQ.under(wal.position, 0.05); W.out = { h: null, fall: true, vy: 0, t: 0, top }; W.want = 0; return true;   // dropped: it finds its way back
  }
  if (held?.type !== 'cash') return false;
  h.held = null; const list = held.notes, vr = !!h.ctrl;
  if (vr && W.out?.h && W.want > 0.5 && wal.position.distanceTo(h.pos) < 0.17 || vr && pocketPos(t1).distanceTo(h.pos) < 0.2) { for (const n of list) { W.n[n.v]++; gone(n); } C.sound('paper', h.pos, 0.8); C.pulse(h, 0.3, 30); save(); return true; }
  // into the bartender's hand
  const b = SV.bt; if (SV.order?.state === 'pay' && b && (vr ? Math.min(h.pos.distanceTo(b.p.rHand.pos), h.pos.distanceTo(b.p.chest.pos) - 0.15) < 0.3 : false)) { for (const n of list) { n.mode = 'lie'; n.paid = true; n.mine = true; n.hand = true; n.h = null; } SV.order.last = SV.clock - 1; return true; }
  const at = atBar(vr ? h.pos : C.headPos(), vr ? 0.25 : 1.35);
  if (at && (!vr || h.pos.y < at.b.top + 0.42 && h.pos.y > at.b.top - 0.1)) {   // on the counter, side by side
    list.forEach((n, i) => { const s = vr ? clamp(at.s, -at.hd + 0.08, at.hd - 0.08) : -at.hd + 0.17, t = (vr ? at.t : SV.bt && SV.at ? at.t + 0.02 : at.t) + i * 0.05 - list.length * 0.025; spot(at.b, s + (i % 2) * 0.02, t, n.to = new V3()); n.to.y = at.b.top + 0.002 + stack(n.to) * 0.0006; n.from = n.pos.clone(); n.mode = 'fly'; n.t = 0; n.dur = vr ? 0.18 : 0.3; n.yaw = at.b.face + PI + (Math.random() - 0.5) * 0.5; n.mine = true; n.h = null; n.lay = true; });
    C.sound('paper', list[0].pos, 0.7); C.pulse(h, 0.2, 20); if (SV.order) SV.order.last = SV.clock; else if (SV.at) C.hint('PICK A DRINK FROM THE MENU FIRST', 2.5); return true;
  }
  for (const n of list) { n.mode = 'fall'; n.h = null; n.vel.copy(h.vel).multiplyScalar(0.35).clampLength(0, 1.6); n.floor = LQ.under(n.pos, 0.05); }
  return true;
}
const stack = p => { let k = 0; for (const n of notes) if (n.mode === 'lie' && Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 0.12 && Math.abs(n.pos.y - p.y) < 0.04) k++; return k; };

// the hand holding it. true: posed and placed
export function hand(h, dt) {
  const held = h.held; if (held?.type !== 'wallet' && held?.type !== 'cash') return false;
  const g = h.glove, s = h.side === 'left' ? 1 : -1; g.position.copy(h.pos); g.quaternion.copy(h.quat);
  if (held.type === 'wallet') {
    g.userData.pose(0.42, 0.42, Math.min(1, dt * 14), 0.75); if (h.trigger && !h.wasTrigger) { W.want = W.want > 0.5 ? 0 : 1; C.sound('leather', h.pos, 0.8); C.pulse(h, 0.3, 30); }
    inHand(h.pos, h.quat, s, dt);
  } else {
    g.userData.pose(0.62, 0.86, Math.min(1, dt * 14), 0.85);
    if (h.trigger && !h.wasTrigger && h.ctrl && W.out?.h && W.want > 0.5) { const i = nearFan(h); if (i >= 0) pull(h, i); }
    held.notes.forEach((n, i) => { n.t += dt; t1.set(s * (0.010 + i * 0.002), 0.018 + i * 0.004, -0.085 - i * 0.004).applyQuaternion(h.quat).add(h.pos); q1.copy(h.quat).multiply(q2.setFromEuler(E1.set(-0.5, s * 1.1, (i - (held.notes.length - 1) / 2) * 0.22))); const k = ss(0, 0.16, n.t); n.pos.lerpVectors(n.from, t1, k); n.quat.slerp(q1, k < 1 ? k : 1); n.bend = 2.0; });
  }
  return true;
}
// palm behind it, fingers round the back, the thumb over the front
function inHand(pos, quat, s, dt) {
  q1.copy(quat).multiply(q2.setFromRotationMatrix(m1.makeBasis(t1.set(0, 0, -s), t2.set(0, 1, 0), t3.set(s, 0, 0)))).multiply(q2.setFromAxisAngle(t3.set(1, 0, 0), 0.12));
  const k = W.open; q1.multiply(q2.setFromAxisAngle(t2.set(0, 1, 0), -s * 0.75 * k));   // (open, it's turned up towards you)
  t1.set(s * 0.020, -0.052, -0.045 + 0.02 * k).applyQuaternion(quat).add(pos); if (k < 0.5) t1.addScaledVector(t2.set(s, 0, 0).applyQuaternion(q1), -0.0);
  wal.position.copy(t1); wal.quaternion.copy(q1);
}

// ---------------------------------------------------------------- at the bar
export const SV = { at: null, bt: null, order: null, clock: 0, off: 0, hello: 0, sel: -1, selAt: 0, free: 0 };
const geomOf = b => { b.g ??= (() => { const n = new V3(Math.sin(b.face), 0, Math.cos(b.face)), u = new V3(n.z, 0, -n.x), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2; return { n, u, c: new V3(cx, b.top, cz), hd: Math.abs(n.x) * hx + Math.abs(n.z) * hz, hl: Math.abs(u.x) * hx + Math.abs(u.z) * hz }; })(); return b.g; };
// s: through the bar (minus = the customers' side), t: along it
function spot(b, s, t, out) { const g = geomOf(b); return out.copy(g.c).addScaledVector(g.n, s).addScaledVector(g.u, clamp(t, -g.hl + 0.1, g.hl - 0.1)); }
// the nearest bit of counter to there with nothing standing on it
function clearAt(b, s, t, rad = 0.09, out = new V3()) {
  let best = t, bc = -9; for (const o of [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21, 0.3, -0.3]) { spot(b, s, t + o, out); let c = 1; for (const it of C.items.list) if (Math.abs(it.pos.y - b.top) < 0.3) c = Math.min(c, Math.hypot(it.pos.x - out.x, it.pos.z - out.z) - 0.04); for (const g of LQ.glasses) if (g.mode === 'rest' && Math.abs(g.pos.y - b.top) < 0.05) c = Math.min(c, Math.hypot(g.pos.x - out.x, g.pos.z - out.z) - 0.035); if (c > rad) { best = t + o; break; } if (c > bc) { bc = c; best = t + o; } }
  spot(b, s, best, out); out.t = best; return out;
}
function atBar(p, reach) {
  for (const b of D.conf()?.bars ?? []) {
    if (p.y < b.floor || p.y > b.floor + 2.6) continue; const g = geomOf(b), dx = p.x - g.c.x, dz = p.z - g.c.z, s = dx * g.n.x + dz * g.n.z, t = dx * g.u.x + dz * g.u.z;
    if (Math.abs(t) < g.hl + 0.15 && s > -g.hd - reach && s < g.hd + 0.1) return { b, s, t, hd: g.hd, hl: g.hl };
  }
  return null;
}
export function clear() { for (const n of [...notes]) if (n.mine || n.mode === 'hand') W.n[n.v]++; notes.length = 0; for (const h of [...C.vrHands(), C.desk()]) if (h.held?.type === 'cash' || h.held?.type === 'wallet') h.held = null; if (W.out) away(true); release(); SV.at = null; placed = null; save(); }
function release() { const b = SV.bt; if (b?.folk) { b.folk.srv = null; b.gest = null; if (b.cup) D.drop(b, 'put'); } SV.bt = null; SV.order = null; SV.sel = -1; }
let placed = null;
// some money's been dropped tonight
function scatter() {
  placed = D.conf(); const at = [...(placed.cash ?? [])], P = [1, 1, 1, 5, 1, 5, 1, 10]; for (let i = 0; i < 7 && at.length; i++) { const [x, y, z] = at.splice(Math.floor(Math.random() * at.length), 1)[0], n = makeNote(P[i], t1.set(x, y, z), false); n.bend = 1.5 + Math.random() * 2; flat(n); if (P[i] === 10 && Math.random() < 0.5) gone(n); }
}
// ---- the menu: a card standing on the bar, and the board on the wall
let card = null, cTex = null, cG = null, cCan = null, cKey = '', lit = null, dot = null;
const CW = 0.205, CH = 0.298;
function buildCard() {
  cCan = document.createElement('canvas'); cCan.width = 384; cCan.height = 558; cG = cCan.getContext('2d'); cTex = new THREE.CanvasTexture(cCan); cTex.colorSpace = THREE.SRGBColorSpace; cTex.anisotropy = 8;
  card = new THREE.Group(); const face = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: cTex, toneMapped: false })), bk = new THREE.Mesh(new THREE.BoxGeometry(CW + 0.012, CH + 0.012, 0.006), new THREE.MeshLambertMaterial({ color: 0x15151a })), foot = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.8, 0.012, 0.085), bk.material);
  face.position.set(0, CH / 2 + 0.014, 0.0036); bk.position.set(0, CH / 2 + 0.014, 0); const tilt = new THREE.Group(); tilt.add(face, bk); tilt.rotation.x = -0.28; foot.position.set(0, 0.006, -0.032); card.add(tilt, foot); card.face = face; card.visible = false; C.scene.add(card);
  lit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false })); lit.visible = false; lit.raycast = () => {}; C.scene.add(lit);
  dot = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); dot.visible = false; C.scene.add(dot);
}
const rowY = i => 112 + i * 47;
function drawCard() {
  const cf = D.conf(), k = cf.menu.join() + '|' + SV.sel + '|' + (SV.order ? SV.order.kind + SV.order.state : '') + cf.title; if (k === cKey) return; cKey = k;
  const g = cG, ac = cf.accent ?? '#ff2bd6'; g.fillStyle = '#101014'; g.fillRect(0, 0, 384, 558); g.strokeStyle = ac; g.lineWidth = 5; g.strokeRect(9, 9, 366, 540); g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 36px Helvetica, Arial, sans-serif'; g.fillText(cf.title ?? 'BAR', 192, 46, 340); g.fillStyle = ac; g.font = 'bold 15px Helvetica, Arial, sans-serif'; g.fillText('CASH ONLY', 192, 76);
  cf.menu.forEach((m, i) => { const y = rowY(i), s = i === SV.sel, o = SV.order?.kind === m; if (s || o) { g.fillStyle = o ? ac : '#2c2c38'; g.beginPath(); g.roundRect(18, y - 21, 348, 42, 8); g.fill(); } g.fillStyle = '#f2f2f8'; g.font = 'bold 23px Helvetica, Arial, sans-serif'; g.textAlign = 'left'; g.fillText(nameOf(m), 30, y, 250); g.textAlign = 'right'; g.fillStyle = o ? '#fff' : '#6fe6ff'; g.font = '900 25px Helvetica, Arial, sans-serif'; g.fillText('$' + priceOf(m), 354, y); });
  g.textAlign = 'center'; g.fillStyle = '#9a9aa8'; g.font = '15px Helvetica, Arial, sans-serif'; g.fillText(cf.small ?? 'Bring your glass back: $1. Water is always free if you ask for it wobbling.', 192, 522, 336); cTex.needsUpdate = true;
}
// what a ray is pointing at: { i, p } a line of the menu
const pn = new V3(), pp = new V3(), rd = new V3(), MR = { i: -1, p: new V3(), board: null, r: null };   // (one answer, used over again)
const hitMenu = (i, board, r) => { MR.i = i; MR.p.copy(t3); MR.board = board; MR.r = r; return MR; };
function menuRay(o, d) {
  const cf = D.conf(); if (!cf?.menu || !SV.at) return null;
  if (card.visible) { const f = card.face; f.updateWorldMatrix(true, false); pn.set(0, 0, 1).transformDirection(f.matrixWorld); pp.setFromMatrixPosition(f.matrixWorld); const k = t2.subVectors(pp, o).dot(pn) / d.dot(pn); if (k > 0.02 && k < 2.5 && d.dot(pn) < 0) { t3.copy(o).addScaledVector(d, k); f.worldToLocal(t2.copy(t3)); if (Math.abs(t2.x) < CW / 2 && Math.abs(t2.y) < CH / 2) { const y = (0.5 - t2.y / CH) * 558, i = Math.round((y - 112) / 47); return hitMenu(i >= 0 && i < cf.menu.length && Math.abs(y - rowY(i)) < 23 ? i : -1, null, null); } } }
  const b = SV.at.b.board; if (b?.rects) { pn.set(Math.sin(b.face), 0, Math.cos(b.face)); pp.fromArray(b.at); const k = t2.subVectors(pp, o).dot(pn) / d.dot(pn); if (k > 0.1 && k < 9 && d.dot(pn) < 0) { t3.copy(o).addScaledVector(d, k); const u = ((t3.x - pp.x) * pn.z - (t3.z - pp.z) * pn.x) / b.w + 0.5, v = 0.5 - (t3.y - pp.y) / b.h; if (u > 0 && u < 1 && v > 0 && v < 1) for (let i = 0; i < cf.menu.length; i++) { const r = (b.rc ??= cf.menu.map((_, j) => b.rects(j)))[i]; if (u > r[0] && u < r[2] && v > r[1] && v < r[3]) return hitMenu(i, b, r); } } }
  return null;
}
// a flat screen: click with the menu in the middle of your view
export function click() { if (!on() || !SV.at) return false; const m = menuRay(C.headPos(), C.look(rd)); if (!m) return false; if (m.i >= 0) choose(m.i); return true; }
export function choose(i) {
  const kind = D.conf().menu[i], o = SV.order; if (!SV.bt) { C.hint("NOBODY'S FREE TO SERVE YOU", 2); return; }
  if (o && o.state !== 'pay') { C.hint("THEY'RE STILL MAKING YOUR LAST ONE", 2); return; }
  C.sound('tink', null, 1.2);
  if (D.drunk() >= D.REFUSE && DRINK[kind].alc > 0) { SV.order = null; gest('no', 2.6); SV.free = 1.6; C.note("THEY WON'T SERVE YOU ANY MORE TONIGHT", 3); return; }
  SV.order = { kind, price: priceOf(kind), state: 'pay', t: 0, last: SV.clock, nag: 0 }; gest('nod', 0.9);
  C.hint(`${nameOf(kind)}: $${priceOf(kind)}.  ` + (C.inVR() ? (W.out ? 'PUT THE MONEY ON THE BAR' : 'YOUR WALLET IS IN YOUR LEFT BREAST POCKET') : W.out ? 'E: PUT THE MONEY ON THE BAR' : 'U: YOUR WALLET'), 5);
}
const gest = (k, dur, p) => { if (SV.bt) SV.bt.gest = { k, t: 0, dur, p }; };
const free = d => d.folk?.role === 'bartender' && d.alive && d.state === 'stand' && d.folk.state === 'calm' && !d.folk.fighting && !d.heldBy;
function makeTick(dt) {
  SV.clock += dt; const h = C.headPos(), at = D.conf()?.bars && atBar(h, 1.15);
  if (at) { SV.off = 0; if (!SV.at || SV.at.b !== at.b) { if (SV.at) release(); SV.hello = 0; cardT = null; } SV.at = at; } else if (SV.at && (SV.off += dt) > (SV.order ? (SV.order.state === 'pay' ? 8 : 40) : 1.6)) { release(); SV.at = null; }
  if (SV.bt && !free(SV.bt)) { const b = SV.bt; release(); if (b.alive) b.gest = null; }
  if (SV.at && !SV.bt) { let b = null, bd = 9; for (const d of C.dummies()) if (free(d) && Math.abs((d.base ?? 0) - SV.at.b.floor) < 0.5 && !d.folk.pour) { const dd = Math.hypot(d.root.x - h.x, d.root.z - h.z); if (dd < bd) { bd = dd; b = d; } } if (b) { SV.bt = b; b.folk.srv = { t: 0 }; if (b.asleep) C.wake(b); } }
  const A = SV.at, cf = D.conf(); card.visible = !!A; lit.visible = false; dot.visible = false; if (!A) { SV.sel = -1; return; }
  // the card: it's slid along to wherever you're standing
  if (cardT == null || !SV.off && Math.abs(A.t - cardA) > 0.35) { cardA = A.t; cardT = cardS = clearAt(A.b, -A.hd + 0.30, clamp(A.t + side(A) * 0.30, -A.hl + 0.15, A.hl - 0.15), 0.11).t; } const ct = cardX = cardX == null || Math.abs(cardX - cardS) > 2 ? cardS : lerp(cardX, cardS, Math.min(1, dt * 5));
  spot(A.b, -A.hd + 0.30, ct, card.position); card.rotation.y = A.b.face + PI + side(A) * 0.25;
  // what you're pointing at
  let m = null, who = null; for (const q of C.hands()) { if (q.ctrl && (!q.active || q.held && q.held.type !== 'glass')) continue; const o = q.ctrl ? q.pos : h, d = q.ctrl ? rd.set(0, 0, -1).applyQuaternion(q.quat) : C.look(rd); const r = menuRay(o, d); if (r) { m = r; who = q; break; } }
  const sel = m?.i ?? -1; if (sel !== SV.sel) { SV.sel = sel; if (sel >= 0 && who?.ctrl) C.pulse(who, 0.1, 10); }
  if (m) { if (who.ctrl) { dot.visible = true; dot.position.copy(m.p); dot.scale.setScalar(m.board ? 4 : 1); if (who.trigger && !SV.trig && m.i >= 0) choose(m.i); }
    if (m.board && m.i >= 0) { const b = m.board, r = m.r, uc = (r[0] + r[2]) / 2 - 0.5, vc = 0.5 - (r[1] + r[3]) / 2; lit.visible = true; lit.position.set(b.at[0] + Math.sin(b.face) * 0.012 + Math.cos(b.face) * uc * b.w, b.at[1] + vc * b.h, b.at[2] + Math.cos(b.face) * 0.012 - Math.sin(b.face) * uc * b.w); lit.rotation.y = b.face; lit.scale.set((r[2] - r[0]) * b.w, (r[3] - r[1]) * b.h, 1); } }
  SV.trig = false; for (const q of C.hands()) if (q.ctrl && q.trigger) SV.trig = true;
  drawCard();
  if (!SV.hello && SV.bt) { SV.hello = 1; if (!C.inVR()) C.hint('LOOK AT THE MENU AND CLICK WHAT YOU WANT', 4); else C.note('POINT AT THE MENU, TRIGGER TO ORDER', 3.5); }
  serveTick(dt, A);
}
let cardT = null, cardS = 0, cardA = 0, cardX = null;
const side = () => -1;
const near = () => SV.bt && SV.at && Math.abs(btT() - clamp(SV.at.t, -SV.at.hl + 0.4, SV.at.hl - 0.4)) < 0.45;
const btT = () => { const g = geomOf(SV.at.b), r = SV.bt.root; return (r.x - g.c.x) * g.u.x + (r.z - g.c.z) * g.u.z; };
const onBar = (n, A) => { if (n.mode !== 'lie' || !n.mine || Math.abs(n.pos.y - A.b.top) > 0.06) return false; const g = geomOf(A.b), s = (n.pos.x - g.c.x) * g.n.x + (n.pos.z - g.c.z) * g.n.z; return Math.abs(s) < g.hd + 0.05; };
function fly(n, to, dur, then) { n.from = n.pos.clone(); n.to = to; n.mode = 'fly'; n.t = 0; n.dur = dur; n.then = then; n.lay = false; }
function serveTick(dt, A) {
  const b = SV.bt, o = SV.order; if (!b) return; SV.A = A;
  if (SV.free > 0 && (SV.free -= dt) <= 0) { SV.order = { kind: 'water', price: 0, state: 'pay', t: 0, last: SV.clock - 9, nag: 0, gift: true }; return; }
  if (!o) { empties(dt, A); return; } o.t += dt;
  if (o.state === 'pay') {
    let sum = 0; if (!o.gift) for (const n of notes) if (onBar(n, A) || n.paid) sum += n.v; o.sum = sum;
    if (sum >= o.price && SV.clock - o.last > 0.9 && near()) {
      o.change = sum - o.price; let i = 0; const got = o.gift ? [] : notes.filter(n => onBar(n, A) || n.paid); const p = got[0]?.pos.clone(); if (p) gest('reach', 1.1, p);
      for (const n of got) { n.paid = true; n.mine = false; n.bt = true; const late = 0.45 + i++ * 0.06; n.wait = late; }
      o.state = 'take'; o.t = 0; if (o.price) C.hint(o.change ? `$${sum} FOR $${o.price}: YOUR CHANGE IS COMING` : 'EXACT MONEY. THANK YOU', 2.5);
    } else if (SV.clock - o.last > (sum ? 3.5 : 9) && SV.clock - o.nag > 8 && near()) { o.nag = SV.clock; gest(sum ? 'no' : 'ask', 1.8, spot(A.b, -A.hd + 0.3, A.t, new V3())); C.hint(sum ? `$${o.price - sum} MORE, THEY'RE WAITING` : `THEY'RE WAITING FOR $${o.price}`, 2.5); if (++o.nags > 5 || o.t > 70) { SV.order = null; C.hint('THEY GAVE UP ON YOUR ORDER', 2.5); } }
    o.nags ??= 0;
  } else if (o.state === 'take') {
    if (o.t > 1.15) { o.state = 'make'; o.t = 0; if (o.price) C.sound('till', b.p.chest.pos, 0.8); const g = D.give(b, o.kind, 0.015); if (!g) { SV.order = null; return; } g.foam *= 0.2; b.cup.next = 99; b.gest = { k: 'bottle', t: 0, dur: 9 }; }
  } else if (o.state === 'make') {
    const g = b.cup?.g, w = DRINK[o.kind]; if (!g) { SV.order = null; return; }
    if (o.t > 0.9 && g.fill < 0.9) { g.fill = Math.min(0.9, g.fill + dt * 0.27 * (g.type === 'shot' ? 2 : 1)); g.foam = (w.foam ?? 0) * ss(0.02, 0.9, g.fill); g.rip = Math.max(g.rip, 0.0016); const p = bottleLip(b, t1); if (p) { o.pd = (o.pd ?? 0) - dt; if (o.pd <= 0) { o.pd = 0.02; const L = t2.set(g.pos.x, g.pos.y + LQ.GLASS[g.type].h * 0.5, g.pos.z), T = 0.16, d = LQ.addDrop(p.x, p.y, p.z, (L.x - p.x) / T, (L.y - p.y) / T + 4.9 * T, (L.z - p.z) / T, 0.0028, g.col, g.alpha, 0.01, 3); d.gid = g.id; if (o.ld?.on) d.to = o.ld; o.ld = d; } } if ((o.ps = (o.ps ?? 0) - dt) <= 0) { o.ps = 0.2; C.sound('pour', g.pos, 0.6); } }
    if (g.fill >= 0.9) { o.state = 'serve'; o.t = 0; b.gest = null; }
  } else if (o.state === 'serve') {
    const c = b.cup; if (!c) { SV.order = null; return; }
    const st = btT(); c.to = spot(A.b, A.hd - 0.19, st - 0.05, c.to ?? new V3()); c.to.y = A.b.top + 0.001;
    if (o.t > 0.95 && near()) { const g = c.g; D.drop(b, 'put'); g.mode = 'rest'; g.keep = true; g.mine = true; LQ.upright(g); g.pos.y = A.b.top + 0.0005; C.sound('put', g.pos, 0.9); o.g = g; o.g0 = g.pos.clone(); o.g1 = clearAt(A.b, -A.hd + 0.19, A.t + 0.10, 0.05); o.g1.y = g.pos.y; o.state = 'slide'; o.t = 0; gest('reach', 0.7, g.pos.clone().setY(g.pos.y + 0.05)); }
  } else if (o.state === 'slide') {
    const g = o.g, k = ss(0, 0.95, o.t); if (g.mode === 'rest' && !g.gone) { g.pos.lerpVectors(o.g0, o.g1, k); g.awake = true; }
    if (o.t > 1.1) { o.state = 'change'; o.t = 0; if (!o.change) done(o); else { const p = o.cp = clearAt(A.b, -A.hd + 0.17, A.t - 0.08, 0.09); gest('reach', 1.0, p); } }
  } else if (o.state === 'change') {
    if (o.t > 0.45) { let left = o.change, i = 0; for (const v of [20, 10, 5, 1]) while (left >= v) { left -= v; const n = makeNote(v, b.p.rHand.pos), to = spot(A.b, -A.hd + 0.15 + (i % 2) * 0.03, o.cp.t - i * 0.022, new V3()); to.y = A.b.top + 0.002 + i * 0.0006; n.yaw = A.b.face + PI + (Math.random() - 0.5) * 0.4; n.change = true; fly(n, to, 0.3 + i * 0.05); n.lay = true; i++; } C.sound('paper', b.p.rHand.pos, 0.8); C.hint(`$${o.change} CHANGE` + (C.inVR() ? '' : ': E PICKS IT UP'), 3); done(o); }
  }
}
function done(o) { SV.order = null; D.bought?.(o); if (!C.inVR() && !o.change) C.hint('E: PICK UP YOUR DRINK', 2.5); }
// an empty one you've brought back
function empties(dt, A) {
  const b = SV.bt; if ((SV.et = (SV.et ?? 0) - dt) > 0 || !near() || b.gest || b.cup) return; SV.et = 0.5; const g0 = geomOf(A.b);
  for (const g of LQ.glasses) if (g.mode === 'rest' && g.fill < 0.06 && Math.abs(g.pos.y - A.b.top) < 0.03) { const dx = g.pos.x - g0.c.x, dz = g.pos.z - g0.c.z; if (Math.abs(dx * g0.n.x + dz * g0.n.z) > g0.hd || Math.abs(dx * g0.u.x + dz * g0.u.z - A.t) > 0.9) continue;
    if (g.owner) continue; const p = g.pos.clone(), mine = g.mine; gest('reach', 1.0, p.clone().setY(p.y + 0.06)); SV.et = 1.6; g.mode = 'taken'; C.later(0.55, () => { C.sound('clink', p, 0.6); LQ.removeGlass(g); if (mine && b === SV.bt) { const n = makeNote(1, b.p.rHand.pos); const to = p.clone(); to.y = A.b.top + 0.002; n.change = true; n.yaw = A.b.face + PI; fly(n, to, 0.4); n.lay = true; C.hint('$1 BACK FOR THE GLASS', 2.2); } }); return; }
}
// the bartender who's looking after you. true: that's what they're doing
export function mind(d, f, me, dt) {
  if (!f.srv || SV.bt !== d || !SV.at) { if (f.srv) f.srv = null; return false; }
  const A = SV.at, g = geomOf(A.b), want = clamp(A.t, -A.hl + 0.4, A.hl - 0.4), o = SV.order, busy = o && (o.state === 'make' || o.state === 'take'); d.hold = true; d.seated = false;
  // along behind the bar; if something's in the way (a fridge, a step), back into the aisle and round it
  const S = f.srv, al = (me.x - g.c.x) * g.u.x + (me.z - g.c.z) * g.u.z, off = want - al; if (S.wide && Math.abs(off) < 0.2) S.wide = false;
  if (S.wide) spot(A.b, A.hd + 0.78, Math.abs((me.x - g.c.x) * g.n.x + (me.z - g.c.z) * g.n.z) < A.hd + 0.62 ? al : want, t1); else spot(A.b, A.hd + 0.30, want, t1);
  if ((S.ct = (S.ct ?? 0) + dt) > 0.5) { const gone2 = Math.hypot(me.x - (S.lx ?? 1e3), me.z - (S.lz ?? 1e3)); if (S.going && gone2 < 0.05) { if (Math.abs(off) < 0.42) S.ok = want; else S.wide = !S.wide; } S.ct = 0; S.lx = me.x; S.lz = me.z; }
  if (S.ok != null && Math.abs(S.ok - want) < 0.1) t1.set(me.x, 0, me.z); else S.ok = null;   // (as near as they can get)
  const dx = t1.x - me.x, dz = t1.z - me.z; if (Math.hypot(dx, dz) > 0.13 && !(busy && Math.hypot(dx, dz) < 0.6)) { (f.srv.g ??= { x: 0, z: 0 }).x = t1.x; f.srv.g.z = t1.z; d.goal = f.srv.g; S.going = true; d.goalSpeed = Math.hypot(dx, dz) > 1 ? 0.95 : 0.5; } else { d.goal = null; S.going = false; }
  const h = C.headPos(); d.faceYaw = Math.atan2(h.x - me.x, h.z - me.z); if (d.goal && Math.hypot(dx, dz) > 1.2) d.faceYaw = Math.atan2(dx, dz);
  d.pose = null; return true;
}

// ---------------------------------------------------------------- the bottle they pour from
let bottle = null; const bq = new Q();
function buildBottle() { const P = [[0, 0], [0.034, 0], [0.037, 0.006], [0.037, 0.17], [0.032, 0.195], [0.0145, 0.225], [0.0135, 0.285], [0.016, 0.287], [0.016, 0.297], [0.010, 0.298], [0.010, 0.28]].map(p => new THREE.Vector2(...p)); bottle = new THREE.Group(); const m = new THREE.Mesh(new THREE.LatheGeometry(P, 16), new THREE.MeshStandardMaterial({ color: 0x16301c, roughness: 0.14, metalness: 0.1 })); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0376, 0.0376, 0.075, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0xe8dfc8 })); l.position.y = 0.095; bottle.add(m, l); bottle.visible = false; C.scene.add(bottle); }
function bottleLip(d, out) { return bottle.visible ? out.set(0, 0.297, 0).applyQuaternion(bottle.quaternion).add(bottle.position) : null; }
function bottleTick() {
  const b = SV.bt; if (!b || b.gest?.k !== 'bottle' || !b.cup) { bottle.visible = false; return; }
  const g = b.cup.g, t = b.gest.t, over = ss(0.5, 0.95, t), h = b.p.lHand.pos, lip = t1.set(g.pos.x, g.pos.y + LQ.GLASS[g.type].h + 0.045, g.pos.z); t2.subVectors(lip, h).normalize().lerp(UP, 1 - over).normalize();
  bottle.visible = true; bottle.quaternion.setFromUnitVectors(UP, t2); bottle.position.copy(h).addScaledVector(t2, -0.11 + (h.distanceTo(lip) < 0.4 ? clamp(h.distanceTo(lip) - 0.19, -0.05, 0.08) : 0)); 
}
// where their left hand goes to pour into the glass in the right one (world)
export function pourHand(d, out) { const g = d.cup?.g; if (!g) return null; const c = Math.cos(d.yaw), s = Math.sin(d.yaw), t = d.gest?.t ?? 0, over = ss(0.5, 0.95, t), T = LQ.GLASS[g.type]; return out.set(g.pos.x - c * (0.20 - 0.02 * over), g.pos.y + T.h + 0.02 + 0.10 * over, g.pos.z + s * (0.20 - 0.02 * over)); }

// ---------------------------------------------------------------- every frame
export function init(ctx, dr) { C = ctx; D = dr; load(); }
let built = false;
function build() { built = true; buildNotes(); buildWallet(); buildCard(); buildBottle(); }
export function tick(dt) {
  if (!on()) { if (built) { nMesh.visible = card.visible = lit.visible = dot.visible = bottle.visible = false; } return; }
  if (!built) build(); nMesh.visible = true; if (placed !== D.conf()) scatter();
  makeTick(dt); bottleTick(); drawN = 0;
  // the wallet
  if (W.out) {
    W.out.k = Math.min(1, W.out.k + dt * 4); W.open += (W.want - W.open) * Math.min(1, dt * 9);
    if (W.out.fall) { const o = W.out; o.t += dt; o.vy -= 9.8 * dt; wal.position.y = Math.max(o.top + 0.012, wal.position.y + o.vy * dt); if (wal.position.y <= o.top + 0.013) { if (o.vy < -0.5) C.sound('put', wal.position, 0.5); o.vy = 0; q1.setFromEuler(E1.set(-PI / 2, 0, 0)); wal.quaternion.slerp(q1, Math.min(1, dt * 12)); }
      const h = C.hands().find(q => q.ctrl && !q.held && q.gripV > 0.6 && q.pos.distanceTo(wal.position) < 0.14); if (h) { W.out = { h, k: 1 }; h.held = { type: 'wallet' }; } else if (o.t > 5) { W.out = null; wal.visible = false; C.hint('YOUR WALLET IS BACK IN YOUR POCKET', 2); } }
    else if (!W.out.h) {   // a flat screen: held up on the left in a hand of its own
      const g = LG.glove ??= C.spareHand('left'); g.visible = true; C.camQuat(q2); const k = ss(0, 1, W.out.k), P = LGH; P.pos.set(-0.145, -0.30 - 0.2 * (1 - k) + 0.055, -0.40).applyQuaternion(q2).add(C.headPos());
      q1.setFromRotationMatrix(m1.makeBasis(t1.set(0, 0, 1), t2.set(0, 1, 0), t3.set(-1, 0, 0))); P.quat.copy(q2).multiply(bq.setFromEuler(E1.set(-0.25, 0.22, 0.06))).multiply(q1); g.position.copy(P.pos); g.quaternion.copy(P.quat); g.userData.pose(0.42, 0.42, 1, 0.75); inHand(P.pos, P.quat, 1, dt);
    }
    if (W.out) { const a = (1 - W.open) * PI / 2 * 0.985; leafL.rotation.y = a; leafR.rotation.y = -a; wal.updateMatrixWorld(true);
      if (W.open > 0.35) VALS.forEach((v, i) => { const n = Math.min(3, W.n[v]); for (let k = 0; k < n; k++) { fanAt(i, t1, q1); t1.z -= k * 0.0005; t1.y += k * 0.0022 - (1 - W.open) * 0.05; t1.x += k * 0.0012; put(v, wal.localToWorld(t1), q2.copy(wal.quaternion).multiply(q1), 0.2); } }); }
  }
  // the notes that are out
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i]; if (!n) continue;
    if (n.wait != null && (n.wait -= dt) <= 0) { n.wait = null; const b = SV.bt; if (b) { n.paid = false; fly(n, b.p.rHand.pos, 0.22, () => gone(n)); } else gone(n); }
    if (n.mode === 'fly') { n.t += dt; const k = ss(0, 1, n.t / n.dur); n.pos.lerpVectors(n.from, n.to, k); n.pos.y += Math.sin(k * PI) * 0.05; if (n.lay) { flat(n); n.bend = lerp(2, 0.6, k); } if (n.t >= n.dur) { if (n.then) { n.then(); continue; } n.mode = 'lie'; n.pos.copy(n.to); } }
    else if (n.mode === 'fall') { n.t += dt; n.vel.multiplyScalar(Math.exp(-dt * 2.2)); n.vel.y = Math.max(-0.9, n.vel.y - 6 * dt); const a = n.t * 5 + n.ph; n.pos.addScaledVector(n.vel, dt); n.pos.x += Math.sin(a) * 0.35 * dt; n.pos.z += Math.cos(a * 0.8) * 0.35 * dt; n.quat.setFromEuler(E1.set(-PI / 2 + Math.sin(a) * 0.5, Math.cos(a * 0.8) * 0.5, n.yaw + n.t * 1.2)); if ((n.fc = (n.fc ?? 0) - 1) <= 0) { n.fc = 6; n.floor = LQ.under(n.pos, 0.05); } if (n.pos.y <= n.floor + 0.004) { n.pos.y = n.floor + 0.004; n.mode = 'lie'; flat(n); } }
    if (n.hand && SV.bt) { n.pos.copy(SV.bt.p.rHand.pos); }
    put(n.v, n.pos, n.quat, n.bend);
  }
  nMesh.count = drawN; if (drawN) { nMesh.instanceMatrix.needsUpdate = nUV.needsUpdate = nBend.needsUpdate = true; }
}
const LGH = { pos: new V3(), quat: new Q() };
export const _d = { spot, atBar, choose, get wal() { return wal; }, get card() { return card; }, gest, pull, fly };
