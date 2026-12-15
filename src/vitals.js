// What keeps a body going, and what a wound does to it: organs that can be hit,
// a limited amount of blood, breath, and pain that doesn't just go away.
import * as THREE from '../vendor/three.module.js';
import { segSeg } from './physics.js?v=64';
import { liteOf, setLite } from './shown.js?v=64';   // [gore2]
import { ANATOMY, organShape, organMat, Opening, GutTube, wrapWound, woundMats, pressIn, tornMat } from './insides.js?v=64';

const V3 = THREE.Vector3;
const a = new V3(), b = new V3(), c = new V3(), dir = new V3(), out = new V3(), q = new THREE.Quaternion(), Z = new V3(0, 0, 1);
const SPINE = [new V3(0, -0.27, -0.062), new V3(0, 0.30, -0.062)], AORTA = [new V3(-0.008, -0.15, -0.036), new V3(-0.008, 0.13, -0.030)];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const sstep = (x, lo, hi) => { const t = clamp((x - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
const FAINT = 0.3, EMPTY = 0.13;
const PALE_SKIN = new THREE.Color(0x9aa09f), PALE_FACE = new THREE.Color(0xa3acb0);

export class Vitals {
  constructor(d) {
    this.d = d;
    this.blood = 1;            // 1 = full, 0.3 = passes out, 0.13 = dead
    this.air = 1;
    this.pain = 0;             // what it feels like right now
    this.ache = 0;             // what it settles down to: this hardly heals
    this.agony = 0;            // seconds left of being able to do nothing but hurt
    this.part = {};            // how badly each limb is hurt, 0..1
    this.belly = 0;            // how badly the trunk is
    this.hurt = {};            // organ -> times hit
    this.gone = new Set();     // organs that have burst or been pulled out
    this.leaks = [];           // wounds that visibly bleed
    this.tethers = [];
    this.beat = Math.random(); this.breath = Math.random() * 6;
    this.heartT = -1; this.vomitT = 0; this.vomits = 0; this.coughT = 3; this.groanT = 1.5; this.clutchT = 0; this.tries = 0; this.flareT = 4;
    this.legsDead = false; this.armsDead = false;
    this.broken = {};          // 'lLeg', 'rArm'...
    this.ribs = { l: 0, r: 0 }; this.breathT = 1;
    this.cut = null; this.organs = {}; this.paleAt = -1; this.lookT = 0;
  }
  // the dead don't feel much, and bosses shrug most of it off
  get tough() { return this.d.boss ? 0.2 : this.d.mute ? 0.35 : 1; }
  get level() { return Math.min(1, Math.max(this.pain, this.ache)); }
  get weak() { return sstep(this.blood, 0.85, 0.42); }
  // how much of their strength is left
  get strength() { return (1 - 0.45 * this.level) * (1 - 0.6 * this.weak) * (0.45 + 0.55 * this.air); }
  // in no state to fight
  get helpless() { return !this.d.boss && (this.armsDead || this.agony > 0 || this.level > 0.8 || this.air < 0.45 || this.blood < 0.5 || this.heartT >= 0 || this.vomitT > 0); }
  get cantStand() { return !this.d.boss && (this.legsDead || this.blood < 0.45 || this.heartT > 0.7 || Math.max(this.leg('l'), this.leg('r')) > 0.97); }
  leg(s) { return this.broken[s + 'Leg'] ? 1 : Math.max(this.part[s + 'Thigh'] ?? 0, this.part[s + 'Shin'] ?? 0); }
  arm(s) { return this.broken[s + 'Arm'] ? 1 : Math.max(this.part[s + 'UpperArm'] ?? 0, this.part[s + 'Forearm'] ?? 0); }

  // something hurt. amount: about 0.15 for a pistol round, 0.5 for something awful
  feel(amount, bone = null) {
    if (!this.d.alive) return;
    const n = amount * this.tough;
    this.pain = Math.min(this.d.boss ? 0.5 : 1.35, this.pain + n);
    this.ache = Math.min(this.d.boss ? 0.35 : 0.95, this.ache + n * 0.7);
    this.agony = Math.max(this.agony, Math.min(9, this.tough * (0.8 + 9 * amount)));
    if (bone && bone.name !== 'head') { const k = bone.name.replace(/2/g, ''); this.part[k] = Math.min(1, (this.part[k] ?? 0) + n * 1.35); }
    else if (!bone) this.belly = Math.min(1, this.belly + n * 0.85);
    this.groanT = Math.min(this.groanT, 1.6 + Math.random() * 1.5);
  }

  // ---- wounds ------------------------------------------------------------
  toTorso(p, o) { const m = this.d.torsoMesh; return o.copy(p).sub(m.position).applyQuaternion(q.copy(m.quaternion).invert()).divideScalar(this.d.s); }
  toWorld(p, o) { const m = this.d.torsoMesh; return o.copy(p).multiplyScalar(this.d.s).applyQuaternion(m.quaternion).add(m.position); }

  // Called for every wound. point and way are in the world, pos and n (the spot on
  // the surface, and straight out of it) in the part's own space.
  wounded(bone, point, way, kind, big, cluster, hits, mesh, pos, n, up) {
    const d = this.d, sev = kind === 'bullet' ? 0.28 + (big ? 0.22 : 0) + Math.min(cluster, 7) * 0.05 : kind === 'stab' ? 0.45 : big ? 0.5 : 0.32;
    this.feel(bone?.name === 'head' ? sev * 0.7 : sev, bone);
    const spot = bone && bone.name !== 'head' ? pos : pos.clone().multiplyScalar(d.s);
    this.leak(mesh, spot, n, kind === 'slash' ? 0.5 : 0.3 + 0.1 * Math.min(cluster, 4) + (big ? 0.2 : 0));
    if (bone) { if (bone.name !== 'head') {
      this.artery(bone, point, way, kind, mesh, pos, n);
      // heavy rounds smash the bone; lighter ones sometimes do
      if (kind === 'bullet' && Math.random() < (big ? 0.6 : 0.12)) d.breakBone(bone, pos.y / bone.len + 0.5, true);
    } return; }
    if (d.split || d.skeleton || !d.torsoMesh.visible) return;
    this.toTorso(point, a); dir.copy(way).applyQuaternion(q).normalize();
    // how far in it reaches, and how wide a path it tears
    const reach = kind === 'bullet' ? 0.6 : kind === 'stab' ? 0.16 : 0.02 + Math.min(hits, 4) * 0.018 + (big ? 0.03 : 0);
    const wide = kind === 'bullet' ? 0.004 + (big ? 0.012 : 0) + Math.min(cluster, 7) * 0.004 : 0.004;
    // (a bullet's point is somewhere along its path, not on the skin)
    const back = kind === 'bullet' ? 0.25 : kind === 'stab' ? 0.08 : 0.01;
    if (kind === 'slash') { dir.copy(n).negate(); a.copy(pos); }
    a.addScaledVector(dir, -back); b.copy(a).addScaledVector(dir, back + reach);
    const from = a.clone(), to = b.clone();
    for (const name in ANATOMY) if (!this.gone.has(name) && this.through(name, from, to, wide)) this.pierce(name, from, to, big || cluster >= 4);
    if (segSeg(from, to, AORTA[0], AORTA[1]) < (0.009 + wide) ** 2) this.pierce('aorta', from, to);
    if (kind !== 'slash' && segSeg(from, to, SPINE[0], SPINE[1]) < (0.019 + wide) ** 2) this.pierce('spine', from, to, false, SPINE[0].y + segSeg.t * 0.57);
    // enough damage in one place and there's a hole right through to the inside
    const s = d.s;
    if (kind === 'bullet') {
      if (cluster >= 3) this.open(pos, pos, 0.016 + 0.0065 * Math.min(cluster, 8), 0.085, cluster >= 6);   // (a whole shotgun load in one place goes right through)
      else if (hits >= (big ? 2 : 4)) this.open(pos, pos, big ? 0.03 : 0.02, 0.075);
      const far = cluster >= 6 ? 0.045 : big && cluster === 1 ? 0.024 : 0;
      if (far) { const p = this.exit(from, to); if (p) this.open(p, p, far, 0.085, cluster >= 6); }
    } else if (kind === 'slash' && hits >= (big ? 2 : 3)) {
      c.copy(up).multiplyScalar(0.045 + (big ? 0.03 : 0));
      this.open(b.copy(pos).sub(c).clone(), pos.clone().add(c), 0.010 + (big ? 0.006 : 0), 0.04);
    } else if (kind === 'stab' && hits >= 4) this.open(pos, pos, 0.016, 0.03);
  }
  // does the line from A to B go through this organ?
  through(name, A, B, wide) {
    const o = ANATOMY[name], [rx, ry, rz] = o.r;
    a.set((A.x - o.at[0]) / (rx + wide), (A.y - o.at[1]) / (ry + wide), (A.z - o.at[2]) / (rz + wide));
    b.set((B.x - o.at[0]) / (rx + wide), (B.y - o.at[1]) / (ry + wide), (B.z - o.at[2]) / (rz + wide));
    c.set(0, 0, 0);
    return segSeg(a, b, c, c) < 0.8;
  }
  // where a line leaves the body
  exit(A, B, least = 0.1) {
    const g = this.d.torsoMesh.geometry, P = g.attributes.position, I = g.index;
    if (!I) return null;
    let best = -1; const A0 = new V3(), B0 = new V3(), C0 = new V3(), ray = new THREE.Ray(A, B.clone().sub(A).normalize()), hit = new V3();
    for (let k = 0; k < I.count; k += 3) {
      A0.fromBufferAttribute(P, I.getX(k)); B0.fromBufferAttribute(P, I.getX(k + 1)); C0.fromBufferAttribute(P, I.getX(k + 2));
      if (ray.intersectTriangle(A0, B0, C0, false, hit)) best = Math.max(best, hit.distanceTo(A));
    }
    return best > least ? ray.at(best, new V3()) : null;
  }
  // A big artery runs down the inside of every arm and leg. Find it and it pumps.
  artery(bone, point, way, kind, mesh, pos, n) {
    if (this.leaks.some(k => k.mesh === mesh && k.pump)) return;
    const side = bone.name[0] === 'l' ? 1 : -1, big = /Thigh|UpperArm/.test(bone.name), x0 = side * bone.r * 0.45, z0 = bone.r * 0.15;
    let hit;
    if (kind === 'slash') hit = n.x * side > 0.35;
    else {
      q.copy(mesh.quaternion).invert();
      a.copy(point).sub(mesh.position).applyQuaternion(q); dir.copy(way).applyQuaternion(q);
      const l = Math.hypot(dir.x, dir.z);
      hit = l > 0.1 && Math.abs((x0 - a.x) * dir.z - (z0 - a.z) * dir.x) / l < bone.r * 0.3;
    }
    // an arm takes minutes; the big one in the thigh doesn't
    if (hit) this.leak(mesh, pos, n, 1, bone.leg ? (big ? 0.042 : 0.022) : big ? 0.0028 : 0.0018, true);
  }
  // size: how much you see. loss: blood lost a second, on top of ordinary bleeding. pump: spurts with the heart.
  leak(mesh, pos, n, size, loss = 0, pump = false) {
    if (!mesh) return;
    this.leaks.push({ mesh, pos: pos.clone(), n: n.clone(), size, loss, pump, t: 0, seed: Math.random() * 6 });
    if (this.leaks.length > 7) { const i = this.leaks.findIndex(k => !k.pump && !k.loss); this.leaks.splice(i < 0 ? 0 : i, 1); }
  }

  // ---- organs --------------------------------------------------------------
  pierce(name, A, B, burst = false, height = 0) {
    const d = this.d, n = this.hurt[name] = (this.hurt[name] ?? 0) + 1;
    const kind = ANATOMY[name]?.kind ?? name;
    if (this.organs[name]) this.mark(name, A, B);
    if (d.boss) { if (n === 1) d.hp -= d.maxHp * (kind === 'heart' ? 0.08 : 0.025); if (d.hp <= 0) d.die(); return; }
    if (d.alive) switch (kind) {
      case 'heart':
        if (this.heartT < 0) { this.heartT = 0; this.pain = 1.3; this.ache = 0.95; }
        break;
      case 'aorta': if (n === 1) { this.loss = (this.loss ?? 0) + 0.1; this.feel(0.4); } break;
      case 'lung': this.feel(0.25); this.loss = (this.loss ?? 0) + 0.008; if (n === 1) { this.coughT = 3.2; this.breathT = Math.min(this.breathT, 0.7); } break;
      case 'liver': this.feel(0.35); this.loss = (this.loss ?? 0) + 0.02; break;
      case 'kidney': this.feel(0.45); this.loss = (this.loss ?? 0) + 0.008; break;
      case 'stomach': this.feel(0.4); this.loss = (this.loss ?? 0) + 0.005; if (n === 1) { this.vomits = 2; this.nextVomit = 1.2 + Math.random(); } break;
      case 'guts': this.feel(0.35); this.loss = (this.loss ?? 0) + 0.004; break;
      case 'spine':
        if (d.mute && n < 2) break;
        // below the break nothing works any more
        if (!this.legsDead) { this.legsDead = true; d.knockdown(1.5); d.downT = Math.min(d.downT, 1.5); this.sayLegs = 0.9; }
        if (height > 0.17) { this.armsDead = true; d.downT = 99; }
        break;
    }
    if (kind !== 'aorta' && kind !== 'spine' && (burst ? n >= 2 : n >= 4) && kind !== 'guts') this.burst(name);
  }
  lungs() { return ['lungL', 'lungR'].reduce((k, n) => k + (this.gone.has(n) ? 1 : Math.min(1, (this.hurt[n] ?? 0) * 0.6)), 0); }
  // how many of a kind are still inside
  left(kind) { return Object.keys(ANATOMY).filter(n => ANATOMY[n].kind === kind && !this.gone.has(n)).length; }
  // a wound drawn on the organ itself
  mark(name, A, B) {
    const m = this.organs[name], o = ANATOMY[name];
    if (m.children.length > 5 || o.kind === 'guts') return;
    dir.subVectors(B, A).normalize(); a.fromArray(o.at).sub(A);
    const along = a.dot(dir); a.copy(A).addScaledVector(dir, along).sub(b.fromArray(o.at));   // where it passes closest, seen from the organ's middle
    const r = o.r, n = new V3(a.x / r[0] - dir.x * 0.8, a.y / r[1] - dir.y * 0.8, a.z / r[2] - dir.z * 0.8).normalize();
    const pos = new V3(n.x * r[0], n.y * r[1], n.z * r[2]), turn = new THREE.Quaternion().setFromUnitVectors(Z, n), mat = woundMats[1][Math.floor(Math.random() * 3)];
    const g = wrapWound(organShape(name), pos, turn, 0.026, 0.026);
    if (!g) return;
    const w = new THREE.Mesh(g, mat); w.position.copy(pos); w.quaternion.copy(turn); w.renderOrder = 2; m.add(w);
  }
  burst(name) {
    if (this.gone.has(name)) return;
    this.gone.add(name);
    if (this.organs[name]) { this.drop(this.organs[name]); delete this.organs[name]; }
    this.toWorld(a.fromArray(ANATOMY[name].at), out);
    if (this.cut) { const p = out.clone(); this.d.fx.gibs(p, 3, [0x8a0f0f, 0x6e0a0a, 0x7a1414], 0.5); this.d.fx.spray(p, dir.set(0, 0.3, 1).applyQuaternion(this.d.torsoMesh.quaternion), 18, 3, 0.8); }
    if (ANATOMY[name].kind === 'heart') this.heartT = Math.max(this.heartT, 3.5);
  }
  drop(m) { for (const w of m.children) w.geometry.dispose(); m.removeFromParent(); }

  // Something heavy landed on the trunk (p: where, in its own space). Up on the chest
  // ribs go, and a broken rib can go into the lung behind it; lower down, things rupture.
  battered(p, force) {
    const d = this.d, side = p.x < 0 ? 'l' : 'r', lung = side === 'l' ? 'lungL' : 'lungR';
    let cracked = 0;
    if (p.y > -0.07) {
      for (let k = force; k > 0 && this.ribs[side] < 8; k -= 0.5) if (Math.random() < k) { this.ribs[side]++; cracked++; }
      this.feel(0.12 + 0.2 * cracked);
      if (cracked && p.y > 0.0 && !this.gone.has(lung) && Math.random() < 0.05 * this.ribs[side] + 0.02 * cracked) { this.pierce(lung, p, a.set(0, p.y, 0).clone()); this.cough(14); }
      if (cracked && Math.abs(p.x) < 0.05 && p.z > 0 && force > 1.2 && Math.random() < 0.3) this.pierce('heart', p, b.set(0, p.y, 0).clone());
    } else {
      this.feel(0.3 * force);
      for (const n of ['liver', 'stomach', 'guts', 'kidneyL', 'kidneyR']) if (!this.gone.has(n) && Math.random() < 0.3 * force && c.fromArray(ANATOMY[n].at).distanceTo(p) < 0.14) this.pierce(n, p, a.set(0, p.y, 0).clone());
    }
    return cracked;
  }

  // ---- holes ---------------------------------------------------------------
  // Tear the trunk open from A to B (both in the torso's space).
  open(A, B, r, most = 0.085, thru = false) {
    const d = this.d;
    if (!d.constructor.gore.guts || d.split || d.skeleton || !d.torsoMesh.visible || d.burnT > 5) return false;
    this.openUp();
    this.cut.add(A, B, r, most, thru); this.look_(); const fl = d.fleshes?.get(d.torsoMesh); if (fl && !fl.cutIn) { fl.cutIn = true; fl.rewire(); }
    // wounds that were there have gone with the skin
    d.wounds = d.wounds.filter(w => w.decal.parent !== d.torsoMesh || this.cut.edge(w.decal.position) > 0.006 || d._dropWound(w));
    a.addVectors(A, B).multiplyScalar(0.5);
    d.soak(d.torsoMesh, a.x, a.y, a.z, 0.10 + r);
    out.set(a.x, 0, a.z).normalize();
    this.leak(d.torsoMesh, a.clone().multiplyScalar(d.s), out, 0.9);
    this.feel(0.25);
    return true;
  }
  // [gore2] everything behind the skin of the trunk, ready to be seen. The wall of muscle is the beaten one if there is one.
  look_() { if (this.cut) this.cut.wall.visible = !this.d.fleshes?.get(this.d.torsoMesh)?.under; }
  openUp() {
    const d = this.d; if (!d.constructor.gore.guts || d.split || d.skeleton || !d.torsoMesh.visible || d.burnT > 5) return;
    if (!this.cut) {
      this.cut = new Opening(d.torsoMesh, d.soaks.get(d.torsoMesh), d.constructor.cage);
      this.bendCage();
      for (const name in ANATOMY) {
        if (this.gone.has(name) || (name === 'guts' && d.gutted) || (name === 'heart' && d.heartOut)) continue;
        const m = this.organs[name] = new THREE.Mesh(organShape(name), organMat(name));
        m.position.fromArray(ANATOMY[name].at); this.cut.group.add(m); d.fx.share(m);   // [gore2] all the bodies' organs are drawn together
      }
    }
    if (!this.root && d.neckMesh.visible) {   // [gore2] the bottom of the neck, from inside: meat, not skin
      const r = d.neckR / d.s; this.toTorso(d.neckMesh.position, a); const top = new THREE.SphereGeometry(1, 14, 10).scale(r * 1.10, 0.062, r * 1.10).translate(a.x, a.y - 0.050, a.z), low = new THREE.SphereGeometry(1, 18, 10).scale(0.145, 0.075, 0.088).translate(0, -0.285, 0);
      const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(Float32Array.of(...top.attributes[k].array, ...low.attributes[k].array), 3)); const nt = top.attributes.position.count; g.setIndex([...top.index.array, ...Array.from(low.index.array, i => i + nt)]);   // (and where the legs come up into it)
      const C = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < C.length; i += 3) { const v = 0.7 + 0.6 * Math.abs(Math.sin(i * 0.37)); C[i] = 0.26 * v; C[i + 1] = 0.022 * v; C[i + 2] = 0.020 * v; } g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      this.root = new THREE.Mesh(g, tornMat); this.cut.group.add(this.root);
    }
    for (const n of ['lUpperArm', 'rUpperArm', 'lThigh', 'rThigh']) { const b = d.bone[n]; if (b?.mesh && !b.severed && !b.lost) d.fx.later(() => { if (!d.gone && b.mesh && !b.severed && !b.lost) d._flesh(b.mesh, 'limb', b)?.inTrunk(); }); }   // [gore2]
    this.look_(); const fl = d.fleshes?.get(d.torsoMesh); if (fl && !fl.cutIn) { fl.cutIn = true; fl.rewire(); }
  }
  // An explosion at c tears out the side that faced it.
  blown(at) {
    const d = this.d;
    this.feel(1, { name: 'head' });
    if (d.split || d.skeleton || !d.torsoMesh.visible) return;
    this.toTorso(at, dir); dir.y *= 0.25;
    const from = new V3(0, Math.random() * 0.32 - 0.14, 0), hit = this.exit(from, from.clone().add(dir), 0.03);
    if (!hit) return;
    this.open(hit, hit, 0.05 + Math.random() * 0.03, 0.1);
    for (const name in ANATOMY) if (!this.gone.has(name) && c.fromArray(ANATOMY[name].at).distanceTo(hit) < 0.1) this.pierce(name, hit, from, true);
  }
  // the organ behind a hole this line (in the world) goes into
  organBehind(o, e) {
    if (!this.cut || !this.d.torsoMesh.visible) return null;
    let best = null, bd = 0.13;
    for (let i = 0; i < this.cut.n; i++) {
      const A = this.toWorld(a.set(this.cut.a[i].x, this.cut.a[i].y, this.cut.a[i].z), new V3()), B = this.toWorld(this.cut.b[i], new V3());
      if (segSeg(o, e, A, B) > ((this.cut.a[i].w + 0.03) * this.d.s) ** 2) continue;
      this.toTorso(A.lerp(B, segSeg.t), c);
      for (const name in this.organs) {
        const k = ANATOMY[name], gap = (Math.hypot((c.x - k.at[0]) / k.r[0], (c.y - k.at[1]) / k.r[1], (c.z - k.at[2]) / k.r[2]) - 1) * Math.min(...k.r);
        if (gap < bd) { bd = gap; best = name; }
      }
    }
    return best;
  }
  // a caved-in chest has a caved-in ribcage behind it
  bendCage() {
    if (!this.cut || !this.d.dents?.length) return;
    if (!this.cage) { const was = this.cut.cage.geometry; this.cage = was.clone(); this.cut.cage.geometry = this.cage; this.bent = 0; const l = liteOf(was); if (l) setLite(this.cage, this.cage2 = l.clone()); }
    for (; this.bent < this.d.dents.length; this.bent++) { const k = this.d.dents[this.bent]; pressIn(this.cage, k.at, a.copy(k.at).setY(0).normalize().negate(), k.depth * 1.15, 0.055); if (this.cage2) pressIn(this.cage2, k.at, a.copy(k.at).setY(0).normalize().negate(), k.depth * 1.15, 0.055); }
    this.cage.computeVertexNormals(); this.cage2?.computeVertexNormals();
  }
  // is this spot (in the world) at one of the holes, close enough to reach in?
  atHole(p, room = 0.05) { return !!this.cut && this.d.torsoMesh.visible && this.cut.edge(this.toTorso(p, c)) < room / this.d.s; }
  // the organ a hand there would close round
  organAt(p, room = 0.05) {
    if (!this.atHole(p, 0.07)) return null;
    this.toTorso(p, c);
    let best = null, bd = room / this.d.s;
    for (const name in this.organs) {
      const o = ANATOMY[name], d = Math.hypot((c.x - o.at[0]) / o.r[0], (c.y - o.at[1]) / o.r[1], (c.z - o.at[2]) / o.r[2]);
      const gap = (d - 1) * Math.min(...o.r);
      if (gap < bd) { bd = gap; best = name; }
    }
    return best;
  }
  // Pull an organ out. Returns the particle to hold. It comes out on its vessels, and they tear if you pull far enough.
  pull(name) {
    const d = this.d;
    if (!this.organs[name] || this.gone.has(name)) return null;
    const kind = ANATOMY[name].kind, m = this.organs[name], at = this.toWorld(a.fromArray(ANATOMY[name].at), new V3());
    this.gone.add(name); delete this.organs[name]; this.drop(m);
    d.fx.spray(at, dir.set(0, 0.2, 1).applyQuaternion(d.torsoMesh.quaternion), 26, 3, 0.8);
    this.feel(0.7); d.bleeding += 1.2;
    if (kind === 'guts') { d.gutted = true; if (d.alive) d.constructor.say(d, 'gutted'); 
      let lip = null, bd = 9; if (this.cut) for (let i = 0; i < this.cut.n; i++) { const k = this.cut.dist(i, c.fromArray(ANATOMY.guts.at)); if (k < bd) { bd = k; lip = this.cut.a[i]; } }   // [gore2] out over the edge of the hole it came from
      return d._rope(at, 11, d.p.pelvis, lip);
    }
    const p = d._organ(kind, at);
    // the vessels it hangs from
    const root = kind === 'heart' || kind === 'lung' ? d.p.chest : d.p.pelvis, chain = [root], sticks = [];
    for (let i = 1; i <= 3; i++) {
      const e = d._extra('gut', out.copy(root.pos).lerp(at, i / 4), 0.012, 1.5); e.noSelf = true;
      chain.push(e);
    }
    chain.push(p);
    for (let i = 1; i < chain.length; i++) { const k = d.world.stick(chain[i - 1], chain[i], { len: 0.07 * d.s, body: d }); d.sticks.push(k); sticks.push(k); }
    const tube = new GutTube(chain, 0.0065); d.group.add(tube.mesh); d.guts.push(tube);
    this.tethers.push({ root, p, chain, stick: sticks[0], tube });
    if (d.alive) {
      if (kind === 'heart') this.heartT = Math.max(0, this.heartT);
      else if (kind === 'lung') { this.coughT = 0.3; this.loss = (this.loss ?? 0) + 0.02; }
      else this.loss = (this.loss ?? 0) + 0.03;
      d.constructor.say(d, 'hurtBad');
    }
    return p;
  }
  // threads of muscle and sinew that stretch between two torn ends, then go one by one
  sinews(A, B, n = 4) {
    const d = this.d;
    for (let k = 0; k < n; k++) {
      const chain = [A], sticks = [];
      for (let i = 1; i <= 2; i++) { const e = d._extra('gut', a.copy(A.pos).lerp(B.pos, i / 3).add(b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.05)), 0.01, 1.8); e.noSelf = e.ghost = true; chain.push(e); }
      chain.push(B);
      for (let i = 1; i < chain.length; i++) { const s = d.world.stick(chain[i - 1], chain[i], { len: 0.035 + Math.random() * 0.05, body: d }); d.sticks.push(s); sticks.push(s); }
      const tube = new GutTube(chain, 0.0022 + Math.random() * 0.0035); d.group.add(tube.mesh); d.guts.push(tube);
      this.tethers.push({ root: A, p: B, chain, stick: sticks[0], tube, most: 0.16 + Math.random() * 0.2, life: 0.12 + Math.random() * 0.4 });
    }
  }
  snap(t) {
    const d = this.d;
    t.stick.dead = true;
    d.world.sticks = d.world.sticks.filter(k => k !== t.stick); d.sticks = d.sticks.filter(k => k !== t.stick);
    t.tube.mesh.removeFromParent(); t.tube.dispose(); d.guts = d.guts.filter(g => g !== t.tube);
    const tube = new GutTube(t.chain.slice(1), t.tube.r); d.group.add(tube.mesh); d.guts.push(tube);
    if (t.life !== undefined) (this.loose ??= []).push({ tube, t: 2 + Math.random() * 2 });   // [gore2] a torn strand doesn't hang about for ever
    d.fx.jet(t.chain[1].pos, dir.subVectors(t.root.pos, t.chain[1].pos).normalize().clone(), t.life === undefined ? 24 : 5, 2.4, 0.5);
    if (t.life === undefined) d.fx.emitter(t.chain[1], 2.5, 20);
    if (t.life === undefined) { d.onTear?.(t.chain[1].pos); this.feel(0.3); if (d.alive) d.bleeding += 0.8; }
  }
  // the body has come apart or burned: nothing left in here to look at
  close() {
    for (const n in this.organs) this.drop(this.organs[n]);
    this.organs = {};
    this.cut?.group && (this.cut.group.visible = false);
    this.leaks = this.leaks.filter(k => k.mesh !== this.d.torsoMesh);
  }
  dispose() { this.root?.geometry.dispose(); for (const n in this.organs) this.drop(this.organs[n]); this.cut?.dispose(); this.cage?.dispose(); }

  // ---- every tick ------------------------------------------------------------
  update(h) {
    const d = this.d, alive = d.alive;
    if (this.loose?.length && (this.loose[0].t -= h) <= 0) { const { tube } = this.loose.shift(); tube.mesh.removeFromParent(); tube.dispose(); d.guts = d.guts.filter(g => g !== tube); }
    if (d.feeds && (this.feedT = (this.feedT ?? 0) - h) <= 0) { this.feedT = 0.03; for (const f of d.feeds) if (d.guts.includes(f.tube)) d._payOut(f); }   // [gore2] hand over hand
    for (let i = this.tethers.length - 1; i >= 0; i--) {
      const t = this.tethers[i];
      if (t.p.gone || t.stick.dead) this.tethers.splice(i, 1);
      else if (t.p.pos.distanceTo(t.root.pos) > (t.most ?? 0.46) * d.s || (t.life !== undefined && (t.life -= h) <= 0)) { this.snap(t); this.tethers.splice(i, 1); }
    }
    const beating = alive && (this.heartT < 0 || this.heartT < 3) && !this.gone.has('heart');
    // the heart races as the blood runs down, then flutters
    const rate = beating ? (1.15 + 0.6 * this.level + 1.1 * this.weak) * (this.heartT >= 0 ? 1.5 : 1) : 0;
    this.beat += rate * h; this.breath += h * (alive ? 1.6 + 2.2 * this.level + 2 * this.lungs() : 0);
    const ph = this.beat % 1, squeeze = beating && ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) : 0;
    this.squeeze = squeeze;
    this.bleed(h, squeeze, alive);
    this.flush(h, alive);
    if ((this.lookT -= h) <= 0) { this.lookT = 0.25; this.look(); }
    if (!alive) return;
    if (d.bleedOut) { this.blood = Math.min(this.blood, Math.max(0.1, d.hp / d.maxHp)); return; }

    // ---- blood
    const size = clamp(d.maxHp / 100, 1, 5) * (d.mute ? 1.3 : 1);
    let loss = d.bleeding * 0.045 + (this.loss ?? 0);
    for (const k of this.leaks) loss += k.loss;
    if (this.heartT >= 0) loss += 0.08;
    if (!d.boss || this.blood > 0.55) this.blood -= loss * h / size;   // a boss never bleeds out completely
    d.bleeding *= Math.exp(-h / 40);                                    // ordinary wounds clot, slowly; arteries don't
    if (this.blood < EMPTY) { d.hp = 0; d.die(); return; }
    if (this.blood < FAINT && d.state !== 'out') { d.state = 'out'; d.outT = 1e9; return; }
    // ---- heart
    if (this.heartT >= 0) {
      this.heartT += h;
      if (this.heartT > 0.7 && d.state === 'stand') { d.state = 'down'; d.downT = 99; }
      if (this.heartT > 4.5) { d.hp = 0; d.die(); return; }
    }
    // ---- breath: each bad lung costs some, and blood in them comes up
    const bad = this.lungs();
    if (bad > 0.1 && !d.boss) {
      // one good lung is just enough to live on, barely
      this.air = Math.max(bad > 1 ? 0 : 0.5, this.air - h * (bad > 1 ? 0.075 : 0.05) * bad * (d.mute ? 0.3 : 1));
      if ((this.breathT -= h) <= 0 && d.state !== 'out') { this.breathT = 5.5 + Math.random() * 5; d.constructor.say(d, 'breath'); this.gasp = 2.6; }
      // fighting for each breath: the chest heaves and the shoulders go up with it
      this.gasp = Math.max(0, (this.gasp ?? 0) - h);
      const pull = Math.sin(this.breath * 1.15) * (0.05 + 0.10 * (1 - this.air) + (this.gasp > 0 ? 0.08 : 0));
      if (!d.heldBy && d.state !== 'out' && pull > 0) for (const k of ['lSh', 'rSh', 'neck', 'chest']) { const p = d.p[k]; if (!p.pinned && !p.detached) p.push(a.set(0, pull, 0), h); }
      if (this.gasp > 0) d.stun = Math.max(d.stun, 0.3);
      if (this.air <= 0.25 && d.state !== 'out') { d.state = 'out'; d.outT = 1e9; }
      if (this.air <= 0) { d.hp = 0; d.die(); return; }
      if ((this.coughT -= h) <= 0 && d.state !== 'out') { this.coughT = 2.2 + Math.random() * 3.5; this.cough(16 + 10 * bad); d.constructor.say(d, 'cough'); d.stun = Math.max(d.stun, 0.35); }
    }
    if (this.vomits > 0 && (this.nextVomit -= h) <= 0) { this.vomits--; this.vomitT = 0.9; this.nextVomit = 5 + Math.random() * 4; d.constructor.say(d, 'retch'); }
    if (this.vomitT > 0) { this.vomitT -= h; if (d.state !== 'out') { this.mouth(a, dir); d.fx.jet(a, dir, 150 * h, 1.5 + Math.random(), 0.22); this.chin(h * 0.06); } }

    // ---- pain: the first shock takes a minute or so to fade, down to an ache that stays
    this.pain = Math.max(0, this.pain - (this.pain - this.ache * 0.9) * h / 28);
    this.agony = Math.max(0, this.agony - h);
    // and it comes back in waves
    if (this.ache > 0.12 && this.agony <= 0 && (this.flareT -= h) <= 0) {
      this.flareT = 3.5 + Math.random() * 6; this.agony = this.tough * (1 + 4 * this.ache) * (0.7 + Math.random() * 0.6);
      this.clutchT = 0; this.groanT = Math.min(this.groanT, 0.3);
    }
    if (this.pain < this.ache) this.pain = Math.min(this.ache, this.pain + h * 0.1);
    this.ache *= Math.exp(-h / 420);
    for (const k in this.part) this.part[k] *= Math.exp(-h / 300);
    this.belly *= Math.exp(-h / 240);
    if (d.state === 'out') return;
    const lv = this.level;
    if (this.sayLegs > 0 && (this.sayLegs -= h) <= 0) d.constructor.say(d, 'legs');
    if ((this.groanT -= h) <= 0 && !d.mute && !d.choked) {
      if (lv > 0.12 || this.weak > 0.3) {
        this.groanT = (this.agony > 0 ? 1.8 + Math.random() * 1.5 : 3 + Math.random() * 5) / (0.6 + 0.7 * lv);
        d.constructor.say(d, d.gutted && Math.random() < 0.25 ? 'holdIn' : this.blood < 0.5 && Math.random() < 0.5 ? 'cold' : loss > 0.03 && Math.random() < 0.3 ? 'bleeding' : lv > 0.6 && Math.random() < 0.45 ? 'groanBad' : 'groan');
      } else this.groanT = 2;
    }
    if (d.state === 'stand' && !d.heldBy) {
      if (this.cantStand) { d.knockdown(1.5); if (this.legsDead) d.downT = Math.min(d.downT, 1.5); }
      // now and then it's too much and their legs go
      else if (d.rise >= 1 && !d.boss && Math.random() < h * (0.10 * Math.max(0, lv - 0.4) + 0.14 * this.weak)) { d.knockdown(1); d.hurtT = 1.2; this.groanT = 0; }
    }
    // writhing about on the floor
    if (d.state === 'down' || d.state === 'crawl') this.writhe(h, lv);
  }
  // Getting up hurts: sometimes they get halfway and drop. Returns true if they stay down.
  failRise() {
    const lv = this.level;
    if (this.d.boss || this.tries > 3 || Math.random() > lv * 0.75 + this.weak * 0.3 - 0.12) { this.tries = 0; return false; }
    this.tries++; this.groanT = 0;
    const up = out.set(0, 1.5, 0), P = this.d.p;
    for (const k of ['chest', 'neck', 'lSh', 'rSh']) if (!P[k].pinned) P[k].push(up, this.d.world.dt);
    return true;
  }
  writhe(h, lv) {
    const P = this.d.p, live = 1 - 0.8 * this.weak;
    if (lv < 0.25) return;
    const limbs = [...(this.armsDead ? [] : ['lElbow', 'rElbow']), ...(this.legsDead ? [] : ['lKnee', 'rKnee', 'lFoot', 'rFoot']), 'head'];
    if (Math.random() < h * 5 * lv) {
      const p = P[limbs[Math.floor(Math.random() * limbs.length)]];
      if (!p.detached && !p.pinned) p.push(a.set(Math.random() - 0.5, 0.3 + Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(1.5 * lv * live), h);
    }
    // curled up round a belly wound
    if (this.belly > 0.25 && !this.legsDead && this.d.state === 'down') for (const k of ['lKnee', 'rKnee']) {
      const p = P[k];
      if (p.detached || p.pinned) continue;
      a.subVectors(P.chest.pos, p.pos).multiplyScalar(0.012 * this.belly * live);
      p.pos.add(a); p.prev.addScaledVector(a, 0.9);
    }
  }
  mouth(p, way) {
    const m = this.d.headMesh;
    p.set(0, -0.055, 0.118).multiplyScalar(this.d.s).applyQuaternion(m.quaternion).add(m.position);
    way.set((Math.random() - 0.5) * 0.3, -0.25, 1).applyQuaternion(m.quaternion).normalize();
  }
  chin(r) {
    const d = this.d;
    this.chinR = Math.min(0.06, (this.chinR ?? 0.022) + r);
    if (!d.headGone) d.soak(d.headMesh, 0, -0.075, 0.098, this.chinR);
    if (this.chinR > 0.05 && !this.bib && !d.split) { this.bib = true; d.soak(d.torsoMesh, 0, 0.24, 0.085, 0.1); }
  }
  cough(n) {
    const d = this.d;
    if (d.headGone || d.headL || d.bone.head.severed || !d.headMesh.visible) return;
    this.mouth(a, dir); d.fx.jet(a, dir, n, 2.3, 0.3); this.chin(0.006);
  }
  // the blood you can see leaving
  bleed(h, squeeze, alive) {
    const press = alive ? clamp((this.blood - 0.1) / 0.6) : 0;
    for (let i = this.leaks.length - 1; i >= 0; i--) {
      const k = this.leaks[i];
      const down = a.copy(k.pos).applyQuaternion(k.mesh.quaternion).add(k.mesh.position).y < 0.42 && this.d.p.pelvis.pos.y < 0.5, trunk = k.mesh === this.d.torsoMesh; k.t += !alive && down ? h * (trunk ? 0.28 : 0.5) : h;   // [gore2]
      const run = k.pump ? (alive ? 1 : Math.max(0, 1 - k.t / 25)) : Math.max(0, 1 - k.t / (alive ? 45 : 14));
      if (run <= 0 || !k.mesh.parent) { this.leaks.splice(i, 1); continue; }
      if (!k.mesh.visible) continue;
      // [gore2] from the trunk it soaks on down into the trousers
      if (k.mesh === this.d.torsoMesh && !this.d.split && (k.leg ?? 0) < 3 && k.t > 1.5 + (k.leg ?? 0) * 2.5) {
        const b = this.d.bone[k.pos.x < 0 ? 'lThigh' : 'rThigh']; k.leg = (k.leg ?? 0) + 1;
        if (b?.mesh && !b.severed && this.d.p.pelvis.pos.y > 0.5) this.d.soak(b.mesh, (Math.random() - 0.5) * 0.06, b.len * (-0.5 + 0.12 * k.leg), k.pos.z < 0 ? -b.r : b.r, 0.045 + 0.03 * Math.min(1, k.size) + 0.012 * k.leg);
      }
      out.copy(k.n).applyQuaternion(k.mesh.quaternion);
      a.copy(k.pos).applyQuaternion(k.mesh.quaternion).add(k.mesh.position);
      if (k.pump && squeeze > 0.05 && press > 0) {
        dir.copy(out); dir.x += 0.25 * Math.sin(this.beat * 0.7 + k.seed); dir.y += 0.3; dir.z += 0.25 * Math.cos(this.beat * 0.6 + k.seed);
        this.d.fx.jet(a, dir.normalize(), 240 * h * squeeze * press, 1.0 + 3.4 * squeeze * press, 0.08);
      }
      // Down on the floor (or close to it) it doesn't fly anywhere: it wells up, runs round the body and pools.
      const low = a.y < 0.42 && this.d.p.pelvis.pos.y < 0.5;
      if (low) {
        const left = Math.max(alive ? 0.15 : 0.45, (this.blood - 0.05) / 0.95) * (trunk ? 2.4 : 1.3);
        this.d.fx.pool(k, a.x + out.x * 0.05, a.y, a.z + out.z * 0.05, h * (k.pump ? 0.16 : 0.035 + 0.075 * k.size) * Math.max(run, 0.25) * (alive ? 0.5 + 0.5 * press : 0.8) * left);
        // dragged, or crawling: a wide wet trail
        if (k.sx === undefined) { k.sx = a.x; k.sz = a.z; }
        const far = Math.hypot(a.x - k.sx, a.z - k.sz);
        if (far > 0.05) { if (far < 0.4 && a.y < 0.3) this.d.fx.smear(k.sx, k.sz, a.x, a.z, 0.05 + 0.05 * Math.min(1, k.size), 0.85); k.sx = a.x; k.sz = a.z; }
      } else k.sx = undefined;
      const rate = (k.pump ? 16 : 11 * k.size * run) * (alive ? 0.4 + 0.6 * press : 0.5) * (low ? 0.25 : 1);
      if (Math.random() < rate * h) { dir.copy(out).multiplyScalar(0.4); dir.y -= 0.6; this.d.fx.jet(a, dir, 1, 0.35, 0.4); }
    }
  }
  // Held by the throat: the face, the ears and the top of the neck go dark and come back when they're let go.
  flush(h, alive) {
    const d = this.d, c = d.bleedOut || d.headGone || d.skeleton ? 0 : d.mus ? d.mus.choking ?? 0 : Math.min(1, (d.chokeT ?? 0) / 4), now = this.red ?? 0; if (!now && c < 0.02) return;
    const to = sstep(c, 0.04, 0.85), v = alive ? now + (to - now) * Math.min(1, h * (to > now ? 2.5 : 1.1)) : Math.max(0, now - h * 0.02);
    this.red = v < 0.004 && to === 0 ? 0 : v; const H = d.soaks.get(d.headMesh), N = d.soaks.get(d.neckMesh) ?? this.neckSoak; if (H) H.flush.value.x = this.red; if (N) N.flush.value.set(this.red, -0.050 * d.s, 0.030 * d.s);
  }
  // the colour drains out of them, and their insides move
  look() {
    const d = this.d, pale = d.skeleton ? 0 : sstep(this.blood, 0.9, 0.3);
    if (Math.abs(pale - this.paleAt) < 0.02) return;
    this.paleAt = pale;
    for (const [m, base] of d.skins) m.color.copy(base).lerp(m === d.headMesh.material ? PALE_FACE : PALE_SKIN, pale * (m === d.headMesh.material ? 0.42 : 0.40));
  }
  sync() {
    const heart = this.organs.heart;
    if (heart) heart.scale.setScalar(1 - 0.16 * (this.squeeze ?? 0));
    const s = Math.sin(this.breath), alive = this.d.alive;
    for (const n of ['lungL', 'lungR']) if (this.organs[n]) this.organs[n].scale.setScalar(alive ? ((this.hurt[n] ?? 0) ? 0.84 + 0.02 * s : 0.97 + 0.05 * s) : 0.86);
  }
}
