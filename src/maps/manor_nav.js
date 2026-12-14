// Getting about the whole estate: every place a body can stand, on every level (the grounds, the cellar,
// all the floors, the stairs between them), worked out from the map's solid boxes. Paths are found a
// little each frame (never a long stop), then pulled tight into a few straight walks.
const C = 0.3, MISS = -1;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
export class Nav {
  constructor(boxes, H = 40) {
    this.H = H; const n = this.n = Math.ceil(2 * H / C); this.boxes = boxes;
    // boxes in 2 m squares, so each spot only looks at what's near it
    const gn = this.gn = Math.ceil(H), bin = Array.from({ length: gn * gn }, () => []);
    for (const b of boxes) { if (b.door) continue; const q = v => Math.max(0, Math.min(gn - 1, Math.floor((v + H) / 2))); for (let i = q(b.min.x - 0.5); i <= q(b.max.x + 0.5); i++) for (let j = q(b.min.z - 0.5); j <= q(b.max.z + 0.5); j++) bin[j * gn + i].push(b); }
    this.bin = bin;
    const col = this.col = new Int32Array(n * n + 1), Y = [], T = [], S = [], U = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i; col[k] = Y.length; const x = this.X(i), z = this.X(j), B = bin[Math.min(gn - 1, Math.floor((z + H) / 2)) * gn + Math.min(gn - 1, Math.floor((x + H) / 2))];
      S.length = 0; U.length = 0; S.push(0); for (const b of B) if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > 0.01) { S.push(b.max.y); U.push(b); }
      S.sort((a, b) => a - b); let last = -9;
      for (const y of S) { if (y - last < 0.05 || U.some(b => b.min.y < y + 0.06 && b.max.y > y + 0.03)) continue; const c = this.room(B, x, z, y); if (c < 0) continue; Y.push(y); T.push(c); last = y; }
    }
    col[n * n] = Y.length; this.Y = Float32Array.from(Y); this.T = Uint8Array.from(T); this.N = Y.length;
    this.g = new Float32Array(this.N); this.prev = new Int32Array(this.N); this.mark = new Int32Array(this.N); this.done = new Int32Array(this.N); this.gen = 0; this.where = new Int32Array(this.N);
    for (let k = 0; k < n * n; k++) for (let q = col[k]; q < col[k + 1]; q++) this.where[q] = k;
    this.jobs = []; this.job = null;
  }
  X(i) { return (i + 0.5) * C - this.H; }
  I(x) { return Math.max(0, Math.min(this.n - 1, Math.floor((x + this.H) / C))); }
  // -1: no room to stand there; 1: a tight squeeze (right by a wall); 0: clear
  room(B, x, z, y) { let t = 0; for (const b of B) { if (b.max.y < y + 0.42 || b.min.y > y + 1.66) continue; if (x > b.min.x - 0.19 && x < b.max.x + 0.19 && z > b.min.z - 0.19 && z < b.max.z + 0.19) return -1; if (!t && x > b.min.x - 0.42 && x < b.max.x + 0.42 && z > b.min.z - 0.42 && z < b.max.z + 0.42) t = 1; } return t; }
  at(i, j, y, up = 0.45) { if (i < 0 || j < 0 || i >= this.n || j >= this.n) return MISS; const k = j * this.n + i; let b = MISS, bd = up; for (let q = this.col[k]; q < this.col[k + 1]; q++) { const e = Math.abs(this.Y[q] - y); if (e < bd) { bd = e; b = q; } } return b; }
  // the nearest standing room to a point (within 2 m or so)
  near(x, y, z, up = 0.9) { const i = this.I(x), j = this.I(z); let b = MISS, bs = 1e9; for (let r = 0; r <= 7; r++) { for (let a = -r; a <= r; a++) for (const [p, q] of [[a, -r], [a, r], [-r, a], [r, a]]) { const c = this.at(i + p, j + q, y, up); if (c < 0) continue; const s = Math.hypot(p, q) * C + Math.abs(this.Y[c] - y) * 1.5 + this.T[c] * 0.2; if (s < bs) { bs = s; b = c; } } if (b >= 0 && r * C > bs) break; } return b; }
  pos(q) { const k = this.where[q]; return { x: this.X(k % this.n), y: this.Y[q], z: this.X(Math.floor(k / this.n)) }; }
  // ask for a way; cb(points or null) when it's found. who: one at a time each
  ask(who, a, b, cb, shy = null) { const s = this.near(a.x, a.y, a.z), e = this.near(b.x, b.y, b.z, 1.4); this.jobs = this.jobs.filter(j => j.who !== who); if (this.job?.who === who) this.job = null; if (s < 0 || e < 0) { cb(null); return; } this.jobs.push({ who, s, e, b, cb, shy }); }
  cancel(who) { this.jobs = this.jobs.filter(j => j.who !== who); if (this.job?.who === who) this.job = null; }
  tick(budget = 1400) {
    while (budget > 0) {
      if (!this.job) { const j = this.job = this.jobs.shift(); if (!j) return; this.gen++; this.heap = []; this.hk = []; this.g[j.s] = 0; this.prev[j.s] = -1; this.mark[j.s] = this.gen; const e = this.where[j.e]; j.ei = e % this.n; j.ej = Math.floor(e / this.n); j.ey = this.Y[j.e]; this.push(j.s, 0); }
      const J = this.job, n = this.n, G = this.gen;
      let found = false;
      while (budget-- > 0 && this.heap.length) {
        const q = this.pop(); if (this.done[q] === G) continue; this.done[q] = G; if (q === J.e) { found = true; break; }
        const k = this.where[q], i = k % n, j = (k - i) / n, y = this.Y[q], g = this.g[q]; let ok = 0;
        for (let d = 0; d < 8; d++) {
          if (d > 3 && !((ok >> (d < 6 ? 0 : 1) & 1) && (ok >> (d & 1 ? 3 : 2) & 1))) continue;   // (no cutting corners)
          const r = this.at(i + DX[d], j + DZ[d], y); if (r < 0) continue; ok |= 1 << d; if (this.done[r] === G) continue;
          const dy = Math.abs(this.Y[r] - y); let c = (d > 3 ? 1.414 : 1) * (1 + this.T[r] * 1.5) + dy * 1.5 + (dy > 0.3 ? 8 : 0);   // (on to a stair at its foot, not up over its side)
          if (J.shy) { const x = this.X(i), z = this.X(j), s = Math.abs(J.shy.y - y) < 2.5 ? Math.max(0, 5 - Math.hypot(x - J.shy.x, z - J.shy.z)) : 0; c += s * 1.2; }
          const ng = g + c; if (this.mark[r] === G && ng >= this.g[r]) continue; this.mark[r] = G; this.g[r] = ng; this.prev[r] = q;
          const hx = Math.abs(i + DX[d] - J.ei), hz = Math.abs(j + DZ[d] - J.ej); this.push(r, ng + Math.max(hx, hz) + 0.414 * Math.min(hx, hz) + Math.abs(this.Y[r] - J.ey) * 4);
        }
      }
      if (found) { this.job = null; const c = []; for (let q = J.e; q >= 0; q = this.prev[q]) c.push(q); c.reverse(); J.cb(this.tight(c, J)); }
      else if (!this.heap.length) { this.job = null; J.cb(null); }
    }
  }
  // can you walk straight from one to the other? (the same floor all the way, not scraping a wall)
  straight(a, b) { const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.15)); let y = a.y; for (let s = 0; s <= n; s++) { const t = s / n, q = this.at(this.I(a.x + (b.x - a.x) * t), this.I(a.z + (b.z - a.z) * t), y); if (q < 0 || this.T[q] && s > 2 && s < n - 2 || Math.abs(this.Y[q] - y) > 0.3) return false; y = this.Y[q]; } return Math.abs(y - b.y) < 0.5; }
  tight(c, J) {
    const P = c.map(q => this.pos(q)), out = []; let i = 0;
    while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 1), step = 24; while (step >= 1) { const t = Math.min(P.length - 1, j + step); if (t > j && this.straight(P[i], P[t])) j = t; else step >>= 1; } out.push(P[j]); i = j; }
    if (!out.length) out.push(P[P.length - 1]); out.cost = this.g[J.e] * C; out.end = out[out.length - 1]; return out;
  }
  push(q, k) { const h = this.heap, K = this.hk; let i = h.length; h.push(q); K.push(k); while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= k) break; h[i] = h[p]; K[i] = K[p]; i = p; } h[i] = q; K[i] = k; }
  pop() { const h = this.heap, K = this.hk, top = h[0], q = h.pop(), k = K.pop(), n = h.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; h[i] = h[c]; K[i] = K[c]; i = c; } h[i] = q; K[i] = k; } return top; }
  floor(x, z, y) { const q = this.at(this.I(x), this.I(z), y, 0.7); return q < 0 ? null : this.Y[q]; }
  // nothing solid between two points (walls, furniture: not doors)
  sees(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (const w of this.boxes) {
      if (w.door) continue; let t0 = 0.01, t1 = 0.985;
      if (Math.abs(dx) < 1e-6) { if (a.x < w.min.x || a.x > w.max.x) continue; } else { let p = (w.min.x - a.x) / dx, q = (w.max.x - a.x) / dx; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) continue; }
      if (Math.abs(dz) < 1e-6) { if (a.z < w.min.z || a.z > w.max.z) continue; } else { let p = (w.min.z - a.z) / dz, q = (w.max.z - a.z) / dz; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) continue; }
      if (Math.abs(dy) < 1e-6) { if (a.y < w.min.y || a.y > w.max.y) continue; } else { let p = (w.min.y - a.y) / dy, q = (w.max.y - a.y) / dy; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 > t1) continue; }
      return false;
    }
    return true;
  }
}
