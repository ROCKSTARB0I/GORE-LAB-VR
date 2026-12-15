// The Construction Yard, remastered: a building site behind a chain-link fence. Gravel churned
// into ruts and puddles; the concrete frame of a building going up, with a stair to its first
// floor and scaffolding along the front; shipping containers stacked two high, one standing open
// as the tool store; a tower crane over everything; an excavator parked by the sand heaps, a
// cement mixer, a skip full of rubble, concrete pipes, pallets of blocks, rebar, the site office
// cabin (desk, plans, kettle) and the portaloo; floodlight towers at the corners. Daytime, hazy.
// 32 x 32 m; all built here with the map kit.
import { PI, TAU, HP, arr, tintMul, inR, revolve, ground, patch, shrub, tuft, rock, broadleaf, conifer, owall, frame, flatRoof, doorLeaf, surf, skyLamp, sky, chainLink, signs, panes, farBlock } from './og_b.js?v=64';
import { noise2 } from '../props.js?v=64';

const H = 16;
const FRAME = [-14.5, -14.5, -5, -6], SLAB = 3.44, OFFICE = [-14.6, 3.6, -9.6, 6.8], OPEN = [12.9, -4.6, 15.34, 1.46];
const TOOLS = ['hammer', 'wrench', 'adjwrench', 'crowbar', 'tapemeasure', 'handsaw', 'mallet', 'level', 'utilityknife', 'clamp'];
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', HEAVY = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';

