// The hand grenade: a modern fragmentation grenade (M67 style) built here in code.
// Olive-drab steel body with a weld seam, the fuse on top, the spoon (safety lever)
// down one side and a split pin with its pull ring through the fuse head.
// Three meshes per grenade (body, spoon, pin + ring) so the spoon and pin can come
// away on their own; when they do they become small loose props that fall and lie still.
//
// Local frame: fuse up +Y, spoon down the +Z side, pin along X with the ring on -X.
// The origin is the centre of the body.
import * as THREE from '../vendor/three.module.js';
import { toolMats } from './handtools.js?v=59';

const V3 = THREE.Vector3, Q = THREE.Quaternion;
const R = 0.032;                                     // body radius (6.4 cm across; 9 cm tall with the fuse)
export const RING_C = new V3(-0.0262, 0.0352, 0.004); // where the pull ring sits (centre of the ring)
const SPOON_C = new V3(0, 0.034, 0.02);              // roughly the middle of the spoon (its pivot as a prop)
let G = null;                                        // shared geometry + materials (built on first use)

// ------------------------------------------------------------------ geometry helpers
// merge indexed geometries that all have position / normal / uv
function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, ov * 3); nrm.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, ov * 2);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + ov;
    else for (let i = 0; i < n; i++) idx[oi++] = i + ov;
    ov += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}
const flatUV = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; };
const tri = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

// ------------------------------------------------------------------ the paint
// u runs round the body (u = 0 is the spoon side, +Z), v up it. The body's v is squeezed
// into 0.12..1; the strip below that is the fuse's plain dark paint.
const E0 = -Math.PI / 2, E1 = 1.19;                  // the body's profile: bottom pole up to the fuse well
const vOf = e => 0.12 + 0.88 * (e - E0) / (E1 - E0);
function paint() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const yOf = v => (1 - v) * H;
  // olive drab, a little darker underneath where the light doesn't reach
  const grad = g.createLinearGradient(0, yOf(1), 0, yOf(0.12));
  grad.addColorStop(0, '#59603c'); grad.addColorStop(0.55, '#4d5434'); grad.addColorStop(1, '#40462b');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // the fuse: the same paint, a shade darker and greyer
  g.fillStyle = '#3c4032'; g.fillRect(0, yOf(0.1), W, H);
  // orange-peel mottling in the paint
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W, y = rnd() * yOf(0.12), r = 0.6 + rnd() * 2.4, k = rnd() < 0.5;
    g.fillStyle = k ? `rgba(120,128,90,${0.05 + rnd() * 0.07})` : `rgba(20,24,12,${0.05 + rnd() * 0.08})`;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  // a few scuffs where the paint has worn to dark steel
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = rnd() * yOf(0.14), a = rnd() * 6.28, l = 4 + rnd() * 16;
    g.strokeStyle = `rgba(45,46,40,${0.3 + rnd() * 0.35})`; g.lineWidth = 0.6 + rnd() * 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // the weld seam round the middle: a dark line with a catch of light under it
  const ys = yOf(vOf(0));
  g.fillStyle = 'rgba(22,24,14,.85)'; g.fillRect(0, ys - 1.5, W, 3);
  g.fillStyle = 'rgba(140,146,110,.35)'; g.fillRect(0, ys + 1.5, W, 1.5);
  // a yellow band near the top (high explosive)
  const b0 = yOf(vOf(0.86)), b1 = yOf(vOf(0.98));
  g.fillStyle = '#c9a91f'; g.fillRect(0, b1, W, b0 - b1);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(80,84,50,${0.2 + rnd() * 0.5})`; g.fillRect(rnd() * W, b1 + rnd() * (b0 - b1), 1 + rnd() * 2, 1 + rnd() * 2); }
  // the stencilling, on both sides away from the spoon
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const stencil = (txt, u, e, px) => {
    g.font = `bold ${px}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    g.fillStyle = 'rgba(214,190,64,.92)';
    g.save(); g.translate(u * W, yOf(vOf(e))); g.scale(0.82, 1); g.fillText(txt, 0, 0); g.restore();
  };
  for (const u of [0.25, 0.75]) {
    stencil('GRENADE, HAND', u, 0.31, 17);
    stencil('FRAG, M67', u, 0.17, 19);
    stencil('LOT RD-117-044', u, -0.17, 13);
  }
  // paint flecked off the lettering
  for (let i = 0; i < 900; i++) { const u = rnd() < 0.5 ? 0.25 : 0.75; g.fillStyle = `rgba(70,76,46,${0.35 + rnd() * 0.5})`; g.fillRect(u * W - 110 + rnd() * 220, yOf(vOf(0.4)) + rnd() * (yOf(vOf(-0.25)) - yOf(vOf(0.4))), 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ the body and fuse
function buildBody() {
  // body: a slightly tall sphere with a hair of a ridge at the weld
  const pts = [], N = 15;
  for (let i = 0; i <= N; i++) {
    const e = E0 + (E1 - E0) * i / N, e1 = E0 + (E1 - E0) * (i + 1) / N;
    pts.push(new THREE.Vector2(Math.max(0.0001, R * Math.cos(e)), R * 1.02 * Math.sin(e)));
    if (e < 0 && e1 > 0) pts.push(new THREE.Vector2(R, -0.0007), new THREE.Vector2(R * 1.008, -0.0003), new THREE.Vector2(R * 1.008, 0.0003), new THREE.Vector2(R, 0.0007));   // the weld seam
  }
  const body = new THREE.LatheGeometry(pts, 22);
  // the v coordinate follows the elevation (so the paint lines up with the seam)
  const p = body.attributes.position, uv = body.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) / 1.02, z = p.getZ(i);
    uv.setY(i, vOf(Math.atan2(y, Math.hypot(x, z))));
  }
  // the fuse well's threaded collar and the fuse body (M213 style), plain dark paint
  const collar = flatUV(new THREE.LatheGeometry([
    new THREE.Vector2(0.0118, 0.0300), new THREE.Vector2(0.0126, 0.0306), new THREE.Vector2(0.0126, 0.0352), new THREE.Vector2(0.0112, 0.0358),
  ], 14), 0.5, 0.04);
  const fuse = flatUV(new THREE.LatheGeometry([
    new THREE.Vector2(0.0099, 0.0356), new THREE.Vector2(0.0101, 0.0490), new THREE.Vector2(0.0094, 0.0512), new THREE.Vector2(0.0060, 0.0528), new THREE.Vector2(0.0001, 0.0532),
  ], 14), 0.5, 0.04);
  // the striker hinge boss on the back of the fuse head, which the spoon hooks under
  const boss = flatUV(new THREE.CylinderGeometry(0.0026, 0.0026, 0.0118, 10).rotateZ(Math.PI / 2).translate(0, 0.0502, -0.0086), 0.5, 0.04);
  return merge([body, collar, fuse, boss]);
}

