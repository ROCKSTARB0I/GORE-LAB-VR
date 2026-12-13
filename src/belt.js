// Your ammo belt, and the rounds you take off it (reload.js runs the reloading).
// A nylon duty belt round your waist, under your head, turned the way your body faces
// (the same place the body's own belt goes). Four pouches across the front: what's in them
// changes with the gun in your hand - magazines for that gun, shotgun shells in elastic
// loops, rifle cartridges for the lever gun, a speed loader for a revolver, loose shells in
// a dump pouch for the sawn-off, rockets in sleeves, crossbow bolts, taser cartridges,
// the minigun's ammo box. The belt never runs out.
// Also here: the models of what you hold (a magazine, shells, a speed loader...), each
// built with the end that goes in first at its origin and pointing down -Z.
import * as THREE from '../vendor/three.module.js';

const V3 = THREE.Vector3, PI = Math.PI;
let root = null, band = null, mats = null;
const looks = new Map();        // display key -> { group, grabs: [Object3D | null x4] }
let shown = null, shownKey = '';
const SLOTS = [-0.82, -0.36, 0.36, 0.82];   // where the pouches sit round the belt (0 = the buckle)
const HW = 0.163, HD = 0.128, BH = 0.048, BT = 0.005;
const STAND = 0.05, TIP = 0.55;   // pouch standoff off the belt and outward tip (radians)
const tug = [0, 0, 0, 0];

