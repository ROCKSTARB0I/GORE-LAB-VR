// The Tutorial: Orientation Wing. Seven training rooms in a row (a snake through a 24 x 24 m
// block), one per lesson, joined by locked steel doors. tutorial.js runs the lesson: when you've
// done a room the creator buzzes you through (the door slides open, its light goes green), the
// next room's dummies and kit wake up, and the door shuts behind you.
//
//   north (-z)
//   [7 OUT-PROCESSING]  .            .
//   [6 CONTROL ROOM ] [5 BLAST BAY] [4 POWER TOOLS]
//   [1 INTAKE       ] [2 THE RANGE] [3 BLADES     ]
//   south (+z)
//
// Every room has its own table with only that lesson's weapons (tutorial.js puts them on it);
// there's no shared weapons table (main.js treats the map as BARE). The doors themselves (the
// sliding panels, their lights and the collision) are tutorial.js's; this file cuts the openings.
// It's not on the map wall: main.js never lists it; tutorial.js registers it by itself.
// Built with the map kit (one mesh per material for the whole wing); every sign painted here in code.
import { Atlas, FX, FACES, slabWall, casing, txt, stripes, grime, safetySign, HEAVY, COND, PI, TAU, HP } from './og_a.js?v=61';

// ------------------------------------------------------------------ the sign atlas (2048 x 1024)
const A = new Atlas(2048, 1024, 23);
A.cell('banner', 0, 0, 1024, 192, (g, w, h, r) => {
  g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8202a'; g.fillRect(0, 0, 18, h); g.fillRect(36, 0, 6, h);
  txt(g, 'GORE LAB', 74, h * 0.38, 104, '#1a1e24', { font: HEAVY, align: 'left', maxW: 560 });
  txt(g, 'ORIENTATION WING  ·  NEW STAFF START HERE', 78, h * 0.8, 30, '#5a6470', { align: 'left', maxW: w - 300 });
  g.strokeStyle = '#c8202a'; g.lineWidth = 6; g.beginPath(); g.arc(w - 110, h / 2, 62, 0, TAU); g.stroke();
  g.fillStyle = '#c8202a'; g.beginPath(); g.moveTo(w - 110, h / 2 - 44); g.bezierCurveTo(w - 70, h / 2 + 4, w - 84, h / 2 + 40, w - 110, h / 2 + 40); g.bezierCurveTo(w - 136, h / 2 + 40, w - 150, h / 2 + 4, w - 110, h / 2 - 44); g.fill();
  grime(g, w, h, r, 0.3);
});
const header = (atlas, name, x, y, w, h, s, col, sub) => atlas.cell(name, x, y, w, h, (g, ww, hh, r) => {
  g.fillStyle = '#16191e'; g.fillRect(0, 0, ww, hh); g.fillStyle = col; g.fillRect(0, hh - 12, ww, 12);
  txt(g, s, ww / 2, sub ? hh * 0.4 : hh * 0.47, hh * 0.46, '#f2f2ee', { font: HEAVY, maxW: ww - 40 });
  if (sub) txt(g, sub, ww / 2, hh * 0.76, hh * 0.17, '#a8b0ba', { maxW: ww - 40 });
  grime(g, ww, hh, r, 0.25);
});
header(A, 'range', 1024, 0, 512, 128, 'THE RANGE', '#c8202a', 'ROOM 2 OF 7 · STAY BEHIND THE LINE. OR DON\'T.');
header(A, 'wardrobe', 1536, 0, 512, 128, 'WARDROBE', '#2a7ad8', 'DRESS FOR THE MESS YOU WANT');
header(A, 'throw', 1024, 128, 512, 128, 'THROWABLES', '#e8a020', 'EVERYTHING HERE IS A WEAPON');
A.cell('exit', 1536, 128, 256, 128, (g, w, h) => {
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  g.lineWidth = 7; g.lineCap = 'round'; const x = 52, y = h / 2;
  g.beginPath(); g.arc(x, y - 30, 8, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(x - 2, y - 18); g.lineTo(x - 8, y + 10); g.lineTo(x - 22, y + 32); g.moveTo(x - 8, y + 10); g.lineTo(x + 10, y + 26); g.lineTo(x + 8, y + 40); g.moveTo(x - 4, y - 10); g.lineTo(x - 22, y); g.moveTo(x - 4, y - 10); g.lineTo(x + 16, y - 2); g.stroke();
  txt(g, 'EXIT', 160, h / 2 + 2, 52, '#fff', { font: HEAVY, maxW: 170 });
});
A.cell('mirrornote', 1792, 128, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#f2e24a'; g.fillRect(0, 0, w, h);
  txt(g, 'looking good.', w / 2, h * 0.36, 34, '#333', { font: COND, weight: 'bold' }); txt(g, 'for now.', w / 2, h * 0.7, 34, '#a01818', { font: COND, weight: 'bold' });
  grime(g, w, h, r, 0.3);
});
A.cell('rules', 0, 192, 512, 512, (g, w, h, r) => {
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1a1e24'; g.fillRect(0, 0, w, 96); txt(g, 'HOUSE RULES', w / 2, 50, 54, '#fff', { font: HEAVY, maxW: w - 40 });
  const L = ['1.  Have fun.', '2.  The dummies don\'t feel a thing.', '3.  Rule 2 is a lie.', '4.  Mind your fingers on the saws.', '5.  Wait for the buzzer.', '6.  Nobody gets out of here', '     without learning the controls.'];
  L.forEach((s, i) => txt(g, s, 34, 140 + i * 50, 30, i === 2 ? '#c8202a' : '#1a1e24', { align: 'left', font: COND, weight: 'bold', maxW: w - 60 }));
  g.fillStyle = 'rgba(160,20,20,.5)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(380 + r() * 90, 440 + r() * 50, 4 + r() * 12, 3 + r() * 8, r() * 3, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  grime(g, w, h, r, 0.4);
});
const poster = (name, x, y, title, col, rows) => A.cell(name, x, y, 768, 512, (g, w, h, r) => {
  g.fillStyle = '#f6f7f8'; g.fillRect(0, 0, w, h);
  g.fillStyle = col; g.fillRect(0, 0, w, 88); txt(g, title, w / 2, 46, 50, '#fff', { font: HEAVY, maxW: w - 40 });
  const lh = (h - 110) / rows.length;
  rows.forEach(([k, v], i) => {
    const yy = 104 + lh * (i + 0.5);
    g.fillStyle = i % 2 ? '#eceff2' : '#f6f7f8'; g.fillRect(12, yy - lh / 2, w - 24, lh);
    txt(g, k, 34, yy, Math.min(30, lh * 0.6), col, { align: 'left', font: HEAVY, maxW: 290 });
    txt(g, v, 340, yy, Math.min(28, lh * 0.56), '#1a1e24', { align: 'left', font: COND, weight: 'bold', maxW: w - 360 });
  });
  g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  grime(g, w, h, r, 0.3);
});
poster('controls', 512, 256, 'HEADSET CONTROLS', '#c8202a', [
  ['GRIP', 'grab, hold, let go'], ['TRIGGER', 'shoot · crush · pinch skin'], ['LEFT STICK', 'walk'], ['RIGHT STICK', 'turn · pull DOWN to reload'],
  ['A', 'jump'], ['B', 'slow motion'], ['X / Y', 'hostile · clear the room'], ['CLICK A STICK', 'the menu'],
]);
poster('keys', 1280, 256, 'KEYBOARD AND MOUSE', '#2a5ab0', [
  ['WASD + MOUSE', 'walk and look'], ['CLICK', 'shoot · swing · pinch'], ['E / RIGHT CLICK', 'grab and drop'], ['R', 'reload'],
  ['B', 'holster or draw'], ['SPACE', 'jump'], ['T  H  C', 'slow-mo · hostile · clear'], ['M', 'the menu'],
]);
A.cell('target', 0, 704, 256, 320, (g, w, h, r) => {
  g.fillStyle = '#e8e2d0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1a1e24'; g.beginPath(); g.arc(w / 2, 70, 38, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(w / 2 - 34, 108); g.quadraticCurveTo(w / 2 - 100, 118, w / 2 - 104, 200); g.lineTo(w / 2 - 92, h - 10); g.lineTo(w / 2 + 92, h - 10); g.lineTo(w / 2 + 104, 200); g.quadraticCurveTo(w / 2 + 100, 118, w / 2 + 34, 108); g.closePath(); g.fill();
  g.strokeStyle = '#e8e2d0'; g.lineWidth = 3; for (const rr of [22, 46, 70]) { g.beginPath(); g.arc(w / 2, 200, rr, 0, TAU); g.stroke(); }
  g.beginPath(); g.arc(w / 2, 70, 18, 0, TAU); g.stroke();
  txt(g, '10', w / 2, 200, 20, '#e8e2d0', { font: HEAVY });
  g.fillStyle = 'rgba(120,10,10,.75)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w / 2 + (r() - 0.5) * 120, 140 + r() * 140, 3 + r() * 4, 0, TAU); g.fill(); }
  grime(g, w, h, r, 0.4);
});
A.cell('days', 256, 768, 512, 192, (g, w, h, r) => {
  g.fillStyle = '#123a6a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f4f0'; g.fillRect(8, 8, w - 16, h - 16);
  txt(g, 'THIS WING HAS GONE', w / 2, 36, 30, '#123a6a', { font: HEAVY, maxW: w - 40 });
  g.fillStyle = '#111'; g.fillRect(w / 2 - 54, 58, 108, 78); txt(g, '0', w / 2, 99, 70, '#ff3a2a', { font: COND });
  txt(g, 'DAYS WITHOUT A DISMEMBERMENT', w / 2, 162, 26, '#123a6a', { font: HEAVY, maxW: w - 40 });
  grime(g, w, h, r, 0.4);
});
A.cell('line', 768, 768, 768, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  txt(g, 'FIRING LINE', w / 2, h / 2 + 4, 96, 'rgba(240,240,236,.92)', { font: HEAVY, maxW: w - 30 });
});
A.cell('hazard', 1536, 768, 128, 96, (g, w, h) => stripes(g, 0, 0, w, h, '#f2c21a', '#151515', 16));
A.cell('warnsaw', 1664, 768, 256, 256, (g, w, h, r) => {
  safetySign(g, w, h, 'WARNING', '#f2c21a', ['SAWS SLIP.', 'KEEP YOUR', 'ARMS ON.'], { headText: '#111', head: 0.3 });
  grime(g, w, h, r, 0.3);
});
A.cell('warnboom', 1920, 768, 128, 256, (g, w, h, r) => {
  g.fillStyle = '#f2c21a'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.fillRect(6, 6, w - 12, 60);
  txt(g, 'DANGER', w / 2, 37, 26, '#f2c21a', { font: HEAVY, maxW: w - 20 });
  ['EARS', 'EYES', 'ALL', 'YOUR', 'BITS'].forEach((s, i) => txt(g, s, w / 2, 96 + i * 32, 26, '#111', { font: HEAVY, maxW: w - 16 }));
  grime(g, w, h, r, 0.35);
});