// ------------------------------------------------------------------ the spoon (safety lever)
// A pressed steel strip: over the fuse head, down the side of the fuse, then along the
// curve of the body to below the seam. Curved across its width to sit on the body.
function buildSpoon() {
  const Rs = R * 1.02 + 0.0018, path = [
    new V3(0, 0.0535, -0.0085), new V3(0, 0.0560, -0.0020), new V3(0, 0.0566, 0.0060), new V3(0, 0.0545, 0.0118),
    new V3(0, 0.0490, 0.0134), new V3(0, 0.0400, 0.0136), new V3(0, 0.0345, 0.0150),
  ];
  for (let e = 0.95; e >= -0.62; e -= 0.17) path.push(new V3(0, Rs * Math.sin(e), Rs * Math.cos(e)));
  path.push(new V3(0, (Rs + 0.0006) * Math.sin(-0.66), (Rs + 0.0006) * Math.cos(-0.66)));   // the tip lifts a hair off the body
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal'), S = 26, A = 5, TH = 0.0011;
  const X = new V3(1, 0, 0), top = [], bot = [];
  for (let i = 0; i <= S; i++) {
    const f = i / S, P = curve.getPointAt(f), T = curve.getTangentAt(f), Nn = new V3().crossVectors(T, X).normalize();
    const w = f < 0.25 ? 0.0112 : f < 0.85 ? 0.0104 + 0.0008 * Math.sin((f - 0.25) / 0.6 * Math.PI) : 0.0104 - (f - 0.85) / 0.15 * 0.0018;
    const rs = P.y > 0.033 ? 0.016 : 0.036;          // curved to the fuse, then to the body
    const rowT = [], rowB = [];
    for (let k = 0; k <= A; k++) {
      const x = (k / A - 0.5) * w, sag = x * x / (2 * rs);
      const v = P.clone().addScaledVector(X, x).addScaledVector(Nn, -sag);
      rowT.push(v); rowB.push(v.clone().addScaledVector(Nn, -TH));
    }
    top.push(rowT); bot.push(rowB);
  }
  const sheet = (rows, flip) => {
    const g = new THREE.BufferGeometry(), pos = [], idx = [], uv = [];
    for (const r of rows) for (const v of r) { pos.push(v.x, v.y, v.z); uv.push(0, 0); }
    const W = rows[0].length;
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < W - 1; k++) {
      const a = i * W + k, b = a + 1, c = a + W, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); return g;
  };
  // the two edges: each a strip of [top, bottom] pairs
  const edge = k => sheet(top.map((r, i) => [r[k], bot[i][k]]), k === 0);
  const parts = [sheet(top, false), sheet(bot, true), edge(0), edge(A)];
  // which way round the top sheet faces depends on the winding: make it face out
  const t0 = parts[0]; t0.computeVertexNormals();
  const nz = t0.attributes.normal.getY(Math.floor(A / 2)) ;   // first row, over the fuse head: should point up
  if (nz < 0) for (const g of parts) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  // the ears: two flanges either side of the fuse head that the pin goes through
  for (const s of [-1, 1]) parts.push(flatUV(new THREE.BoxGeometry(0.0012, 0.0088, 0.0118).translate(s * 0.0110, 0.0478, 0.0062), 0, 0));
  return merge(parts);
}

