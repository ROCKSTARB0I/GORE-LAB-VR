// The Aldermere's lift: a glass-backed scenic car on the north face of the building, the one that still works
// (its twin has had an OUT OF SERVICE sign on it since spring). Call it, step in, press a floor: the doors run
// shut, the car hums, the city slides down past the glass, and it chimes and opens on your floor.
// How it carries you: nothing really moves. The car stays where it is; while its doors are shut the hotel builds
// the floor you asked for (and lights it a slice a frame: hotel_bake.js), the city outside and the shaft's floor
// beams slide past the glass at the car's speed, and on arrival the old floor is swapped for the new one behind
// the closed doors (main.js rekit). Whatever's in the car with you rides along.
// Buttons: a fingertip in VR (no trigger needed), look at one and press E (or click) on a flat screen.
import * as THREE from '../../vendor/three.module.js';
import { MapKit, addWorldTexture } from '../mapkit.js?v=66';
import { noise2, fbm, pixels, scratches } from '../props.js?v=66';
import { sfx } from '../audio.js?v=66';
import { digits, css } from './hotel_tex.js?v=66';
const V3 = THREE.Vector3, PI = Math.PI, HP = PI / 2;

// ---- the levels: the basement, floors 1 to 20, and the roof. ELEV: how high each one is above the street (m)
export const LEVELS = ['B', ...Array.from({ length: 20 }, (_, i) => String(i + 1)), 'R'];
export const ELEV = LEVELS.map(l => l === 'B' ? -4.6 : l === 'R' ? 70.0 : l === '1' ? 0 : l === '2' ? 5.0 : l === '3' ? 9.2 : l === '4' ? 13.8 : 18.2 + (+l - 5) * 3.2);
// ---- where it is: car centre x, the inside of the car, the landing doors' wall (z = -10, the north wall)
export const CX = 1.3, X0 = CX - 1.05, X1 = CX + 1.05, ZF = -10.3, ZB = -11.75, DW = 0.5, DH = 2.1, CH = 2.42;
export const inCar = p => p.x > X0 + 0.02 && p.x < X1 - 0.02 && p.z > ZB + 0.02 && p.z < ZF + 0.02;

addWorldTexture('h_brushed', 0.8, 256, (g, w, h, r) => {
  const n = noise2(91); pixels(g, w, h, (u, v, x, y) => { const k = 168 + 22 * n(x * 0.05, y * 3, 256) + 10 * fbm(u, v, 3, 3, n); return [k, k * 1.01, k * 1.04]; });
  scratches(g, w, h, r, 30, 'rgba(255,255,255,.5)', 30, 0.15);
});
addWorldTexture('h_carwood', 1.1, 256, (g, w, h, r) => {
  const n = noise2(92); pixels(g, w, h, (u, v, x, y) => { const ring = (u * 22 + fbm(u * 0.5, v, 3, 3, n) * 4) % 1, k = 0.68 + 0.25 * Math.abs(ring - 0.5) * 2 + 0.08 * n(x * 2, y * 0.2, 256); return [120 * k, 66 * k, 38 * k]; });
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); g.strokeStyle = 'rgba(255,220,180,.2)'; g.strokeRect(15, 15, w - 30, h - 30);
});
addWorldTexture('h_carfloor', 1.0, 256, (g, w, h, r) => {
  const n = noise2(93); pixels(g, w, h, (u, v) => { const t = fbm(u, v, 2, 5, n), s = Math.pow(1 - Math.abs(Math.sin((u * 2 + v * 3 + t * 5) * PI)), 10); const k = 40 + 18 * fbm(u, v, 6, 3, n) + s * 120; return [k, k * 0.96, k * 0.9]; });
  g.strokeStyle = 'rgba(200,170,110,.7)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
});