// a second atlas: each room's name over its door, the control room's screens, and the wall
// screens' standby pictures (the live one is tutorial.js's)
const B = new Atlas(1024, 1024, 41);
header(B, 'intake', 0, 0, 512, 128, 'INTAKE', '#3a9a5a', 'ROOM 1 OF 7 · LEARN TO WALK FIRST');
header(B, 'blades', 512, 0, 512, 128, 'BLADES', '#c8202a', 'ROOM 3 OF 7 · SHARP END TOWARDS THEM');
header(B, 'tools', 0, 128, 512, 128, 'POWER TOOLS', '#e8a020', 'ROOM 4 OF 7 · NO GLOVES, NO PROBLEM');
header(B, 'blast', 512, 128, 512, 128, 'BLAST BAY', '#e8a020', 'ROOM 5 OF 7 · REINFORCED. YOU AREN\'T.');
header(B, 'control', 0, 256, 512, 128, 'CONTROL ROOM', '#2a7ad8', 'ROOM 6 OF 7 · THE BIG BUTTONS');
header(B, 'final', 512, 256, 512, 128, 'OUT-PROCESSING', '#3a9a5a', 'ROOM 7 OF 7 · NEARLY DONE');
B.cell('screen', 0, 384, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#0c1a14'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,255,150,.5)'; g.lineWidth = 2;
  for (let i = 0; i < 4; i++) { g.strokeRect(8 + (i % 2) * 122, 8 + Math.floor(i / 2) * 58, 116, 52); }
  g.fillStyle = 'rgba(120,255,170,.8)'; for (let i = 0; i < 4; i++) { g.fillRect(14 + (i % 2) * 122, 14 + Math.floor(i / 2) * 58, 30 + r() * 50, 4); g.fillRect(14 + (i % 2) * 122, 22 + Math.floor(i / 2) * 58, 20 + r() * 60, 3); }
  txt(g, 'REC ●', w - 40, h - 12, 14, '#ff4040', { font: HEAVY });
});
B.cell('panel', 256, 384, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#20242a'; g.fillRect(0, 0, w, h);
  const cols = ['#ff3a2a', '#f2c21a', '#3ad06a', '#2a8aff'];
  for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); g.arc(30 + (i % 6) * 40, 40 + Math.floor(i / 6) * 50, 12, 0, TAU); g.fill(); }
  txt(g, 'DO NOT PRESS', w / 2, h - 12, 14, '#d8d8d0', { font: HEAVY });
});
B.cell('buzz', 512, 384, 256, 128, (g, w, h, r) => {
  g.fillStyle = '#e8e4da'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1e24'; g.fillRect(0, 0, w, 34);
  txt(g, 'NOTICE', w / 2, 18, 22, '#fff', { font: HEAVY });
  txt(g, 'DOORS OPEN WHEN', w / 2, 58, 22, '#1a1e24', { font: COND, weight: 'bold' });
  txt(g, 'YOU\'VE EARNED IT.', w / 2, 84, 22, '#1a1e24', { font: COND, weight: 'bold' });
  txt(g, 'LISTEN FOR THE BUZZ.', w / 2, 110, 20, '#c8202a', { font: COND, weight: 'bold' });
  grime(g, w, h, r, 0.3);
});
// what a room's wall screen shows before you get there (and if the tutorial isn't running)
const ROOM_NAMES = ['INTAKE', 'THE RANGE', 'BLADES', 'POWER TOOLS', 'BLAST BAY', 'CONTROL ROOM', 'OUT-PROCESSING'];
ROOM_NAMES.forEach((name, i) => B.cell('idle' + i, (i % 4) * 256, 512 + Math.floor(i / 4) * 144, 256, 144, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#10141b'); bg.addColorStop(1, '#07090c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#b3120c'; g.fillRect(0, 0, 4, 22); g.fillRect(0, 22, w, 2);
  txt(g, 'GORE LAB  ·  ORIENTATION WING', 12, 12, 10, '#8f8880', { align: 'left', maxW: w - 20 });
  txt(g, 'ROOM ' + (i + 1) + ' / 7', w / 2, 62, 30, '#f2ece4', { font: HEAVY, maxW: w - 30 });
  txt(g, name, w / 2, 94, 17, '#c9c1b6', { maxW: w - 30 });
  g.fillStyle = '#e8b04a'; g.beginPath(); g.arc(w / 2 - 44, 121, 4, 0, TAU); g.fill();
  txt(g, 'STAND BY', w / 2 + 6, 122, 13, '#e8b04a', { maxW: w - 30 });
}));
// the soft light a screen throws on the wall round it (additive: black is nothing), and a status LED
B.cell('halo', 0, 800, 192, 192, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, '#fff'); r.addColorStop(0.45, '#9a9a9a'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
B.cell('led', 192, 800, 64, 64, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, '#fff'); r.addColorStop(0.5, '#fff'); r.addColorStop(0.62, '#555'); r.addColorStop(1, '#000');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});

