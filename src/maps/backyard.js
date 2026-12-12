// The Backyard, remastered: a sunny suburban back garden. The back of a brick house with a
// timber deck, a gas barbecue and a patio table under a sunshade; slab patio with loungers and a
// paddling pool; a striped mown lawn; a trampoline, a rotary washing line, an old oak with a
// tyre swing; raised veg beds, a compost bin and flower borders along the fence; a garden shed you
// can walk into (bench, tools, mower); a side passage through the gate with the wheelie bins. The
// back door's open: kitchen and living room. Trees and the neighbours' roofs over the fence.
// 22 x 22 m, open sky. All built here with the map kit; the night version (backyardNight.js)
// is the same garden with the moon, the porch light, string lights over the deck and fireflies.
import { PI, TAU, HP, arr, tintMul, inR, revolve, ground, patch, broadleaf, conifer, shrub, hedge, tuft, rock, owall, frame, roof, deck, doorLeaf, wallLight, surf, skyLamp, sky, motes, panes } from './og_b.js?v=58';

const H = 11;
const TOOLS = ['hammer', 'wrench', 'screwdriver', 'pliers', 'tapemeasure', 'handsaw', 'mallet', 'utilityknife', 'clamp', 'paintbrush'];
const KITCHEN = { pot: 1, pan: 1, kettle: 1, mug: 2, plate: 2, jar: 2, cereal: 1, soup: 1, beans: 1 };
const HOUSE_W = [-13, 5.5], WALL_Z = 7.3, ROOM_Z = 10.6, PART_X = -3.2, LIV_X = -10.8;
const DECK = [-6.6, 4.3, 1.6, 7.17], PATIO = [1.6, 4.5, 5.4, 7.17], PASSAGE = [5.5, WALL_Z, 11, 11];
const SHED = [6.2, -10.4, 10.4, -6.9], POOL = [4.1, 2.3, 1.25], TRAMP = [-5.6, -6.7, 1.75], OAK = [-8.3, -1.6];
const BEDS = [[-10.5, -9.8, -9.1, -5.6], [-10.5, 1.2, -9.1, 5.4]];
const PATH = [[4.6, 3.6], [5.6, 1.0], [6.3, -1.6], [6.9, -4.2], [7.6, -6.5]];