export function buildYard(k, def) {
  const R = (a, b) => k.rand(a, b), nz = noise2(57);
  k.amb = [0xc8d8f0, 0.5]; k.itemRef = 1.0;
  for (const [x, z] of [...def.dummySpots, ...def.survivalSpots, def.playerStart]) k.reserve(x, z, 0.55);
  k.taken.push({ x0: 0.5, x1: 2.3, z0: 1.4, z1: 6.6, y0: 0, y1: 3, it: null });   // the weapons table
  const S = signs(k, 1024), fence = chainLink(k, { h: 2.2, post: 3.4, feet: true }), glassList = panes(k, { col: 0xb8ccd8, opacity: 0.3 });

  // ------------------------------------------------ sun and sky
  const sun = skyLamp(k, 0.55, 0.86, 0xfff0d8, 0.8);
  sky(k, 'day', sun, { seed: 71, cover: 0.55, fog: [176, 194, 208] });

  // ------------------------------------------------ ground: gravel with ruts, mud, puddles
  ground(k, -H, -H, H, H, 1, (x, z) => inR(FRAME, x, z) ? null : ['gravel', [0.86, 0.82, 0.76]]);
  for (let i = 0; i < 16; i++) { const x = R(-14, 14), z = R(-14, 14); if (inR(FRAME, x, z, 2)) continue; patch(k, 'dirt', x, z, R(1.2, 2.8), [0.66, 0.6, 0.52], 0.005, { j0: 0.7, j1: 1.2, sx: R(0.7, 1.4) }); }
  ground(k, -48, -48, 48, 48, 3, (x, z) => Math.abs(x) < H && Math.abs(z) < H ? null : Math.abs(z - 22) < 3 ? ['asphalt', [0.72, 0.7, 0.68]] : ['grass', [0.7, 0.72, 0.52]]);
  // tyre ruts from the gate to the containers and round the frame
  const rut = (pts) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.ceil(L / 2.2);
    for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; for (const s of [-0.9, 0.9]) k.decal('mud', x - Math.sin(ang) * s, 0, z + Math.cos(ang) * s, 'floor', L / n + 0.4, 0.55, -ang, 0.8); } } };
  rut([[6, 15.5], [6.5, 6], [8.5, -2], [11.5, -7.5]]); rut([[-2, 15.5], [-3, 8], [-4.5, -3], [-8, -4.8]]);
  for (let i = 0; i < 10; i++) k.decal('mud', R(-14, 14), 0, R(-14, 14), 'floor', R(1.5, 3.5), R(1, 2.5), R(0, TAU), R(0.5, 0.9));
  const puddle = (x, z, r) => { for (let i = 0; i < 3; i++) k.det.sphere('glass', 0x6a7a80, r * R(0.55, 0.9), { x: x + R(-r, r) * 0.4, y: 0.0, z: z + R(-r, r) * 0.4, sx: R(0.8, 1.6), sy: 0.012, sz: R(0.8, 1.3), ry: R(0, TAU), ws: 14, hs: 3 }); k.decal('mud', x, 0, z, 'floor', r * 3.2, r * 2.6, R(0, TAU), 0.8); };
  puddle(7.2, 3.5, 1.0); puddle(-4.2, 6.5, 0.8); puddle(9.5, -6.6, 1.2); puddle(-3.6, -3.4, 0.7); puddle(-1.5, 12.8, 0.9);
  for (let i = 0; i < 50; i++) { const x = R(-15.6, 15.6), z = R(-15.6, 15.6); if (Math.abs(x) < 14.8 && Math.abs(z) < 14.8) continue; tuft(k, x, z, R(1, 2), [0.7, 0.72, 0.46]); }
  for (let i = 0; i < 40; i++) rock(k, R(-15, 15), R(-15, 15), R(0.05, 0.14), false, [0x8a8680, 0x9a948a, 0x7a766e][i % 3]);

  // ------------------------------------------------ the perimeter fence (scrim on the street side), the gate, a sign
  fence.run(-H + 0.1, -H + 0.1, H - 0.1, -H + 0.1); fence.run(-H + 0.1, -H + 0.1, -H + 0.1, H - 0.1); fence.run(H - 0.1, -H + 0.1, H - 0.1, H - 0.1);
  fence.run(-H + 0.1, H - 0.1, 1.2, H - 0.1); fence.run(7.6, H - 0.1, H - 0.1, H - 0.1);
  for (const [x, a] of [[1.2, -0.5], [7.6, PI + 0.6]]) { const ex = x + Math.cos(a) * 3.1, ez = H - 0.1 - Math.sin(a) * 3.1; fence.run(x, H - 0.1, ex, ez, 2.0, { collide: false }); k.solid(Math.min(x, ex) - 0.05, 0, Math.min(H - 0.1, ez) - 0.05, Math.max(x, ex) + 0.05, 2.0, Math.max(H - 0.1, ez) + 0.05); }
  S.cell('site', 512, 340, (g, W, Hh) => {
    g.fillStyle = '#f0ece0'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#1a5aa8'; g.fillRect(0, 0, W, 90);
    g.font = `bold 50px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('SITE  SAFETY', W / 2, 48);
    g.fillStyle = '#1a1a1a'; g.font = `bold 30px ${SANS}`; ['HARD HATS MUST BE WORN', 'NO UNAUTHORISED ENTRY', 'ALL VISITORS REPORT', 'TO THE SITE OFFICE'].forEach((s, i) => g.fillText(s, W / 2, 130 + i * 52));
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(R(0, W), R(0, Hh), R(2, 10), 0, TAU); g.fill(); } g.globalCompositeOperation = 'source-over';
  });
  k.det.box('paint', 0xe8e4dc, 1.8, 1.2, 0.03, { x: -3.2, y: 1.3, z: H - 0.16, b: 0 }); S.put('site', -3.2, 1.3, H - 0.18, [0, -1], 1.76, 1.16);

  // ------------------------------------------------ the concrete frame: ground slab, columns, first-floor slab, a stair, scaffolding
  { const [x0, z0, x1, z1] = FRAME, ct = [0.86, 0.84, 0.8];
    k.box(x0, 0, z0, x1, 0.2, z1, 'concrete', { faces: 'xXYzZ', tint: ct, step: 1.2 });
    const cols = []; for (let x = x0 + 0.25; x <= x1 - 0.2; x += (x1 - x0 - 0.5) / 3) for (let z = z0 + 0.25; z <= z1 - 0.2; z += (z1 - z0 - 0.5) / 2) cols.push([x, z]);
    for (const [x, z] of cols) { if (x > -6.4 && z > -9.7) continue;   // (none in the stairwell)
      k.box(x - 0.2, 0.2, z - 0.2, x + 0.2, SLAB, z + 0.2, 'concrete', { tint: ct });
      for (const [dx, dz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) k.det.cyl('rust', 0x6a4a3a, 0.012, R(0.6, 1.2), { x: x + dx, y: SLAB + 0.2, z: z + dz, seg: 4 }); }
    // first floor slab with a stair hole at the east end
    const sx0 = -6.15, sx1 = -5.0, sz0 = -9.6;
    k.box(x0, SLAB, z0, sx0, SLAB + 0.2, z1, 'concrete', { tint: ct, step: 1.2 });
    k.box(sx0, SLAB, z0, x1, SLAB + 0.2, sz0, 'concrete', { tint: ct, step: 1.2 });
    for (let x = x0 + 0.1; x < x1; x += 0.35) k.det.cyl('rust', 0x6a4a3a, 0.008, R(0.2, 0.5), { x, y: SLAB + 0.2, z: z1 - 0.06, rx: R(-0.4, 0.2), seg: 3 });
    // the stair: twelve 0.287 m steps from the front edge up through the hole
    for (let i = 1; i <= 12; i++) { const za = -6.3 - 0.26 * (i - 1); k.box(sx0 + 0.05, 0.2, za - 0.26, sx1, 0.2 + 0.287 * i, za, 'concrete', { tint: tintMul(ct, 0.95), faces: 'xXYz' }); }
    k.box(sx0 + 0.05, 0.2, -6.3, sx1, 0.2 + 0.287, -6.0, 'concrete', { tint: tintMul(ct, 0.95), faces: 'xXYz' });
    for (let i = 0; i < 6; i++) k.det.box('steel', 0x8a8a84, 0.04, 1.0, 0.04, { x: sx0 + 0.07, y: 0.2 + 0.287 * (i * 2 + 1) + 0.5, z: -6.3 - 0.26 * i * 2 - 0.13, b: 0 });
    k.det.tube('steel', 0x9a9a92, [[sx0 + 0.07, 1.5, -6.2], [sx0 + 0.07, SLAB + 1.1, -9.4]], 0.02, { seg: 5, n: 2 });
    // part-built blockwork on the ground floor
    for (const [a, b2, c, d, h] of [[x0 + 0.05, z0 + 0.05, x0 + 0.25, z1 - 2.5, 2.2], [x0 + 0.3, z0 + 0.05, -9.0, z0 + 0.25, 1.6], [-11.6, -10.4, -11.4, -6.6, 1.0]]) k.box(a, 0.2, b2, c, 0.2 + h, d, 'block', { tint: [0.9, 0.88, 0.84] });
    k.decal('grime', (x0 + x1) / 2, 0.2, (z0 + z1) / 2, 'floor', 9, 8, 0, 0.6); k.decal('water', -9, 0.2, -11, 'floor', 2.4, 1.6, 0.4, 0.6);
    // edge protection along the back and west edges of the upper floor (the fence is just below)
    { const y = SLAB + 0.2, E = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2);
        for (let i = 0; i <= n; i++) k.det.box('steel', 0x6a6a64, 0.05, 1.15, 0.05, { x: ax + (bx - ax) * i / n, y: y + 0.575, z: az + (bz - az) * i / n, b: 0 });
        for (const [hh, col] of [[1.1, 0xe8b820], [0.55, 0xe8b820], [0.08, 0xd84a2a]]) k.det.box('paint', col, ax === bx ? 0.04 : L, hh === 0.08 ? 0.15 : 0.05, ax === bx ? L : 0.04, { x: (ax + bx) / 2, y: y + hh, z: (az + bz) / 2, b: 0 });
        k.solid(Math.min(ax, bx) - 0.05, y, Math.min(az, bz) - 0.05, Math.max(ax, bx) + 0.05, y + 1.15, Math.max(az, bz) + 0.05, { shadow: false }); };
      E(x0 + 0.08, z0 + 0.08, x1 - 0.08, z0 + 0.08); E(x0 + 0.08, z0 + 0.08, x0 + 0.08, z1 - 0.08); }
    // things on the upper floor: a pallet of blocks, a barrow, cones round the edge
    k.place('pallet', -12.5, SLAB + 0.2, -12.2, 0.2); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 2; l++) k.det.box('concrete', 0xa8a49c, 0.44, 0.215, 0.215, { x: -12.5 + (i - 1) * 0.45 + j * 0.0, y: SLAB + 0.2 + 0.144 + 0.11 + l * 0.22, z: -12.2 + (j - 0.5) * 0.22, ry: 0.2, b: 0.004 });
    k.solid(-13.2, SLAB + 0.2, -12.8, -11.8, SLAB + 0.8, -11.6);
    k.scatter(-14, -13.8, -7, -7.2, { cone: 2, bucket: 1, boxM: 1, sledge: 1, level: 1 }, 6, { y: SLAB + 0.2, pad: 0.3 });
    k.scatter(-14, -13.8, -7, -7.2, { bucket: 1, cone: 1, paintcan: 1, ducttape: 1 }, 4, { y: 0.2, pad: 0.3 });
    // scaffolding along the front, with a boarded deck and toe boards
    for (const x of [-13.4, -11.3, -9.2]) k.place('scaffold', x, 0, z1, 0, { back: true });
    // a banner on the scaffold
    S.cell('banner', 512, 128, (g, W, Hh) => { g.fillStyle = '#1a5aa8'; g.fillRect(0, 0, W, Hh); g.font = `bold 36px ${HEAVY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('PHASE 2 · 24 APARTMENTS', W / 2, 46); g.font = `bold 26px ${SANS}`; g.fillStyle = '#e8c840'; g.fillText('COMPLETION SPRING', W / 2, 98); });
    S.put('banner', -11.3, 2.6, z1 + 0.95, [0, 1], 5.6, 1.4); }

  // ------------------------------------------------ the tower crane
  { const x = -1.5, z = -13.2, top = 22, m = 0.8;
    k.box(x - 1.6, 0, z - 1.6, x + 1.6, 0.9, z + 1.6, 'concrete', { tint: [0.84, 0.82, 0.78] });
    const Y = 0xe8b820, leg = [[-m, -m], [m, -m], [m, m], [-m, m]];
    for (const [dx, dz] of leg) k.det.tube('paint', Y, [[x + dx, 0.9, z + dz], [x + dx, top, z + dz]], 0.06, { seg: 5, n: 2 });
    for (let y = 0.9; y < top - 1; y += 1.6) for (let s = 0; s < 4; s++) { const a = leg[s], b2 = leg[(s + 1) % 4]; k.det.tube('paint', Y, [[x + a[0], y, z + a[1]], [x + b2[0], y + 1.6, z + b2[1]]], 0.025, { seg: 3, n: 2 }); k.det.tube('paint', Y, [[x + a[0], y, z + a[1]], [x + b2[0], y, z + b2[1]]], 0.025, { seg: 3, n: 2 }); }
    k.solid(x - m - 0.1, 0.9, z - m - 0.1, x + m + 0.1, 8, z + m + 0.1);
    // slewing unit, cab, jib out over the yard, counter-jib with its weights
    k.det.box('paint', Y, 2.0, 0.8, 2.0, { x, y: top + 0.4, z, b: 0.02 });
    k.det.box('paint', 0xe8e4dc, 1.3, 1.6, 1.4, { x: x + 1.4, y: top + 1.2, z: z + 0.2, b: 0.06 }); k.det.box('glass', 0x2a3a48, 1.32, 0.8, 1.42, { x: x + 1.4, y: top + 1.5, z: z + 0.2, b: 0.04 });
    const J = (ax, bx, y0, y1, w) => { for (const s of [-w, w]) k.det.tube('paint', Y, [[x + ax, top + y0, z + s], [x + bx, top + y0, z + s]], 0.05, { seg: 4, n: 2 }); k.det.tube('paint', Y, [[x + ax, top + y1, z], [x + bx, top + y1, z]], 0.05, { seg: 4, n: 2 });
      const n = Math.round(Math.abs(bx - ax) / 1.4); for (let i = 0; i < n; i++) { const p = ax + (bx - ax) * i / n, q = ax + (bx - ax) * (i + 1) / n; for (const s of [-w, w]) k.det.tube('paint', Y, [[x + p, top + y0, z + s], [x + q, top + y1, z]], 0.02, { seg: 3, n: 2 }); } };
    J(0, 28, 0.9, 2.2, 0.6); J(0, -10, 0.9, 1.9, 0.7);
    k.det.tube('paint', Y, [[x, top + 0.8, z], [x, top + 6, z]], 0.08, { seg: 5, n: 2 });
    for (const [bx] of [[26], [-9]]) k.det.tube('steel', 0x3a3a3a, [[x, top + 6, z], [x + bx, top + 2.2, z]], 0.02, { seg: 3, n: 2 });
    for (let i = 0; i < 3; i++) k.det.box('concrete', 0xa8a49c, 0.8, 1.6, 1.6, { x: x - 7.5 - i * 0.85, y: top + 0.6, z, b: 0.01 });
    // the hook hanging over the open ground, a pallet of pipes slung on it
    const hx = x + 14, hz = z;
    k.det.box('paint', Y, 0.7, 0.4, 0.9, { x: hx, y: top + 0.6, z: hz, b: 0.02 });
    for (const s of [-0.12, 0.12]) k.det.tube('steel', 0x2a2a2a, [[hx + s, top + 0.5, hz], [hx + s, 7.2, hz]], 0.008, { seg: 3, n: 2 });
    k.det.box('paint', 0xc83a22, 0.35, 0.45, 0.25, { x: hx, y: 7.0, z: hz, b: 0.02 }); k.det.torus('steel', 0x3a3a3a, 0.14, 0.03, { x: hx, y: 6.6, z: hz, ts: 10, rs: 4 }); }

  // ------------------------------------------------ containers: stacked two high, one open as the tool store
  const can = (x0, z0, x1, z1, y, col, doorEnd) => {
    k.box(x0, y, z0, x1, y + 2.59, z1, 'corrugated', { tint: col, step: 1.2 });
    const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dark = tintMul(col, 0.7).map(v => Math.round(Math.min(1, v) * 255));
    const hex = (dark[0] << 16) | (dark[1] << 8) | dark[2];
    if (doorEnd) { const [dx, dz] = doorEnd, ex = ax ? (dx > 0 ? x1 : x0) + dx * 0.02 : cx, ez = ax ? cz : (dz > 0 ? z1 : z0) + dz * 0.02;
      for (const s of [-0.55, -0.2, 0.2, 0.55]) k.det.cyl('steel', 0x8a8a84, 0.02, 2.4, { x: ax ? ex : ex + s, y: y + 0.08, z: ax ? ez + s : ez, seg: 5 });
      k.det.box('paint', hex, ax ? 0.02 : 2.3, 2.4, ax ? 2.3 : 0.02, { x: ex, y: y + 1.3, z: ez, b: 0 }); }
    for (const yy of [y + 0.08, y + 2.51]) k.det.box('paint', hex, ax ? x1 - x0 + 0.02 : 2.46, 0.16, ax ? 2.46 : z1 - z0 + 0.02, { x: cx, y: yy, z: cz, b: 0.004 });
  };
  can(10.3, -15.6, 12.74, -9.54, 0, [0.55, 0.65, 0.85], [0, 1]); can(12.9, -15.6, 15.34, -9.54, 0, [0.95, 0.5, 0.36], [0, 1]);
  can(10.4, -15.0, 12.84, -8.94, 2.59, [0.5, 0.75, 0.55], [0, 1]);
  can(13.0, 3.2, 15.44, 9.26, 0, [0.92, 0.9, 0.86], [0, -1]);
  S.cell('stencil', 256, 64, (g, W, Hh) => { g.clearRect(0, 0, W, Hh); g.font = `bold 40px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(240,240,232,.85)'; g.fillText('MSKU 482 913', W / 2, Hh / 2); });
  S.put('stencil', 11.52, 2.0, -9.5, [0, 1], 1.5, 0.38); S.put('stencil', 14.12, 2.0, -9.5, [0, 1], 1.5, 0.38); S.put('stencil', 11.62, 4.6, -8.9, [0, 1], 1.5, 0.38);
  // the open one: floor, walls, roof, doors swung wide; shelving, the bench, power tools, a generator
  { const [x0, z0, x1, z1] = OPEN, col = [0.36, 0.58, 0.42], y = 0;
    k.box(x0, 0, z0, x1, 0.14, z1, 'plywood', { tint: [0.7, 0.62, 0.52], faces: 'xXYzZ' });
    k.box(x0, 0.14, z0, x0 + 0.06, 2.59, z1, 'corrugated', { tint: col }); k.box(x1 - 0.06, 0.14, z0, x1, 2.59, z1, 'corrugated', { tint: col });
    k.box(x0, 0.14, z0, x1, 2.59, z0 + 0.06, 'corrugated', { tint: col }); k.box(x0, 2.53, z0, x1, 2.59, z1, 'corrugated', { tint: col });
    for (const s of [-1, 1]) { const hx = s < 0 ? x0 : x1, a = s < 0 ? -2.3 : -0.85; k.det.box('corrugated', 0x5a8a64, 1.2, 2.4, 0.05, { x: hx + Math.cos(a) * 0.6 * s, y: 1.3, z: z1 + Math.sin(-a) * 0.6, ry: s < 0 ? a + PI : a, b: 0 }); }
    k.det.box('paint', 0x3a5a44, 2.46, 0.16, 0.06, { x: (x0 + x1) / 2, y: 2.51, z: z1, b: 0 });
    const wb = k.place('workbench', (x0 + x1) / 2, 0.14, z0 + 0.06, 0, { back: true });
    k.fillShelf(wb, [...TOOLS, 'drill', 'grinder', 'circsaw', 'jigsaw', 'battery', 'nailgun'], 0.8, { levels: [0] });
    k.fillShelf(wb, { toolbox: 1, paintcan: 2, bucket: 1, cordreel: 1 }, 0.9, { levels: [1] });
    k.fillShelf(k.place('metalshelf', x1 - 0.06, 0.14, -1.6, -HP, { back: true }), { boxS: 2, boxM: 1, spraycan: 3, ducttape: 2, paintquart: 2, rope: 1, battery: 2, charger: 1 }, 0.6);
    k.fillShelf(k.place('metalshelf', x0 + 0.06, 0.14, -2.2, HP, { back: true }), { paintcan: 3, motoroil: 2, gascan: 1, worklight: 1, extinguisher: 1, bucket: 1 }, 0.6);
    // the generator
    const gx = x0 - 0.9, gz = 2.6; k.det.box('paint', 0xd8a020, 0.9, 0.6, 0.55, { x: gx, y: 0.35, z: gz, b: 0.03 }); k.det.box('iron', 0x2a2a2a, 0.96, 0.06, 0.6, { x: gx, y: 0.03, z: gz, b: 0 });
    for (const s of [-0.42, 0.42]) k.det.tube('iron', 0x2a2a2a, [[gx + s, 0.03, gz - 0.28], [gx + s, 0.75, gz - 0.28], [gx + s, 0.75, gz + 0.28], [gx + s, 0.03, gz + 0.28]], 0.015, { seg: 4, n: 4 });
    k.solid(gx - 0.5, 0, gz - 0.3, gx + 0.5, 0.8, gz + 0.3);
    k.det.tube('rubber', 0xd8601a, [[gx + 0.45, 0.4, gz], [gx + 0.9, 0.01, gz - 0.4], [x0 + 0.3, 0.15, 1.2], [x0 + 0.6, 0.15, -0.5], [(x0 + x1) / 2, 0.15, z0 + 0.8]], 0.012, { seg: 4, n: 18 });
    k.scatter(x0 + 0.4, z0 + 1.2, x1 - 0.4, z1 - 0.5, { sledge: 1, shopvac: 1, cordreel: 1, recipsaw: 1, boxM: 1 }, 3, { y: 0.14, pad: 0.15 });
    k.bulb((x0 + x1) / 2, -1.6, { top: 2.53, y: 2.2, power: 0.9, radius: 5 });
    k.decal('oil', (x0 + x1) / 2, 0.14, -0.8, 'floor', 1.4, 1, 0.2, 0.6); }

  // ------------------------------------------------ the site office cabin
  { const [x0, z0, x1, z1] = OFFICE, h = 2.9, fy = 0.3, DOOR = { p: 5.2, w: 0.95, y0: 0, y1: 2.35 }, WIN = { p: -12.0, w: 1.4, y0: 1.2, y1: 2.2 }, WIN2 = { p: 3.95 + 0.9, w: 0.9, y0: 1.2, y1: 2.2 };
    k.box(x0, 0, z0, x1, fy, z1, 'metal', { tint: [0.6, 0.6, 0.58], faces: 'xXYzZ' }); k.floor(x0, z0, x1, z1, 'linoleum', { y: fy + 0.002, tint: [0.78, 0.82, 0.86] });
    const ot = [0.82, 0.86, 0.9];
    const F = owall(k, x1, z0, x1, z1, h, 'corrugated', 'paneling', { t: 0.1, tintA: ot, tintB: [0.92, 0.88, 0.8], opens: [DOOR, { p: 3.95 + 0.6, w: 0.7, y0: 1.2, y1: 2.2 }], swapB: true });
    owall(k, x0, z0, x0, z1, h, 'paneling', 'corrugated', { t: 0.1, tintB: ot, tintA: [0.92, 0.88, 0.8], swapA: true });
    const Sw = owall(k, x0 - 0.05, z0, x1 + 0.05, z0, h, 'paneling', 'corrugated', { t: 0.1, tintB: ot, tintA: [0.92, 0.88, 0.8], swapA: true, opens: [WIN] });
    owall(k, x0 - 0.05, z1, x1 + 0.05, z1, h, 'corrugated', 'paneling', { t: 0.1, tintA: ot, tintB: [0.92, 0.88, 0.8], swapB: true, opens: [{ p: -12.4, w: 1.6, y0: 1.2, y1: 2.2 }] });
    flatRoof(k, x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, h, { th: 0.12, mat: 'metal', tint: [0.7, 0.7, 0.68] });
    k.ceiling(x0, z0, x1, z1, 'drywall', { y: h - 0.02 });
    frame(k, F, DOOR, 0xd8d8d0, 'paint', 0.06); frame(k, Sw, WIN, 0xd8d8d0, 'paint', 0.05);
    doorLeaf(k, x1 + 0.03, DOOR.p + 0.47, HP + 1.9, 0.94, 2.16, 0xd8d8d0, 'paint', { base: HP, side: -1, y: 0.16 });
    for (const [gx, gy, gz, n, w] of [[-12.0, 1.7, z0, [0, -1], 1.36], [-12.4, 1.7, z1, [0, 1], 1.56], [x1, 1.7, 4.55, [1, 0], 0.66]]) { glassList.add(gx, gy, gz, n, w, 0.96); if (n[0]) k.solid(gx - 0.03, 1.2, gz - w / 2, gx + 0.03, 2.2, gz + w / 2); else k.solid(gx - w / 2, 1.2, gz - 0.03, gx + w / 2, 2.2, gz + 0.03); }
    // steps up to the door
    k.box(x1 + 0.05, 0, DOOR.p - 0.6, x1 + 0.6, 0.15, DOOR.p + 0.6, 'metal', { tint: [0.5, 0.5, 0.48], faces: 'xXYzZ' });
    // inside: desk with plans and a lamp, chairs, filing cabinet, the kettle corner, a hard hat rack
    { const t = k.place('table', -12.8, fy, 5.6, 0, { tint: 0.9 }); k.fillShelf(t, { mug: 1, book: 1, magazine: 1, radio: 1 }, 0.6); }
    k.det.box('paper', 0xe8eef4, 0.9, 0.004, 0.6, { x: -13.0, y: fy + 0.765, z: 5.5, ry: 0.15, b: 0 }); k.det.box('paper', 0xd8e4f0, 0.7, 0.004, 0.5, { x: -12.5, y: fy + 0.767, z: 5.8, ry: -0.3, b: 0 });
    for (const [x, z, r] of [[-12.8, 4.9, 0.2], [-11.4, 6.1, -2]]) k.place('chair', x, fy, z, r);
    k.place('filecab', -14.5, fy, 4.4, HP, { back: true }); k.place('filecab', -14.5, fy, 4.9, HP, { back: true, tint: 0.85 });
    { const c = k.place('cardtable', -10.3, fy, 3.95 + 0.5, 0); k.fillShelf(c, { kettle: 1, mug: 2, jar: 1 }, 0.8); }
    for (let i = 0; i < 3; i++) k.det.sphere('plastic', [0xf0f0f0, 0xe8c820, 0xf0f0f0][i], 0.15, { x: -14.48, y: fy + 1.75, z: 5.8 + i * 0.35, sy: 0.7, sz: 1.1, ws: 10, hs: 6 });
    S.cell('plan', 256, 192, (g, W, Hh) => { g.fillStyle = '#e8eef4'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#2a4a8a'; g.lineWidth = 2; g.strokeRect(10, 10, W - 20, Hh - 20); for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(10 + i * 36, 10); g.lineTo(10 + i * 36, Hh - 10); g.stroke(); } g.beginPath(); g.moveTo(10, 96); g.lineTo(W - 10, 96); g.stroke(); g.font = `bold 16px ${SANS}`; g.fillStyle = '#2a4a8a'; g.fillText('LEVEL 1 — GRID A–F', 20, Hh - 18); });
    S.put('plan', -14.53, fy + 1.6, 4.6, [1, 0], 1.0, 0.75);
    k.lamp(-12, fy + 2.2, 5.2, 0xeef4ff, 0.6, 6); }
  // the portaloo
  { const x = -14.6, z = 12.8;
    k.det.box('plastic', 0x2a62b0, 1.12, 2.2, 1.12, { x, y: 1.1, z, b: 0.03 }); k.det.box('plastic', 0x2a62b0, 1.2, 0.12, 1.2, { x, y: 2.26, z, b: 0.05 }); k.det.box('plastic', 0x3a72c0, 0.04, 1.9, 0.86, { x: x + 0.57, y: 1.05, z, b: 0.01 });
    k.det.box('plastic', 0xd83a2a, 0.02, 0.06, 0.12, { x: x + 0.6, y: 1.2, z: z - 0.3, b: 0 }); k.solid(x - 0.56, 0, z - 0.56, x + 0.56, 2.3, z + 0.56); }

  // ------------------------------------------------ plant: the excavator, the cement mixer, the skip
  { const x = 10.2, z = 11.2, ry = -0.35, c = Math.cos(ry), s = Math.sin(ry), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], Y = 0xe0a020;
    for (const side of [-1, 1]) { const [px, pz] = P(side * 1.05, 0); k.det.box('rubber', 0x222220, 0.6, 0.8, 3.7, { x: px, y: 0.4, z: pz, ry, b: 0.25 }); k.det.box('steel', 0x4a4a46, 0.5, 0.4, 3.0, { x: px, y: 0.42, z: pz, ry, b: 0.05 }); }
    k.det.box('paint', 0x2a2a28, 1.6, 0.3, 1.6, { x, y: 0.95, z, ry, b: 0.05 });
    const [bx, bz] = P(0, 0.3); k.det.box('paint', Y, 2.4, 1.2, 2.7, { x: bx, y: 1.7, z: bz, ry, b: 0.12 });
    const [ox, oz] = P(0, 1.55); k.det.box('paint', 0x3a3a36, 2.2, 0.9, 0.5, { x: ox, y: 1.6, z: oz, ry, b: 0.1 });   // counterweight
    const [cbx, cbz] = P(-0.6, -0.9); k.det.box('paint', Y, 1.0, 1.5, 1.1, { x: cbx, y: 3.0, z: cbz, ry, b: 0.06 }); k.det.box('glass', 0x2a3a40, 1.02, 0.9, 1.12, { x: cbx, y: 3.15, z: cbz, ry, b: 0.05 });
    const [b0x, b0z] = P(0.45, -1.2), [b1x, b1z] = P(0.45, -3.6), [b2x, b2z] = P(0.45, -4.8);
    k.det.tube('paint', Y, [[b0x, 2.0, b0z], [(b0x + b1x) / 2, 4.2, (b0z + b1z) / 2], [b1x, 3.6, b1z]], 0.2, { seg: 6, n: 6 });
    k.det.tube('paint', Y, [[b1x, 3.6, b1z], [b2x, 1.4, b2z]], 0.14, { seg: 6, n: 3 });
    k.det.tube('steel', 0xb8b8b0, [[b0x + 0.2, 2.3, b0z], [b1x + 0.2, 3.3, b1z]], 0.05, { seg: 5, n: 2 });
    k.det.box('steel', 0x5a5a54, 0.9, 0.6, 0.7, { x: b2x, y: 0.55, z: b2z, ry, rx: 0.5, b: 0.06 });
    for (let i = 0; i < 4; i++) { const [tx, tz] = P(0.45 + (i - 1.5) * 0.2, -5.15); k.det.box('steel', 0x5a5a54, 0.06, 0.16, 0.12, { x: tx, y: 0.18, z: tz, ry, b: 0 }); }
    k.solid(x - 1.7, 0, z - 2.0, x + 1.7, 2.3, z + 2.0); const [sx2, sz2] = P(0.45, -4.6); k.solid(sx2 - 0.5, 0, sz2 - 0.45, sx2 + 0.5, 1.0, sz2 + 0.45);
    k.decal('mud', x, 0, z, 'floor', 4.5, 5.5, -ry, 0.8); }
  { const x = -4.0, z = 11.0, Y = 0xd84a2a;   // the cement mixer on its stand
    k.det.lathe('paint', Y, [[0, -0.5], [0.3, -0.45], [0.42, -0.1], [0.42, 0.1], [0.3, 0.38], [0.2, 0.5], [0, 0.5]], { seg: 14, x, y: 0.95, z, rx: 0.6 });
    k.det.box('paint', 0x3a3a38, 0.1, 0.9, 0.1, { x: x - 0.35, y: 0.45, z: z + 0.1, b: 0 }); k.det.box('paint', 0x3a3a38, 0.1, 0.9, 0.1, { x: x + 0.35, y: 0.45, z: z + 0.1, b: 0 }); k.det.box('paint', 0x3a3a38, 0.9, 0.08, 0.1, { x, y: 0.5, z: z + 0.1, b: 0 });
    for (const s of [-1, 1]) k.det.cyl('rubber', 0x1a1a1a, 0.2, 0.08, { x: x + s * 0.45, y: 0.2, z: z - 0.25, rz: HP, c: true, seg: 10 });
    k.det.box('paint', 0x3a3a38, 0.06, 0.06, 1.2, { x, y: 0.4, z: z - 0.9, rx: -0.3, b: 0 });
    k.solid(x - 0.5, 0, z - 0.5, x + 0.5, 1.4, z + 0.6); k.decal('grime', x, 0, z + 0.4, 'floor', 1.6, 1.4, 0, 0.8);
    k.place('bucket', x + 0.8, 0, z + 0.2, 0); k.place('bucket', x + 1.0, 0, z - 0.5, 1.2); }
  // cement sacks on a pallet
  { k.place('pallet', -6.4, 0, 12.6, 0.1); for (let i = 0; i < 5; i++) k.det.box('canvas', 0xc8c0a8, 0.48, 0.12, 0.7, { x: -6.6 + (i % 2) * 0.5, y: 0.2 + Math.floor(i / 2) * 0.12, z: 12.6 + R(-0.05, 0.05), ry: 0.1 + R(-0.06, 0.06), b: 0.04 }); k.solid(-7.0, 0, 12.1, -5.8, 0.55, 13.1); }
  // the skip, full of rubble
  { const x = 6.4, z = -9.2, ry = 0.25, Y = 0xd8a020;
    k.det.ext('paint', Y, [[-1.0, 0], [1.0, 0], [1.6, 1.1], [-1.6, 1.1]], 1.7, { x, z, ry: ry + HP, bevel: 0.02 });
    k.det.box('paint', 0x8a6a20, 3.1, 0.06, 1.66, { x, y: 1.1, z, ry, b: 0 });
    for (let i = 0; i < 14; i++) k.det.box(k.rand() < 0.5 ? 'concrete' : 'stone', [0x9a948a, 0xa8705a, 0x8a8278, 0x7a6a58][i % 4], R(0.2, 0.6), R(0.1, 0.3), R(0.2, 0.5), { x: x + R(-1.2, 1.2), y: 1.05 + R(0, 0.25), z: z + R(-0.6, 0.6), rx: R(-0.5, 0.5), ry: R(0, TAU), rz: R(-0.5, 0.5), b: 0.01 });
    k.det.box('wood2', 0x8a7a5a, 2.0, 0.06, 0.12, { x: x - 0.2, y: 1.45, z: z + 0.2, rz: 0.35, ry: 0.4, b: 0 });
    k.solid(x - 1.6, 0, z - 0.95, x + 1.6, 1.15, z + 0.95); }

  // ------------------------------------------------ materials: concrete pipes, pallets of blocks, rebar, sand and gravel heaps, timber
  const pipe = (x, y, z, ry) => { k.det.cyl('concrete', 0xb0aca4, 0.62, 2.4, { x, y: y + 0.62, z, rz: HP, ry, seg: 14, open: true }); k.det.cyl('concrete', 0x8a8680, 0.5, 2.38, { x, y: y + 0.62, z, rz: HP, ry, seg: 14, open: true }); };
  pipe(4.4, 0, -12.6, 0); pipe(4.4, 0, -11.3, 0); pipe(4.4, 1.08, -11.95, 0);
  k.solid(3.2, 0, -13.25, 5.6, 2.3, -10.65);
  for (const [x, z, r] of [[-2.9, -7.2, 0.1], [-4.4, -7.6, -0.15], [-3.2, -5.4, 0.3]]) {
    k.place('pallet', x, 0, z, r); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 3; l++) k.det.box('concrete', 0xa8a49c, 0.44, 0.215, 0.215, { x: x + (i - 1) * 0.45 * Math.cos(r) + (j - 0.5) * 0.22 * Math.sin(r), y: 0.144 + 0.11 + l * 0.22, z: z - (i - 1) * 0.45 * Math.sin(r) + (j - 0.5) * 0.22 * Math.cos(r), ry: r, b: 0.004 });
    k.solid(x - 0.7, 0, z - 0.5, x + 0.7, 0.82, z + 0.5);
  }
  { for (const x of [-3.8, 0.6]) k.det.box('wood2', 0x8a7a5a, 0.1, 0.1, 0.8, { x, y: 0.05, z: -10.45, b: 0 });   // a bundle of rebar on bearers
    for (let i = 0; i < 26; i++) k.det.rod('rust', 0x6a4a3a, 0.011, 6, { x: -1.6, y: 0.12 + (i % 5) * 0.025, z: -10.45 + Math.floor(i / 5) * 0.03 + (i % 5) * 0.005 - 0.08 });
    k.solid(-4.6, 0, -10.65, 1.4, 0.25, -10.25); }
  for (const [x, z, r, h, tint, mat] of [[-10.5, 12.2, 2.4, 1.4, [0.98, 0.86, 0.64], 'dirt'], [-7.6, 14.2, 1.8, 1.0, [0.98, 0.86, 0.64], 'dirt'], [4.0, 13.6, 2.0, 1.2, [0.86, 0.84, 0.8], 'gravel']]) {
    revolve(k, mat, x, 0, z, [[r, 0], [r * 0.75, h * 0.55], [r * 0.35, h * 0.92], [0, h]], 12, tint, { jit: arr(k, 12, 0.82, 1.15), dro: arr(k, 12, 0, 0.15), rot: R(0, TAU), m: 1 });
    k.solid(x - r * 0.55, 0, z - r * 0.55, x + r * 0.55, h * 0.55, z + r * 0.55, { shadow: false });
  }
  k.place('sledge', -9.2, 0, 11.0, 0.7);
  // timber and scaffold boards on bearers
  for (let i = 0; i < 8; i++) k.det.box('wood2', [0xc0a070, 0xb89868, 0xc8a878][i % 3], 3.9, 0.05, 0.22, { x: 2.0, y: 0.12 + Math.floor(i / 4) * 0.05, z: 13.2 + (i % 4) * 0.24 - 0.36, ry: R(-0.02, 0.02), b: 0.003 });
  for (const x of [0.6, 3.4]) k.det.box('wood2', 0x7a6a50, 0.1, 0.1, 1.1, { x, y: 0.05, z: 13.2, b: 0 });
  k.solid(0, 0, 12.7, 4.0, 0.25, 13.7, { shadow: false });
  // a temporary fence panel run round the sand, with a gap
  fence.run(-12.6, 9.6, -8.4, 9.6, 2.0); fence.run(-6.2, 9.6, -5.6, 15.8, 2.0);
  // barriers, cones, wheelbarrow, odds and ends
  k.scatter(-3, -4.5, 9, 8.5, { cone: 3, barrier: 2, bucket: 1, tyre: 1, crate: 1, boxM: 1, sledge: 1 }, 9, { pad: 0.6 });
  k.scatter(5.5, -7, 12, 2.5, { cone: 2, pipe: 3, crate: 2, gascan: 1 }, 6, { pad: 0.4 });
  k.scatter(-14.5, -4.5, -7, 3, { barrier: 2, cone: 2, tyre: 1, boxM: 1, trashbag: 1, rope: 1 }, 7, { pad: 0.4 });
  k.place('trashcan', -9.0, 0, 3.2, 0); k.place('trashbag', -8.6, 0, 3.6, 0.5);
  { const x = 1.2, z = -6.6, ry = 0.9, c = Math.cos(ry), s = Math.sin(ry);   // the wheelbarrow
    k.det.lathe('paint', 0x2a6a3a, [[0, 0], [0.32, 0.02], [0.42, 0.28], [0.44, 0.3], [0, 0.3]], { seg: 12, x, y: 0.38, z, sx: 1.5, ry });
    k.det.cyl('rubber', 0x1a1a1a, 0.18, 0.08, { x: x + s * 0.65, y: 0.18, z: z + c * 0.65, rz: HP, ry, c: true, seg: 10 });
    for (const sd of [-0.22, 0.22]) k.det.box('steel', 0x6a6a64, 0.03, 0.03, 1.5, { x: x - c * sd - s * 0.15, y: 0.42, z: z + s * sd - c * 0.15, ry, rx: 0.08, b: 0 });
    k.solid(x - 0.5, 0, z - 0.5, x + 0.5, 0.7, z + 0.5); }

  // ------------------------------------------------ floodlight towers in the corners (off by day)
  const flood = (x, z, ry) => {
    k.det.box('paint', 0xd8d4c8, 1.4, 0.9, 2.2, { x, y: 0.75, z, ry, b: 0.05 }); for (const s of [-0.6, 0.6]) k.det.cyl('rubber', 0x1a1a1a, 0.25, 0.15, { x: x + Math.cos(ry) * s * 1.1, y: 0.25, z: z - Math.sin(ry) * s * 1.1, rz: HP, ry, c: true, seg: 10 });
    k.det.cyl('galv', 0xc0c4c8, 0.07, 7.5, { x, y: 1.2, z, seg: 8 });
    k.det.box('galv', 0xb0b4b8, 1.6, 0.08, 0.1, { x, y: 8.5, z, ry, b: 0 });
    for (const s of [-0.55, 0, 0.55]) { const px = x + Math.cos(ry) * s, pz = z - Math.sin(ry) * s; k.det.box('paint', 0x3a3a38, 0.5, 0.5, 0.18, { x: px, y: 8.8, z: pz, ry, rx: -0.4, b: 0.02 }); k.det.box('glass', 0xd8d8c8, 0.44, 0.44, 0.02, { x: px + Math.sin(ry) * 0.1, y: 8.78, z: pz + Math.cos(ry) * 0.1, ry, rx: -0.4, b: 0 }); }
    k.solid(x - 1.0, 0, z - 1.2, x + 1.0, 1.2, z + 1.2);
  };
  flood(14.0, 13.6, PI + 0.8); flood(-13.6, -2.4, HP - 0.3); flood(14.2, -6.2, -HP + 0.4);

  // ------------------------------------------------ beyond the fence: the street with parked cars, houses and offices, trees
  const far = (x0, z0, x1, z1, h, mat, tint) => farBlock(k, x0, z0, x1, z1, h, mat, tint, mat === 'brick' ? { floor: 2.8, ww: 1.1, wh: 1.4 } : { floor: 3.2, ww: 2.0, wh: 1.7, gap: 2.6 });
  far(-30, -34, -16, -22, 14, 'concreteWall', [0.86, 0.84, 0.8]); far(-8, -36, 6, -24, 9, 'brick', [0.86, 0.72, 0.62]); far(12, -34, 26, -22, 18, 'concreteWall', [0.8, 0.82, 0.86]);
  far(-34, -12, -22, 0, 7, 'brick', [0.84, 0.7, 0.6]); far(-34, 6, -22, 16, 10, 'concreteWall', [0.84, 0.82, 0.78]); far(22, -14, 34, -2, 8, 'brick', [0.82, 0.68, 0.58]); far(22, 4, 34, 16, 12, 'concreteWall', [0.86, 0.84, 0.82]);
  far(-20, 26, -8, 36, 8, 'brick', [0.84, 0.72, 0.62]); far(-4, 26, 8, 34, 6, 'brick', [0.88, 0.78, 0.68]); far(12, 26, 26, 38, 11, 'concreteWall', [0.82, 0.8, 0.76]);
  for (const [x, z, r] of [[-12, 20, 0.05], [-2, 20.2, PI + 0.02], [14, 20, 0.02]]) k.place('sedan', x, 0, z, r + HP, { collide: false });
  for (const [x, z, s, t] of [[-20, -18, 1.2, 'b'], [20, -19, 1.1, 'c'], [-20, 2, 1.0, 'b'], [20, 0, 1.3, 'b'], [-18, 18.5, 1.0, 'c'], [19, 19, 1.2, 'b'], [6, 19.5, 0.9, 'b'], [-24, -6, 1.3, 'c']])
    t === 'b' ? broadleaf(k, x, z, s, { lo: true, solid: false, shade: true }) : conifer(k, x, z, s, { lo: true, solid: false, shade: true });
  for (let i = 0; i < 14; i++) { const a = R(0, TAU), d = R(17, 24), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(z - 22) < 3) continue; shrub(k, x, z, R(1.2, 2.2), [0.5, 0.6, 0.38]); }

  k.finish();
  S.make(); fence.make(); glassList.make();
}

export default {
  key: 'yard', name: 'Construction Yard', short: 'Yard',
  blurb: 'A building site: the concrete frame and its stair, containers, the crane, the excavator.',
  half: H, ceil: 10,
  bg: 0x9fb6c8, fog: [0xa8bccc, 25, 92],
  hemi: [0xffffff, 0x8a7f6a, 2.0], sun: [0xfff0d8, 1.6],
  amb: 'wind',
  playerStart: [3.0, 6.6, 0],
  dummySpots: [[3.2, -0.6], [5.0, -1.6], [1.2, -1.8], [3.0, -3.6], [6.6, 0.4], [-0.6, 0.2], [5.4, -4.4]],
  survivalSpots: [[-10.0, -10.0], [-12.0, 1.0], [0.0, -15.0], [8.0, -13.5], [14.0, -2.0], [13.8, 11.5], [-1.0, 15.0], [-12.5, 8.2], [7.8, 6.2], [-6.5, -2.5], [10.4, 2.0], [-14.5, -14.5]],
  shot: { pos: [8.5, 2.6, 12.0], look: [-6, 2.2, -9] },
  build(k) { buildYard(k, this); },
};
