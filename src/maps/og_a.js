// Shared bits for the remastered OG maps (Lab, Warehouse, Rooftop by night and day).
// A sign atlas painted in code on one canvas; signs, screens and posters drawn from it in a
// few extra draw calls (lit by the map kit's baked light, or glowing); glass panes; and a
// cheap far-off city skyline (a handful of merged meshes). Everything is drawn here, in code.
import * as THREE from '../../vendor/three.module.js';

export const PI = Math.PI, TAU = PI * 2, HP = PI / 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const hexLin = h => [lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255)];

// ------------------------------------------------------------------ painting helpers
export const SANS = '"Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
export const HEAVY = '"Arial Black", "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif';
export const COND = '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif';
export const MONO = 'Menlo, "Courier New", monospace';
export function font(g, size, o = {}) { g.font = `${o.style ?? ''} ${o.weight ?? 'bold'} ${size}px ${o.font ?? SANS}`; }
function fitFont(g, s, size, maxW, o) { let z = size; font(g, z, o); while (maxW && g.measureText(s).width > maxW && z > 6) { z -= 1; font(g, z, o); } return z; }
export function txt(g, s, x, y, size, col, o = {}) {
  g.save(); const z = fitFont(g, s, size, o.maxW, o); g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur ?? z * 0.3; }
  if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.lw ?? z * 0.12; g.strokeStyle = o.stroke; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y); g.restore(); return z;
}
// hazard stripes in a rectangle
export function stripes(g, x, y, w, h, a = '#f2c21a', b = '#151515', s = 22) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a; g.fillRect(x, y, w, h); g.fillStyle = b;
  for (let i = -h; i < w + h; i += s * 2) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + s, y + h); g.lineTo(x + i + s + h, y); g.lineTo(x + i + h, y); g.fill(); }
  g.restore();
}
// dirt and wear over a painted sign
export function grime(g, w, h, r, k = 1) {
  const q = g.createLinearGradient(0, h * 0.5, 0, h); q.addColorStop(0, 'rgba(40,34,26,0)'); q.addColorStop(1, `rgba(40,34,26,${0.3 * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 30 * k; i++) { g.fillStyle = `rgba(30,26,20,${0.04 + r() * 0.1})`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 8 * k; i++) { g.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.1})`; g.lineWidth = 1; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8); g.stroke(); }
}
// a printed safety sign: coloured header band with a word, white body with text lines
export function safetySign(g, w, h, head, headCol, lines, o = {}) {
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
  const hh = h * (o.head ?? 0.36); g.fillStyle = headCol; g.fillRect(0, 0, w, hh);
  if (o.icon) o.icon(g, hh * 0.5 + 6, hh / 2, hh * 0.38);
  txt(g, head, o.icon ? w / 2 + hh * 0.3 : w / 2, hh / 2 + 1, hh * 0.62, o.headText ?? '#fff', { font: HEAVY, maxW: w - (o.icon ? hh * 1.3 : 20) });
  const lh = (h - hh) / (lines.length + 0.6);
  lines.forEach((s, i) => txt(g, s, w / 2, hh + lh * (i + 0.8), Math.min(lh * 0.7, o.size ?? 99), o.bodyText ?? '#151515', { font: o.bodyFont ?? HEAVY, maxW: w - 20 }));
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
}
export function trefoil(g, x, y, r, col = '#111') {   // the biohazard mark, drawn from circles
  g.save(); g.fillStyle = col; g.strokeStyle = col;
  for (let i = 0; i < 3; i++) { const a = -HP + i * TAU / 3, cx = x + Math.cos(a) * r * 0.42, cy = y + Math.sin(a) * r * 0.42; g.beginPath(); g.arc(cx, cy, r * 0.5, 0, TAU); g.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.34, 0, TAU, true); g.fill('evenodd'); }
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r * 0.16, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
  g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r * 0.58, 0, TAU); g.globalAlpha = 0.9; g.stroke(); g.restore();
}
export function bolt(g, x, y, s, col = '#111') { g.fillStyle = col; g.beginPath(); g.moveTo(x + s * 0.15, y - s); g.lineTo(x - s * 0.45, y + s * 0.1); g.lineTo(x - s * 0.02, y + s * 0.1); g.lineTo(x - s * 0.2, y + s); g.lineTo(x + s * 0.45, y - s * 0.15); g.lineTo(x + s * 0.02, y - s * 0.15); g.closePath(); g.fill(); }
export function triangleSign(g, cx, cy, s, inner) {   // yellow warning triangle
  g.save(); g.lineJoin = 'round'; g.fillStyle = '#f2c21a'; g.strokeStyle = '#111'; g.lineWidth = s * 0.09;
  g.beginPath(); g.moveTo(cx, cy - s * 0.58); g.lineTo(cx + s * 0.55, cy + s * 0.4); g.lineTo(cx - s * 0.55, cy + s * 0.4); g.closePath(); g.fill(); g.stroke();
  inner?.(g, cx, cy + s * 0.08, s * 0.32); g.restore();
}