// ------------------------------------------------------------------ the pin and pull ring
function buildPin() {
  const parts = [], at = new V3(0, 0.0462, 0.0045), r = 0.00085;
  const rod = (a, b, rad = r, seg = 6) => {
    const d = new V3().subVectors(b, a), g = new THREE.CylinderGeometry(rad, rad, d.length(), seg, 1, true);
    g.applyQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    return g;
  };
  // the pin through the fuse, and its split end bent apart on the far side
  const eye = new V3(-0.0168, at.y, at.z), end = new V3(0.0135, at.y, at.z);
  parts.push(rod(eye, end));
  parts.push(rod(end, new V3(0.0172, at.y + 0.0026, at.z + 0.0012)), rod(end, new V3(0.0170, at.y - 0.0024, at.z - 0.0016)));
  // the eye it hangs the ring from
  const eyeT = new THREE.TorusGeometry(0.0021, 0.0007, 4, 10);
  eyeT.rotateX(Math.PI / 2); eyeT.translate(eye.x - 0.0019, eye.y, eye.z); parts.push(eyeT);
  // the ring: hanging out and down from the eye, lying back against the fuse and body
  const ring = new THREE.TorusGeometry(0.0118, 0.00115, 6, 26), d = new V3(-0.52, -0.85, 0).normalize();
  ring.applyQuaternion(new Q().setFromUnitVectors(new V3(0, 0, 1), new V3().crossVectors(d, new V3(0, 0, 1)).normalize()));
  ring.translate(RING_C.x, RING_C.y, RING_C.z); parts.push(ring);
  return merge(parts);
}

function build() {
  const env = toolMats()?.bright?.envMap ?? null;
  const body = buildBody(), spoon = buildSpoon(), pin = buildPin();
  G = {
    body, spoon, pin,
    bodyMat: new THREE.MeshStandardMaterial({ map: paint(), roughness: 0.62, metalness: 0.3, envMap: env, envMapIntensity: 0.55 }),
    // the spoon is pressed steel with a dull phosphate finish; the pin and ring are bright plated wire
    spoonMat: new THREE.MeshStandardMaterial({ color: 0x6c6f66, roughness: 0.55, metalness: 0.75, envMap: env, envMapIntensity: 0.9, side: THREE.DoubleSide }),
    steelMat: new THREE.MeshStandardMaterial({ color: 0xd6d8da, roughness: 0.26, metalness: 1, envMap: env, envMapIntensity: 1.1 }),
  };
  G.tris = { body: tri(body), spoon: tri(spoon), pin: tri(pin) };
  return G;
}
export const stats = () => { G ?? build(); return { drawCalls: 3, tris: G.tris, total: G.tris.body + G.tris.spoon + G.tris.pin }; };

