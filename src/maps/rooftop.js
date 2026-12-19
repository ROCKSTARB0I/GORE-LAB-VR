// The Rooftop, remastered: the same roof high over the city, by night (this file's default) and
// by day (rooftopDay.js, made from the same plan). A parapet with coping all round, the stair
// bulkhead with its door and wall lamp, an antenna mast and a satellite dish on top of it, a
// water tank up on steel legs, two big air-handling units with their ducts, condensers, vents,
// a lantern skylight, cable trays, puddles, and somebody's old sofa in the corner. Around it a
// whole skyline (a few merged meshes): lit windows, red aviation lights and a billboard by night,
// glass and haze by day. 20 x 20 m. Built with the map kit; signs painted in code (og_a.js).
import { Atlas, FX, glass, slabWall, skyline, txt, stripes, grime, triangleSign, bolt, HEAVY, COND, MONO, SANS, PI, TAU, HP, rng } from './og_a.js?v=66';

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const A = new Atlas(2048, 1024, 31);
A.cell('roof', 0, 0, 512, 192, (g, w, h, r) => { g.fillStyle = '#c8202a'; g.fillRect(0, 0, w, 70); txt(g, 'ROOF ACCESS', w / 2, 37, 50, '#fff', { font: HEAVY, maxW: w - 30 }); g.fillStyle = '#f4f4f0'; g.fillRect(0, 70, w, h - 70); txt(g, 'AUTHORISED PERSONNEL ONLY', w / 2, 108, 30, '#111', { font: HEAVY, maxW: w - 30 }); txt(g, 'DOOR MUST BE KEPT SHUT', w / 2, 152, 24, '#444', { maxW: w - 30 }); grime(g, w, h, r, 1.2); });
A.cell('hv', 512, 0, 256, 256, (g, w, h, r) => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); triangleSign(g, w / 2, h * 0.4, 190, (gg, x, y, s) => bolt(gg, x, y, s * 0.9)); txt(g, 'DANGER', w / 2, h * 0.8, 40, '#c8202a', { font: HEAVY }); txt(g, 'HIGH VOLTAGE', w / 2, h * 0.92, 24, '#111', { font: HEAVY, maxW: w - 20 }); grime(g, w, h, r, 1); });
A.cell('fall', 768, 0, 512, 192, (g, w, h, r) => { stripes(g, 0, 0, w, 36); stripes(g, 0, h - 36, w, 36); g.fillStyle = '#f4f2ea'; g.fillRect(0, 36, w, h - 72); txt(g, 'CAUTION  ·  FALL HAZARD', w / 2, 76, 40, '#111', { font: HEAVY, maxW: w - 30 }); txt(g, 'KEEP BACK FROM THE EDGE', w / 2, 122, 30, '#c8202a', { font: HEAVY, maxW: w - 30 }); grime(g, w, h, r, 1.2); });
A.cell('tank', 1280, 0, 256, 128, (g, w, h, r) => { g.fillStyle = '#2a3a4a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8d0d8'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); txt(g, 'TANK No. 2', w / 2, 36, 30, '#e8ecf0', { font: HEAVY }); txt(g, 'POTABLE WATER', w / 2, 72, 22, '#e8ecf0', { font: COND }); txt(g, '25 000 L', w / 2, 100, 20, '#9ab0c8', { font: MONO }); grime(g, w, h, r, 1.4); });
A.cell('rtu', 1536, 0, 256, 128, (g, w, h, r) => { g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d4f8a'; g.fillRect(0, 0, w, 34); txt(g, 'AIRMASTER 40', w / 2, 18, 22, '#fff', { font: HEAVY }); for (let i = 0; i < 5; i++) txt(g, ['MODEL  AM-40-R', 'SERIAL 0091-447', 'VOLTS  415 / 3', 'REFRIG  R-410', 'DO NOT OBSTRUCT'][i], 14, 48 + i * 16, 12, '#222', { align: 'left', font: MONO, weight: 'normal' }); grime(g, w, h, r, 1); });
A.cell('noentry', 1792, 0, 256, 256, (g, w, h, r) => { g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202a'; g.beginPath(); g.arc(w / 2, h * 0.42, 90, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(w / 2 - 64, h * 0.42 - 16, 128, 32); txt(g, 'NO ENTRY', w / 2, h * 0.88, 36, '#c8202a', { font: HEAVY }); grime(g, w, h, r, 1); });
A.cell('tag1', 0, 192, 512, 256, (g, w, h, r) => {   // graffiti: made-up letters, sprayed
  g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.lineCap = 'round';
  const word = (s, x, y, size, fill, line) => { g.save(); g.translate(x, y); g.rotate(-0.08); g.font = `bold ${size}px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * 0.16; g.strokeStyle = line; g.strokeText(s, 0, 0); g.fillStyle = fill; g.fillText(s, 0, 0); g.restore(); };
  word('SKYRAT', w / 2, h * 0.48, 130, '#3ad0ff', '#101418'); g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(80 + r() * 360, 70 + r() * 110, 3 + r() * 4, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(58,208,255,.6)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const x = 90 + r() * 330; g.beginPath(); g.moveTo(x, h * 0.62); g.lineTo(x + (r() - 0.5) * 3, h * 0.62 + 20 + r() * 50); g.stroke(); }
  word('2 HIGH', w * 0.7, h * 0.86, 40, '#ffe040', '#101418');
});
A.cell('tag2', 512, 256, 256, 192, (g, w, h, r) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(240,60,120,.9)'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(30, 140); g.bezierCurveTo(40, 30, 90, 30, 80, 120); g.bezierCurveTo(110, 40, 160, 40, 150, 130); g.lineTo(200, 60); g.lineTo(220, 130); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(20, 160); g.lineTo(236, 150); g.stroke(); });
A.cell('billboard', 768, 192, 1024, 512, (g, w, h, r) => {   // a made-up ad for the game's own made-up lab
  const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#0e1a2a'); q.addColorStop(1, '#2a0a14'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8202a'; g.beginPath(); g.arc(w * 0.78, h * 0.48, 170, 0, TAU); g.fill(); g.fillStyle = '#f4f4f0'; g.beginPath(); g.moveTo(w * 0.78, h * 0.48 - 120); g.bezierCurveTo(w * 0.78 + 90, h * 0.48 + 10, w * 0.78 + 60, h * 0.48 + 100, w * 0.78, h * 0.48 + 100); g.bezierCurveTo(w * 0.78 - 60, h * 0.48 + 100, w * 0.78 - 90, h * 0.48 + 10, w * 0.78, h * 0.48 - 120); g.fill();
  txt(g, 'GORE LAB', 60, h * 0.28, 140, '#f4f4f0', { font: HEAVY, align: 'left', maxW: w * 0.58 });
  txt(g, 'NOW HIRING', 66, h * 0.54, 70, '#c8202a', { font: HEAVY, align: 'left', maxW: w * 0.58 });
  txt(g, 'TEST SUBJECTS', 66, h * 0.7, 70, '#c8202a', { font: HEAVY, align: 'left', maxW: w * 0.58 });
  txt(g, 'GOOD PAY  ·  SHORT CAREERS', 68, h * 0.88, 34, '#9ab0c8', { align: 'left', maxW: w * 0.58 });
  grime(g, w, h, r, 0.6);
});
A.cell('hotel', 1792, 256, 128, 512, (g, w, h) => { g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, h); for (const [i, c] of [...'HOTEL'].entries()) txt(g, c, w / 2, 56 + i * 96, 86, '#ff4a3a', { font: HEAVY, glow: '#ff2a1a', blur: 18 }); });
A.cell('hotelday', 1920, 256, 128, 512, (g, w, h) => { g.fillStyle = '#2a2a30'; g.fillRect(0, 0, w, h); for (const [i, c] of [...'HOTEL'].entries()) txt(g, c, w / 2, 56 + i * 96, 86, '#d8d4cc', { font: HEAVY }); });
A.cell('wallpack', 0, 448, 128, 128, (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); q.addColorStop(0, '#fffaf0'); q.addColorStop(0.5, '#ffd890'); q.addColorStop(1, '#a87830'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let x = 8; x < w; x += 12) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 3, h); } });
A.cell('vents', 128, 448, 256, 128, (g, w, h) => { g.fillStyle = '#c8c4b8'; g.fillRect(0, 0, w, h); for (let y = 8; y < h - 6; y += 10) { g.fillStyle = '#4a4a48'; g.fillRect(8, y, w - 16, 5); g.fillStyle = '#e8e4d8'; g.fillRect(8, y + 5, w - 16, 2); } });
A.cell('moon', 0, 576, 256, 256, (g, w, h, r) => {
  g.clearRect(0, 0, w, h); const c = w / 2, R2 = 46;
  const halo = g.createRadialGradient(c, c, R2 * 0.9, c, c, c); halo.addColorStop(0, 'rgba(170,190,235,.45)'); halo.addColorStop(0.35, 'rgba(120,140,200,.12)'); halo.addColorStop(1, 'rgba(90,110,170,0)'); g.fillStyle = halo; g.fillRect(0, 0, w, h);
  const disc = g.createRadialGradient(c - 12, c - 14, 4, c, c, R2); disc.addColorStop(0, '#fbfcff'); disc.addColorStop(0.8, '#dfe6f4'); disc.addColorStop(1, '#b8c4dc'); g.fillStyle = disc; g.beginPath(); g.arc(c, c, R2, 0, TAU); g.fill();
  for (let i = 0; i < 14; i++) { const a = r() * TAU, d = r() * R2 * 0.75, s = 3 + r() * 9; g.fillStyle = `rgba(120,130,155,${0.18 + r() * 0.22})`; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU); g.fill(); }
});
A.cell('star', 256, 576, 64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.18, 'rgba(220,230,255,.8)'); q.addColorStop(0.5, 'rgba(160,180,255,.12)'); q.addColorStop(1, 'rgba(160,180,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
A.cell('dark', 384, 448, 128, 128,(g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2a2418'); q.addColorStop(1, '#0a0806'); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// ------------------------------------------------------------------ the plan, by night or by day
export function makeRoof(day) {
  const S = { blink: null, fest: null };   // (moving bits, for frame())
  return {
    key: day ? 'rooftopDay' : 'rooftop', name: day ? 'Rooftop (Day)' : 'Rooftop', short: day ? 'Roof Day' : undefined,
    blurb: day ? 'The same roof at noon. Glass towers, haze, and a long way down.' : 'Fourteen floors up at night, the whole city lit around you.',
    half: 10, ceil: 12,
    bg: day ? 0x9cc8ea : 0x070914, fog: day ? [0xa8c8e4, 40, 175] : [0x0b1022, 34, 165],
    hemi: day ? [0xffffff, 0x8a8f98, 2.1] : [0x9fb0ff, 0x1c1e2c, 1.25], sun: day ? [0xfff3d8, 1.8] : [0xbfd0ff, 0.85],
    amb: 'wind',
    playerStart: [0, 4.0, 0],
    dummySpots: [[-1.8, -2.6], [0.6, -3.2], [2.6, -2.2], [4.2, -3.8], [-3.8, -1.2], [3.6, 0.4], [1.0, -0.8]],
    survivalSpots: [[-4.8, -8.4], [0.6, -8.6], [4.2, -8.8], [8.4, -8.9], [8.8, -4.0], [8.6, 5.6], [6.6, 8.6], [1.0, 8.6], [-3.4, 8.6], [-6.6, 4.6], [-8.6, 1.2], [-8.6, -4.6], [-4.8, -5.2], [5.6, 0.6]],
    shot: day ? { pos: [6.4, 2.0, 8.2], look: [-3.6, 2.2, -8.0] } : { pos: [7.4, 2.0, 6.8], look: [-4.0, 3.9, -8.6] },
    frame(t) {
      if (S.blink) S.blink.material.opacity = (t % 1.6) < 0.7 ? 1 : 0.12;
    },
    build(k) {
      const C = 12, H = 10, R = (a, b) => k.rand(a, b), fx = new FX(k, A), panes = [], night = !day;
      k.amb = day ? [0xb8c8e0, 0.46] : [0x6a7aaa, 0.23]; k.itemRef = day ? 1.0 : 0.5;
      for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);
      k.taken.push({ x0: -2.5, x1: -0.7, z0: -1.2, z1: 4.2, y0: 0, y1: 3, it: null });   // the weapons table
      const sign = (cell, x, y, z, face, w, h, t = 1, o) => fx.add('lit', cell, x, y, z, face, w, h, t, o);
      // the sky's own light: the sun, or the moon, far off (for shadows in the bake)
      if (day) k.lamp(45, 120, 75, 0xfff0d8, 26000, 1000); else k.lamp(-140, 220, -220, 0x8ea8dc, 52000, 1000);

      // ------------------------------------------------ the roof: membrane, paver walkways, parapet with coping
      k.floor(-H, -H, H, H, 'asphalt', { tint: day ? [0.95, 0.95, 0.98] : [0.82, 0.83, 0.88], step: 0.5 });
      const pav = (x0, z0, x1, z1) => k.floor(x0, z0, x1, z1, 'sidewalk', { y: 0.025, tint: day ? [0.95, 0.94, 0.9] : [0.85, 0.85, 0.84] });
      pav(-6.2, -8.8, 5.6, -7.6); pav(-5.8, -7.6, -4.6, 8.6); pav(6.6, -4.0, 7.2, 5.6);
      for (const [x0, z0, x1, z1] of [[-6.2, -8.8, 5.6, -7.6], [-5.8, -7.6, -4.6, 8.6]]) for (const [a, b, c] of (x1 - x0 > z1 - z0 ? [[z0, 'z'], [z1, 'Z']].map(([zz, f]) => [zz, f, 1]) : [[x0, 'x'], [x1, 'X']].map(([xx, f]) => [xx, f, 0]))) {
        if (c) k.box(x0, 0, a - (b === 'z' ? 0 : 0.0), x1, 0.025, a + 0.001, 'sidewalk', { collide: false, shadow: false, faces: b === 'z' ? 'z' : 'Z' }); else k.box(a, 0, z0, a + 0.001, 0.025, z1, 'sidewalk', { collide: false, shadow: false, faces: b === 'x' ? 'x' : 'X' });
      }
      const PB = [[0, 0.12, 'concrete', [0.55, 0.55, 0.55]], [0.12, 1.1, 'brick', day ? [0.95, 0.9, 0.86] : [0.8, 0.76, 0.74]]];
      slabWall(k, -10.45, -10.15, 10.45, -10.15, { t: 0.3, h: 1.1, bands: PB }); slabWall(k, -10.45, 10.15, 10.45, 10.15, { t: 0.3, h: 1.1, bands: PB });
      slabWall(k, -10.15, -10.3, -10.15, 10.3, { t: 0.3, h: 1.1, bands: PB }); slabWall(k, 10.15, -10.3, 10.15, 10.3, { t: 0.3, h: 1.1, bands: PB });
      const CT = day ? [1.1, 1.1, 1.08] : [0.95, 0.95, 0.95];
      k.box(-10.4, 1.1, -10.4, 10.4, 1.2, -9.95, 'concrete', { tint: CT }); k.box(-10.4, 1.1, 9.95, 10.4, 1.2, 10.4, 'concrete', { tint: CT });
      k.box(-10.4, 1.1, -9.95, -9.95, 1.2, 9.95, 'concrete', { tint: CT }); k.box(9.95, 1.1, -9.95, 10.4, 1.2, 9.95, 'concrete', { tint: CT });
      // lightning tape along the coping, air terminals at the corners and the middles
      for (const [x, z, L, ax] of [[0, -10.17, 20.6, 1], [0, 10.17, 20.6, 1], [-10.17, 0, 20.6, 0], [10.17, 0, 20.6, 0]]) k.det.box('steel', 0xb08a60, ax ? L : 0.025, 0.006, ax ? 0.025 : L, { x, y: 1.203, z, b: 0 });
      for (const [x, z] of [[-10.17, -10.17], [10.17, -10.17], [-10.17, 10.17], [10.17, 10.17], [0, -10.17], [0, 10.17], [-10.17, 0], [10.17, 0]]) { k.det.rod('steel', 0xb08a60, 0.008, 0.6, { x, y: 1.5, z, rz: HP }); k.det.box('steel', 0x8a8a8a, 0.06, 0.03, 0.06, { x, y: 1.215, z }); }
      // scuppers and drains, puddles, tar patches, streaks
      for (const [x, z] of [[-9.6, -9.6], [9.6, -9.6], [-9.6, 9.6], [9.6, 9.6], [0.2, 9.6]]) { k.decal('drain', x, 0, z, 'floor', 0.4, 0.4); k.decal('water', x, 0, z, 'floor', 2.2, 1.6, R(0, 3), day ? 0.55 : 0.85); }
      for (const [x, z, s] of [[-2.4, 1.6, 2.6], [2.8, -5.6, 2.0], [5.0, 3.6, 1.8], [-6.8, -3.4, 1.6], [1.4, 6.4, 2.2]]) k.decal('water', x, 0, z, 'floor', s, s * 0.7, R(0, 3), day ? 0.5 : 0.9);
      for (const [x, z] of [[-3.0, -4.2], [3.6, 2.2], [-7.4, 6.0], [6.0, -2.6], [0.4, -6.4]]) k.decal('oil', x, 0, z, 'floor', R(0.8, 1.6), R(0.6, 1.2), R(0, 3), 0.7);
      for (const [x, z, f] of [[-9.99, -4, '+x'], [9.99, 3, '-x'], [3, -9.99, '+z'], [-5, 9.99, '-z']]) k.decal('mould', x, 0.25, z, f, 2.4, 0.5, 0, 0.8);
      k.decal('grime', 0, 0, 0, 'floor', 14, 14, 0, 0.35); k.decal('crack', -1.4, 0, -1.0, 'floor', 2.6, 0.9, 0.5); k.decal('crack', 4.2, 0, 6.4, 'floor', 2.2, 0.8, 2.0);
      sign('fall', 0, 0.62, 9.99, '-z', 1.3, 0.49); sign('fall', 9.99, 0.62, -1.0, '-x', 1.3, 0.49); sign('fall', -9.99, 0.62, 1.0, '+x', 1.3, 0.49);

      // ------------------------------------------------ the stair bulkhead (north-west), its door, lamp and graffiti
      const BX0 = -9.95, BX1 = -6.2, BZ0 = -9.95, BZ1 = -6.6, BH = 3.0;
      k.box(BX0, 0, BZ0, BX1, BH, BZ1, 'brick', { tint: day ? [0.95, 0.88, 0.84] : [0.8, 0.74, 0.72] });
      k.box(BX0 - 0.05, BH, BZ0 - 0.05, BX1 + 0.15, BH + 0.2, BZ1 + 0.15, 'concrete', { tint: CT });
      k.det.box('paint', 0x4a5a62, 0.05, 2.1, 1.0, { x: BX1 + 0.025, y: 1.05, z: -8.25, b: 0.006 });
      k.det.box('steel', 0xc8ccd0, 0.04, 0.04, 0.14, { x: BX1 + 0.07, y: 1.0, z: -7.85 }); k.det.box('steel', 0x8a9098, 0.04, 0.05, 0.8, { x: BX1 + 0.06, y: 1.85, z: -8.25 });
      for (const dz of [-0.53, 0.53]) k.det.box('steel', 0x2a2e34, 0.06, 2.16, 0.06, { x: BX1 + 0.03, y: 1.08, z: -8.25 + dz }); k.det.box('steel', 0x2a2e34, 0.06, 0.06, 1.12, { x: BX1 + 0.03, y: 2.16, z: -8.25 });
      k.det.box('concrete', 0xa8a8a0, 0.4, 0.15, 1.3, { x: BX1 + 0.2, y: 0.075, z: -8.25 });
      sign('roof', BX1 + 0.012, 2.5, -8.25, '+x', 1.0, 0.375); sign('noentry', BX1 + 0.012, 1.55, -7.25, '+x', 0.36, 0.36);
      sign('tag1', BX1 + 0.012, 1.35, -9.35, '+x', 1.1, 0.55, 0.9); sign('tag2', -8.2, 1.3, BZ1 + 0.012, '+z', 1.0, 0.75, 0.9); sign('tag1', -7.8, 2.0, BZ1 + 0.012, '+z', 1.5, 0.75, 0.75);
      // the wall pack over the door
      k.det.box('paint', 0x2a2c30, 0.16, 0.22, 0.3, { x: BX1 + 0.08, y: 2.82, z: -8.25, b: 0.02 });
      fx.add('glow', 'wallpack', BX1 + 0.165, 2.8, -8.25, '+x', 0.24, 0.14, night ? 1 : 0.55);
      if (night) { k.lamp(BX1 + 0.6, 2.6, -8.25, 0xffcf80, 3.2, 9); k.halo(BX1 + 0.22, 2.78, -8.25, 0xffd090, 0.5); }
      // on its roof: the antenna mast (red light on top) and a satellite dish
      const MX = -8.9, MZ = -9.0, MT = 9.6, top = BH + 0.2;
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; k.det.rod('steel', 0xc8ccd0, 0.02, MT - top, { x: MX + Math.cos(a) * 0.16, y: (MT + top) / 2, z: MZ + Math.sin(a) * 0.16, rz: HP }); }
      for (let y = top + 0.4; y < MT; y += 0.5) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, b2 = (i + 1) / 3 * TAU, x1 = MX + Math.cos(a) * 0.16, z1 = MZ + Math.sin(a) * 0.16, x2 = MX + Math.cos(b2) * 0.16, z2 = MZ + Math.sin(b2) * 0.16; k.det.tube('steel', 0xa8b0b8, [[x1, y, z1], [x2, y + 0.25, z2]], 0.008, { seg: 4, n: 2 }); }
      k.det.rod('steel', 0xc8ccd0, 0.012, 1.4, { x: MX, y: MT + 0.7, z: MZ, rz: HP });
      for (const y of [MT - 1.2, MT - 2.0]) k.det.box('plastic', 0xe8e8e0, 0.1, 0.9, 0.06, { x: MX + 0.24, y, z: MZ, b: 0.01 });
      k.det.sphere('plain', 0xff2010, 0.07, { x: MX, y: MT + 1.42, z: MZ, glow: 3.2 });
      for (const [dx, dz] of [[1.4, 1.4], [-0.0, -0.0]]) void dx;   // (guy wires below)
      for (const [x2, z2] of [[-6.4, -9.8], [-9.8, -6.8], [-6.6, -6.8]]) k.wire([[MX, MT - 0.4, MZ], [x2, top + 0.02, z2]], 0.003, 0x6a6a6a);
      const DX = -7.1, DZ = -7.4;
      k.det.lathe('paint', 0xe8e8e4, [[0, -0.02], [0.45, 0.1], [0.62, 0.22], [0.6, 0.23], [0.44, 0.12], [0, 0.0]], { seg: 20, x: DX, y: top + 1.0, z: DZ, rx: -1.0, ry: 0.8 });
      k.det.rod('steel', 0x8a9098, 0.03, 1.0, { x: DX, y: top + 0.5, z: DZ, rz: HP }); k.det.box('steel', 0x8a9098, 0.5, 0.04, 0.5, { x: DX, y: top + 0.02, z: DZ });
      k.det.tube('steel', 0x8a9098, [[DX, top + 1.0, DZ], [DX + 0.3, top + 1.3, DZ + 0.35]], 0.01, { seg: 4, n: 2 }); k.det.box('plastic', 0x2a2c30, 0.08, 0.08, 0.12, { x: DX + 0.32, y: top + 1.32, z: DZ + 0.37 });
      k.solid(BX0, 0, BZ0, BX1, BH + 0.2, BZ1);
      // the cable tray from the bulkhead down the west parapet
      k.det.box('galv', 0xb0b8c0, 0.3, 0.06, 13.2, { x: -9.55, y: 0.3, z: -0.0, b: 0 });
      for (let z = -6.2; z <= 6.4; z += 1.4) { k.det.box('galv', 0x8a9098, 0.04, 0.27, 0.04, { x: -9.55, y: 0.135, z }); k.det.box('concrete', 0x9a9a92, 0.3, 0.08, 0.22, { x: -9.55, y: 0.04, z }); }
      for (const dx of [-0.08, 0, 0.07]) k.det.box('rubber', 0x1a1a1a, 0.04, 0.035, 13.0, { x: -9.55 + dx, y: 0.35, z: 0, b: 0 });
      k.solid(-9.72, 0, -6.6, -9.38, 0.34, 6.6, { shadow: false });
      sign('hv', -9.4, 0.7, -6.2, '+z', 0.3, 0.3);

      // ------------------------------------------------ the water tank on its legs (north-east)
      const TX = 6.9, TZ = -6.9, LG = 2.8, TR2 = 1.25;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.det.box('paint', 0x3a3e44, 0.16, LG, 0.16, { x: TX + sx * 0.95, y: LG / 2, z: TZ + sz * 0.95, b: 0.01 }); k.det.box('concrete', 0x9a9a92, 0.4, 0.1, 0.4, { x: TX + sx * 0.95, y: 0.05, z: TZ + sz * 0.95 }); k.solid(TX + sx * 0.95 - 0.08, 0, TZ + sz * 0.95 - 0.08, TX + sx * 0.95 + 0.08, LG, TZ + sz * 0.95 + 0.08); }
      for (const y of [0.9, 1.9]) { for (const s of [-1, 1]) { k.det.box('paint', 0x3a3e44, 1.9, 0.08, 0.06, { x: TX, y, z: TZ + s * 0.95 }); k.det.box('paint', 0x3a3e44, 0.06, 0.08, 1.9, { x: TX + s * 0.95, y, z: TZ }); } }
      for (const s of [-1, 1]) { k.det.box('steel', 0x4a4e54, 2.2, 0.04, 0.04, { x: TX, y: 1.4, z: TZ + s * 0.95, rz: 0.48 }); k.det.box('steel', 0x4a4e54, 0.04, 0.04, 2.2, { x: TX + s * 0.95, y: 1.4, z: TZ, rx: 0.48 }); }
      k.det.box('grille', 0x8a9098, 2.6, 0.06, 2.6, { x: TX, y: LG + 0.03, z: TZ, b: 0 });
      k.det.lathe('oldwood', day ? 0xd0b898 : 0xa89070, [[0, 0], [TR2, 0], [TR2, 2.4], [TR2 + 0.04, 2.42], [0.15, 3.05], [0, 3.1]], { seg: 24, x: TX, y: LG + 0.06, z: TZ });
      for (const y of [0.25, 0.75, 1.25, 1.75, 2.2]) k.det.torus('iron', 0x4a4440, TR2 + 0.012, 0.014, { x: TX, y: LG + 0.06 + y, z: TZ, rx: HP, ts: 28 });
      k.det.cyl('steel', 0x6a6a6a, 0.04, 0.3, { x: TX, y: LG + 3.12, z: TZ, seg: 8 });
      sign('tank', TX - TR2 - 0.01, LG + 1.4, TZ, '-x', 0.7, 0.35);
      k.solid(TX - TR2, LG, TZ - TR2, TX + TR2, LG + 3.1, TZ + TR2);
      // ladder up the south-west leg to the platform
      for (const s of [-0.2, 0.2]) k.det.box('steel', 0x6a7078, 0.04, LG + 0.9, 0.04, { x: TX - 0.95 - 0.25, y: (LG + 0.9) / 2, z: TZ + 0.95 + s });
      for (let y = 0.3; y < LG + 0.8; y += 0.3) k.det.box('steel', 0x8a9098, 0.03, 0.03, 0.4, { x: TX - 0.95 - 0.25, y, z: TZ + 0.95 });
      k.pipe([[TX + 0.3, LG + 0.06, TZ + 0.3], [TX + 0.3, 0.4, TZ + 0.3], [TX + 0.3, 0.4, TZ + 2.4], [TX + 0.3, 0.0, TZ + 2.4]], 0.05, 'galv');
      k.decal('water', TX + 0.3, 0, TZ + 2.0, 'floor', 1.6, 1.2, 0.4, 0.8); k.decal('rustdrip', TX + 0.97, 1.5, TZ + 1.04, '+z', 0.3, 1.2);

      // ------------------------------------------------ two air-handling units (east) with ducts, condensers on the south
      const rtu = (zc) => {
        const x0 = 7.35, x1 = 9.05, z0 = zc - 1.5, z1 = zc + 1.5, xm = (x0 + x1) / 2;
        k.det.box('galv', 0x9aa0a8, x1 - x0 + 0.1, 0.25, z1 - z0 + 0.1, { x: xm, y: 0.125, z: zc, b: 0.01 });
        k.det.box('enamel', day ? 0xe0dcd0 : 0xc8c4b8, x1 - x0, 1.3, z1 - z0, { x: xm, y: 0.9, z: zc, b: 0.02 });
        fx.add('lit', 'vents', x0 - 0.005, 0.85, zc - 0.6, '-x', 1.3, 0.62); fx.add('lit', 'vents', x0 - 0.005, 0.85, zc + 0.75, '-x', 0.9, 0.62);
        fx.add('lit', 'rtu', x0 - 0.005, 1.32, zc + 0.75, '-x', 0.5, 0.25);
        for (const dz of [-0.75, 0.75]) { k.det.lathe('paint', 0x8a8a84, [[0.42, 0], [0.42, 0.12], [0.4, 0.14], [0.36, 0.14], [0.36, 0.02]], { seg: 20, x: xm, y: 1.55, z: zc + dz }); k.det.cyl('grille', 0x9a9a94, 0.37, 0.01, { x: xm, y: 1.66, z: zc + dz, seg: 20 }); k.det.cyl('plastic', 0x2a2a2a, 0.08, 0.04, { x: xm, y: 1.6, z: zc + dz, seg: 10 }); }
        for (const z of [z0 + 0.4, z1 - 0.4]) k.det.box('steel', 0xc8ccd0, 0.02, 0.12, 0.04, { x: x0 - 0.015, y: 0.9, z });
        k.solid(x0, 0, z0, x1, 1.55, z1);
        // supply and return ducts into the roof
        k.duct(6.1, 0.25, zc - 0.95, 7.35, 0.85, zc - 0.35, { collide: true }); k.duct(5.6, 0.0, zc - 1.1, 6.1, 0.95, zc - 0.2, { collide: true });
        k.det.box('galv', 0x8a9098, 0.6, 0.05, 1.0, { x: 5.85, y: 0.975, z: zc - 0.65, b: 0.01 });
        k.pipe([[x0 - 0.02, 0.5, zc + 1.3], [6.4, 0.5, zc + 1.3], [6.4, 0.02, zc + 1.3]], 0.02, 'black');
      };
      rtu(-1.4); rtu(2.6);
      sign('hv', 9.04 + 0.012, 0.9, 2.6, '+x', 0.26, 0.26);
      for (const x of [2.0, 3.3, 4.6]) {
        k.det.box('enamel', 0xd8d8d0, 0.9, 0.75, 0.45, { x, y: 0.375 + 0.12, z: 9.55, b: 0.02 }); k.det.box('concrete', 0x9a9a92, 1.0, 0.12, 0.55, { x, y: 0.06, z: 9.55 });
        k.det.cyl('grille', 0x8a8a84, 0.27, 0.01, { x, y: 0.5, z: 9.32, rx: HP, c: true, seg: 18 }); k.det.cyl('plastic', 0x2a2a2a, 0.06, 0.02, { x, y: 0.5, z: 9.31, rx: HP, c: true, seg: 10 });
        k.pipe([[x + 0.3, 0.6, 9.78], [x + 0.3, 0.9, 9.9], [-0.5, 0.9, 9.9]], 0.012, 'copper');
      }
      k.solid(1.5, 0, 9.3, 5.1, 0.87, 9.8);
      // mushroom vents and stacks
      for (const [x, z, s] of [[-1.8, 8.4, 1], [-0.2, 9.0, 0.8], [3.0, -9.1, 1], [-3.6, -8.4, 0.9], [9.3, 7.8, 1.1], [-2.8, -9.4, 0.7], [5.6, 7.4, 0.9]]) {
        k.det.cyl('galv', 0xb0b8c0, 0.1 * s, 0.55 * s, { x, y: 0, z, seg: 12 }); k.det.lathe('galv', 0xc0c8d0, [[0.02, 0], [0.24 * s, 0.02], [0.24 * s, 0.06], [0.05, 0.2 * s], [0, 0.21 * s]], { seg: 14, x, y: 0.55 * s, z });
        k.solid(x - 0.12 * s, 0, z - 0.12 * s, x + 0.12 * s, 0.7 * s, z + 0.12 * s);
      }
      for (const [x, z, h2] of [[1.6, -9.3, 1.6], [-5.4, -9.4, 2.2]]) { k.det.cyl('iron', 0x5a5a5a, 0.08, h2, { x, y: 0, z, seg: 10 }); k.det.lathe('iron', 0x4a4a4a, [[0.08, 0], [0.16, 0.02], [0.12, 0.12], [0, 0.14]], { seg: 10, x, y: h2, z }); k.solid(x - 0.09, 0, z - 0.09, x + 0.09, h2, z + 0.09); }

      // ------------------------------------------------ the lantern skylight (lit from the stairwell below)
      const SX = -5.6 + 3.4, SZ = 7.0, SW2 = 1.1, SD = 0.8;
      k.box(SX - SW2, 0, SZ - SD, SX + SW2, 0.42, SZ + SD, 'concrete', { tint: CT });
      for (const [x, z, w, d] of [[SX, SZ - SD + 0.03, SW2 * 2, 0.05], [SX, SZ + SD - 0.03, SW2 * 2, 0.05], [SX - SW2 + 0.03, SZ, 0.05, SD * 2], [SX + SW2 - 0.03, SZ, 0.05, SD * 2]]) k.det.box('paint', 0x3a4048, w, 0.05, d, { x, y: 0.88, z });
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.det.box('paint', 0x3a4048, 0.05, 0.46, 0.05, { x: SX + sx * (SW2 - 0.03), y: 0.65, z: SZ + sz * (SD - 0.03) });
      k.det.box('paint', 0x3a4048, 0.05, 0.05, SD * 2, { x: SX, y: 0.88, z: SZ });
      panes.push({ x: SX, y: 0.66, z: SZ - SD + 0.03, face: '-z', w: SW2 * 2 - 0.06, h: 0.44 }, { x: SX, y: 0.66, z: SZ + SD - 0.03, face: '+z', w: SW2 * 2 - 0.06, h: 0.44 }, { x: SX - SW2 + 0.03, y: 0.66, z: SZ, face: '-x', w: SD * 2 - 0.06, h: 0.44 }, { x: SX + SW2 - 0.03, y: 0.66, z: SZ, face: '+x', w: SD * 2 - 0.06, h: 0.44 }, { x: SX, y: 0.9, z: SZ, face: 'up', w: SW2 * 2 - 0.06, h: SD * 2 - 0.06 });
      fx.add('glow', 'dark', SX, 0.425, SZ, 'up', SW2 * 2 - 0.1, SD * 2 - 0.1, night ? 1.4 : 0.6);
      if (night) k.lamp(SX, 1.0, SZ, 0xffd8a0, 0.9, 4);
      k.solid(SX - SW2, 0, SZ - SD, SX + SW2, 0.9, SZ + SD);

      // ------------------------------------------------ somebody's corner: an old sofa, chairs, a cooler, bottles, festoon lights
      k.place('sofa', -10, 0, 6.6, HP, { back: true });
      k.place('campchair', -7.6, 0, 8.6, -2.2); k.place('campchair', -7.4, 0, 5.0, -0.9);
      k.place('cooler', -8.1, 0, 6.6, 0.3);
      k.scatter(-9.0, 4.4, -6.6, 9.4, { bottle: 5, soda: 3, magazine: 1, radio: 1, trashbag: 1, mug: 1 }, 10, { pad: 0.05 });
      k.place('lantern', -8.15, 0.42, 6.55, 0, { fixed: true }); if (night) k.lamp(-8.15, 0.7, 6.55, 0xffa850, 1.1, 5);
      const fest = [[BX1 + 0.1, 2.7, -6.7], [-7.6, 2.3, -2.0], [-8.4, 2.4, 2.6], [-9.9, 2.2, 6.4], [-6.0, 2.5, 9.9]];
      k.det.rod('steel', 0x4a4e54, 0.03, 2.5, { x: -6.0, y: 1.25, z: 9.9, rz: HP }); k.det.rod('steel', 0x4a4e54, 0.03, 2.4, { x: -9.9, y: 1.2, z: 6.4, rz: HP }); k.det.rod('steel', 0x4a4e54, 0.03, 2.3, { x: -7.6, y: 1.15, z: -2.0, rz: HP }); k.det.rod('steel', 0x4a4e54, 0.03, 2.4, { x: -8.4, y: 1.2, z: 2.6, rz: HP });
      for (const [px, pz] of [[-6.0, 9.9], [-9.9, 6.4], [-7.6, -2.0], [-8.4, 2.6]]) k.solid(px - 0.04, 0, pz - 0.04, px + 0.04, 2.4, pz + 0.04);
      k.wire(fest, 0.004, 0x1a1a1a);
      for (let i = 0; i + 1 < fest.length; i++) { const [a, b] = [fest[i], fest[i + 1]]; for (let t = 0.12; t < 1; t += 0.2) { const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * 0.06 - 0.06; k.det.sphere('plain', night ? [0xffd890, 0xffb070, 0xfff0c0][(i * 5 + Math.round(t * 5)) % 3] : 0xd8d0c0, 0.035, { x, y, z, ws: 8, hs: 6, glow: night ? 3 : 0 }); if (night && (Math.round(t * 5) % 2 === 0)) k.halo(x, y, z, 0xffc880, 0.18); } }
      if (night) { k.lamp(-8.4, 2.0, 5.6, 0xffc070, 1.2, 6); k.lamp(-7.8, 2.0, 0.4, 0xffc070, 0.8, 5); }
      k.decal('oldblood', -8.6, 0, 7.4, 'floor', 0.8, 0.6, 0.4, 0.4); k.decal('grime', -8.2, 0, 6.8, 'floor', 3.4, 4.6, 0, 0.6);

      // ------------------------------------------------ the floodlight on the south-east corner, loose junk
      k.det.rod('steel', 0x4a4e54, 0.05, 4.0, { x: 9.5, y: 2.0, z: 9.5, rz: HP }); k.det.box('paint', 0x2a2c30, 0.5, 0.36, 0.2, { x: 9.3, y: 4.0, z: 9.3, ry: -PI / 4, rx: 0.5, b: 0.02 });
      fx.add('glow', 'wallpack', 9.22, 3.94, 9.22, '-z', 0.4, 0.26, night ? 1 : 0.5); k.solid(9.4, 0, 9.4, 9.6, 4.0, 9.6);
      if (night) { k.lamp(8.6, 3.6, 8.6, 0xe8f0ff, 5.5, 15); k.halo(9.2, 3.9, 9.2, 0xe8f0ff, 0.6); }
      k.scatter(4.2, -9.4, 9.4, -5.0, { pipe: 2, bucket: 1, paintcan: 2, cone: 1, boxM: 1 }, 5, { pad: 0.15 });
      k.scatter(5.6, -0.2, 7.1, 1.2, { toolbox: 1, wrench: 1, adjwrench: 1, screwdriver: 1, ducttape: 1, cordreel: 1, worklight: 1 }, 5, { pad: 0.05 });
      k.scatter(-4.0, -9.6, 1.0, -8.9, { boxM: 1, tyre: 1, crowbar: 1, sledge: 1, bucket: 1 }, 4, { pad: 0.1 });
      k.scatter(0.6, 7.6, 5.4, 8.9, { boxM: 1, trashbag: 1, bottle: 2, pipe: 1, cone: 1 }, 4, { pad: 0.2 });
      k.pile('pallet', 4.0, 6.0, 2, 0.15);

      k.finish();
      fx.build();
      glass(k, panes, day ? [0.7, 0.8, 0.88] : [0.5, 0.56, 0.66]);

      // ------------------------------------------------ the city all round (outside the kit: a few merged meshes)
      // near ones sit below us (we look down on their roofs); the tall ones stand further off
      const towers = [
        [-2, -36, 24, 14, -9, 0], [26, -26, 14, 12, -16, 1], [32, 4, 14, 20, -5, 2], [28, 32, 16, 14, -20, 3], [2, 36, 22, 12, -12, 1],
        [-26, 28, 16, 16, -3, 0], [-32, -4, 12, 20, -14, 2], [-30, -32, 16, 14, 14, 3], [-56, 12, 18, 18, 30, 1], [56, -22, 18, 16, 42, 0],
        [14, -66, 20, 18, 58, 3], [-10, 68, 18, 18, 26, 2], [-44, -58, 16, 16, 48, 0], [52, 44, 16, 18, 22, 1],
      ];
      const city = skyline(k.group, { night, seed: 77, street: -44, towers, count: 40, rMin: 50, rMax: 94, own: { x0: -10.3, z0: -10.3, x1: 10.3, z1: 10.3, top: 0, style: 2 }, lights: [[MX, MT + 1.42, MZ, 1.3]] });
      S.blink = city.blink;
      // the night sky: a moon and a few hundred stars (additive cards, no fog, one draw call)
      if (night) {
        const sky = new FX(k, A), sr = rng(404);
        sky.add('add', 'moon', -30, 44, -62, '+z', 16, 16, [1, 1, 1]);
        for (let i = 0; i < 260; i++) {
          const a = sr() * TAU, el = 0.12 + Math.asin(sr()) * 0.95, cx = Math.cos(el), d = [Math.cos(a) * cx, Math.sin(el), Math.sin(a) * cx], R3 = 84;
          const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]), f = ay > ax && ay > az ? 'down' : ax > az ? (d[0] > 0 ? '-x' : '+x') : (d[2] > 0 ? '-z' : '+z');
          const s = 0.4 + sr() * sr() * 0.9, b = 0.35 + sr() * 0.65, tint = sr() < 0.2 ? [b, b * 0.92, b * 0.8] : [b * 0.9, b * 0.95, b];
          sky.add('add', 'star', d[0] * R3, d[1] * R3, d[2] * R3, f, s, s, tint);
        }
        sky.build();
      }
      // the billboard on the low building to the east, facing us, and its lamps; a hotel sign
      const BBX = 24.95, BBY = -9.2;
      const bb = new FX(k, A);
      bb.add('glow', 'billboard', BBX, BBY, 4, '-x', 12, 6, night ? 0.95 : 0.85);
      bb.add('glow', night ? 'hotel' : 'hotelday', -21.95, 4.0, -30.0, '+x', 2.4, 9.6, night ? 1 : 0.8);
      bb.build();
      if (night) { const lamps = new FX(k, A); for (const z of [0, 4, 8]) lamps.add('add', 'wallpack', BBX - 0.5, BBY + 3.6, z, '-x', 0.5, 0.3, [1, 0.9, 0.7]); lamps.build(); }
      // the billboard's steel frame (simple: legs and a walkway), kit-free so it sits outside the play area
      return k;
    },
  };
}

export default makeRoof(false);
