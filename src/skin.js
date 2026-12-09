// Skin that can be pulled off. You pinch the edge of a wound and pull: the skin
// lifts in a strip, the raw muscle under it is laid bare as it goes, and when
// it runs out (or you yank it) the strip comes away.
import * as THREE from '../vendor/three.module.js';
import { Particle } from './physics.js?v=54';
import { underSkinMat, cuffSkinMat } from './insides.js?v=54';

const V3 = THREE.Vector3, POINTS = 7, STEPS = 3, ACROSS = 6;
const a = new V3(), b = new V3(), c = new V3(), n = new V3(), n2 = new V3(), side = new V3(), tan = new V3(), q = new THREE.Quaternion();
const cr = (p, r, s, t, k) => 0.5 * (2 * r + (s - p) * k + (2 * p - 5 * r + 4 * s - t) * k * k + (3 * r - p - 3 * s + t) * k * k * k);

// part: { mesh, bone (null = trunk), head }. Trunks and heads are in their own unscaled
// space; limbs are in metres. surf(p, out) moves p onto the surface and writes which way is out.
export class Peel {
  // start: where on the part. round: the whole way round a limb, from its cut end, along dir (+1 or -1 in y)
  constructor(d, part, start, surf, max, width, round = 0) {
    this.d = d; this.part = part; this.surf = surf; this.round = round; this.off = false; this.time = 0;
    this.k = part.mesh === d.headMesh || part.mesh === d.torsoMesh ? d.s : 1;   // its own space -> metres
    this.start = start.clone(); this.front = start.clone(); this.normal = new V3(); this.n0 = new V3();
    surf(this.front, this.normal); this.start.copy(this.front); this.n0.copy(this.normal);
    this.dir = round ? new V3(0, round, 0) : null;
    this.width = width; this.max = max; this.len = 0.012; this.taut = 0; this.rip = 0; this.out = 0;
    this.slot = d.soaks.get(part.mesh).peelSlot();
    this.show();

    const w = d.world, at = this.world(this.front, a);
    this.chain = [];
    for (let i = 0; i < POINTS; i++) {
      const p = new Particle(at.x, at.y, at.z, 0.012, 1.6);
      p.body = d; p.name = 'skin'; p.detached = true; p.noSelf = true; p.ghost = i < 3; p.pinned = i === 0;   // the first one is the hinge
      w.add(p); d.all.push(p); this.chain.push(p);
    }
    this.sticks = [];
    for (let i = 1; i < POINTS; i++) { const s = w.stick(this.chain[i - 1], this.chain[i], { len: 0.004, body: d }); d.sticks.push(s); this.sticks.push(s); }
    this.end = this.chain[POINTS - 1];

    // the strip: the outside of the skin (or the cloth with it) on one face, its raw underside on the other
    this.rings = (POINTS - 1) * STEPS + 1;
    const W = ACROSS + 1, uv = [], idx = [], g = this.geo = new THREE.BufferGeometry();
    this.rough = Array.from({ length: this.rings }, () => [0.86 + Math.random() * 0.28, 0.86 + Math.random() * 0.28]);
    for (let j = 0; j < this.rings; j++) for (let i = 0; i < W; i++) uv.push(0.04 + i / ACROSS * 0.5, 0.02 + j / (this.rings - 1) * 0.96);
    for (let j = 0; j + 1 < this.rings; j++) for (let i = 0; i < ACROSS; i++) { const k = j * W + i; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    this.pos = new THREE.BufferAttribute(new Float32Array(this.rings * W * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(this.rings * W * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = part.mesh.material;
    this.skin = new THREE.MeshLambertMaterial({ color: part.head ? d.skin : m.color, map: part.head ? null : m.map, side: THREE.FrontSide });
    this.mesh = new THREE.Group();
    for (const mat of [this.skin, underSkinMat]) { const x = new THREE.Mesh(g, mat); x.frustumCulled = false; this.mesh.add(x); }
    d.group.add(this.mesh);
    if (round) {
      // what's come off so far, turned inside out and bunched up round the limb
      const pos = [], cu = [], ci = [], R = 7, S = 26;
      for (let j = 0; j <= R; j++) for (let x = 0; x <= S; x++) {
        const t = j / R, A = x / S * Math.PI * 2, fold = 0.06 * Math.sin(t * 13 + Math.sin(A * 2) * 1.5) + 0.035 * Math.sin(A * 5 + t * 6), r = 1 + 0.20 * Math.sin(t * Math.PI * 0.62) + fold * Math.min(1, t * 3);
        const y = t * (1 + (t > 0.8 ? 0.16 * Math.sin(A * 7) * Math.sin(A * 3 + 1) : 0));
        pos.push(Math.cos(A) * r, y, Math.sin(A) * r); cu.push(x / S, 0.03 + t * 0.94);
      }
      for (let j = 0; j < R; j++) for (let x = 0; x < S; x++) { const k0 = j * (S + 1) + x; ci.push(k0, k0 + S + 1, k0 + 1, k0 + 1, k0 + S + 1, k0 + S + 2); }
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setIndex(ci); cg.computeVertexNormals();
      this.cuff = new THREE.Mesh(cg, cuffSkinMat); part.mesh.add(this.cuff);
    }
    this.across = new V3(1, 0, 0);
  }
  world(p, o) { const m = this.part.mesh; return o.copy(p).multiplyScalar(this.k).applyQuaternion(m.quaternion).add(m.position); }
  local(p, o) { const m = this.part.mesh; return o.copy(p).sub(m.position).applyQuaternion(q.copy(m.quaternion).invert()).divideScalar(this.k); }
  // tell the part's shader how far it has got
  show() {
    const s = this.d.soaks.get(this.part.mesh);
    if (!s) return;
    if (this.round) { a.set(0, this.start.y, 0); b.set(0, this.front.y, 0); s.peel(this.slot, a, b, this.width, true); }
    else s.peel(this.slot, this.start, this.front, this.width, false);
  }
  // One tick. Returns how far it tore this time (metres).
  update(h) {
    this.time += h;
    if (this.off) return 0;
    const d = this.d, m = this.part.mesh;
    if (!m.visible || d.skeleton || !d.soaks.has(m)) { this.release(); return 0; }
    const root = this.chain[0], hinge = this.world(this.front, a);
    root.pos.copy(hinge); root.prev.copy(hinge);
    let tore = 0;
    this.taut = 0;
    if (this.end.pinned) {
      const pull = b.subVectors(this.end.pos, hinge), dist = pull.length(), extra = dist - this.len * 1.04;
      if (!this.dir || (!this.round && this.len < 0.03)) {
        // it goes whichever way you first pull it
        this.local(this.end.pos, c).sub(this.start);
        const up = c.dot(this.normal);
        c.addScaledVector(this.normal, -up);
        if (this.part.bone && !this.part.head) c.set(0, c.y, 0);   // along a limb, not across it
        if (c.length() > 0.018) this.dir = c.clone().normalize();
        else if (!this.dir && up > 0.06) this.dir = new V3(0, this.part.bone && !this.part.head ? (this.start.y > 0 ? -1 : 1) : -1, 0);
      }
      this.taut = Math.max(0, extra);
      // only if you're pulling it up or onwards, not back over what's already bare
      const onward = this.dir && (c.copy(pull).applyQuaternion(q.copy(m.quaternion).invert()).normalize(), c.dot(this.dir) * 0.75 + c.dot(this.normal) * 0.66 > (this.round ? -0.4 : 0.12));
      if (onward && extra > 0.006) {
        // it resists, then goes in little jerks
        this.rip += h * (0.5 + extra * 9);
        const give = Math.min(extra * 0.6, (0.12 + extra * 2.2) * h * (0.35 + 1.3 * Math.abs(Math.sin(this.rip * 9))));
        tore = this.advance(give / this.k) * this.k;
        // and drags whatever it's fixed to
        pull.normalize().multiplyScalar(Math.min(0.9, extra * 9));
        for (const p of this.part.bone && !this.part.head ? [this.part.bone.a, this.part.bone.b] : this.part.head ? [d.p.head] : [d.p.chest, d.p.pelvis]) if (!p.pinned) p.push(pull, h);
      }
      if (this.len > 0.05 && (extra > 0.36 || (this.done && extra > 0.10))) { this.tear(); }
    }
    for (const s of this.sticks) s.len = this.len / (POINTS - 1);
    return tore;
  }
  advance(step) {
    if (this.done) return 0;
    const before = c.copy(this.front).clone();
    this.front.addScaledVector(this.dir, step);
    this.surf(this.front, this.normal);
    if (!this.round) { this.dir.addScaledVector(this.normal, -this.dir.dot(this.normal)); if (this.dir.lengthSq() > 1e-6) this.dir.normalize(); }
    const went = this.front.distanceTo(before);
    this.len += went * this.k;
    if (went < step * 0.15 || this.front.distanceTo(this.start) >= this.max || (!this.round && this.normal.dot(this.n0) < (this.part.head ? -0.15 : 0.3))) this.done = true;
    this.show();
    return went;
  }
  tear() { if (this.off) return; this.release(); this.torn = true; }
  // it isn't fixed to anything any more
  release() {
    if (this.off) return;
    this.off = true;
    if (this.cuff) this.cuff.visible = false;
    this.chain[0].pinned = false; for (const p of this.chain) p.ghost = false;
  }
  sync() {
    const C = this.chain, P = this.pos.array, N = this.nor.array, W = ACROSS + 1, last = this.rings - 1;
    if (!this.off) {
      n.copy(this.normal).applyQuaternion(this.part.mesh.quaternion);
      if (this.dir) { a.copy(this.dir).applyQuaternion(this.part.mesh.quaternion); this.across.crossVectors(a, n); if (this.across.lengthSq() > 1e-6) this.across.normalize(); }
    }
    if (this.cuff && !this.off) {
      const r = Math.hypot(this.front.x, this.front.z);
      this.cuff.position.set(0, this.front.y, 0);
      this.cuff.scale.set(r * 1.01, this.round * Math.min(0.045, 0.006 + this.len * 0.42), r * 1.01);
    }
    side.copy(this.across);
    const half = this.round ? Math.min(0.11, this.width * (this.off ? 2.3 : 1.25)) : this.width * this.k * 0.95, steady = this.off ? 1 : 0;
    for (let j = 0; j < this.rings; j++) {
      const s = j / STEPS, i = Math.min(POINTS - 2, Math.floor(s)), k = s - i;
      const p0 = C[Math.max(0, i - 1)].pos, p1 = C[i].pos, p2 = C[i + 1].pos, p3 = C[Math.min(POINTS - 1, i + 2)].pos;
      a.set(cr(p0.x, p1.x, p2.x, p3.x, k), cr(p0.y, p1.y, p2.y, p3.y, k), cr(p0.z, p1.z, p2.z, p3.z, k));
      tan.subVectors(p2, p1); if (tan.lengthSq() < 1e-10) tan.copy(n2.set(0, 1, 0)); tan.normalize();
      side.addScaledVector(tan, -side.dot(tan));
      if (side.lengthSq() < 1e-6) side.set(tan.y, tan.z, -tan.x).addScaledVector(tan, -(tan.y * tan.x + tan.z * tan.y - tan.x * tan.z));
      side.normalize(); n2.crossVectors(tan, side);
      // full width at the hinge, narrower at the end you're holding, and curling in on itself
      const t = j / last, wide = half * (1 - 0.5 * t * t) * (this.round ? 1 - 0.45 * t : 1), curl = (this.round && this.off ? 1.15 : 0.35) + 0.5 * t * (1 + steady);
      for (let x = 0; x < W; x++) {
        const u = x / ACROSS * 2 - 1, rag = u === 0 ? 1 : 1 + (this.rough[j][u > 0 ? 1 : 0] - 1) * Math.abs(u) ** 3, ang = u * curl, o = (j * W + x) * 3;
        const sx = Math.sin(ang) / curl * wide * rag, sz = -(1 - Math.cos(ang)) / curl * wide;
        P[o] = a.x + side.x * sx + n2.x * sz; P[o + 1] = a.y + side.y * sx + n2.y * sz; P[o + 2] = a.z + side.z * sx + n2.z * sz;
        const nx = Math.sin(ang), nz = Math.cos(ang);
        N[o] = side.x * nx + n2.x * nz; N[o + 1] = side.y * nx + n2.y * nz; N[o + 2] = side.z * nx + n2.z * nz;
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  dispose() { this.cuff?.removeFromParent(); this.cuff?.geometry.dispose(); this.mesh.removeFromParent(); this.geo.dispose(); this.skin.dispose(); }
}
