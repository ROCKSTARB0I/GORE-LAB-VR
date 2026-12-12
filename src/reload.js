// Reloading your guns. Each gun holds so many rounds; when it's dry the trigger just clicks.
//  - Magazine guns (pistols, SMG, rifles, the sniper): the magazine drops out and falls, and a
//    fresh one comes up into your free hand. Bring it to the bottom of the gun and it slides in
//    and locks, and the slide runs forward. Hand busy (or on a flat screen): it's done for you,
//    the new magazine rising into the gun on its own.
//  - Revolvers swing open, the empties fall out, a speed loader goes in and it snaps shut.
//  - Shotguns and the lever gun load a round at a time (fire and it stops loading).
//  - Rockets, bolts and the minigun's belt: one long reload.
// Settings can turn the whole thing off (infinite ammo).
let C = null;   // { THREE, scene, sfx, hands, inVR, pulse, S }
const KIND = {
  pistol: ['mag', 15, 1.2], service: ['mag', 17, 1.2], compact: ['mag', 10, 1.1], handcannon: ['mag', 7, 1.5], mpistol: ['mag', 20, 1.3],
  smg: ['mag', 30, 1.6], rifle: ['mag', 30, 1.9], bullpup: ['mag', 30, 2.0], sniper: ['mag', 5, 2.0],
  revolver: ['cyl', 6, 2.0], snub: ['cyl', 5, 1.8], hunter: ['cyl', 6, 2.2],
  shotgun: ['shell', 7, 0.42], lever: ['shell', 8, 0.42], launcher: ['shell', 6, 0.55], sawnoff: ['break', 2, 1.5],
  rocket: ['single', 1, 2.3], crossbow: ['single', 1, 1.5], minigun: ['box', 200, 3.2], taser: ['cart', 1, 1.1],
};
export const reloadable = t => !!t && !!KIND[t.kind] && !t.def?.melee;
const on = () => C && C.S.reload !== false;
let V3, Q, tmpV, tmpV2, tmpQ, tmpQ2, EUL, magTopL = new Map();
const falling = [];   // dropped magazines and empty brass
export function init(ctx) {
  C = ctx; const { THREE } = C;
  V3 = THREE.Vector3; Q = THREE.Quaternion; tmpV = new V3(); tmpV2 = new V3(); tmpQ = new Q(); tmpQ2 = new Q(); EUL = new THREE.Euler();
}
function info(t) {
  if (!t.rl) {
    const k = KIND[t.kind];
    t.rl = { type: k[0], cap: k[1], time: k[2], st: null, t: 0, chambered: true };
    t.ammo ??= k[1];
  }
  return t.rl;
}
// the magazine's top (in the gun's space): what goes up into the gun first
function magTop(t) {
  const m = t.mesh.userData.mag; if (!m) return null;
  let p = magTopL.get(t.kind);
  if (!p) {   // (its pieces are already in the gun's own space)
    const b = new C.THREE.Box3();
    for (const o of m.children) { o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox); }
    p = new V3((b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2); magTopL.set(t.kind, p);
  }
  return p;
}
// a copy of the magazine, out in the world
function magCopy(t) { const c = t.mesh.userData.mag.clone(); c.visible = true; c.position.set(0, 0, 0); c.quaternion.identity(); C.scene.add(c); return c; }
const otherHand = h => C.inVR() ? C.hands().find(o => o !== h) : null;
const handFree = o => o && o.active !== false && !o.held && !o.grabbing;