// ---- materials and textures (drawn once)
function canvasTex(w, h, draw, rep = [1, 1]) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4;
  return t;
}
function weave(g, w, h, base, lo, hi) {   // a tight nylon weave
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const k = ((x >> 1) + (y >> 1)) % 2; g.fillStyle = k ? lo : hi; g.globalAlpha = 0.35 + Math.random() * 0.2; g.fillRect(x, y, 2, 1); }
  g.globalAlpha = 1;
}
function getMats() {
  if (mats) return mats;
  const web = canvasTex(256, 64, (g, w, h) => {
    weave(g, w, h, '#2a2c27', '#1f211d', '#383b34');
    g.strokeStyle = 'rgba(70,72,64,0.9)'; g.lineWidth = 2; g.setLineDash([7, 5]);
    for (const y of [7, h - 7]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.setLineDash([]); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
  });
  const cloth = canvasTex(64, 64, (g, w, h) => weave(g, w, h, '#30322c', '#23251f', '#3e4139'), [40, 40]);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  mats = {
    web: std({ map: web, roughness: 0.95 }),
    cloth: std({ map: cloth, roughness: 0.95 }),
    strap: std({ color: 0x24261f, roughness: 0.9 }),
    hole: new THREE.MeshBasicMaterial({ color: 0x0a0b09 }),
    poly: std({ color: 0x1b1c1e, roughness: 0.55 }),
    alu: std({ color: 0x8e9196, metalness: 0.85, roughness: 0.35 }),
    elastic: std({ color: 0x151515, roughness: 0.8 }),
    hull: std({ color: 0x9a1d17, roughness: 0.5 }),
    crimp: std({ color: 0x6e140f, roughness: 0.6 }),
    brass: std({ color: 0xc9a24c, metalness: 0.85, roughness: 0.3 }),
    copper: std({ color: 0xb8703f, metalness: 0.8, roughness: 0.35 }),
    lead: std({ color: 0x7f8387, metalness: 0.4, roughness: 0.55 }),
    olive: std({ color: 0x55603d, roughness: 0.6 }),
    gold: std({ color: 0xb29a45, metalness: 0.6, roughness: 0.4 }),
  };
  return mats;
}

// ---- a kit: pieces added by material, joined into one shape each (cheap to draw)
class Kit {
  constructor() { this.parts = {}; }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(1, 1, 1)));
    (this.parts[mat] ??= []).push(g);
    return this;
  }
  addM(mat, geo, m) { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); (this.parts[mat] ??= []).push(g); return this; }
  build() {
    const M = getMats(), grp = new THREE.Group();
    for (const [mat, list] of Object.entries(this.parts)) {
      const n = list.reduce((s, g) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
      let o = 0;
      for (const g of list) {
        const c = g.attributes.position.count;
        P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
        if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
        o += c;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      g.computeBoundingSphere();
      grp.add(new THREE.Mesh(g, M[mat]));
    }
    return grp;
  }
}
const cyl = (r0, r1, h, s = 16) => new THREE.CylinderGeometry(r0, r1, h, s);
function roundRect(w, d, r) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2; r = Math.min(r, x * 0.9, y * 0.9);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
// a block with soft corners, standing up: footprint w (across) by d (out from the belt), h tall, bottom at y0
function softBox(w, d, h, r = 0.006) {
  const b = Math.min(0.0015, h * 0.2);
  const g = new THREE.ExtrudeGeometry(roundRect(w - 2 * b, d - 2 * b, r), { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, b); g.rotateX(-PI / 2);   // extruded upward, from y = 0
  return g;
}

// ---- rounds, standing on their base (y = 0) pointing up
export function shell12(k, x, y, z, rx = 0, ry = 0, rz = 0) {   // a 12-gauge shell: brass head, red hull, star crimp
  const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(1, 1, 1)), t = new THREE.Matrix4();
  const at = (yy) => t.makeTranslation(0, yy, 0).premultiply(m);
  k.addM('brass', cyl(0.0112, 0.0112, 0.0022, 18), at(0.0011)); k.addM('brass', cyl(0.0106, 0.0106, 0.0150, 18), at(0.0097));
  k.addM('hull', cyl(0.0102, 0.0102, 0.0545, 18), at(0.0170 + 0.0272)); k.addM('crimp', cyl(0.0080, 0.0101, 0.0032, 18), at(0.0729));
  return k;
}
export const SHELL_L = 0.0745;
function rifleRound(k, x, y, z, rx = 0, ry = 0, rz = 0) {   // a lever-gun cartridge: bottlenecked brass, a flat-nosed bullet
  const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(1, 1, 1)), t = new THREE.Matrix4();
  const at = (yy) => t.makeTranslation(0, yy, 0).premultiply(m);
  k.addM('brass', cyl(0.0058, 0.0058, 0.0016, 12), at(0.0008)); k.addM('brass', cyl(0.0054, 0.0056, 0.040, 12), at(0.0216));
  k.addM('brass', cyl(0.0042, 0.0054, 0.005, 12), at(0.0441)); k.addM('brass', cyl(0.0042, 0.0042, 0.008, 12), at(0.0505));
  k.addM('copper', cyl(0.0039, 0.0040, 0.006, 12), at(0.0575)); k.addM('lead', cyl(0.0018, 0.0039, 0.004, 12), at(0.0625));
  return k;
}
export const RIFLE_L = 0.0645;
function grenade40(k, x, y, z) {   // a 40 mm grenade: short brass case, olive body, a gold nose
  k.add('brass', cyl(0.0205, 0.0205, 0.004, 22), x, y + 0.002, z); k.add('brass', cyl(0.0198, 0.0198, 0.038, 22), x, y + 0.023, z);
  k.add('olive', cyl(0.0200, 0.0200, 0.022, 22), x, y + 0.053, z); k.add('gold', new THREE.SphereGeometry(0.0200, 22, 10, 0, 2 * PI, 0, PI / 2).scale(1, 1.35, 1), x, y + 0.064, z);
  return k;
}
export const NADE_L = 0.091;
function pistolRound(k, x, y, z, r) {   // hanging nose-down from y (a speed loader's rounds)
  k.add('brass', cyl(r, r, 0.026, 12), x, y - 0.013, z); k.add('lead', new THREE.SphereGeometry(r * 0.92, 12, 6, 0, 2 * PI, PI / 2, PI / 2).scale(1, 1.4, 1), x, y - 0.026, z);
}

