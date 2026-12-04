// Blood droplets, splat decals, bleeding stumps and gib chunks.
import * as THREE from '../vendor/three.module.js';
import { Particle, HALF, WALL_H, CEIL } from './physics.js?v=50';
import { chunkGeo, chunkMat, splatGeo, floorSpatMat } from './insides.js?v=50';

const N_DROPS = 800, N_DECALS = 900, N_GIBS = 48, N_FIRE = 360;
const fireCol = new THREE.Color();
const BLOOD = new THREE.Color(0x780303), SPARK = new THREE.Color(0xffd27a).multiplyScalar(4);

// decal orientation per surface: 0 z=-HALF, 1 z=+HALF, 2 x=-HALF, 3 x=+HALF, 4 floor/tabletop
const SURF_Q = [
  new THREE.Quaternion(),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
];

const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), sc = new THREE.Vector3(), q = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1), spinQ = new THREE.Quaternion();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const MEAT = [0x8a0f0f, 0x6e0a0a, 0xa01818, 0x7a1414], gibCol = new THREE.Color();

export class Gore {
  constructor(scene, world) {
    this.world = world;
    this.pos = new Float32Array(N_DROPS * 3);
    this.vel = new Float32Array(N_DROPS * 3);
    this.life = new Float32Array(N_DROPS);
    this.size = new Float32Array(N_DROPS);
    this.spark = new Uint8Array(N_DROPS);
    this.next = 0;

    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5),
      new THREE.MeshPhongMaterial({ specular: 0x9a8080, shininess: 70, emissive: 0x240000 }), N_DROPS);
    this.drops.frustumCulled = false;
    for (let i = 0; i < N_DROPS; i++) { this.drops.setMatrixAt(i, ZERO); this.drops.setColorAt(i, BLOOD); }
    scene.add(this.drops);

    this.decals = new THREE.InstancedMesh(
      splatGeo, floorSpatMat, N_DECALS);
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(N_DECALS * 2), 2);
    this.decals.geometry.setAttribute('aCell', this.cells);
    this.decals.frustumCulled = false;
    for (let i = 0; i < N_DECALS; i++) { this.decals.setMatrixAt(i, ZERO); this.decals.setColorAt(i, BLOOD); }
    this.decalNext = 0;
    scene.add(this.decals);

    this.gibMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, N_GIBS);
    this.gibMesh.frustumCulled = false;
    for (let i = 0; i < N_GIBS; i++) { this.gibMesh.setMatrixAt(i, ZERO); this.gibMesh.setColorAt(i, BLOOD); }
    scene.add(this.gibMesh);
    this.gibParts = new Array(N_GIBS).fill(null);
    this.gibNext = 0;
    this.gibBody = {};

    this.emitters = [];
    // gore level, set from the menu: how much blood and how many chunks
    this.blood = 1; this.gibMult = 1;

    // fire: additive blobs that rise, swell and fade from yellow through red to smoke
    this.fpos = new Float32Array(N_FIRE * 3); this.fvel = new Float32Array(N_FIRE * 3);
    this.flife = new Float32Array(N_FIRE); this.fmax = new Float32Array(N_FIRE); this.fsize = new Float32Array(N_FIRE); this.fhot = new Uint8Array(N_FIRE);
    this.fireNext = 0;
    this.fireMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }), N_FIRE);
    this.fireMesh.frustumCulled = false;
    for (let i = 0; i < N_FIRE; i++) { this.fireMesh.setMatrixAt(i, ZERO); this.fireMesh.setColorAt(i, BLOOD); }
    scene.add(this.fireMesh);
    this.wallH = WALL_H;
  }

  // own: these come out of the player, so they mustn't land on them straight away
  own = false;
  away = new Float32Array(N_DROPS);
  drop(x, y, z, vx, vy, vz, size, spark = false) {
    const i = this.next; this.next = (i + 1) % N_DROPS;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = spark ? 0.35 : 4; this.away[i] = this.own ? 0.22 : 0; this.size[i] = size; this.spark[i] = spark ? 1 : 0;
    this.drops.setColorAt(i, spark ? SPARK : BLOOD);
    this.drops.instanceColor.needsUpdate = true;
  }

  // One beat's worth of a cut artery: a tight jet of fine drops and heavier blobs
  // that stays together in the air, so it lands as a trail of splashes.
  jet(p, dir, n, speed, spread = 0.1) {
    n *= this.blood;
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const s = speed * (0.75 + Math.random() * 0.35), big = Math.random(), a = spread * (1.4 - big);
      this.drop(p.x, p.y, p.z, dir.x * s + (Math.random() - 0.5) * a * s * 2, dir.y * s + (Math.random() - 0.5) * a * s * 2, dir.z * s + (Math.random() - 0.5) * a * s * 2,
        0.0022 + 0.0085 * big * big * big * big + 0.002 * Math.random());
    }
  }
  // n droplets from point p, roughly along dir
  spray(p, dir, n, speed, spread = 0.45) {
    n = Math.round(n * this.blood);
    for (let i = 0; i < n; i++) {
      const s = speed * (0.3 + Math.random() * 0.9);
      this.drop(p.x, p.y, p.z,
        (dir.x + (Math.random() - 0.5) * 2 * spread) * s,
        (dir.y + (Math.random() - 0.5) * 2 * spread) * s + 0.6,
        (dir.z + (Math.random() - 0.5) * 2 * spread) * s,
        0.012 + Math.random() * 0.022);
    }
  }
  sparks(p, n = 5) {
    for (let i = 0; i < n; i++) {
      this.drop(p.x, p.y, p.z, (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 0.012, true);
    }
  }

  // keep bleeding from a physics particle for a while
  emitter(particle, seconds, rate = 40) { if (this.blood > 0) this.emitters.push({ p: particle, t: seconds * Math.min(2, Math.max(0.6, this.blood)), rate: rate * Math.min(2, this.blood), acc: 0 }); }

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

  // palette: hex colours to pick from, so chunks read as meat, skin, bone or brain
  gibs(p, n, palette = MEAT, speed = 1) {
    n = Math.round(n * this.gibMult);
    const h = this.world.dt;
    for (let i = 0; i < n; i++) {
      const k = this.gibNext; this.gibNext = (k + 1) % N_GIBS;
      const old = this.gibParts[k];
      if (old) this.world.particles.splice(this.world.particles.indexOf(old), 1);
      const g = new Particle(p.x + (Math.random() - 0.5) * 0.1, p.y + (Math.random() - 0.5) * 0.1, p.z + (Math.random() - 0.5) * 0.1, 0.03 + Math.random() * 0.03);
      g.body = this.gibBody; g.bounce = 0.2;
      g.setVelocity(v.set((Math.random() - 0.5) * 7 * speed, (1 + Math.random() * 5) * speed, (Math.random() - 0.5) * 7 * speed), h);
      g.spin = Math.random() * 6;
      // ragged, uneven lumps rather than neat cubes
      g.shape = [0.6 + Math.random() * 1.6, 0.5 + Math.random() * 0.9, 0.6 + Math.random() * 1.4];
      this.gibMesh.setColorAt(k, gibCol.setHex(palette[Math.floor(Math.random() * palette.length)]));
      this.gibMesh.instanceColor.needsUpdate = true;
      this.world.add(g);
      this.gibParts[k] = g;
      this.emitter(g, 1.2, 25);
    }
  }

  // vx, vy, vz: how the drop was moving when it landed
  decal(x, y, z, surf, size, vx = 0, vy = 0, vz = 0) {
    const i = this.decalNext; this.decalNext = (i + 1) % N_DECALS;
    const wall = surf < 4;
    q.copy(SURF_Q[surf]);
    // Straight on, a drop makes a round splash. At a slant it makes a long one, with its
    // tail pointing the way it was going. Enough of it on a wall runs down.
    v.set(vx, vy, vz).applyQuaternion(spinQ.copy(q).invert());
    const along = Math.hypot(v.x, v.y), slant = along / Math.max(0.2, Math.abs(v.z));
    const runs = wall && size > 0.045 && Math.random() < 0.45, long = !runs && slant > 1.1;
    const cell = runs ? 3 : long ? 2 : Math.random() < 0.5 ? 0 : 1;
    q.multiply(spinQ.setFromAxisAngle(Z, runs ? (Math.random() - 0.5) * 0.1 : long ? Math.atan2(-v.x, v.y) : Math.random() * 6.28));
    const w = size * (0.7 + Math.random() * 0.6);
    sc.set(w, runs ? w * (1.6 + Math.random() * 1.6) : long ? w * Math.min(2.4, 0.7 + slant * 0.5) : w * (0.85 + Math.random() * 0.3), 1);
    this.cells.setXY(i, (cell & 1) * 0.5, (cell >> 1) * 0.5); this.cells.needsUpdate = true;
    this.decals.setColorAt(i, gibCol.setScalar(0.65 + Math.random() * 0.4));
    this.decals.instanceColor.needsUpdate = true;
    m4.compose(v.set(x, y, z), q, sc);
    this.decals.setMatrixAt(i, m4);
    this.decals.instanceMatrix.needsUpdate = true;
  }

  update(h) {
    for (let i = 0; i < N_FIRE; i++) {
      if (this.flife[i] <= 0) continue;
      this.flife[i] -= h;
      const a = i * 3, drag = Math.max(0, 1 - h * 2.2);
      this.fvel[a] *= drag; this.fvel[a + 2] *= drag; this.fvel[a + 1] = this.fvel[a + 1] * drag + h * 3;
      this.fpos[a] += this.fvel[a] * h; this.fpos[a + 1] += this.fvel[a + 1] * h; this.fpos[a + 2] += this.fvel[a + 2] * h;
      if (this.fpos[a + 1] < 0.05) { this.fpos[a + 1] = 0.05; this.fvel[a + 1] = Math.abs(this.fvel[a + 1]) * 0.2; }
      this.fsize[i] += h * 0.45;
    }
    const g = this.world.gravity * h, lim = HALF - 0.006;
    for (let k = this.emitters.length - 1; k >= 0; k--) {
      const e = this.emitters[k];
      e.t -= h;
      if (e.t <= 0 || e.p.gone) { this.emitters.splice(k, 1); continue; }
      e.acc += e.rate * h;
      while (e.acc >= 1) {
        e.acc -= 1;
        const p = e.p;
        this.drop(p.pos.x, p.pos.y, p.pos.z,
          (p.pos.x - p.prev.x) / h * 0.5 + (Math.random() - 0.5) * 1.6,
          (p.pos.y - p.prev.y) / h * 0.5 + Math.random() * 1.8,
          (p.pos.z - p.prev.z) / h * 0.5 + (Math.random() - 0.5) * 1.6,
          0.012 + Math.random() * 0.02);
      }
    }
    const P = this.pos, V = this.vel;
    for (let i = 0; i < N_DROPS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= h;
      const a = i * 3;
      V[a + 1] += g;
      P[a] += V[a] * h; P[a + 1] += V[a + 1] * h; P[a + 2] += V[a + 2] * h;
      let surf = -1;
      // the game says if it landed on the player
      if (this.away[i] > 0) this.away[i] -= h;
      else if (!this.spark[i] && this.onPlayer?.(P[a], P[a + 1], P[a + 2], V[a], V[a + 1], V[a + 2], this.size[i], h)) { this.life[i] = 0; continue; }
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
          if (V[a + 1] < 0 && top < side + 0.02) { P[a + 1] = b.max.y + 0.006; surf = 4; }
          else if (side === dx0) { P[a] = b.min.x - 0.006; surf = 3; }
          else if (side === dx1) { P[a] = b.max.x + 0.006; surf = 2; }
          else if (side === dz0) { P[a + 2] = b.min.z - 0.006; surf = 1; }
          else { P[a + 2] = b.max.z + 0.006; surf = 0; }
          break;
        }
      }
      if (surf >= 0 || this.life[i] <= 0) {
        if (surf >= 0 && surf < 5 && !this.spark[i] && (surf === 4 || P[a + 1] < this.wallH)) this.decal(P[a], P[a + 1], P[a + 2], surf, this.size[i] * (2.5 + Math.random() * 4) + 0.006, V[a], V[a + 1], V[a + 2]);
        this.life[i] = 0;
      }
    }
  }

  sync(time) {
    for (let i = 0; i < N_FIRE; i++) {
      if (this.flife[i] <= 0) { this.fireMesh.setMatrixAt(i, ZERO); continue; }
      const t = this.flife[i] / this.fmax[i], s = this.fsize[i];
      m4.makeScale(s, s, s).setPosition(this.fpos[i * 3], this.fpos[i * 3 + 1], this.fpos[i * 3 + 2]);
      this.fireMesh.setMatrixAt(i, m4);
      this.fireMesh.setColorAt(i, t > 0.65 ? fireCol.setRGB(1, 0.85, 0.35) : t > 0.35 ? fireCol.setRGB(1, 0.42, 0.08) : t > 0.15 ? fireCol.setRGB(0.55, 0.1, 0.03) : fireCol.setRGB(0.12, 0.11, 0.1));
    }
    this.fireMesh.instanceMatrix.needsUpdate = true; this.fireMesh.instanceColor.needsUpdate = true;
    const P = this.pos;
    for (let i = 0; i < N_DROPS; i++) {
      if (this.life[i] <= 0) { this.drops.setMatrixAt(i, ZERO); continue; }
      const s = this.size[i];
      // drops stretch out along the way they're flying
      const V = this.vel, vl = Math.hypot(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]), st = Math.min(2.6, 1 + vl * 0.3);
      if (vl > 0.3) {
        q.setFromUnitVectors(Z, v.set(V[i * 3] / vl, V[i * 3 + 1] / vl, V[i * 3 + 2] / vl));
        m4.compose(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), q, sc.set(s / Math.sqrt(st), s / Math.sqrt(st), s * st));
      } else m4.makeScale(s, s, s).setPosition(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      this.drops.setMatrixAt(i, m4);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < N_GIBS; i++) {
      const g = this.gibParts[i];
      if (!g) continue;
      q.setFromAxisAngle(v.set(0.5, 0.7, 0.3).normalize(), g.spin + g.pos.x * 4 + g.pos.z * 4);
      sc.set(g.r * g.shape[0], g.r * g.shape[1], g.r * g.shape[2]);
      m4.compose(g.pos, q, sc);
      this.gibMesh.setMatrixAt(i, m4);
    }
    this.gibMesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.emitters.length = 0;
    for (let i = 0; i < N_DECALS; i++) this.decals.setMatrixAt(i, ZERO);
    this.decals.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < N_GIBS; i++) {
      const g = this.gibParts[i];
      if (g) { g.gone = true; this.gibMesh.setMatrixAt(i, ZERO); }
      this.gibParts[i] = null;
    }
    this.world.removeBody(this.gibBody);
  }
}