// ------------------------------------------------------------------ the plan
// (all the doors are 1.2 m wide and 2.2 m high; axis: 'x' = the wall runs along x)
const DOOR_W = 1.2, DOOR_H = 2.2;
const DOORS = [
  { x: -4, z: 10.5, axis: 'z' },          // 1 intake -> range
  { x: 4, z: 10.5, axis: 'z' },           // 2 range -> blades
  { x: 10.5, z: 4, axis: 'x' },           // 3 blades -> tools
  { x: 4, z: -2.5, axis: 'z' },           // 4 tools -> blast bay
  { x: -4, z: -2.5, axis: 'z' },          // 5 blast bay -> control
  { x: -10, z: -4, axis: 'x' },           // 6 control -> out-processing
  { x: -8, z: -12, axis: 'x', exit: true }, // 7 the way out
].map(d => ({ w: DOOR_W, h: DOOR_H, ...d }));
// room: [x0, z0, x1, z1]; entry: where you stand once you're through the door (x, z);
// table: the middle of that room's table (2.0 m along x, 0.7 m deep, top at 0.9 m);
// items: what tutorial.js lays on it ('grenade' is a grenade); barrels / dummies: floor spots
const SEGMENTS = [
  { name: 'INTAKE', room: [-12, 4, -4, 12], entry: [-8.6, 9.6] },
  { name: 'THE RANGE', room: [-4, 4, 4, 12], entry: [-2.6, 10.5], table: [0, 11.15], items: ['pistol', 'shotgun'], dummies: [[-1.8, 5.7], [0.3, 5.5], [2.2, 5.8]] },
  { name: 'BLADES', room: [4, 4, 12, 12], entry: [5.4, 10.5], table: [8, 11.15], items: ['knife', 'machete', 'katana'], dummies: [[6.0, 6.6], [8.4, 6.1]] },
  { name: 'POWER TOOLS', room: [4, -4, 12, 4], entry: [10.5, 2.6], table: [7.4, 2.95], items: ['chainsaw', 'handsaw', 'bat', 'hammer'], dummies: [[6.2, -1.2], [9.0, -1.8]] },
  { name: 'BLAST BAY', room: [-4, -4, 4, 4], entry: [2.6, -2.5], table: [0, -3.3], items: ['taser', 'flamethrower', 'grenade', 'grenade', 'grenade'], barrels: [[1.6, 1.4], [-1.0, 2.4], [2.9, 2.8]], dummies: [[-2.3, 1.0], [0.6, 2.9]] },
  { name: 'CONTROL ROOM', room: [-12, -4, -4, 4], entry: [-5.4, -2.5], table: [-8, 3.1], items: ['spawngun'], dummies: [[-10, 0.6], [-6.2, 1.0]] },
  { name: 'OUT-PROCESSING', room: [-12, -12, -4, -4], entry: [-10, -5.4] },
];
// The wall screens: one per room, on the wall you face coming in (or by the table). x, z: the
// middle of the glass, on the wall's face; y: its middle; face: the way it looks. The glass is
// w x h and sits `out` off the wall. tutorial.js draws the live picture on the current room's.
const SCREEN = { w: 2.0, h: 1.125, out: 0.13, y: 1.72 };
const SCREENS = [
  { x: -8, z: 4.1, face: '+z' },        // 1 intake: the north wall, under the banner (straight ahead at the start)
  { x: 3.9, z: 7.8, face: '-x' },       // 2 the range: the east wall (ahead as you come in), out of the line of fire
  { x: 11.9, z: 8, face: '-x' },        // 3 blades: the east wall (ahead as you come in), under the room's name
  { x: 8, z: -3.9, face: '+z' },        // 4 power tools: the north wall (ahead as you come in)
  { x: -3.9, z: 0.8, face: '+x' },      // 5 blast bay: the west wall (ahead as you come in), beside the next door
  { x: -11.9, z: 0, face: '+x' },       // 6 control room: the middle of the monitor wall, over the desk
  { x: -10.3, z: -11.9, face: '+z' },   // 7 out-processing: the north wall (ahead as you come in), beside the exit
].map((s, i) => ({ room: i, ...SCREEN, ...s }));
const THROW = { boxS: 2, bottle: 3, mug: 3, soda: 3, soup: 2, paintcan: 1, book: 2, ball: 1, duck: 1 };
const BENCH = { wrench: 1, screwdriver: 1, pliers: 1, drill: 1, ducttape: 1, clamp: 1, utilityknife: 1 };

