// The map kit's bake (MapKit.finish), cut into slices: a new floor is lit while the lift is still moving, a few
// milliseconds a frame, so the headset never stops for it. The same sums as mapkit.js in the same order (that
// file stays as it is): the shadows, the dark corners, the grime, the lit-up loose props.
import * as THREE from '../../vendor/three.module.js';
import { propParts } from '../props.js?v=65';
const _c = new THREE.Color();

function* bake(k) {
  k.finished = true;
  const t0 = performance.now(), G = k._G = k._grid(), near = [], L = [0, 0, 0];
  k._prepLamps(); yield;
  if (k.det.P.length) {
    const d = k.det, tri = [];
    for (let i = 0; i < d.P.length / 3; i++) tri.push([d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2], d.N[i * 3], d.N[i * 3 + 1], d.N[i * 3 + 2], d.U[i * 2], d.U[i * 2 + 1], d.C[i * 3], d.C[i * 3 + 1], d.C[i * 3 + 2], d.G[i]]);
    k._staticTris(tri);
  }
  yield;
  const [ah, al] = k.amb; _c.setHex(ah); const amb = [_c.r * al, _c.g * al, _c.b * al];
  const order = Object.keys(k.B).sort((a, b) => (a === 'decal') - (b === 'decal'));
  for (const name of order) {
    const B = k.B[name], n = B.n, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if ((i & 127) === 127) yield;
      const px = B.P[i * 3], py = B.P[i * 3 + 1], pz = B.P[i * 3 + 2], nx = B.N[i * 3], ny = B.N[i * 3 + 1], nz = B.N[i * 3 + 2], gl = B.G[i];
      if (gl > 0) { col[i * 3] = B.C[i * 3] * gl; col[i * 3 + 1] = B.C[i * 3 + 1] * gl; col[i * 3 + 2] = B.C[i * 3 + 2] * gl; continue; }
      const ao = k._ao(G, px, py, pz, nx, ny, nz, near);
      k._direct(px, py, pz, nx, ny, nz, L, ao);
      const gv = 0.9 + 0.2 * Math.sin(px * 1.7 + Math.sin(pz * 1.3) * 2) * Math.sin(pz * 1.1 + py * 0.7), floorDark = name === 'decal' ? 1 : 1 - 0.18 * Math.max(0, 1 - py / 0.5) * (Math.abs(ny) < 0.5 ? 1 : 0);
      for (let q = 0; q < 3; q++) { const v = (amb[q] * ao + L[q]) * gv * floorDark; col[i * 3 + q] = B.C[i * 3 + q] * Math.min(1.8, v); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2));
    if (name === 'decal') { const c4 = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = B.C[i * 3] || 1; c4[i * 4] = col[i * 3] / a; c4[i * 4 + 1] = col[i * 3 + 1] / a; c4[i * 4 + 2] = col[i * 3 + 2] / a; c4[i * 4 + 3] = B.C[i * 3]; } g.setAttribute('color', new THREE.BufferAttribute(c4, 4)); }
    else g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(B.I.length > 65535 || n > 65535 ? new THREE.Uint32BufferAttribute(B.I, 1) : new THREE.Uint16BufferAttribute(B.I, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, k.mat(name)); m.name = 'kit:' + name; m.matrixAutoUpdate = false; if (name === 'decal') m.renderOrder = 1;
    k.group.add(m);
    yield;
  }
  if (k.halos.n) {
    const B = k.halos, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3)); g.setIndex(B.I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, k.mat('halo')); m.renderOrder = 2; m.matrixAutoUpdate = false; m.name = 'kit:halo'; k.group.add(m);
  }
  // the light grid for loose props (kit._lightGrid, a row at a time)
  {
    const cs = k.lightCell ?? 0.5, n = Math.ceil(k.half * 2 / cs) + 1, ys = k.lightYs ?? [0.15, 0.6, 1.1, 1.6, 2.1], grid = new Float32Array(n * n * ys.length * 3);
    for (let yi = 0; yi < ys.length; yi++) for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -k.half + i * cs, z = -k.half + j * cs;
        k._direct(x, ys[yi], z, 0, 0, 0, L);
        const o = ((yi * n + j) * n + i) * 3; for (let q = 0; q < 3; q++) grid[o + q] = amb[q] + L[q];
      }
      yield;
    }
    k._lg = { cs, n, ys, grid };
  }
  const byKind = {};
  for (const it of k.items) (byKind[it.kind] ??= []).push(it);
  k.meshes = {};
  for (const [kind, list] of Object.entries(byKind)) { k._kindMesh(kind, list.length + (k.spare ?? 4)); list.forEach(it => k._addInstance(it)); }
  k.stats = { items: k.items.length, boxes: k.boxes.length, lamps: k.lamps.length, ms: (performance.now() - t0) | 0, tris: 0 };
  for (const it of k.items) k.stats.tris += propParts(it.kind).tris;
}
// a bake you run a slice at a time: job.step(ms) -> true once it's done
export function bakeJob(k) {
  const it = bake(k), job = { done: false, work: 0,
    step(ms) { if (this.done) return true; const t0 = performance.now(); do { if (it.next().done) { this.done = true; break; } } while (performance.now() - t0 < ms); this.work += performance.now() - t0; return this.done; } };
  return job;
}
