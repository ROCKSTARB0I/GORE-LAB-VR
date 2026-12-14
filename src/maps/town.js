// The Abandoned Town, remastered: a dead main street in the dust. A cracked road with a faded
// centre line runs between raised sidewalks; on one side the general store (shelves still half
// stocked) and a building that fell in on itself, its rubble piled up to what's left of the
// first floor; on the other Dot's diner (booths, counter, kitchen) and the gas station with its
// canopy, pumps and kiosk. A side street turns off to the west; alleys run round the back lots.
// Burnt-out cars, a flipped wreck, leaning lamp posts and power poles with sagging lines, a
// snapped one, bins tipped over, barrels, weeds, and the road closed off with barriers and
// chain-link at both ends. Dusty brown haze, a low sun. 44 x 44 m; all built here with the map kit.
import { PI, TAU, HP, arr, tintMul, inR, revolve, ground, patch, shrub, tuft, rock, owall, frame, glass, boards, flatRoof, doorLeaf, surf, pole, skyLamp, sky, chainLink, signs, motes, panes, farBlock } from './og_b.js?v=63';
import { noise2 } from '../props.js?v=63';

const H = 22;
const STORE = [-17, -14, -8.2, -4], RUIN = [-17, -2, -8.2, 6], LAUNDRY = [-17, 15, -8.2, 22], HARDWARE = [-17, -22, -8.2, -15.5];
const DINER = [8.2, -4, 17, 4], HOTEL = [8.2, 6.5, 17, 14], BANK = [8.2, 15.5, 17, 22], FORE = [8.2, -21, 21, -7], KIOSK = [16, -19.5, 21, -13], CANOPY = [9.6, -18, 15.0, -11.4];
const SIDE = [-22, 8, -5, 14];
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', HEAVY = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif', SERIF = 'Georgia, "Times New Roman", serif';
const FOOD = { soup: 3, beans: 3, cereal: 2, jar: 2, bottle: 2, soda: 3, flakes: 1, detergent: 1, bleach: 1, boxS: 1 };