// ------------------------------------------------------------------ the atlas
export class Atlas {
  constructor(w, h, seed = 1) { this.w = w; this.h = h; this.cells = {}; this.list = []; this.seed = seed; this.tex = null; }
  cell(name, x, y, w, h, fn) { this.cells[name] = [x, y, w, h]; this.list.push([name, fn]); return this; }
  canvas() {
    if (this.cv) return this.cv;
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; const g = c.getContext('2d');
    this.list.forEach(([name, fn], i) => { const [x, y, w, h] = this.cells[name]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h, rng(this.seed * 1000 + i * 77)); g.restore(); });
    return this.cv = c;
  }
  texture() {
    if (this.tex) return this.tex;
    const t = new THREE.CanvasTexture(this.canvas()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return this.tex = t;
  }
  uv(name) { const [x, y, w, h] = this.cells[name] ?? (() => { throw new Error('no atlas cell ' + name); })(); return [(x + 2) / this.w, 1 - (y + h - 2) / this.h, (x + w - 2) / this.w, 1 - (y + 2) / this.h]; }
  mats() {
    if (this._mats) return this._mats;
    const tex = this.texture();
    const m = {
      glow: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true }),
      lit: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      add: new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
    };
    for (const [k, v] of Object.entries(m)) v.name = 'kit:og-' + k;   // (kept between maps: main.js leaves 'kit:' materials alone)
    return this._mats = m;
  }
}

// which way a quad faces: right and up across it, and its normal
export const FACES = { '+z': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], '-z': [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], '+x': [[0, 0, -1], [0, 1, 0], [1, 0, 0]], '-x': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], up: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], down: [[1, 0, 0], [0, 0, 1], [0, -1, 0]] };

// Signs and screens from the atlas. Queue them while building, then build() after k.finish()
// (the 'lit' ones read the baked light; 'glow' ones shine by themselves; 'add' are glows).
export class FX {
  constructor(k, atlas) { this.k = k; this.atlas = atlas; this.L = { glow: [], lit: [], add: [] }; this.meshes = {}; }
  add(type, cell, x, y, z, face, w, h, tint = 1, o = {}) { this.L[type].push({ cell, x, y, z, face, w, h, tint, rot: o.rot ?? 0, sub: o.sub, flip: o.flip, uv: o.uv }); return this; }
  build() {
    const k = this.k, A = this.atlas, mats = A.mats();
    const amb = hexLin(k.amb[0]).map(v => v * k.amb[1]), L = [0, 0, 0], near = [], stats = {};
    for (const [type, list] of Object.entries(this.L)) {
      if (!list.length) continue;
      const P = [], U = [], C = [], I = [];
      for (const q of list) {
        const [R0, U0, N] = FACES[q.face], c = Math.cos(q.rot), s = Math.sin(q.rot);
        const ax = R0.map((v, i) => v * c + U0[i] * s), bx = R0.map((v, i) => -v * s + U0[i] * c);
        let [u0, v0, u1, v1] = A.uv(q.cell);
        if (q.uv) { const [a, b, cc, d] = q.uv; [u0, v0, u1, v1] = [mix(u0, u1, a), mix(v0, v1, b), mix(u0, u1, cc), mix(v0, v1, d)]; }
        const tint = typeof q.tint === 'number' ? [q.tint, q.tint, q.tint] : q.tint;
        const nu = q.sub?.[0] ?? (type === 'lit' ? Math.max(1, Math.round(q.w / 0.7)) : 1), nv = q.sub?.[1] ?? (type === 'lit' ? Math.max(1, Math.round(q.h / 0.7)) : 1), base = P.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + ax[0] * fu * q.w + bx[0] * fv * q.h, y = q.y + ax[1] * fu * q.w + bx[1] * fv * q.h, z = q.z + ax[2] * fu * q.w + bx[2] * fv * q.h;
          P.push(x, y, z); U.push(q.flip ? u1 + (u0 - u1) * (i / nu) : u0 + (u1 - u0) * (i / nu), v0 + (v1 - v0) * (j / nv));
          if (type === 'lit') { const ao = k._ao(k._G, x, y, z, N[0], N[1], N[2], near); k._direct(x, y, z, N[0], N[1], N[2], L, ao); for (let e = 0; e < 3; e++) C.push(Math.min(1.8, amb[e] * ao + L[e]) * tint[e]); }
          else C.push(...tint);
        }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[type]); m.name = 'kit:og-' + type; m.matrixAutoUpdate = false; m.renderOrder = type === 'add' ? 3 : type === 'lit' ? 1 : 0;
      k.group.add(m); this.meshes[type] = m; stats[type] = I.length / 3;
    }
    if (k.stats) { k.stats.calls += Object.keys(stats).length; k.stats.fx = stats; }
    return this;
  }
}

