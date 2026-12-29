// Blood in the air and where it lands, pieces of people, and fire.
// In the air blood is a liquid: drops that left together are tied into ropes that stretch, thin and
// snap into beads (see blood.js for how they're drawn). Only what's alive is ever sent to the headset.
import * as THREE from '../vendor/three.module.js';
import { Particle, HALF, WALL_H, CEIL } from './physics.js?v=66';
import { gibGeos, gibMats, tintPool } from './insides.js?v=66';
import { Shown, VIEW, liteOf, tinyOf } from './shown.js?v=66';   // [gore2]
import { later, catchUp, airMesh, sheetMesh, splatGeo, spatterMat, BloodFloor, clock, N_SEG, N_CARD, N_SHEET, SMEAR, SHOE, HAND, SPLASH } from './blood.js?v=66';

const N_DROPS = N_SEG, N_DECALS = 1100, N_GIBS = 26, N_FIRE = 360;
const fireCol = new THREE.Color();

// decal orientation per surface: 0 z=-HALF, 1 z=+HALF, 2 x=-HALF, 3 x=+HALF, 4 floor/tabletop
const SURF_Q = [
  new THREE.Quaternion(),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
];

const V3 = THREE.Vector3, R = Math.random, rr = (a, b) => a + (b - a) * Math.random();
const m4 = new THREE.Matrix4(), v = new V3(), v2 = new V3(), v3 = new V3(), sc = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const Z = new V3(0, 0, 1), spinQ = new THREE.Quaternion(), sd1 = new V3(), sd2 = new V3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const MEAT = [0x8a0f0f, 0x6e0a0a, 0xa01818, 0x7a1414], gibCol = new THREE.Color();
const BONE = 0xe8dcc0, BRAIN = 0xd98a9a;
const GHOST = new THREE.MeshBasicMaterial({ visible: false });
const touch = (a, i, n) => { a.addUpdateRange(i * a.itemSize, n * a.itemSize); a.needsUpdate = true; };

export class Gore {
  constructor(scene, world) {
    this.world = world;
    this.pos = new Float32Array(N_DROPS * 3);
    this.vel = new Float32Array(N_DROPS * 3);
    this.life = new Float32Array(N_DROPS);
    this.size = new Float32Array(N_DROPS);
    this.spark = new Uint8Array(N_DROPS);
    this.link = new Int32Array(N_DROPS).fill(-1); this.kid = new Int32Array(N_DROPS).fill(-1); this.linkId = new Int32Array(N_DROPS); this.id = new Int32Array(N_DROPS); this.snap = new Float32Array(N_DROPS); this.thin = new Float32Array(N_DROPS).fill(1);
    this.lx = new Float32Array(N_DROPS); this.lz = new Float32Array(N_DROPS); this.lt = new Float32Array(N_DROPS).fill(-9);   // where it last hit the floor
    this.next = 0; this.ids = 1; this.alive = 0;

    this.drops = airMesh(); scene.add(this.drops);
    this.sheets = sheetMesh(); scene.add(this.sheets);
    this.sh = Array.from({ length: N_SHEET }, () => ({ t: 1, life: 1, p: new V3(), d: new V3(), v: 0, size: 0, wide: 0, cell: 0, flip: 1, k: 1 })); this.shNext = 0;

    this.decals = new THREE.InstancedMesh(splatGeo, spatterMat, N_DECALS);
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(N_DECALS * 4), 4);
    this.decals.geometry.setAttribute('aCell', this.cells);
    this.decals.frustumCulled = false; this.decals.count = 0; this.decals.visible = false;
    this.decalNext = 0; this.decalTop = 0; this.decalFrom = -1; this.decalN = 0;
    scene.add(this.decals);