// ------------------------------------------------------------------ one grenade
const UP = new V3(0, 1, 0);
// in the hand: fuse up and a little forward, out of the top of the fist, the ring toward
// your other hand. On the desktop it is tipped toward you so you can see the ring.
const HOLD_R = new Q().setFromAxisAngle(new V3(1, 0, 0), -0.5);
const HOLD_L = HOLD_R.clone().multiply(new Q().setFromAxisAngle(UP, Math.PI));
const HOLD_D = new Q().setFromAxisAngle(new V3(1, 0, 0), 0.38).multiply(new Q().setFromAxisAngle(UP, -0.35));
// armed: true for launcher rounds and enemies' grenades (no pin, spoon long gone)
export function dress(g, armed = false) {
  G ?? build();
  const m = new THREE.Group();
  g.bodyMesh = new THREE.Mesh(G.body, G.bodyMat);
  g.spoonMesh = new THREE.Mesh(G.spoon, G.spoonMat);
  g.pinMesh = new THREE.Mesh(G.pin, G.steelMat);
  m.add(g.bodyMesh, g.spoonMesh, g.pinMesh);
  g.mesh = m;
  g.pinned = !armed; g.spoonOn = !armed;
  g.spoonMesh.visible = g.pinMesh.visible = !armed;
  // lying on its side, any which way round
  g.q = new Q().setFromAxisAngle(UP, Math.random() * 6.283).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2 + 0.35)).multiply(new Q().setFromAxisAngle(UP, Math.random() * 6.283));
  g.spin = new V3(); g.lp = null; g.lv = new V3(); g.touch = 1; g.low = 1;
  if (armed) { g.touch = g.low = 0; g.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(9); }
  return m;
}
export function ringPos(g, out) { return out.copy(RING_C).applyQuaternion(g.mesh.quaternion).add(g.mesh.position); }

const v = new V3(), a = new V3(), w = new V3(), dq = new Q(), sq = new Q(), Uv = new V3(), Hv = new V3(), I = new Q();
// put the grenade's mesh where its particle is; h = the hand holding it, if any
export function pose(g, h, dt, gravity = -9.8) {
  const m = g.mesh, p = g.p.pos;
  if (h) {
    m.quaternion.copy(h.quat).multiply(!h.ctrl ? HOLD_D : h.side === 'left' ? HOLD_L : HOLD_R);
    m.position.copy(p);
    g.q.copy(m.quaternion); g.lp ??= new V3(); g.lp.copy(p); g.lv.set(0, 0, 0); g.touch = 0; g.low = 0; g.held = true;
    return;
  }
  g.held = false;
  if (!g.lp) { g.lp = p.clone(); }
  if (dt > 1e-5) {
    v.subVectors(p, g.lp).divideScalar(dt);
    if (v.lengthSq() > 900) v.set(0, 0, 0);
    // off a free-fall arc = touching something
    a.subVectors(v, g.lv).divideScalar(dt); a.y -= gravity;
    const sp = v.length(), hit = a.length() > 7 || sp < 0.08;
    g.touch += ((hit ? 1 : 0) - g.touch) * (1 - Math.exp(-dt * 10));
    if (g.touch > 0.5) {
      // rolling on whatever it's on
      w.set(v.z, 0, -v.x).divideScalar(0.038);
      g.spin.lerp(w, 1 - Math.exp(-dt * 12));
      if (sp < 0.3) {
        // coming to rest on its side, the fuse end dipping
        Uv.copy(UP).applyQuaternion(g.q); Hv.set(Uv.x, 0, Uv.z);
        if (Hv.lengthSq() < 0.0025) Hv.set(1, 0, 0);
        Hv.normalize(); Hv.y = -0.36; Hv.normalize();
        sq.setFromUnitVectors(Uv, Hv);
        g.q.premultiply(dq.copy(I).slerp(sq, 1 - Math.exp(-dt * 5)));
      }
    } else g.spin.multiplyScalar(Math.exp(-dt * 0.25));
    const ang = g.spin.length() * dt;
    if (ang > 1e-6) g.q.premultiply(dq.setFromAxisAngle(w.copy(g.spin).divideScalar(g.spin.length()), ang));
    g.q.normalize();
    g.low += ((g.touch > 0.5 && sp < 1.5 ? 1 : 0) - g.low) * (1 - Math.exp(-dt * 8));
    g.lv.copy(v); g.lp.copy(p);
  }
  // the particle is a bigger ball than the body: sit the body down on the floor
  m.position.copy(p); m.position.y -= 0.021 * g.low;
  m.quaternion.copy(g.q);
}
// let go of it: a tumble to go with the throw
export function thrown(g, vel) {
  const s = vel.length();
  g.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
  g.spin.addScaledVector(w.set(-vel.z, 0, vel.x).normalize(), 1.5).normalize().multiplyScalar(4 + Math.min(14, s * 2.2));
  g.touch = 0; g.low = 0;
}

