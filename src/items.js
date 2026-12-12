// Loose things lying round a map: cans, toys, tools, power tools, boxes. Hundreds of
// them, so they cost nothing until something happens to them. Asleep, an item is
// just a picture in its batch. Touch it, grab it, shoot it or blow it up and it
// wakes: four particles held rigid carry it, it falls, tumbles and gets thrown, and
// once it has lain still a moment it goes back to sleep where it ended up.
import * as THREE from '../vendor/three.module.js';
import { Particle } from './physics.js?v=57';

const V3 = THREE.Vector3, MAX_AWAKE = 40;
const t1 = new V3(), t2 = new V3(), t3 = new V3(), mb = new THREE.Matrix4(), mq = new THREE.Quaternion(), mv = new V3();

export class Items {
  // setTransform(item, pos, quat): moves an item's picture (mapkit's setItemTransform)
  constructor(world, setTransform) { this.world = world; this.set = setTransform; this.list = []; this.awake = []; }
  load(items) { this.clear(); this.list = items ?? []; for (const it of this.list) { it.parts = null; it.still = 0; it.held = null; it.home = { p: it.pos.clone(), q: it.quat.clone() }; } }
  clear() { for (const it of [...this.awake]) this.sleep(it); this.list = []; this.awake = []; }

  wake(it) {
    if (it.parts) return;
    if (this.awake.length >= MAX_AWAKE) {   // too many moving: settle the one that's most nearly at rest
      let old = null, best = Infinity;
      for (const o of this.awake) { if (o.held) continue; const k = (o.speed ?? 0) * 4 - (o.still ?? 0); if (k < best) { best = k; old = o; } }
      if (old) this.sleep(old);
    }
    const h = it.half, r = Math.max(0.012, Math.min(0.11, h.x, h.y, h.z));
    const e = new V3(Math.max(0, h.x - r), Math.max(0, h.y - r), Math.max(0, h.z - r));
    // four corners of a tetrahedron inside its box (a flat thing gets a flat square)
    it.local = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(([x, y, z]) => new V3(x * e.x, y * e.y, z * e.z));
    if (e.y < 0.004) it.local = [[1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]].map(([x, y, z]) => new V3(x * e.x, 0, z * e.z));
    if (e.x < 0.004 && e.z < 0.004) it.local = [[0, 1, 0], [0, -1, 0], [0.002, 0, 0], [0, 0, 0.002]].map(([x, y, z]) => new V3(x, y * e.y, z));
    const inv = 1 / Math.max(0.05, it.mass ?? 1) * 1.2;
    it.parts = it.local.map(l => {
      const p = new Particle(0, 0, 0, r, Math.min(4, inv));
      p.pos.copy(l).applyQuaternion(it.quat).add(it.pos); p.prev.copy(p.pos); p.body = it; p.item = it; p.bounce = 0.15;
      this.world.add(p);
      return p;
    });
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) this.world.stick(it.parts[i], it.parts[j], { body: it });
    // the frame: three of them, and where they sit in the item
    const [a, b, c] = it.local;
    t1.subVectors(b, a).normalize(); t2.subVectors(c, a); t2.addScaledVector(t1, -t2.dot(t1)).normalize(); t3.crossVectors(t1, t2);
    it.LbT = new THREE.Matrix4().makeBasis(t1, t2, t3).transpose();
    let fa = 0, fb = 1, far = -1;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = it.local[i].distanceTo(it.local[j]); if (d > far) { far = d; fa = i; fb = j; } }
    this.world.rods.push({ a: it.parts[fa], b: it.parts[fb], r, body: it, skip: () => !!it.held });
    it.still = 0; this.awake.push(it);
  }
  sleep(it) {
    if (!it.parts) return;
    for (const p of it.parts) p.pinned = false;
    this.world.removeBody(it);
    it.parts = null; it.held = null;
    this.awake.splice(this.awake.indexOf(it), 1);
  }
  // where the particles have taken it
  _place(it) {
    const [a, b, c] = it.parts;
    t1.subVectors(b.pos, a.pos).normalize(); t2.subVectors(c.pos, a.pos); t2.addScaledVector(t1, -t2.dot(t1)).normalize(); t3.crossVectors(t1, t2);
    mb.makeBasis(t1, t2, t3).multiply(it.LbT);
    it.quat.setFromRotationMatrix(mb);
    it.pos.copy(it.local[0]).applyQuaternion(it.quat).negate().add(a.pos);
    this.set(it, it.pos, it.quat);
  }
  update(dt) {
    for (const it of [...this.awake]) {
      if (it.held) continue;
      this._place(it);
      let v = 0;
      for (const p of it.parts) v = Math.max(v, p.pos.distanceToSquared(p.prev));
      v = Math.sqrt(v) / Math.max(1e-4, this.world.dt);
      it.prevSpeed = it.speed ?? 0; it.speed = v;   // (the speed just before a hit slowed it)
      it.still = v < 0.06 ? it.still + dt : 0;
      if (it.pos.y < -2) { this.sleep(it); if (it.home) { it.pos.copy(it.home.p); it.quat.copy(it.home.q); this.set(it, it.pos, it.quat); } continue; }
      if (it.still > 1.2) this.sleep(it);
    }
  }
  // the nearest item within reach of a point
  nearest(p, reach = 0.12) {
    let best = null, bd = Infinity;
    for (const it of this.list) {
      const h = it.half, d = p.distanceTo(it.pos) - Math.min(0.5, Math.max(h.x, h.y, h.z));
      if (d < reach && d < bd) { bd = d; best = it; }
    }
    return best;
  }
  // along a pointing ray, for pulling things to you
  alongRay(o, d, range = 6, off = 0.25) {
    let best = null, bt = Infinity;
    for (const it of this.list) {
      mv.subVectors(it.pos, o); const t = mv.dot(d);
      if (t < 0 || t > range) continue;
      const miss = mv.addScaledVector(d, -t).length() - Math.max(it.half.x, it.half.y, it.half.z);
      if (miss < off && t < bt) { bt = t; best = it; }
    }
    return best;
  }
  // held in a hand: it follows the hand exactly, keeping how it was picked up
  grab(it, hpos, hquat) {
    this.wake(it);
    it.held = true;
    it.hq = null; it.spin?.set(0, 0, 0);
    for (const p of it.parts) p.pinned = true;   // the hand has it: physics mustn't move it (it used to fling them off the map)
    mq.copy(hquat).invert();
    it.relPos = it.pos.clone().sub(hpos).applyQuaternion(mq);
    it.relQuat = mq.clone().multiply(it.quat);
  }
  hold(it, hpos, hquat, dt = 1 / 72) {
    // how fast the wrist is turning (rad/s), smoothed, for spin when it's let go
    if (it.hq) {
      mq.copy(it.hq).invert().premultiply(hquat); if (mq.w < 0) { mq.x = -mq.x; mq.y = -mq.y; mq.z = -mq.z; mq.w = -mq.w; }
      const ang = 2 * Math.acos(Math.min(1, mq.w)), sn = Math.sqrt(Math.max(1e-9, 1 - mq.w * mq.w));
      t3.set(mq.x / sn, mq.y / sn, mq.z / sn).multiplyScalar(ang / Math.max(1e-3, dt));
      (it.spin ??= new V3()).lerp(t3, 0.5); if (it.spin.length() > 25) it.spin.setLength(25);
    }
    (it.hq ??= new THREE.Quaternion()).copy(hquat);
    it.quat.copy(hquat).multiply(it.relQuat);
    it.pos.copy(it.relPos).applyQuaternion(hquat).add(hpos);
    for (let i = 0; i < 4; i++) { const p = it.parts[i]; p.pinned = true; p.pos.copy(it.local[i]).applyQuaternion(it.quat).add(it.pos); p.prev.copy(p.pos); }
    this.set(it, it.pos, it.quat);
  }
  // let go with the hand's velocity (m/s)
  release(it, vel, spin = it.spin) {
    it.held = false; it.still = 0; it.hq = null;
    if (!it.parts) return;
    const dt = this.world.dt, v = mv.copy(vel); if (v.length() > 14) v.setLength(14);
    for (let i = 0; i < 4; i++) {
      const p = it.parts[i]; p.pinned = false;
      p.pos.copy(it.local[i]).applyQuaternion(it.quat).add(it.pos);
      p.prev.copy(p.pos).addScaledVector(v, -dt);
      if (spin && spin.lengthSq() > 1) { t1.subVectors(p.pos, it.pos); t2.crossVectors(spin, t1); p.prev.addScaledVector(t2, -dt); }   // a flick of the wrist spins it
    }
  }
  // a blast or a shot: wake what's near and throw it
  push(at, radius, strength) {
    for (const it of this.list) {
      const d = it.pos.distanceTo(at);
      if (d > radius) continue;
      this.wake(it);
      const k = strength * (1 - d / radius);
      mv.subVectors(it.pos, at).normalize().multiplyScalar(k / Math.max(0.3, it.mass ?? 1)); mv.y += k * 0.3;
      for (const p of it.parts ?? []) p.prev.addScaledVector(mv, -this.world.dt);
    }
  }
  // fast things moving through sleeping items knock them about
  disturb(particles) {
    if (!this.list.length) return;
    for (const p of particles) {
      if (p.pinned || p.item) continue;
      const vx = p.pos.x - p.prev.x, vy = p.pos.y - p.prev.y, vz = p.pos.z - p.prev.z;
      if (vx * vx + vy * vy + vz * vz < (1.2 * this.world.dt) ** 2) continue;
      for (const it of this.list) {
        if (it.parts) continue;
        const h = it.half;
        if (Math.abs(p.pos.x - it.pos.x) < h.x + p.r + 0.02 && Math.abs(p.pos.y - it.pos.y) < h.y + p.r + 0.02 && Math.abs(p.pos.z - it.pos.z) < h.z + p.r + 0.02) this.wake(it);
      }
    }
  }
}