// ---- sound: a chime, the door motor, the hum of the climb (no voices)
class Sounds {
  out() { const o = sfx.bus?.(); return o ? { ac: o.context, o } : null; }
  ding(gain = 0.22) {
    const a = this.out(); if (!a) return; const { ac, o } = a, t = ac.currentTime;
    for (const [f, t0] of [[1318.5, 0], [1046.5, 0.42]]) for (const [m, k] of [[1, 1], [2.76, 0.18], [5.4, 0.06]]) {
      const os = ac.createOscillator(), g = ac.createGain(); os.type = 'sine'; os.frequency.value = f * m;
      g.gain.setValueAtTime(0, t + t0); g.gain.linearRampToValueAtTime(gain * k, t + t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + t0 + 1.6 / m);
      os.connect(g).connect(o); os.start(t + t0); os.stop(t + t0 + 1.8);
    }
  }
  noise(ac) { if (this.nb) return this.nb; const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return this.nb = b; }
  slide(gain = 0.1, dur = 1.6) {
    const a = this.out(); if (!a) return; const { ac, o } = a, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noise(ac); s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.4;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.15); g.gain.setValueAtTime(gain, t + dur - 0.25); g.gain.linearRampToValueAtTime(0, t + dur);
    const m = ac.createOscillator(), mg = ac.createGain(); m.type = 'triangle'; m.frequency.value = 96; mg.gain.setValueAtTime(0, t); mg.gain.linearRampToValueAtTime(gain * 0.35, t + 0.2); mg.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f).connect(g).connect(o); m.connect(mg).connect(o); s.start(t); s.stop(t + dur + 0.05); m.start(t); m.stop(t + dur + 0.05);
    // the thump as they meet (or reach their stops)
    const k = ac.createOscillator(), kg = ac.createGain(); k.frequency.setValueAtTime(110, t + dur - 0.05); k.frequency.exponentialRampToValueAtTime(50, t + dur + 0.12); kg.gain.setValueAtTime(0, t + dur - 0.05); kg.gain.linearRampToValueAtTime(gain * 1.2, t + dur - 0.03); kg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2); k.connect(kg).connect(o); k.start(t + dur - 0.06); k.stop(t + dur + 0.25);
  }
  click(gain = 0.12) {
    const a = this.out(); if (!a) return; const { ac, o } = a, t = ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = this.noise(ac); const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400; const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + 0.06);
    const b = ac.createOscillator(), bg = ac.createGain(); b.frequency.value = 2200; bg.gain.setValueAtTime(gain * 0.2, t + 0.01); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); b.connect(bg).connect(o); b.start(t); b.stop(t + 0.14);
  }
  hum(on, level = 0) {
    const a = this.out(); if (!a) return; const { ac, o } = a, t = ac.currentTime;
    if (on && !this.h) {
      const s = ac.createBufferSource(); s.buffer = this.noise(ac); s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const m = ac.createOscillator(); m.type = 'sawtooth'; m.frequency.value = 50; const mf = ac.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 150;
      const w = ac.createOscillator(); w.type = 'sine'; w.frequency.value = 340; const wg = ac.createGain(); wg.gain.value = 0;
      const g = ac.createGain(); g.gain.value = 0; s.connect(f).connect(g); m.connect(mf).connect(g); w.connect(wg).connect(g); g.connect(o);
      s.start(); m.start(); w.start(); this.h = { s, m, w, wg, g };
    }
    if (!this.h) return;
    const h = this.h; h.g.gain.setTargetAtTime(on ? 0.05 + level * 0.07 : 0, t, 0.25); h.wg.gain.setTargetAtTime(on ? level * 0.12 : 0, t, 0.3); h.w.frequency.setTargetAtTime(240 + level * 260, t, 0.3);
    if (!on) { const q = h; this.h = null; setTimeout(() => { try { q.s.stop(); q.m.stop(); q.w.stop(); q.g.disconnect(); } catch { /* gone */ } }, 1500); }
  }
}

// ---- the panel's face: brushed steel, engraved numbers, braille dots, the inspection plate
function panelFace(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#9aa0a6'); q.addColorStop(0.5, '#c8ccd0'); q.addColorStop(1, '#9ca2a8'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.25; for (let y = 0; y < h; y += 2) { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#555'; g.fillRect(0, y, w, 1); } g.globalAlpha = 1;
  g.strokeStyle = '#5a6066'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
  return { c, g };
}