// ---- what reload.js needs to know about each gun's ammo
// cylinders: y of the axis, radius, rear face (f), chamber ring and bore, how the chambers are turned
export const CYL = {
  revolver: { y: 0.0345, R: 0.0222, f0: 0.0100, ring: 0.0143, bore: 0.0050, n: 6, a0: PI / 6 + PI / 6 },
  snub: { y: 0.0300, R: 0.0185, f0: 0.0080, ring: 0.0105, bore: 0.0046, n: 5, a0: PI / 2 },
  hunter: { y: 0.0350, R: 0.0240, f0: 0.0080, ring: 0.0135, bore: 0.0056, n: 6, a0: PI / 2 },
};
// a speed loader for a cylinder: rounds hang down (-y) from the body at y = 0
function speedLoader(kind, k = new Kit()) {
  const c = CYL[kind];
  k.add('poly', cyl(c.R * 0.94, c.R * 0.94, 0.010, 28), 0, 0.005, 0);
  k.add('poly', cyl(0.0068, 0.0080, 0.004, 20), 0, 0.012, 0); k.add('alu', cyl(0.0070, 0.0070, 0.008, 20), 0, 0.018, 0);
  for (let i = 0; i < 3; i++) k.add('poly', cyl(0.0074, 0.0074, 0.0012, 20), 0, 0.0155 + i * 0.0025, 0);
  return k;
}
function loaderRounds(kind, k = new Kit()) {
  const c = CYL[kind];
  for (let i = 0; i < c.n; i++) { const a = c.a0 + i * 2 * PI / c.n; pistolRound(k, Math.cos(a) * c.ring, 0.002, -Math.sin(a) * c.ring, c.bore * 0.95); }
  return k;
}
export const LOADER_L = 0.035;

// ---- in your hand: the end that goes in first at the origin, pointing -Z.
// kind: the gun's kind; src: the gun (its magazine is copied); n: how many (shells)
// returns { obj, pieces: [Object3D] (one per round, the first goes in first), body, rounds }
export function inHand(type, kind, src, sock, n = 1) {
  const holder = new THREE.Group(), out = { obj: holder, pieces: [] };
  if (type === 'mag' || type === 'single' || type === 'cart' || type === 'box') {
    // the gun's own magazine (or rocket, bolt, cartridge, box), turned so its lead goes first
    const m = src.mesh.userData.mag.clone(); m.visible = true;
    const Si = sock.S.clone().invert();
    m.quaternion.copy(Si); m.position.copy(sock.lead).negate().applyQuaternion(Si);
    holder.add(m); out.pieces.push(m);
  } else if (type === 'cyl') {
    const body = speedLoader(kind).build(), rounds = loaderRounds(kind).build();
    const g = new THREE.Group(); g.add(body, rounds); g.rotation.x = PI / 2; g.position.z = LOADER_L - 0.005;
    holder.add(g); out.body = g; out.rounds = rounds; out.pieces.push(rounds);
  } else {
    const fam = ammoOf(kind);
    for (let i = 0; i < n; i++) {
      const k = new Kit();
      if (fam === 'rifle') rifleRound(k, 0, 0, 0); else if (fam === '40mm') grenade40(k, 0, 0, 0); else shell12(k, 0, 0, 0);
      const L = fam === 'rifle' ? RIFLE_L : fam === '40mm' ? NADE_L : SHELL_L, w = fam === 'rifle' ? 0.013 : fam === '40mm' ? 0.042 : 0.0225;
      const r = k.build(); r.rotation.x = -PI / 2; r.position.set(i * w, -i * 0.003, L);   // fanned out beside the first, nose forward
      holder.add(r); out.pieces.push(r);
    }
  }
  return out;
}
// which rounds a gun takes (guns sharing a family take each other's)
export function ammoOf(kind) { return kind === 'shotgun' || kind === 'sawnoff' ? '12ga' : kind === 'lever' ? 'rifle' : kind === 'launcher' ? '40mm' : kind; }
// an empty hull, for the sawn-off's spent shells
export function spentShell() { const k = new Kit(); shell12(k, 0, 0, 0); const g = k.build(); const w = new THREE.Group(); w.add(g); g.position.y = -SHELL_L / 2; return w; }

