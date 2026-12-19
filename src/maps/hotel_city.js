// The city outside the Aldermere's windows, at night. The camera can't see past 100 m, so it's built to sit
// inside that: a sky that goes wherever you go, a ring of skyline painted on a cylinder that follows you
// round (so it's always far off) but sinks as you go up, real blocks of buildings across the streets, and the
// streets themselves far below. Everything here is moved by the hotel as the lift climbs: up the floors, the
// city drops away.
import * as THREE from '../../vendor/three.module.js';
const PI = Math.PI, TAU = PI * 2;
function rnd(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const tex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

export class City {
  constructor() {
    const g = this.group = new THREE.Group(); g.name = 'hotel:city';
    const r = rnd(4411), mats = this.mats = [];
    const mat = o => { const m = new THREE.MeshBasicMaterial({ fog: false, ...o }); mats.push(m); return m; };
    // ---- the sky: deep blue over the orange of a city's lights, a few stars, a thin moon
    const sky = tex(1024, 512, (c, w, h) => {
      const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#02040c'); q.addColorStop(0.36, '#0a1226'); q.addColorStop(0.47, '#1e2236'); q.addColorStop(0.5, '#3a3036'); q.addColorStop(0.53, '#141418'); q.addColorStop(1, '#050506');
      c.fillStyle = q; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { const y = r() ** 1.6 * h * 0.42; c.fillStyle = `rgba(255,255,${220 + r() * 35 | 0},${0.2 + r() * 0.6})`; c.fillRect(r() * w, y, r() < 0.08 ? 2 : 1, r() < 0.08 ? 2 : 1); }
      c.fillStyle = 'rgba(250,244,220,.95)'; c.beginPath(); c.arc(w * 0.73, h * 0.18, 9, 0, TAU); c.fill(); c.fillStyle = '#060a18'; c.beginPath(); c.arc(w * 0.73 + 4, h * 0.18 - 2, 8.5, 0, TAU); c.fill();
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(92, 32, 16), mat({ map: sky, side: THREE.BackSide, depthWrite: false }));
    this.sky.renderOrder = -20; g.add(this.sky);
    // ---- the far skyline: a 70 m ring (it goes where you go; only height changes it)
    const R = 68, HT = 140;
    const ring = tex(2048, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      const px = h / HT;   // pixels a metre, up
      for (let pass = 0; pass < 2; pass++) for (let x = 0; x < w;) {
        const bw = (pass ? 14 : 22) + r() * (pass ? 40 : 60), bh = (pass ? 12 : 30) + r() ** 1.8 * (pass ? 50 : 105), top = h - bh * px;
        const k = pass ? 18 : 10; c.fillStyle = `rgb(${k},${k + 2},${k + 8})`; c.fillRect(x, top, bw, h - top);
        if (r() < 0.3 && !pass) { c.fillRect(x + bw * 0.4, top - 18, 3, 18); c.fillStyle = '#ff3020'; c.fillRect(x + bw * 0.4 - 1, top - 20, 5, 4); }
        const lit = 0.18 + r() * 0.3, warm = r() < 0.7;
        for (let yy = top + 4; yy < h - 3; yy += 5) for (let xx = x + 3; xx < x + bw - 3; xx += 4) if (r() < lit) { c.fillStyle = warm ? `rgba(255,${190 + r() * 50 | 0},${110 + r() * 60 | 0},${0.5 + r() * 0.5})` : `rgba(170,200,255,${0.4 + r() * 0.5})`; c.fillRect(xx, yy, 2, 2); }
        x += bw + (pass ? 30 + r() * 60 : 2 + r() * 10);
      }
      const q = c.createLinearGradient(0, h * 0.7, 0, h); q.addColorStop(0, 'rgba(60,40,30,0)'); q.addColorStop(1, 'rgba(90,60,40,.5)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = q; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    });
    ring.wrapS = THREE.RepeatWrapping; ring.repeat.set(2, 1);
    this.ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HT, 48, 1, true).translate(0, HT / 2, 0), mat({ map: ring, side: THREE.BackSide, alphaTest: 0.5 }));
    this.ring.renderOrder = -15; g.add(this.ring);
    // ---- the streets below: blocks, lit crossings, car lights (the pattern stays put as you walk)
    const street = tex(512, 512, (c, w, h) => {
      c.fillStyle = '#0c0c0e'; c.fillRect(0, 0, w, h);
      const B = w / 4;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgb(${22 + r() * 14 | 0},${22 + r() * 12 | 0},${24 + r() * 12 | 0})`; c.fillRect(i * B + 14, j * B + 14, B - 28, B - 28); for (let k = 0; k < 10; k++) { c.fillStyle = `rgba(255,220,150,${0.2 + r() * 0.5})`; c.fillRect(i * B + 18 + r() * (B - 40), j * B + 18 + r() * (B - 40), 2, 2); } }
      for (let i = 0; i < 4; i++) for (let s = 0; s < B; s += 16) { for (const [x, y] of [[i * B + 8, s], [s, i * B + 8]]) { const q = c.createRadialGradient(x, y + i * 0, 0, x, y, 9); q.addColorStop(0, 'rgba(255,190,90,.9)'); q.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = q; c.fillRect(x - 9, y - 9, 18, 18); } }
      for (let k = 0; k < 40; k++) { const i = r() * 4 | 0, s = r() * w, red = r() < 0.5; c.fillStyle = red ? 'rgba(255,40,30,.9)' : 'rgba(255,255,230,.95)'; if (r() < 0.5) c.fillRect(s, i * B + (red ? 4 : 11), 3, 1.5); else c.fillRect(i * B + (red ? 4 : 11), s, 1.5, 3); }
    });
    street.wrapS = street.wrapT = THREE.RepeatWrapping; this.TILE = 120; street.repeat.set(140 / this.TILE, 140 / this.TILE); this.street = street;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140).rotateX(-PI / 2), mat({ map: street }));
    this.ground.renderOrder = -14; g.add(this.ground);
    // ---- real blocks of buildings round the hotel (not in front of the lobby: that's the street and the park)
    const winTex = tex(256, 256, (c, w, h) => {
      c.fillStyle = '#0e1016'; c.fillRect(0, 0, w, h);
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const on = r() < 0.32; c.fillStyle = on ? (r() < 0.75 ? `rgb(${230 + r() * 25 | 0},${180 + r() * 50 | 0},${110 + r() * 50 | 0})` : `rgb(${150 + r() * 40 | 0},${180 + r() * 40 | 0},${230})`) : `rgb(${24 + r() * 10 | 0},${28 + r() * 10 | 0},${38 + r() * 10 | 0})`; c.fillRect(i * 16 + 3, j * 16 + 4, 10, 9); }
    });
    winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
    const P = [], U = [], C = [], I = [];
    const quad = (a, b, c2, d, u0, v0, u1, v1, k) => { const n = P.length / 3; for (const p of [a, b, c2, d]) P.push(...p); U.push(u0, v0, u1, v0, u1, v1, u0, v1); for (let q = 0; q < 4; q++) C.push(k, k, k); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const tower = (x, z, w, d, h) => {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, fl = 3.4, col = 4, vo = r();
      quad([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], 0, vo, w / col / 16, vo + h / fl / 16, 1);
      quad([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], 0.3, vo, 0.3 + w / col / 16, vo + h / fl / 16, 0.9);
      quad([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], 0.6, vo, 0.6 + d / col / 16, vo + h / fl / 16, 0.8);
      quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], 0.1, vo, 0.1 + d / col / 16, vo + h / fl / 16, 0.85);
      quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], 0.99, 0.99, 1, 1, 0.25);
    };
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = 34 + r() * 26, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (z > 12 && Math.abs(x) < 30) continue;   // the street and the little park across from the lobby
      tower(x, z, 10 + r() * 16, 10 + r() * 16, 12 + r() ** 1.5 * 70);
    }
    for (const [x, z, w, d, h] of [[-26, 40, 16, 12, 22], [0, 44, 22, 12, 34], [26, 40, 16, 12, 16]]) tower(x, z, w, d, h);   // across the street
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); bg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); bg.setIndex(I); bg.computeBoundingSphere();
    this.blocks = new THREE.Mesh(bg, mat({ map: winTex, vertexColors: true })); this.blocks.renderOrder = -12; g.add(this.blocks);
    this.elev = 0;
  }
  // elev: how high the floor you're on is above the street (m); head: where the camera is
  update(elev, head) {
    this.elev = elev;
    this.sky.position.copy(head);
    this.ring.position.set(head.x, -elev - 0.4, head.z);
    this.ground.position.set(head.x, -elev - 0.35, head.z);
    this.street.offset.set(head.x / this.TILE, -head.z / this.TILE);
    this.blocks.position.y = -elev - 0.3;
  }
  dispose() { this.group.traverse(o => o.geometry?.dispose()); for (const m of this.mats) { m.map?.dispose(); m.dispose(); } }
}
