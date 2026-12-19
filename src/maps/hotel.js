// THE ALDERMERE: a grand old city hotel, twenty floors over a basement, and a lift that works. You start in the
// lobby. Call the lift (the plate between the two cars), step in, press a floor; the doors shut, the car climbs
// past the glass with the city dropping away, and the doors open on that floor. Only the floor you're on is
// built: the next one is laid out and lit a slice at a time while you ride (hotel_bake.js), and swapped in when
// the car arrives (main.js: rekit). Everything that rides with you (what you hold, what's in the car) comes along.
//   hotel_floors.js  the shell, the lift hall, the stairs, the guest floors and their looks
//   hotel_public.js  the basement, the lobby, the restaurant, the ballroom, the pool and gym, the penthouse, the roof
//   hotel_rooms.js   a guest room, from its number      hotel_furn.js  the furniture      hotel_tex.js  the pictures
//   hotel_crime.js   room 1313                           hotel_lift.js  the lift            hotel_city.js the city outside
import * as THREE from '../../vendor/three.module.js';
import { MapKit } from '../mapkit.js?v=65';
import { setCeil } from '../physics.js?v=65';
import { Sheet } from './hotel_tex.js?v=65';
import { rnd } from './hotel_rooms.js?v=65';
import { LEVELS, ELEV, CX, Lift, inCar } from './hotel_lift.js?v=65';
import { City } from './hotel_city.js?v=65';
import { bakeJob } from './hotel_bake.js?v=65';
import * as FL from './hotel_floors.js?v=65';
import * as PUB from './hotel_public.js?v=65';
import { crimeSuite, Bombs, crimeFolk, crimeTools, inSuite, SUITE } from './hotel_crime.js?v=65';
const PI = Math.PI, HP = PI / 2;
const LOBBY = 1, HALF = 16, CAR = [CX, -11.0, PI];

// ---- the floors the theme table doesn't cover, and the special rooms on themed ones
const THIRTEEN = {
  name: 'thirteen', corrWall: 'h_damaskRed', corrCarpet: 'c_burgundy', roomWall: 'p_dim', roomCarpet: 'c_brown', light: 'flush', lightCol: 0xffb880, lightPow: 0.75, lightGap: 3.4,
  trim: 0x2a1a14, art: 'land', doorStyle: 'panel', doorTint: 0x4a2a1a, plate: 0x8a7040, nook: 'chairs', open: 3, guests: 1, deadEnd: 10.608, signBg: 0x1a0c0a, signInk: 0xc8a060,
  frame: 0x1a1010, chair: 0x4a1a1a, accent: 0x4a1a1a, curtain: 0x4a1a1a, amb: [0x6a5850, 0.11], state: r => r() < 0.5 ? 'lived' : 'messy',
  dress: ctx => { crimeSuite(ctx); for (let i = 0; i < 5; i++) ctx.k.decal(['grime', 'water', 'oldblood'][i % 3], -12 + i * 4.5, 0.01, (i % 2 - 0.5) * 0.8, 'floor', 0.7, 0.5, i, 0.45); },
};
const theme = n => {
  const T = n === 13 ? THIRTEEN : FL.THEMES[n];
  if (n === 14) return { ...T, special: { 1402: { build: PUB.honeymoon, kind: 'honey' } } };
  if (n === 11) return { ...T, special: { 1104: { build: PUB.office }, 1106: { build: PUB.office }, 1105: { build: PUB.office } } };
  return T;
};
const CEIL = { B: 3.2, 1: 4.4, 2: 3.2, 3: 4.2, 4: 4.0, 20: 3.3, R: 2.9 };
const ceilOf = lv => { const L = LEVELS[lv]; return CEIL[L] ?? theme(+L)?.ceil ?? 2.75; };
const roofCeil = lv => LEVELS[lv] === 'R' ? 40 : ceilOf(lv);