export function buildYard(k, def, night) {
  const R = (a, b) => k.rand(a, b), N = night;
  k.amb = N ? [0x34446e, 0.17] : [0xc4d8f4, 0.5]; k.itemRef = N ? 0.42 : 1.0;
  for (const [x, z] of [...def.dummySpots, ...def.survivalSpots, def.playerStart]) k.reserve(x, z, 0.55);
  k.taken.push({ x0: -1.9, x1: -0.3, z0: -2.4, z1: 2.6, y0: 0, y1: 3, it: null });   // where the weapons table goes
  const glassList = panes(k, N ? { col: 0x203040, opacity: 0.18 } : { col: 0xb8d0e0, opacity: 0.32 });

  // ------------------------------------------------ the sun (or the moon) and the sky
  const sun = N ? skyLamp(k, -2.3, 0.62, 0x9ab0e0, 0.2) : skyLamp(k, 2.2, 0.9, 0xfff0d8, 0.78);
  sky(k, N ? 'night' : 'day', sun, { cover: N ? 0.4 : 0.42, seed: N ? 31 : 12, fog: N ? [10, 14, 26] : [200, 222, 238] });

  // ------------------------------------------------ ground: striped lawn, patio slabs, beds, the passage; the neighbours' gardens beyond
  const lawn = [0.82, 0.9, 0.62], lawn2 = [0.7, 0.8, 0.52], soil = [0.62, 0.54, 0.46];
  ground(k, -H, -H, H, H, 0.5, (x, z) => {
    if (z > WALL_Z - 0.05 && x < 5.5) return null;                                   // the house
    if (inR(DECK, x, z)) return null;
    if (inR(PASSAGE, x, z)) return ['sidewalk', [0.86, 0.84, 0.8]];
    if (inR(PATIO, x, z)) return ['sidewalk', [0.96, 0.9, 0.82]];
    if (BEDS.some(b => inR(b, x, z)) || (z < -10.1 && x > -8.8 && x < 5.8) || inR([-10.9, -10.9, -9.0, -9.4], x, z)) return ['dirt', soil];
    if (inR(SHED, x, z)) return null;
    return ['grass', Math.floor((x + H) / 1.25) % 2 ? lawn : lawn2];
  });
  ground(k, -42, -42, 42, 42, 3, (x, z) => (Math.abs(x) < H && Math.abs(z) < H) || (z > 6 && z < 16 && x > -18 && x < 9) ? null : ['grass', [0.66, 0.74, 0.5]]);
  patch(k, 'dirt', TRAMP[0], TRAMP[1], 1.2, [0.7, 0.66, 0.5], 0.005, { j0: 0.6 });
  patch(k, 'dirt', OAK[0] + 1.9, OAK[1] + 0.2, 0.55, [0.68, 0.62, 0.48], 0.005);
  patch(k, 'dirt', 1.0, 4.0, 0.7, [0.75, 0.7, 0.55], 0.005);   // worn by the deck steps
  // stepping stones from the patio to the shed
  for (let i = 0; i + 1 < PATH.length; i++) for (let t = 0; t < 1; t += 0.5) {
    const [a, b] = [PATH[i], PATH[i + 1]], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    k.det.cyl('concrete', 0xc8c2b8, R(0.26, 0.32), 0.025, { x: x + R(-0.08, 0.08), y: 0.0, z: z + R(-0.08, 0.08), seg: 9, ry: R(0, TAU) });
  }

  // ------------------------------------------------ the fences: close-board timber, posts and rails inside
  const fenceTint = [0.98, 0.78, 0.6], fH = 1.8;
  const fence = (x0, z0, x1, z1, o = {}) => {
    const W = owall(k, x0, z0, x1, z1, fH, 'paneling', 'paneling', { t: 0.04, tintA: fenceTint, tintB: tintMul(fenceTint, 0.9), cap: 'paneling', capTint: [0.6, 0.48, 0.38], opens: o.opens, shadow: true });
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.4), side = o.side ?? 1;
    for (let i = 0; i <= n; i++) {
      const s = i / n, x = x0 + (x1 - x0) * s, z = z0 + (z1 - z0) * s;
      if (o.opens?.some(q => Math.abs((W.alongX ? x : z) - q.p) < (q.w ?? 0.9) / 2 + 0.05)) continue;
      k.det.box('wood2', 0x9a7a5a, 0.1, fH + 0.06, 0.1, { x: x + (W.alongX ? 0 : side * 0.07), y: (fH + 0.06) / 2, z: z + (W.alongX ? side * 0.07 : 0), b: 0.01 });
    }
    for (const y of [0.3, 1.45]) k.det.box('wood2', 0xa88866, W.alongX ? L : 0.04, 0.09, W.alongX ? 0.04 : L, { x: (x0 + x1) / 2 + (W.alongX ? 0 : side * 0.04), y, z: (z0 + z1) / 2 + (W.alongX ? side * 0.04 : 0), b: 0.005 });
    return W;
  };
  fence(-H, -H, H, -H, { side: 1 });
  fence(-H, -H, -H, WALL_Z, { side: 1 });
  fence(H, -H, H, H, { side: -1 });
  const GATE = { p: 6.75, w: 1.0 };
  fence(5.5, WALL_Z, H, WALL_Z, { side: -1, opens: [GATE] });
  fence(5.5, H, H, H, { side: -1 });
  doorLeaf(k, GATE.p - 0.5, WALL_Z, -1.25, 0.98, 1.78, 0xb88a60, 'oldwood');   // the side gate, swung open into the passage
  for (const y of [0.35, 1.4]) k.det.box('wood2', 0x9a7450, 0.9, 0.08, 0.04, { x: GATE.p - 0.5 + Math.cos(-1.25) * 0.47, y, z: WALL_Z - Math.sin(-1.25) * 0.47 + 0.03, ry: -1.25, b: 0.004 });
  // the street gate at the end of the passage (shut, bolted)
  k.det.box('oldwood', 0x8a6a4a, 1.1, 1.9, 0.05, { x: 8.3, y: 0.97, z: H - 0.06, b: 0.006 });
  for (const y of [0.3, 1.6]) k.det.box('wood2', 0x6a4e36, 1.1, 0.1, 0.04, { x: 8.3, y, z: H - 0.11, b: 0.004 });
  k.det.box('steel', 0x8a8a8a, 0.14, 0.04, 0.03, { x: 8.75, y: 1.05, z: H - 0.12, b: 0.004 });

  // ------------------------------------------------ the house: brick, two storeys; kitchen and living room open
  const BR = [1.0, 0.92, 0.86], TRIM = 0xeeeae2;
  const SLIDE = { p: -1.4, w: 1.9, y0: 0, y1: 2.1 }, KWIN = { p: 1.8, w: 1.25, y0: 1.0, y1: 2.0 }, LWIN = [{ p: -5.4, w: 1.7, y0: 0.7, y1: 2.05 }, { p: -8.9, w: 1.3, y0: 0.7, y1: 2.05 }];
  const UP = [-9.0, -5.2, -1.4, 2.6].map(p => ({ p, w: 1.1, y0: 3.35, y1: 4.55 }));
  const back = owall(k, HOUSE_W[0], WALL_Z, HOUSE_W[1], WALL_Z, 5.4, 'drywall', 'brick', { t: 0.26, tintB: BR, opens: [SLIDE, KWIN, ...LWIN, ...UP], cap: 'brick', capTint: tintMul(BR, 0.9), roofed: true });
  const side = owall(k, 5.5, WALL_Z - 0.13, 5.5, 12.3, 5.4, 'brick', 'drywall', { t: 0.26, tintA: BR, opens: [{ p: 9.3, w: 0.9, y0: 1.1, y1: 2.0 }, { p: 9.3, w: 0.8, y0: 3.4, y1: 4.4 }], cap: 'brick', roofed: true });
  for (const d of [SLIDE, KWIN, ...LWIN, ...UP]) frame(k, back, d, TRIM);
  for (const d of [{ p: 9.3, w: 0.9, y0: 1.1, y1: 2.0 }, { p: 9.3, w: 0.8, y0: 3.4, y1: 4.4 }]) frame(k, side, d, TRIM);
  // sills and a soldier course over the openings
  for (const d of [KWIN, ...LWIN, ...UP]) k.det.box('stone', 0xb8b0a4, d.w + 0.2, 0.06, 0.12, { x: d.p, y: d.y0 - 0.03, z: WALL_Z - 0.17, b: 0.008 });
  for (const d of [SLIDE, KWIN, ...LWIN, ...UP]) k.det.box('stone', 0x9a6a58, d.w + 0.16, 0.16, 0.03, { x: d.p, y: d.y1 + 0.12, z: WALL_Z - 0.145, b: 0.004 });
  roof(k, HOUSE_W[0], WALL_Z - 0.13, HOUSE_W[1] + 0.13, 12.6, 5.4, { along: 'x', pitch: 0.8, over: 0.38, mat: 'woodFloor', tint: [0.36, 0.3, 0.3], gable: 'brick', gableTint: BR, under: 'paneling', underTint: [0.85, 0.83, 0.8], gutter: 0xe8e4dc, ridgeTint: 0x5a4a44 });
  k.shade(HOUSE_W[0], 2.7, WALL_Z, HOUSE_W[1], 5.4, 12.6);   // the upper floor (keeps the sun out of the rooms)
  // a downpipe, the outside tap and the hose reel, the boiler flue, the back step light
  k.det.cyl('paint', 0xe8e4dc, 0.04, 5.25, { x: 5.32, y: 0, z: WALL_Z - 0.2, seg: 6 });
  k.det.box('steel', 0xb8a070, 0.06, 0.1, 0.08, { x: 3.4, y: 0.6, z: WALL_Z - 0.17, b: 0.01 });
  k.det.torus('plastic', 0x2a7a3a, 0.2, 0.035, { x: 4.2, y: 0.7, z: WALL_Z - 0.24, ts: 14, rs: 5 }); k.det.torus('plastic', 0x2a7a3a, 0.16, 0.03, { x: 4.2, y: 0.7, z: WALL_Z - 0.26, ts: 14, rs: 5 });
  k.det.box('paint', 0x3a3a3a, 0.5, 0.05, 0.06, { x: 4.2, y: 0.95, z: WALL_Z - 0.17, b: 0.006 });
  k.det.tube('plastic', 0x2a7a3a, [[4.0, 0.5, WALL_Z - 0.24], [4.4, 0.05, 6.4], [3.6, 0.03, 5.4], [3.3, 0.03, 4.6], [3.8, 0.17, 3.4]], 0.014, { seg: 5, n: 20 });
  k.det.cyl('paint', 0x6a6a6a, 0.06, 0.25, { x: -2.6, y: 4.95, z: WALL_Z - 0.2, rx: HP, seg: 8 });
  wallLight(k, -2.6, 2.35, WALL_Z - 0.32, 1.1, 0xffd8a0, 6, N);
  k.det.box('paint', 0x2a3a3a, 0.08, 0.14, 0.12, { x: -2.6, y: 2.42, z: WALL_Z - 0.2, b: 0.01 });

  // inside: floors, ceilings, the inner walls
  k.floor(PART_X, WALL_Z + 0.13, 5.37, ROOM_Z, 'tile');
  k.floor(LIV_X, WALL_Z + 0.13, PART_X, ROOM_Z, 'carpet');
  k.ceiling(LIV_X, WALL_Z + 0.13, 5.37, ROOM_Z, 'drywall', { y: 2.7 });
  k.box(LIV_X, 2.7, WALL_Z, 5.5, 2.8, ROOM_Z, 'drywall', { collide: false, shadow: true, faces: 'Y' });
  owall(k, LIV_X, ROOM_Z, PART_X, ROOM_Z, 2.7, 'drywall', 'wallpaper', { t: 0.14, noA: true, roofed: true });
  owall(k, PART_X, ROOM_Z, 5.37, ROOM_Z, 2.7, 'drywall', 'drywall', { t: 0.14, noA: true, roofed: true, tintB: [1.0, 0.96, 0.88] });
  owall(k, LIV_X, WALL_Z + 0.13, LIV_X, ROOM_Z, 2.7, 'wallpaper', 'drywall', { t: 0.14, noB: true, roofed: true });
  const DOOR = { p: 9.0, w: 1.0, y0: 0, y1: 2.05 };
  const part = owall(k, PART_X, WALL_Z + 0.13, PART_X, ROOM_Z - 0.07, 2.7, 'drywall', 'wallpaper', { t: 0.12, opens: [DOOR], roofed: true });
  frame(k, part, DOOR, 0xe8e2d6, 'wood');
  // a closed door to the hall, skirting
  k.det.box('paint', 0xf0ece4, 0.86, 2.02, 0.04, { x: 3.2, y: 1.01, z: ROOM_Z - 0.09, b: 0.006 }); k.det.sphere('chrome', 0xc8c0a8, 0.03, { x: 3.55, y: 1.0, z: ROOM_Z - 0.13, ws: 6, hs: 4 });
  for (const [x0, x1, z, c] of [[PART_X, 5.37, ROOM_Z - 0.075, 0xe8e4dc], [LIV_X, PART_X, ROOM_Z - 0.075, 0xd8d0c0]]) k.det.box('wood', c, x1 - x0, 0.1, 0.02, { x: (x0 + x1) / 2, y: 0.05, z, b: 0.003 });
  if (N) { k.lamp(1.4, 2.45, 8.9, 0xffe0b0, 2.0, 7); k.det.cyl('plain', 0xfff4dc, 0.22, 0.05, { x: 1.4, y: 2.65, z: 8.9, seg: 14, glow: 2.8 }); k.halo(1.4, 2.6, 8.9, 0xffe0b0, 0.6); }
  else { k.det.cyl('plain', 0xe8e4dc, 0.22, 0.05, { x: 1.4, y: 2.65, z: 8.9, seg: 14 }); k.lamp(0.4, 1.6, 8.0, 0xdce8ff, 0.9, 6); k.lamp(-7, 1.6, 8.2, 0xdce8ff, 0.8, 6); }

  // the kitchen: worktop under the window, sink, cooker, wall units, fridge, table
  const KZ = WALL_Z + 0.13;
  k.det.box('enamel', 0x9ab0a0, 4.0, 0.86, 0.6, { x: 2.6, y: 0.43, z: KZ + 0.3, b: 0.006 });
  k.det.box('stone', 0x5a5450, 4.04, 0.04, 0.64, { x: 2.6, y: 0.88, z: KZ + 0.32, b: 0.006 });
  for (let i = 0; i < 6; i++) { k.det.box('paint', 0xd8d4cc, 0.005, 0.7, 0.005, { x: 0.6 + (i + 1) * 0.66, y: 0.43, z: KZ + 0.605, b: 0 }); k.det.rod('chrome', 0xc0c4c8, 0.008, 0.14, { x: 0.93 + i * 0.66, y: 0.74, z: KZ + 0.63 }); }
  k.det.box('steel', 0xc8ccd0, 0.6, 0.02, 0.42, { x: KWIN.p, y: 0.9, z: KZ + 0.3, b: 0.004 });
  k.det.tube('chrome', 0xd0d4d8, [[KWIN.p, 0.9, KZ + 0.08], [KWIN.p, 1.15, KZ + 0.1], [KWIN.p, 1.18, KZ + 0.25], [KWIN.p, 1.08, KZ + 0.3]], 0.012, { seg: 6, n: 8 });
  for (const [dx, dz] of [[-0.14, -0.1], [0.14, -0.1], [-0.14, 0.12], [0.14, 0.12]]) k.det.torus('iron', 0x2a2a2a, 0.07, 0.012, { x: 3.7 + dx, y: 0.905, z: KZ + 0.32 + dz, rx: HP, ts: 12, rs: 4 });
  k.det.box('glass', 0x202428, 0.5, 0.3, 0.01, { x: 3.7, y: 0.45, z: KZ + 0.61, b: 0 });
  for (const x of [0.78, 4.25]) k.det.box('enamel', 0x9ab0a0, 0.66, 0.7, 0.34, { x, y: 1.85, z: KZ + 0.17, b: 0.006 });
  k.solid(0.6, 0, KZ, 4.6, 0.9, KZ + 0.62);
  k.fillShelf(surf(0.9, 0.7, 4.5, KZ + 0.05, KZ + 0.58, 0), KITCHEN, 0.45);
  k.place('fridge', 4.85, 0, ROOM_Z - 0.08, PI, { back: true });
  { const t = k.place('table', 0.9, 0, 9.3, 0.05); k.fillShelf(t, { plate: 2, mug: 2, cereal: 1, magazine: 1 }, 0.6); }
  for (const [x, z, r] of [[0.2, 9.4, HP + 0.2], [1.6, 9.2, -HP - 0.1], [0.9, 9.95, PI + 0.3]]) k.place('chair', x, 0, z, r);
  k.fillShelf(k.place('woodshelf', -1.9, 0, ROOM_Z - 0.08, PI, { back: true }), { jar: 3, soup: 2, beans: 2, cereal: 2, pot: 1, kettle: 1, book: 2, radio: 1 }, 0.55);
  k.decal('grime', 1.5, 0, 8.6, 'floor', 3, 2, 0.2, 0.5);

  // the living room: sofa, TV, coffee table, armchair, bookcase, a rug and curtains
  k.det.box('plaid', 0x8a5a48, 2.6, 0.012, 1.8, { x: -7.0, y: 0.006, z: 9.0, b: 0 });
  k.place('sofa', -7.0, 0, ROOM_Z - 0.08, PI, { back: true, tint: 0.95 });
  k.place('armchair', -4.4, 0, 9.5, -2.3);
  { k.det.box('wood', 0x8a5a3a, 1.2, 0.05, 0.62, { x: -7.0, y: 0.42, z: 8.95, b: 0.01 }); k.det.box('wood', 0x7a4e32, 1.1, 0.03, 0.52, { x: -7.0, y: 0.12, z: 8.95, b: 0.005 });
    for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) k.det.box('wood', 0x7a4e32, 0.05, 0.42, 0.05, { x: -7.0 + dx, y: 0.21, z: 8.95 + dz, b: 0.004 });
    k.solid(-7.6, 0, 8.64, -6.4, 0.445, 9.26); k.fillShelf(surf(0.445, -7.55, -6.45, 8.7, 9.2, 0), { magazine: 2, mug: 1, book: 1, game1: 1 }, 0.5); }
  { const st = k.place('cardtable', -7.0, 0, WALL_Z + 0.55, 0); k.place('tv', -7.0, st.levels[0].y, WALL_Z + 0.55, PI); }
  k.fillShelf(k.place('woodshelf', LIV_X + 0.07, 0, 9.0, HP, { back: true }), { book: 5, book2: 2, frame: 3, game1: 1, game2: 1, game3: 1, clock: 1, radio: 1 }, 0.7, { stack: ['book', 'game1', 'game2', 'game3'] });
  { const st = k.place('cardtable', -10.3, 0, ROOM_Z - 0.55, 0.3); k.place('lamp', -10.3, st.levels[0].y, ROOM_Z - 0.55, 0.3, { fixed: true }); if (N) k.lamp(-10.3, 1.35, ROOM_Z - 0.55, 0xffc078, 1.6, 7); }
  for (const d of LWIN) for (const s of [-1, 1]) k.det.box('fabric', N ? 0xb87a58 : 0xc8a888, 0.32, 2.2, 0.05, { x: d.p + s * (d.w / 2 + 0.12), y: 1.3, z: KZ + 0.08, b: 0.01 });
  for (const s of [-1, 1]) k.det.box('fabric', 0xe8e0d0, 0.36, 2.0, 0.04, { x: SLIDE.p + s * (SLIDE.w / 2 + 0.12), y: 1.12, z: KZ + 0.07, b: 0.01 });
  k.scatter(LIV_X + 0.5, KZ + 0.4, PART_X - 0.4, ROOM_Z - 0.3, { teddy: 1, toycar: 1, magazine: 1, block: 3 }, 4, { pad: 0.1 });

  // glass: the sliding door (one leaf slid open), windows; blinds upstairs
  const PZ = WALL_Z - 0.05;
  glassList.add(SLIDE.p + SLIDE.w / 4, 1.05, PZ, [0, 1], SLIDE.w / 2 - 0.04, 2.06);
  k.det.box('paint', 0xe8e4dc, SLIDE.w / 2, 0.05, 0.05, { x: SLIDE.p + SLIDE.w / 4, y: 2.08, z: PZ, b: 0.004 }); k.det.box('paint', 0xe8e4dc, 0.05, 2.08, 0.05, { x: SLIDE.p + 0.02, y: 1.04, z: PZ, b: 0.004 });
  k.solid(SLIDE.p, 0, PZ - 0.03, SLIDE.p + SLIDE.w / 2, 2.1, PZ + 0.03);
  for (const d of [KWIN, ...LWIN, ...UP, { p: 9.3, w: 0.9, y0: 1.1, y1: 2.0, side: 1 }, { p: 9.3, w: 0.8, y0: 3.4, y1: 4.4, side: 1 }]) {
    if (d.side) { glassList.add(5.5, (d.y0 + d.y1) / 2, d.p, [1, 0], d.w - 0.04, d.y1 - d.y0 - 0.04); k.solid(5.47, d.y0, d.p - d.w / 2, 5.53, d.y1, d.p + d.w / 2); k.det.box('paint', TRIM, 0.04, 0.04, d.w, { x: 5.5, y: (d.y0 + d.y1) / 2, z: d.p, b: 0 }); continue; }
    glassList.add(d.p, (d.y0 + d.y1) / 2, WALL_Z, [0, -1], d.w - 0.04, d.y1 - d.y0 - 0.04);
    k.solid(d.p - d.w / 2, d.y0, WALL_Z - 0.03, d.p + d.w / 2, d.y1, WALL_Z + 0.03);
    k.det.box('paint', TRIM, 0.04, d.y1 - d.y0, 0.04, { x: d.p, y: (d.y0 + d.y1) / 2, z: WALL_Z, b: 0 });
    if (d.y0 > 3) k.det.box('fabric', [0xe8e0cc, 0xc8d0d8, 0xd8c0b0, 0xe0d8c0][UP.indexOf(d)], d.w, d.y1 - d.y0, 0.02, { x: d.p, y: (d.y0 + d.y1) / 2, z: WALL_Z + 0.16, b: 0, glow: N && UP.indexOf(d) === 1 ? 1.1 : 0 });
  }

  // ------------------------------------------------ the deck: boards, steps, railings, barbecue, table under a sunshade
  const DY = 0.42;
  deck(k, DECK[0], DECK[1], DECK[2], DECK[3], DY, 'x', 0xc8a888, 'wood');
  deck(k, -3.5, 3.8, -0.9, DECK[1], 0.21, 'x', 0xc0a080, 'wood');
  deck(k, DECK[2], DECK[1], DECK[2] + 0.45, DECK[3], 0.21, 'z', 0xc0a080, 'wood');
  const rail = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ax = Math.abs(z1 - z0) < 1e-6, n = Math.max(1, Math.round(L / 1.4));
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; k.det.box('wood', 0xb89878, 0.09, 1.0, 0.09, { x, y: DY + 0.5, z, b: 0.008 }); }
    k.det.box('wood', 0xc0a080, ax ? L + 0.1 : 0.12, 0.04, ax ? 0.12 : L + 0.1, { x: (x0 + x1) / 2, y: DY + 1.0, z: (z0 + z1) / 2, b: 0.006 });
    k.det.box('wood', 0xb89878, ax ? L : 0.05, 0.05, ax ? 0.05 : L, { x: (x0 + x1) / 2, y: DY + 0.12, z: (z0 + z1) / 2, b: 0.004 });
    for (let s = 0.12; s < L - 0.05; s += 0.13) { const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; k.det.box('wood', 0xc8a888, 0.035, 0.84, 0.035, { x, y: DY + 0.56, z, b: 0 }); }
    k.solid(Math.min(x0, x1) - 0.06, DY, Math.min(z0, z1) - 0.06, Math.max(x0, x1) + 0.06, DY + 1.02, Math.max(z0, z1) + 0.06);
  };
  rail(DECK[0] + 0.05, DECK[1] + 0.05, DECK[0] + 0.05, DECK[3] - 0.05);
  rail(DECK[0] + 0.05, DECK[1] + 0.05, -3.5, DECK[1] + 0.05);
  // gas barbecue on its trolley, propane bottle underneath
  { const x = -5.6, z = 6.5, y = DY;
    k.det.box('paint', 0x2a2c30, 1.0, 0.62, 0.55, { x, y: y + 0.55, z, b: 0.015 });
    k.det.box('steel', 0xa8acb0, 1.02, 0.08, 0.57, { x, y: y + 0.9, z, b: 0.01 });
    k.det.cyl('paint', 0x1e2024, 0.28, 0.98, { x, y: y + 0.94, z, rz: HP, c: true, seg: 14, t1: PI });
    k.det.lathe('paint', 0x1e2024, [[0, 0], [0.28, 0]], { seg: 12, x: x - 0.49, y: y + 0.94, z, rz: HP });
    k.det.rod('chrome', 0xc8ccd0, 0.015, 0.7, { x, y: y + 1.24, z: z + 0.27 });
    for (const s of [-1, 1]) k.det.box('steel', 0xa8acb0, 0.4, 0.03, 0.5, { x: x + s * 0.72, y: y + 0.88, z, b: 0.005 });
    for (let i = 0; i < 4; i++) k.det.cyl('plastic', 0x1a1a1a, 0.025, 0.03, { x: x - 0.33 + i * 0.22, y: y + 0.72, z: z + 0.29, rx: HP, seg: 8 });
    for (const [dx, dz] of [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]]) k.det.box('paint', 0x2a2c30, 0.04, 0.26, 0.04, { x: x + dx, y: y + 0.13, z: z + dz, b: 0 });
    k.solid(x - 0.9, y, z - 0.3, x + 0.9, y + 1.2, z + 0.3);
    k.place('propane', x - 0.05, y, z + 0.6, 0.3);
    k.place('pan', x + 0.72, y + 0.895, z, 0.5); k.place('plate', x - 0.72, y + 0.895, z, 0); }
  // table and sunshade
  { const x = -1.6, z = 5.9; const t = k.place('table', x, DY, z, 0); k.fillShelf(t, { plate: 2, mug: 1, bottle: 2, soda: 2 }, 0.55);
    k.det.cyl('steel', 0xd8d4cc, 0.022, 2.3, { x, y: DY, z, seg: 8 });
    k.det.lathe('canvas', 0xe0604c, [[0, 2.62], [0.2, 2.58], [1.35, 2.22], [1.38, 2.15], [1.32, 2.17], [0.2, 2.5], [0, 2.52]].map(([r2, y]) => [r2, y + DY]), { seg: 8, x, z });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.det.tube('steel', 0xd0ccc4, [[x, DY + 2.5, z], [x + Math.cos(a) * 1.3, DY + 2.17, z + Math.sin(a) * 1.3]], 0.006, { seg: 3, n: 2 }); }
    k.shade(x - 0.95, DY + 2.15, z - 0.95, x + 0.95, DY + 2.5, z + 0.95);
    for (const [dx, dz, r2] of [[-0.95, 0, HP], [0.95, 0.1, -HP], [0, -0.75, 0.1], [0.1, 0.8, PI - 0.2]]) k.place('chair', x + dx, DY, z + dz, r2); }
  k.place('cooler', -4.0, DY, 4.75, 0.3);
  // pots on the deck and patio
  const pot = (x, z, y = 0, s = 1) => { k.det.lathe('stone', 0xb86a48, [[0, 0], [0.16 * s, 0], [0.22 * s, 0.32 * s], [0.24 * s, 0.34 * s], [0.2 * s, 0.34 * s], [0, 0.3 * s]], { seg: 10, x, y, z }); shrub(k, x, z, 0.55 * s, [0.5, 0.66, 0.36], { y: y + 0.3 * s }); k.solid(x - 0.2 * s, y, z - 0.2 * s, x + 0.2 * s, y + 0.34 * s, z + 0.2 * s); };
  pot(-6.2, 4.7, DY); pot(1.25, 6.85, DY, 1.2); pot(5.15, 6.9, 0, 1.3); pot(5.15, 4.8, 0, 0.9);
  if (N) {   // string lights from the house over the deck to two posts
    const posts = [[DECK[0] + 0.05, DECK[1] + 0.05], [1.5, DECK[1] + 0.05]];
    for (const [x, z] of posts) { k.det.cyl('wood', 0xb89878, 0.045, 2.6, { x, y: DY, z, seg: 6 }); }
    const runs = [[[-6.4, 2.6, WALL_Z - 0.2], [posts[0][0], DY + 2.55, posts[0][1]]], [[posts[0][0], DY + 2.55, posts[0][1]], [-2.4, 2.55, WALL_Z - 0.2]], [[-2.4, 2.55, WALL_Z - 0.2], [posts[1][0], DY + 2.55, posts[1][1]]], [[posts[1][0], DY + 2.55, posts[1][1]], [4.8, 2.6, WALL_Z - 0.2]]];
    for (const [a, b] of runs) {
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * 0.35, a[2] + (b[2] - a[2]) * t]); }
      k.det.tube('rubber', 0x1a1a1a, pts, 0.004, { seg: 3, n: 24 });
      for (let i = 1; i < 12; i++) { const p = pts[i], col = [0xffd890, 0xffc070, 0xfff0c0][i % 3]; k.det.sphere('plain', col, 0.035, { x: p[0], y: p[1] - 0.06, z: p[2], ws: 6, hs: 4, glow: 3.2 }); if (i % 2) k.halo(p[0], p[1] - 0.06, p[2], col, 0.22); if (i % 4 === 2) k.lamp(p[0], p[1] - 0.1, p[2], 0xffd090, 0.32, 4.5); }
    }
    k.place('lantern', -1.6 + 0.3, DY + 0.76, 5.9 - 0.2, 0, { fixed: true }); k.lamp(-1.3, DY + 1.0, 5.7, 0xffc070, 0.5, 3.5); k.det.sphere('plain', 0xffd090, 0.03, { x: -1.3, y: DY + 0.93, z: 5.7, glow: 2.6 });
  }

  // ------------------------------------------------ the patio: loungers, a side table; the paddling pool on the grass
  for (const [x, z, r2] of [[2.6, 5.8, 0.15], [4.15, 5.7, -0.1]]) {
    const c = Math.cos(r2), s = Math.sin(r2), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [ax, az] = P(0, 0.1); k.det.box('paint', 0xe8e8e0, 0.62, 0.05, 1.3, { x: ax, y: 0.32, z: az, ry: r2, b: 0.01 });
    const [bx, bz] = P(0, -0.78); k.det.box('paint', 0xe8e8e0, 0.62, 0.05, 0.62, { x: bx, y: 0.55, z: bz, ry: r2, rx: -0.85, b: 0.01 });
    k.det.box('fabric', 0x3a7aa8, 0.56, 0.06, 1.24, { x: ax, y: 0.37, z: az, ry: r2, b: 0.02 });
    for (const [lx, lz] of [[-0.27, 0.65], [0.27, 0.65], [-0.27, -0.5], [0.27, -0.5]]) { const [px, pz] = P(lx, lz); k.det.box('paint', 0xd8d8d0, 0.04, 0.3, 0.04, { x: px, y: 0.15, z: pz, b: 0 }); }
    k.solid(x - 0.35, 0, z - 1.0, x + 0.35, 0.38, z + 0.8, { shadow: false });
  }
  { const t = k.place('cardtable', 3.4, 0, 6.65, 0.2); k.fillShelf(t, { soda: 2, bottle: 1, magazine: 1, book: 1 }, 0.6); }
  { const [px, pz, pr] = POOL;
    k.det.torus('plastic', 0x2a7ad0, pr, 0.13, { x: px, y: 0.13, z: pz, rx: HP, ts: 28, rs: 8 });
    k.det.torus('plastic', 0x2a7ad0, pr, 0.11, { x: px, y: 0.34, z: pz, rx: HP, ts: 28, rs: 8 });
    k.det.torus('plastic', 0xe8e8f0, pr - 0.01, 0.05, { x: px, y: 0.235, z: pz, rx: HP, ts: 28, rs: 5 });
    k.det.cyl('plastic', 0x3a8ad8, pr - 0.05, 0.01, { x: px, y: 0.005, z: pz, seg: 24 });
    k.det.cyl('glass', 0x6ab8d8, pr - 0.04, 0.012, { x: px, y: 0.27, z: pz, seg: 24 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = px + Math.cos(a) * pr, z = pz + Math.sin(a) * pr; k.solid(x - 0.2, 0, z - 0.2, x + 0.2, 0.3, z + 0.2, { shadow: false }); }
    k.place('duck', px - 0.3, 0.28, pz + 0.2, 0.5); k.place('duck', px + 0.4, 0.28, pz - 0.3, 2.1); k.place('ball', px + 1.9, 0, pz - 0.4, 0);
    k.decal('water', px + 1.4, 0, pz + 0.9, 'floor', 1.0, 0.7, 0.4, 0.6); }

  // ------------------------------------------------ the lawn: trampoline, washing line, the oak with a tyre swing
  { const [tx, tz, tr] = TRAMP, ty = 0.85;
    k.det.torus('galv', 0xc8ccd0, tr, 0.03, { x: tx, y: ty, z: tz, rx: HP, ts: 36, rs: 5 });
    k.det.torus('vinyl', 0x2a62c0, tr - 0.1, 0.14, { x: tx, y: ty + 0.02, z: tz, rx: HP, sz: 0.25, ts: 36, rs: 6 });
    k.det.cyl('rubber', 0x1c1c1e, tr - 0.22, 0.012, { x: tx, y: ty - 0.03, z: tz, seg: 28 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.2, x = tx + Math.cos(a) * tr, z = tz + Math.sin(a) * tr; k.det.tube('galv', 0xc8ccd0, [[x, ty, z], [x + Math.cos(a) * 0.05, ty * 0.5, z + Math.sin(a) * 0.05], [x + Math.cos(a + 0.12) * 0.1, 0, z + Math.sin(a + 0.12) * 0.1]], 0.024, { seg: 5, n: 4 });
      k.det.cyl('paint', 0x1a1a1a, 0.028, 1.5, { x, y: ty, z, seg: 6 }); k.det.sphere('plastic', 0x1a1a1a, 0.04, { x, y: ty + 1.5, z, ws: 6, hs: 4 }); }
    // the safety net (a few loose lines of it) and a ladder
    for (let i = 0; i < 6; i++) { const a0 = i / 6 * TAU + 0.2, a1 = (i + 1) / 6 * TAU + 0.2; for (const y of [ty + 0.5, ty + 1.0, ty + 1.48]) k.det.tube('fabric', 0x2a2a2a, [[tx + Math.cos(a0) * tr, y, tz + Math.sin(a0) * tr], [tx + Math.cos((a0 + a1) / 2) * (tr - 0.05), y - 0.08, tz + Math.sin((a0 + a1) / 2) * (tr - 0.05)], [tx + Math.cos(a1) * tr, y, tz + Math.sin(a1) * tr]], 0.006, { seg: 3, n: 6 }); }
    for (const s of [-0.2, 0.2]) k.det.box('paint', 0x1a1a1a, 0.04, 0.9, 0.04, { x: tx + s, y: 0.42, z: tz + tr + 0.3, rx: -0.3, b: 0 });
    for (const y of [0.25, 0.55]) k.det.box('paint', 0x1a1a1a, 0.44, 0.03, 0.08, { x: tx, y, z: tz + tr + 0.3 - y * 0.3, b: 0 });
    k.solid(tx - tr * 0.75, 0, tz - tr * 0.75, tx + tr * 0.75, ty, tz + tr * 0.75); k.shade(tx - tr * 0.8, ty - 0.05, tz - tr * 0.8, tx + tr * 0.8, ty, tz + tr * 0.8);
    k.place('teddy', tx + 1.4, 0, tz + 1.9, 2.4); }
  { const x = 2.4, z = -7.6;   // rotary washing line, laundry on it
    k.det.cyl('galv', 0xc8ccd0, 0.025, 1.95, { x, z, seg: 8 }); k.det.cyl('galv', 0xb0b4b8, 0.035, 0.06, { x, y: 1.85, z, seg: 8 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.3; k.det.tube('galv', 0xc8ccd0, [[x, 1.9, z], [x + Math.cos(a) * 1.45, 1.72, z + Math.sin(a) * 1.45]], 0.012, { seg: 4, n: 2 }); k.det.tube('galv', 0xb0b4b8, [[x, 1.55, z], [x + Math.cos(a) * 0.6, 1.8, z + Math.sin(a) * 0.6]], 0.01, { seg: 4, n: 2 }); }
    for (const rr of [0.5, 0.95, 1.4]) { const pts = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * TAU + 0.3; pts.push([x + Math.cos(a) * rr, 1.88 - rr * 0.12, z + Math.sin(a) * rr]); } for (let i = 0; i < 4; i++) k.det.tube('fabric', 0xe0e0d8, [pts[i], pts[i + 1]], 0.003, { seg: 3, n: 2 }); }
    const cl = [0xe84a3a, 0xf0f0ea, 0x3a6ab8, 0xe8c840, 0x6ab86a, 0xf0a0b8, 0xffffff];
    for (let i = 0; i < 9; i++) { const a = 0.3 + (i + 0.5) / 9 * TAU, rr = [0.95, 1.4, 0.95][i % 3], px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, w = R(0.4, 0.75), hh = R(0.35, 0.7);
      k.det.box('fabric', cl[i % cl.length], w, hh, 0.01, { x: px, y: 1.86 - rr * 0.12 - hh / 2, z: pz, ry: -a + HP, rx: R(-0.06, 0.06), b: 0 }); }
    k.solid(x - 0.05, 0, z - 0.05, x + 0.05, 1.9, z + 0.05);
    k.place('bucket', x + 0.4, 0, z + 0.5, 0); }
  { const [ox, oz] = OAK;
    broadleaf(k, ox, oz, 1.25, { h: 8, leaf: [0.6, 0.72, 0.4] });
    // a long limb out to the east, the tyre swing on a rope
    k.det.tube('bark', 0x6a5c50, [[ox, 3.0, oz], [ox + 1.0, 3.6, oz + 0.2], [ox + 2.4, 3.8, oz + 0.3]], 0.12, { seg: 6, n: 6 });
    const sx = ox + 1.9, sz2 = oz + 0.25;
    k.det.tube('fabric', 0xb8a888, [[sx, 3.75, sz2], [sx + 0.02, 2.4, sz2 + 0.02], [sx, 1.05, sz2]], 0.016, { seg: 4, n: 6 });
    k.det.torus('rubber', 0x242424, 0.34, 0.11, { x: sx, y: 0.85, z: sz2, rx: 0.1, ts: 16, rs: 7 });
    k.solid(sx - 0.3, 0.5, sz2 - 0.3, sx + 0.3, 1.0, sz2 + 0.3, { shadow: false });
    for (let i = 0; i < 4; i++) { const a = R(0, TAU), d = R(0.4, 1.0); k.det.tube('bark', 0x6a5c50, [[ox, 0.05, oz], [ox + Math.cos(a) * d * 0.6, 0.12, oz + Math.sin(a) * d * 0.6], [ox + Math.cos(a) * d, 0.0, oz + Math.sin(a) * d]], 0.09, { seg: 5, n: 3 }); } }

  // ------------------------------------------------ beds, borders, compost, bench
  for (const [x0, z0, x1, z1] of BEDS) {
    for (const [a, b, c, d] of [[x0, z0, x1, z0 + 0.06], [x0, z1 - 0.06, x1, z1], [x0, z0, x0 + 0.06, z1], [x1 - 0.06, z0, x1, z1]]) k.det.box('wood2', 0x8a6a4a, c - a, 0.22, d - b, { x: (a + c) / 2, y: 0.11, z: (b + d) / 2, b: 0.004 });
    k.det.box('plain', 0x4a3828, x1 - x0 - 0.1, 0.02, z1 - z0 - 0.1, { x: (x0 + x1) / 2, y: 0.17, z: (z0 + z1) / 2, b: 0 });
    for (let z = z0 + 0.35; z < z1 - 0.2; z += 0.42) for (const x of [x0 + 0.38, x1 - 0.38]) { k.det.sphere('plain', [0x5a8a3a, 0x6a9a48, 0x7aa858][(z * 7 | 0) % 3], R(0.1, 0.16), { x: x + R(-0.05, 0.05), y: 0.24, z, sy: 0.7, ws: 7, hs: 5 }); }
    k.solid(x0, 0, z0, x1, 0.22, z1, { shadow: false });
  }
  // bean canes, a wigwam in the first bed
  { const cx = -9.8, cz = -7.6; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.det.tube('bark', 0x9a8a6a, [[cx + Math.cos(a) * 0.45, 0.17, cz + Math.sin(a) * 0.45], [cx, 1.9, cz]], 0.012, { seg: 4, n: 2 }); }
    revolve(k, 'grass', cx, 0.2, cz, [[0.42, 0], [0.3, 0.8], [0.12, 1.5], [0, 1.75]], 6, [0.55, 0.7, 0.38], { jit: arr(k, 6, 0.6, 1.2), rot: 0.3 }); }
  // the border along the back fence: shrubs and flowers
  for (let x = -8.4; x < 5.6; x += R(0.7, 1.2)) {
    if (Math.abs(x + 1.5) < 1.1) continue;   // the bench
    shrub(k, x, R(-10.75, -10.4), R(0.8, 1.4), [0.5, 0.64, 0.36]);
    for (let i = 0; i < 3; i++) { const fx = x + R(-0.35, 0.35), fz = R(-10.8, -10.2), fh = R(0.3, 0.7), col = [0xe84a5a, 0xf0d040, 0xd070e0, 0xffffff, 0xff8a3a][(fx * 13 | 0) & 3 + (i & 1)];
      k.det.box('plain', 0x4a7a3a, 0.01, fh, 0.01, { x: fx, y: fh / 2, z: fz, b: 0 }); k.det.sphere('plain', col, 0.05, { x: fx, y: fh, z: fz, ws: 5, hs: 3, sy: 0.6 }); }
  }
  k.place('bench', -1.5, 0, -H + 0.08, 0, { back: true });
  // compost bin: slatted box in the corner
  { const x0 = -10.85, z0 = -10.85, x1 = -9.3, z1 = -9.5;
    for (let y = 0.08; y < 1.0; y += 0.15) { k.det.box('oldwood', 0x8a7a5a, x1 - x0, 0.1, 0.03, { x: (x0 + x1) / 2, y, z: z1, b: 0.003 }); k.det.box('oldwood', 0x8a7a5a, 0.03, 0.1, z1 - z0, { x: x1, y, z: (z0 + z1) / 2, b: 0.003 }); }
    for (const [x, z] of [[x1, z1], [x1, z0 + 0.05], [x0 + 0.05, z1]]) k.det.box('wood2', 0x6a5440, 0.06, 1.05, 0.06, { x, y: 0.52, z, b: 0.004 });
    revolve(k, 'dirt', (x0 + x1) / 2, 0, (z0 + z1) / 2, [[0.7, 0], [0.6, 0.7], [0, 0.85]], 8, [0.6, 0.5, 0.36], { jit: arr(k, 8, 0.85, 1.1) });
    k.solid(x0, 0, z0, x1 + 0.03, 1.0, z1 + 0.03); }
  // hedge along the west fence by the house, shrubs here and there
  hedge(k, -10.55, -4.6, -10.55, -0.4, 1.3, 0.8, [0.44, 0.58, 0.32]);
  for (const [x, z, s] of [[10.3, -2.6, 1.6], [10.4, 1.8, 1.4], [10.2, 4.8, 1.8], [-10.3, 6.4, 1.3], [5.9, -10.2, 1.2], [10.5, -5.6, 1.2]]) shrub(k, x, z, s, [0.5, 0.64, 0.36], { solid: true });
  for (let i = 0; i < 70; i++) { const x = R(-10.6, 10.6), z = R(-10.6, 3.8); if (Math.abs(x) < 9.6 && Math.abs(z) < 9.6 && z > -9.8) { if (k.rand() < 0.75) continue; } if (inR(SHED, x, z, 0.2) || inR([-11, -11, -9, -9.3], x, z)) continue; tuft(k, x, z, R(0.8, 1.3), [0.62, 0.74, 0.42]); }
  for (const [x, z, s] of [[-10.3, -4.9, 0.25], [9.9, -0.6, 0.3], [5.9, 3.6, 0.22], [-6.9, 3.9, 0.2]]) rock(k, x, z, s, false, 0x9a968c);

  // ------------------------------------------------ the shed: timber, a window each side, door open; tools and the mower
  { const [x0, z0, x1, z1] = SHED, h = 2.15, DOORP = 7.5, WIN = { p: -8.6, w: 0.8, y0: 1.0, y1: 1.65 }, WIN2 = { p: 9.4, w: 0.8, y0: 1.0, y1: 1.65 };
    const out = [0.62, 0.72, 0.6], inn = 'plywood';
    k.floor(x0, z0, x1, z1, 'plywood', { tint: [0.8, 0.76, 0.7] });
    const S = owall(k, x0 - 0.06, z1, x1 + 0.06, z1, h, 'paneling', inn, { t: 0.08, tintA: out, opens: [{ p: DOORP, w: 1.0, y0: 0, y1: 1.95 }, WIN2], cap: 'paneling' });
    owall(k, x0 - 0.06, z0, x1 + 0.06, z0, h, inn, 'paneling', { t: 0.08, tintB: out, cap: 'paneling' });
    const Wst = owall(k, x0, z0 + 0.04, x0, z1 - 0.04, h, inn, 'paneling', { t: 0.08, tintB: out, opens: [WIN], cap: 'paneling', swapB: false });
    owall(k, x1, z0 + 0.04, x1, z1 - 0.04, h, 'paneling', inn, { t: 0.08, tintA: out, cap: 'paneling' });
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) k.det.box('wood2', 0x7a6a5a, 0.12, h, 0.12, { x, y: h / 2, z, b: 0.008 });
    frame(k, S, { p: DOORP, w: 1.0, y0: 0, y1: 1.95 }, 0xe8e4d8, 'paint', 0.06); frame(k, S, WIN2, 0xe8e4d8, 'paint', 0.05); frame(k, Wst, WIN, 0xe8e4d8, 'paint', 0.05);
    glassList.add(WIN2.p, 1.325, z1, [0, 1], 0.76, 0.61); glassList.add(x0, 1.325, WIN.p, [-1, 0], 0.76, 0.61);
    k.solid(WIN2.p - 0.4, 1.0, z1 - 0.03, WIN2.p + 0.4, 1.65, z1 + 0.03); k.solid(x0 - 0.03, 1.0, WIN.p - 0.4, x0 + 0.03, 1.65, WIN.p + 0.4);
    doorLeaf(k, DOORP + 0.5, z1 + 0.05, -1.75 + PI, 0.96, 1.92, 0x6a7a62, 'oldwood');
    roof(k, x0, z0, x1, z1, h, { along: 'x', pitch: 0.42, over: 0.3, mat: 'woodFloor', tint: [0.3, 0.28, 0.28], gable: 'paneling', gableTint: out, under: 'plywood', fascia: 0x6a7a62, inside: true });
    wallLight(k, DOORP, 2.05, z1 + 0.22, 1.5, 0xffd08a, 7.5, N, 0x1a1a1a);
    k.det.box('paint', 0x1a1a1a, 0.06, 0.1, 0.16, { x: DOORP, y: 2.1, z: z1 + 0.1, b: 0.005 });
    // inside
    const wb = k.place('workbench', 8.6, 0, z0 + 0.1, 0, { back: true });
    k.fillShelf(wb, [...TOOLS, 'drill', 'circsaw', 'battery', 'spraycan', 'ducttape'], 0.85, { levels: [0] });
    k.fillShelf(wb, { paintcan: 2, toolbox: 1, gascan: 1, bucket: 1 }, 0.9, { levels: [1] });
    k.det.box('pegboard', 0xc8b090, 1.8, 0.9, 0.02, { x: 8.6, y: 1.5, z: z0 + 0.06, b: 0 });
    for (let i = 0; i < 7; i++) k.det.box('steel', [0x8a8a8a, 0xc83a2a, 0x2a2a2a][i % 3], 0.03, R(0.2, 0.35), 0.02, { x: 7.85 + i * 0.25, y: 1.55, z: z0 + 0.09, rz: R(-0.2, 0.2), b: 0 });
    const sh = k.place('metalshelf', x1 - 0.08, 0, -8.0, -HP, { back: true }); k.fillShelf(sh, { paintcan: 2, paintquart: 2, spraycan: 3, motoroil: 1, boxS: 2, rope: 1, lantern: 1, battery: 1, bucket: 1 }, 0.6);
    k.place('mower', 7.0, 0, -9.6, 0.4);
    // garden tools leaning in the corner: a rake, a spade, a fork
    for (const [x, z, a, head] of [[6.45, -10.1, 0.15, 'rake'], [6.6, -10.15, -0.1, 'spade'], [6.8, -10.15, 0.12, 'fork']]) {
      k.det.cyl('wood', 0xc8a070, 0.016, 1.45, { x, y: 0.12, z, rz: a, rx: 0.12, seg: 6 });
      if (head === 'spade') k.det.box('steel', 0x8a8a8a, 0.18, 0.26, 0.01, { x: x + 0.01, y: 0.13, z: z - 0.02, rz: a, b: 0 });
      else if (head === 'fork') for (let i = 0; i < 4; i++) k.det.box('steel', 0x8a8a8a, 0.012, 0.28, 0.012, { x: x - 0.06 + i * 0.04, y: 0.14, z: z - 0.02, b: 0 });
      else k.det.box('steel', 0x6a6a6a, 0.4, 0.03, 0.06, { x: x - 0.22, y: 1.57, z: z + 0.15, rz: a, b: 0 });
    }
    for (let i = 0; i < 3; i++) k.det.box('canvas', [0x6a5a3a, 0x3a5a2a, 0x7a6a4a][i], 0.45, 0.16, 0.7, { x: 9.8, y: 0.08 + i * 0.16, z: -7.6 - i * 0.03, ry: R(-0.2, 0.2), b: 0.05 });
    k.solid(9.5, 0, -8.0, 10.1, 0.48, -7.2);
    k.scatter(x0 + 0.4, z0 + 1.0, x1 - 0.5, z1 - 0.5, { gascan: 1, tyre: 1, rope: 1, sledge: 1, crowbar: 1, boxM: 1 }, 4, { pad: 0.08 });
    if (N) { k.bulb(8.3, -8.6, { top: h + 0.3, y: h - 0.1, power: 1.3, radius: 5 }); }
    else k.lamp(8.3, 1.5, -8.0, 0xdce8ff, 0.5, 4);
    k.decal('oil', 7.4, 0, -9.3, 'floor', 0.7, 0.5, 0.2, 0.7); k.decal('web', x1 - 0.06, 1.9, z0 + 0.25, '-x', 0.4, 0.4); }

  // ------------------------------------------------ the side passage: bins, recycling, a bike
  const bin = (x, z, col) => {
    k.det.box('plastic', col, 0.58, 0.98, 0.7, { x, y: 0.5, z, b: 0.03 }); k.det.box('plastic', col, 0.62, 0.05, 0.76, { x, y: 1.01, z: z - 0.02, rx: -0.05, b: 0.02 });
    k.det.rod('plastic', 0x1a1a1a, 0.02, 0.5, { x, y: 0.95, z: z - 0.38 }); for (const s of [-1, 1]) k.det.cyl('rubber', 0x1a1a1a, 0.1, 0.05, { x: x + s * 0.3, y: 0.1, z: z - 0.3, rz: HP, c: true, seg: 10 });
    k.solid(x - 0.3, 0, z - 0.37, x + 0.3, 1.03, z + 0.37);
  };
  bin(10.5, 8.1, 0x2a4a2e); bin(10.5, 8.9, 0x2a2c30); bin(10.5, 9.7, 0x2a4a8a);
  k.det.box('plastic', 0x2a5ab0, 0.6, 0.32, 0.42, { x: 9.0, y: 0.16, z: 10.6, b: 0.02 }); k.solid(8.7, 0, 10.39, 9.3, 0.32, 10.81);
  k.fillShelf(surf(0.32, 8.75, 9.25, 10.42, 10.78, 0, 0.4), { bottle: 3, soda: 2, jar: 1, boxS: 1 }, 0.9);
  k.place('bike', 7.0, 0, 9.4, 0.3);
  k.scatter(5.9, 7.8, 9.8, 10.5, { trashbag: 2, boxM: 1, ball: 1 }, 3, { pad: 0.15 });
  k.decal('grime', 8.2, 0, 9.2, 'floor', 4, 3, 0.3, 0.6); k.decal('damp', 5.6, 0.6, 10.2, '+x', 1.6, 1.0);

  // ------------------------------------------------ toys, tools and things left about the garden
  k.scatter(-4, -4.8, 6, 3.5, { ball: 1, toytruck: 1, toycar: 1, block: 2, campchair: 1 }, 5, { pad: 0.5 });
  k.place('campchair', 6.5, 0, 1.9, -2.2); k.place('campchair', 7.4, 0, 2.9, -2.8);
  k.scatter(-8.6, -9.6, -6.8, -2.6, { bucket: 1, firewood: 2, log: 1 }, 3, { pad: 0.3 });
  k.scatter(3.5, -9.8, 9.5, -4.5, { ball: 1, sledge: 1, tyre: 1 }, 2, { pad: 0.4 });

  // ------------------------------------------------ beyond the fences: the neighbours' houses and gardens, trees
  const farHouse = (x0, z0, x1, z1, h, along, tint, rtint) => {
    k.box(x0, 0, z0, x1, h, z1, 'brick', { collide: false, shadow: false, tint, step: 1.4 });
    roof(k, x0, z0, x1, z1, h, { along, pitch: 0.75, over: 0.35, mat: 'woodFloor', tint: rtint, gable: 'brick', gableTint: tint, under: false, step: 1.6 });
  };
  farHouse(-9, -26, 3, -18, 5.4, 'x', [0.95, 0.85, 0.78], [0.42, 0.34, 0.32]);
  farHouse(7, -27, 17, -19, 5.0, 'x', [0.88, 0.86, 0.82], [0.3, 0.3, 0.34]);
  farHouse(-27, -8, -18, 4, 5.4, 'z', [0.9, 0.74, 0.66], [0.38, 0.3, 0.28]);
  farHouse(18, -12, 27, -1, 5.2, 'z', [0.94, 0.9, 0.84], [0.34, 0.3, 0.3]);
  for (const [x, z, w, y] of [[-6, -17.95, 1.2, 1.3], [0, -17.95, 1.2, 1.3], [-6, -17.95, 1.2, 3.9], [-2, -17.95, 1.0, 3.9], [1.8, -17.95, 1.0, 3.9], [10, -18.95, 1.4, 1.4], [14, -18.95, 1.0, 3.8]]) k.det.box('glass', N ? 0x1a2030 : 0x5a6a7a, w, 1.1, 0.02, { x, y, z, b: 0, glow: N && (x === -2 || x === 14) ? 1.2 : 0 });
  for (const [x, z, w] of [[-17.95, -5, 1.2], [-17.95, 0, 1.2], [17.95, -9, 1.2], [17.95, -4, 1.4]]) k.det.box('glass', N ? 0x1a2030 : 0x5a6a7a, 0.02, 1.1, w, { x, y: 1.4, z, b: 0, glow: N && z === 0 ? 1.1 : 0 });
  const trees = [[-14, -13.5, 1.1, 'b'], [-6, -14, 1.2, 'b'], [4, -14.5, 1.0, 'c'], [12.5, -13.5, 1.2, 'b'], [14.5, -6, 1.0, 'b'], [13.5, 3, 1.15, 'b'], [14.5, 9.5, 0.95, 'c'], [-14, -3, 1.0, 'c'], [-14.5, 5, 1.2, 'b'], [-21, -16, 1.3, 'b'], [20, -18, 1.3, 'b'], [-3, -31, 1.4, 'b'], [9, -31, 1.3, 'c'], [24, 6, 1.3, 'b'], [-24, 12, 1.2, 'c'], [-12.5, -9, 0.9, 'c']];
  for (const [x, z, s, t] of trees) t === 'b' ? broadleaf(k, x, z, s, { lo: true, solid: false, shade: true, leaf: [0.56, 0.68, 0.38] }) : conifer(k, x, z, s, { lo: true, solid: false, shade: true });
  for (let i = 0; i < 26; i++) { const a = R(0, TAU), d = R(13, 22), x = Math.cos(a) * d, z = Math.sin(a) * d; if (z > 6 && x < 9 && x > -18) continue; shrub(k, x, z, R(1.4, 2.4), [0.46, 0.58, 0.34]); }

  // ------------------------------------------------ marks
  k.decal('mud', -2.2, 0.215, 4.05, 'floor', 1.2, 0.5, 0, 0.5);
  k.decal('grime', -2.5, DY + 0.001, 5.6, 'floor', 4, 2.4, 0.1, 0.35);
  k.decal('scorch', -5.6, DY + 0.001, 6.4, 'floor', 1.1, 0.8, 0.2, 0.6);
  k.decal('water', 2.6, 0.012, 5.2, 'floor', 1.4, 1.0, 1.2, 0.35);
  k.decal('mould', -10.95, 0.4, -6, '+x', 2.0, 0.6, 0, 0.5); k.decal('damp', 10.95, 0.35, -8, '-x', 2.4, 0.6, 0, 0.5);

  k.finish();
  glassList.make();
  // fireflies over the lawn and the beds
  if (N) {
    const spots = []; for (let i = 0; i < 34; i++) spots.push([R(-9.5, 9.5), R(0.4, 1.8), R(-9.8, 3.4)]);
    for (let i = 0; i < 8; i++) spots.push([R(-10.3, -9.0), R(0.4, 1.2), R(-9.6, 5.0)]);
    FLIES = motes(k, spots, { col: [0.75, 1.0, 0.3], size: 0.075 });
  } else FLIES = null;
}
let FLIES = null;

export default {
  key: 'backyard', name: 'Backyard',
  blurb: 'A sunny back garden. Deck and barbecue, trampoline, the shed, and the back door open.',
  half: H, ceil: 8,
  bg: 0x8ec9f0, fog: [0xc8deee, 30, 115],
  hemi: [0xffffff, 0x7fa860, 2.1], sun: [0xfff3d0, 1.7],
  amb: 'birds',
  playerStart: [0.5, 2.6, 0],
  dummySpots: [[0.8, -3.6], [2.6, -4.4], [-1.0, -4.8], [4.2, -2.4], [-2.6, -3.0], [3.8, -6.0], [0.2, -6.6]],
  survivalSpots: [[-8.8, -9.0], [0.2, -9.6], [9.6, -4.2], [9.4, 2.2], [-9.0, -3.2], [-3.0, -9.3], [8.3, 8.4], [-6.0, 9.3], [2.2, 8.6], [8.3, -8.4], [-9.4, 6.6], [6.5, -1.0]],
  shot: { pos: [-3.6, 2.15, 6.6], look: [4.5, 0.9, -9.5] },
  build(k) { buildYard(k, this, false); },
  frame(t) { FLIES?.(t); },
};