export function buildTown(k, def) {
  const R = (a, b) => k.rand(a, b), nz = noise2(41);
  k.amb = [0xd8c4a8, 0.46]; k.itemRef = 0.95;
  for (const [x, z] of [...def.dummySpots, ...def.survivalSpots, def.playerStart]) k.reserve(x, z, 0.55);
  k.taken.push({ x0: -0.9, x1: 0.7, z0: 5.0, z1: 10.0, y0: 0, y1: 3, it: null });   // the weapons table
  const S = signs(k, 1024), fence = chainLink(k, { h: 2.4, post: 2.6, feet: true }), glassList = panes(k, { col: 0x9aa4a0, opacity: 0.28 });

  // ------------------------------------------------ sun, sky, dust
  const sun = skyLamp(k, PI * 0.86, 0.68, 0xffd6a8, 0.72);
  sky(k, 'dust', sun, { seed: 23, cover: 0.5, fog: [154, 134, 112] });

  // ------------------------------------------------ ground: road, side street, forecourt, back lots
  const asph = [0.82, 0.8, 0.78];
  ground(k, -H, -H, H, H, 1, (x, z) => {
    if (Math.abs(x) < 5 || inR(SIDE, x, z)) return ['asphalt', asph];
    if (Math.abs(x) < 8) return null;                                         // sidewalks (boxes)
    if (x < -8 && ((z > 7 && z < 8) || (z > 14 && z < 15))) return null;     // side-street sidewalks
    if (inR(FORE, x, z)) return inR(KIOSK, x, z) ? null : ['concrete', [0.86, 0.82, 0.74]];
    for (const b of [STORE, RUIN, LAUNDRY, HARDWARE, DINER, HOTEL, BANK]) if (inR(b, x, z)) return null;
    return ['dirt', [0.8, 0.72, 0.6]];
  });
  for (let i = 0; i < 14; i++) { const x = (k.rand() < 0.5 ? -1 : 1) * R(18, 21), z = R(-20, 20); patch(k, 'gravel', x, z, R(0.8, 1.8), [0.86, 0.8, 0.7], 0.005, { j0: 0.6, j1: 1.25 }); }
  ground(k, -48, -48, 48, 48, 3, (x, z) => Math.abs(x) < H && Math.abs(z) < H ? null : Math.abs(x) < 5 ? ['asphalt', [0.7, 0.68, 0.66]] : ['dirt', [0.76, 0.68, 0.56]]);
  // sidewalks: raised slabs with a kerb
  const walk = (x0, z0, x1, z1) => k.box(x0, 0, z0, x1, 0.14, z1, 'sidewalk', { faces: 'xXYzZ', tint: [0.92, 0.88, 0.8], step: 1.5 });
  walk(5, -H, 8, H); walk(-8, -H, -5, 8); walk(-8, 14, -5, H); walk(-H, 7, -8, 8); walk(-H, 14, -8, 15);
  // the centre line, worn away in places; a stop line at the side street
  for (let z = -21; z < 21; z += 4) { if (k.rand() < 0.25) continue; k.det.box('paint', 0xc8a440, 0.12, 0.006, R(1.2, 2.2), { x: R(-0.03, 0.03), y: 0.003, z, b: 0 }); }
  k.det.box('paint', 0xd8d4c8, 0.3, 0.006, 2.8, { x: -5.4, y: 0.003, z: 9.6, b: 0 });
  for (let i = 0; i < 26; i++) k.decal('crack', R(-4.8, 4.8), 0, R(-21.5, 21.5), 'floor', R(1, 3), R(0.6, 2), R(0, TAU), R(0.5, 0.9));
  for (let i = 0; i < 6; i++) k.decal('crack', R(-21, -6), 0, R(8.5, 13.5), 'floor', R(1, 2.5), R(0.6, 1.6), R(0, TAU), 0.7);
  for (let i = 0; i < 8; i++) k.decal('oil', R(-4, 4), 0, R(-20, 20), 'floor', R(0.5, 1.2), R(0.4, 1), R(0, TAU), R(0.4, 0.8));
  // weeds along the kerbs, in the cracks, round the lots
  for (let i = 0; i < 90; i++) {
    const side = k.rand() < 0.5 ? -1 : 1, x = k.rand() < 0.6 ? side * R(4.85, 5.0) : R(-4.6, 4.6), z = R(-21.5, 21.5);
    if (Math.abs(x) < 1.2 && Math.abs(z - 7.5) < 3) continue;
    tuft(k, x, z, R(0.8, 1.6), [0.74, 0.72, 0.46]);
  }
  for (let i = 0; i < 70; i++) { const x = (k.rand() < 0.5 ? -1 : 1) * R(17.2, 21.6), z = R(-21.6, 21.6); if (inR(FORE, x, z) || inR(KIOSK, x, z, 0.3)) continue; tuft(k, x, z, R(1, 2.2), k.rand() < 0.5 ? [0.72, 0.7, 0.44] : [0.62, 0.62, 0.4]); if (k.rand() < 0.2) shrub(k, x, z, R(0.6, 1.0), [0.6, 0.6, 0.4]); }

  // ------------------------------------------------ building helpers
  // walls on all four sides; front faces the street; openings only in the front
  const walls = (b, h, front, out, inn, o = {}) => {
    const [x0, z0, x1, z1] = b, fx = front > 0 ? x1 : x0, bx = front > 0 ? x0 : x1, t = 0.26, tA = o.tint ?? 1;
    const F = owall(k, fx, z0, fx, z1, h, front > 0 ? out : inn, front > 0 ? inn : out, { t, tintA: front > 0 ? tA : 1, tintB: front > 0 ? 1 : tA, opens: o.opens, cap: out, capTint: tA, ends: false });
    owall(k, bx, z0, bx, z1, o.hb ?? h, front > 0 ? inn : out, front > 0 ? out : inn, { t, tintA: front > 0 ? 1 : tA, tintB: front > 0 ? tA : 1, cap: out, capTint: tA, opens: o.backOpens });
    owall(k, x0 - t / 2, z0, x1 + t / 2, z0, o.hs ?? h, inn, out, { t, tintB: tA, cap: out, capTint: tA, opens: o.sideOpens0 });
    owall(k, x0 - t / 2, z1, x1 + t / 2, z1, o.hs ?? h, out, inn, { t, tintA: tA, cap: out, capTint: tA, opens: o.sideOpens1 });
    return F;
  };
  const inside = (b, y, floor, ceil = 'drywall', ftint) => {
    const [x0, z0, x1, z1] = b; k.floor(x0, z0, x1, z1, floor, { tint: ftint });
    k.ceiling(x0, z0, x1, z1, ceil, { y }); k.shade(x0, y, z0, x1, y + 0.25, z1); k.floor(x0, z0, x1, z1, 'concrete', { y: y + 0.25, tint: [0.7, 0.66, 0.6] });
  };
  // a closed-up building: one box, windows and boards painted on its street face
  const block = (b, h, mat, tint, front, rows, o = {}) => {
    const [x0, z0, x1, z1] = b; k.box(x0, 0, z0, x1, h, z1, mat, { faces: 'xXzZY', tint, step: 1.4 });
    const fx = front > 0 ? x1 + 0.02 : x0 - 0.02, n = Math.floor((z1 - z0 - 1) / (o.pitch ?? 2.2));
    for (const y of rows) for (let i = 0; i < n; i++) {
      const z = z0 + 0.5 + (i + 0.5) * (z1 - z0 - 1) / n, w = o.ww ?? 1.1, hh = o.wh ?? 1.4;
      k.det.box('glass', 0x2a2c2c, 0.03, hh, w, { x: fx, y, z, b: 0 });
      k.det.box('stone', 0xa89c8a, 0.08, 0.08, w + 0.2, { x: fx + front * 0.03, y: y - hh / 2 - 0.04, z, b: 0.005 });
      if (k.rand() < (o.boarded ?? 0.6)) for (let j = 0; j < 3; j++) k.det.box('oldwood', [0xa89878, 0x908068, 0xb8a888][j], 0.025, 0.16, w + 0.2, { x: fx + front * 0.03, y: y - hh * 0.3 + j * hh * 0.3 + R(-0.05, 0.05), z: z + R(-0.04, 0.04), rx: R(-0.15, 0.15), b: 0.004 });
    }
    k.det.box('stone', 0x9a8e7e, 0.3, 0.2, z1 - z0 + 0.2, { x: fx + front * 0.1, y: h + 0.1, z: (z0 + z1) / 2, b: 0.01 });   // coping
  };
  const shopfront = (fx, z0, z1, h0, col, front) => {   // a timber fascia board for a sign, across the front
    k.det.box('wood2', col, 0.1, 0.8, z1 - z0, { x: fx + front * 0.1, y: h0, z: (z0 + z1) / 2, b: 0.01 });
  };
  const sign = (name, w, h, bg, fg, text, o = {}) => S.cell(name, w, h, (g, W, Hh) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${k.rand() < 0.5 ? '60,40,20' : '240,230,210'},${R(0.04, 0.16)})`; g.fillRect(R(0, W), R(0, Hh), R(1, 6), R(1, 4)); }   // weathering
    g.font = `${o.weight ?? 'bold'} ${o.size ?? Hh * 0.62}px ${o.font ?? HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.stroke) { g.lineWidth = o.lw ?? 6; g.strokeStyle = o.stroke; g.strokeText(text, W / 2, Hh / 2 + 2); }
    g.fillStyle = fg; g.fillText(text, W / 2, Hh / 2 + 2);
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < (o.peel ?? 30); i++) { g.fillStyle = `rgba(0,0,0,${R(0.2, 0.7)})`; g.beginPath(); g.arc(R(0, W), R(0, Hh), R(2, Hh * 0.12), 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
  });

  // ------------------------------------------------ WEST: the general store
  { const b = STORE, h = 4.3, DOOR = { p: -9.2, w: 1.5, y0: 0, y1: 2.3 }, W1 = { p: -12.1, w: 2.8, y0: 0.75, y1: 2.6 }, W2 = { p: -6.2, w: 2.6, y0: 0.75, y1: 2.6 };
    const F = walls(b, h, 1, 'brick', 'paintedBlock', { tint: [0.92, 0.82, 0.72], opens: [DOOR, W1, W2], sideOpens0: [{ p: -15.2, w: 1.0, y0: 0, y1: 2.1 }] });
    inside(b, 3.3, 'linoleum', 'drywall', [0.85, 0.82, 0.74]);
    frame(k, F, DOOR, 0x5a6a5a); frame(k, F, W1, 0x5a6a5a); frame(k, F, W2, 0x5a6a5a);
    glass(k, F, W1, 0x8a948e, { broken: true }); glass(k, F, W2, 0x8a948e, { broken: true }); boards(k, F, W2, { side: 1, n: 3 });
    doorLeaf(k, -8.2, -8.455, 0, 0.74, 2.27, 0x5a6a5a, 'paint', { base: HP, side: -1 }); doorLeaf(k, -8.2, -9.945, 0, 0.74, 2.27, 0x5a6a5a, 'paint', { base: -HP, side: 1 });   // (a pair: it fills the doorway)
    shopfront(-8.2, -14, -4, 3.25, 0x3a4a3a, 1); sign('store', 512, 72, '#2e3e32', '#e8dcc0', 'GENERAL  STORE', { font: SERIF, size: 46 });
    S.put('store', -8.05, 3.25, -9, [1, 0], 7.0, 0.72);
    // the inside: rows of shelving (one fallen), the counter and till by the door, stock on the floor
    for (const [z, r] of [[-12.6, 0], [-10.6, 0], [-8.6, 0]]) { const s = k.place('metalshelf', -13.2, 0, z, HP + r); k.fillShelf(s, FOOD, 0.5); }
    k.fillShelf(k.place('woodshelf', -16.8, 0, -9, HP, { back: true }), FOOD, 0.45);
    k.fillShelf(k.place('woodshelf', -16.8, 0, -11.6, HP, { back: true }), { detergent: 2, bleach: 2, boxS: 2, boxM: 1, bucket: 1 }, 0.5);
    k.det.box('metal', 0x8a8e88, 1.84, 0.06, 0.48, { x: -11.0, y: 0.32, z: -6.7, rz: 1.15, ry: 0.2, b: 0.004 });   // a shelf unit fallen over
    k.det.box('metal', 0x8a8e88, 1.84, 0.06, 0.48, { x: -11.4, y: 0.62, z: -6.5, rz: 1.15, ry: 0.2, b: 0.004 });
    k.solid(-12.2, 0, -7.1, -10.2, 0.85, -6.1);
    k.det.box('wood', 0x6a4a30, 0.7, 1.0, 2.6, { x: -9.4, y: 0.5, z: -5.6, b: 0.01 }); k.det.box('stone', 0x4a4440, 0.76, 0.04, 2.66, { x: -9.4, y: 1.02, z: -5.6, b: 0.005 }); k.solid(-9.75, 0, -6.9, -9.05, 1.04, -4.3);
    k.place('radio', -9.4, 1.04, -4.8, HP, { fixed: true });
    k.det.box('paint', 0x6a6e70, 0.36, 0.22, 0.34, { x: -9.4, y: 1.15, z: -5.7, ry: 0.2, b: 0.02 });   // till
    k.fillShelf(surf(1.04, -9.7, -9.1, -6.6, -6.0, 0), { magazine: 2, soda: 1 }, 0.7);
    k.scatter(-16.5, -13.6, -9.0, -4.4, { soup: 3, beans: 2, cereal: 2, bottle: 2, soda: 2, boxM: 1, magazine: 2 }, 12, { pad: 0.05 });
    k.lamp(-12.5, 2.3, -9, 0xffe8c8, 0.55, 9);
    k.decal('grime', -12.5, 0, -9, 'floor', 7, 8, 0, 0.7); k.decal('damp', -16.85, 1.6, -6, '+x', 3, 2.0); k.decal('mould', -12, 3.28, -11, 'ceil', 3, 2.5);
    for (let i = 0; i < 4; i++) k.decal('web', -16.8, R(2.4, 3.1), R(-13.6, -4.4), '+x', 0.6, 0.6); }

  // ------------------------------------------------ WEST: the building that fell in; climb the rubble to the old first floor
  { const b = RUIN, [x0, z0, x1, z1] = b, hf = s => 1.4 + Math.abs(Math.sin(s * 1.7)) * 2.2 + nz(s * 0.8, 3, 64) * 1.6, hb = s => 3.2 + nz(s * 0.6, 9, 64) * 2.4;
    owall(k, x1, z0, x1, z1, hf, 'brick', 'concreteWall', { t: 0.3, tintA: [0.86, 0.74, 0.66], opens: [{ p: 1.4, w: 2.4, y0: 0, y1: 2.6 }], cap: 'brick' });
    owall(k, x0, z0, x0, z1, hb, 'concreteWall', 'brick', { t: 0.3, tintB: [0.86, 0.74, 0.66], cap: 'brick' });
    owall(k, x0, z0, x1, z0, s => 2.2 + nz(s * 0.7, 5, 64) * 2.6, 'concreteWall', 'brick', { t: 0.3, tintB: [0.86, 0.74, 0.66], cap: 'brick' });
    owall(k, x0, z1, x1, z1, s => 1.0 + nz(s * 0.9, 7, 64) * 2.8, 'brick', 'concreteWall', { t: 0.3, tintA: [0.86, 0.74, 0.66], cap: 'brick' });
    k.floor(x0, z0, x1, z1, 'concrete', { tint: [0.72, 0.66, 0.58] });
    // the remaining slab of the first floor, on two columns, edges ragged with rebar
    const SY = 2.52; k.box(x0 + 0.15, SY - 0.22, z0 + 0.15, -13.0, SY, 2.6, 'concrete', { tint: [0.8, 0.76, 0.7], step: 1.2 });
    for (const [cx, cz] of [[-13.25, -1.6], [-13.25, 2.3]]) k.box(cx - 0.18, 0, cz - 0.18, cx + 0.18, SY - 0.22, cz + 0.18, 'concrete', { tint: [0.78, 0.74, 0.68] });
    for (let i = 0; i < 18; i++) { const z = R(z0 + 0.3, 2.5), l = R(0.3, 0.9); k.det.tube('rust', 0x6a4a3a, [[-13.0, SY - 0.1, z], [-13.0 + l * 0.6, SY - 0.1 - l * R(0.1, 0.6), z + R(-0.2, 0.2)]], 0.008, { seg: 3, n: 2 }); }
    for (let i = 0; i < 10; i++) { const x = R(-16.6, -13.2), l = R(0.3, 0.8); k.det.tube('rust', 0x6a4a3a, [[x, SY - 0.1, 2.6], [x + R(-0.2, 0.2), SY - 0.1 - l * 0.4, 2.6 + l]], 0.008, { seg: 3, n: 2 }); }
    // rubble steps up to it (each 0.28 high), heaped round with broken masonry
    for (let i = 1; i <= 9; i++) { const xa = -9.0 - 0.5 * (i - 1), top = Math.min(SY - 0.02, 0.28 * i); k.box(xa - 0.5, 0, 0.35, xa, top, 2.35, 'concrete', { tint: tintMul([0.86, 0.8, 0.72], R(0.85, 1.05)), faces: 'xXYzZ' });
      for (let j = 0; j < 3; j++) rock(k, xa - R(0, 0.5), k.rand() < 0.5 ? R(0.0, 0.4) : R(2.3, 2.7), R(0.15, 0.3) + i * 0.02, false, [0x9a8e80, 0xa8705a, 0x8a8278][j]);
      for (let j = 0; j < 5; j++) k.det.box(k.rand() < 0.5 ? 'stone' : 'concrete', k.rand() < 0.6 ? 0xa8705a : 0x9a948a, R(0.15, 0.35), R(0.05, 0.12), R(0.1, 0.25), { x: xa - R(0.05, 0.45), y: top + 0.03, z: R(0.4, 2.3), rx: R(-0.3, 0.3), ry: R(0, TAU), rz: R(-0.3, 0.3), b: 0.01 });
      k.det.box('concrete', 0x8a8478, 0.04, top * 0.9, R(0.6, 1.4), { x: xa + 0.01, y: top * 0.45, z: R(0.8, 1.9), rz: R(-0.1, 0.1), b: 0.01 }); }
    for (const [cx, cz, r, hh] of [[-10.5, -0.6, 1.4, 0.9], [-12, 4.6, 1.6, 1.2], [-15.5, 4.4, 1.2, 0.8], [-9.6, 4.9, 0.9, 0.5]]) {
      revolve(k, 'concrete', cx, 0, cz, [[r, 0], [r * 0.7, hh * 0.6], [r * 0.3, hh], [0, hh * 1.05]], 9, [0.78, 0.72, 0.64], { jit: arr(k, 9, 0.7, 1.2), dro: arr(k, 9, 0, 0.3), rot: R(0, TAU) });
      for (let j = 0; j < 6; j++) { const a = R(0, TAU), d = R(0.2, r); k.det.box(k.rand() < 0.5 ? 'stone' : 'concrete', k.rand() < 0.5 ? 0xa8705a : 0x9a948a, R(0.2, 0.4), R(0.08, 0.16), R(0.1, 0.22), { x: cx + Math.cos(a) * d, y: hh * (1 - d / r) * 0.9, z: cz + Math.sin(a) * d, rx: R(-0.4, 0.4), ry: R(0, TAU), rz: R(-0.4, 0.4), b: 0.01 }); }
      k.solid(cx - r * 0.6, 0, cz - r * 0.6, cx + r * 0.6, hh * 0.7, cz + r * 0.6, { shadow: false });
    }
    // a fallen beam and joists
    k.det.box('wood2', 0x6a5a48, 0.22, 0.3, 5.2, { x: -15.2, y: 1.1, z: 3.6, rx: 0.42, ry: 0.15, b: 0.01 });
    for (let i = 0; i < 4; i++) k.det.box('wood2', 0x7a6a58, 0.08, 0.22, R(2.2, 3.4), { x: -16 + i * 0.7, y: R(0.4, 1.3), z: R(2.6, 4.6), rx: R(-0.5, 0.5), ry: R(-0.4, 0.4), b: 0.005 });
    k.solid(-15.5, 0, 1.4, -14.9, 2.0, 5.8, { shadow: false });
    k.scatter(-16.5, -1.6, -13.6, 2.2, { boxM: 1, magazine: 1, bottle: 2, bucket: 1, chair: 1 }, 4, { y: SY, pad: 0.2 });
    k.scatter(-12.4, 3.2, -9.0, 5.6, { pipe: 2, crowbar: 1, sledge: 1 }, 3, { pad: 0.3 });
    k.decal('scorch', -11.5, 0, 2.5, 'floor', 4, 3, 0.4, 0.7); k.decal('grime', -14, 0, 2, 'floor', 6, 8, 0, 0.8);
    k.lamp(-12.6, 1.4, 1.0, 0xffe8c8, 0.35, 7); }

  // ------------------------------------------------ WEST: closed-up shops at the ends of the block
  block(HARDWARE, 4.8, 'brick', [0.82, 0.7, 0.6], 1, [1.6, 3.6], { boarded: 0.85 });
  shopfront(-8.2, -22, -15.5, 3.0, 0x6a3a2a, 1); sign('hardware', 448, 64, '#6a2e22', '#f0e2c4', 'HARDWARE', { size: 44 }); S.put('hardware', -8.07, 3.0, -18.7, [1, 0], 5.2, 0.74);
  block(LAUNDRY, 4.4, 'concreteWall', [0.92, 0.88, 0.76], 1, [1.5, 3.4], { boarded: 0.5 });
  shopfront(-8.2, 15, 22, 2.85, 0x2a4a6a, 1); sign('laundry', 448, 64, '#e8e0cc', '#2a4a7a', 'LAUNDROMAT', { size: 40 }); S.put('laundry', -8.07, 2.85, 18.5, [1, 0], 5.6, 0.74);
  // the far ends of the side street: a wall, a rolling door
  k.box(-22, 0, 15, -17.2, 3.4, 22, 'block', { faces: 'xXzZY', tint: [0.8, 0.78, 0.72] });
  k.box(-22, 0, -22, -17.2, 3.0, -15.5, 'block', { faces: 'xXzZY', tint: [0.8, 0.78, 0.72] });
  k.det.box('corrugated', 0x8a8a84, 0.04, 2.6, 3.0, { x: -17.18, y: 1.3, z: 18.5, b: 0 });

  // ------------------------------------------------ EAST: Dot's diner
  { const b = DINER, h = 4.0, DOOR = { p: 2.6, w: 1.2, y0: 0, y1: 2.25 }, WA = { p: -2.3, w: 2.8, y0: 0.9, y1: 2.5 }, WB = { p: 0.5, w: 2.0, y0: 0.9, y1: 2.5 };
    const F = walls(b, h, -1, 'paneling', 'tile', { tint: [0.9, 0.86, 0.8], opens: [DOOR, WA, WB], sideOpens1: [{ p: 15.6, w: 1.0, y0: 0, y1: 2.1 }] });
    inside(b, 3.0, 'tile', 'drywall', [0.92, 0.88, 0.84]);
    frame(k, F, DOOR, 0xc8c4bc, 'chrome'); frame(k, F, WA, 0xc8c4bc, 'chrome'); frame(k, F, WB, 0xc8c4bc, 'chrome');
    glass(k, F, WA, 0x8a948e, { broken: true }); glassList.add(8.2, 1.7, WB.p, [-1, 0], WB.w - 0.04, 1.56); k.solid(8.17, 0.9, WB.p - WB.w / 2, 8.23, 2.5, WB.p + WB.w / 2);
    k.solid(8.17, 0.9, WA.p - WA.w / 2, 8.23, 1.1, WA.p + WA.w / 2);
    doorLeaf(k, 8.2, 3.195, -HP - 1.0, 1.185, 2.22, 0xb8bcc0, 'chrome', { base: HP, side: 1 });
    for (const [za, zb] of [[-4.1, 1.94], [3.26, 4.1]]) k.det.box('enamel', 0xc83a2a, 0.08, 0.3, zb - za, { x: 8.08, y: 0.6, z: (za + zb) / 2, b: 0.004 });   // red stripe under the windows
    k.det.box('enamel', 0xc83a2a, 0.08, 0.2, 8.2, { x: 8.08, y: 2.75, z: 0, b: 0.004 });
    // the sign on the roof
    sign('diner', 512, 160, '#d8d0bc', '#b8281c', "DOT'S DINER", { font: SERIF, size: 62, stroke: '#4a1a10', lw: 4 });
    k.det.box('metal', 0x6a6a64, 0.15, 1.7, 5.8, { x: 8.6, y: h + 0.85, z: 0, b: 0.01 }); for (const z of [-2.4, 2.4]) k.det.box('iron', 0x4a4a48, 0.08, 1.2, 0.08, { x: 8.75, y: h + 0.4, z, rx: 0.3, b: 0 });
    S.put('diner', 8.52, h + 0.85, 0, [-1, 0], 5.6, 1.6, { rot: 0.03 });
    // booths along the windows
    for (const z of [-3.2, -1.3, 0.6]) {
      k.det.box('wood', 0xd8d0c0, 0.7, 0.04, 0.9, { x: 8.95, y: 0.76, z, b: 0.005 }); k.det.cyl('chrome', 0xc0c4c8, 0.04, 0.74, { x: 8.95, z, seg: 8 });
      for (const s of [-1, 1]) { const zz = z + s * 0.75; k.det.box('vinyl', 0xa82a24, 0.7, 0.44, 0.5, { x: 8.95, y: 0.22, z: zz, b: 0.04 }); k.det.box('vinyl', 0xa82a24, 0.7, 0.62, 0.14, { x: 8.95, y: 0.75, z: zz + s * 0.2, b: 0.04 }); }
      k.solid(8.6, 0, z - 1.0, 9.3, 0.78, z + 1.0); k.fillShelf(surf(0.78, 8.7, 9.2, z - 0.35, z + 0.35, 0), { plate: 1, mug: 1, magazine: 1 }, 0.7);
    }
    // the counter, stools, the pass to the kitchen
    k.det.box('enamel', 0xd8d4c8, 0.6, 1.02, 6.2, { x: 12.6, y: 0.51, z: -0.8, b: 0.01 }); k.det.box('stone', 0xb8b0a0, 0.72, 0.05, 6.3, { x: 12.55, y: 1.05, z: -0.8, b: 0.01 });
    k.det.box('chrome', 0xb8bcc0, 0.02, 0.12, 6.2, { x: 12.29, y: 0.9, z: -0.8, b: 0 });
    k.solid(12.2, 0, -3.95, 12.95, 1.07, 2.35);
    for (let i = 0; i < 6; i++) { const z = -3.3 + i * 1.0; if (i === 4) continue; k.place('stool', 11.75, 0, z, R(0, TAU)); }
    k.fillShelf(surf(1.075, 12.3, 12.85, -3.8, 2.2, 0), { plate: 3, mug: 3, jar: 2, soda: 1 }, 0.6);
    k.det.box('glass', 0xc8d0d0, 0.4, 0.35, 0.4, { x: 12.6, y: 1.25, z: 1.6, b: 0.04 });   // cake stand dome
    owall(k, 14.6, -4, 14.6, 4, 3.0, 'tile', 'paintedBlock', { t: 0.16, opens: [{ p: -1.0, w: 2.4, y0: 1.1, y1: 2.1 }, { p: 2.6, w: 1.0, y0: 0, y1: 2.1 }], noA: false });
    k.det.box('steel', 0xb8bcc0, 0.4, 0.04, 2.4, { x: 14.6, y: 1.1, z: -1.0, b: 0 });
    // the kitchen
    k.place('fridge', 16.85, 0, -3.0, -HP, { back: true });
    k.det.box('steel', 0x9a9ea2, 0.8, 0.9, 1.6, { x: 16.4, y: 0.45, z: 0.2, b: 0.01 }); k.det.box('iron', 0x1e1e1e, 0.82, 0.04, 1.62, { x: 16.4, y: 0.92, z: 0.2, b: 0 }); k.solid(16.0, 0, -0.6, 16.85, 0.94, 1.0);
    k.det.box('steel', 0xa8acb0, 1.0, 0.6, 1.8, { x: 16.4, y: 2.45, z: 0.2, b: 0.01 });   // hood
    k.fillShelf(surf(0.94, 16.05, 16.8, -0.5, 0.9, 0), { pan: 1, pot: 1, kettle: 1 }, 0.9);
    k.fillShelf(k.place('metalshelf', 15.3, 0, -3.75, 0, { back: true }), { pot: 2, pan: 1, plate: 2, jar: 3, cereal: 1, soup: 2, beans: 2 }, 0.6);
    k.scatter(15.0, 1.4, 16.7, 3.6, { boxM: 1, bucket: 1, extinguisher: 1, trashbag: 1 }, 3, { pad: 0.1 });
    k.scatter(9.6, -3.6, 11.4, 3.6, { mug: 1, plate: 2, magazine: 1, chair: 1 }, 4, { pad: 0.2 });
    k.lamp(11, 2.2, 0, 0xffe6c8, 0.55, 8); k.lamp(15.8, 2.2, 0, 0xffe6c8, 0.35, 5);
    k.decal('grime', 12, 0, 0, 'floor', 8, 7, 0, 0.6); k.decal('oldblood', 10.8, 0, 1.8, 'floor', 1.2, 0.8, 0.8, 0.5); k.decal('grime', 16.85, 1.2, 1.5, '-x', 2.5, 2);
    for (let i = 0; i < 3; i++) k.decal('web', R(9, 16), 2.98, R(-3.6, 3.6), 'ceil', 0.7, 0.7); }

  // ------------------------------------------------ EAST: the hotel (closed, top floor caved in), the bank
  { const [x0, z0, x1, z1] = HOTEL, hh = s => 6.2 + Math.sin(s * 0.9) * 0.3 - Math.max(0, 1.6 - Math.abs(s - 11.2) * 0.8) * 1.5 + nz(s, 2, 64) * 0.5;
    owall(k, x0, z0, x0, z1, hh, 'concreteWall', 'brick', { t: 0.3, tintB: [0.88, 0.76, 0.64], cap: 'brick', capTint: [0.88, 0.76, 0.64] });
    owall(k, x0, z0, x1, z0, hh, 'concreteWall', 'brick', { t: 0.3, tintB: [0.88, 0.76, 0.64], cap: 'brick', capTint: [0.88, 0.76, 0.64] });
    owall(k, x0, z1, x1, z1, hh, 'brick', 'concreteWall', { t: 0.3, tintA: [0.88, 0.76, 0.64], cap: 'brick', capTint: [0.88, 0.76, 0.64] });
    owall(k, x1, z0, x1, z1, 6.0, 'brick', 'concreteWall', { t: 0.3, tintA: [0.88, 0.76, 0.64] });
    k.shade(x0 + 0.2, 2.9, z0 + 0.2, x1 - 0.2, 3.2, z1 - 0.2);
    for (const y of [1.5, 4.4]) for (const z of [7.6, 9.6, 11.6, 13.2]) {
      if (y > 4 && Math.abs(z - 11.6) < 0.5) continue;
      k.det.box('glass', 0x262828, 0.03, 1.4, 1.0, { x: x0 - 0.17, y, z, b: 0 }); k.det.box('stone', 0xb0a490, 0.1, 0.1, 1.2, { x: x0 - 0.19, y: y - 0.75, z, b: 0.005 });
      for (let j = 0; j < (y < 2 ? 4 : 2); j++) k.det.box('plywood', 0xc0a880, 0.025, y < 2 ? 0.34 : 0.2, 1.15, { x: x0 - 0.2, y: y - 0.5 + j * (y < 2 ? 0.34 : 0.6), z: z + R(-0.04, 0.04), rx: R(-0.06, 0.06), b: 0.003 });
    }
    k.det.box('wood2', 0x5a3a2a, 0.5, 0.08, 2.6, { x: x0 - 0.4, y: 2.6, z: 10.2, b: 0.01 });   // porch canopy over the door
    for (const z of [9.0, 11.4]) k.det.cyl('iron', 0x3a3a38, 0.04, 2.6, { x: x0 - 0.6, z, seg: 6 });
    k.det.box('wood2', 0x4a3a2a, 0.06, 2.2, 1.2, { x: x0 - 0.18, y: 1.1, z: 10.2, b: 0.006 });
    S.cell('hotelv', 120, 440, (g, W, Hh) => { g.fillStyle = '#20201c'; g.fillRect(0, 0, W, Hh); g.font = `bold 84px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d8c8a0'; ['H', 'O', 'T', 'E', 'L'].forEach((c, i) => { if (i !== 3) g.fillText(c, W / 2, 50 + i * 85); }); });
    k.det.box('metal', 0x2a2a28, 0.4, 3.6, 0.14, { x: x0 - 0.45, y: 4.2, z: 7.2, b: 0.01 }); S.put('hotelv', x0 - 0.45, 4.2, 7.12, [0, -1], 0.9, 3.3);
    S.put('hotelv', x0 - 0.45, 4.2, 7.28, [0, 1], 0.9, 3.3);
    for (let i = 0; i < 6; i++) rock(k, x0 + R(-1.4, -0.4), R(10.5, 12.3), R(0.12, 0.3), false, 0xa07060); }
  { const b = BANK; block(b, 5.6, 'concreteWall', [0.96, 0.92, 0.84], -1, [1.8], { boarded: 0.3, ww: 1.0, wh: 2.0, pitch: 2.6 });
    for (let z = 16.2; z < 22; z += 1.5) { k.det.cyl('stone', 0xd8d0c0, 0.22, 4.6, { x: 7.9, y: 0.14, z, seg: 10 }); }
    k.det.box('stone', 0xd0c8b8, 0.8, 0.5, 6.6, { x: 7.95, y: 5.0, z: 18.75, b: 0.01 }); k.solid(7.6, 0, 15.6, 8.2, 4.8, 22);
    S.cell('bank', 512, 72, (g, W, Hh) => { g.fillStyle = '#cfc6b4'; g.fillRect(0, 0, W, Hh); g.font = `bold 52px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#4a4438'; g.fillText('FIRST  NATIONAL  BANK', W / 2, Hh / 2 + 3); });
    S.put('bank', 7.54, 5.0, 18.75, [-1, 0], 5.8, 0.42); }

  // ------------------------------------------------ EAST: the gas station: forecourt, canopy, pumps, kiosk, price sign
  { const [cx0, cz0, cx1, cz1] = CANOPY, ch = 4.3;
    k.box(cx0, ch, cz0, cx1, ch + 0.5, cz1, 'metal', { tint: [0.9, 0.9, 0.88], collide: false });
    for (const [x, z] of [[cx0 + 0.5, cz0 + 0.8], [cx1 - 0.5, cz0 + 0.8], [cx0 + 0.5, cz1 - 0.8], [cx1 - 0.5, cz1 - 0.8]]) k.box(x - 0.2, 0, z - 0.2, x + 0.2, ch, z + 0.2, 'metal', { tint: [0.86, 0.86, 0.84] });
    k.det.box('enamel', 0xc82a22, cx1 - cx0 + 0.04, 0.36, 0.04, { x: (cx0 + cx1) / 2, y: ch + 0.25, z: cz0 - 0.02, b: 0 }); k.det.box('enamel', 0xc82a22, cx1 - cx0 + 0.04, 0.36, 0.04, { x: (cx0 + cx1) / 2, y: ch + 0.25, z: cz1 + 0.02, b: 0 });
    k.det.box('enamel', 0xc82a22, 0.04, 0.36, cz1 - cz0 + 0.04, { x: cx0 - 0.02, y: ch + 0.25, z: (cz0 + cz1) / 2, b: 0 });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.det.box('plain', 0x8a8a88, 1.1, 0.06, 0.3, { x: cx0 + 1.2 + i * 1.6, y: ch - 0.03, z: cz0 + 1.8 + j * 3, b: 0 });
    // a sagging corner where a pump island got hit
    for (const x of [11.4, 13.6]) {
      k.box(x - 0.45, 0, -16.6, x + 0.45, 0.16, -12.8, 'concrete', { tint: [0.8, 0.78, 0.72] });
      for (const z of [-15.6, -13.8]) { if (x > 13 && z > -14) { k.det.box('paint', 0xb83026, 0.55, 0.5, 1.45, { x: x + 0.5, y: 0.3, z: z + 0.4, rz: 1.35, ry: 0.3, b: 0.03 }); k.solid(x - 0.2, 0, z - 0.4, x + 1.2, 0.6, z + 1.2); continue; }
        k.det.box('paint', 0xb83026, 0.5, 1.45, 0.75, { x, y: 0.16 + 0.72, z, b: 0.03 }); k.det.box('glass', 0x2a3a3a, 0.52, 0.36, 0.5, { x, y: 1.3, z, b: 0.01 }); k.det.box('paint', 0xe8e4dc, 0.52, 0.3, 0.77, { x, y: 1.75, z, b: 0.02 });
        for (const s of [-1, 1]) { k.det.box('rubber', 0x1a1a1a, 0.06, 0.2, 0.08, { x: x + s * 0.28, y: 1.0, z, b: 0.01 }); k.det.tube('rubber', 0x1a1a1a, [[x + s * 0.28, 0.95, z], [x + s * 0.4, 0.4, z + 0.15], [x + s * 0.32, 0.25, z + 0.4]], 0.018, { seg: 4, n: 6 }); }
        k.solid(x - 0.3, 0, z - 0.4, x + 0.3, 1.95, z + 0.4); }
    }
    S.cell('gas', 512, 96, (g, W, Hh) => { g.fillStyle = '#c82a22'; g.fillRect(0, 0, W, Hh); g.font = `bold 50px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4ece0'; g.fillText('GAS  ·  SERVICE', W / 2, Hh / 2 + 4); });
    S.put('gas', cx0 - 0.05, ch + 0.25, (cz0 + cz1) / 2, [-1, 0], 5.2, 0.34);
    // the price sign on its pole by the road
    k.det.cyl('metal', 0x6a6a68, 0.12, 6.2, { x: 9.2, z: -7.8, seg: 8 }); k.det.box('metal', 0x2a2a28, 0.2, 2.6, 2.2, { x: 9.2, y: 5.4, z: -7.8, b: 0.02 }); k.solid(9.05, 0, -7.95, 9.35, 3, -7.65);
    S.cell('price', 256, 300, (g, W, Hh) => { g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#c82a22'; g.fillRect(0, 0, W, 70); g.font = `bold 52px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('GAS', W / 2, 38);
      g.fillStyle = '#1a1a1a'; g.font = `bold 50px ${SANS}`; [['REG', '1.2_'], ['SUP', '1._9'], ['DSL', '_._ _']].forEach(([a, b2], i) => { g.textAlign = 'left'; g.font = `bold 30px ${SANS}`; g.fillText(a, 14, 112 + i * 72); g.textAlign = 'right'; g.font = `bold 50px ${SANS}`; g.fillText(b2, W - 14, 112 + i * 72); }); });
    for (const s of [-1, 1]) S.put('price', 9.2 + s * 0.11, 5.4, -7.8, [s, 0], 2.0, 2.35);
    // the kiosk: glass front, counter, a drinks fridge, shelves
    const b = KIOSK, DOOR = { p: -15.0, w: 1.1, y0: 0, y1: 2.2 }, WIN = { p: -17.6, w: 2.6, y0: 0.8, y1: 2.4 };
    const F = walls(b, 3.4, -1, 'block', 'paintedBlock', { tint: [0.92, 0.9, 0.86], opens: [DOOR, WIN] });
    inside(b, 2.8, 'linoleum', 'drywall', [0.9, 0.88, 0.82]);
    frame(k, F, DOOR, 0xc8c4bc, 'chrome'); frame(k, F, WIN, 0xc8c4bc, 'chrome'); glass(k, F, WIN, 0x8a948e, { broken: true }); k.solid(15.97, 0.8, WIN.p - WIN.w / 2, 16.03, 1.0, WIN.p + WIN.w / 2);
    doorLeaf(k, 16, -14.455, HP + 0.7, 1.085, 2.17, 0xb8bcc0, 'chrome', { base: HP, side: 1 });
    k.det.box('enamel', 0xc82a22, 0.08, 0.5, 5.6, { x: 15.84, y: 3.05, z: -16.25, b: 0.004 });
    k.place('fridge', 20.85, 0, -18.5, -HP, { back: true, tint: 0.9 }); k.place('freezer', 18.5, 0, -19.35, 0, { back: true });
    k.fillShelf(k.place('metalshelf', 20.85, 0, -15.0, -HP, { back: true }), { soda: 4, bottle: 3, cereal: 2, motoroil: 3, spraycan: 1 }, 0.55);
    k.det.box('wood', 0x7a6a5a, 0.6, 1.0, 1.8, { x: 17.4, y: 0.5, z: -14.4, b: 0.01 }); k.det.box('stone', 0x3a3a38, 0.64, 0.04, 1.84, { x: 17.4, y: 1.02, z: -14.4, b: 0.005 }); k.solid(17.1, 0, -15.3, 17.7, 1.04, -13.5);
    k.fillShelf(surf(1.04, 17.15, 17.65, -15.2, -13.6, 0), { magazine: 2, soda: 1, lantern: 1 }, 0.6);
    k.lamp(18.5, 2.0, -16.2, 0xffe8c8, 0.45, 6);
    // stuff on the forecourt
    k.place('gascan', 12.5, 0, -12.2, 0.6); k.place('motoroil', 11.0, 0.16, -12.9, 0.2); k.place('tyre', 14.6, 0, -19.8, 0.3); k.place('tyre', 15.1, 0, -20.2, 0.9);
    k.place('carbattery', 16.4, 0, -12.2, 0.4); k.scatter(9, -20.5, 15.5, -8, { trashbag: 1, boxS: 1, soda: 2, crate: 1 }, 4, { pad: 0.3 });
    k.decal('oil', 12.5, 0, -14.5, 'floor', 2.4, 1.8, 0.3, 0.8); k.decal('oil', 14.8, 0, -10.2, 'floor', 1.6, 1.0, 1.1, 0.7); k.decal('crack', 17, 0, -9, 'floor', 3, 1.5, 0.5, 0.8);
    // the air & water post and an ice chest by the kiosk
    k.det.box('paint', 0x2a6ab0, 0.4, 1.3, 0.3, { x: 15.6, y: 0.65, z: -12.2, b: 0.02 }); k.solid(15.4, 0, -12.35, 15.8, 1.3, -12.05);
    k.det.box('paint', 0xe8e8e8, 1.4, 1.0, 0.7, { x: 18.5, y: 0.5, z: -12.6, b: 0.04 }); k.solid(17.8, 0, -12.95, 19.2, 1.0, -12.25);
    S.cell('ice', 256, 64, (g, W, Hh) => { g.fillStyle = '#e8eef0'; g.fillRect(0, 0, W, Hh); g.font = `bold 46px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a6ab0'; g.fillText('ICE', W / 2, Hh / 2 + 3); });
    S.put('ice', 18.5, 0.65, -12.24, [0, 1], 0.9, 0.24); }

  // ------------------------------------------------ the street: wrecks, poles, lamps, bins, barrels, barricades
  const car = (kind, x, z, r, burnt) => { k.place(kind, x, 0, z, r, { tint: burnt ? 0.14 : 0.75 }); if (burnt) { k.decal('scorch', x, 0, z, 'floor', 5.5, 3.2, -r, 0.85); for (let i = 0; i < 4; i++) rock(k, x + R(-2, 2), z + R(-1.5, 1.5), 0.06, false, 0x2a2826); } };
  car('sedan', -3.0, -8.5, HP + 0.18, true); car('van', 3.2, -16, -HP - 0.25, false); car('sedan', 3.0, 17.2, -HP + 0.12, false);
  car('sedan', -14.5, 11.6, 0.12, true); car('sedan', 12.2, -9.6, 0.1, true); car('van', -19.6, -8.5, HP, false);
  // a car on its roof
  { const x = -3.0, z = 15.8, ry = 0.5, c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    k.det.box('paint', 0x3a4a5a, 1.8, 0.55, 4.4, { x, y: 1.0, z, ry, b: 0.08 }); k.det.box('paint', 0x2e3c4a, 1.5, 0.5, 2.2, { x, y: 0.45, z, ry, b: 0.12, sx: 1 }); k.det.box('glass', 0x1a2020, 1.42, 0.42, 2.0, { x, y: 0.47, z, ry, b: 0.1 });
    k.det.box('iron', 0x2a2826, 1.6, 0.1, 4.0, { x, y: 1.3, z, ry, b: 0.02 });
    for (const [lx, lz] of [[-0.8, 1.4], [0.8, 1.4], [-0.8, -1.4], [0.8, -1.4]]) { const [px, pz] = P(lx, lz); k.det.torus('rubber', 0x1a1a1a, 0.26, 0.11, { x: px, y: 1.28, z: pz, ry: ry + HP, ts: 12, rs: 6 }); k.det.cyl('steel', 0x6a6a68, 0.17, 0.2, { x: px, y: 1.28, z: pz, rz: HP, ry, c: true, seg: 8 }); }
    k.solid(x - 1.6, 0, z - 1.6, x + 1.6, 1.4, z + 1.6); k.decal('scorch', x, 0, z, 'floor', 4, 2.5, -ry, 0.4); for (let i = 0; i < 12; i++) k.det.box('glass', 0x8a9898, 0.04, 0.005, 0.03, { x: x + R(-2, 2), y: 0.003, z: z + R(-2, 2), ry: R(0, 3), b: 0 }); }
  // power poles down the east side, sagging lines, one snapped and leaning across the sidewalk
  { const zs = [-19.5, -9.5, 0.5, 10.5, 20.5], ends = zs.map((z, i) => pole(k, 7.35, z, { h: 7.6, ry: HP, lean: i === 2 ? [-0.11, 0.04] : [R(-0.02, 0.02), R(-0.015, 0.015)], transformer: i === 3 }));
    for (let i = 0; i + 1 < ends.length; i++) for (let j = 0; j < 4; j++) { if (i === 1 && j === 0) continue; k.wire([ends[i][j], ends[i + 1][j]], 0.01, 0x1a1a1a); }
    k.wire([ends[1][0], [6.4, 0.4, -3.5], [5.6, 0.02, -2.5]], 0.012, 0x1a1a1a);   // a downed line
    for (const e of [0, 3]) k.wire([ends[3][e], [-8.2, 4.2, 10.5 + e * 0.2]], 0.008, 0x1a1a1a);   // service drops to the west side
    k.det.box('metal', 0x8a8a84, 0.6, 0.06, 0.6, { x: 7.3, y: 3.2, z: -9.3, b: 0 }); }
  // street lamps on the west side, all dead, two leaning
  for (const [z, lx, lz] of [[-17.5, 0, 0], [-6.5, 0.08, 0.03], [4.5, 0, 0], [18.5, 0.05, -0.1]]) {
    const x = -7.35, h = 6.0, tx = x + lx * h, tz = z + lz * h;
    k.det.tube('iron', 0x3a3e40, [[x, 0, z], [x + lx * h * 0.5, h * 0.5, z + lz * h * 0.5], [tx, h, tz], [tx + 1.3, h + 0.25, tz]], 0.07, { seg: 7, n: 8 });
    k.det.cyl('iron', 0x3a3e40, 0.16, 0.5, { x, z, seg: 8 });
    k.det.box('metal', 0x5a5e60, 0.7, 0.14, 0.3, { x: tx + 1.5, y: h + 0.2, z: tz, rz: -0.1, b: 0.03 }); k.det.box('glass', 0x8a8a7a, 0.5, 0.04, 0.22, { x: tx + 1.5, y: h + 0.12, z: tz, rz: -0.1, b: 0 });
    k.solid(x - 0.12, 0, z - 0.12, x + 0.12, 3, z + 0.12);
  }
  // fire hydrant, mailbox, newsbox, payphone, bus stop bench, traffic light at the side street
  k.place('hydrant', 6.0, 0.14, 4.5, -HP); k.place('mailbox', -6.2, 0.14, -2.0, HP); k.place('newsbox', 6.1, 0.14, -2.6, -HP); k.place('payphone', -7.6, 0.14, 0.4, HP, { back: true });
  k.place('bench', 7.6, 0.14, 6.6, -HP, { back: true }); k.place('trafficlight', -5.6, 0.14, 14.6, HP);
  k.place('signpost', -5.6, 0.14, 7.6, PI);
  // bins tipped over, trash spilled, dumpsters in the alleys
  k.place('dumpster', -13.2, 0, -2.9, 0.08); k.place('dumpster', 12.4, 0, 5.3, PI + 0.1);
  k.decal('grime', -12.6, 0, -3, 'floor', 5, 2, 0, 0.8); k.decal('grime', 12.4, 0, 5.2, 'floor', 5, 1.6, 0, 0.8);
  k.scatter(-16.5, -3.8, -9.0, -2.2, { trashbag: 3, boxM: 1, bottle: 2 }, 5, { pad: 0.15 });
  k.scatter(9.0, 4.3, 16.5, 6.3, { trashbag: 3, crate: 1, boxS: 1 }, 4, { pad: 0.15 });
  for (const [x, z] of [[-6.4, -12.6], [6.3, 12.0], [-6.2, 19.5]]) { k.place('trashcan', x, 0.14, z, R(0, TAU)); }
  k.scatter(-4.6, -21, 4.6, 21, { trashbag: 3, tyre: 2, boxS: 2, soda: 3, magazine: 3, bottle: 2, cone: 2, crate: 1 }, 16, { pad: 0.4 });
  k.scatter(5.2, -21, 7.8, 21, { trashbag: 2, magazine: 2, bottle: 1 }, 5, { y: 0.14, pad: 0.3 });
  k.scatter(-7.8, -21, -5.2, 7.5, { trashbag: 2, magazine: 1, crate: 1 }, 4, { y: 0.14, pad: 0.3 });
  // rusty barrels: in clumps on the lots and the forecourt, one burning-barrel by the ruin
  const barrel = (x, z, tint, up = true) => {
    if (up) { k.det.cyl('rust', tint, 0.29, 0.88, { x, z, seg: 12 }); for (const y of [0.29, 0.59]) k.det.torus('rust', tint, 0.293, 0.015, { x, y, z, rx: HP, ts: 14, rs: 3 }); k.solid(x - 0.29, 0, z - 0.29, x + 0.29, 0.88, z + 0.29); }
    else { const a = R(0, TAU); k.det.cyl('rust', tint, 0.29, 0.88, { x, y: 0.29, z, rz: HP, ry: a, seg: 12, c: true }); k.solid(x - 0.4, 0, z - 0.4, x + 0.4, 0.58, z + 0.4); }
  };
  for (const [x, z, up] of [[-19.2, -12.4, 1], [-18.6, -12.0, 1], [-19.0, -11.4, 0], [19.4, 2.2, 1], [19.9, 1.6, 1], [18.6, 3.4, 0], [20.0, -6.0, 1], [-20.4, 3.0, 1], [-19.7, 3.4, 1], [10.0, -20.3, 1], [10.6, -20.4, 1], [-6.3, 9.0, 0], [-15.8, 17.0, 1], [19.4, 12.6, 1], [20.0, 13.2, 0]])
    barrel(x, z, [0x8a4a2a, 0x5a6a4a, 0x4a5a7a, 0x9a6a3a][(x * 7 + z * 3 & 3 + 4) & 3], !!up);
  { const x = -9.8, z = 7.4; barrel(x, z, 0x5a3a2a); k.det.cyl('iron', 0x1a1a1a, 0.27, 0.02, { x, y: 0.87, z, seg: 10 }); k.decal('scorch', x, 0.89, z, 'floor', 0.5, 0.5, 0, 0.9); }
  // road closed at both ends: jersey barriers, a ROAD CLOSED sign, chain-link across
  const jersey = (x, z, ry) => { k.det.ext('concrete', 0xb8b2a6, [[-0.3, 0], [0.3, 0], [0.12, 0.25], [0.1, 0.8], [-0.1, 0.8], [-0.12, 0.25]], 2.0, { x, z, ry, bevel: 0.01 }); const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); k.solid(x - (s * 1.0 + c * 0.3), 0, z - (c * 1.0 + s * 0.3), x + (s * 1.0 + c * 0.3), 0.8, z + (c * 1.0 + s * 0.3)); };
  for (const zz of [-20.2, 20.2]) { for (let x = -4.0; x < 4.5; x += 2.2) jersey(x + R(-0.1, 0.1), zz + R(-0.2, 0.2), HP + R(-0.1, 0.1)); }
  S.cell('closed', 384, 128, (g, W, Hh) => { g.fillStyle = '#f0ece0'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#1a1a1a'; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, Hh - 12); g.font = `bold 60px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1a1a1a'; g.fillText('ROAD CLOSED', W / 2, Hh / 2 + 3); });
  for (const [zz, nz2] of [[-20.6, 1], [20.6, -1]]) { k.det.box('paint', 0xe8e4d8, 2.2, 0.75, 0.04, { x: 0.8, y: 1.35, z: zz, b: 0 }); for (const s of [-1, 1]) k.det.box('paint', 0xd8d4c8, 0.06, 1.0, 0.06, { x: 0.8 + s * 0.9, y: 0.5 + 0.3, z: zz, b: 0 }); S.put('closed', 0.8, 1.35, zz + nz2 * 0.03, [0, nz2], 2.1, 0.7); }
  fence.run(-H + 0.1, -H + 0.1, H - 0.1, -H + 0.1, 2.4, { scrim: true, tear: true }); fence.run(-H + 0.1, H - 0.1, H - 0.1, H - 0.1, 2.4, { tear: true });
  fence.run(-H + 0.1, -H + 0.1, -H + 0.1, H - 0.1); fence.run(H - 0.1, -H + 0.1, H - 0.1, H - 0.1);
  // pallets, a crate stack, tyres and a mattress round the back lots
  k.place('pallet', -19.5, 0, -18, 0.3); k.place('pallet', -19.4, 0.144, -18, 0.6); k.place('pallet', 19.2, 0, 8.6, 1.2);
  k.place('mattress', 19.8, 0, -1.5, 0.4); k.pile('tyre', -20.4, -6.0, 4, 0); k.pile('crate', 20.2, 18.0, 3, 0.2);
  k.scatter(-21.4, -21.4, -17.6, 21.4, { tyre: 2, trashbag: 2, pipe: 2, boxM: 1, bucket: 1 }, 8, { pad: 0.4 });
  k.scatter(17.6, -6.5, 21.4, 21.4, { tyre: 2, trashbag: 2, pipe: 1, crate: 1, gascan: 1 }, 7, { pad: 0.4 });

  // ------------------------------------------------ the rest of the town beyond the fences, into the haze
  const far = (x0, z0, x1, z1, h, mat, tint) => farBlock(k, x0, z0, x1, z1, h, mat, tint, { floor: 3, ww: 1.1, wh: 1.4, glass: 0x2a2826, sill: 0x8a8070 });
  far(-40, -30, -26, -24, 9, 'brick', [0.7, 0.6, 0.52]); far(-36, -6, -26, 6, 6, 'concreteWall', [0.76, 0.7, 0.6]); far(-40, 12, -27, 24, 11, 'brick', [0.66, 0.58, 0.5]);
  far(26, -32, 38, -22, 12, 'concreteWall', [0.72, 0.68, 0.6]); far(27, -6, 37, 8, 7, 'brick', [0.72, 0.62, 0.54]); far(26, 16, 40, 28, 14, 'concreteWall', [0.68, 0.64, 0.58]);
  far(-14, 27, -6, 34, 8, 'brick', [0.74, 0.64, 0.56]); far(7, 26, 16, 36, 10, 'concreteWall', [0.7, 0.66, 0.58]); far(-16, -36, -6, -27, 10, 'brick', [0.7, 0.6, 0.52]); far(8, -38, 18, -28, 7, 'concreteWall', [0.74, 0.7, 0.62]);
  // a water tower on the skyline
  { const x = -30, z = -16; for (let i = 0; i < 4; i++) { const a = i * HP + 0.4; k.det.tube('rust', 0x6a5444, [[x + Math.cos(a) * 2.6, 0, z + Math.sin(a) * 2.6], [x + Math.cos(a) * 1.8, 12, z + Math.sin(a) * 1.8]], 0.12, { seg: 5, n: 2 }); }
    revolve(k, 'rust', x, 12, z, [[0, 0], [2.6, 0.3], [2.6, 3.6], [1.2, 4.4], [0, 4.7]], 14, [0.8, 0.74, 0.66]); }
  for (let i = 0; i < 16; i++) { const a = R(0, TAU), d = R(26, 40); shrub(k, Math.cos(a) * d, Math.sin(a) * d, R(2, 3.5), [0.62, 0.6, 0.4]); }

  k.finish();
  S.make(); fence.make(); glassList.make();
  const dust = []; for (let i = 0; i < 60; i++) dust.push([R(-20, 20), R(0.3, 3.5), R(-20, 20)]);
  DUST = motes(k, dust, { col: [0.55, 0.48, 0.38], size: 0.035, steady: true });
}
let DUST = null;

export default {
  key: 'town', name: 'Abandoned Town', short: 'Town',
  blurb: 'A dead main street in the dust. The store, the diner, the gas station; climb the rubble.',
  half: H, ceil: 10,
  bg: 0x9a8670, fog: [0x9a8670, 14, 72],
  hemi: [0xe0cdb0, 0x3a352e, 1.7], sun: [0xffc890, 1.2],
  amb: 'wind',
  playerStart: [1.5, 10.5, 0],
  dummySpots: [[1.4, 3.4], [3.2, 2.4], [-1.8, 2.8], [0.0, 0.6], [-3.4, 4.6], [3.8, -1.0], [-2.2, -1.6]],
  survivalSpots: [[-12.5, -9.5], [12.0, 0.5], [12.5, -14.0], [-15.0, 11.0], [0.5, -18.5], [0.5, 18.5], [-19.5, -8.0], [19.5, -2.0], [-19.5, 18.0], [19.5, 18.0], [-11.0, 2.5], [18.5, -16.5]],
  shot: { pos: [2.5, 2.4, 13.5], look: [-1.5, 1.2, -6] },
  build(k) { buildTown(k, this); },
  frame(t) { DUST?.(t * 0.3); },
};