    // pieces: 0 meat, 1 bone, 2 skin with what was under it, 3 brain
    this.gibKinds = gibGeos.map((g, k) => {
      const m = new THREE.InstancedMesh(g, gibMats[k], N_GIBS); m.frustumCulled = false; m.count = 0; m.visible = false;
      for (let i = 0; i < N_GIBS; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, gibCol.setHex(0xffffff)); }
      scene.add(m); return { mesh: m, parts: new Array(N_GIBS).fill(null), next: 0 };
    });
    this.gibBody = {}; this.scene = scene; this.shared = []; this.pools = new Map(); this.shown = new Shown(scene);

    this.floor = new BloodFloor(scene);   // (the game gives it the renderer)
    this.emitters = []; this.jets = [];
    // gore level, set from the menu: how much blood and how many chunks
    this.blood = 1; this.gibMult = 1;

    // fire: additive blobs that rise, swell and fade from yellow through red to smoke
    this.fpos = new Float32Array(N_FIRE * 3); this.fvel = new Float32Array(N_FIRE * 3);
    this.flife = new Float32Array(N_FIRE); this.fmax = new Float32Array(N_FIRE); this.fsize = new Float32Array(N_FIRE); this.fhot = new Uint8Array(N_FIRE);
    this.fireNext = 0;
    this.fireMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }), N_FIRE);
    this.fireMesh.frustumCulled = false;
    for (let i = 0; i < N_FIRE; i++) { this.fireMesh.setMatrixAt(i, ZERO); this.fireMesh.setColorAt(i, gibCol); }
    this.fireMesh.count = 0; this.fireMesh.visible = false;
    scene.add(this.fireMesh);
    this.wallH = WALL_H;
  }

  // own: these come out of the player, so they mustn't land on them straight away
  own = false;
  away = new Float32Array(N_DROPS);
  // tie: the drop this one is joined to (what drop() gave back for it)
  drop(x, y, z, vx, vy, vz, size, spark = false, tie = -1) {
    const i = this.next; this.next = (i + 1) % N_DROPS;
    if (!(this.life[i] > 0)) this.alive++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = spark ? 0.35 : 4; this.away[i] = this.own ? 0.22 : 0; this.size[i] = Math.min(0.016, size); this.spark[i] = spark ? 1 : 0;
    this.id[i] = this.ids++; this.lt[i] = -9; this.thin[i] = 1; this.kid[i] = -1;
    if (tie >= 0 && this.life[tie] > 0 && tie !== i) { this.link[i] = tie; this.kid[tie] = i; this.linkId[i] = this.id[tie]; this.snap[i] = 0.035 + 0.10 * R() * R() + size * 6; this.thin[i] = this.thin[tie]; } else this.link[i] = -1;
    return i;
  }
  // A rope of it, all leaving together: the front goes fastest, so it draws out as it flies.
  rope(p, dir, speed, spread, n, size) {
    v2.set(dir.x + (R() - 0.5) * 2 * spread, dir.y + (R() - 0.5) * 2 * spread, dir.z + (R() - 0.5) * 2 * spread);
    n = Math.round(n * 1.7);
    const s = speed * rr(0.6, 1.15), w = speed * rr(0.03, 0.09), ph = R() * 6, f = rr(0.22, 0.5), slow = rr(0.45, 0.7);
    let last = -1;
    for (let i = 0; i < n; i++) {
      const k = 1 - i / n * slow, a = ph + i * f, b = R();
      last = this.drop(p.x, p.y, p.z, v2.x * s * k + Math.sin(a) * w, v2.y * s * k + Math.cos(a * 1.3) * w + 0.2, v2.z * s * k + Math.sin(a * 0.8 + 2) * w, size * (0.40 + 1.0 * b * b) * (i === 0 ? 1.5 : 1), false, last);
    }
  }

  // One beat's worth of a cut artery. Called every tick for as long as it runs, so whatever leaves
  // the same place just after joins onto it: the jet is one rope that arcs, thins and breaks up.
  jet(p, dir, n, speed, spread = 0.1) {
    n *= this.blood;
    n = Math.floor(n) + (R() < n % 1 ? 1 : 0);
    if (n <= 0) return;
    if (n >= 9) {   // all at once: ropes and a spray of fine stuff
      const ropes = Math.max(2, Math.round(n / 7));
      for (let i = 0; i < ropes; i++) this.rope(p, dir, speed, spread * 1.2, 5 + Math.floor(R() * 4), rr(0.0028, 0.0055));
      this.fine(p, dir, n * 0.7, speed * 1.2, spread * 1.8);
      if (speed > 1.5 && n >= 12) this.sheet(p, dir, 0.08 + Math.min(0.14, n * 0.004), speed * 0.4, 0.5 + spread);
      return;
    }
    let j = null;
    for (const k of this.jets) if (clock.value - k.t < 0.07 && k.at.distanceToSquared(p) < 0.005) { j = k; break; }
    if (!j) { if (this.jets.length > 12) this.jets.shift(); this.jets.push(j = { at: new V3(), t: 0, last: -1, ph: R() * 6 }); }
    j.ph += 0.35;
    const h = this.world.dt;
    for (let i = 0; i < n; i++) {
      const s = speed * (0.93 + R() * 0.12), a = spread * 0.45, f = i / n, wx = Math.sin(j.ph * 1.7) * a, wy = Math.cos(j.ph * 1.3) * a * 0.7, wz = Math.sin(j.ph * 1.1 + 2) * a;
      if (i % 3 === 2) { const b = spread * 1.5; this.drop(p.x, p.y, p.z, (dir.x + (R() - 0.5) * b * 2) * s, (dir.y + (R() - 0.5) * b * 2) * s, (dir.z + (R() - 0.5) * b * 2) * s, 0.0012 + 0.0022 * R()); continue; }
      const vx = (dir.x + wx) * s, vy = (dir.y + wy) * s, vz = (dir.z + wz) * s;
      const l3 = j.last * 3, dv = j.last < 0 ? 9 : Math.abs(vx - this.vel[l3]) + Math.abs(vy - this.vel[l3 + 1]) + Math.abs(vz - this.vel[l3 + 2]);
      const tied = dv < 0.35 + speed * 0.22 && this.life[j.last] > 0 && this.id[j.last] === j.id && R() < 0.94 ? j.last : -1;
      j.last = this.drop(p.x + vx * h * (1 - f), p.y + vy * h * (1 - f), p.z + vz * h * (1 - f), vx, vy, vz, 0.0026 + 0.0030 * R() + 0.0007 * Math.min(4, speed), false, tied); j.id = this.id[j.last];
    }
    j.at.copy(p); j.t = clock.value;
  }
  // single small drops
  fine(p, dir, n, speed, spread) {
    for (let i = Math.round(n); i > 0; i--) {
      const s = speed * (0.35 + R() * 0.95), b = R();
      this.drop(p.x, p.y, p.z, (dir.x + (R() - 0.5) * 2 * spread) * s, (dir.y + (R() - 0.5) * 2 * spread) * s + 0.4, (dir.z + (R() - 0.5) * 2 * spread) * s, 0.0011 + 0.0016 * R() + 0.0042 * b * b * b * b * b);
    }
  }
  // n says how much of it, roughly along dir
  spray(p, dir, n, speed, spread = 0.45) {
    n = n * this.blood;
    if (n < 0.5) return;
    v3.copy(dir); const at = sd1.copy(p);
    for (let i = Math.min(12, Math.round(n / 5 + R() * 0.6)); i > 0; i--) this.rope(at, v3, speed * 0.8, spread * 0.9, 4 + Math.floor(R() * 5), rr(0.0024, 0.0058));
    this.fine(at, v3, Math.min(70, n * 1.3), speed * 1.15, spread);
    if (n >= 8) this.sheet(at, v3, 0.07 + Math.min(0.2, n * 0.0045), speed * 0.35, 0.45 + spread * 0.5);
    if (speed > 5) this.mist(at, v3, 0.10 + Math.min(0.14, n * 0.006));
  }
  // a torn film of it. size: how far it gets. wide: how much of that it is across
  sheet(p, dir, size, speed = 1, wide = 0.7, k = 1) {
    if (!(this.blood > 0)) return;
    const s = this.sh[this.shNext]; this.shNext = (this.shNext + 1) % N_SHEET;
    s.t = 0; s.life = rr(0.20, 0.34); s.p.copy(p); s.d.copy(dir).normalize(); s.v = speed; s.size = size * rr(0.85, 1.2) * Math.min(1.3, 0.6 + 0.4 * this.blood); s.wide = s.size * wide * rr(0.8, 1.15); s.cell = Math.floor(R() * 3); s.flip = R() < 0.5 ? -1 : 1; s.k = k; s.fall = 0;
  }
  // the puff that hangs where a bullet went through
  mist(p, dir, size) {
    if (!(this.blood > 0)) return;
    const s = this.sh[this.shNext]; this.shNext = (this.shNext + 1) % N_SHEET;
    s.t = 0; s.life = rr(0.45, 0.75); s.p.copy(p); s.d.copy(dir).normalize(); s.v = 0.5; s.size = size * rr(1.5, 2.1); s.wide = s.size * 0.55; s.cell = 3; s.flip = R() < 0.5 ? -1 : 1; s.k = 0.85; s.fall = 0;
  }
  // A round coming out the other side. power 0..1
  shot(p, dir, power) {
    if (!(this.blood > 0)) return;
    const n = this.blood * (0.4 + 0.6 * power); this.sound?.('exit', p, power);
    this.sheet(p, dir, 0.20 + 0.30 * power, 2.6, 0.50); this.sheet(p, dir, 0.14 + 0.24 * power, 1.5, 0.8); if (power > 0.6) this.sheet(p, dir, 0.24 + 0.2 * power, 3.4, 0.35);
    this.mist(p, dir, 0.22 + 0.22 * power); if (power > 0.45) this.mist(v3.copy(p).addScaledVector(dir, 0.22), dir, 0.16 + 0.2 * power);
    for (let i = Math.round(4 + 9 * power * n); i > 0; i--) this.rope(p, dir, 2.6 + 4.4 * power, 0.30, 6 + Math.floor(R() * 4), rr(0.003, 0.0078));
    this.fine(p, dir, 22 + 46 * power * n, 6 + 4 * power, 0.24);
  }
  sparks(p, n = 5) {
    for (let i = 0; i < n; i++) this.drop(p.x, p.y, p.z, (R() - 0.5) * 4, R() * 3, (R() - 0.5) * 4, 0.0022, true);
  }

  // keep bleeding from a physics particle for a while
  emitter(particle, seconds, rate = 40) { if (this.blood > 0) this.emitters.push({ p: particle, t: seconds * Math.min(2, Math.max(0.6, this.blood)), all: seconds, rate: rate * Math.min(2, this.blood), acc: 0, last: -1, id: 0, ph: R() * 6, x: particle.pos.x, z: particle.pos.z }); }

  flame(x, y, z, vx, vy, vz, life, size, hot) {
    const i = this.fireNext; this.fireNext = (i + 1) % N_FIRE;
    this.fpos[i * 3] = x; this.fpos[i * 3 + 1] = y; this.fpos[i * 3 + 2] = z;
    this.fvel[i * 3] = vx; this.fvel[i * 3 + 1] = vy; this.fvel[i * 3 + 2] = vz;
    this.flife[i] = this.fmax[i] = life; this.fsize[i] = size; this.fhot[i] = hot ? 1 : 0;
  }
  // every flame from the thrower that can still set something alight
  forHotFlames(cb) {
    for (let i = 0; i < N_FIRE; i++) if (this.fhot[i] && this.flife[i] > 0 && i % 2 === 0) cb(this.fpos[i * 3], this.fpos[i * 3 + 1], this.fpos[i * 3 + 2], this.fsize[i], i);
  }
  // a flame that has hit something stops and clings there
  slowFlame(i) { this.fhot[i] = 0; this.fvel[i * 3] *= 0.15; this.fvel[i * 3 + 1] *= 0.15; this.fvel[i * 3 + 2] *= 0.15; }
  clearFire() { this.flife.fill(0); }

  // palette: hex colours to pick from, so pieces are meat, skin, bone or brain
  gibs(p, n, palette = MEAT, speed = 1) {
    n = Math.round(n * this.gibMult);
    for (let i = 0; i < n; i++) this.gib(p, palette[Math.floor(R() * palette.length)], speed);
  }
  // one piece. dir: thrown that way instead of anywhere
  gib(p, hex, speed = 1, dir = null) {
    const kind = hex === BONE ? 1 : hex === BRAIN ? 3 : MEAT.includes(hex) ? 0 : 2, K = this.gibKinds[kind], h = this.world.dt;
    const k = K.next; K.next = (k + 1) % N_GIBS;
    const old = K.parts[k];
    if (old) { const at = this.world.particles.indexOf(old); if (at >= 0) this.world.particles.splice(at, 1); old.gone = true; }
    const big = kind === 2 ? rr(0.014, 0.036) : kind === 1 ? rr(0.014, 0.034) : kind === 3 ? rr(0.009, 0.025) : rr(0.016, 0.046);
    const g = new Particle(p.x + (R() - 0.5) * 0.06, p.y + (R() - 0.5) * 0.06, p.z + (R() - 0.5) * 0.06, kind === 2 ? 0.006 : big * 0.34);
    g.body = this.gibBody; g.bounce = kind === 1 ? 0.25 : 0.02; g.kind = kind;
    if (dir) v.set((dir.x + (R() - 0.5) * 0.8) * 5 * speed * rr(0.5, 1.2), (dir.y + (R() - 0.5) * 0.8) * 5 * speed + 1, (dir.z + (R() - 0.5) * 0.8) * 5 * speed * rr(0.5, 1.2));
    else v.set((R() - 0.5) * 7 * speed, (1 + R() * 4) * speed, (R() - 0.5) * 7 * speed);
    g.setVelocity(v, h);
    g.q = new THREE.Quaternion(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize(); g.w = new V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(26); g.flat = R() * 6.28;
    g.shape = [big * rr(0.8, 1.25), big * rr(0.8, 1.2), big * rr(0.8, 1.25)]; g.x0 = p.x; g.z0 = p.z; g.stick = 0; g.sp = v.length(); g.hung = false;
    K.mesh.setColorAt(k, gibCol.setHex(kind === 2 ? hex : 0xffffff).multiplyScalar(kind === 2 ? rr(0.3, 0.7) : rr(0.65, 1))); K.mesh.instanceColor.needsUpdate = true;
    this.world.add(g); K.parts[k] = g;
    if (kind !== 1) this.emitter(g, 1.1, 16);
    return g;
  }

  // Blood on a surface. vx, vy, vz: how it was moving when it landed. size: about how far across the mark is.
  decal(x, y, z, surf, size, vx = 0, vy = 0, vz = 0, cell = -1, room = 9) {
    const i = this.decalNext; this.decalNext = (i + 1) % N_DECALS; this.decalTop = Math.max(this.decalTop, i + 1);
    const wall = surf < 4;
    q.copy(SURF_Q[surf]);
    // Straight on, a drop makes a round splash. At a slant it makes a long one, with its
    // tail pointing the way it was going. Enough of it on a wall runs down.
    v.set(vx, vy, vz).applyQuaternion(spinQ.copy(q).invert());
    const along = Math.hypot(v.x, v.y), slant = along / Math.max(0.2, Math.abs(v.z));
    const runs = cell < 0 ? wall && size > 0.04 && R() < 0.6 : cell >= 12 && cell < 15, long = cell < 0 && !runs && slant > 1.1;
    if (cell < 0) cell = runs ? 12 + Math.floor(R() * 3) : long ? (slant > 4 && R() < 0.4 ? 11 : 8 + Math.floor(R() * 3)) : size > 0.07 && R() < 0.6 ? 4 + Math.floor(R() * 2) : Math.floor(R() * 4);
    q.multiply(spinQ.setFromAxisAngle(Z, runs ? (R() - 0.5) * 0.07 : long ? Math.atan2(-v.x, v.y) : R() * 6.28));
    const w = Math.min(room, size * (0.8 + R() * 0.5));
    sc.set(w * (R() < 0.5 ? -1 : 1), runs ? w * (1.5 + R() * 1.8) : long ? w * Math.min(2.2, 0.8 + slant * 0.4) : w * (0.85 + R() * 0.3), 1);
    if (sc.x < 0) { sc.x = -sc.x; q.multiply(spinQ.setFromAxisAngle(Z, 0)); }
    this.cells.setXYZW(i, (cell & 3) * 0.25, (cell >> 2) * 0.25, clock.value, runs ? 2 : cell === 15 ? 1 : 0);
    if (runs) { v2.set(0, -sc.y * 0.62, 0); y += v2.y; }   // (it starts where it hit)
    m4.compose(v.set(x, y, z), q, sc);
    this.decals.setMatrixAt(i, m4);
    if (this.decalFrom < 0) { this.decalFrom = i; this.decalN = 1; } else this.decalN = Math.min(N_DECALS, this.decalN + 1);
  }
  // Blood running out onto whatever is under a point. amount: about litres a second x time
  pour(x, y, z, amount, r = 0.05) {
    amount *= this.blood;
    if (amount <= 0) return;
    let top = 0, box = null;
    for (const b of this.world.boxesNear(x, z)) if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y < y + 0.12 && b.max.y > top) { top = b.max.y; box = b; }
    if (top < 0.02) {
      // it finds its own way: never a neat circle, and always a little downhill
      const a = this.lean(x, z), k = R();
      this.floor.pour(x + (R() - 0.5) * r * 1.5 + Math.cos(a) * r * k * 1.3, z + (R() - 0.5) * r * 1.5 + Math.sin(a) * r * k * 1.3, r * rr(0.7, 1.2), Math.min(0.5, amount));
    } else if (R() < amount * 1.5) this.decal(x, top + 0.006, z, 4, r * rr(1.2, 2.2), 0, -1, 0, 15, Math.min(x - box.min.x, box.max.x - x, z - box.min.z, box.max.z - z));
  }
  // no floor is quite level: which way it leans here
  lean(x, z) { return 2.4 * Math.sin(x * 0.9 + 1.7 * Math.sin(z * 0.6)) + 2.1 * Math.cos(z * 0.8 + x * 0.35); }
  // something bloody sliding along the floor
  smear(x0, z0, x1, z1, w, amount) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    if (L < 1e-3 || !(this.blood > 0)) return;
    this.floor.stamp((x0 + x1) / 2, (z0 + z1) / 2, w, L / 2 + 0.018, Math.atan2(-dx, dz), amount, SMEAR);
  }
  // a shoe (side -1 left, 1 right) or a hand put down. yaw: which way it points, as (sin, cos) of x, z
  print(x, z, yaw, side, amount, hand = false) { if (this.blood > 0) this.floor.stamp(x, z, hand ? 0.085 : 0.062, hand ? 0.10 : 0.145, -yaw, amount, hand ? HAND : SHOE, side); }
  wetAt(x, z) { return this.floor.wetAt(x, z); }

  // A wound that's running out onto the floor. k remembers how much has come out, so the pool grows
  // outwards from it, and starts again somewhere else if the body's moved.
  pool(k, x, y, z, amount) {
    amount *= this.blood;
    if (amount <= 0) return;
    if (k.gx === undefined || Math.hypot(x - k.gx, z - k.gz) > 0.30) { k.gx = x; k.gz = z; k.gone = 0; k.due = 1; k.dir = this.lean(x, z); }
    k.gone += amount; k.due += amount * 16;
    while (k.due >= 1) {
      k.due -= 1;
      const r = 0.035 + 0.17 * Math.sqrt(k.gone), a = R() * 6.28, d = r * Math.sqrt(R()) * 0.95, w = 0.030 + r * 0.30, down = r * 0.55;
      this.pour(k.gx + Math.cos(a) * d + Math.cos(k.dir) * down, y, k.gz + Math.sin(a) * d + Math.sin(k.dir) * down, 0.11, w);
    }
  }
  // Everything that's on the floor: what's bled on gets smeared about and walked through the place.
  _tracks() {
    const P = this.world.particles;
    for (let i = this.scan = ((this.scan ?? 0) + 1) % 6; i < P.length; i += 6) {
      const p = P[i], y = p.pos.y;
      if (y > p.r + 0.085 || p.kind !== undefined || !p.body) { if (p.tx !== undefined) p.tx = undefined; continue; }
      const x = p.pos.x, z = p.pos.z;
      if (p.tx === undefined) { p.tx = x; p.tz = z; continue; }
      const dx = x - p.tx, dz = z - p.tz, far = dx * dx + dz * dz, foot = p.name === 'lFoot' || p.name === 'rFoot', up = foot && !p.detached && (p.body.p?.chest?.pos.y ?? 0) > 0.8;
      const wet = this.floor.wetAt(x, z);
      if (wet > 0.12) p.ink = Math.min(1, Math.max(p.ink ?? 0, wet));
      if (far < 0.0016) {
        if (p.down === false && p.ink > 0.06) {   // just come to rest there
          p.down = true;
          if (up) { const yaw = p.body.yaw ?? 0; this.print(x + Math.sin(yaw) * 0.04, z + Math.cos(yaw) * 0.04, yaw, p.name === 'lFoot' ? -1 : 1, p.ink); p.ink *= 0.72; }
          else if (p.name === 'lHand' || p.name === 'rHand') { this.print(x, z, R() * 6.28, p.name === 'lHand' ? 1 : -1, p.ink, true); p.ink *= 0.8; }
        }
        continue;
      }
      if (far > 0.0036) {
        if (!up && p.ink > 0.06 && far < 0.16) { this.smear(p.tx, p.tz, x, z, Math.min(0.12, p.r * 0.85), p.ink * 0.8); p.ink *= 1 - Math.sqrt(far) * 0.7; }
        p.down = false; p.tx = x; p.tz = z;
      }
    }
  }
  // the player's own shoes
  walker(head) {
    const w = this.me ??= { x: head.x, z: head.z, side: 1, ink: 0 }, dx = head.x - w.x, dz = head.z - w.z, L = Math.hypot(dx, dz);
    const wet = this.floor.wetAt(head.x, head.z);
    if (wet > 0.15) w.ink = Math.min(1, Math.max(w.ink, wet));
    if (L < 0.62) return;
    if (L < 1.3 && w.ink > 0.05) { w.side = -w.side; const yaw = Math.atan2(dx, dz); this.print(head.x - Math.cos(yaw) * 0.1 * w.side, head.z + Math.sin(yaw) * 0.1 * w.side, yaw, w.side, w.ink); w.ink *= 0.80; }
    w.x = head.x; w.z = head.z;
  }

  update(h, head) {
    if (head) (this.eye ??= new V3()).copy(head);   // where they're looking from
    clock.value += h;
    if (this.blood > 0) { this._tracks(); if (head) this.walker(head); }
    for (let i = 0; i < N_FIRE; i++) {
      if (this.flife[i] <= 0) continue;
      this.flife[i] -= h;
      const a = i * 3, drag = Math.max(0, 1 - h * 2.2);
      this.fvel[a] *= drag; this.fvel[a + 2] *= drag; this.fvel[a + 1] = this.fvel[a + 1] * drag + h * 3;
      this.fpos[a] += this.fvel[a] * h; this.fpos[a + 1] += this.fvel[a + 1] * h; this.fpos[a + 2] += this.fvel[a + 2] * h;
      if (this.fpos[a + 1] < 0.05) { this.fpos[a + 1] = 0.05; this.fvel[a + 1] = Math.abs(this.fvel[a + 1]) * 0.2; }
      this.fsize[i] += h * 0.45;
    }
    for (const s of this.sh) if (s.t < 1) { s.t = Math.min(1, s.t + h / s.life); s.v *= Math.exp(-h * 5); s.p.addScaledVector(s.d, s.v * h); if (s.cell < 3) { s.fall -= h * 5; s.p.y += s.fall * h; } }
    for (let k = this.emitters.length - 1; k >= 0; k--) {
      const e = this.emitters[k], p = e.p;
      e.t -= h;
      if (e.t <= 0 || p.gone) { this.emitters.splice(k, 1); continue; }
      e.acc += e.rate * h; e.ph += h * 9;
      const low = p.pos.y < p.r + 0.06, fade = 0.35 + 0.65 * Math.min(1, e.t / (e.all * 0.6));
      if (low) {
        // lying on the floor: it runs out, and if it's dragged it leaves a trail
        const mx = p.pos.x - e.x, mz = p.pos.z - e.z, far = Math.hypot(mx, mz);
        if (far > 0.035) { if (far < 0.5) this.smear(e.x, e.z, p.pos.x, p.pos.z, Math.min(0.06, p.r * 1.1 + 0.012), 0.5 * fade); e.x = p.pos.x; e.z = p.pos.z; }
        this.pool(e, p.pos.x, p.pos.y, p.pos.z, e.acc * 0.0028 * fade / Math.max(0.6, this.blood)); e.acc = 0;
        e.last = -1; continue;
      }
      e.x = p.pos.x; e.z = p.pos.z;
      while (e.acc >= 1) {
        e.acc -= 1;
        // it wanders out in a string, not in all directions at once
        const vx = (p.pos.x - p.prev.x) / h * 0.5 + Math.sin(e.ph) * 0.35 + (R() - 0.5) * 0.25, vy = (p.pos.y - p.prev.y) / h * 0.5 + 0.2 + 0.5 * Math.sin(e.ph * 0.7) ** 2, vz = (p.pos.z - p.prev.z) / h * 0.5 + Math.cos(e.ph * 1.3) * 0.35 + (R() - 0.5) * 0.25;
        const tied = e.last >= 0 && this.life[e.last] > 0 && this.id[e.last] === e.id && R() < 0.9 ? e.last : -1;
        e.last = this.drop(p.pos.x + (R() - 0.5) * p.r * 0.5, p.pos.y, p.pos.z + (R() - 0.5) * p.r * 0.5, vx, vy, vz, (0.0022 + R() * 0.0034) * fade, false, tied); e.id = this.id[e.last];
      }
    }
    this._gibs(h);
    if (!(this.alive > 0)) return;
    let live = 0;
    const g = this.world.gravity * h, lim = HALF - 0.006, P = this.pos, V = this.vel;
    for (let i = 0; i < N_DROPS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= h;
      const a = i * 3, s = this.size[i];
      // small drops are stopped by the air much sooner than big ones
      const drag = 1 - Math.min(0.2, h * (this.spark[i] ? 0.5 : 0.0016 / s));
      V[a] *= drag; V[a + 1] = V[a + 1] * drag + g; V[a + 2] *= drag;
      // a rope pulls itself together a little before it snaps
      const j = this.link[i];
      if (j >= 0) {
        if (this.life[j] <= 0 || this.id[j] !== this.linkId[i]) this.link[i] = -1;
        else {
          const b = j * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (L > this.snap[i]) this.link[i] = -1;
          else if (L > 0.004) { const k = Math.min(0.5, h * 5); V[a] += (V[b] - V[a]) * k * 0.5; V[a + 1] += (V[b + 1] - V[a + 1]) * k * 0.5; V[a + 2] += (V[b + 2] - V[a + 2]) * k * 0.5;
            // and it never has a sharp corner in it
            const c = this.kid[i] * 3;
            if (c >= 0 && this.link[c / 3] === i && this.life[c / 3] > 0) { P[a] += ((P[b] + P[c]) / 2 - P[a]) * 0.14; P[a + 1] += ((P[b + 1] + P[c + 1]) / 2 - P[a + 1]) * 0.14; P[a + 2] += ((P[b + 2] + P[c + 2]) / 2 - P[a + 2]) * 0.14; } }
        }
      }
      P[a] += V[a] * h; P[a + 1] += V[a + 1] * h; P[a + 2] += V[a + 2] * h;
      let surf = -1, room = 9;
      // the game says if it landed on the player
      if (this.away[i] > 0) this.away[i] -= h;
      else if (!this.spark[i] && s > 0.0016 && this.onPlayer?.(P[a], P[a + 1], P[a + 2], V[a], V[a + 1], V[a + 2], s * 1.8, h)) { this.life[i] = 0; continue; }
      if (P[a + 1] <= 0.006) { P[a + 1] = 0.006; surf = 4; }
      else if (P[a + 2] < -lim) { P[a + 2] = -lim; surf = 0; }
      else if (P[a + 2] > lim) { P[a + 2] = lim; surf = 1; }
      else if (P[a] < -lim) { P[a] = -lim; surf = 2; }
      else if (P[a] > lim) { P[a] = lim; surf = 3; }
      else if (P[a + 1] > CEIL) surf = 5;
      else {
        for (const b of this.world.boxesNear(P[a], P[a + 2])) {
          if (!(P[a] > b.min.x && P[a] < b.max.x && P[a + 2] > b.min.z && P[a + 2] < b.max.z && P[a + 1] < b.max.y + 0.006 && P[a + 1] > b.min.y)) continue;
          // into the top, or splashed on whichever side it came through
          const top = b.max.y + 0.006 - P[a + 1], dx0 = P[a] - b.min.x, dx1 = b.max.x - P[a], dz0 = P[a + 2] - b.min.z, dz1 = b.max.z - P[a + 2];
          const side = Math.min(dx0, dx1, dz0, dz1);
          if (V[a + 1] < 0 && top < side + 0.02) { P[a + 1] = b.max.y + 0.006; surf = 4; room = Math.max(0.01, side * 1.3); }
          else {
            if (side === dx0) { P[a] = b.min.x - 0.006; surf = 3; } else if (side === dx1) { P[a] = b.max.x + 0.006; surf = 2; }
            else if (side === dz0) { P[a + 2] = b.min.z - 0.006; surf = 1; } else { P[a + 2] = b.max.z + 0.006; surf = 0; }
            // (it doesn't hang out past the corners)
            room = Math.max(0.01, 1.2 * Math.min(surf < 2 ? Math.min(dx0, dx1) : Math.min(dz0, dz1), b.max.y - P[a + 1]));
          }
          break;
        }
      }
      if (surf >= 0 || this.life[i] <= 0) {
        if (surf >= 0 && surf < 5 && !this.spark[i] && (surf === 4 || P[a + 1] < this.wallH)) this.land(i, surf, room);
        this.life[i] = 0;
      } else live++;
    }
    this.alive = live;
  }
  land(i, surf, room) {
    const a = i * 3, P = this.pos, V = this.vel, x = P[a], y = P[a + 1], z = P[a + 2], s = this.size[i], floor = surf === 4 && y < 0.02;
    if (floor) {
      if (s > 0.0026 && R() < 0.05) this.sound?.('drip', { x, y, z }, Math.min(1, s * 200));
      this.lx[i] = x; this.lz[i] = z; this.lt[i] = clock.value;
      this.floor._wet(x, z, s * 2);
      // the rest of its rope is already down: the line between them
      const j = this.link[i];
      if (s > 0.0026) this.floor.pour(x, z, 0.010 + s * 3.4, 0.20 + s * 26);
      if (j >= 0 && clock.value - this.lt[j] < 0.2) { const dx = this.lx[j] - x, dz = this.lz[j] - z, L = Math.hypot(dx, dz); if (L > 0.012 && L < 0.16) for (let k = 1; k <= 2; k++) this.floor.pour(x + dx * k / 3, z + dz * k / 3, 0.008 + s * 2.2, 0.22); }
    }
    // small ones land as a patch of fine spray, not one each
    if (s < 0.0022) { if (R() < 0.22) this.decal(x, y, z, surf, rr(0.03, 0.075), 0, -1, 0, 6 + Math.floor(R() * 2), room); else if (R() < 0.5) this.decal(x, y, z, surf, rr(0.006, 0.014), V[a], V[a + 1], V[a + 2], -1, room); return; }
    this.decal(x, y, z, surf, (0.010 + s * rr(6, 12)) * (surf < 4 && s > 0.004 ? 1.6 : 1), V[a], V[a + 1], V[a + 2], -1, room);
  }

  // loose pieces: they tumble, slap onto things, slide down walls and leave a trail
  _gibs(h) {
    for (const K of this.gibKinds) for (let i = 0; i < N_GIBS; i++) {
      const g = K.parts[i];
      if (!g) continue;
      const vx = (g.pos.x - g.prev.x) / h, vy = (g.pos.y - g.prev.y) / h, vz = (g.pos.z - g.prev.z) / h, sp = Math.hypot(vx, vy, vz);
      if (g.stick > 0) {
        g.stick -= h; g.pos.y -= h * g.slide; g.prev.copy(g.pos); g.slide *= 1 - h * 0.5;
        if ((g.trail -= h * g.slide) <= 0) { g.trail = 0.05; this.decal(g.wx, g.pos.y + 0.03, g.wz, g.surf, rr(0.03, 0.05), 0, -1, 0, 12 + Math.floor(R() * 3)); }
        if (g.stick <= 0 || g.pos.y < 0.06) { g.stick = 0; g.pinned = false; }
        continue;
      }
      // stopped dead by something upright: the soft ones stay there
      if (!g.hung && g.kind !== 1 && g.pos.y > 0.4 && g.pos.y < this.wallH && Math.hypot(g.vx ?? 0, g.vz ?? 0) > 2 && Math.hypot(vx, vz) < 0.35 * Math.hypot(g.vx, g.vz)) {
        g.hung = true; const xw = Math.abs(g.vx) > Math.abs(g.vz); g.surf = xw ? (g.vx > 0 ? 3 : 2) : g.vz > 0 ? 1 : 0;
        g.wx = g.pos.x + (xw ? Math.sign(g.vx) * (g.r - 0.006) : 0); g.wz = g.pos.z + (xw ? 0 : Math.sign(g.vz) * (g.r - 0.006));
        this.decal(g.wx, g.pos.y, g.wz, g.surf, rr(0.07, 0.12), 0, 0, 0, 4 + Math.floor(R() * 2));
        this.sound?.('slap', g.pos, 0.9);
        if (R() < 0.75) { g.stick = rr(1.5, 6); g.pinned = true; g.slide = rr(0.05, 0.22); g.trail = 0; g.q.copy(SURF_Q[g.surf]).multiply(q2.setFromAxisAngle(v.set(1, 0, 0), Math.PI / 2)); }
      }
      g.vx = vx; g.vz = vz;
      if (g.pos.y < g.r + 0.012) {
        // flat on the floor
        q2.setFromAxisAngle(v.set(0, 1, 0), g.flat); g.q.slerp(q2, Math.min(1, h * 14));
        const dx = g.pos.x - g.x0, dz = g.pos.z - g.z0;
        if (dx * dx + dz * dz > 0.0016) { if (g.kind !== 1 && sp < 6 && g.down) this.smear(g.x0, g.z0, g.pos.x, g.pos.z, g.shape[0] * 0.55, 0.45); g.x0 = g.pos.x; g.z0 = g.pos.z; g.down = true; }
        if (g.kind !== 1 && !g.slapped) { g.slapped = true; this.sound?.('slap', g.pos, Math.min(1, g.shape[0] * 25)); }
        if (!g.settled && sp < 0.15) { g.settled = true; if (g.kind !== 1) this.pour(g.pos.x, 0.02, g.pos.z, 0.35, g.shape[0] * 1.15); }
      } else {
        const w = g.w.length();
        if (w > 0.01) g.q.premultiply(q2.setFromAxisAngle(v.copy(g.w).divideScalar(w), w * h));
        g.x0 = g.pos.x; g.z0 = g.pos.z; g.down = false; if (sp > 0.6) g.settled = false;
      }
    }
  }

  // Bodies come apart into a lot of small pieces that look the same from one body to the next: organs, raw ends, torn
  // skin. Hand one over here and it stays where it is, moving with whatever it's on, but all of them are drawn together.
  get ghost() { return GHOST; }
  share(o) { o.pooled = true; if (o.material !== GHOST) { o.userData.realM = o.material; this.shared.push({ o, g: o.geometry, m: o.material }); o.material = GHOST; } return o; }
  _shared() {
    if (!this.shared.length && !this.pooled) return;
    for (const P of this.pools.values()) P.n = 0;
    let keep = 0;
    for (const r of this.shared) {
      const o = r.o;
      if (o.material !== GHOST) continue;   // it's been given a look of its own
      if (o.geometry !== r.g) { o.material = r.m; continue; }   // or a shape
      let top = o, seen = true; for (; top.parent; top = top.parent) if (!top.visible || top.userData.unseen) seen = false;   // [gore2] (unseen: shown.js)
      if (top !== this.scene) { o.material = r.m; continue; }   // gone
      this.shared[keep++] = r;
      if (!seen) continue;
      o.updateWorldMatrix(true, false); let g = r.g; const E = o.matrixWorld.elements, I = this.shown.eye;
      const D2 = VIEW.on ? (E[12] - I.x) ** 2 + (E[13] - I.y) ** 2 + (E[14] - I.z) ** 2 : 0; if (D2 > VIEW.organ ** 2) g = (D2 > VIEW.tiny ** 2 ? tinyOf(g) : null) ?? liteOf(g) ?? g;   // [gore2] fewer corners from further off
      let P = this.pools.get(g);
      if (!P) { const i = new THREE.InstancedMesh(o.userData.tint ? tintPool(g, 64) : g, r.m, 64); i.frustumCulled = false; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(i); this.pools.set(g, P = { i, n: 0 }); }
      if (P.i.material !== r.m || P.n >= 64) { o.material = r.m; keep--; continue; }
      const q = o.userData.tint; if (q) { const A = P.i.geometry.attributes, k = P.n * 3; if (A.iSkin.array[k] !== Math.fround(q[0]) || A.iSkin.array[k + 1] !== Math.fround(q[1]) || A.iCloth.array[k] !== Math.fround(q[3]) || A.iCloth.array[k + 1] !== Math.fround(q[4])) { A.iSkin.setXYZ(P.n, q[0], q[1], q[2]); A.iCloth.setXYZ(P.n, q[3], q[4], q[5]); A.iSkin.needsUpdate = A.iCloth.needsUpdate = true; } }
      P.i.setMatrixAt(P.n++, o.matrixWorld);
    }
    this.shared.length = keep; this.pooled = keep > 0;
    for (const P of this.pools.values()) { P.i.count = P.n; P.i.visible = P.n > 0; if (P.n) touch(P.i.instanceMatrix, 0, P.n); }
  }

  // something that can wait a frame or two (see blood.js)
  later(f) { later(f); }
  sync() {
    catchUp(); this.warming?.();
    this._shared();
    // fire
    let n = 0;
    for (let i = 0; i < N_FIRE; i++) {
      if (this.flife[i] <= 0) continue;
      const t = this.flife[i] / this.fmax[i], s = this.fsize[i];
      m4.makeScale(s, s, s).setPosition(this.fpos[i * 3], this.fpos[i * 3 + 1], this.fpos[i * 3 + 2]);
      this.fireMesh.setMatrixAt(n, m4);
      this.fireMesh.setColorAt(n++, t > 0.65 ? fireCol.setRGB(1, 0.85, 0.35) : t > 0.35 ? fireCol.setRGB(1, 0.42, 0.08) : t > 0.15 ? fireCol.setRGB(0.55, 0.1, 0.03) : fireCol.setRGB(0.12, 0.11, 0.1));
    }
    this.fireMesh.count = n; this.fireMesh.visible = n > 0;
    if (n) { touch(this.fireMesh.instanceMatrix, 0, n); touch(this.fireMesh.instanceColor, 0, n); }

    // blood in the air
    n = 0;
    if (this.alive > 0) {
      const { aA, aB, aHot } = this.drops.geometry.attributes, A = aA.array, B = aB.array, H = aHot.array, P = this.pos, V = this.vel, T = this.thin;
      for (let i = 0; i < N_DROPS; i++) {
        if (this.life[i] <= 0 || n >= N_CARD) continue;
        const a = i * 3, o = n * 4, s = this.size[i], j = this.link[i];
        A[o] = P[a]; A[o + 1] = P[a + 1]; A[o + 2] = P[a + 2];
        if (j >= 0) {
          const b = j * 3, L = Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
          T[i] = 1 / Math.sqrt(1 + L * 0.35 / Math.max(0.002, s * 2));   // the same blood, drawn out
          const ra = s * T[i], rb = this.size[j] * T[j];
          if (L > 0.010 && n < N_CARD - 2) {
            // bent through a point in the middle, so it's a curve and not sticks
            const jj = this.link[j], e = jj >= 0 && this.life[jj] > 0 ? jj * 3 : b, c = this.kid[i] >= 0 && this.link[this.kid[i]] === i && this.life[this.kid[i]] > 0 ? this.kid[i] * 3 : a;
            const mx = 0.5625 * (P[a] + P[b]) - 0.0625 * (P[c] + P[e]), my = 0.5625 * (P[a + 1] + P[b + 1]) - 0.0625 * (P[c + 1] + P[e + 1]), mz = 0.5625 * (P[a + 2] + P[b + 2]) - 0.0625 * (P[c + 2] + P[e + 2]), rm = (ra + rb) * (L > 0.04 ? 0.30 : 0.42);
            A[o + 3] = ra; B[o] = mx; B[o + 1] = my; B[o + 2] = mz; B[o + 3] = rm; H[n] = 0; n++;
            A[o + 4] = mx; A[o + 5] = my; A[o + 6] = mz; A[o + 7] = rm; B[o + 4] = P[b]; B[o + 5] = P[b + 1]; B[o + 6] = P[b + 2]; B[o + 7] = rb;
          } else { A[o + 3] = ra; B[o] = P[b]; B[o + 1] = P[b + 1]; B[o + 2] = P[b + 2]; B[o + 3] = rb; }
        } else {
          // on its own: a drop, drawn out by how far it goes while you look
          const ex = this.spark[i] ? 0.018 : 0.0042, sx = V[a] * ex, sy = V[a + 1] * ex, sz = V[a + 2] * ex, L = Math.hypot(sx, sy, sz), k = L > 0.04 ? 0.04 / L : 1, w = s / Math.sqrt(1 + L * k * 0.16 / s);
          T[i] += (1 - T[i]) * 0.2;
          A[o + 3] = w; B[o] = P[a] - sx * k; B[o + 1] = P[a + 1] - sy * k; B[o + 2] = P[a + 2] - sz * k; B[o + 3] = w * 0.35;
        }
        H[n++] = this.spark[i];
      }
      if (n) { touch(aA, 0, n); touch(aB, 0, n); touch(aHot, 0, n); }
    }
    this.drops.geometry.instanceCount = n; this.drops.visible = n > 0;

    n = 0;
    const { aA, aB, aC } = this.sheets.geometry.attributes;
    for (const s of this.sh) {
      if (s.t >= 1) continue;
      const grow = s.cell === 3 ? 0.35 + 0.65 * (1 - (1 - s.t) ** 2) : 0.25 + 0.75 * (1 - (1 - s.t) ** 2.4), L = s.size * grow;
      aA.setXYZW(n, s.p.x, s.p.y, s.p.z, s.wide * (0.4 + 0.6 * grow)); aB.setXYZW(n, s.d.x * L, s.d.y * L, s.d.z * L, s.t);
      aC.setXYZW(n, (s.cell & 1) * 0.5, (s.cell >> 1) * 0.5, s.flip, s.k); n++;
    }
    if (n) { touch(aA, 0, n); touch(aB, 0, n); touch(aC, 0, n); }
    this.sheets.geometry.instanceCount = n; this.sheets.visible = n > 0;

    // marks: only the new ones are sent
    if (this.decalFrom >= 0) {
      const first = this.decalFrom, k = Math.min(this.decalN, N_DECALS - first), rest = this.decalN - k;
      for (const a of [this.decals.instanceMatrix, this.cells]) { touch(a, first, k); if (rest > 0) touch(a, 0, rest); }
      this.decalFrom = -1; this.decalN = 0;
    }
    this.decals.count = this.decalTop; this.decals.visible = this.decalTop > 0;

    for (const K of this.gibKinds) {
      let top = 0;
      for (let i = 0; i < N_GIBS; i++) {
        const g = K.parts[i];
        if (!g) continue;
        top = i + 1;
        if (g.rest && g.settled) continue;   // it hasn't moved
        m4.compose(g.pos, g.q, sc.set(g.shape[0], g.shape[1], g.shape[2]));
        K.mesh.setMatrixAt(i, m4); K.mesh.instanceMatrix.needsUpdate = true;
      }
      K.mesh.count = top; K.mesh.visible = top > 0;
    }
    const now = performance.now(), dt = Math.min(0.1, (now - (this.was ?? now)) / 1000); this.was = now;
    this.floor.update(Math.max(dt, 0.011));
  }

  // Once, while the game loads: make everything the first drop of blood will need.
  // a bit of every kind of blood, out of sight
  _spill() {
    const at = new V3(0, -30, 0), up = new V3(0, 1, 0), was = this.blood; this.blood = 1;
    this.rope(at, up, 1, 0.1, 4, 0.004); this.sheet(at, up, 0.1); this.mist(at, up, 0.1); this.decal(0, -30, 0, 4, 0.05);
    for (const c of [BONE, BRAIN, MEAT[0], 0xdcb58f]) this.gib(at, c);
    this.sync(); this.blood = was;
  }
  // one of everything that needs drawing a first time: the same material on the same kind of thing only counts once
  _firsts(renderer, groups) {
    const had = this.warmHad ??= new Set(), out = [];
    for (const g of groups) g.traverse(o => {
      if (!o.material || !o.geometry) return;
      for (const m of [].concat(o.material)) { const p = renderer.properties.get(m).currentProgram; if (!p) continue; const k = [p.id, m.blending, m.side, m.depthWrite, m.depthTest, m.colorWrite, m.transparent, o.type, ...Object.entries(o.geometry.attributes).map(([n, a]) => n + (a.isInterleavedBufferAttribute ? 'i' + a.offset : '') + a.itemSize + a.normalized + a.array.BYTES_PER_ELEMENT)].join(); if (had.has(k)) continue; had.add(k); out.push(o); }
    });
    return out;
  }
  _stand(o) { const u = o.userData; o.userData = {}; const c = o.clone(false); o.userData = u; if (o.isBatchedMesh) for (const k of ['isBatchedMesh', '_matricesTexture', '_multiDrawStarts', '_multiDrawCounts', '_multiDrawCount']) c[k] = o[k]; c.visible = true; c.frustumCulled = false; c.matrixAutoUpdate = false; c.matrix.makeTranslation(0, -60, 0); return c; }
  // On the loading screen: do as much of that as there's time for, with the bar moving. tick(0..1) draws a frame of it
  // They're drawn in the loading screen's own frames (boot calls boot.warm), then covered by it: what the chip makes is only
  // good for the very screen or headset it was drawn to
  async warmUp(renderer, scene, camera, tick, boot, most = 10000) {
    const t0 = performance.now(), left = () => performance.now() - t0 < most, list = this.warmList, all = list.length, hid = scene.children.filter(o => !o.isLight && o.visible); let first = true, ran = false, n = 1;
    const fit = o => [].concat(o.material).every(m => renderer.properties.get(m).currentProgram?.isReady());   // (what's ready can be drawn while the chip's still building the rest)
    boot.warm = () => {
      ran = true; const t = performance.now();
      if (n <= 0 && first) { first = false; this._spill(); renderer.render(scene, camera); this.clear(); return; }
      const bg = scene.background; if (n > 0) scene.background = null; for (const o of hid) o.visible = false;
      while (list.length && performance.now() - t < 10) { const i = n > 0 ? list.findIndex(fit) : 0; if (i < 0) break; const c = this._stand(list.splice(i, 1)[0]); scene.add(c); try { renderer.render(scene, camera); } catch (e) { console.error(e); } c.removeFromParent(); }
      for (const o of hid) o.visible = true; scene.background = bg;
    };
    while ((n > 0 || list.length || first) && left()) { ran = false; n = this.warmLeft(); await tick(0.5 * (1 - n) + 0.5 * (1 - list.length / Math.max(1, all))); if (!ran && !renderer.xr.isPresenting) boot.warm(); }   // (a slow chip, the first time ever: the rest gets done while you play)
    boot.warm = null; this.warmTook = performance.now() - t0;
  }
  // [gore2] what the loading screen had no time for, a slow chip's first time: one of them every third of a second while the menu's up, and as
  // many as are ready behind the picture that covers a map being built (which waits for them a few seconds longer if it has to)
  warmMenu(renderer, scene, camera, front) {
    const list = this.warmList, t = performance.now(); if (!list?.length || front.mode === 'intro') return; const load = front.mode === 'loading';
    if (load && this.warmHeld !== front.loadMap) { this.warmHeld = front.loadMap; this.warmMost = front.loadMin + 6; } if (load && front.built) front.loadMin = Math.max(front.loadMin, Math.min(this.warmMost, front.loadT + 0.4));
    if (!load && t - (this.warmAt ?? 0) < 340) return; const fit = o => [].concat(o.material).every(m => renderer.properties.get(m).currentProgram?.isReady()); let hid = null;
    for (let n = 0; n < (load ? 8 : 1) && performance.now() - t < 12; n++) { for (let j = list.length - 1; j >= 0; j--) if ([].concat(list[j].material).some(m => !renderer.properties.get(m).currentProgram)) list.splice(j, 1);   // (thrown away since)
      const i = list.findIndex(fit); if (i < 0) break; hid ??= scene.children.filter(o => !o.isLight && o.visible); for (const o of hid) o.visible = false; const c = this._stand(list.splice(i, 1)[0]); scene.add(c); try { renderer.render(scene, camera); } catch (e) { console.error(e); } c.removeFromParent(); this.warmAt = performance.now(); }
    if (hid) for (const o of hid) o.visible = true;
  }
  // [gore2] a mirror's or a security screen's picture isn't the same kind as the eye's, and a chip may have to get everything ready again for it
  // (that was the lab's first fight). So behind the first map's loading picture each thing that's drawn wherever it is (blood in the air, the pools of
  // stumps and organs) is drawn once to a tiny one, one a frame
  warmGlass(renderer, scene, front) {
    if (this.glass === null || front.mode !== 'loading' || !this.warmAll) return;
    const G = this.glass ??= { list: [this.drops, this.sheets, this.decals, ...this.gibKinds.map(K => K.mesh), ...this.warmAll.filter(o => o.isInstancedMesh || o.isBatchedMesh || !o.frustumCulled)], most: front.loadMin + 2, cam: new THREE.OrthographicCamera(), rt: Object.assign(new THREE.WebGLRenderTarget(16, 16), { isXRRenderTarget: true }) };
    G.rt.texture.colorSpace = THREE.SRGBColorSpace; if (front.built) front.loadMin = Math.max(front.loadMin, Math.min(G.most, front.loadT + 0.3));
    let o; while ((o = G.list.shift()) && [].concat(o.material).some(m => renderer.properties.get(m).currentProgram?.isReady() === false)); if (!o) { G.rt.dispose(); this.glass = this.warmAll = null; return; }
    let c; if (o.isInstancedMesh) { c = new THREE.InstancedMesh(o.geometry, o.material, 1); c.setMatrixAt(0, new THREE.Matrix4()); if (o.instanceColor) c.setColorAt(0, gibCol); c.frustumCulled = false; c.position.y = -60; } else c = this._stand(o);
    const g = o.geometry, n = g.instanceCount, hid = scene.children.filter(q => !q.isLight && q.visible), bg = scene.background, xr = renderer.xr.enabled, was = renderer.getRenderTarget(); for (const q of hid) q.visible = false; scene.background = null; if (g.isInstancedBufferGeometry) g.instanceCount = Math.max(1, Math.min(n, 4)); scene.add(c);
    try { renderer.xr.enabled = false; renderer.setRenderTarget(G.rt); renderer.render(scene, G.cam); } catch (e) { console.error(e); }
    renderer.setRenderTarget(was); renderer.xr.enabled = xr; c.removeFromParent(); if (c.isInstancedMesh) c.dispose(); if (g.isInstancedBufferGeometry) g.instanceCount = n; scene.background = bg; for (const q of hid) q.visible = true;
  }
  // groups: people who've had everything done to them (Dummy.rehearse), out of sight. Their materials are only asked for
  // here, so the map never waits: the chip builds them while you're already playing, and a little each frame makes sure
  // every one's been used once before the first fight needs it.
  warm(renderer, scene, camera, groups = []) {
    this.warming?.(true);
    // stumps, organs and rags are drawn all together (share): so that's how they have to be made ready, not one by one
    if (groups.length && !this.warmPool) {
      const had = new Map(this.shared.map(r => [r.o, r.m])), kinds = new Set(), mine = new Set(), G = this.warmPool = new THREE.Group();
      for (const g of groups) g.traverse(o => {
        if (!o.pooled) return; mine.add(o); const m = had.get(o) ?? o.material, k = o.geometry.uuid + m.uuid; o.material = GHOST;
        if (kinds.has(k) || m === GHOST) return; kinds.add(k); const i = new THREE.InstancedMesh(o.geometry, m, 1); i.setMatrixAt(0, new THREE.Matrix4()); i.frustumCulled = false; G.add(i);
      });
      this.shared = this.shared.filter(r => !mine.has(r.o));
    }
    // [gore2] in the order a fight needs them: wounds, guts and stumps, then people being shot, cut and beaten, then what only a few of them wear
    if (groups.length) groups = [...new Set([this.warmShown, this.warmPool, ...groups])].filter(Boolean);
    this._spill();
    if (!this.floorReady) { this.floorReady = true; this.floor.pour(0, 0, 0.05, 0.3); this.floor.turn = 0; this.floor.update(0.1); this.floor.dryT = 99; this.floor.update(0.1); this.floor.dryT = 99; this.floor.update(0.1); }   // (blood landing, then drying)
    renderer.compile(scene, camera);   // the map's own first
    const P = renderer.info.programs; for (const g of groups) renderer.compile(g, camera, scene);
    const list = this.warmList = [...(this.warmList ?? []), ...this._firsts(renderer, groups)]; if (this.glass !== null) this.warmAll = [...new Set([...(this.warmAll ?? []), ...list])];
    this.clear();
    // (kept from map to map: they all share the same lights and the same kind of fog, so usually there's nothing new)
    const seen = this.warmSeen ??= new WeakSet(), t0 = performance.now(); let step = 0, wait = 2, last = null;
    const away = () => { if (last) { last.removeFromParent(); last = null; } };
    // only once the chip's finished them all: ask about one too soon and it waits for everything in front of it
    const ready = () => { for (const p of P) if (!seen.has(p) && !p.isReady()) return performance.now() - t0 > 60000; const t = performance.now(); for (const p of P) if (!seen.has(p)) { p.getUniforms(); p.getAttributes(); seen.add(p); if (performance.now() - t > 1.5) return false; } return true; };
    this.warmLeft = () => { let n = 0, all = 0; for (const p of P) { all++; if (!seen.has(p) && !p.isReady()) n++; } return n / Math.max(1, all); };
    this.warming = stop => {
      away(); if (stop) { this.warming = null; return; }
      if (wait-- > 0) return;
      if (step === 0) { if (ready()) step = 1; }
      else if (list.length) { scene.add(last = this._stand(list.shift())); wait = 1;   // each of them really drawn, for one frame, far under the floor
      } else if (ready()) { this.warming = null; this.warmTook = performance.now() - t0; }
    };
  }

  clear() {
    this.life.fill(0); this.alive = 0; this.link.fill(-1);
    this.emitters.length = 0; this.jets.length = 0;
    for (const s of this.sh) s.t = 1;
    this.decalNext = this.decalTop = 0; this.decalFrom = -1; this.decalN = 0;
    for (const K of this.gibKinds) for (let i = 0; i < N_GIBS; i++) { const g = K.parts[i]; if (g) g.gone = true; K.parts[i] = null; }
    this.floor.clear();
    this.world.removeBody(this.gibBody);
  }
}
