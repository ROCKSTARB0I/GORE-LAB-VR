// The basement: somebody's old house basement at night. A main room with steel
// columns and a rec-room corner, a workshop, the furnace room, laundry, a stair hall
// with the stairs boarded up (and a light on under the door at the top), a big
// storage room with shelving aisles, a kids' room walled off inside it, a long
// corridor to a dirt-floored cold cellar, and a back room someone has been living in.
// 24 x 24 m, ceiling 2.45 m. All built with the map kit.
const TOOLS = ['hammer', 'wrench', 'screwdriver', 'pliers', 'tapemeasure', 'utilityknife', 'clamp', 'level', 'paintbrush', 'ducttape', 'handsaw', 'mallet'];
const POWER = ['drill', 'grinder', 'circsaw', 'jigsaw', 'recipsaw', 'nailgun', 'battery'];
const PANTRY = { soup: 4, beans: 4, jar: 6, bottle: 2, cereal: 1 };
const CLEAN = { bleach: 2, detergent: 2, spraycan: 3, paintcan: 2, ducttape: 1, bucket: 1 };
const STORE = { boxS: 4, boxM: 3, filebox: 2, bin: 2, book: 3, magazine: 2, game1: 1, game2: 1, radio: 1, clock: 1, frame: 1, lamp: 1 };
const TOYS = { teddy: 2, bunny: 2, ragdoll: 2, toycar: 3, toytruck: 2, robot: 2, block: 5, duck: 2, ball: 1, train: 2, drum: 1, jackbox: 2, game1: 1, game2: 1 };
const JUNK = { boxS: 2, boxM: 2, bin: 1, tyre: 1, bucket: 1, crate: 1, gascan: 1, propane: 1, cooler: 1, sleepingbag: 1, lantern: 1, extinguisher: 1, pipe: 1, carbattery: 1, fan: 1 };