export default {
  key: 'tutorial', name: 'Tutorial', short: 'Tutorial', hidden: true,
  blurb: 'The Orientation Wing. Where new staff learn the ropes, one locked room at a time.',
  half: 12, ceil: 3.2,
  bg: 0x1c2026,
  hemi: [0xf0f4ff, 0x8a8f99, 2.0], sun: [0xffffff, 1.1],
  verb: { secs: 0.9, wet: 0.24, damp: 0.55 }, amb: 'lab',
  playerStart: [-8.6, 9.6, 0],                       // in the intake room, facing the banner (north)
  dummySpots: [[-1.8, 5.7], [0.3, 5.5], [2.2, 5.8]],  // (unused: the map is BARE, tutorial.js wakes each room's own)
  survivalSpots: [[-11, -11], [-5, -11], [-11, -6.5], [-5, -6.5], [-8, -10.8]],   // (out-processing: the room you'd be in)
  mirror: [-11.87, 1.45, -8.6, 1.8, 2.1],            // the wardrobe mirror, out-processing's west wall (main.js only draws it when it's shown)
  shot: { pos: [-2.6, 1.8, 11.2], look: [2.0, 1.0, 5.5] },
  doors: DOORS, segments: SEGMENTS, screens: SCREENS,
  build(k) {
    const C = this.ceil, fx = new FX(k, A), fx2 = new FX(k, B);
    k.amb = [0x8c98b0, 0.16]; k.itemRef = 0.62;
    const sign = (cell, x, y, z, face, w, h, t = 1) => fx.add('lit', cell, x, y, z, face, w, h, t);
    const sign2 = (cell, x, y, z, face, w, h, t = 1) => fx2.add('lit', cell, x, y, z, face, w, h, t);
    // keep the doorways, the tables and the spots clear of scattered junk
    for (const s of SEGMENTS) {
      k.reserve(s.entry[0], s.entry[1], 0.8);
      for (const [x, z] of [...(s.dummies ?? []), ...(s.barrels ?? [])]) k.reserve(x, z, 0.6);
      if (s.table) k.taken.push({ x0: s.table[0] - 1.3, x1: s.table[0] + 1.3, z0: s.table[1] - 0.8, z1: s.table[1] + 0.8, y0: 0, y1: 3, it: null });
    }
    for (const d of DOORS) k.taken.push({ x0: d.x - 1.2, x1: d.x + 1.2, z0: d.z - 1.2, z1: d.z + 1.2, y0: 0, y1: 3, it: null });
    k.taken.push({ x0: -12, x1: -10.6, z0: -10.2, z1: -7, y0: 0, y1: 3, it: null });   // in front of the mirror
    for (const s of SCREENS) {   // under and in front of each wall screen
      const [R, , N] = FACES[s.face], a = s.w / 2 + 0.15, xs = [s.x - R[0] * a, s.x + R[0] * a, s.x + N[0] * 0.7], zs = [s.z - R[2] * a, s.z + R[2] * a, s.z + N[2] * 0.7];
      k.taken.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: 0, y1: 3, it: null });
    }

    // ------------------------------------------------ floors, ceilings, lights
    const floors = ['tile', 'concrete', 'tile', 'concrete', 'concrete', 'tile', 'tile'];
    const tints = [[0.9, 0.93, 0.96], [0.62, 0.66, 0.72], [0.92, 0.9, 0.9], [0.66, 0.64, 0.6], [0.5, 0.5, 0.52], [0.86, 0.9, 0.96], [0.9, 0.93, 0.96]];
    SEGMENTS.forEach((s, i) => {
      const [x0, z0, x1, z1] = s.room;
      k.floor(x0, z0, x1, z1, floors[i], { tint: tints[i] });
      k.ceiling(x0, z0, x1, z1, 'drywall', { tint: [0.9, 0.93, 0.98] });
      for (const fx_ of [-1.9, 1.9]) for (const fz of [-1.9, 1.9]) k.shoplight((x0 + x1) / 2 + fx_, (z0 + z1) / 2 + fz, { along: 'z', len: 1.5, y: C - 0.25, power: i === 4 ? 2.2 : 2.5, radius: 6.5 });
    });

    // ------------------------------------------------ the walls (one per grid line; doors cut in)
    const BANDS = [[0, 0.12, 'concrete', [0.42, 0.45, 0.5]], [0.12, 1.2, 'tile', [0.96, 0.98, 1.0]], [1.2, C, 'paintedBlock', [0.8, 0.86, 0.88]]];
    const wall = (x0, z0, x1, z1) => {
      const alongX = Math.abs(z1 - z0) < 1e-6, c = alongX ? z0 : x0, s0 = alongX ? x0 : z0, s1 = alongX ? x1 : z1;
      const here = DOORS.filter(d => (alongX ? d.axis === 'x' && Math.abs(d.z - c) < 1e-3 : d.axis === 'z' && Math.abs(d.x - c) < 1e-3) && (alongX ? d.x : d.z) > Math.min(s0, s1) && (alongX ? d.x : d.z) < Math.max(s0, s1));
      const ops = slabWall(k, x0, z0, x1, z1, { bands: BANDS, ops: here.map(d => ({ at: Math.abs((alongX ? d.x : d.z) - s0), w: d.w + 0.04, y0: 0, y1: d.h + 0.02 })) });
      for (const op of ops) casing(k, op, alongX, c, 0.2, 'paint', 0x3a4048, 0.09);
    };
    const E = 0.1;
    wall(-12 - E, 12, 12 + E, 12);                                                  // south
    wall(-12 - E, 4, -4, 4); wall(-4, 4, 4, 4); wall(4, 4, 12 + E, 4);               // intake|control, range|blast, blades|tools
    wall(-12 - E, -4, -4, -4); wall(-4, -4, 4 + E, -4); wall(4, -4, 12 + E, -4);     // control|out-processing, blast bay and tools' north
    wall(-12 - E, -12, -4 + E, -12);                                                // out-processing's north
    wall(-12, -12 - E, -12, 12 + E);                                                // west
    wall(-4, 4, -4, 12); wall(-4, -4, -4, 4); wall(-4, -12 - E, -4, -4);            // intake|range, control|blast, out-processing's east
    wall(4, 4, 4, 12); wall(4, -4, 4, 4);                                           // range|blades, blast|tools
    wall(12, -4 - E, 12, 12 + E);                                                   // east
    // the steel rail where the tiles stop, round every room
    // (in pieces: it stops either side of a doorway)
    const rail = (alongX, c, wallC, a, b) => {
      const gaps = DOORS.filter(d => d.axis === (alongX ? 'x' : 'z') && Math.abs((alongX ? d.z : d.x) - wallC) < 0.01).map(d => alongX ? d.x : d.z).sort((p, q) => p - q);
      let s0 = a;
      for (const m of [...gaps.map(g => [g - d0(), g + d0()]), [b, b]]) {
        const e = Math.min(m[0], b); if (e - s0 > 0.05) k.det.box('steel', 0xb8c0c8, alongX ? e - s0 : 0.02, 0.03, alongX ? 0.02 : e - s0, { x: alongX ? (s0 + e) / 2 : c, y: 1.21, z: alongX ? c : (s0 + e) / 2 });
        s0 = Math.max(s0, m[1]);
      }
    };
    const d0 = () => DOOR_W / 2 + 0.12;
    for (const s of SEGMENTS) {
      const [x0, z0, x1, z1] = s.room;
      rail(true, z0 + 0.11, z0, x0 + 0.1, x1 - 0.1); rail(true, z1 - 0.11, z1, x0 + 0.1, x1 - 0.1);
      rail(false, x0 + 0.11, x0, z0 + 0.1, z1 - 0.1); rail(false, x1 - 0.11, x1, z0 + 0.1, z1 - 0.1);
    }
    // a notice by each door: wait for the buzz
    sign2('buzz', -4.11, 1.55, 9.3, '-x', 0.5, 0.25);

    // ------------------------------------------------ the tables (tutorial.js lays each lesson's kit on them)
    const table = (x, z, tint) => {
      k.det.box('steel', 0xc8ced6, 2.0, 0.04, 0.7, { x, y: 0.88, z, b: 0.006 });
      k.det.box('paint', tint, 1.9, 0.06, 0.6, { x, y: 0.83, z });
      for (const dx of [-0.92, 0.92]) for (const dz of [-0.3, 0.3]) k.det.box('steel', 0x8a9098, 0.05, 0.8, 0.05, { x: x + dx, y: 0.4, z: z + dz });
      k.det.box('paint', tint, 1.84, 0.03, 0.56, { x, y: 0.22, z });
      k.solid(x - 1, 0, z - 0.35, x + 1, 0.9, z + 0.35);
    };
    const TT = [0, 0x8a2a24, 0x2a2e34, 0xb86a1a, 0x4a4e2a, 0x2a4a7a];
    SEGMENTS.forEach((s, i) => { if (s.table) table(s.table[0], s.table[1], TT[i]); });

    // ------------------------------------------------ 1. INTAKE: posters, a crate to climb, the rules
    sign('banner', -8, 2.78, 4.11, '+z', 3.6, 0.675);   // (high: the wall screen's under it)
    sign2('intake', -11.89, 2.65, 8.1, '+x', 1.4, 0.35);
    sign('controls', -11.89, 1.65, 7.0, '+x', 1.5, 1.0);
    sign('keys', -11.89, 1.65, 9.2, '+x', 1.5, 1.0);
    sign('rules', -9.2, 1.6, 11.89, '-z', 0.9, 0.9);
    sign('days', -6.4, 1.75, 11.89, '-z', 1.0, 0.375);
    k.place('crate', -6.2, 0, 6.0, 0.3); k.place('crate', -5.3, 0, 6.4, -0.2);
    k.det.box('wood2', 0xc8a070, 1.6, 0.04, 0.36, { x: -9.6, y: 0.45, z: 4.55, b: 0.006 });   // a bench along the north wall
    for (const x of [-10.25, -8.95]) k.det.box('steel', 0x8a9098, 0.04, 0.43, 0.3, { x, y: 0.215, z: 4.55 });
    k.solid(-10.4, 0, 4.37, -8.8, 0.47, 4.73);
    k.place('bin', -11.5, 0, 11.4, 0.3); k.place('chair', -6.0, 0, 10.9, 2.4);

    // ------------------------------------------------ 2. THE RANGE: targets, sandbags, the firing line
    sign('range', 0, 2.65, 4.11, '+z', 1.6, 0.4);
    for (const x of [-2.4, 0, 2.4]) sign('target', x, 1.35, 4.112, '+z', 0.8, 1.0);
    for (let x = -3.6; x < 3.6 - 0.01; x += 0.55) fx.add('lit', 'hazard', x + 0.275, 0.004, 8.3, 'up', 0.55, 0.1);
    fx.add('lit', 'line', 0, 0.005, 8.75, 'up', 2.4, 0.4, 0.95);
    for (let x = -3.85; x < 3.9; x += 0.62) for (const [y, dz] of [[0.09, 0], [0.27, 0.06]]) k.det.box('plastic', 0xa89a72, 0.58, 0.17, 0.36, { x: x + (y > 0.1 ? 0.31 : 0), y, z: 4.36 + dz, b: 0.07 });
    k.solid(-4, 0, 4.1, 4, 0.36, 4.58);
    k.decal('oldblood', -0.6, 0, 6.2, 'floor', 1.4, 1.0, 0.6, 0.35); k.decal('drain', 0.8, 0, 6.6, 'floor', 0.45, 0.45);
    k.place('cone', 3.4, 0, 8.0, 0.2); k.place('cone', -3.4, 0, 8.0, 1.1);

    // ------------------------------------------------ 3. BLADES: butcher's tiles, a drain, the warning
    sign2('blades', 11.89, 2.65, 8, '-x', 1.4, 0.35);
    k.decal('drain', 7.2, 0, 7.2, 'floor', 0.45, 0.45); k.decal('oldblood', 7.0, 0, 6.8, 'floor', 1.8, 1.2, 1.3, 0.45); k.decal('oldblood', 10.6, 0, 9.0, 'floor', 0.8, 0.6, 0.4, 0.3);
    k.place('bucket', 11.3, 0, 11.3, 0.4); k.place('bin', 4.6, 0, 7.0, 0.3);
    // a row of meat hooks along the east wall
    // (in the corner, clear of the wall screen)
    k.det.box('steel', 0x9aa0a8, 0.05, 0.05, 2.0, { x: 11.6, y: 2.6, z: 10.45 });
    for (let z = 9.65; z <= 11.3; z += 0.55) k.det.box('steel', 0x7a8088, 0.015, 0.26, 0.015, { x: 11.6, y: 2.44, z });
    for (const z of [9.5, 11.4]) k.det.box('steel', 0x7a8088, 0.3, 0.03, 0.03, { x: 11.75, y: 2.6, z });

    // ------------------------------------------------ 4. POWER TOOLS: the workbench, the saw warning
    sign2('tools', 11.89, 2.65, -1.0, '-x', 1.4, 0.35);
    const wb = k.place('workbench', 11.9, 0, 0.8, -HP, { back: true });
    k.fillShelf(wb, BENCH, 0.8, { levels: [0] });
    sign('warnsaw', 11.89, 1.75, -2.6, '-x', 0.5, 0.5);
    k.place('pallet', 5.0, 0, -3.2, 0.1); k.place('tyre', 11.2, 0, -3.3, 0);
    k.decal('oil', 8.0, 0, 0.2, 'floor', 1.4, 1.0, 0.4, 0.5); k.decal('oldblood', 6.6, 0, -1.6, 'floor', 1.0, 0.8, 2.0, 0.35);

    // ------------------------------------------------ 5. BLAST BAY: scorched concrete, a shelf of throwables
    sign2('blast', 0, 2.65, -3.89, '+z', 1.6, 0.4);
    sign('warnboom', 3.89, 1.6, 0.6, '-x', 0.3, 0.6);
    sign('throw', -2.6, 2.6, 3.89, '-z', 1.4, 0.35);
    const sh = k.place('metalshelf', -2.6, 0, 3.9, PI, { back: true });
    k.fillShelf(sh, { boxM: 2, boxS: 2, bucket: 1 }, 0.9, { levels: [0] }); k.fillShelf(sh, THROW, 0.75, { levels: [1, 2, 3] });
    for (const [x, z, s] of [[1.4, 1.6, 2.2], [-1.2, 2.2, 1.6], [2.6, -0.4, 1.4], [-2.6, 0.2, 1.2]]) k.decal('scorch', x, 0, z, 'floor', s, s, x, 0.85);
    k.decal('scorch', 3.89, 1.4, 2.4, '-x', 1.6, 1.4, 0, 0.6); k.decal('scorch', -3.89, 0.9, 2.95, '+x', 1.4, 1.2, 0, 0.5);
    // hazard stripes round the blast area
    for (let x = -3.4; x < 3.4 - 0.01; x += 0.55) fx.add('lit', 'hazard', x + 0.275, 0.004, -1.4, 'up', 0.55, 0.1);

    // ------------------------------------------------ 6. CONTROL ROOM: screens, buttons, a desk
    sign2('control', -11.89, 2.65, 0, '+x', 1.4, 0.35);
    k.det.box('paint', 0x2a2e34, 0.7, 0.76, 2.6, { x: -11.5, y: 0.38, z: 0, b: 0.01 });
    k.solid(-12, 0, -1.3, -11.15, 0.76, 1.3);
    for (const [z, y] of [[-1.75, 1.4], [-1.75, 1.9], [1.75, 1.4], [1.75, 1.9]]) {   // (round the big wall screen)
      k.det.box('paint', 0x15181c, 0.08, 0.48, 0.84, { x: -11.82, y, z });
      fx2.add('glow', 'screen', -11.77, y, z, '+x', 0.78, 0.42, 0.9);
    }
    fx2.add('glow', 'panel', -11.14, 0.77, 0, 'up', 0.5, 0.25, 0.8);
    k.place('chair', -10.4, 0, 0.2, -HP);

    // ------------------------------------------------ 7. OUT-PROCESSING: the wardrobe, the mirror, the way out
    sign2('final', -4.11, 2.65, -8, '-x', 1.4, 0.35);
    sign('wardrobe', -11.89, 2.75, -8.6, '+x', 1.4, 0.35);
    sign('mirrornote', -11.888, 1.75, -7.2, '+x', 0.36, 0.18);
    const lockers = (z0, n) => {
      const w = 0.42, d = 0.48, hh = 1.86, x = -12 + 0.1 + d / 2;
      for (let i = 0; i < n; i++) {
        const z = z0 + w / 2 + i * w, tint = [0x2a5a9a, 0x2f6aa8, 0x24508a][i % 3];
        k.det.box('paint', tint, d, hh, w - 0.01, { x, y: hh / 2 + 0.1, z, b: 0.004 });
        k.det.box('slots', tint, 0.01, 0.14, w * 0.6, { x: x + d / 2, y: hh - 0.05, z, b: 0 });
        k.det.box('chrome', 0xd8dce0, 0.03, 0.12, 0.02, { x: x + d / 2 + 0.01, y: 1.05, z: z + w * 0.3 });
      }
      k.det.box('paint', 0x2a2e34, d - 0.04, 0.1, n * w, { x, y: 0.05, z: z0 + n * w / 2 });
      k.solid(-11.9, 0, z0, -11.9 + d, hh + 0.1, z0 + n * w);
    };
    lockers(-11.8, 4); lockers(-6.8, 4);
    sign('exit', -8, 2.64, -11.89, '+z', 0.5, 0.25);
    fx.add('glow', 'exit', -8, 2.64, -11.888, '+z', 0.5, 0.25, 0.95);
    k.lamp(-8, 2.55, -11.5, 0x40ff80, 0.16, 2.2);
    // beyond the exit: a short bright corridor out (you never get to walk it: the tutorial's over by then)
    k.floor(-8.9, -14.6, -7.1, -12.1, 'tile', { tint: [0.9, 0.93, 0.96] });
    k.ceiling(-8.9, -14.6, -7.1, -12.1, 'drywall', { tint: [0.95, 0.97, 1] });
    for (const x of [-8.95, -7.05]) k.det.box('paintedBlock', 0xd8dde2, 0.1, C, 2.6, { x, y: C / 2, z: -13.35 });
    k.det.box('paintedBlock', 0xe8ecef, 1.8, C, 0.1, { x: -8, y: C / 2, z: -14.65 });
    k.shoplight(-8, -13.4, { along: 'z', len: 1.2, y: C - 0.25, power: 3.2, radius: 4 });
    k.place('extinguisher', -6.6, 0, -11.75, 0);
    k.place('bin', -4.6, 0, -11.4, 0.3);

    // ------------------------------------------------ the wall screens (tutorial.js puts the live picture on the glass)
    // A slim industrial monitor on a wall bracket: steel plate and arms, a dark shell, a bezel
    // with a thicker chin (a maker's plate and a green status LED on it), and its cables dropping
    // to a steel outlet box at skirting height. The glass shows the room's standby picture.
    for (const s of SCREENS) {
      const [R, , N] = FACES[s.face], alongX = Math.abs(R[0]) > 0.5, W = s.w, H = s.h, y = s.y;
      const at = (a, yy, d) => ({ x: s.x + R[0] * a + N[0] * d, y: yy, z: s.z + R[2] * a + N[2] * d });
      const P = (a, yy, d) => { const p = at(a, yy, d); return [p.x, p.y, p.z]; };
      const box = (skin, tint, a, yy, d, w, h, dep, o = {}) => k.det.box(skin, tint, alongX ? w : dep, h, alongX ? dep : w, { ...at(a, yy, d), ...o });
      const SIDE = 0.04, TOP = 0.04, CHIN = 0.075, FRONT = 0.145;
      box('steel', 0x5a6068, 0, y, 0.006, 0.42, 0.32, 0.012);                       // wall plate
      for (const dy of [-0.1, 0.1]) box('steel', 0x3a3f46, 0, y + dy, 0.042, 0.32, 0.036, 0.06);   // the arms
      for (const da of [-0.17, 0.17]) for (const dy of [-0.12, 0.12]) box('chrome', 0xc8ccd0, da, y + dy, 0.013, 0.018, 0.018, 0.006);   // bolts
      box('paint', 0x262a30, 0, y - (CHIN - TOP) / 2, 0.096, W + 2 * SIDE - 0.02, H + TOP + CHIN - 0.02, 0.052, { b: 0.014 });   // the shell
      const fd = (0.12 + FRONT) / 2, fdep = FRONT - 0.12;
      box('plastic', 0x17191d, 0, y + H / 2 + TOP / 2, fd, W + 2 * SIDE, TOP, fdep, { b: 0.006 });          // bezel: top
      box('plastic', 0x17191d, 0, y - H / 2 - CHIN / 2, fd, W + 2 * SIDE, CHIN, fdep, { b: 0.008 });        // the chin
      for (const sg of [-1, 1]) box('plastic', 0x17191d, sg * (W / 2 + SIDE / 2), y, fd, SIDE, H, fdep, { b: 0.006 });   // sides
      box('steel', 0x9aa2aa, -W / 2 + 0.2, y - H / 2 - CHIN / 2, FRONT + 0.002, 0.2, 0.026, 0.004);        // maker's plate
      box('rubber', 0x2a2c30, W / 2 - 0.3, y - H / 2 - CHIN / 2, FRONT + 0.002, 0.16, 0.02, 0.004);        // the buttons
      // the cables: a fat black power lead and a thin grey data lead, looping down into the outlet box
      const ca = W / 2 - 0.34, by = y - H / 2 - CHIN;
      k.det.tube('rubber', 0x1c1c1e, [P(ca, by + 0.04, 0.09), P(ca + 0.02, by - 0.12, 0.07), P(ca + 0.07, by - 0.4, 0.035), P(ca + 0.09, 0.62, 0.026), P(ca + 0.09, 0.34, 0.03)], 0.009, { n: 24, seg: 6 });
      k.det.tube('rubber', 0x6a6e74, [P(ca - 0.05, by + 0.04, 0.09), P(ca - 0.04, by - 0.13, 0.07), P(ca + 0.02, by - 0.42, 0.032), P(ca + 0.04, 0.62, 0.024), P(ca + 0.04, 0.34, 0.028)], 0.0055, { n: 24, seg: 6 });
      box('galv', 0xc0c4c8, ca + 0.065, 0.27, 0.028, 0.16, 0.13, 0.056, { b: 0.006 });                    // the outlet box
      box('chrome', 0xd8dce0, ca + 0.065, 0.27, 0.057, 0.1, 0.07, 0.003);
      // it's solid (nothing goes through it), its standby picture, its LED, and the glow round it
      const lo = at(-(W / 2 + SIDE), 0, 0), hi = at(W / 2 + SIDE, 0, FRONT);
      k.solid(Math.min(lo.x, hi.x), y - H / 2 - CHIN, Math.min(lo.z, hi.z), Math.max(lo.x, hi.x), y + H / 2 + TOP, Math.max(lo.z, hi.z));
      const g0 = at(0, y, s.out); fx2.add('glow', 'idle' + s.room, g0.x, y, g0.z, s.face, W, H, 0.92);
      const l0 = at(W / 2 - 0.08, y - H / 2 - CHIN / 2, FRONT + 0.003); fx2.add('glow', 'led', l0.x, l0.y, l0.z, s.face, 0.024, 0.024, [0.35, 1.0, 0.5]);
      const h0 = at(0, y, 0.016); fx2.add('add', 'halo', h0.x, y, h0.z, s.face, W + 1.3, H + 1.0, [0.06, 0.075, 0.1]);
    }

    k.finish();
    fx.build(); fx2.build();
  },
};