// ---- the belt
export function init(scene) {
  getMats();
  root = new THREE.Group(); root.name = 'ammo belt'; root.visible = false; scene.add(root);
  // the webbing, round the waist
  const N = 96, pos = [], nor = [], uv = [], idx = [];
  let len = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const a = i / N * 2 * PI, p = ring(a, 0), n = normalAt(a);
    if (prev) len += Math.hypot(p.x - prev.x, p.z - prev.z); prev = p;
    const u = len / 0.12;
    for (const [off, y, v, nx] of [[BT, BH / 2, 0, 1], [BT, -BH / 2, 1, 1], [0, BH / 2, 0, -1], [0, -BH / 2, 1, -1]]) {
      pos.push(p.x + n.x * off, y, p.z + n.z * off); nor.push(n.x * nx, 0, n.z * nx); uv.push(u, v);
    }
  }
  for (let i = 0; i < N; i++) {
    const a = i * 4, b = a + 4;
    idx.push(a, a + 1, b, b, a + 1, b + 1);           // outside
    idx.push(a + 2, b + 2, a + 3, b + 2, b + 3, a + 3); // inside
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  band = new THREE.Mesh(g, mats.web); root.add(band);
  // edges, the buckle, keepers
  const k = new Kit();
  const edge = new THREE.TorusGeometry(1, 0.0028, 5, 96); edge.rotateX(PI / 2);
  for (const y of [BH / 2, -BH / 2]) { const e = edge.clone(); const P = e.attributes.position; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), -P.getZ(i)), r = Math.hypot(P.getX(i), P.getZ(i)) - 1, q = ring(a, BT / 2 + r); P.setXYZ(i, q.x, P.getY(i), q.z); } e.computeVertexNormals(); k.add('strap', e, 0, y, 0); }
  const front = place(0, BT);
  const bk = new THREE.Matrix4().compose(front.p, front.q, new V3(1, 1, 1)), at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z).premultiply(bk);
  k.addM('poly', softBox(0.050, 0.012, 0.046, 0.004), at(0, -0.023, 0.006));
  k.addM('hole', new THREE.BoxGeometry(0.028, 0.026, 0.002), at(0, 0, 0.0125));
  for (const s of [-1, 1]) k.addM('alu', softBox(0.008, 0.014, 0.050, 0.003), at(s * 0.029, -0.025, 0.007));
  k.addM('alu', new THREE.BoxGeometry(0.022, 0.004, 0.003), at(0, 0.010, 0.0125)); k.addM('alu', new THREE.BoxGeometry(0.022, 0.004, 0.003), at(0, -0.010, 0.0125));
  for (const a of [-1.5, 1.5, PI, -2.3, 2.3]) { const s = place(a, BT); k.addM('strap', softBox(0.020, 0.006, BH + 0.006, 0.002), new THREE.Matrix4().compose(s.p, s.q, new V3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -BH / 2 - 0.003, 0.002))); }
  root.add(k.build());
}
// the belt's line round the waist (a soft-cornered oval, like the hips), off = out from it
function ring(a, off) {
  const s = Math.sin(a), c = Math.cos(a), e = 0.8;
  const x = Math.sign(s) * Math.abs(s) ** e * HW, z = -Math.sign(c) * Math.abs(c) ** e * HD;
  const n = normalAt(a);
  return new V3(x + n.x * off, 0, z + n.z * off);
}
function normalAt(a) {
  const f = b => { const s = Math.sin(b), c = Math.cos(b), e = 0.8; return [Math.sign(s) * Math.abs(s) ** e * HW, -Math.sign(c) * Math.abs(c) ** e * HD]; };
  const [x0, z0] = f(a - 0.01), [x1, z1] = f(a + 0.01), tx = x1 - x0, tz = z1 - z0, l = Math.hypot(tx, tz) || 1;
  return new V3(tz / l, 0, -tx / l);   // (outward)
}
// a frame on the outside of the belt at a: x along it, y up, z out
function place(a, off) {
  const p = ring(a, off), n = normalAt(a), up = new V3(0, 1, 0), x = new V3().crossVectors(up, n).normalize();
  const m = new THREE.Matrix4().makeBasis(x, up, n);
  return { p, q: new THREE.Quaternion().setFromRotationMatrix(m) };
}