export default {
  key: 'basement', name: 'Basement',
  blurb: "Somebody's old basement. Workshop, junk shelves, a kids' room, and a light on upstairs.",
  half: 12, ceil: 2.45,
  bg: 0x050505, fog: [0x070605, 7, 26],
  hemi: [0xa89880, 0x3a342e, 1.6], sun: [0xffd8a8, 0.85],
  verb: { secs: 1.2, wet: 0.38, damp: 0.7 }, amb: 'basement',
  playerStart: [2.6, -1.2, 0],   // on the open floor, clear of the duct and the shelves
  dummySpots: [[-2.0, -4.6], [-0.2, -3.9], [1.2, -4.8], [2.8, -3.8], [4.6, -4.6], [6.0, -3.9], [0.8, -2.0]],
  survivalSpots: [[-7.5, -7.8], [-1.2, -8.2], [7.5, -8.2], [-2.5, -1.2], [-7.5, -2.0], [-8, 4.4], [-3, 9.5], [-8.5, 10.6], [1.9, 9.0], [6.5, 9.3], [6.0, 3.4], [9.8, -4.0]],
  build(k) {
    const C = k.ceil, H = k.half, R = (a, b) => k.rand(a, b);
    k.amb = [0x707a90, 0.085]; k.itemRef = 0.6;
    for (const [x, z] of [...this.dummySpots, ...this.survivalSpots, this.playerStart]) k.reserve(x, z, 0.55);

    // ------------------------------------------------ shell: floor, ceiling, joists, outer walls
    const hole = [-12, -2.65, -10.85, 0.65];   // stairwell
    k.floor(-H, -H, H, H, 'concrete', { skip: [[6, -3, 12, 1], [2.8, 6.5, 12, 12], [-12, 7.5, -6.5, 12]] });
    k.floor(6, -3, 12, 1, 'carpet');
    k.floor(2.8, 6.5, 12, 12, 'dirt');
    k.floor(-12, 7.5, -6.5, 12, 'linoleum');
    k.ceiling(-H, -H, H, hole[1]); k.ceiling(-H, hole[3], H, H); k.ceiling(hole[2], hole[1], H, hole[3]);
    k.joists(-H, -H, H, H, { along: 'z', skip: [hole] });
    k.box(-H, C - 0.435, -2.7, H, C - 0.235, -2.5, 'metal', { collide: false, shadow: true });   // steel beam
    for (const x of [-0.5, 4, 8.5]) { k.place('lally', x, 0, -2.6); }
    const OW = 'concreteWall', B = 'block', PBK = 'paintedBlock';
    const win = (at, side, o = {}) => ({ at, w: 0.8, y0: 1.72, y1: 2.18, side, ...o });
    k.wall(-12.2, -12.1, 12.2, -12.1, C, OW, { noB: true, windows: [win(4.2, 1), win(17.6, 1)] });
    k.wall(-12.2, 12.1, 12.2, 12.1, C, OW, { noA: true, windows: [win(2.7, -1), win(21.0, -1, { w: 0.6, light: 0.3, bright: 0.9 })] });
    k.wall(-12.1, -12.2, -12.1, 12.2, C, OW, { noB: true });
    k.wall(12.1, -12.2, 12.1, -3, C, OW, { noA: true });
    k.wall(12.1, -3, 12.1, 1, C, OW, { noA: true, matB: 'paneling', base: 'B' });
    k.wall(12.1, 1, 12.1, 12.2, C, OW, { noA: true, windows: [win(2.5, -1, { light: 0.6 })] });

    // ------------------------------------------------ inside walls
    k.wall(-3.5, -12.1, -3.5, -4.9, C, B, { doors: [{ at: 6.35 }] });                 // workshop | furnace room, side door to the main room
    k.wall(-12.1, -5, -3.4, -5, C, B, { doors: [{ at: 6.1 }] });                     // workshop | stair hall
    k.wall(-3.6, -6.5, 3.6, -6.5, C, B, { doors: [{ at: 1.8 }] });                   // furnace room | main
    k.wall(3.4, -6.5, 12.1, -6.5, C, B, { matB: PBK, doors: [{ at: 3.4 }] });        // laundry | main
    k.wall(3.5, -12.1, 3.5, -6.5, C, PBK, { matB: B });                              // furnace room | laundry
    k.wall(-3.5, -5.1, -3.5, 1.1, C, B, { doors: [{ at: 3.1, w: 4, h: 2.15, trim: false }] });   // stair hall | main: wide opening
    k.wall(-12.1, 1, -3.4, 1, C, B, { doors: [{ at: 6.1 }] });                       // stair hall | storage
    k.wall(-3.6, 1, 1.1, 1, C, B, { doors: [{ at: 2.6 }] });                         // main | storage
    k.wall(2.7, 1, 6, 1, C, B, { doors: [{ at: 1.3 }] });                            // main | back room
    k.wall(6, 1, 12.1, 1, C, B, { matB: 'paneling', base: 'B' });                   // rec corner
    k.wall(1, 0.9, 1, 12.1, C, B, { doors: [{ at: 6.1 }] });                         // storage | corridor
    k.wall(2.8, 0.9, 2.8, 12.1, C, B, { doors: [{ at: 8.6 }] });                     // corridor | back room, cold cellar
    k.wall(2.7, 6.5, 12.1, 6.5, C, B);                                               // back room | cold cellar
    k.wall(-12.1, 7.5, -6.4, 7.5, C, 'wallpaper', { matB: B });                      // kids' room
    k.wall(-6.5, 7.4, -6.5, 12.1, C, B, { matB: 'wallpaper', doors: [{ at: 2.35 }] });

    // ------------------------------------------------ the stairs, boarded up, and the door upstairs
    k.place('stairs', -11.46, 0, -0.95);
    k.box(-10.95, C, hole[1] - 0.1, -10.85, 4.95, hole[3] + 0.1, 'drywall', { collide: false, faces: 'x' });
    k.box(-12, C, hole[1] - 0.1, -10.85, 4.95, hole[1], 'drywall', { collide: false, faces: 'Z' });
    k.box(-12, C, hole[3], -10.85, 4.95, hole[3] + 0.1, 'drywall', { collide: false, faces: 'z' });
    k.box(-12.1, C, hole[1], -12, 4.95, hole[3], OW, { collide: false, faces: 'X' });
    k.box(-12.1, 4.95, hole[1] - 0.1, -10.85, 5.05, hole[3] + 0.1, 'drywall', { collide: false, faces: 'y' });
    k.det.box('wood2', 0x9a7a5a, 0.82, 2.0, 0.04, { x: -11.43, y: 3.45, z: hole[1] + 0.02, b: 0.006 });
    k.det.sphere('chrome', 0xd8c890, 0.03, { x: -11.15, y: 3.4, z: hole[1] + 0.06, ws: 8, hs: 6 });
    k.det.box('plain', 0xffd8a0, 0.78, 0.015, 0.012, { x: -11.43, y: 2.458, z: hole[1] + 0.05, glow: 3 });
    k.lamp(-11.43, 2.5, hole[1] + 0.25, 0xffc890, 0.7, 4.5);
    for (const [y, rz] of [[0.35, 0.06], [0.75, -0.04], [1.15, 0.1]]) k.det.box('oldwood', 0xffffff, 1.2, 0.14, 0.025, { x: -11.4, y, z: 0.74, rz, b: 0.004 });
    k.det.box('oldwood', 0xd8d0c0, 0.09, 1.4, 0.09, { x: -10.86, y: 0.7, z: 0.74, b: 0.006 });
    k.solid(-12, 0, 0.64, -10.8, 1.45, 0.84);
    k.bulb(-7.5, -2, { top: C - 0.235, drop: 0.25, power: 1.6 });

    // ------------------------------------------------ workshop (north-west)
    const bench = k.place('workbench', -8.0, 0, -12, 0, { back: true });
    k.fillShelf(bench, [...TOOLS, ...POWER, 'battery', 'tapemeasure', 'spraycan', 'mug'], 0.85, { levels: [0] });
    k.fillShelf(bench, { paintcan: 3, toolbox: 1, socketset: 1, gascan: 1, bucket: 1, boxS: 1, carbattery: 1 }, 0.9, { levels: [1] });
    const bench2 = k.place('workbench', -12, 0, -8.6, Math.PI / 2, { back: true });
    k.place('benchgrinder', -11.45, 0.9, -9.4, Math.PI / 2);
    k.fillShelf(bench2, [...POWER, ...TOOLS, 'worklight'], 0.7, { levels: [0] });
    k.fillShelf(bench2, { paintcan: 2, spraycan: 2, bucket: 1, cordreel: 1, toolbox: 1 }, 0.9, { levels: [1] });
    for (const x of [-10.8, -9.55]) { const s = k.place('metalshelf', x, 0, -5.1, Math.PI, { back: true }); k.fillShelf(s, { paintcan: 3, spraycan: 3, boxS: 3, bin: 1, toolbox: 1, socketset: 1, jar: 2, battery: 1, ducttape: 1, radio: 1 }, 0.8); }
    k.place('mower', -4.3, 0, -11.2, -Math.PI / 2);
    // lumber on the floor along the wall
    for (let i = 0; i < 7; i++) k.det.box('wood', 0xe8d0a8, 0.14, 0.04, 2.4, { x: -4.05 + (i % 3) * 0.15 - (i > 5 ? 0.07 : 0), y: 0.02 + Math.floor(i / 3) * 0.04, z: -8.4 + R(-0.05, 0.05), b: 0.004 });
    k.solid(-4.3, 0, -9.62, -3.6, 0.13, -7.18);
    k.place('stool', -7.4, 0, -10.6, 0.4);
    k.scatter(-11.3, -10.9, -4.5, -5.9, { shopvac: 1, cordreel: 1, worklight: 1, bucket: 1, crowbar: 1, sledge: 1, boxM: 1, pipe: 1, toolbox: 1, gascan: 1 }, 10);
    k.shoplight(-8, -10.9, { along: 'x', power: 3.4 });
    k.shoplight(-10.85, -8.6, { along: 'z', power: 1.4, flicker: true });
    k.bulb(-5.4, -6.4, { top: C - 0.235, power: 1.3, on: true });
    k.decal('oil', -8.3, 0, -10.6, 'floor', 1.1, 0.8, 0.3); k.decal('oil', -6.6, 0, -8.6, 'floor', 0.6, 0.5, 1.2);
    k.decal('scorch', -11.2, 0.92, -9.2, 'floor', 0.3, 0.3); k.decal('paintdrip', -12 + 0.002, 1.1, -6.4, '+x', 0.5, 0.7);
    k.decal('salt', -9.5, 0.4, -12 + 0.002, '+z', 1.8, 0.8); k.decal('rustdrip', -6.2, 1.9, -12 + 0.002, '+z', 0.4, 1.0);

    // ------------------------------------------------ furnace room (north middle)
    k.place('furnace', 0.2, 0, -11.85, 0, { back: true });
    k.place('waterheater', 2.4, 0, -11.35);
    k.place('boiler', -2.3, 0, -12, 0, { back: true });
    k.place('breaker', -3.4, 1.25, -8.3, Math.PI / 2, { back: true });
    const fshelf = k.place('woodshelf', 3.4, 0, -8.6, -Math.PI / 2, { back: true });
    k.fillShelf(fshelf, { ...CLEAN, motoroil: 0, extinguisher: 1, jar: 2, boxS: 1, ducttape: 1, lantern: 1 }, 0.8);
    k.scatter(-3.2, -9.5, 3.2, -7.0, { propane: 1, extinguisher: 1, bucket: 1, boxM: 1, gascan: 1 }, 4, { pad: 0.1 });
    k.lamp(0.2, 0.35, -10.15, 0xff7a30, 0.35, 2.2); k.det.box('plain', 0xff8a40, 0.12, 0.05, 0.004, { x: 0.2, y: 0.38, z: -10.23, glow: 2.4 });
    k.bulb(0.6, -8.4, { top: C - 0.235, power: 1.8 });
    k.decal('drain', 1.6, 0, -8.0, 'floor', 0.35, 0.35); k.decal('damp', 1.6, 0, -8.0, 'floor', 1.6, 1.3, 0.4); k.decal('rustdrip', 2.4, 0.05, -11.04, 'floor', 0.8, 0.6);
    k.decal('water', -1.0, C - 0.001, -9.0, 'ceil', 1.4, 1.1, 0.7);
    // ducts: the trunk up off the furnace, through the wall and along the beam
    k.duct(-0.1, 1.62, -10.9, 0.5, 2.2, -10.3);
    k.duct(-0.1, 1.95, -10.3, 0.5, 2.2, -3.0);
    k.duct(-3.4, 1.95, -3.35, 11.9, 2.2, -2.85);
    for (const [x, z1] of [[-2.4, 0.9], [5.2, 0.9], [9.6, -6.4]]) k.pipe([[x, 2.06, -3.1], [x, 2.06, z1]], 0.075, 'galv');
    k.pipe([[0.2, 2.06, -9.6], [-3.4, 2.06, -9.6]], 0.075, 'galv'); k.pipe([[0.5, 2.06, -9.2], [3.4, 2.06, -9.2]], 0.075, 'galv');
    // water, gas, drains, wires
    k.pipe([[2.2, 1.47, -11.35], [2.2, 2.12, -11.35], [2.2, 2.12, -11.8], [11.8, 2.12, -11.8]], 0.012, 'copper');
    k.pipe([[2.6, 1.47, -11.35], [2.6, 2.16, -11.35], [2.6, 2.16, -6.6], [2.0, 2.16, -6.6], [2.0, 2.16, 11.6]], 0.012, 'copper');
    k.pipe([[3.2, 2.0, -11.95], [3.2, 2.0, -11.6], [-0.4, 2.0, -11.6], [-0.4, 1.0, -11.6], [-0.1, 1.0, -11.0]], 0.016, 'iron');
    k.pipe([[2.9, 2.0, -11.6], [2.9, 0.3, -11.6], [2.6, 0.3, -11.35]], 0.012, 'iron');
    k.pipe([[4.0, 0, -11.85], [4.0, C, -11.85]], 0.05, 'pvc');
    k.pipe([[4.0, 0.6, -11.85], [7.2, 0.6, -11.85]], 0.025, 'pvc');
    k.wire([[-3.38, 1.6, -8.3], [-3.38, 2.2, -8.3], [-3.38, 2.2, -2.9], [6, 2.2, -2.9]]);
    k.wire([[-3.38, 2.2, -8.3], [-8, 2.2, -8.3], [-8, 2.2, -10.9]]);

    // ------------------------------------------------ laundry (north-east)
    k.place('washer', 5.0, 0, -12, 0, { back: true }); k.place('dryer', 5.75, 0, -12, 0, { back: true });
    // utility sink
    k.det.box('plastic', 0xc8c8c0, 0.6, 0.32, 0.5, { x: 7.2, y: 0.78, z: -11.7, b: 0.03 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.det.box('plastic', 0xb8b8b0, 0.04, 0.62, 0.04, { x: 7.2 + sx * 0.26, y: 0.31, z: -11.7 + sz * 0.2 });
    k.det.box('plastic', 0x2a2a2a, 0.5, 0.005, 0.38, { x: 7.2, y: 0.94, z: -11.68 });
    k.pipe([[7.2, 0.94, -11.95], [7.2, 1.15, -11.95], [7.2, 1.15, -11.78]], 0.01, 'copper');
    k.solid(6.9, 0, -11.95, 7.5, 0.94, -11.45);
    k.place('freezer', 12, 0, -9.4, -Math.PI / 2, { back: true });
    const lshelf = k.place('metalshelf', 9.5, 0, -6.6, Math.PI, { back: true });
    k.fillShelf(lshelf, { detergent: 3, bleach: 3, spraycan: 2, boxS: 2, bin: 1, bucket: 1, ducttape: 1, jar: 1 }, 0.85);
    const ltable = k.place('cardtable', 8.6, 0, -9.6, 0.1);
    k.fillShelf(ltable, { magazine: 2, mug: 2, detergent: 1, radio: 1, clock: 1, book: 1 }, 0.9);
    k.scatter(4.0, -10.9, 11.2, -7.2, { bin: 3, detergent: 1, bucket: 1, boxM: 1 }, 5);
    k.bulb(7.6, -9.0, { top: C - 0.235, power: 2.0 });
    k.decal('drain', 6.5, 0, -9.6, 'floor', 0.35, 0.35); k.decal('water', 6.5, 0, -9.6, 'floor', 2.2, 1.7, 0.5);
    k.decal('mould', 12 - 0.002, 0.3, -11.0, '-x', 1.2, 0.6); k.decal('salt', 10.2, 0.35, -12 + 0.002, '+z', 2.2, 0.7);
    k.decal('water', 5.4, C - 0.001, -11.0, 'ceil', 1.5, 1.2, 1.3);

    // ------------------------------------------------ main room and the rec corner
    // rec corner: old sofa facing a TV, armchair, beer fridge, a shelf of games
    k.place('sofa', 9.1, 0, 0.9, Math.PI, { back: true });
    const tvStand = k.place('cardtable', 9.1, 0, -2.2, 0);
    k.place('tv', 9.1, tvStand.levels[0].y, -2.25, 0);
    k.lamp(9.1, 1.0, -1.75, 0x7aa0ff, 0.45, 3.5);
    k.place('armchair', 6.9, 0, -1.1, Math.PI / 2 + 0.35);
    k.place('crate', 9.0, 0, -0.85, 0.15);
    const end = k.place('cardtable', 11.45, 0, 0.45, 0);
    k.place('lamp', 11.45, end.levels[0].y, 0.4, 0, { fixed: true });
    k.lamp(11.45, end.levels[0].y + 0.42, 0.4, 0xffc070, 1.3, 5.5);
    k.fillShelf(end, { magazine: 2, mug: 1, bottle: 2, clock: 0 }, 0.7);
    k.place('fridge', 12, 0, -2.4, -Math.PI / 2, { back: true });
    const games = k.place('woodshelf', 12, 0, -4.6, -Math.PI / 2, { back: true });
    k.fillShelf(games, { game1: 3, game2: 3, book: 3, bible: 1, magazine: 2, radio: 1, clock: 1, frame: 2, teddy: 1, boxS: 1 }, 0.85);
    k.fillShelf(k.place('table', 9.8, 0, -5.45, 0), { radio: 1, fan: 1, mug: 2, bottle: 2, magazine: 1, beans: 1 }, 0.9);
    for (const [x, z, r] of [[8.9, -5.5, Math.PI / 2], [10.8, -5.3, -Math.PI / 2]]) k.place('chair', x, 0, z, r);
    k.scatter(6.4, -2.9, 8.2, 0.9, { block: 3, toycar: 1, magazine: 1, bottle: 1 }, 5);
    // along the walls of the main room
    k.pile('boxM', -2.8, 0.55, 3, 0.1); k.pile('boxL', -2.0, 0.5, 2, -0.1); k.pile('tyre', 4.1, -6.0, 4);
    const ms1 = k.place('metalshelf', 0.9, 0, -6.4, 0, { back: true }); k.fillShelf(ms1, { paintcan: 3, spraycan: 2, boxS: 3, bin: 1, jar: 2, toolbox: 1, lantern: 1, radio: 1, ducttape: 1 }, 0.8);
    const ws1 = k.place('woodshelf', 2.75, 0, -6.4, 0, { back: true }); k.fillShelf(ws1, { boxS: 3, filebox: 1, bin: 1, book: 2, game1: 1, magazine: 1, clock: 1, frame: 1, lamp: 1, fan: 1 }, 0.8);
    k.place('freezer', 6.1, 0, 0.9, Math.PI, { back: true });
    const bt = k.place('cardtable', 5.0, 0, 0.45, 0.04); k.fillShelf(bt, { bottle: 3, soup: 1, mug: 1, magazine: 1, radio: 1 }, 0.9);
    k.place('bike', 0.7, 0, 0.5, 0.05);
    k.scatter(-3.2, -6.3, 5.8, -5.75, { boxS: 2, bucket: 1, paintcan: 1, gascan: 1, rope: 1 }, 4, { pad: 0.08 });
    k.scatter(-3.2, -0.2, 5.8, 0.8, { boxM: 2, bin: 2, cooler: 1, sleepingbag: 1, fan: 1 }, 5, { pad: 0.05 });
    k.bulb(1.8, -4.3, { top: C - 0.235, power: 2.6, radius: 8 });
    k.bulb(-1.6, -0.4, { top: C - 0.235, power: 1.6 });
    k.bulb(5.5, -5.4, { top: C - 0.235, on: false });
    k.decal('crack', 0.5, 0, -2.0, 'floor', 2.4, 0.9, 0.4); k.decal('crack', 5.5, 0, -4.6, 'floor', 2.0, 0.8, 2.1);
    k.decal('oil', 1.6, 0, -1.0, 'floor', 0.9, 0.7, 0.2); k.decal('grime', -1.0, 0, -5.2, 'floor', 2.5, 1.6);
    k.decal('water', 3.2, C - 0.001, -4.8, 'ceil', 1.8, 1.4, 2); k.decal('rustdrip', -0.5, 2.0, -2.53, '-z', 0.3, 0.5);
    k.decal('mud', -2.6, 0, -2.4, 'floor', 0.8, 0.8, -0.7); k.decal('mud', 3.6, 0, 0.0, 'floor', 0.8, 0.8, 0.4);

    // ------------------------------------------------ stair hall
    for (const x of [-9.7, -9.2]) k.place('filecab', x, 0, -4.9, 0, { back: true });
    k.pile('boxM', -10.3, -4.55, 3, 0.05); k.pile('filebox', -7.7, -4.6, 3, -0.08); k.pile('boxS', -5.0, -4.7, 2, 0.2);
    k.pile('bin', -10.2, 0.55, 3, 0); k.pile('boxL', -8.3, 0.55, 2, 0.1);
    k.scatter(-10.6, -4.2, -4.3, 0.4, { boxS: 1, bucket: 1, fan: 1, lamp: 1, frame: 1 }, 4, { pad: 0.2 });
    k.decal('salt', -12 + 0.002, 0.3, -3.6, '+x', 2.4, 0.7); k.decal('web', -11.95, 2.2, -4.85, '+x', 0.4, 0.4);
    k.decal('mud', -7.0, 0, -0.5, 'floor', 0.8, 0.8, 1.5);

    // ------------------------------------------------ storage: shelving aisles
    // big things low and high (cheap to draw, and how people really stack shelves), small stuff in between
    const BIG = { boxS: 4, boxM: 3, filebox: 3, bin: 2, game1: 1, game2: 1, cooler: 1 };
    const SHELF = { boxS: 3, book: 3, magazine: 1, game1: 2, game2: 2, paintcan: 1, spraycan: 1, soup: 2, beans: 2, cereal: 2, jar: 1, radio: 1, clock: 1, lamp: 1, frame: 1, lantern: 1, extinguisher: 1, fan: 1, bleach: 1, mug: 1 };
    const stock = (s, mid, d = 0.5) => { k.fillShelf(s, BIG, 0.9, { levels: [0] }); k.fillShelf(s, mid, d, { levels: [1, 2, 3] }); k.fillShelf(s, BIG, 0.7, { levels: [4] }); };
    for (const zc of [3.2, 5.6]) for (const x of [-9.6, -8.35, -7.1, -5.85]) for (const side of [-1, 1]) stock(k.place('metalshelf', x, 0, zc, side > 0 ? 0 : Math.PI, { back: true }), SHELF);
    for (const z of [2.2, 3.45, 4.7, 5.95]) stock(k.place('metalshelf', -12, 0, z, Math.PI / 2, { back: true }), { ...SHELF, ...PANTRY });
    for (const z of [2.3, 3.9, 5.5]) { const s = k.place('woodshelf', 0.9, 0, z, -Math.PI / 2, { back: true }); k.fillShelf(s, BIG, 0.9, { levels: [0] }); k.fillShelf(s, { ...JUNK, book: 2, game2: 1, boxS: 3 }, 0.7, { levels: [1, 2, 3] }); }
    // the junk end: camping gear, old furniture, piles of boxes
    k.pile('boxL', -5.7, 11.5, 2, 0.1); k.pile('boxM', -5.0, 11.55, 3, -0.2); k.pile('bin', -4.2, 11.6, 3, 0.05); k.pile('boxL', 0.35, 11.5, 2, -0.1);
    k.place('mattress', -1.0, 0, 11.2, Math.PI / 2 + 0.06);
    k.fillShelf(k.place('table', -3.0, 0, 7.8, 0.05), { lantern: 1, radio: 1, jar: 2, pot: 1, kettle: 1, mug: 1, book: 1, clock: 1 }, 0.9);
    k.scatter(-6.2, 6.6, 0.7, 11.8, { ...JUNK, chair: 1, campchair: 1, sleepingbag: 2, cooler: 1, firewood: 2 }, 14, { pad: 0.08 });
    k.scatter(-11.4, 1.3, -10.3, 7.2, { boxS: 2, bin: 1, ball: 1 }, 3, { pad: 0.08 });
    k.bulb(-7.6, 4.4, { top: C - 0.235, power: 2.2, radius: 7 });
    k.bulb(-2.4, 4.6, { top: C - 0.235, power: 1.5 });
    k.bulb(-2.6, 9.6, { top: C - 0.235, drop: 0.35, power: 0.9, col: 0xffb870 });
    k.decal('water', -8.5, C - 0.001, 6.0, 'ceil', 2.0, 1.6, 0.4); k.decal('salt', -12 + 0.002, 0.4, 4.0, '+x', 3.0, 0.8);
    k.decal('crack', -3.0, 0, 4.5, 'floor', 2.6, 1.0, 1.0); k.decal('grime', -8.0, 0, 4.4, 'floor', 3.0, 1.4);
    k.decal('web', -0.2, 2.25, 11.95, '-z', 0.5, 0.5); k.decal('water', 0.6, 0.0, 9.0, 'floor', 1.4, 1.1, 0.4);

    // ------------------------------------------------ the kids' room inside storage
    const bunk = k.place('bunkbed', -12, 0, 9.8, Math.PI / 2, { back: true });
    k.fillShelf(bunk, { teddy: 2, bunny: 1, ragdoll: 1, book: 1 }, 0.5);
    const tshelf = k.place('woodshelf', -6.6, 0, 8.4, -Math.PI / 2, { back: true });
    k.fillShelf(tshelf, TOYS, 0.85);
    k.place('rockinghorse', -8.6, 0, 9.0, 0.5);
    k.scatter(-10.9, 7.7, -6.8, 11.8, { ...TOYS, ball: 2 }, 16, { pad: 0.04 });
    k.lamp(-7.0, 0.3, 11.75, 0x8ab8ff, 0.18, 2.2); k.det.box('plastic', 0xd8f0ff, 0.06, 0.08, 0.03, { x: -7.0, y: 0.3, z: 11.97, glow: 2.5 });
    k.decal('hand', -12 + 0.002, 1.1, 8.6, '+x', 0.35, 0.4, 0.2); k.decal('hand', -12 + 0.002, 0.9, 8.9, '+x', 0.3, 0.35, -0.3);
    k.decal('tally', -6.6 + 0.002 - 0.004, 1.0, 11.0, '-x', 0.8, 0.6); k.decal('damp', -9.0, 2.0, 12 - 0.002, '-z', 1.6, 1.2);
    k.decal('mould', -11.9, 2.2, 11.8, '+x', 0.8, 0.6);

    // ------------------------------------------------ corridor and the cold cellar
    k.scatter(1.2, 2.0, 2.6, 6.0, { boxS: 2, bucket: 1, bin: 1 }, 3, { pad: 0.06 });
    k.bulb(1.9, 11.3, { top: C - 0.235, power: 1.4, radius: 6 });
    k.pipe([[1.4, 2.08, 1.1], [1.4, 2.08, 12]], 0.018, 'iron');
    k.wire([[2.6, 2.2, 1.1], [2.6, 2.2, 11.3], [1.9, 2.2, 11.3]]);
    k.decal('water', 1.9, C - 0.001, 5.5, 'ceil', 1.2, 1.4, 1.1); k.decal('damp', 1.9, 0, 7.6, 'floor', 1.4, 2.4);
    k.decal('rustdrip', 1.2 - 0.098, 1.9, 4.5, '+x', 0.3, 0.6); k.decal('mud', 1.9, 0, 3.4, 'floor', 0.8, 0.8, 1.6); k.decal('mud', 1.9, 0, 6.2, 'floor', 0.8, 0.8, 1.5);
    const CELLAR = { jar: 10, soup: 2, beans: 2, bottle: 3 };
    const cellar = s => { k.fillShelf(s, { boxS: 2, bin: 1, crate: 0, bucket: 1 }, 0.8, { levels: [0] }); k.fillShelf(s, CELLAR, 0.75, { levels: [1, 2] }); k.fillShelf(s, { boxS: 2, jar: 2, bottle: 1 }, 0.6, { levels: [3] }); };
    for (const x of [4.3, 5.9, 7.5, 9.1]) cellar(k.place('woodshelf', x, 0, 12, Math.PI, { back: true }));
    for (const z of [7.45, 9.05]) cellar(k.place('woodshelf', 12, 0, z, -Math.PI / 2, { back: true }));
    k.scatter(3.4, 6.9, 10.8, 10.9, { crate: 3, firewood: 2, bucket: 1, log: 1 }, 6, { pad: 0.12 });
    k.bulb(7.4, 9.0, { top: C - 0.235, drop: 0.3, power: 1.0, col: 0xffb060, radius: 6 });
    k.decal('mould', 12 - 0.002, 1.8, 11.0, '-x', 1.4, 1.0); k.decal('mould', 6.0, 2.0, 12 - 0.002, '-z', 1.6, 0.8); k.decal('damp', 2.9 + 0.002, 0.6, 8.0, '+x', 1.6, 1.0);
    k.decal('web', 11.9, 2.2, 6.7, '-x', 0.5, 0.5); k.decal('web', 3.0, 2.2, 11.9, '+x', 0.5, 0.5);

    // ------------------------------------------------ the back room: someone's been living down here
    k.place('mattress', 9.6, 0, 4.9, 0.08);
    const ct = k.place('cardtable', 6.7, 0, 5.6, -0.1);
    k.place('lantern', 6.5, ct.levels[0].y, 5.75, 0, { fixed: true });
    k.lamp(6.5, ct.levels[0].y + 0.2, 5.75, 0xff9a40, 1.0, 5);
    k.fillShelf(ct, { bottle: 3, soup: 1, beans: 1, mug: 1, ducttape: 1 }, 0.9);
    k.place('chair', 7.2, 0, 4.8, 2.6);
    k.scatter(3.2, 1.4, 11.6, 6.1, { bottle: 3, rope: 1, ducttape: 1, crowbar: 1, hammer: 1, handsaw: 1, bucket: 1, soup: 2, beans: 1, magazine: 2, frame: 1, teddy: 1 }, 14, { pad: 0.06 });
    for (const [x, z, f] of [[12 - 0.002, 3.0, '-x'], [12 - 0.002, 5.2, '-x'], [2.9 + 0.002, 4.0, '+x']]) k.decal('tally', x, 1.2 + R(-0.3, 0.3), z, f, 0.7, 0.55);
    k.decal('oldblood', 9.2, 0, 3.7, 'floor', 1.0, 0.9, 0.3); k.decal('oldblood', 8.0, 0, 5.5, 'floor', 0.6, 0.6, 1.1); k.decal('hand', 12 - 0.002, 0.8, 4.3, '-x', 0.35, 0.4, 0.4);
    k.decal('mud', 5.0, 0, 2.5, 'floor', 0.8, 0.8, 0.8); k.decal('mud', 6.0, 0, 3.4, 'floor', 0.8, 0.8, 0.9); k.decal('grime', 9.4, 0, 4.8, 'floor', 2.4, 2.6);
    k.decal('water', 7.0, C - 0.001, 3.2, 'ceil', 2.2, 1.6, 0.8); k.decal('web', 11.9, 2.2, 1.2, '-x', 0.5, 0.5);

    k.finish();
  },
};