export class Lift {
  // H: the hotel (depart(i), ready(), arrive(), head(), hands(), lightAt)
  constructor(H) {
    this.H = H; this.snd = new Sounds();
    this.level = 1; this.target = -1; this.state = 'open'; this.door = 1; this.openT = 0; this.carY = ELEV[1]; this.v = 0;
    this.press = []; this.tips = new Map(); this.lit = new Set(); this.flash = 0;
    this.block = { min: new V3(CX - DW, 0, ZF - 0.02), max: new V3(CX + DW, DH + 0.1, -9.84) };
  }
  // the car (baked once with a small kit of its own), the moving doors, the panels and the shaft outside
  build(parent) {
    const g = this.group = new THREE.Group(); g.name = 'hotel:lift'; parent.add(g);
    const car = new THREE.Group(); g.add(car);
    const k = this.kit = new MapKit(car, [], { half: 16, ceil: CH, seed: 77 }); k.amb = [0xa0a8b8, 0.4]; k.step = 0.3;
    const y0 = 0, D = k.det;
    k.floor(X0, ZB, X1, ZF, 'h_carfloor');
    // walls: wood to the rail, brushed steel above; the back is glass from the rail up
    k.box(X0 - 0.06, 0, ZB, X0, 0.98, ZF, 'h_carwood', { faces: 'X', collide: false });
    k.box(X0 - 0.06, 0.98, ZB, X0, CH, ZF, 'h_brushed', { faces: 'X', collide: false });
    k.box(X1, 0, ZB, X1 + 0.06, 0.98, ZF, 'h_carwood', { faces: 'x', collide: false });
    k.box(X1, 0.98, ZB, X1 + 0.06, CH, ZF, 'h_brushed', { faces: 'x', collide: false });
    k.box(X0, 0, ZB - 0.06, X1, 0.95, ZB, 'h_carwood', { faces: 'Z', collide: false });
    k.box(X0, 2.32, ZB - 0.06, X1, CH, ZB, 'h_brushed', { faces: 'Z', collide: false });
    for (const [a, b] of [[X0, CX - DW], [CX + DW, X1]]) k.box(a, 0, ZF, b, CH, ZF + 0.14, 'h_brushed', { faces: 'z', collide: false });
    k.box(CX - DW, DH, ZF, CX + DW, CH, ZF + 0.14, 'h_brushed', { faces: 'zy', collide: false });
    for (const x of [CX - DW, CX + DW]) k.box(x - (x < CX ? 0.0 : 0), 0, ZF, x, DH, ZF + 0.14, 'h_brushed', { faces: x < CX ? 'X' : 'x', collide: false });
    k.ceiling(X0, ZB, X1, ZF, 'h_brushed', { y: CH });
    // the glass: mullions, the sill, the rail; brass rails on the sides
    for (const x of [X0 + 0.02, CX, X1 - 0.02]) D.box('chrome', 0xd8dce0, 0.04, 1.37, 0.05, { x, y: 1.635, z: ZB - 0.03 });
    D.box('chrome', 0xd8dce0, X1 - X0, 0.05, 0.08, { x: CX, y: 0.95, z: ZB - 0.02 }); D.box('chrome', 0xd8dce0, X1 - X0, 0.05, 0.08, { x: CX, y: 2.32, z: ZB - 0.02 });
    D.tube('chrome', 0xc8b070, [[X0 + 0.08, 0.92, ZB + 0.07], [X1 - 0.08, 0.92, ZB + 0.07]], 0.019, { seg: 8 });
    for (const x of [X0 + 0.07, X1 - 0.07]) D.tube('chrome', 0xc8b070, [[x, 0.92, ZB + 0.12], [x, 0.92, ZF - 0.35]], 0.019, { seg: 8 });
    for (const [x, z] of [[X0 + 0.08, ZB + 0.07], [X1 - 0.08, ZB + 0.07], [X0 + 0.07, ZF - 0.35], [X1 - 0.07, ZF - 0.35]]) D.box('chrome', 0xc8b070, 0.03, 0.03, 0.06, { x, y: 0.92, z });
    // the sill (the grooves the doors run in), the kick plates
    D.box('steel', 0xb0b4b8, 2 * DW + 0.1, 0.012, 0.16, { x: CX, y: 0.006, z: ZF + 0.07 });
    for (let i = 0; i < 5; i++) D.box('rubber', 0x222222, 2 * DW, 0.004, 0.006, { x: CX, y: 0.013, z: ZF + 0.03 + i * 0.025 });
    // ceiling: a bronze frame, six pin lights
    D.box('steel', 0x8a7048, X1 - X0 - 0.2, 0.03, 0.04, { x: CX, y: CH - 0.02, z: ZB + 0.12 }); D.box('steel', 0x8a7048, X1 - X0 - 0.2, 0.03, 0.04, { x: CX, y: CH - 0.02, z: ZF - 0.12 });
    for (const x of [X0 + 0.45, CX, X1 - 0.45]) for (const z of [ZB + 0.45, ZF - 0.45]) { D.cyl('chrome', 0xd0d0d0, 0.05, 0.012, { x, y: CH - 0.012, z }); D.cyl('plain', 0xfff2dc, 0.035, 0.004, { x, y: CH - 0.016, z, glow: 3 }); }
    k.lamp(CX - 0.5, CH - 0.15, (ZB + ZF) / 2, 0xffe8cc, 1.3, 3.2); k.lamp(CX + 0.5, CH - 0.15, (ZB + ZF) / 2, 0xffe8cc, 1.3, 3.2);
    // the emergency phone, the camera dome, the certificate frame
    D.box('steel', 0x8a9096, 0.12, 0.16, 0.02, { x: X0 + 0.005, y: 1.2, z: ZF - 0.3, ry: HP }); D.box('plastic', 0x1a1a1a, 0.06, 0.03, 0.03, { x: X0 + 0.02, y: 1.24, z: ZF - 0.3 });
    D.sphere('plastic', 0x101418, 0.05, { x: X0 + 0.15, y: CH - 0.02, z: ZB + 0.15, t1: PI / 2, ws: 10, hs: 5, rx: PI });
    D.box('wood', 0x6a4a2a, 0.012, 0.26, 0.2, { x: X0 + 0.006, y: 1.62, z: ZF - 0.32 }); D.box('paper', 0xf4f0e4, 0.004, 0.22, 0.16, { x: X0 + 0.013, y: 1.62, z: ZF - 0.32 });
    // the shaft outside the glass: two rails (they never seem to move), the cables
    for (const x of [X0 - 0.15, X1 + 0.15]) { D.box('iron', 0x3a3c40, 0.08, 9, 0.14, { x, y: 1.2, z: ZB - 0.3 }); D.box('iron', 0x3a3c40, 0.02, 9, 0.2, { x, y: 1.2, z: ZB - 0.3 }); }
    k.finish();
    // ---- door leaves: car pair (inside) and landing pair (in the wall), sliding apart
    const steel = this.steelTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const q = c.getContext('2d'); q.fillStyle = '#b8bcc0'; q.fillRect(0, 0, 128, 256); for (let x = 0; x < 128; x++) { q.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,40,40'},${Math.random() * 0.12})`; q.fillRect(x, 0, 1, 256); } q.fillStyle = 'rgba(0,0,0,.35)'; q.fillRect(0, 0, 3, 256); q.fillRect(125, 0, 3, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const leafGeo = this.leafGeo = new THREE.BoxGeometry(DW + 0.02, DH, 0.035);
    this.carMat = new THREE.MeshBasicMaterial({ map: steel, color: 0x9a9ea4 }); this.landMat = new THREE.MeshBasicMaterial({ map: steel, color: 0x9a9ea4 });
    this.leaves = [];
    for (const [z, m] of [[ZF + 0.07, this.carMat], [-9.97, this.landMat]]) for (const s of [-1, 1]) { const L = new THREE.Mesh(leafGeo, m); L.position.set(CX + s * DW / 2, DH / 2, z); L.userData.s = s; g.add(L); this.leaves.push(L); }
    // ---- the car's panel: a steel face with the numbers, and buttons that light up amber
    const PW = 0.3, PH = 0.8, PZ = ZF - 0.36, PY = 1.17, F = panelFace(192, 512), fg = F.g;
    fg.fillStyle = '#26292c'; fg.font = 'bold 22px Georgia, serif'; fg.textAlign = 'center'; fg.fillText('ALDERMERE', 96, 36); fg.font = '11px Arial'; fg.fillText('CAPACITY 1600 KG  21 PERSONS', 96, 56);
    const BR = 0.017, rows = 11, rowY = i => 0.92 + i * 0.05, colZ = c => PZ + (c ? 0.06 : -0.06), uOf = z => (z - (PZ - PW / 2)) / PW, vOf = y => 1 - (y - (PY - PH / 2)) / PH;
    const spots = [];
    LEVELS.forEach((L, i) => {
      const row = Math.floor(i / 2), col = i % 2, y = rowY(row), z = colZ(col);
      spots.push({ p: new V3(X1 - 0.012, y, z), i, kind: 'floor' });
      fg.fillStyle = '#1c1e20'; fg.font = 'bold 20px Arial'; fg.textAlign = 'center'; fg.textBaseline = 'middle'; fg.fillText(L, (uOf(z) + (col ? 0.17 : -0.17)) * 192, vOf(y) * 512);
      fg.fillStyle = 'rgba(30,30,30,.6)'; for (let d = 0; d < 3; d++) { fg.beginPath(); fg.arc((uOf(z) + (col ? 0.27 : -0.27)) * 192 + (d % 2) * 4, vOf(y) * 512 - 5 + d * 4, 1.4, 0, PI * 2); fg.fill(); }
    });
    for (const [kind, z, lab] of [['open', PZ - 0.06, '◀ ▶'], ['close', PZ + 0.06, '▶ ◀']]) { spots.push({ p: new V3(X1 - 0.012, 0.85, z), kind }); fg.fillStyle = '#1c1e20'; fg.font = 'bold 14px Arial'; fg.fillText(lab, uOf(z) * 192, vOf(0.85) * 512 + 24); }
    spots.push({ p: new V3(X1 - 0.012, 1.5, PZ), kind: 'alarm' }); fg.fillStyle = '#7a1a10'; fg.font = 'bold 13px Arial'; fg.fillText('ALARM', uOf(PZ) * 192, vOf(1.5) * 512 - 22);
    const ft = new THREE.CanvasTexture(F.c); ft.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), this.faceMat = new THREE.MeshBasicMaterial({ map: ft, color: 0xd8d8d8 }));
    face.position.set(X1 - 0.004, PY, PZ); face.rotation.y = -HP; g.add(face);
    // the hall plate between the two lifts (call: either button), and its button
    spots.push({ p: new V3(0, 1.12, -9.835), kind: 'call' }, { p: new V3(0, 1.03, -9.835), kind: 'call' });
    const hp = panelFace(96, 192); hp.g.fillStyle = '#222'; hp.g.font = 'bold 20px Arial'; hp.g.textAlign = 'center'; hp.g.fillText('▲', 48, 60); hp.g.fillText('▼', 48, 150);
    const ht = new THREE.CanvasTexture(hp.c); ht.colorSpace = THREE.SRGBColorSpace;
    const hall = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.24), this.hallMat = new THREE.MeshBasicMaterial({ map: ht, color: 0xcccccc })); hall.position.set(0, 1.075, -9.843); g.add(hall);
    // buttons: one instanced mesh (amber when lit)
    const bg = new THREE.CylinderGeometry(BR, BR * 1.06, 0.012, 16);
    const bm = this.btnMesh = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: 0xffffff }), spots.length); bm.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    spots.forEach((s, i) => { q.setFromAxisAngle(new V3(0, 0, 1), HP); if (s.kind === 'call') q.setFromAxisAngle(new V3(1, 0, 0), HP); m4.compose(s.p, q, new V3(1, 1, 1)); bm.setMatrixAt(i, m4); s.n = i; });
    g.add(bm); this.press = spots; this.paint();
    // ---- the numbers over the doors: inside, and out on the landing (with which way it's going)
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t }; };
    this.indIn = mk(128, 64); this.indOut = mk(128, 64);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.11), new THREE.MeshBasicMaterial({ map: this.indIn.t })); inside.position.set(CX, 2.24, ZF - 0.003); inside.rotation.y = PI; g.add(inside);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), new THREE.MeshBasicMaterial({ map: this.indOut.t })); out.position.set(CX, 2.38, -9.838); g.add(out);
    this.shown = null; this.show();
    // ---- the floor beams of the shaft, passing the glass as the car climbs (one per level)
    const beam = new THREE.BoxGeometry(X1 - X0 + 0.9, 0.42, 0.5);
    const bmat = new THREE.MeshBasicMaterial({ map: steel, color: 0x2a2c30 });
    this.beams = new THREE.InstancedMesh(beam, bmat, LEVELS.length * 2); this.beams.frustumCulled = false; g.add(this.beams);
    this.slab = new THREE.InstancedMesh(new THREE.BoxGeometry(X1 - X0 + 3.2, 0.05, 0.08), new THREE.MeshBasicMaterial({ color: 0xffd8a0 }), LEVELS.length); this.slab.frustumCulled = false; g.add(this.slab);   // (a strip of the lit floor behind the facade)
    this.placeBeams();
    this.mats = [this.carMat, this.landMat, this.faceMat, this.hallMat, bm.material, bmat, this.slab.material, inside.material, out.material];
    this.texs = [steel, ft, ht, this.indIn.t, this.indOut.t];
  }
  // collision for the car (every floor's kit carries it, and the door's blocker)
  solids(k) {
    const s = (a, b, c, d, e, f) => k.boxes.push({ min: new V3(a, b, c), max: new V3(d, e, f) });
    s(X0 - 0.1, 0, ZB - 0.1, X0, 2.6, ZF); s(X1, 0, ZB - 0.1, X1 + 0.1, 2.6, ZF);
    s(X0 - 0.1, 0, ZB - 0.12, X1 + 0.1, 2.6, ZB);
    s(X0 - 0.1, 0, ZF, CX - DW, 2.6, -10.1); s(CX + DW, 0, ZF, X1 + 0.1, 2.6, -10.1);
    s(X0, CH, ZB, X1, CH + 0.1, ZF);
    k.boxes.push(this.block);
  }
  placeBeams() {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new V3(1, 1, 1), p = new V3();
    LEVELS.forEach((L, i) => {
      const y = ELEV[i] - this.carY;
      m4.compose(p.set(CX, y - 0.24, ZB - 0.55), q, one); this.beams.setMatrixAt(i * 2, m4);
      m4.compose(p.set(CX, y + (i === 1 ? 4.6 : 3.0), ZB - 0.55), q, one); this.beams.setMatrixAt(i * 2 + 1, m4);
      m4.compose(p.set(CX, y + 0.05, ZB - 0.85), q, one); this.slab.setMatrixAt(i, m4);
    });
    this.beams.instanceMatrix.needsUpdate = true; this.slab.instanceMatrix.needsUpdate = true;
  }
  // button colours: amber for lit, steel otherwise
  paint() {
    const c = new THREE.Color();
    for (const s of this.press) {
      const on = (s.kind === 'floor' && (this.lit.has(s.i))) || (s.kind === 'call' && this.callLit) || (s.kind === 'alarm' && this.flash > 0) || (s.kind === 'open' && this.openLit > 0) || (s.kind === 'close' && this.closeLit > 0);
      this.btnMesh.setColorAt(s.n, on ? c.setRGB(1.6, 0.9, 0.35) : c.setRGB(0.62, 0.64, 0.66));
    }
    this.btnMesh.instanceColor.needsUpdate = true;
  }
  show() {
    const lvl = this.nearest(), arrow = this.state === 'moving' ? (this.v > 0 ? '▲' : '▼') : '';
    const key = LEVELS[lvl] + arrow; if (key === this.shown) return; this.shown = key;
    digits(this.indIn.g, 128, 64, LEVELS[lvl] + (arrow ? ' ' + arrow : '')); this.indIn.t.needsUpdate = true;
    digits(this.indOut.g, 128, 64, LEVELS[lvl] + (arrow ? ' ' + arrow : ''), '#ffb040', '#0c0806'); this.indOut.t.needsUpdate = true;
  }
  nearest() { let b = 0, d = 1e9; ELEV.forEach((e, i) => { const q = Math.abs(e - this.carY); if (q < d) { d = q; b = i; } }); return b; }
  // the landing doors take the floor's look (and its light)
  dress(tint, light) { this.landMat.color.setHex(tint).multiply(light); this.hallMat.color.copy(light).multiplyScalar(0.95); }
  // ---- pressing things
  act(s) {
    this.snd.click();
    if (s.kind === 'call') { this.callLit = true; if (this.state === 'closed' || this.state === 'closing') this.open(); else if (this.state === 'open') this.openT = 0; setTimeout(() => { this.callLit = false; this.paint(); }, 900); }
    else if (s.kind === 'open') { this.openLit = 0.6; if (this.state === 'closing' || (this.state === 'closed' && this.target < 0)) this.open(); else if (this.state === 'open') this.openT = 0; }
    else if (s.kind === 'close') { this.closeLit = 0.6; if (this.state === 'open') this.state = 'closing', this.snd.slide(0.08, 1.4); }
    else if (s.kind === 'alarm') { this.flash = 1.5; this.snd.ding(0.12); }
    else if (s.kind === 'floor') {
      if (this.state === 'moving' || this.state === 'arrive') return;
      if (s.i === this.level) { if (this.state !== 'open' && this.state !== 'opening') this.open(); else this.openT = 0; return; }
      this.lit.clear(); this.lit.add(s.i); this.target = s.i;
      if (this.state === 'open' || this.state === 'opening') { this.state = 'closing'; this.snd.slide(0.08, 1.4); this.H.prepare?.(s.i); }
      else if (this.state === 'closed') this.depart();
    }
    this.paint();
  }
  open() { if (this.state === 'open' || this.state === 'opening') return; this.state = 'opening'; this.snd.slide(0.08, 1.4); }
  // flat screen: look at a button, press E (or click)
  use(o, d, max) {
    let best = null, bt = Math.min(max, 2.6);
    for (const s of this.press) {
      const ox = s.p.x - o.x, oy = s.p.y - o.y, oz = s.p.z - o.z, t = ox * d.x + oy * d.y + oz * d.z; if (t < 0 || t > bt) continue;
      const qx = ox - d.x * t, qy = oy - d.y * t, qz = oz - d.z * t; if (qx * qx + qy * qy + qz * qz < 0.03 * 0.03) { best = s; bt = t; }
    }
    if (best) { this.act(best); return true; }
    return false;
  }
  // VR: a fingertip pushing one in
  fingers(hands) {
    const f = new V3();
    for (const h of hands) {
      if (!h.ctrl || !h.pos) continue;
      const tip = h.held?.tool ? null : f.set(0, 0, -0.09).applyQuaternion(h.quat).add(h.pos);
      let near = null;
      if (tip) for (const s of this.press) if (s.p.distanceTo(tip) < 0.028) { near = s; break; }
      const was = this.tips.get(h);
      if (near && was !== near) { this.act(near); this.tips.set(h, near); try { (h.src ?? h.ctrl)?.gamepad?.hapticActuators?.[0]?.pulse?.(0.4, 30); } catch { /* no haptics */ } }
      else if (!near && was && (!tip || was.p.distanceTo(tip) > 0.05)) this.tips.delete(h);
    }
  }
  depart() {
    if (!inCar(this.H.head())) { this.target = -1; this.lit.clear(); this.paint(); this.open(); return; }   // you're not in it: it waits for you
    this.state = 'moving'; this.v = 0; this.snd.hum(true, 0); this.H.prepare?.(this.target); this.H.depart(this.target);
  }
  // ---- each frame
  frame(dt, hands) {
    this.fingers(hands);
    this.openLit = Math.max(0, (this.openLit ?? 0) - dt); this.closeLit = Math.max(0, (this.closeLit ?? 0) - dt);
    if (this.flash > 0) { this.flash -= dt; if (this.flash <= 0) this.paint(); }
    const head = this.H.head(), inDoor = Math.abs(head.x - CX) < DW + 0.05 && head.z > ZF - 0.08 && head.z < -9.62;
    switch (this.state) {
      case 'opening': this.door = Math.min(1, this.door + dt / 1.35); if (this.door >= 1) { this.state = 'open'; this.openT = 0; } break;
      case 'open': this.openT += dt; if (inDoor) this.openT = Math.min(this.openT, 4); if (this.openT > (this.target >= 0 ? 2.2 : 9)) { this.state = 'closing'; this.snd.slide(0.08, 1.4); } break;
      case 'closing':
        if (inDoor && this.door > 0.25) { this.state = 'opening'; break; }   // (the safety edge: something in the way)
        this.door = Math.max(0, this.door - dt / 1.35);
        if (this.door <= 0) { this.state = 'closed'; if (this.target >= 0 && this.target !== this.level) this.depart(); }
        break;
      case 'moving': {
        const goal = ELEV[this.target], dy = goal - this.carY, dir = Math.sign(dy), dist = Math.abs(dy), A = 1.6, VMAX = 5.5;
        const want = Math.min(VMAX, Math.sqrt(2 * A * Math.max(0, dist - 0.02)) + 0.06) * dir;
        this.v += Math.max(-A * dt, Math.min(A * dt, want - this.v));
        // a floor that isn't lit yet: hold just short of it, levelling
        if (!this.H.ready() && dist < 0.6) this.v = dir * Math.min(Math.abs(this.v), Math.max(0.04, dist - 0.1));
        let step = this.v * dt; if (Math.abs(step) > dist) step = dy;
        this.carY += step;
        this.snd.hum(true, Math.min(1, Math.abs(this.v) / VMAX));
        if (Math.abs(goal - this.carY) < 0.004 && this.H.ready()) { this.carY = goal; this.v = 0; this.state = 'arrive'; this.arriveT = 0.35; this.snd.hum(false); }
        this.H.elev(this.carY); this.placeBeams();
        break;
      }
      case 'arrive':
        if ((this.arriveT -= dt) <= 0) { this.level = this.target; this.target = -1; this.lit.clear(); this.H.arrive(this.level); this.snd.ding(); this.paint(); this.state = 'opening'; this.snd.slide(0.08, 1.4); }
        break;
    }
    // the leaves: slide apart into the wall (the landing pair a beat behind the car's)
    for (const L of this.leaves) { const car = Math.abs(L.position.z - (ZF + 0.07)) < 0.01, k = car ? this.door : Math.max(0, Math.min(1, this.door * 1.08 - 0.04)), e = k * k * (3 - 2 * k); L.position.x = CX + L.userData.s * (DW / 2 + e * (DW + 0.02)); }
    // the doorway stops you while they're closed
    const shut = this.door < 0.75, y = shut ? 0 : -20;
    if (this.block.min.y !== y) { this.block.min.y = y; this.block.max.y = y + DH + 0.1; this.H.moved?.(); }
    this.show();
  }
  // back to a calm car on this level, doors open (after a reset)
  reset(level) {
    this.level = level; this.target = -1; this.lit.clear(); this.state = 'open'; this.door = 1; this.openT = 0; this.carY = ELEV[level]; this.v = 0; this.snd.hum(false);
    this.placeBeams(); this.paint(); this.shown = null; this.show();
  }
  dispose() { this.snd.hum(false); this.group?.traverse(o => { if (o.geometry && !o.name?.startsWith('kit:')) o.geometry.dispose(); else if (o.name?.startsWith('kit:') && o.geometry) o.geometry.dispose(); }); for (const m of this.mats ?? []) m.dispose(); for (const t of this.texs ?? []) t.dispose(); this.btnMesh?.dispose(); this.beams?.dispose(); this.slab?.dispose(); }
}
export { css };