// ------------------------------------------------------------------ the loose bits
let C = null;                                         // { world, scene, Particle, TICK, clink(pos, vol) }
export function init(ctx) { C = ctx; }
const props = [];
function prop(geo, mat, pivot, g, flat) {
  const holder = new THREE.Group(), mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(pivot).negate(); holder.add(mesh);
  holder.quaternion.copy(g.mesh.quaternion);
  holder.position.copy(pivot).applyQuaternion(g.mesh.quaternion).add(g.mesh.position);
  const b = { mesh: holder, flat, t: 0, spin: new V3(), lp: holder.position.clone(), lv: new V3(), held: null, low: 0, clinks: 0 };
  b.p = new C.Particle(holder.position.x, holder.position.y, holder.position.z, 0.009, 1.2);
  b.p.body = b; b.p.bounce = 0.3;
  C.world.add(b.p); C.scene.add(holder);
  props.push(b);
  while (props.length > 14) removeProp(props[0]);
  return b;
}
function removeProp(b) {
  C.world.removeBody(b); b.mesh.removeFromParent();
  const i = props.indexOf(b); if (i >= 0) props.splice(i, 1);
}
export function clearProps() { for (const b of [...props]) removeProp(b); }
// the pin comes out of the grenade: returns the loose pin and ring
export function pullPin(g) {
  g.pinned = false; g.pinMesh.visible = false;
  return prop(G.pin, G.steelMat, RING_C, g, new V3(1, 0, 0));
}
// the spoon flies off (vel: the grenade's velocity)
export function flipSpoon(g, vel) {
  if (!g.spoonOn) return null;
  g.spoonOn = false; g.spoonMesh.visible = false;
  const b = prop(G.spoon, G.spoonMat, SPOON_C, g, new V3(0, 0, 1));
  const out = v.set(0, 0.5, 1).applyQuaternion(g.mesh.quaternion).normalize();
  b.p.setVelocity(a.copy(vel).addScaledVector(out, 2.6).add(w.set(0, 1.2, 0)), C.world.dt);
  b.spin.set(1, 0, 0).applyQuaternion(g.mesh.quaternion).multiplyScalar(-34);
  return b;
}
// a loose bit in a hand (the pin you just pulled), and letting go of it
export function holdProp(b, h) {
  if (!b.held) { b.held = h; b.rq = h.quat.clone().invert().multiply(b.mesh.quaternion); }
  b.mesh.quaternion.copy(h.quat).multiply(b.rq);
  b.mesh.position.copy(h.pos);
  b.p.pos.copy(h.pos); b.p.prev.copy(h.pos); b.p.pinned = true;
  b.lp.copy(h.pos); b.t = 0;
}
export function dropProp(b, vel) {
  b.held = null; b.p.pinned = false;
  b.p.setVelocity(vel, C.world.dt);
  b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(10 + Math.random() * 12);
}
export function fling(b, vel) { dropProp(b, vel); }
export function updateProps(dt) {
  if (!C || dt <= 1e-5) return;
  for (let i = props.length - 1; i >= 0; i--) {
    const b = props[i];
    if (b.held) continue;
    if ((b.t += dt) > 30) { removeProp(b); continue; }
    const p = b.p.pos;
    v.subVectors(p, b.lp).divideScalar(dt);
    if (v.lengthSq() > 900) v.set(0, 0, 0);
    const jolt = a.subVectors(v, b.lv).length(), sp = v.length();
    // a light clink the first couple of times it lands
    if (jolt > 2.2 && b.t > 0.05 && b.clinks < 2) { b.clinks++; C.clink?.(p, Math.min(1, jolt / 6)); }
    if (sp < 0.35) {
      // lie flat
      b.spin.multiplyScalar(Math.exp(-dt * 10));
      Uv.copy(b.flat).applyQuaternion(b.mesh.quaternion);
      Hv.set(0, Uv.y < 0 ? -1 : 1, 0);
      sq.setFromUnitVectors(Uv, Hv);
      b.mesh.quaternion.premultiply(dq.copy(I).slerp(sq, 1 - Math.exp(-dt * 6)));
      b.low += (1 - b.low) * (1 - Math.exp(-dt * 8));
    } else { if (jolt > 2.2) b.spin.multiplyScalar(0.6); b.low *= Math.exp(-dt * 8); }
    const ang = b.spin.length() * dt;
    if (ang > 1e-6) b.mesh.quaternion.premultiply(dq.setFromAxisAngle(w.copy(b.spin).normalize(), ang));
    b.mesh.position.copy(p); b.mesh.position.y -= 0.007 * b.low;
    b.lv.copy(v); b.lp.copy(p);
  }
}
export { props };