// ------------------------------------------------------------------ glass
// Panes: { x, y, z, face, w, h }. One see-through mesh with a faint streaky sheen; it reads the
// baked light so a pane in a dark corner stays dark. Build after k.finish().
let GLASS = null;
function glassMat() {
  if (GLASS) return GLASS;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(9);
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5; i++) { const x = r() * 300 - 40, w = 10 + r() * 40, q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, `rgba(255,255,255,${0.12 + r() * 0.16})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(128, 128); g.rotate(-0.6); g.translate(-128, -128); g.fillStyle = q; g.fillRect(x, -100, w, 460); g.restore(); }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.08})`; g.beginPath(); g.arc(r() * 256, r() * 256, 0.5 + r() * 2.5, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  GLASS = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 1 });
  GLASS.name = 'kit:og-glass';
  return GLASS;
}
export function glass(k, panes, tint = [0.62, 0.74, 0.8]) {
  if (!panes.length) return null;
  const amb = hexLin(k.amb[0]).map(v => v * k.amb[1]), L = [0, 0, 0], P = [], U = [], C = [], I = [];
  for (const q of panes) {
    const [R0, U0, N] = FACES[q.face], base = P.length / 3, nu = Math.max(1, Math.round(q.w / 1)), nv = Math.max(1, Math.round(q.h / 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const fu = i / nu - 0.5, fv = j / nv - 0.5, x = q.x + R0[0] * fu * q.w + U0[0] * fv * q.h, y = q.y + R0[1] * fu * q.w + U0[1] * fv * q.h, z = q.z + R0[2] * fu * q.w + U0[2] * fv * q.h;
      P.push(x, y, z); U.push((x + z) / 2.2, y / 2.2);
      k._direct(x, y, z, 0, 0, 0, L); const t = q.tint ?? tint;
      for (let e = 0; e < 3; e++) C.push(Math.min(1.6, (amb[e] + L[e]) * 1.4 + 0.08) * t[e]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, r = p + nu + 1; I.push(p, p + 1, r, p + 1, r + 1, r); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, glassMat()); m.name = 'kit:og-glass'; m.matrixAutoUpdate = false; m.renderOrder = 2;
  k.group.add(m); if (k.stats) k.stats.calls++;
  return m;
}

// ------------------------------------------------------------------ the far city
// Facade styles are painted as four tall bands of one texture (each band 8 bays x 32 floors),
// repeating up the height. Towers are boxes with their faces cut into band-wide strips.
const FW = 1024, FH = 1024, BAND = 232, BAYS = 8, FLOORS = 32;   // + a 96 px strip on the right for roofs and plain colours
const SKY = {};
function facadeCanvas(night) {
  const key = night ? 'n' : 'd'; if (SKY[key]) return SKY[key];
  const c = document.createElement('canvas'); c.width = FW; c.height = FH; const g = c.getContext('2d'), r = rng(night ? 31 : 32);
  const bw = BAND / BAYS, fh = FH / FLOORS;
  for (let s = 0; s < 4; s++) {
    const x0 = s * BAND; g.save(); g.beginPath(); g.rect(x0, 0, BAND, FH); g.clip();
    // body
    const body = night ? ['#10131c', '#17161a', '#14171d', '#0c0e14'][s] : ['#6f8aa0', '#a49c90', '#8a6a58', '#4c5a6a'][s];
    g.fillStyle = body; g.fillRect(x0, 0, BAND, FH);
    for (let f = 0; f < FLOORS; f++) for (let b = 0; b < BAYS; b++) {
      const x = x0 + b * bw, y = f * fh;
      if (s === 0) {   // glass curtain wall: full-height panes, thin mullions
        if (night) { const lit = r() < 0.34; g.fillStyle = lit ? (r() < 0.7 ? '#c8dcf0' : '#f0e4c0') : (r() < 0.5 ? '#0c1422' : '#121c2c'); g.globalAlpha = lit ? 0.55 + r() * 0.45 : 1; g.fillRect(x + 1, y + 2, bw - 2, fh - 3); g.globalAlpha = 1; if (lit && r() < 0.5) { g.fillStyle = 'rgba(20,24,30,.6)'; g.fillRect(x + 2 + r() * bw * 0.5, y + fh * 0.5, 3, fh * 0.45); } }
        else { const k2 = 0.85 + r() * 0.3; g.fillStyle = `rgb(${120 * k2 | 0},${158 * k2 | 0},${186 * k2 | 0})`; g.fillRect(x + 1, y + 2, bw - 2, fh - 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 1, y + 2, bw - 2, 3); }
        g.fillStyle = night ? '#1c2028' : '#d0d6dc'; g.fillRect(x, y, bw, 2);
      } else if (s === 1) {   // concrete grid with punched windows
        const wx = x + bw * 0.18, wy = y + fh * 0.28, ww = bw * 0.64, wh = fh * 0.56;
        if (night) { const lit = r() < 0.42; g.fillStyle = lit ? ['#ffd890', '#ffe8b8', '#f8c070', '#d8e8ff'][r() * 4 | 0] : '#0a0b10'; g.fillRect(wx, wy, ww, wh); if (lit) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(wx, wy, ww * (0.2 + r() * 0.3), wh); } }
        else { g.fillStyle = r() < 0.15 ? '#3a4450' : '#5f7890'; g.fillRect(wx, wy, ww, wh); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(wx, wy, ww, wh * 0.25); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(wx - 1, wy + wh, ww + 2, 2); }
      } else if (s === 2) {   // brick residential: pairs of windows, some balconies
        const wx = x + bw * 0.22, wy = y + fh * 0.22, ww = bw * 0.56, wh = fh * 0.62;
        if (night) { const lit = r() < 0.38; g.fillStyle = lit ? ['#ffc070', '#ffb060', '#ffd8a0', '#a8c8ff'][r() * 4 | 0] : '#08080a'; g.fillRect(wx, wy, ww, wh); if (lit && r() < 0.6) { g.fillStyle = 'rgba(80,30,10,.45)'; g.fillRect(wx, wy, ww / 2, wh); } }
        else { g.fillStyle = '#2c3440'; g.fillRect(wx, wy, ww, wh); g.fillStyle = 'rgba(170,200,230,.35)'; g.fillRect(wx, wy, ww, wh * 0.4); g.fillStyle = '#d8d0c0'; g.fillRect(wx - 1, wy + wh, ww + 2, 2); }
        if (b % 4 === 1 && f % 1 === 0) { g.fillStyle = night ? '#1a1a1e' : '#6a5a50'; g.fillRect(x, y + fh - 4, bw * 2, 3); }
      } else {   // dark glass with stone spandrels
        g.fillStyle = night ? '#0e1016' : '#7a8088'; g.fillRect(x, y, bw, fh * 0.3);
        if (night) { const lit = r() < 0.28; g.fillStyle = lit ? '#e8f0ff' : '#06080c'; g.globalAlpha = lit ? 0.45 + r() * 0.4 : 1; g.fillRect(x + 1, y + fh * 0.3, bw - 1, fh * 0.7); g.globalAlpha = 1; }
        else { g.fillStyle = `rgb(${50 + r() * 14 | 0},${70 + r() * 14 | 0},${92 + r() * 14 | 0})`; g.fillRect(x + 1, y + fh * 0.3, bw - 1, fh * 0.7); }
      }
    }
    // weathering streaks
    for (let i = 0; i < 30; i++) { g.fillStyle = night ? 'rgba(0,0,0,.18)' : 'rgba(40,36,30,.12)'; g.fillRect(x0 + r() * BAND, r() * FH, 1 + r() * 3, 20 + r() * 120); }
    g.restore();
  }
  // the strip on the right: roof (gravelly dark), plain dark, red light, white
  const sx = BAND * 4;
  g.fillStyle = night ? '#1a1c22' : '#6e6c68'; g.fillRect(sx, 0, FW - sx, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.06 + r() * 0.08})`; g.fillRect(sx + r() * (FW - sx), r() * 256, 1.5, 1.5); }
  g.fillStyle = night ? '#07080c' : '#3a3e44'; g.fillRect(sx, 256, FW - sx, 256);   // plain dark (sides of rooftop boxes)
  g.fillStyle = night ? '#0a0c12' : '#5a5e66'; g.fillRect(sx, 512, FW - sx, 512);
  return SKY[key] = c;
}
const FMATS = {};
function facadeMat(night) {
  const key = night ? 'n' : 'd'; if (FMATS[key]) return FMATS[key];
  const t = new THREE.CanvasTexture(facadeCanvas(night)); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t, vertexColors: true }); m.name = 'kit:og-facade-' + key;
  return FMATS[key] = m;
}
// a flat texture for the streets far below (night: a grid of street lights; day: roads and roofs)
function groundMat(night) {
  const key = 'g' + (night ? 'n' : 'd'); if (FMATS[key]) return FMATS[key];
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rng(night ? 41 : 42);
  g.fillStyle = night ? '#07080c' : '#5a5c5e'; g.fillRect(0, 0, 512, 512);
  // blocks between roads (roads every 128 px = one tile = 64 m)
  for (let bx = 0; bx < 4; bx++) for (let bz = 0; bz < 4; bz++) {
    const x = bx * 128 + 14, y = bz * 128 + 14, s = 100;
    g.fillStyle = night ? '#0b0c10' : ['#7a7670', '#6a6e70', '#86807a', '#5e6a5a'][r() * 4 | 0]; g.fillRect(x, y, s, s);
    for (let i = 0; i < 6; i++) { g.fillStyle = night ? `rgba(255,${180 + r() * 60 | 0},120,${0.05 + r() * 0.15})` : `rgba(${r() < 0.5 ? '40,40,40' : '200,200,190'},.25)`; g.fillRect(x + r() * s * 0.8, y + r() * s * 0.8, 6 + r() * 30, 6 + r() * 30); }
  }
  if (night) {
    g.fillStyle = 'rgba(255,170,80,.9)';
    for (let i = 0; i < 4; i++) for (let k2 = 0; k2 < 32; k2++) { const a = i * 128 + 7, b = k2 * 16 + 4; g.beginPath(); g.arc(a, b, 1.8, 0, TAU); g.fill(); g.beginPath(); g.arc(b, a, 1.8, 0, TAU); g.fill(); }
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,220,.8)' : 'rgba(255,40,30,.8)'; const a = (r() * 4 | 0) * 128 + 5 + r() * 4; if (r() < 0.5) g.fillRect(a, r() * 512, 1.5, 3); else g.fillRect(r() * 512, a, 3, 1.5); }
  } else {
    g.fillStyle = '#3e4044'; for (let i = 0; i < 4; i++) { g.fillRect(i * 128, 0, 14, 512); g.fillRect(0, i * 128, 512, 14); }
    g.fillStyle = 'rgba(240,230,200,.5)'; for (let i = 0; i < 4; i++) for (let k2 = 0; k2 < 32; k2++) { g.fillRect(i * 128 + 6.5, k2 * 16, 1, 7); g.fillRect(k2 * 16, i * 128 + 6.5, 7, 1); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t, vertexColors: true }); m.name = 'kit:og-ground-' + (night ? 'n' : 'd');
  return FMATS[key] = m;
}

// Build the skyline. o: { night, seed, street (y of the street), keep: [x0, z0, x1, z1] kept clear
// (our own building), own: { x0, z0, x1, z1, top } our building's outside walls down to the street,
// towers: [[x, z, w, d, top, style], ...] placed by hand (the near ones), count: random ones further out }
// Returns { blink: mesh of aviation lights (animate its material) }.
export function skyline(group, o) {
  const night = o.night, r = rng(o.seed ?? 5), S = o.street ?? -42, P = [], U = [], C = [], I = [];
  const bandU = s => [s * BAND / FW, (s + 1) * BAND / FW], stripU = (v0, v1) => [BAND * 4 / FW + 0.01, v0, 1 - 0.01, v1];
  const quad = (p, a, b, uv, col, nu = 1, nv = 1, col2 = col) => {   // corner p, edges a (u) and b (v)
    const base = P.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv; P.push(p[0] + a[0] * s + b[0] * t, p[1] + a[1] * s + b[1] * t, p[2] + a[2] * s + b[2] * t);
      U.push(mix(uv[0], uv[2], s), mix(uv[1], uv[3], t)); const cc = col2 === col ? col : col.map((v, k) => mix(v, col2[k], t)); C.push(...cc);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i, w = q + nu + 1; I.push(q, q + 1, w, q + 1, w + 1, w); }
  };
  const bayW = 3.1, floorH = 3.4, bandW = bayW * BAYS;
  // a facade on one side: from (x0, z0) to (x1, z1) (counter-clockwise seen from above = outward on the right), y from y0 to y1
  const face = (x0, z0, x1, z1, y0, y1, style, shade) => {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, [ua, ub] = bandU(style);
    const vOff = Math.floor(r() * FLOORS) / FLOORS, h = y1 - y0, v0 = vOff, v1 = vOff + h / (floorH * FLOORS);
    // darker low down (haze and shadow), lighter near the top by day
    const lo = night ? [0.8, 0.8, 0.85].map(v => v * shade) : [0.62, 0.66, 0.72].map(v => v * shade), hi = night ? [1, 1, 1].map(v => v * shade) : [1.08, 1.1, 1.14].map(v => v * shade);
    for (let s = 0; s < L - 0.01; s += bandW) {
      const w = Math.min(bandW, L - s), uw = w / bandW, u0 = ua + (ub - ua) * (r() < 0.5 ? 0 : (1 - uw) * Math.floor(r() * 4) / 3);
      const nv = Math.max(1, Math.ceil(h / 30));
      quad([x0 + dx * s, y0, z0 + dz * s], [dx * w, 0, dz * w], [0, h, 0], [u0, v0, u0 + (ub - ua) * uw, v1], lo, 1, nv, hi);
    }
  };
  const roofUV = stripU(1 - 250 / FH, 1 - 6 / FH), darkUV = stripU(1 - 500 / FH, 1 - 262 / FH);
  const blinks = [];
  const tower = (x, z, w, d, top, style, base = S) => {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, sh = 0.85 + r() * 0.3;
    face(x0, z1, x1, z1, base, top, style, sh * (night ? 1 : 1.0));    // +z side
    face(x1, z1, x1, z0, base, top, style, sh * (night ? 0.95 : 0.86));  // +x
    face(x1, z0, x0, z0, base, top, style, sh * (night ? 1 : 0.72));   // -z
    face(x0, z0, x0, z1, base, top, style, sh * (night ? 0.95 : 0.8));  // -x
    const rc = night ? [0.9, 0.9, 1] : [1, 1, 1];
    quad([x0, top, z1], [w, 0, 0], [0, 0, -d], roofUV, rc);
    // parapet lip and rooftop boxes
    if (w > 6 && r() < 0.8) {
      const bw = w * (0.25 + r() * 0.3), bd = d * (0.25 + r() * 0.3), bh = 2 + r() * 4, bx = x + (r() - 0.5) * (w - bw) * 0.7, bz = z + (r() - 0.5) * (d - bd) * 0.7, dc = night ? [1, 1, 1] : [1.1, 1.1, 1.1];
      for (const [p, a] of [[[bx - bw / 2, top, bz + bd / 2], [bw, 0, 0]], [[bx + bw / 2, top, bz + bd / 2], [0, 0, -bd]], [[bx + bw / 2, top, bz - bd / 2], [-bw, 0, 0]], [[bx - bw / 2, top, bz - bd / 2], [0, 0, bd]]]) quad(p, a, [0, bh, 0], darkUV, dc);
      quad([bx - bw / 2, top + bh, bz + bd / 2], [bw, 0, 0], [0, 0, -bd], roofUV, rc);
    }
    if (top > 8 && r() < 0.55) blinks.push([x + (r() - 0.5) * w * 0.6, top + 0.6 + (r() < 0.3 ? 6 + r() * 6 : 0), z + (r() - 0.5) * d * 0.6]);
  };
  for (const t of o.towers ?? []) tower(...t);
  // random ones further out, not on top of each other or the hand-placed ones
  const spots = (o.towers ?? []).map(t => [t[0], t[1], Math.max(t[2], t[3]) * 0.75]);
  for (let i = 0, tries = 0; i < (o.count ?? 40) && tries < 900; tries++) {
    const a = r() * TAU, d = mix(o.rMin ?? 34, o.rMax ?? 92, Math.sqrt(r())), x = Math.cos(a) * d, z = Math.sin(a) * d, w = 8 + r() * 14, dd = 8 + r() * 14, rad = Math.max(w, dd) * 0.72;
    if (spots.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr + rad + 2)) continue;
    const far = d / (o.rMax ?? 92), top = S + 18 + r() * (40 + 70 * far) + (r() < 0.15 ? 40 : 0);
    tower(x, z, w, dd, top, r() * 4 | 0); spots.push([x, z, rad]); i++;
  }
  // our own building's outside walls, down to the street
  if (o.own) { const { x0, z0, x1, z1, top, style = 1 } = o.own; face(x0, z1, x1, z1, S, top, style, 0.9); face(x1, z1, x1, z0, S, top, style, 0.8); face(x1, z0, x0, z0, S, top, style, 0.7); face(x0, z0, x0, z1, S, top, style, 0.78); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeBoundingSphere();
  const towers = new THREE.Mesh(g, facadeMat(night)); towers.name = 'kit:og-skyline'; towers.matrixAutoUpdate = false; group.add(towers);
  // the streets below
  const gg = new THREE.PlaneGeometry(260, 260, 1, 1); gg.rotateX(-PI / 2); gg.translate(0, S, 0);
  const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 260 / 64, uv.getY(i) * 260 / 64);
  gg.setAttribute('color', new THREE.Float32BufferAttribute(new Array(gg.attributes.position.count * 3).fill(night ? 1.2 : 0.95), 3));
  const ground = new THREE.Mesh(gg, groundMat(night)); ground.name = 'kit:og-streets'; ground.matrixAutoUpdate = false; ground.updateMatrix(); group.add(ground);
  // red aviation lights (additive cards; the map's frame() blinks them)
  let blink = null;
  if (blinks.length || o.lights?.length) {
    const all = [...blinks, ...(o.lights ?? [])], BP = [], BU = [], BI = [];
    for (const [x, y, z, s = 1.6] of all) for (const [a, b] of [[[s, 0, 0], [0, s, 0]], [[0, 0, s], [0, s, 0]]]) { const base = BP.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { BP.push(x + a[0] * (u - 0.5) + b[0] * (v - 0.5), y + a[1] * (u - 0.5) + b[1] * (v - 0.5), z + a[2] * (u - 0.5) + b[2] * (v - 0.5)); BU.push(u, v); } BI.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(BP, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(BU, 2)); bg.setIndex(BI); bg.computeBoundingSphere();
    blink = new THREE.Mesh(bg, blinkMat()); blink.name = 'kit:og-blinkmesh'; blink.matrixAutoUpdate = false; blink.renderOrder = 3; group.add(blink);
  }
  return { towers, ground, blink };
}
let BLINK = null;
function blinkMat() {
  if (BLINK) return BLINK;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,230,220,1)'); q.addColorStop(0.12, 'rgba(255,60,40,.9)'); q.addColorStop(0.4, 'rgba(255,30,20,.25)'); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
  BLINK = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  BLINK.name = 'kit:og-blink';
  return BLINK;
}

// count draw calls a map adds (for the report)
export function countKinds(k) { const s = new Set(k.items.map(i => i.kind)); return s.size; }

// ------------------------------------------------------------------ walls in bands
// A wall built from textured slabs, so it can be two-tone and tinted (the kit's own walls can't).
// Runs along x (z0 === z1) or along z. ops: openings [{ at (middle, metres from the start), w, y0, y1 }].
// bands: [[y0, y1, mat, tint], ...]. Returns the openings in world terms [{ a, b, y0, y1 }].
export function slabWall(k, x0, z0, x1, z1, o = {}) {
  const alongX = Math.abs(z1 - z0) < 1e-6, t = o.t ?? 0.2, h = o.h ?? k.ceil, c = alongX ? z0 : x0;
  const s0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), s1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const start = alongX ? x0 : z0, dir = (alongX ? x1 - x0 : z1 - z0) >= 0 ? 1 : -1;
  const ops = (o.ops ?? []).map(d => { const m = start + dir * d.at, w = d.w ?? 0.9; return { ...d, a: m - w / 2, b: m + w / 2, y0: d.y0 ?? 0, y1: d.y1 ?? 2.1 }; }).sort((p, q) => p.a - q.a);
  const bands = o.bands ?? [[0, h, o.mat ?? 'block', o.tint]];
  const piece = (sa, sb, ya, yb) => {
    if (sb - sa < 1e-3 || yb - ya < 1e-3) return;
    for (const [b0, b1, mat, tint] of bands) {
      const y0 = Math.max(ya, b0), y1 = Math.min(yb, b1); if (y1 - y0 < 1e-3) continue;
      if (alongX) k.box(sa, y0, c - t / 2, sb, y1, c + t / 2, mat, { collide: false, shadow: false, tint, faces: o.faces ?? 'xXyYzZ' });
      else k.box(c - t / 2, y0, sa, c + t / 2, y1, sb, mat, { collide: false, shadow: false, tint, faces: o.faces ?? 'xXyYzZ' });
    }
    if (alongX) k.solid(sa, ya, c - t / 2, sb, yb, c + t / 2); else k.solid(c - t / 2, ya, sa, c + t / 2, yb, sb);
  };
  let s = s0;
  for (const d of ops) { piece(s, d.a, 0, h); piece(d.a, d.b, 0, d.y0); piece(d.a, d.b, d.y1, h); s = d.b; }
  piece(s, s1, 0, h);
  return ops;
}
// a door or window frame round an opening (both faces), in the prop atlas
export function casing(k, op, alongX, c, t, skin = 'paint', tint = 0x8a929c, w = 0.06) {
  const m = (op.a + op.b) / 2, L = op.b - op.a;
  for (const side of [1, -1]) {
    const cc = c + side * (t / 2 + 0.01), at = (s, y, ww, hh) => k.det.box(skin, tint, alongX ? ww : 0.02, hh, alongX ? 0.02 : ww, { x: alongX ? s : cc, y, z: alongX ? cc : s, b: 0.004 });
    at(op.a - w / 2, (op.y0 + op.y1) / 2, w, op.y1 - op.y0 + (op.y0 > 0 ? w * 2 : w)); at(op.b + w / 2, (op.y0 + op.y1) / 2, w, op.y1 - op.y0 + (op.y0 > 0 ? w * 2 : w));
    at(m, op.y1 + w / 2, L + w * 2, w); if (op.y0 > 0) at(m, op.y0 - w / 2, L + w * 2, w);
  }
  // reveal (the inside of the opening)
  const rv = (s, y, ww, hh, dd) => k.det.box(skin, tint, alongX ? ww : t + 0.01, hh, alongX ? t + 0.01 : ww, { x: alongX ? s : c, y, z: alongX ? c : s, b: 0 });
  rv(op.a + 0.006, (op.y0 + op.y1) / 2, 0.012, op.y1 - op.y0); rv(op.b - 0.006, (op.y0 + op.y1) / 2, 0.012, op.y1 - op.y0); rv(m, op.y1 - 0.006, L, 0.012); if (op.y0 > 0) rv(m, op.y0 + 0.006, L, 0.012);
}