// ---- the trigger: true if it fires (and a round is used)
export function canFire(h, t) {
  if (!on() || !reloadable(t)) return true;
  const r = info(t);
  if (r.st && r.type === 'shell' && t.ammo > 0) { r.st = null; }   // shells: firing stops the loading
  else if (r.st) { dry(h, t); return false; }
  if (t.ammo <= 0) { dry(h, t); if (!C.inVR() && !h.wasTrigger) start(h, t); return false; }
  t.ammo--;
  if (t.ammo === 0 && r.type === 'mag' && C.inVR() && handFree(otherHand(h))) start(h, t);   // locked open: the empty drops and a fresh one's in your other hand
  return true;
}
function dry(h, t) { if (!h.wasTrigger || t.def.auto) { if ((t.dryT ?? 0) <= 0) { C.sfx.dry(); C.pulse(h, 0.15, 15); t.dryT = 0.25; } } }
// ---- the reload button
export function wants(h) { const t = h.held?.type === 'tool' ? h.held.tool : null; return on() && reloadable(t); }
export function press(h) {
  const t = h.held?.tool; if (!wants(h)) return false;
  const r = info(t);
  if (r.st) return true;
  if (t.ammo >= r.cap + (r.type === 'mag' ? 1 : 0)) { C.sfx.dry(); return true; }   // full already
  start(h, t); return true;
}
function start(h, t) {
  const r = info(t);
  if (r.st) return;
  r.h = h; r.t = 0; r.chambered = t.ammo > 0;
  if (r.type === 'mag') {
    r.st = 'out'; C.sfx.magOut(); C.pulse(h, 0.4, 30);
    // the old one slides out and falls
    const m = t.mesh.userData.mag;
    if (m) { m.visible = false; const c = magCopy(t); t.mesh.updateMatrixWorld(true); c.matrix.copy(m.matrixWorld); c.matrix.decompose(c.position, c.quaternion, c.scale); tmpV.set(0, -1, 0).applyQuaternion(c.quaternion); falling.push({ o: c, v: tmpV.clone().multiplyScalar(1.2), w: new V3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6), life: 20, slide: 0.06, dir: tmpV.clone() }); }
    t.ammo = r.chambered ? 1 : 0;
  } else if (r.type === 'cyl' || r.type === 'break') { r.st = 'open'; C.sfx.cylOpen(); casings(t, r.type === 'cyl' ? r.cap - t.ammo : 2); t.ammo = 0; }
  else if (r.type === 'shell') { r.st = 'shell'; }
  else if (r.type === 'cart') {
    r.st = 'long'; C.sfx.magOut(); C.onEject?.(t);
    const m = t.mesh.userData.mag;
    if (m && m.visible) { m.visible = false; const c = magCopy(t); t.mesh.updateMatrixWorld(true); c.matrix.copy(m.matrixWorld); c.matrix.decompose(c.position, c.quaternion, c.scale); tmpV.set(0, 0, -1).applyQuaternion(c.quaternion); falling.push({ o: c, v: tmpV.clone().multiplyScalar(1.4).add(new V3(0, 0.6, 0)), w: new V3(4, (Math.random() - 0.5) * 4, 0), life: 20 }); }
    t.ammo = 0;
  }
  else { r.st = 'long'; C.sfx.magOut(); }
}
function casings(t, n) {
  C.sfx.casings(n);
  const geo = casings.geo ??= new C.THREE.CylinderGeometry(0.0048, 0.0048, 0.03, 8), mat = casings.mat ??= new C.THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 0.8, roughness: 0.35 });
  t.mesh.updateMatrixWorld(true);
  for (let i = 0; i < Math.min(n, 8); i++) {
    const c = new C.THREE.Mesh(geo, mat); c.position.set((Math.random() - 0.5) * 0.02, 0.035, -0.04).applyMatrix4(t.mesh.matrixWorld); C.scene.add(c);
    falling.push({ o: c, v: new V3((Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6), w: new V3(Math.random() * 20, Math.random() * 20, 0), life: 12, small: true });
  }
}
// a fresh magazine: in your other hand (to put in yourself), or coming up into the gun by itself
function freshMag(r, t) {
  const c = magCopy(t); r.fresh = c;
  const o = otherHand(r.h);
  r.byHand = handFree(o) ? o : null; r.k = 0;
  if (r.byHand) C.pulse(o, 0.5, 40);
}
// ---- every frame, after the hands have moved
export function tick(dt) {
  if (!C) return;
  for (let i = falling.length - 1; i >= 0; i--) {   // things falling: a little bounce, then they lie there
    const f = falling[i], o = f.o;
    if (f.slide > 0) { const s = Math.min(f.slide, dt * 0.5); f.slide -= s; o.position.addScaledVector(f.dir, s); if (f.slide > 0) continue; }
    f.v.y -= 9.8 * dt; o.position.addScaledVector(f.v, dt);
    tmpQ.setFromEuler(EUL.set(f.w.x * dt, f.w.y * dt, f.w.z * dt)); o.quaternion.multiply(tmpQ);
    const fl = C.floorAt?.(o.position) ?? 0;
    if (o.position.y < fl + 0.015) { o.position.y = fl + 0.015; if (Math.abs(f.v.y) > 0.6) { f.v.y *= -0.3; f.v.x *= 0.5; f.v.z *= 0.5; f.w.multiplyScalar(0.4); if (f.small) C.sfx.casings?.(0); } else { f.v.set(0, 0, 0); f.w.set(0, 0, 0); } }
    if ((f.life -= dt) <= 0 || falling.length > 40 && i === 0) { o.removeFromParent(); falling.splice(i, 1); }
  }
  for (const h of C.hands()) h.magHeld = false;
  for (const h of C.hands()) {
    const t = h.held?.type === 'tool' ? h.held.tool : null;
    if (t) { t.dryT = (t.dryT ?? 0) - dt; if (reloadable(t)) { info(t); drawCount(h, t); } } else hideCount(h);
    if (!t || !t.rl?.st || t.rl.h !== h) continue;
    step(h, t, t.rl, dt);
  }
}
const ease = k => k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
function step(h, t, r, dt) {
  r.t += dt;
  const m = t.mesh.userData.mag;
  switch (r.st) {
    case 'out':   // the empty's gone: get a fresh one
      if (r.t > 0.22) { r.st = 'in'; r.t = 0; if (m) freshMag(r, t); else r.k = 0; }
      break;
    case 'in': {
      if (!m) { if (r.t > r.time - 0.4) seat(h, t, r); break; }
      t.mesh.updateMatrixWorld(true);
      const top = magTop(t);
      const o = r.byHand;
      if (o && (o.held || o.active === false)) { r.byHand = null; r.t = 0.25; }   // grabbed something else: it'll go in by itself
      if (r.byHand) {
        o.magHeld = true;   // (its fingers close round it)
        // in the hand, pointing the way your hand points, its top just past your fingers
        tmpQ.setFromAxisAngle(tmpV2.set(1, 0, 0), -Math.PI / 2 + 0.25); tmpQ2.copy(o.quat).multiply(tmpQ);
        r.fresh.quaternion.copy(tmpQ2);
        const topW = tmpV.set(0, 0, -1).applyQuaternion(o.quat).multiplyScalar(0.06).add(o.pos);
        r.fresh.position.copy(topW).sub(tmpV2.copy(top).applyQuaternion(tmpQ2));
        // close enough to the gun: it lines up and slides home
        const wellW = tmpV2.copy(top).applyMatrix4(t.mesh.matrixWorld);
        if (topW.distanceTo(wellW) < 0.075) { r.st = 'seat'; r.t = 0; r.from = r.fresh.position.clone(); r.fromQ = r.fresh.quaternion.clone(); C.pulse(o, 0.3, 20); }
        if (r.t > 12) { r.byHand = null; r.t = 0.3; }   // left it too long: done for you
      } else {
        // by itself: rises up from below the gun into the well
        const k = ease(Math.min(1, Math.max(0, (r.t - 0.25) / 0.45)));
        t.mesh.getWorldQuaternion(r.fresh.quaternion);
        tmpV2.set(0, -1, 0).applyQuaternion(r.fresh.quaternion);
        t.mesh.getWorldPosition(r.fresh.position).addScaledVector(tmpV2, (1 - k) * 0.16);
        r.fresh.visible = r.t > 0.25;
        if (k >= 1) seat(h, t, r);
      }
      break;
    }
    case 'seat': {   // sliding home: a tenth of a second
      const k = ease(Math.min(1, r.t / 0.1));
      t.mesh.updateMatrixWorld(true);
      t.mesh.getWorldQuaternion(tmpQ); t.mesh.getWorldPosition(tmpV);
      r.fresh.position.lerpVectors(r.from, tmpV, k); r.fresh.quaternion.slerpQuaternions(r.fromQ, tmpQ, k);
      if (k >= 1) seat(h, t, r);
      break;
    }
    case 'rack': if (r.t > 0.16) { r.st = null; } break;
    case 'open':   // revolver / break-open: empties out, fresh rounds in, shut
      if (r.t > r.time * 0.55 && !r.loaded) { r.loaded = true; C.sfx.shellIn(); C.sfx.shellIn(); }
      if (r.t >= r.time) { r.loaded = false; t.ammo = r.cap; r.st = null; C.sfx.cylClose(); C.pulse(h, 0.4, 25); }
      break;
    case 'shell':   // a round at a time
      if (r.t >= r.time) { r.t = 0; t.ammo++; C.sfx.shellIn(); C.pulse(h, 0.2, 15); if (t.ammo >= r.cap) { r.st = null; C.sfx.pump(); } }
      break;
    case 'long':
      if (r.t >= r.time) { t.ammo = r.cap; r.st = null; C.sfx.magIn(); if (r.type !== 'cart') C.sfx.rack(); if (t.mesh.userData.mag) t.mesh.userData.mag.visible = true; }
      break;
  }
}
// in and locked; if it was run dry, the slide goes forward too
function seat(h, t, r) {
  const m = t.mesh.userData.mag;
  if (r.fresh) { r.fresh.removeFromParent(); r.fresh = null; }
  if (m) m.visible = true;
  r.byHand = null;
  C.sfx.magIn(); C.pulse(h, 0.6, 30);
  t.ammo = r.cap + (r.chambered ? 1 : 0);
  if (!r.chambered) { r.st = 'rack'; r.t = 0; setTimeout(() => C.sfx.rack(), 120); } else r.st = null;
}
// let go of the gun mid-reload: the fresh magazine goes back on your belt, the gun stays as it is
export function dropped(t) {
  const r = t?.rl; if (!r?.st) return;
  if (r.fresh) { r.fresh.removeFromParent(); r.fresh = null; }
  if (r.st === 'seat' || r.st === 'in') { r.st = null; }
  else if (r.st === 'shell' || r.st === 'open' || r.st === 'long') r.st = null;
  else r.st = null;
}
// ---- how many are left: a little readout on the back of the gun
const counts = new Map();
function countFor(h) {
  let c = counts.get(h);
  if (!c) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    const tex = new C.THREE.CanvasTexture(cv); tex.colorSpace = C.THREE.SRGBColorSpace;
    const mesh = new C.THREE.Mesh(new C.THREE.PlaneGeometry(0.044, 0.022), new C.THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.renderOrder = 5; C.scene.add(mesh);
    c = { cv, tex, mesh, key: '' }; counts.set(h, c);
  }
  return c;
}
function drawCount(h, t) {
  const c = countFor(h), r = t.rl;
  if (!on()) { c.mesh.visible = false; return; }
  c.mesh.visible = true;
  const key = r.st ? 'R' + (r.type === 'shell' ? t.ammo : '') : String(t.ammo);
  if (key !== c.key) {
    c.key = key; const g = c.cv.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.roundRect?.(14, 6, 100, 52, 12); g.fill();
    const low = t.ammo <= Math.max(1, Math.floor(r.cap / 4));
    g.fillStyle = r.st ? '#ffd24a' : low ? '#ff5040' : '#f2f2ee';
    g.font = 'bold 40px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(r.st ? (r.type === 'shell' ? t.ammo + '+' : '...') : String(t.ammo), 64, 34);
    c.tex.needsUpdate = true;
  }
  // on the back of the gun, just above it, facing you
  t.mesh.updateMatrixWorld(true);
  const mz = t.def.muzzle ?? [0, 0.04, -0.2];
  c.mesh.position.set(0, mz[1] + 0.035, 0.035).applyMatrix4(t.mesh.matrixWorld);
  t.mesh.getWorldQuaternion(c.mesh.quaternion);
}
function hideCount(h) { const c = counts.get(h); if (c) c.mesh.visible = false; }
export function clear() { for (const f of falling) f.o.removeFromParent(); falling.length = 0; }