// ---- a pouch: soft nylon, open at the top, a belt loop behind, two webbing straps across the front
function pouch(k, w, d, h, top, o = {}) {
  k.add('cloth', softBox(w, d, h, o.r ?? 0.006), 0, top - h, d / 2 + 0.003);
  if (!o.noHole) k.add('hole', new THREE.PlaneGeometry(w - 0.006, d - 0.006).rotateX(-PI / 2), 0, top + 0.0002, d / 2 + 0.003);
  for (const y of [top - h * 0.32, top - h * 0.72]) k.add('strap', new THREE.BoxGeometry(w + 0.002, Math.min(0.012, h * 0.2), 0.002), 0, y, d + 0.0035);
  k.add('strap', new THREE.BoxGeometry(w * 0.7, BH + 0.008, 0.003), 0, 0, 0.0015);   // the loop round the belt
  if (o.lip) k.add('elastic', new THREE.BoxGeometry(w + 0.001, 0.007, d + 0.001), 0, top - 0.0035, d / 2 + 0.003);
}
// one look of the belt: what's in the four pouches for this gun
function buildLook(type, kind, t, sock) {
  const group = new THREE.Group(), grabs = [];
  for (let i = 0; i < 4; i++) {
    const caddy = type === 'shell' && ammoOf(kind) !== '40mm';   // shell loops: two wide ones, either side of the buckle
    const s = place(caddy ? [-0.5, -0.5, 0.5, 0.5][i] : SLOTS[i], BT), slot = new THREE.Group(); slot.position.copy(s.p); slot.quaternion.copy(s.q);
    group.add(slot);
    const k = new Kit(), outer = i === 0 || i === 3, grab = new THREE.Object3D();
    let use = true;
    if (type === 'mag' || type === 'cart') {
      // the gun's magazine standing base-up in an open-top pouch, the bottom third showing
      const m = t.mesh.userData.mag, box = new THREE.Box3();
      for (const c of m.children) { c.geometry.computeBoundingBox(); box.union(c.geometry.boundingBox); }
      const sz = box.getSize(new V3()), q = type === 'cart' ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, PI / 2, 0)) : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI / 2, PI));
      const rb = box.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q)), rs = rb.getSize(new V3());
      const w = rs.x + 0.008, d = rs.z + 0.008, h = Math.min(0.10, rs.y * 0.62), top = 0.018 + Math.max(0, h - 0.07) * 0.5;
      pouch(k, w, d, h, top, { lip: true });
      const c = m.clone(); c.visible = true; c.quaternion.copy(q);
      const ctr = rb.getCenter(new V3());
      c.position.set(-ctr.x, top - h + 0.004 - rb.min.y, d / 2 + 0.003 - ctr.z);
      slot.add(c);
      grab.position.set(0, top + rs.y - h, d / 2);
    } else if (type === 'shell') {
      const fam = ammoOf(kind);
      if (fam === '40mm') {   // two grenades in an open pouch
        pouch(k, 0.094, 0.046, 0.055, 0.010, { lip: true });
        for (const x of [-0.022, 0.022]) grenade40(k, x, 0.010 - 0.052, 0.026);
        grab.position.set(0, 0.04, 0.026);
      } else if (outer) use = false;
      else {
        // elastic loops on a backing panel, rounds standing in a row (shells brass-down)
        const rifle = fam === 'rifle', n = rifle ? 7 : 5, step = rifle ? 0.0135 : 0.0228, w = n * step + 0.008, L = rifle ? RIFLE_L : SHELL_L;
        k.add('cloth', softBox(w, 0.006, 0.062, 0.003), 0, -0.036, 0.006);
        for (let j = 0; j < n; j++) { const x = (j - (n - 1) / 2) * step; if (rifle) rifleRound(k, x, -0.030, 0.0145); else shell12(k, x, -0.030, 0.0175); }
        // an elastic loop round each one, two rows (the rounds bulge through between them)
        const r0 = rifle ? 0.0056 : 0.0107, zc = rifle ? 0.0145 : 0.0175;
        for (let j = 0; j < n; j++) for (const y of [-0.012, 0.014]) k.add('elastic', new THREE.CylinderGeometry(r0 + 0.0012, r0 + 0.0012, 0.010, 14, 1, true), (j - (n - 1) / 2) * step, y, zc);
        k.add('strap', new THREE.BoxGeometry(w * 0.6, BH + 0.008, 0.003), 0, 0, 0.0015);
        grab.position.set(0, -0.030 + L, 0.018);
      }
    } else if (type === 'break') {   // a dump pouch: wide and shallow, loose shells in it
      pouch(k, 0.11, 0.05, 0.045, 0.010);
      for (let j = 0; j < 4; j++) shell12(k, -0.035 + j * 0.022, -0.030, 0.026 + (j % 2) * 0.006, 0.35 * (j % 2 ? 1 : -1), 0, -0.55 + j * 0.3);
      grab.position.set(0, 0.03, 0.028);
    } else if (type === 'cyl') {   // a round speed-loader pouch, the knob on top showing
      const c = CYL[kind], w = c.R * 2 + 0.012;
      pouch(k, w, w, 0.048, 0.006, { r: c.R * 0.9 });
      speedLoader(kind, k); loaderRounds(kind, k);
      for (const p of k.parts.poly.slice(-5).concat(k.parts.alu.slice(-1))) p.translate(0, 0.003, w / 2 + 0.003);
      for (const p of k.parts.brass ?? []) p.translate(0, 0.003, w / 2 + 0.003);
      for (const p of k.parts.lead ?? []) p.translate(0, 0.003, w / 2 + 0.003);
      grab.position.set(0, 0.02, w / 2);
    } else if (type === 'single' || type === 'box') {
      // big things (a rocket, bolts, the minigun's box) ride on the outer two only
      use = outer;
      if (use && kind === 'rocket') {   // a sleeve, the rocket nose-down in it, its tail out the top
        const m = t.mesh.userData.mag, c = m.clone(); c.visible = true; c.rotation.x = -PI / 2;
        k.add('cloth', new THREE.CylinderGeometry(0.047, 0.044, 0.11, 24, 1, true), 0, -0.04, 0.05); k.add('strap', new THREE.BoxGeometry(0.05, BH + 0.008, 0.003), 0, 0, 0.0015);
        k.add('strap', new THREE.TorusGeometry(0.047, 0.003, 4, 24).rotateX(PI / 2), 0, 0.012, 0.05); k.add('strap', new THREE.TorusGeometry(0.045, 0.003, 4, 24).rotateX(PI / 2), 0, -0.07, 0.05);
        // (in the gun's space the rocket runs f 0.59 to 0.82 along -z, axis at y 0.06)
        c.position.set(0, 0.05 + 0.59, 0.05 + 0.06);
        slot.add(c); grab.position.set(0, 0.06, 0.05);
      } else if (use && kind === 'crossbow') {   // a small quiver, three bolts head-down
        k.add('cloth', softBox(0.05, 0.03, 0.34, 0.012), 0, -0.33, 0.018); k.add('strap', new THREE.BoxGeometry(0.035, BH + 0.008, 0.003), 0, 0, 0.0015);
        const m = t.mesh.userData.mag;
        for (const [x, z] of [[-0.012, 0.012], [0.012, 0.014], [0, 0.024]]) { const c = m.clone(); c.visible = true; c.rotation.x = -PI / 2; c.position.set(x, 0.04 + 0.15, z + 0.069); slot.add(c); }
        grab.position.set(0, 0.03, 0.02);
      } else if (use && kind === 'minigun') {   // the spare box, hung off the belt on a strap
        const m = t.mesh.userData.mag, c = m.clone(); c.visible = true; c.rotation.y = -PI / 2;
        c.position.set(0.018, -0.03, -0.057);
        k.add('strap', new THREE.BoxGeometry(0.04, BH + 0.008, 0.003), 0, 0, 0.0015); k.add('strap', new THREE.BoxGeometry(0.03, 0.03, 0.02), 0, 0.0, 0.01);
        slot.add(c); grab.position.set(0, 0.02, 0.06);
      } else if (use) { pouch(k, 0.06, 0.04, 0.06, 0.01); grab.position.set(0, 0.02, 0.02); }
      if (!use) pouch(k, 0.05, 0.035, 0.05, 0.008, { noHole: true });   // an empty, buttoned-down pouch
    }
    // every pouch hangs off a stiff standoff tab, its top tipped out from the body, so you can see it past your chest when you look down
    k.add('strap', new THREE.BoxGeometry(0.03, BH + 0.006, STAND), 0, 0, -STAND / 2);
    const mount = new THREE.Group(); mount.position.z = STAND; mount.rotation.x = TIP; slot.add(mount);
    const built = k.build(); mount.add(built); mount.add(grab);
    grabs.push(use ? grab : null);
  }
  root.add(group);
  return { group, grabs };
}