// ---- one floor, built into kit k (not lit yet)
function buildLevel(k, lv, lift) {
  const L = LEVELS[lv], n = +L;
  const ctx = { k, S: new Sheet(), r: rnd(lv * 7919 + 1928), lv, folk: [], glass: [], dyn: new THREE.Group(), anim: [], ceil: ceilOf(lv), cw: 1.1, T: null };
  ctx.dyn.name = 'hotel:floor:' + L;
  k.step = 0.55; k.itemRef = 0.55; k.lightCell = 0.7; k.lightYs = [0.15, 0.8, 1.5, 2.2]; k.amb = [0x8a8070, 0.2];
  if (L === 'B') PUB.basement(ctx);
  else if (L === '1') PUB.lobby(ctx);
  else if (L === '2') PUB.restaurant(ctx);
  else if (L === '3') PUB.ballroom(ctx);
  else if (L === '4') PUB.pool(ctx);
  else if (L === '20') PUB.penthouse(ctx);
  else if (L === 'R') PUB.roof(ctx);
  else {
    const T = ctx.T = theme(n);
    if (n === 13) ctx.dark = { has: x => Math.round((x + 13.25) / 3.4) % 3 === 1 };
    FL.guestFloor(ctx, T);
  }
  ctx.T ??= { corrWall: 'p_cream', roomWall: 'p_cream', doorStyle: 'panel', doorTint: 0xf0ece0 };
  lift.solids(k);
  if (lv === 13) { ctx.bombs = new Bombs(); ctx.bombs.build(ctx.dyn); }
  return ctx;
}
// after the bake: the glass in the windows, the signs (lit by the bake), the lift's landing doors in the floor's light
function finishLevel(ctx, k, lift) {
  if (ctx.glass.length) {
    const P = [], I = [];
    for (const g of ctx.glass) {
      const b = P.length / 3, q = (u, y) => g.alongX ? [u, y, g.c] : [g.c, y, u];
      for (const [u, y] of [[g.a, g.y0], [g.b, g.y0], [g.b, g.y1], [g.a, g.y1]]) P.push(...q(u, y));
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x8aa0b8, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.name = 'hotel:glass'; m.renderOrder = 4; ctx.dyn.add(m);
  }
  ctx.signs = ctx.S.mesh(k); ctx.dyn.add(ctx.signs);
  const c = new THREE.Color(); k.lightAt(CX, 1.2, -9.6, c); lift.dress(ctx.T?.liftDoor ?? 0x9a9ea4, c.multiplyScalar(1.6));
}
function disposeLevel(ctx) {
  if (!ctx) return;
  ctx.dyn.removeFromParent();
  ctx.dyn.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
  ctx.bombs?.dispose();
}

// the hotel's own state (main.js copies the map's object: the methods below keep `this` as that copy)
const H = { self: null, io: null, g: null, rekit: null, lift: null, city: null, root: null, cur: null, kit: null, level: LOBBY, next: null, elev: 0, rekitting: false, crims: new Set(), seen: 0, t: 0 };

const HOTEL = {
  key: 'hotel', kit: true, name: 'THE ALDERMERE', short: 'Hotel',
  blurb: 'a grand old hotel: twenty floors, a basement and a roof, a lift that runs, and a suite on 13 you should stay out of',
  half: HALF, ceil: 4.4, seed: 1928,
  bg: 0x04060c, fog: null, hemi: [0xffe4c8, 0x3a3028, 1.05], sun: [0xffd8b0, 0.45],
  verb: { secs: 0.9, wet: 0.12, damp: 0.55 }, amb: null,
  playerStart: [0, 8.2, 0], dummySpots: [], survivalSpots: [[-3, 5], [3, 5], [0, 2], [-5, 8], [5, 8], [10, 4]],
  shot: { pos: [0, 1.7, 9.0], look: [0, 1.6, -4] },
  doorStyle: { style: 'panel', tint: 0xf0ece0 },
  folkN: 26, folkFar: [13, 8],
  // ---- built by main.js (setMap): the lobby, the lift, the city
  build(k) {
    H.self = this; H.level = LOBBY; H.elev = ELEV[LOBBY]; H.next = null; H.crims = new Set();
    window.lab?.BARE?.add('hotel');   // (no weapon table and no test dummies: it's a hotel)
    const root = H.root = new THREE.Group(); root.name = 'hotel:root'; k.group.add(root);
    const lift = H.lift = new Lift(API); lift.build(root);
    H.city = new City(); root.add(H.city.group);
    const ctx = H.cur = buildLevel(k, LOBBY, lift); H.kit = k; root.add(ctx.dyn);
    this.doorStyle = { style: 'panel', tint: 0xf0ece0 };
  },
  attach(io) { H.io = io; if (H.cur && !H.cur.signs) finishLevel(H.cur, H.kit, H.lift); H.city?.update(H.elev, io.headPos()); },
  guardIO(g) { H.g = g; },
  rekitIO(fn) { H.rekit = fn; },
  // ---- the people on this floor (main.js asks after a reset and after each ride)
  folk() {
    const out = [...(H.cur?.folk ?? [])];
    if (!H.rekitting) {   // a reset: the lift back to calm on this floor, a ride half-done thrown away, the bombs re-armed
      if (H.next) { disposeKit(H.next); H.next = null; }
      H.lift?.reset(H.level); H.elev = ELEV[H.level];
      H.cur?.bombs?.reset(); H.seen = 0;
      if (H.level !== LOBBY && window.lab?.START) Object.assign(window.lab.START, { x: CAR[0], z: CAR[1], yaw: CAR[2] });
    }
    H.crims = new Set();
    if (H.level === 13) { crimeFolk({ folk: out, r: Math.random }, H.g, H); crimeTools(H.g); }
    return out;
  },
  // ---- each frame: the lift, the next floor's bake, the city, the water, the bombs, the two men in 1313
  frame(t, dt) {
    const io = H.io; if (!io || !H.lift) return;
    dt = Math.min(dt, 0.1); H.t = t;
    if (H.next && !H.next.job.done) H.next.job.step(io.inVR() ? 4 : 9);
    H.lift.frame(dt, io.inVR() ? io.hands().filter(h => h.ctrl) : []);
    H.city.update(H.lift.state === 'moving' ? H.lift.carY : H.elev, io.headPos());
    for (const f of H.cur?.anim ?? []) f(t);
    H.cur?.bombs?.frame(t, dt, (c, R) => window.lab?.blast?.(c, R));
    if (H.level === 13 && H.crims.size) this.watch(dt);
  },
  // they notice you: in the suite with a clear line to one of them, or right at the door; then they both come
  watch(dt) {
    const head = H.io.headPos(), lab = window.lab;
    let seen = false;
    for (const d of H.crims) {
      if (!d.alive || !d.folk || d.folk.fighting) continue;
      const p = d.p.head.pos, dist = Math.hypot(p.x - head.x, p.z - head.z);
      if ((inSuite(head) && dist < 9 && !(lab?.wallsBetween?.(head, p) > 0)) || dist < 2.2) seen = true;
    }
    H.seen = seen ? H.seen + dt : Math.max(0, H.seen - dt * 0.5);
    if (H.seen > 0.9) for (const d of H.crims) if (d.alive && d.folk && !d.folk.fighting) { d.folk.struck = true; d.folk.fear = 1.2; }
  },
  use(o, d, max) { return H.lift?.use(o, d, max) ?? false; },
  shotAt(o, d, t) { H.cur?.bombs?.shot(o, d, t); },
  clean() {
    if (H.next) { disposeKit(H.next); H.next = null; }
    disposeLevel(H.cur); H.cur = null;
    H.lift?.dispose(); H.lift = null; H.city?.dispose(); H.city = null;
    H.root?.removeFromParent(); H.root = null; H.kit = null; H.crims = new Set();
  },
};

// ---- what the lift needs from the hotel
const API = {
  head: () => H.io.headPos(),
  // the doors are shutting on a ride to lv: lay that floor out now and start lighting it
  prepare(lv) {
    if (H.next?.lv === lv) return;
    if (H.next) disposeKit(H.next);
    const group = new THREE.Group(); group.name = 'hotel:kit:' + LEVELS[lv];
    const k = new MapKit(group, [], { half: HALF, ceil: ceilOf(lv), seed: 1928 + lv });
    const ctx = buildLevel(k, lv, H.lift);
    H.next = { lv, k, ctx, job: bakeJob(k) };
  },
  depart() { },
  ready: () => !!H.next?.job.done && H.next.lv === H.lift.target,
  elev(y) { H.elev = y; },
  moved() { if (H.io?.world) H.io.world._gridOf = null; },
  // the car's at lv and it's lit: swap the floors over (main.js rekit carries you and the car's load across)
  arrive(lv) {
    const n = H.next; if (!n || n.lv !== lv) return;
    H.next = null;
    finishLevel(n.ctx, n.k, H.lift);
    const old = H.cur; H.cur = n.ctx; H.kit = n.k; H.level = lv; H.elev = ELEV[lv];
    disposeLevel(old); H.root.add(n.ctx.dyn);
    const c = roofCeil(lv); setCeil(c); if (H.io?.gore) H.io.gore.wallH = Math.min(c, 6);
    const T = n.ctx.T; if (H.self) H.self.doorStyle = { style: T?.doorStyle ?? 'panel', tint: T?.doorTint ?? 0xf0ece0 };
    if (window.lab?.START) Object.assign(window.lab.START, { x: CAR[0], z: CAR[1], yaw: CAR[2] });
    H.seen = 0;
    H.rekitting = true;
    try { H.rekit?.(n.k, p => inCar(p)); } catch (e) { console.error(e); }
    H.rekitting = false;
    H.city.group.visible = LEVELS[lv] !== 'B';
  },
};
function disposeKit(n) { n.k.group.traverse(o => { if (o.name?.startsWith('items:')) o.dispose?.(); else o.geometry?.dispose(); }); disposeLevel(n.ctx); }

export default HOTEL;
export { H as hotelState };   // (for the test harness: wip/hotelboot.js)