// ---- every frame: put it round you and fill the pouches for the gun you're holding
const hp = new V3(), fq = new THREE.Quaternion(), UP = new V3(0, 1, 0);
export function update(dt, head, yaw, show, look) {
  if (!root) return;
  root.visible = !!show;
  if (!show) return;
  root.position.set(head.x + Math.sin(yaw) * 0.07, head.y - 0.62, head.z + Math.cos(yaw) * 0.07);   // under the head, a little back
  root.quaternion.setFromAxisAngle(UP, yaw);
  if (look && look.key !== shownKey) {
    if (shown) shown.group.visible = false;
    shown = looks.get(look.key) ?? (() => { const l = buildLook(look.type, look.kind, look.t, look.sock); looks.set(look.key, l); return l; })();
    shown.group.visible = true; shownKey = look.key;
  }
  if (shown) for (let i = 0; i < 4; i++) {   // a tug when something comes out
    const s = shown.group.children[i]; tug[i] = Math.max(0, tug[i] - dt * 6);
    s.scale.y = 1 + Math.sin(tug[i] * PI) * 0.06;
  }
  root.updateMatrixWorld(true);
}
export const lookKey = () => shownKey;
// the pouch nearest p (within r), as { i, d }
export function nearest(p, r = 0.13) {
  if (!root?.visible || !shown) return null;
  let best = null;
  for (let i = 0; i < 4; i++) {
    const g = shown.grabs[i]; if (!g) continue;
    const d = g.getWorldPosition(hp).distanceTo(p);
    if (d < r && (!best || d < best.d)) best = { i, d, pos: hp.clone() };
  }
  return best;
}
export function pull(i) { tug[i] = 1; }
export function grabPoints() { return shown ? shown.grabs.map(g => g && g.getWorldPosition(new V3())) : []; }
export const group = () => root;
