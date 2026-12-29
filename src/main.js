import * as THREE from '../vendor/three.module.js';
import { World, Particle, HALF, setHalf, WALL_H, TICK, segSeg, setCeil, CEIL } from './physics.js?v=66';
import { Dummy, faceTex, BEAT, HOLD } from './ragdoll.js?v=66';   // [club2] HOLD
import { Gore } from './gore.js?v=66';
import { bakeInsides, BodyBlood, Soak, stumpGeos, stumpMats, shardGeo, rawBoneMat, wrapWound, woundMats } from './insides.js?v=66';
import { Injuries, readHit, LIMBS, isArm } from './injury.js?v=66';
import { makeToolMats, buildHammer, buildSaw } from './handtools.js?v=66';
import { hasWeapon, buildWeapon, NEW_WEAPONS } from './weapons.js?v=66';
import { setCutRenderer, warmCuts } from './cut.js?v=66';
import { Front } from './front.js?v=72';
import { MapKit, setItemTransform, haloTexture } from './mapkit.js?v=66';
import { Items } from './items.js?v=66';
import * as AV from './avatar.js?v=66';
import * as GR from './grip.js?v=66';
import * as MU from './muscle.js?v=66';   // [body2] people you can get hold of
import * as RL from './reload.js?v=66';
import * as TZ from './taser.js?v=66';
import * as TVM from './tv.js?v=66';
import { sfx, music, club } from './audio.js?v=66';
import { score } from './score.js?v=66';
import * as NB from './grenade.js?v=66';
import { Explosions } from './explode.js?v=66';
import { Muzzle } from './muzzle.js?v=66';
import { Life } from './life.js?v=66';
import { net, SHIRTS, host as netHost, join as netJoin, send, sendPose, updateVoices, setMuted } from './net.js?v=66';
import * as DR from './drinks.js?v=66';   // [club2] drinks, money and getting drunk
import * as PH from './phone.js?v=66';   // [v65] your phone (right breast pocket; Y on a flat screen)
import * as MODS from './mods.js?v=66';   // [v66] mods from mod.io (maps, props, music), got on the phone
import { addPropKind, dropPropKind, PROP_KINDS, propParts } from './props.js?v=66';
import * as TUT from './tutorial.js?v=68';
import { Doors, doorwaySpecs } from './doors.js?v=66';
import * as COOL from './cool.js?v=66';
import * as ALIVE from './alive.js?v=66';
import * as MOVES from './moves.js?v=66';
import * as TOYS from './toys.js?v=66';
import * as MACH from './machines.js?v=66';   // [v71] impact freeze and the rest of the fight's feel
import * as BOSS from './bosses.js?v=66';   // [v71]
import * as REPLAY from './replay.js?v=66';   // [v71] the kill replay
import * as STORY from './story.js?v=66';   // [v72] story mode
import * as JOBS from './jobs.js?v=66';   // [v71] contracts and the daily
import * as MEM from './mem.js?v=66';   // [mem] giving the graphics card its memory back

const V3 = THREE.Vector3;
const NEG_Z = new V3(0, 0, -1), UP = new V3(0, 1, 0);
const $ = id => document.getElementById(id);

// ------------------------------------------------------------ renderer / scene
const canvas = $('view');
// boot.js made the renderer (and put you in VR) and is showing the loading screen;
// each big step below hands it a frame first so the progress bar moves.
const BOOT = window.__boot ?? {};
const renderer = BOOT.renderer ?? new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false });
if (!BOOT.renderer) { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); }
const step = (k, what) => BOOT.step?.(k, what);
await step(0.06, 'Sharpening the tools');
makeToolMats(renderer);
await step(0.14, 'Painting the insides');
bakeInsides(renderer);   // draw the textures for wounds, organs and cut faces
await step(0.32, 'Preparing the cuts');
setCutRenderer(renderer); warmCuts();
await step(0.4, 'Growing your hands');
AV.initAvatar(renderer);   // build and paint the realistic hands, body and head (cached after the first time)
await step(0.55, 'Building the world');

const scene = new THREE.Scene();
const life = new Life(scene);   // birds, flies, rats, moths (life.js)
scene.background = new THREE.Color(0x20242b);
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 100);
camera.rotation.order = 'YXZ';
camera.position.set(0, 1.65, 0);
rig.add(camera);
rig.position.set(0, 0, 1.5);

const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 2.4); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(3, 8, 5); scene.add(sun);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------ maps
// Every map shares the same 16 x 16 m play space; they differ in looks,
// lighting and the solid boxes (crates etc.) standing in it.
function tiled(tex, rx, ry) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry); return tex; }
function noiseTex(base, spread, extra) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = Math.floor(Math.random() * spread);
      g.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},${v / 255})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
    extra?.(g, w, h);
  });
}
function addFloor(g, mat) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), mat);
  floor.rotation.x = -Math.PI / 2; g.add(floor);
}
function addWalls(g, height, mat, stripe) {
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, height), mat);
    wall.position.set(-Math.sin(a) * HALF, height / 2, -Math.cos(a) * HALF); wall.rotation.y = a; g.add(wall);
    if (stripe) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 0.12), stripe);
      st.position.set(-Math.sin(a) * (HALF - 0.01), 0.06, -Math.cos(a) * (HALF - 0.01)); st.rotation.y = a; g.add(st);
    }
  }
}
// solid box you can't walk or shoot through; returns its collision AABB
function addBlock(g, boxes, mat, x, y, z, w, h, d) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z); g.add(m);
  boxes.push({ min: new V3(x - w / 2, y, z - d / 2), max: new V3(x + w / 2, y + h, z + d / 2) });
}

function addSky(g, night) {
  if (night) {
    const starPos = [];
    for (let i = 0; i < 600; i++) { const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.4; starPos.push(Math.cos(a) * Math.cos(e) * 90, Math.sin(e) * 90, Math.sin(a) * Math.cos(e) * 90); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, sizeAttenuation: true, fog: false })));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf2f0e0, fog: false }));
    moon.position.set(-35, 55, -55); g.add(moon);
    const cloud = new THREE.MeshBasicMaterial({ color: 0x1c2232, fog: false });
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 5, 10, 8), cloud); c.scale.y = 0.3; c.position.set((Math.random() - 0.5) * 140, 34 + Math.random() * 10, (Math.random() - 0.5) * 140); g.add(c); }
  } else {
    const cloud = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(6 + Math.random() * 5, 10, 8), cloud); c.scale.y = 0.3; c.position.set((Math.random() - 0.5) * 140, 32 + Math.random() * 12, (Math.random() - 0.5) * 140); g.add(c); }
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff6c0, fog: false }));
    sunBall.position.set(40, 70, 30); g.add(sunBall);
  }
}
const MAPS = {
  lab: {
    amb: 'lab', name: 'Lab', verb: { secs: 1.3, wet: 0.32, damp: 0.6 }, bg: 0x20242b, hemi: [0xffffff, 0x8a8f99, 2.4], sun: [0xffffff, 1.4], wallH: WALL_H,
    build(g) {
      const tile = tiled(canvasTex(256, 256, (c, w, h) => {
        c.fillStyle = '#c9cdd3'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#9aa0a8'; c.lineWidth = 4; c.strokeRect(0, 0, w, h);
        c.strokeStyle = '#b7bcc3'; c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
      }), HALF, HALF);
      addFloor(g, new THREE.MeshLambertMaterial({ map: tile }));
      const wallTex = tiled(canvasTex(256, 256, (c, w, h) => {
        c.fillStyle = '#e6e9ed'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#cfd4da'; c.lineWidth = 3; c.strokeRect(0, 0, w, h);
      }), HALF, WALL_H / 2);
      addWalls(g, WALL_H, new THREE.MeshLambertMaterial({ map: wallTex }), new THREE.MeshBasicMaterial({ color: 0xe8792b }));
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ color: 0x8d939c }));
      ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; g.add(ceil);
      addMirror(g, -HALF + 0.03, 1.5, -1.4, 3.0, 2.2);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      for (const x of [-4, 4]) for (const z of [-4, 4]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.5), lampMat);
        lamp.position.set(x, WALL_H - 0.03, z); g.add(lamp);
      }
    },
  },
  warehouse: {
    amb: 'warehouse', name: 'Warehouse', verb: { secs: 2.8, wet: 0.45, damp: 0.45 }, bg: 0x0c0d10, hemi: [0xffe6c4, 0x3a3a36, 1.5], sun: [0xffd9a0, 0.9], wallH: WALL_H,
    build(g, boxes) {
      const floorTex = tiled(noiseTex('#6f706c', 26, (c, w, h) => {
        c.strokeStyle = 'rgba(40,40,40,.5)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h);
      }), HALF / 2, HALF / 2);
      addFloor(g, new THREE.MeshLambertMaterial({ map: floorTex }));
      const wallTex = tiled(canvasTex(128, 128, (c, w, h) => {
        for (let x = 0; x < w; x += 16) { const gr = c.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#2f4a4d'); gr.addColorStop(0.5, '#4d6f72'); gr.addColorStop(1, '#2a4245'); c.fillStyle = gr; c.fillRect(x, 0, 16, h); }
        c.fillStyle = 'rgba(120,60,20,.25)'; c.fillRect(0, h - 22, w, 22);
      }), HALF * 2, 1);
      addWalls(g, WALL_H, new THREE.MeshLambertMaterial({ map: wallTex }), new THREE.MeshBasicMaterial({ color: 0xd9b000 }));
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ color: 0x24262a }));
      ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; g.add(ceil);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), rodMat = new THREE.MeshLambertMaterial({ color: 0x18191c });
      for (const x of [-4.5, 0, 4.5]) for (const z of [-4.5, 2.5]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 0.25, 12), lampMat); lamp.position.set(x, WALL_H - 1, z); g.add(lamp);
        const rod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.9, 0.03), rodMat); rod.position.set(x, WALL_H - 0.45, z); g.add(rod);
      }
      const crate = new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c, w, h) => {
        c.fillStyle = '#9a6a35'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#5e3d1b'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
        c.lineWidth = 8; c.beginPath(); c.moveTo(8, 8); c.lineTo(w - 8, h - 8); c.stroke();
        c.strokeStyle = 'rgba(60,35,10,.35)'; c.lineWidth = 2; for (let y = 24; y < h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      }) });
      for (const [x, z, sz, n] of [[3.6, -2.6, 1.1, 2], [4.8, -2.6, 1.1, 1], [-5.5, -6.2, 1.3, 1], [5.8, 3.4, 1.0, 2], [-5.2, 4.8, 1.1, 1], [0.8, -7.1, 1.2, 1], [-6.6, -1, 1.0, 1], [2.2, 5.8, 1.2, 1]]) {
        for (let i = 0; i < n; i++) addBlock(g, boxes, crate, x, i * sz, z, sz, sz, sz);
      }
      const shelf = new THREE.MeshLambertMaterial({ color: 0x8a3b1e });
      addBlock(g, boxes, shelf, 7.3, 0, -5, 1.0, 2.6, 4);
    },
  },
  rooftop: {
    amb: 'wind', name: 'Rooftop', bg: 0x070914, hemi: [0x9fb0ff, 0x1c1e2c, 1.25], sun: [0xbfd0ff, 0.9], wallH: 1.1,
    build(g, boxes, day = false) {
      addFloor(g, new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#3a3d44', 30), HALF / 2, HALF / 2) }));
      addWalls(g, 1.1, new THREE.MeshLambertMaterial({ color: 0x70747c }), new THREE.MeshBasicMaterial({ color: 0xff3df2 }));
      const cap = new THREE.MeshLambertMaterial({ color: 0x8a8f98 });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, m = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.4, 0.08, 0.4), cap);
        m.position.set(-Math.sin(a) * (HALF + 0.1), 1.12, -Math.cos(a) * (HALF + 0.1)); m.rotation.y = a; g.add(m);
      }
      // city around and below
      const winTex = day
        // by day: concrete and glass, windows catching the sky
        ? canvasTex(64, 128, (c, w, h) => {
          c.fillStyle = ['#8a929c', '#9c958a', '#7a8592'][Math.floor(Math.random() * 3)]; c.fillRect(0, 0, w, h);
          for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { c.fillStyle = Math.random() < 0.7 ? '#a9c4dc' : '#5b6b7c'; c.fillRect(x, y, 4, 5); }
        })
        : canvasTex(64, 128, (c, w, h) => {
          c.fillStyle = '#0b0d16'; c.fillRect(0, 0, w, h);
          for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) if (Math.random() < 0.4) { c.fillStyle = Math.random() < 0.8 ? '#ffd98a' : '#8ad1ff'; c.fillRect(x, y, 4, 5); }
        });
      const tower = day ? new THREE.MeshLambertMaterial({ map: winTex }) : new THREE.MeshBasicMaterial({ map: winTex });
      for (let i = 0; i < 34; i++) {
        const a = i / 34 * Math.PI * 2 + Math.random() * 0.1, r = 22 + Math.random() * 30, w = 5 + Math.random() * 7, top = -8 + Math.random() * 30;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 60, w), tower);
        m.position.set(Math.sin(a) * r, top - 30, Math.cos(a) * r); g.add(m);
      }
      const street = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: day ? 0x4a4e55 : 0x05060c }));
      street.rotation.x = -Math.PI / 2; street.position.y = -40; g.add(street);
      if (day) {
        addSky(g, false);
      } else {
      const starPos = [];
      for (let i = 0; i < 500; i++) { const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.35; starPos.push(Math.cos(a) * Math.cos(e) * 90, Math.sin(e) * 90, Math.sin(a) * Math.cos(e) * 90); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
      g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, sizeAttenuation: true })));
      const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf2f0e0 }));
      moon.position.set(30, 55, -60); g.add(moon);
      }
      const metal = new THREE.MeshLambertMaterial({ color: 0x9aa2ab });
      addBlock(g, boxes, metal, 4.5, 0, -4.5, 1.8, 1.2, 1.2);
      addBlock(g, boxes, metal, -5.5, 0, 4.5, 1.2, 1.4, 1.8);
      addBlock(g, boxes, new THREE.MeshLambertMaterial({ color: 0x5c6068 }), 5.5, 0, 5, 2.4, 2.5, 2.4);
    },
  },
  backyard: {
    name: 'Backyard', amb: 'birds', bg: 0x8ec9f0, hemi: [0xffffff, 0x7fa860, 2.3], sun: [0xfff3d0, 1.9], wallH: 1.8,
    build(g, boxes, night = false) {
      addFloor(g, new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#5f9a45', 34), HALF, HALF) }));
      const fence = tiled(canvasTex(128, 128, (c, w, h) => {
        for (let x = 0; x < w; x += 32) { c.fillStyle = x % 64 ? '#a9773f' : '#b98448'; c.fillRect(x, 0, 30, h); c.fillStyle = '#6b4a25'; c.fillRect(x + 30, 0, 2, h); }
        c.fillStyle = 'rgba(70,45,20,.5)'; c.fillRect(0, 24, w, 6); c.fillRect(0, 96, w, 6);
      }), HALF, 1);
      addWalls(g, 1.8, new THREE.MeshLambertMaterial({ map: fence }));
      const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshLambertMaterial({ color: 0x6aa64e }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; g.add(ground);
      const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4a2a }), leaf = new THREE.MeshLambertMaterial({ color: 0x3d7f3a });
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2 + 0.2, r = 13 + Math.random() * 9, hgt = 3 + Math.random() * 3;
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, hgt, 8), trunk); t.position.set(Math.sin(a) * r, hgt / 2, Math.cos(a) * r); g.add(t);
        const l = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8 + Math.random() * 1.2, 1), leaf); l.position.set(Math.sin(a) * r, hgt + 1.2, Math.cos(a) * r); g.add(l);
      }
      addSky(g, night);
      if (night) {
        // a porch light on the shed and a few fireflies over the grass
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd48a }));
        bulb.position.set(4.4, 2.1, -5.8); g.add(bulb);
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.18, depthWrite: false }));
        glow.position.copy(bulb.position); g.add(glow);
        const flyMat = new THREE.MeshBasicMaterial({ color: 0xd8ff7a });
        for (let i = 0; i < 24; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 4), flyMat); f.position.set((Math.random() - 0.5) * 14, 0.4 + Math.random() * 1.6, (Math.random() - 0.5) * 14); g.add(f); }
      }
      addBlock(g, boxes, new THREE.MeshLambertMaterial({ color: 0x9c4a2e }), 5.8, 0, -5.8, 2.6, 2.3, 2.6);   // shed
      addBlock(g, boxes, new THREE.MeshLambertMaterial({ color: 0xd8d2c4 }), -5.5, 0, 5.5, 2.0, 0.45, 1.0);  // bench
    },
  },
  backyardNight: {
    name: 'Backyard (Night)', amb: 'crickets', short: 'Yard Night', bg: 0x0a0f1e, fog: [0x0a0f1e, 18, 80], hemi: [0x6a7cb0, 0x10180e, 0.95], sun: [0xa8b8ff, 0.55], wallH: 1.8,
    build(g, boxes) { MAPS.backyard.build(g, boxes, true); },
  },
  rooftopDay: {
    amb: 'wind', name: 'Rooftop (Day)', short: 'Roof Day', bg: 0x9cc8ea, fog: [0x9cc8ea, 60, 160], hemi: [0xffffff, 0x8a8f98, 2.2], sun: [0xfff3d8, 1.8], wallH: 1.1,
    build(g, boxes) { MAPS.rooftop.build(g, boxes, true); },
  },
  town: {
    amb: 'wind', name: 'Abandoned Town', short: 'Town', half: 22, bg: 0x6b5f55, fog: [0x6b5f55, 16, 75], hemi: [0xe0cdb0, 0x3a352e, 1.7], sun: [0xffc890, 1.2], wallH: 2.2,
    build(g, boxes) {
      addFloor(g, new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#5e5548', 38), HALF / 2, HALF / 2) }));
      // cracked road down the middle with a faded centre line
      const road = new THREE.Mesh(new THREE.PlaneGeometry(10, HALF * 2), new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#2f2f31', 30, (c, w, h) => {
        c.fillStyle = 'rgba(200,170,60,.5)'; c.fillRect(w / 2 - 3, 20, 6, 90); c.fillRect(w / 2 - 3, 150, 6, 90);
        c.strokeStyle = 'rgba(15,15,15,.8)'; c.lineWidth = 2;
        for (let i = 0; i < 6; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += Math.random() * 30; c.lineTo(x, y); } c.stroke(); }
      }), 1, HALF / 4) }));
      road.rotation.x = -Math.PI / 2; road.position.y = 0.004; g.add(road);
      const walk = new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#8a8478', 26, (c, w, h) => { c.strokeStyle = 'rgba(40,40,40,.6)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); }), 1, HALF / 1.5) });
      for (const sx of [-1, 1]) { const sw = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, HALF * 2), walk); sw.position.set(sx * 6.5, 0.06, 0); g.add(sw); }
      // chain-link fence round the edge
      const fenceTex = canvasTex(64, 64, (c, w, h) => { c.strokeStyle = '#9aa0a6'; c.lineWidth = 2; for (let i = -64; i < 128; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } });
      tiled(fenceTex, HALF * 2, 4);
      addWalls(g, 2.2, new THREE.MeshLambertMaterial({ map: fenceTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
      // ruined buildings along both sides
      const wallTex = (base) => canvasTex(128, 128, (c, w, h) => {
        c.fillStyle = base; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
        for (let y = 14; y < h - 20; y += 42) for (let x = 14; x < w - 20; x += 40) {
          const r = Math.random();
          c.fillStyle = r < 0.55 ? '#121212' : r < 0.8 ? '#6b4a2a' : '#2a3a44';   // dark hole, boarded up, dusty glass
          c.fillRect(x, y, 22, 26);
          if (r >= 0.55 && r < 0.8) { c.fillStyle = '#4a3420'; c.fillRect(x - 2, y + 6, 26, 4); c.fillRect(x - 2, y + 16, 26, 4); }
        }
        c.fillStyle = 'rgba(30,25,20,.45)'; c.fillRect(0, h - 18, w, 18);
      });
      const looks = ['#7a5a48', '#8a8274', '#6e6a5e', '#7c4f3c', '#5f6a6a'].map(b => new THREE.MeshLambertMaterial({ map: wallTex(b) }));
      const rubble = new THREE.MeshLambertMaterial({ color: 0x77706a });
      for (const side of [-1, 1]) for (let z = -18; z <= 18; z += 9) {
        const w = 7 + Math.random() * 2, d = 6 + Math.random() * 2, h = 3.5 + Math.random() * 5.5;
        const x = side * (12.5 + Math.random() * 2);
        addBlock(g, boxes, looks[Math.floor(Math.random() * looks.length)], x, 0, z, d, h, w);
        // broken-off top
        for (let k = 0; k < 3; k++) { const bw = 1 + Math.random() * 2.5, bh = 0.5 + Math.random() * 1.6; const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), rubble); m.position.set(x + (Math.random() - 0.5) * (d - bw), h + bh / 2 - 0.2, z + (Math.random() - 0.5) * (w - bw)); g.add(m); }
      }
      for (const z of [-20, 20]) for (const x of [-7, 7]) addBlock(g, boxes, looks[Math.floor(Math.random() * looks.length)], x, 0, z, 6, 4 + Math.random() * 3, 3.5);
      // wrecked cars
      const rust = [0x6e3b26, 0x4b5560, 0x5e5a3a, 0x7a2a20].map(c => new THREE.MeshLambertMaterial({ color: c })), glass = new THREE.MeshLambertMaterial({ color: 0x1c2228 });
      for (const [x, z, flip] of [[3.2, -8, 0], [-3.4, -14, 0], [2.6, 9, 1], [-3.1, 15, 0], [3.4, 17, 0]]) {
        const mat = rust[Math.floor(Math.random() * rust.length)];
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 4.3), mat), cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 2.1), glass);
        body.position.set(x, flip ? 0.95 : 0.4, z); cab.position.set(x, flip ? 0.3 : 1.02, z - 0.2);
        g.add(body, cab);
        for (const dx of [-0.85, 0.85]) for (const dz of [-1.4, 1.4]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 10), new THREE.MeshLambertMaterial({ color: 0x151515 })); wh.rotation.z = Math.PI / 2; wh.position.set(x + dx, flip ? 1.35 : 0.33, z + dz); g.add(wh); }
        boxes.push({ min: new V3(x - 0.95, 0, z - 2.2), max: new V3(x + 0.95, flip ? 1.45 : 1.3, z + 2.2) });
      }
      // leaning street lamps, junk
      const pole = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
      for (let z = -18; z <= 18; z += 12) for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 8), pole);
        p.position.set(sx * 5.4, 2.5, z + sx * 3); p.rotation.z = (Math.random() - 0.5) * 0.35; g.add(p);
      }
      const junk = [0x6b5a44, 0x55585c, 0x4a3a28, 0x7a7a70].map(c => new THREE.MeshLambertMaterial({ color: c }));
      for (let i = 0; i < 70; i++) {
        const sz = 0.15 + Math.random() * 0.5, m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz * 0.5, sz * (0.5 + Math.random())), junk[i % 4]);
        let x = (Math.random() - 0.5) * 2 * (HALF - 1), z = (Math.random() - 0.5) * 2 * (HALF - 1);
        if (Math.abs(x) < 3.5 && Math.abs(z) < 4) x += 5;
        m.position.set(x, sz * 0.25, z); m.rotation.y = Math.random() * 3; g.add(m);
      }
      for (const [x, z] of [[5.5, -4], [-5.8, 6], [6, 13]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12), new THREE.MeshLambertMaterial({ color: 0x2a201a })); b.position.set(x, 0.45, z); g.add(b); }
    },
  },
  yard: {
    amb: 'wind', name: 'Construction Yard', short: 'Yard', half: 16, bg: 0x9fb6c8, fog: [0x9fb6c8, 25, 90], hemi: [0xffffff, 0x8a7f6a, 2.0], sun: [0xfff0d8, 1.6], wallH: 2.2,
    build(g, boxes) {
      addFloor(g, new THREE.MeshLambertMaterial({ map: tiled(noiseTex('#9a9180', 46), HALF / 2, HALF / 2) }));
      const fenceTex = tiled(canvasTex(64, 64, (c, w, h) => { c.strokeStyle = '#b0b4b8'; c.lineWidth = 2; for (let i = -64; i < 128; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } }), HALF * 2, 4);
      addWalls(g, 2.2, new THREE.MeshLambertMaterial({ map: fenceTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
      // shipping containers, some stacked
      const boxTex = (col) => canvasTex(128, 64, (c, w, h) => {
        c.fillStyle = col; c.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 8) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, 0, 3, h); }
        for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(90,50,20,.35)'; c.fillRect(Math.random() * w, Math.random() * h, 4, 2 + Math.random() * 6); }
      });
      const cols = ['#9c3b27', '#2f5f8a', '#3f7a4a', '#c87a26', '#6a6e74'].map(c => new THREE.MeshLambertMaterial({ map: boxTex(c) }));
      for (const [x, z, rotate, stack] of [[10, -9, 0, 2], [10, -2, 0, 1], [-10.5, -10, 0, 1], [-10, 6, 1, 2], [6, 10, 1, 1], [-4, -12, 1, 1], [12, 9, 0, 1]]) {
        const w = rotate ? 6.1 : 2.44, d = rotate ? 2.44 : 6.1;
        for (let k = 0; k < stack; k++) addBlock(g, boxes, cols[(x * 7 + z * 3 + k) & 3], x, k * 2.6, z, w, 2.6, d);
      }
      // concrete pipes lying about
      const conc = new THREE.MeshLambertMaterial({ color: 0xa8a49a });
      for (const [x, z] of [[4.5, -6], [-6, -3], [-7, 11]]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.4, 14, 1, true), conc);
        pipe.material.side = THREE.DoubleSide; pipe.rotation.z = Math.PI / 2; pipe.position.set(x, 0.6, z); g.add(pipe);
        boxes.push({ min: new V3(x - 1.2, 0, z - 0.6), max: new V3(x + 1.2, 1.2, z + 0.6) });
      }
      // scaffolding against a container stack
      const scaf = new THREE.MeshLambertMaterial({ color: 0xc8b04a });
      for (let i = 0; i < 4; i++) for (const dz of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 5.4, 0.06), scaf); p.position.set(8.4, 2.7, -9 + dz * 2.8 + i * 0.01); g.add(p); }
      for (let y = 1; y < 5.4; y += 1.3) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.6), scaf); r.position.set(8.4, y, -9); g.add(r); }
      // sand piles, a site toilet, floodlights
      for (const [x, z] of [[-2, 10], [11, 3]]) { const s = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.4, 16), new THREE.MeshLambertMaterial({ color: 0xc8b088 })); s.position.set(x, 0.7, z); g.add(s); }
      addBlock(g, boxes, new THREE.MeshLambertMaterial({ color: 0x2f8a5a }), -13, 0, -13, 1.2, 2.3, 1.2);
      const pole = new THREE.MeshLambertMaterial({ color: 0x55585c }), lamp = new THREE.MeshBasicMaterial({ color: 0xfff6d0 });
      for (const [x, z] of [[-14, 0], [14, -14], [0, 14.5]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8, 8), pole); p.position.set(x, 4, z); g.add(p);
        const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.3), lamp); l.position.set(x, 8, z); g.add(l);
      }
    },
  },
};
const MAP_KEYS = Object.keys(MAPS);
let mapGroup = null;

// ---------------------------------------------------------------- mirror
// A wall mirror: each frame the scene is drawn from the camera reflected in the
// mirror's plane into a texture, which the mirror shows. Layer 5 holds things only
// the mirror sees (your own head); layer 6 things only your eyes see (screen overlays).
// Mirrors and security screens are drawn exactly as the eye's own picture is (ready for the screen), so they use the same
// materials instead of needing their own copy of each. Whatever shows the picture turns it back with fromScreen()
const likeScreen = rt => { rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; return rt; };
const FROM_SCREEN = 'vec3 fromScreen(vec3 c) { return mix(pow(c * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045)))); }\n';
const MIRROR_ONLY = 5, EYES_ONLY = 6;
let mirror = null;
function addMirror(g, x, y, z, w, h) {
  const rt = likeScreen(new THREE.WebGLRenderTarget(768, 576));
  const mat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: new THREE.Matrix4() }, tint: { value: new THREE.Color(0xe8eef4) } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main() { vUv = textureMatrix * modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // (#include has to sit on its own line)
    fragmentShader: FROM_SCREEN + 'uniform sampler2D tDiffuse; uniform vec3 tint; varying vec4 vUv;\nvoid main() {\n  vec4 c = texture2DProj(tDiffuse, vUv);\n  gl_FragColor = vec4(fromScreen(c.rgb) * tint, 1.0);\n  #include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z); mesh.rotation.y = Math.PI / 2; g.add(mesh);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x2a2e35 });
  for (const [fw, fh, fy, fz] of [[w + 0.12, 0.06, h / 2 + 0.03, 0], [w + 0.12, 0.06, -h / 2 - 0.03, 0], [0.06, h, 0, w / 2 + 0.03], [0.06, h, 0, -w / 2 - 0.03]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, fh, fw === 0.06 ? 0.06 : fw), frameMat);
    f.position.set(x + 0.01, y + fy, z + fz); g.add(f);
  }
  const cam = new THREE.PerspectiveCamera(); cam.layers.enable(MIRROR_ONLY); cam.layers.disable(EYES_ONLY);
  mirror = { mesh, rt, cam, mat };
}
const mv = { p: new V3(), c: new V3(), n: new V3(), view: new V3(), look: new V3(), target: new V3(), rot: new THREE.Matrix4(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4() };
function renderMirror() {
  const { mesh, cam, rt, mat } = mirror;
  mesh.updateMatrixWorld();
  mv.p.setFromMatrixPosition(mesh.matrixWorld); mv.c.setFromMatrixPosition(camera.matrixWorld);
  mv.rot.extractRotation(mesh.matrixWorld); mv.n.set(0, 0, 1).applyMatrix4(mv.rot);
  mv.view.subVectors(mv.p, mv.c);
  if (mv.view.dot(mv.n) > 0 || mv.view.length() > 14) return;   // behind it, or too far to matter
  mv.view.reflect(mv.n).negate().add(mv.p);
  mv.rot.extractRotation(camera.matrixWorld);
  mv.look.set(0, 0, -1).applyMatrix4(mv.rot).add(mv.c);
  mv.target.subVectors(mv.p, mv.look).reflect(mv.n).negate().add(mv.p);
  cam.position.copy(mv.view); cam.up.set(0, 1, 0).applyMatrix4(mv.rot).reflect(mv.n); cam.lookAt(mv.target);
  cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
  const tm = mat.uniforms.textureMatrix.value;
  tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  // clip away anything behind the mirror (oblique near plane)
  mv.plane.setFromNormalAndCoplanarPoint(mv.n, mv.p).applyMatrix4(cam.matrixWorldInverse);
  mv.clip.set(mv.plane.normal.x, mv.plane.normal.y, mv.plane.normal.z, mv.plane.constant);
  const e = cam.projectionMatrix.elements;
  mv.q.set((Math.sign(mv.clip.x) + e[8]) / e[0], (Math.sign(mv.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  mv.clip.multiplyScalar(2 / mv.clip.dot(mv.q));
  e[2] = mv.clip.x; e[6] = mv.clip.y; e[10] = mv.clip.z + 1; e[14] = mv.clip.w;
  // your own head, for the mirror only
  // the head sits where a real one would: its centre a little below and behind your eyes
  camera.getWorldQuaternion(tq);
  selfHead.position.set(0, -0.11, 0.085).applyQuaternion(tq).add(mv.c);
  selfHead.quaternion.copy(tq);
  // neck: from under the jaw down to the top of the body (or a short stub with no body)
  // it runs from inside the head to inside the top of the torso, so there's never a gap at either end
  if (fullBodyOn()) { avatar.neckFrame.updateWorldMatrix(true, false); selfHead.userData.setNeckBase?.(avatar.neckFrame.getWorldPosition(tv2), avatar.neckFrame.getWorldQuaternion(neckQ)); }
  mesh.visible = false; selfHead.visible = true;
  const xr = renderer.xr.enabled, prev = renderer.getRenderTarget();
  renderer.xr.enabled = false;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
  renderer.setRenderTarget(prev); renderer.xr.enabled = xr;
  mesh.visible = true;
}
// ---------------------------------------------------------------- CCTV
// Security cameras that really film: each is a camera in the scene drawing into its own
// picture, shown live on the monitors (with the camera's name, the time and a REC light).
// Only while you're near a monitor, one camera per frame in turn (fewer in the headset).
const CCTV = { cams: [], screens: [], i: 0, skip: 0, clock: -1, near: false };
const CCTV_W = 640, CCTV_H = 360;
const cctvFrag = FROM_SCREEN + `uniform sampler2D tFeed, tInfo; uniform float uTime, uLive; varying vec2 vUv;
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  vec3 c = fromScreen(texture2D(tFeed, uv).rgb);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = pow(mix(vec3(l), c, 0.82), vec3(0.8)) * 1.9;                           // a security camera: flat colour, gain turned right up in the dark
  c += (h21(uv * 517.0 + fract(uTime * 7.3)) - 0.5) * 0.035;                  // sensor noise
  c *= 0.93 + 0.07 * sin(uv.y * 900.0);                                       // the screen's rows
  vec2 q = uv - 0.5; c *= 1.0 - dot(q, q) * 0.9;                              // darker corners
  vec4 t = texture2D(tInfo, uv); c = mix(c, t.rgb, t.a);                      // name, time, REC
  c = mix(vec3(0.004, 0.006, 0.01), c, uLive);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
function setupCCTV(def) {
  for (const c of CCTV.cams) c.rt.dispose();
  for (const sc of CCTV.screens) sc.info.dispose();
  CCTV.cams = []; CCTV.screens = []; CCTV.i = 0; CCTV.clock = -1;
  const cc = def.cctv; if (!cc || !mapGroup) return;
  for (const c of cc.cams) {
    const cam = new THREE.PerspectiveCamera(c.fov ?? 70, CCTV_W / CCTV_H, 0.08, 70);
    cam.position.set(...c.pos); cam.lookAt(new V3(...c.look)); cam.layers.enable(MIRROR_ONLY); cam.layers.disable(EYES_ONLY); cam.updateMatrixWorld();
    const rt = likeScreen(new THREE.WebGLRenderTarget(CCTV_W, CCTV_H, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 0 }));
    CCTV.cams.push({ name: c.name, cam, rt, done: false });
  }
  for (const s of cc.screens) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288;
    const info = new THREE.CanvasTexture(cv);
    const mat = new THREE.ShaderMaterial({ uniforms: { tFeed: { value: CCTV.cams[s.cam % CCTV.cams.length].rt.texture }, tInfo: { value: info }, uTime: { value: 0 }, uLive: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: cctvFrag });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
    mesh.rotation.y = s.yaw ?? 0; mesh.position.set(...s.pos).add(new V3(Math.sin(s.yaw ?? 0), 0, Math.cos(s.yaw ?? 0)).multiplyScalar(0.003));
    mapGroup.add(mesh);
    CCTV.screens.push({ mesh, mat, cv, g: cv.getContext('2d'), info, cam: s.cam % CCTV.cams.length, pos: mesh.position.clone() });
  }
}
// the writing on a screen: camera number and name top left, REC, the date and time bottom right
function cctvInfo(sc, now, blink) {
  const g = sc.g, W = 512, H = 288, c = CCTV.cams[sc.cam];
  g.clearRect(0, 0, W, H);
  g.font = 'bold 22px Menlo, "Courier New", monospace'; g.textBaseline = 'top';
  const txt = (s, x, y, al = 'left') => { g.textAlign = al; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(s, x + 2, y + 2); g.fillStyle = 'rgba(235,240,235,.95)'; g.fillText(s, x, y); };
  txt(c.name, 18, 14);
  const p2 = n => String(n).padStart(2, '0');
  txt(`${p2(now.getDate())}-${p2(now.getMonth() + 1)}-${now.getFullYear()}  ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`, W - 18, H - 38, 'right');
  if (blink) { g.fillStyle = '#e01818'; g.beginPath(); g.arc(W - 96, 27, 8, 0, Math.PI * 2); g.fill(); }
  txt('REC', W - 18, 14, 'right');
  sc.info.needsUpdate = true;
}
const cctvV = new V3();
function updateCCTV(dt) {
  if (!CCTV.cams.length) return;
  const head = headPos();
  CCTV.near = CCTV.screens.some(sc => sc.pos.distanceToSquared(head) < 100);
  const t = performance.now() / 1000;
  for (const sc of CCTV.screens) { sc.mat.uniforms.uTime.value = t; sc.mat.uniforms.uLive.value = CCTV.cams[sc.cam].done ? 1 : 0; }
  if (!CCTV.near) return;
  const sec = Math.floor(Date.now() / 500);
  if (sec !== CCTV.clock) { CCTV.clock = sec; const now = new Date(); for (const sc of CCTV.screens) cctvInfo(sc, now, sec % 2 === 0); }
  // the headset has a lot less to spare: a camera every third frame there (each still updates several times a second)
  if (inVR && (CCTV.skip = (CCTV.skip + 1) % 3)) return;
  const c = CCTV.cams[CCTV.i = (CCTV.i + 1) % CCTV.cams.length];
  // your own head (normally only the mirror draws it) where a real one would be
  camera.getWorldQuaternion(tq); camera.getWorldPosition(cctvV);
  selfHead.position.set(0, -0.11, 0.085).applyQuaternion(tq).add(cctvV); selfHead.quaternion.copy(tq);
  selfHead.visible = true;
  const xr = renderer.xr.enabled, prev = renderer.getRenderTarget();
  renderer.xr.enabled = false;
  for (const sc of CCTV.screens) sc.mesh.visible = false;   // (a screen can't show a picture while it's being drawn)
  const hid = dummies.filter(d => !d.group.visible); for (const d of hid) d.group.visible = true;   // (the cameras see people your eyes can't)
  renderer.setRenderTarget(c.rt); renderer.clear(); renderer.render(scene, c.cam);
  renderer.setRenderTarget(prev); renderer.xr.enabled = xr;
  for (const d of hid) d.group.visible = false;
  for (const sc of CCTV.screens) sc.mesh.visible = true;
  c.done = true;
}
// your head as other people (and the mirror) see it
const flipY = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.PI);
let selfHead = AV.buildHead({});   // (rebuilt with your hair once the shop's loaded: see dressMe)
const mirrorOnly = o => o.traverse(c => c.layers.set(MIRROR_ONLY)), neckQ = new THREE.Quaternion();
mirrorOnly(selfHead); scene.add(selfHead);
const selfNeck = new THREE.Object3D();   // (the new head has its own neck)
camera.layers.enable(EYES_ONLY);
let huntOK = false;   // [pelt]
// [gore2] every wound, blast and muzzle flash made ready before anyone needs it. All of it's done once, on the loading screen; maps only
// add what's new to them (so keep every map's lights and fog the same KIND: one without fog gets one too far off to see)
const NO_FOG = new THREE.Fog(0x000000, 1e5, 2e5);
const rehearse = () => Dummy.rehearse(world, scene, gore, renderer, camera, () => { const q = new THREE.Vector3(0, -30, 0); booms.spawn(q, 1, -31); muzzles.at(q, new THREE.Vector3(0, -30, -1), 'pistol'); const fly = life.herd('fly').mesh, n0 = fly.count, v0 = fly.visible; fly.count = Math.max(1, n0); fly.visible = true; return () => { fly.count = n0; fly.visible = v0; const e = booms.list.pop(), was = boomKept; boomKept = [...e.sprites.map(x => x.s), e.ring?.m, e.embers, e.debris, ...booms.scorches.splice(0)].filter(Boolean); scene.remove(...boomKept); for (const x of was) [].concat(x.material).forEach(m => m.dispose()); booms.clear(); muzzles.clear(); return boomKept; }; });
// Every light in the scene is worked into every material, so one light more (or less) means building them all again: seconds of
// nothing. So there are only ever four: the sky, the sun, the blast's and the muzzle flash's. Any other lamp (the club's, the
// taser's) is only a wish: it borrows one of the last two while nobody's using it, the brightest first
const LAMPS = [], lend = l => { l.isLight = false; LAMPS.push(l); }, wp = new V3();
let lendable = null;
function lendLights() {
  lendable ??= [booms, muzzles].map(o => ({ o, l: o.light, color: o.light.color.clone(), distance: o.light.distance, decay: o.light.decay, lent: false }));
  for (let i = LAMPS.length - 1; i >= 0; i--) { let t = LAMPS[i]; while (t.parent) t = t.parent; if (t !== scene) LAMPS.splice(i, 1); }   // (its map's gone)
  LAMPS.sort((a, b) => b.intensity - a.intensity); let k = 0;
  for (const { o, l, color, distance, decay } of lendable) {
    const w = (o === booms ? o.flash : o.popI) > 0 ? null : LAMPS[k]?.intensity > 0 ? LAMPS[k++] : undefined;
    if (w) { l.position.copy(w.getWorldPosition(wp)); l.color.copy(w.color); l.distance = w.distance; l.decay = w.decay; l.intensity = w.intensity; }
    else { l.color.copy(color); l.distance = distance; l.decay = decay; if (w === undefined) l.intensity = 0; }
  }
}
function setMap(key, fromNet = false) {
  REPLAY.forget();   // [v71]
  if (!MAPS[key]) key = 'lab';
  // in a multiplayer game the host picks the map for everyone
  if (net.on && !net.host && !fromNet) { if (started) banner('HOST PICKS', 'Only the host can change the map', 2); return; }
  // [pelt] the deer hunt asks before it takes you in (the main menu has its own page for this: front.warn)
  if (key === 'hunt' && started && !fromNet && S.map !== 'hunt' && !huntOK) {
    huntOK = true; setTimeout(() => { huntOK = false; }, 15000);
    banner('DEER HUNTING', 'Shooting and skinning deer, with blood. Pick it again to go in', 6); return;
  }
  if (key === 'hunt' && started && fromNet) setTimeout(() => banner('DEER HUNTING', 'This map has shooting and skinning deer, with blood', 6), 800);
  huntOK = false;
  if (net.on && net.host) send({ t: 'map', map: key });
  if (theTV?.on) theTV.power(false);   // a new map's TVs start off
  MOVES.reset(); TOYS.clear(); ALIVE.reset();   // [v71] (before the map's changed: whoever you left alive here remembers you)
  const def = MAPS[key];
  setHalf(def.half ?? 8); setCeil(def.ceil ?? WALL_H);
  sfx.ambience?.(S.follow ? null : def.amb);
  music.setMapSong?.(def.song ?? null);   // (a map with its own song plays it in place of the picked track)
  sfx.reverb(def.verb ?? null);
  scene.fog = def.fog ? new THREE.Fog(def.fog[0], def.fog[1], def.fog[2]) : NO_FOG;
  if (mapGroup) {
    try { MAPS[S.map]?.clean?.(); } catch (e) { console.error(e); }   // [mem] (a map that has things of its own to put away)
    mirror?.rt.dispose();   // [mem]
    scene.remove(mapGroup);
    // (the map kit's materials, textures and prop shapes are shared between maps: keep them)
    mapGroup.traverse(o => {
      if (o.name?.startsWith('items:')) { o.dispose?.(); return; }
      o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); o.skeleton?.dispose();   // [mem] its copies' places, its bones
      if (o.material && !o.name?.startsWith('kit:')) for (const m of [o.material].flat()) MEM.freeMaterial(m);   // (some meshes carry a list of materials)   // [mem] all its pictures
    });
  }
  items.clear(); mapKit = null;
  mirror = null;
  mapGroup = new THREE.Group();
  const boxes = [];
  if (def.kit) {
    mapKit = new MapKit(mapGroup, boxes, { half: def.half, ceil: def.ceil, seed: def.seed });
    def.build(mapKit); mapKit.finish();
    if (def.mirror) addMirror(mapGroup, ...def.mirror);
    items.load(mapKit.items);
  } else def.build(mapGroup, boxes);
  setupTVs();
  setupCCTV(def);
  def.attach?.({ items, tools, desk, camera, headPos, world, gore, S, balls, hands: () => [...vrHands, desk], isPaused: () => paused, inVR: () => inVR,
    sfx, dummies, buildNav, navPath, note, say: folkSay, now: () => performance.now() / 1000 });   // (a map's own moving parts: the range's targets; PRISON: this line, for its cell doors and its people)
  def.guardIO?.({ makeTool, armWith, npcShoot, dropWeapon, worldRay, sleep: folkSleep, shots: () => SHOT, doors, dead: () => P.dead });   // [manor] what the estate's guards need to carry, fire and drop a gun
  def.rekitIO?.(rekit);   // [hotel] its lift swaps one floor for another while you ride (rekit, below)
  def.herd?.attach({ gore, sfx, world, head: headPos, addKill, score, banner });   // (the deer hunt's herd)
  scene.add(mapGroup);
  panelGroup.visible = !def.kit;
  scene.background.setHex(def.bg);
  hemi.color.setHex(def.hemi[0]); hemi.groundColor.setHex(def.hemi[1]); hemi.intensity = def.hemi[2];
  sun.color.setHex(def.sun[0]); sun.intensity = def.sun[1];
  try {
    const own = mapKit?.doors ?? [];
    doors.setMap([...own, ...doorwaySpecs(mapKit?.doorways, own, def.doorStyle)], { both: !!def.ledges, group: mapGroup, boxes, lightAt: mapKit ? (x, y, z, c) => mapKit.lightAt(x, y, z, c) : null });
  } catch (e) { console.error(e); }
  try { MACH.enter(key, mapGroup, boxes); } catch (e) { console.error(e); }   // [v71] the train, the grinder...
  world.boxes = [TABLE, ...boxes];
  placeStart(def); world._gridOf = null; buildNav(def);
  try {
    life.setMap(key, { bounds: { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF }, boxes: world.boxes, indoor: key === 'lab' || key === 'basement' || undefined,
      lights: mapKit?.lamps, lightAt: mapKit ? (x, y, z, c) => mapKit.lightAt(x, y, z, c) : null });
  } catch (e) { console.error(e); }   // (the table just moved: the box grid is rebuilt)
  gore.clear(); booms.clear(); gore.wallH = def.wallH ?? def.ceil ?? WALL_H;
  S.map = key; saveSettings(); drawMenu(); drawPanel(); drawMainMenu();
  CL.spk = null;
  mapGroup?.traverse(o => { if (o.isPointLight) lend(o); });   // [gore2]
  COOL.reset();
  if (started) { fullReset(); MACH.kit(key); syncClub(); rehearse(); sweepMem(); }   // [mem] sweepMem   // [gore2] every wound's materials made ready for this map's lights
}
// [hotel] Swap a kit map's floor for another while you're in it (the hotel's lift): kit is the new floor, already built and
// lit (its meshes in their own group, in the map's). The old floor's rooms, loose things, people, blood and dropped weapons
// go; what you hold or wear stays, and so does anything keep(pos) says is riding along (the lift car's load).
function rekit(kit, keep = () => false) {
  if (!mapKit || !mapGroup || !MAPS[S.map]?.kit) return false;
  const def = MAPS[S.map], hs = [...vrHands, desk], carry = [];
  for (const it of items.list) { const h = hs.find(q => q.held?.type === 'item' && q.held.it === it); if (h || keep(it.pos)) carry.push({ it, h }); }
  clearBags();
  for (const d of [...dummies]) if (!d.p?.pelvis || !keep(d.p.pelvis.pos)) { releaseBody(d); disposeDummy(d); dummies.splice(dummies.indexOf(d), 1); }
  for (const t of [...tools]) if (!t.held && !t.support && !(t.holster && !t.npcHol) && !(t.npc && dummies.includes(t.npc)) && !(t.npcHol && dummies.includes(t.npcHol)) && !keep(t.a.pos)) removeTool(t);
  for (const b of barrels) { releaseBody(b); world.removeBody(b); scene.remove(b.mesh); }
  barrels.length = 0; for (const g of [...grenades]) removeGrenade(g);
  for (const m of mines) scene.remove(m.mesh); mines.length = 0;
  gore.clear(); booms.clear();
  // the old floor's own meshes (the first floor's are the map's own; later ones came in a group of their own)
  const old = mapKit, gone = old.group === mapGroup ? mapGroup.children.filter(o => /^(kit|items):/.test(o.name) && !o.name.startsWith('kit:doors:')) : [old.group];
  for (const o of gone) { o.removeFromParent(); o.traverse(q => { if (q.name?.startsWith('items:')) q.dispose?.(); else q.geometry?.dispose(); }); }
  if (kit.group !== mapGroup && !kit.group.parent) mapGroup.add(kit.group);
  mapKit = kit; items.load(kit.items);
  for (const { it, h } of carry) {
    const n = kit.spawn(it.kind, it.pos, it.quat); n.parts = null; n.still = 0; n.held = null; n.home = { p: n.pos.clone(), q: n.quat.clone() };
    if (h) { items.wake(n); n.held = true; n.hq = null; n.relPos = it.relPos?.clone(); n.relQuat = it.relQuat?.clone(); for (const p of n.parts ?? []) p.pinned = true; h.held.it = n; }
  }
  const boxes = kit.boxes, own = kit.doors ?? [];
  try { doors.setMap([...own, ...doorwaySpecs(kit.doorways, own, def.doorStyle)], { both: !!def.ledges, group: mapGroup, boxes, lightAt: (x, y, z, c) => mapKit.lightAt(x, y, z, c) }); } catch (e) { console.error(e); }
  world.boxes = [TABLE, ...boxes]; world._gridOf = null; buildNav();
  try { life.setMap(S.map, { bounds: { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF }, boxes: world.boxes, lights: kit.lamps, lightAt: (x, y, z, c) => mapKit.lightAt(x, y, z, c) }); } catch (e) { console.error(e); }
  setupTVs(); spawnFolk();
  return true;
}
// Back to a clean slate: bodies, props, blood, debris and weapons all go; kills stay.
function fullReset() {
  if (SV.on) endSurvival();
  clearAll();
  resetItems();
  // a remote by the TV, if there is one
  for (const s of tvSets) { const it = s.it, f = tv3.set(0, 0, 1).applyQuaternion(it.quat).setY(0).normalize(); makeTool('remote', it.pos.x + f.x * 1.3, 0.6, it.pos.z + f.z * 1.3); }   // a remote for each TV
  const sp = START.spots;
  if (BARE.has(S.map) || S.map === 'club' || MAPS[S.map]?.peaceful) { /* people live here: no test dummies */ }
  else if (sp?.length >= 3) { spawnSeveral(3, i => spawnDummy(sp[i][0], sp[i][1])); if (sp[3]) spawnBarrel(sp[3][0], sp[3][1]); }
  else { spawnBarrel(3.5, -5.5); spawnSeveral(3, i => spawnDummy(...[[-2, -4.5], [0.5, -5.5], [2.5, -4]][i])); }
  spawnFolk();
  MAPS[S.map]?.herd?.reset();
  P.hp = 100;
  P.y = MAPS[S.map]?.startY ?? 0; P.vy = 0; P.vx = 0; P.vz = 0; P.onGround = true; world._gridOf = null;   // feet on the floor, not on whatever you were standing on before   // [v70] (or the raised floor a map starts you on)
  // in multiplayer everyone starts on their own spot instead of inside each other
  const slot = net.on ? net.color : 0, r = tv.set(Math.cos(START.yaw), 0, -Math.sin(START.yaw)), back = tv2.set(Math.sin(START.yaw), 0, Math.cos(START.yaw));
  rig.position.set(START.x, (inVR ? 0 : S.height) + P.y, START.z).addScaledVector(r, net.on ? (slot % 4 - 1.5) * 1.1 : 0).addScaledVector(back, net.on ? Math.floor(slot / 4) * 1.1 : 0);
  if (inVR) rig.rotation.y = START.yaw; else { rig.rotation.y = 0; yaw = START.yaw; pitch = 0; }
  sweepMem();   // [mem]
}
function addKill() { S.kills++; saveKills(); drawPanel(); }
const fmtKills = () => S.kills === Infinity ? '∞' : S.kills;
function saveKills() { try { localStorage.setItem('goreLabKills', S.kills); } catch { /* private mode */ } }
function insideBox(x, z, pad = 0.5) {
  return world.boxes.some(b => x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad);
}

// ------------------------------------------------------------ world
const world = new World();
const gore = new Gore(scene, world);
gore.floor.renderer = renderer; gore.sound = (k, at, v) => sfx.gore(k, at, v);   // [gore2] the floor paints its own blood pictures; wet sounds

// weapon table, to the player's left
const TABLE = { min: new V3(-2.45, 0.84, -3.55), max: new V3(-1.35, 0.9, 0.8) };
world.boxes.push(TABLE);
// ------------------------------------------------------------ the big maps
// Basement, camp, city...: built from src/maps/*.js with the map kit (rooms, props,
// baked light), with hundreds of loose things to pick up (items.js).
const KIT_MAPS = ['basement', 'camp', 'city', 'alley', 'club', 'lab', 'warehouse', 'rooftop', 'rooftopDay', 'backyard', 'backyardNight', 'town', 'yard', 'prison', 'range', 'hunt'];   // (the OG maps' remasters; if a file's missing the old build below is kept)
KIT_MAPS.push('manor');   // MANOR (the storm manor: delete this line to ship without it)
KIT_MAPS.push('bar');   // [bar] (the roadhouse: delete this line to ship without it)
KIT_MAPS.push('hotel');   // [hotel] (delete this line to ship without it)
KIT_MAPS.push('hospital');   // [v70] Mercy General (delete this line to ship without it)
KIT_MAPS.push('subway');   // [v70] the subway station (delete this line to ship without it)
KIT_MAPS.push('meatplant');   // [v70] the meat packing plant (delete this line to ship without it)
KIT_MAPS.push('ring');   // [v71] The Pit, where the Brick fights (delete this line to ship without it)
const items = new Items(world, setItemTransform);
// real doors, hinged, shut until something opens them (doors.js)
const doors = new Doors();
doors.audio = () => { const out = sfx.bus(); return out ? { ac: out.context, out } : null; };
let mapKit = null;
const mapsReady = Promise.all(KIT_MAPS.map(k => import('./maps/' + k + '.js?v=66').then(m => {
  const d = m.default;
  MAPS[d.key] = { ...d, kit: true, wallH: d.ceil ?? WALL_H };
  if (!MAP_KEYS.includes(d.key)) MAP_KEYS.splice(KIT_MAPS.filter(x => MAP_KEYS.includes(x)).length, 0, d.key);
}).catch(err => console.warn('map', k, err)))).then(() => {
  const cat = MENU.find(c => c.name === 'MAPS');
  if (cat) cat.items = MAP_KEYS.map(k => [() => (S.map === k ? '▶ ' : '') + MAPS[k].name, () => setMap(k)]);
  if (MAPS.club) FOLK.club = clubFolk(MAPS.club);
});
// Where you start, where the weapons table goes, where the first dummies stand.
// The open-square maps all use the old layout; a big map says where in its file.
const START = { x: 0, z: 1.5, yaw: 0, spots: null };
const tableGroup = new THREE.Group(); scene.add(tableGroup);
const TBL = { x: -1.9, z: -1.375, along: 0, on: true };
function placeTable(x, z, along, on = true, y = 0) {   // MANOR: y (a table up on a floor)
  Object.assign(TBL, { x, z, along, on, y });
  tableGroup.visible = on; tableGroup.position.set(x, y, z); tableGroup.rotation.y = along ? Math.PI / 2 : 0;
  const hx = along ? 2.175 : 0.55, hz = along ? 0.55 : 2.175;
  if (on) { TABLE.min.set(x - hx, 0.84 + y, z - hz); TABLE.max.set(x + hx, 0.9 + y, z + hz); }
  else { TABLE.min.set(9999, -1, 9999); TABLE.max.set(9999, -1, 9999); }
}
// a spot on the table (k: -1 one end .. 1 the other; side: across it)
function tableSpot(k, side = 0, out = new V3()) {
  if (!TBL.on) {   // no room for a table: they're laid out on the floor instead
    const f = tv3.set(-Math.sin(START.yaw), 0, -Math.cos(START.yaw)), r = tv2.set(Math.cos(START.yaw), 0, -Math.sin(START.yaw));
    return out.set(START.x, 0.06, START.z).addScaledVector(r, -1.0 + side).addScaledVector(f, 0.6 + (k + 1) * 1.4);
  }
  const L = 2.0 * k;
  return TBL.along ? out.set(TBL.x - L, 0.96 + (TBL.y ?? 0), TBL.z + side) : out.set(TBL.x + side, 0.96 + (TBL.y ?? 0), TBL.z - L);   // MANOR: + TBL.y
}
function boxFree(x0, z0, x1, z1) {
  if (Math.min(x0, z0) < -HALF + 0.3 || Math.max(x1, z1) > HALF - 0.3) return false;
  return !world.boxes.some(b => b !== TABLE && b.max.y > 0.05 && b.min.y < 1.7 && b.max.x > x0 && b.min.x < x1 && b.max.z > z0 && b.min.z < z1);
}
// maps that are a place, not a test range: no weapon table, no balls, no test dummies
const BARE = new Set(['city', 'club', 'prison', 'manor', 'bar' /* [bar] */]);   // (Atlas: no weapon table in the club, the prison or the manor; new maps get none either)
function placeStart(def) {
  if (!def.playerStart) {
    Object.assign(START, { x: 0, z: 1.5, yaw: 0, spots: null });
    placeTable(-1.9, -1.375, 0); return;
  }
  const [x, z, yaw] = def.playerStart;
  Object.assign(START, { x, z, yaw, spots: def.dummySpots ?? null });
  if (BARE.has(def.key)) { placeTable(0, 0, 0, false); return; }
  if (def.table) { placeTable(def.table[0], def.table[1], def.table[2], true, def.table[4] ?? 0); tableGroup.visible = !!def.table[3]; return; }   // (a map that says where, and draws its own)   // MANOR: table[4] = its floor's height
  // the table runs forward on your left (or right), squared up to the nearest quarter turn
  const q = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2), f = new V3(-Math.sin(q), 0, -Math.cos(q)), r = new V3(Math.cos(q), 0, -Math.sin(q));
  const along = Math.abs(f.x) > 0.5 ? 1 : 0;
  for (const [side, ahead] of [[-1.6, 2.5], [1.6, 2.5], [-1.3, 1.6], [1.3, 1.6]]) {
    const cx = x + r.x * side + f.x * ahead, cz = z + r.z * side + f.z * ahead, hx = along ? 2.3 : 0.65, hz = along ? 0.65 : 2.3;
    if (boxFree(cx - hx, cz - hz, cx + hx, cz + hz)) { placeTable(cx, cz, along); return; }
  }
  placeTable(0, 0, 0, false);
}
// ---- getting round walls: a flow field over a half-metre grid, towards you
const NAV = { cell: 0.25, n: 0, block: null, dist: null, t: 0, on: false };
function buildNav(def = null) {
  if (!def?.build) def = MAPS[S.map];   // [v71] (while a map's being put up S.map is still the last one)
  NAV.on = !!def?.kit;
  if (!NAV.on) { for (const d of dummies) d.steer = null; return; }
  const c = NAV.cell, n = NAV.n = Math.ceil(HALF * 2 / c);
  NAV.block = new Uint8Array(n * n); NAV.dist = new Int16Array(n * n);
  const gAt = def?.groundAt;   // MANOR: a map on a hill (the ground's own steps don't block; heights from the ground there)
  for (const b of world.boxes) {
    const g = gAt ? (b.ground ? 99 : gAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)) : 0;   // MANOR
    if (b.max.y < 0.4 + g || b.min.y > 1.6 + g) continue;
    // a cell is blocked if its middle is within a body's width of the box
    const e = 0.14, i0 = Math.max(0, Math.ceil((b.min.x - e + HALF) / c - 0.5)), i1 = Math.min(n - 1, Math.floor((b.max.x + e + HALF) / c - 0.5));
    const k0 = Math.max(0, Math.ceil((b.min.z - e + HALF) / c - 0.5)), k1 = Math.min(n - 1, Math.floor((b.max.z + e + HALF) / c - 0.5));
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) NAV.block[k * n + i] = 1;
  }
  if (def?.ledges) {   // [v71] the edge of a platform is as good as a wall
    const H = new Float32Array(n * n); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) H[k * n + i] = gAt((i + 0.5) * c - HALF, (k + 0.5) * c - HALF);
    for (let k = 1; k < n - 1; k++) for (let i = 1; i < n - 1; i++) { const q = k * n + i; if (Math.abs(H[q] - H[q + 1]) > 0.5 || Math.abs(H[q] - H[q - 1]) > 0.5 || Math.abs(H[q] - H[q + n]) > 0.5 || Math.abs(H[q] - H[q - n]) > 0.5) NAV.block[q] = 1; }
  }
}
const navCell = (x, z) => { const n = NAV.n, i = Math.floor((x + HALF) / NAV.cell), k = Math.floor((z + HALF) / NAV.cell); return i < 0 || k < 0 || i >= n || k >= n ? -1 : k * n + i; };
const NAV_Q = [];
// [body2] is there something solid between a body and the middle of a cell? (a thin wall's far side is next door on the grid)
function navWall(p, q) {
  const x = (q % NAV.n + 0.5) * NAV.cell - HALF, z = (Math.floor(q / NAV.n) + 0.5) * NAV.cell - HALF, dx = x - p.x, dz = z - p.z, y = p.y;
  for (const b of world.boxes) {
    if (b.max.y < y - 0.5 || b.min.y > y + 0.5 || Math.max(p.x, x) < b.min.x || Math.min(p.x, x) > b.max.x || Math.max(p.z, z) < b.min.z || Math.min(p.z, z) > b.max.z) continue;
    let a = 0, e = 1; if (dx) { const u = (b.min.x - p.x) / dx, v = (b.max.x - p.x) / dx; a = Math.max(a, Math.min(u, v)); e = Math.min(e, Math.max(u, v)); }
    if (dz) { const u = (b.min.z - p.z) / dz, v = (b.max.z - p.z) / dz; a = Math.max(a, Math.min(u, v)); e = Math.min(e, Math.max(u, v)); }
    if (a < e) return true;
  }
  return false;
}
function updateNav(dt) {
  if (!NAV.on || (NAV.t -= dt) > 0) return;
  NAV.t = 0.3;
  const n = NAV.n, D = NAV.dist, B = NAV.block, h = headPos(), s = navCell(h.x, h.z);
  D.fill(-1);
  if (s < 0) return;
  D[s] = 0; NAV_Q.length = 0; NAV_Q.push(s);
  for (let qi = 0; qi < NAV_Q.length; qi++) {
    const c = NAV_Q[qi], i = c % n, k = (c - i) / n, dd = D[c] + 1;
    if (i > 0 && !B[c - 1] && D[c - 1] < 0) { D[c - 1] = dd; NAV_Q.push(c - 1); }
    if (i < n - 1 && !B[c + 1] && D[c + 1] < 0) { D[c + 1] = dd; NAV_Q.push(c + 1); }
    if (k > 0 && !B[c - n] && D[c - n] < 0) { D[c - n] = dd; NAV_Q.push(c - n); }
    if (k < n - 1 && !B[c + n] && D[c + n] < 0) { D[c + n] = dd; NAV_Q.push(c + n); }
  }
  // each hostile body heads for whichever neighbouring cell is closest to you
  for (const d of dummies) {
    if (!d.alive) { d.steer = null; continue; }
    const p = d.p.pelvis.pos, c = navCell(p.x, p.z);
    const off = c >= 0 && B[c] && c !== s;   // [body2] shoved up against something, into a blocked cell: back to the nearest way round, not straight at the wall
    if (c < 0 || !off && (D[c] < 0 || D[c] <= 6)) { d.steer = null; continue; }
    let best = -1, bd = off ? 1e9 : D[c];
    const i = c % n;
    for (const o of [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]) {
      const q = c + o, qi = q % n;
      if (q < 0 || q >= n * n || Math.abs(qi - i) > 1 || B[q] || D[q] < 0) continue;
      if (D[q] < bd && !(off && navWall(p, q))) { bd = D[q]; best = q; }
    }
    if (best < 0) { d.steer = null; continue; }
    if (off) { (d.steer ??= new V3()).set((best % n + 0.5) * NAV.cell - HALF, 0, (Math.floor(best / n) + 0.5) * NAV.cell - HALF); continue; }   // [body2] (clear of it first, then round)
    // two cells on, so they cut corners like people do
    let nxt = best;
    for (const o of [-1, 1, -n, n]) { const q = best + o; if (q >= 0 && q < n * n && !B[q] && D[q] >= 0 && D[q] < D[nxt]) nxt = q; }
    (d.steer ??= new V3()).set((nxt % n + 0.5) * NAV.cell - HALF, 0, (Math.floor(nxt / n) + 0.5) * NAV.cell - HALF);
  }
}
// ------------------------------------------------------------ TOWNSFOLK
// People who live in a map: clerks behind their counters, a cook at the grill, people walking the
// block, campers round the fire. They aren't fighters. Violence scares them: they flinch and stare,
// put their hands up when you point a gun at them, duck down behind the counter, or run for it and
// hide. Left alone long enough, they calm down and go back to what they were doing.
const FOLK_SKIN = [0xe8c4a8, 0xd9ae8c, 0xc08a64, 0x9a6844, 0x6e4a30, 0xf0d2bc, 0xb47a52];
const FOLK_HAIR = [0x1a1410, 0x2a1e14, 0x4a3020, 0x6a4424, 0x8a7a68, 0xb09060, 0x101010, null];
const FOLK_SHIRT = { mart: 0xa8282c, hardware: 0xd06a1c, pawn: 0x30343c, diner: 0x6aa8b8, cook: 0xe6e2d8, black: 0x222327, dj: 0x24242a };
const CLUB_SHIRT = [0x141416, 0x141416, 0xdcdce0, 0x7a1a3a, 0x1a3a6a, 0x5a2a7a, 0x2a6a5a, 0xc8b040, 0x2a2a30, 0xb03050];
const FOLK_STREET = [0x3a4a5a, 0x5a3a3a, 0x2f4a38, 0x6a6458, 0x2a2a30, 0x7a5a3a, 0x445066, 0x5c4a62];
const FOLK = {
  city: [
    { role: 'clerk', at: [-11.8, 0.6, Math.PI / 2], shirt: 'mart', shop: 'mart' },        // the 24/7 mart, behind the register
    { role: 'clerk', at: [21.9, 0.48, 0], shirt: 'hardware', shop: 'hardware' },               // hardware, at the key machine
    { role: 'clerk', at: [-8.5, 17.2, Math.PI / 2], shirt: 'pawn', shop: 'pawn' },         // pawn shop, behind the cases
    { role: 'clerk', at: [-9.4, -21.55, 0], shirt: 'diner', shop: 'diner' },                // Rosie's: behind the counter
    { role: 'cook', at: [-12.0, -22.5, Math.PI], shirt: 'cook' },            // and at the flat-top
    { role: 'walker', route: [[-20.5, -2.4], [-15.8, -2.4], [-14.8, -3.5], [-1.2, -3.5], [10.4, -3.5], [21, -3.5]] },
    { role: 'walker', route: [[21, -14.2], [10.6, -14.2], [-0.8, -14.2], [-21, -14.2]] },
  ],
  camp: [0, 1, 2].map(i => ({ role: 'camper', ring: [-1.5, -5.5, 1.65, [-0.9, 1.6, 3.7][i]] })),
};
// Shoppers come in off the street, look round a shop or two, pay at the counter and go.
// region = where to browse (along shelves, found when the map loads), counter = where to pay.
const SHOPS = {
  city: {
    shops: [
      { name: 'mart', region: [-12.6, -0.2, -2.8, 5.4], counter: [-10.05, 0.95, -Math.PI / 2] },
      { name: 'hardware', region: [12.8, -0.2, 23.7, 8.6], counter: [21.9, 2.35, Math.PI] },
      { name: 'pawn', region: [-11.5, 13.9, -2.8, 23.4], counter: [-6.35, 17.2, -Math.PI / 2] },
      { name: 'diner', region: null, counter: [-9.7, -19.3, Math.PI] },
      { name: 'laundromat', region: [-23.5, -0.2, -13.4, 8.2], counter: null },
    ],
    exits: [[-21, -14.2], [21, -14.2], [21, -3.5], [-20.5, -2.4], [-0.9, 22.6], [10.8, 22.6]],
    max: 3,
  },
};
const SCARY = new Set(['hurtBad', 'agony', 'broken', 'dismember', 'dismemberArm', 'burn', 'burning', 'peeled', 'gutted', 'stabbed', 'throatCut', 'myArm']);
let folkScan = 0;
const folkOn = () => S.folk !== false;
function spawnFolk() {
  if (!folkOn()) return;
  if (S.map === 'club' && MAPS.club) FOLK.club = clubFolk(MAPS.club);   // a different crowd every night
  for (const o of MAPS[S.map]?.folk?.() ?? FOLK[S.map] ?? []) {   // PRISON: a map can bring its own people
    let x, z, yaw;
    if (o.ring) { const [fx, fz, r, a] = o.ring; x = fx + Math.cos(a) * r; z = fz + Math.sin(a) * r; yaw = Math.atan2(fx - x, fz - z); }
    else if (o.route) { const i = Math.floor(Math.random() * o.route.length); [x, z] = o.route[i]; yaw = 0; }
    else [x, z, yaw] = o.at;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const fem = o.female ?? (o.role !== 'bouncer' && o.role !== 'security' && Math.random() < 0.45);
    const bouncer = o.role === 'bouncer';
    const back = ALIVE.returning(o.role), looks = back ? back : o.opts ? o.opts : bouncer ? { skin: pick(FOLK_SKIN), hair: Math.random() < 0.55 ? null : 0x141210, shirt: FOLK_SHIRT.black, speed: 1.05, female: false, scale: 1.15 + Math.random() * 0.07, muscle: 1.36 + Math.random() * 0.1 }   // big lads
      : { skin: pick(FOLK_SKIN), hair: fem ? pick(FEM_HAIR_COL) : pick(FOLK_HAIR), shirt: o.shirt ? FOLK_SHIRT[o.shirt] : fem && !o.palette ? undefined : pick(o.palette ?? FOLK_STREET), speed: 0.9 + Math.random() * 0.2, female: fem, scale: fem ? 0.93 + Math.random() * 0.04 : 0.97 + Math.random() * 0.06 };
    const d = spawnDummy(x, z, looks);
    d.yaw = yaw;
    d.folk = { role: o.role, home: { x, z, yaw }, route: o.route, ri: o.route ? (o.route.findIndex(p => p[0] === x && p[1] === z) + 1) % o.route.length : 0, dir: 1,
      state: 'calm', fear: 0, aimT: 0, t: Math.random() * 6, say: 0, waveCd: 0, seen: new Set(), src: null, to: null, look: looks };
    if (back) ALIVE.isBack(d);   // [v71] you've met
    d.hold = true; d.faceYaw = yaw;
    if (o.shop) d.folk.shop = o.shop;
    if (o.style) d.folk.style = o.style;
    if (o.base) { d.folk.baseY = o.base; d.base = o.base; for (const p of d.all) { p.pos.y += o.base; p.prev.y += o.base; } d.folk.up = o.base > 1.5; }   // up on the DJ's stage, or upstairs
    if (o.sit) { d.folk.sit = o.sit; d.seated = true; }
    if (o.act !== undefined) d.folk.act = o.act;
    // some carry: the bouncers often, now and then anyone else
    if (o.dress) o.dress(d, d.folk);   // PRISON
    else if (bouncer) dressBouncer(d);
    else if (!/dj|queue|stall|sitter/.test(o.role) && Math.random() < (CLUB_ROLES.has(o.role) ? 0.05 : 0.15)) { giveHolster(d, pick(['compact', 'snub', 'service', 'revolver', 'pistol'])); d.brave = Math.random(); }
    if (DR.on() && DR.wants(o)) giveGlass(d);   // [club2]
  }
  shopsReady();
}
// something frightening happened at p: a shot, a blast, a scream, someone dying
function folkAlarm(p, loud, radius, from = null) {
  life.noise(p, Math.min(1, loud));
  MAPS[S.map]?.herd?.noise(p, loud);
  for (const d of dummies) {
    const f = d.folk;
    if (!f || !d.alive || d === from) continue;
    const dist = Math.hypot(d.p.chest.pos.x - p.x, d.p.chest.pos.z - p.z);
    if (dist > radius) continue;
    folkSleep(d, false);
    let k = loud * (1 - 0.6 * dist / radius);
    if (dist > 1.5 && wallsBetween(d.p.head.pos, p)) k *= 0.45;   // heard through a wall
    f.fear = Math.min(1.3, f.fear + k); f.src = { x: p.x, z: p.z };
  }
}
// is the straight line from a to b clear to walk along (with a body's width)?
function walkable(ax, az, bx, bz, r = 0.28) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6, ux = dx / len, uz = dz / len, gAt = MAPS[S.map]?.ledges ? MAPS[S.map].groundAt : null;
  let lo = 0, hi = 0;
  if (gAt) { let g = lo = hi = gAt(ax, az); for (let q = 0.2; q < len + 0.2; q += 0.2) { const e = Math.min(q, len), g2 = gAt(ax + ux * e, az + uz * e); if (Math.abs(g2 - g) > 0.45) return false; g = g2; lo = Math.min(lo, g); hi = Math.max(hi, g); } }   // [v71] not off the edge of anything
  for (const b of world.boxes) {
    if (b.max.y < 0.45 + lo || b.min.y > 1.6 + hi || (gAt && b.ground)) continue;
    let t0 = 0, t1 = len;
    for (const [o, u, lo, hi] of [[ax, ux, b.min.x - r, b.max.x + r], [az, uz, b.min.z - r, b.max.z + r]]) {
      if (Math.abs(u) < 1e-6) { if (o < lo || o > hi) { t0 = 1; t1 = 0; } continue; }
      let ta = (lo - o) / u, tb = (hi - o) / u; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 < t1) return false;
  }
  return true;
}
// somewhere to run to: clear to get to, and away from the danger
function fleeSpot(d, from) {
  const me = d.p.pelvis.pos; let best = null, bs = -Infinity;
  for (const [r0, r1] of [[7, 16], [3, 7]]) {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0), x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r;
      if (Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1 || !walkable(me.x, me.z, x, z)) continue;
      const away = Math.hypot(x - from.x, z - from.z), toward = ((x - me.x) * (from.x - me.x) + (z - me.z) * (from.z - me.z)) / r;
      const sc = away - Math.max(0, toward) * 1.5;
      if (sc > bs) { bs = sc; best = { x, z }; }
    }
    if (best) return best;
  }
  return null;
}
// Far off and calm, a clerk or a camper just stays put: frozen and skipped (cheap on the Quest)
// until you come near or something happens.
function folkSleep(d, on) {
  if (!!d.asleep === on) return;
  d.asleep = on; d.syncOnce = on; if (!on) d.group.visible = true;
  for (const p of d.all) {
    if (on) { if (!p.pinned) { p.pinned = true; p.zz = true; } }
    else if (p.zz) { p.pinned = false; p.zz = false; p.prev.copy(p.pos); }
  }
}
// ---- getting about: a breadth-first search over the nav grid, then pulled tight into a few waypoints
const NAVP = { prev: null, q: null };
function navFree(x, z) { const c = navCell(x, z); return c >= 0 && !(NAV.wide ?? NAV.block)[c]; }
function navNear(x, z) {   // the nearest free cell to a point (standing right against a shelf, say)
  if (navFree(x, z)) return navCell(x, z);
  for (let r = 1; r < 6; r++) for (let a = 0; a < 8; a++) { const x2 = x + Math.cos(a * Math.PI / 4) * r * NAV.cell, z2 = z + Math.sin(a * Math.PI / 4) * r * NAV.cell; if (navFree(x2, z2)) return navCell(x2, z2); }
  return -1;
}
function navPath(ax, az, bx, bz) {
  if (!NAV.on || !NAV.block) return [{ x: bx, z: bz }];
  const n = NAV.n, B = NAV.wide ?? NAV.block, s = navNear(ax, az), g = navNear(bx, bz);
  if (s < 0 || g < 0) return null;
  if (!NAVP.prev || NAVP.prev.length !== n * n) { NAVP.prev = new Int32Array(n * n); NAVP.q = new Int32Array(n * n); }
  const P = NAVP.prev, Q = NAVP.q; P.fill(-1); P[s] = s;
  let qh = 0, qt = 0; Q[qt++] = s;
  while (qh < qt) {
    const c = Q[qh++]; if (c === g) break;
    const i = c % n, k = (c - i) / n;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i2 = i + di, k2 = k + dk; if (i2 < 0 || k2 < 0 || i2 >= n || k2 >= n) continue;
      const c2 = k2 * n + i2; if (B[c2] || P[c2] >= 0) continue;
      if (di && dk && (B[k * n + i2] || B[k2 * n + i])) continue;   // no cutting corners
      P[c2] = c; Q[qt++] = c2;
    }
  }
  if (P[g] < 0) return null;
  const cells = []; for (let c = g; c !== s; c = P[c]) cells.push(c); cells.push(s); cells.reverse();
  const at = c => ({ x: (c % n + 0.5) * NAV.cell - HALF, z: (Math.floor(c / n) + 0.5) * NAV.cell - HALF });
  // string-pull: skip ahead to the furthest point you can walk straight to
  const pts = cells.map(at), out = []; let cur = { x: ax, z: az }, i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !walkable(cur.x, cur.z, pts[j].x, pts[j].z, 0.2)) j--;
    out.push(pts[j]); cur = pts[j]; i = j;
  }
  out.push({ x: bx, z: bz });
  return out;
}
// where to stand to look at a shelf: free floor with something shelf-high right in front
function shopsReady() {
  NAV.wide = null;
  const def = SHOPS[S.map]; if (!def || !NAV.on || !NAV.block) return;
  // people keep a body's width off walls and shelves (which also closes the narrow back doors: shoppers use the front)
  const n = NAV.n, B = NAV.block, W = NAV.wide = new Uint8Array(n * n);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    if (!B[k * n + i]) continue;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) { const i2 = i + di, k2 = k + dk; if (i2 >= 0 && k2 >= 0 && i2 < n && k2 < n) W[k2 * n + i2] = 1; }
  }
  for (const sh of def.shops) {
    sh.spots = [];
    if (!sh.region) continue;
    const [x0, z0, x1, z1] = sh.region;
    for (let x = x0; x <= x1; x += 0.5) for (let z = z0; z <= z1; z += 0.5) {
      const fr = (x2, z2) => { const c = navCell(x2, z2); return c >= 0 && !B[c]; };
      if (!fr(x, z) || !fr(x + 0.15, z) || !fr(x - 0.15, z) || !fr(x, z + 0.15) || !fr(x, z - 0.15)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const px = x + dx * 0.6, pz = z + dz * 0.6;
        if (world.boxes.some(b => b.max.y > 1.0 && b.min.y < 0.9 && px > b.min.x && px < b.max.x && pz > b.min.z && pz < b.max.z)) { sh.spots.push([x, z, Math.atan2(dx, dz)]); break; }
      }
    }
  }
}
// a paper bag for whatever they bought
const bagGeo = (() => { const g = new THREE.BoxGeometry(0.22, 0.27, 0.13); g.translate(0, -0.2, 0); return g; })();
const bagMat = new THREE.MeshStandardMaterial({ color: 0xa8865a, roughness: 0.95 });
const bagTop = new THREE.BoxGeometry(0.23, 0.035, 0.14).translate(0, -0.08, 0);
const bags = [];
function giveBag(d) {
  const m = new THREE.Mesh(bagGeo, bagMat); m.add(new THREE.Mesh(bagTop, new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.95 })));
  scene.add(m); d.folk.bag = m; bags.push(m);
}
function dropBag(d) {
  const m = d.folk?.bag; if (!m) return;
  d.folk.bag = null; m.position.y = 0.2 + (S.map === 'city' ? 0 : 0); m.rotation.set(0, d.yaw, Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1));
}
function clearBags() { for (const m of bags) m.removeFromParent(); bags.length = 0; }
function bagsTick() {
  for (const d of dummies) {
    const m = d.folk?.bag; if (!m) continue;
    if (!d.alive || d.state !== 'stand' || d.folk.state === 'flee' || d.bone.rForearm.severed) { dropBag(d); continue; }
    m.position.copy(d.p.rHand.pos); m.rotation.set(0, d.yaw, 0);
  }
}
let shopperT = 4;
function shopperTick(dt) {
  const def = SHOPS[S.map];
  if (!def || !folkOn() || SV.on || (shopperT -= dt) > 0) return;
  shopperT = 9 + Math.random() * 14;
  if (dummies.filter(d => d.folk?.role === 'shopper').length >= def.max || dummies.length >= MAX_DUMMIES - 2) return;
  const head = headPos(), ok = def.exits.filter(([x, z]) => Math.hypot(x - head.x, z - head.z) > 12);
  if (!ok.length) return;
  const [x, z] = ok[Math.floor(Math.random() * ok.length)];
  makeShopper(x, z, Math.random() < 0.3);
}
// someone with errands to run (or, passing, just on their way somewhere else)
function makeShopper(x, z, passing = false) {
  const def = SHOPS[S.map], pick = a => a[Math.floor(Math.random() * a.length)];
  // a list of things to do: one or two shops, a few shelves in each, the counter, then off again
  const plan = [], shops = def && !passing ? def.shops.filter(s => s.counter || s.spots?.length) : [];
  for (const sh of [...shops].sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.35 ? 2 : 1)) {
    const n = sh.spots?.length ? 1 + Math.floor(Math.random() * 3) : 0;
    for (let i = 0; i < n; i++) { const sp = pick(sh.spots); plan.push({ go: [sp[0], sp[1]], yaw: sp[2], pose: 'browse', wait: 3 + Math.random() * 5 }); }
    if (sh.counter) plan.push({ go: [sh.counter[0], sh.counter[1]], yaw: sh.counter[2], pose: 'pay', wait: 3 + Math.random() * 3, pay: sh.name });
  }
  const exits = def?.exits ?? [[x, z]];
  plan.push({ go: pick(exits.filter(e => Math.hypot(e[0] - x, e[1] - z) > 8).concat(exits.length ? [] : [[x, z]])) ?? exits[0], leave: true });
  const fem = Math.random() < 0.5;
  const d = spawnDummy(x, z, { skin: pick(FOLK_SKIN), hair: pick(fem ? FEM_HAIR_COL : FOLK_HAIR), shirt: fem ? undefined : pick(FOLK_STREET), speed: 0.9 + Math.random() * 0.2, female: fem });
  d.folk = { role: 'shopper', home: { x, z, yaw: 0 }, plan, step: 0, path: null, state: 'calm', fear: 0, aimT: 0, t: 0, say: 0, waveCd: 10, seen: new Set(), src: null, to: null };
  d.hold = true;
  if (Math.random() < 0.12) { giveHolster(d, pick(['compact', 'snub', 'service', 'revolver'])); d.brave = Math.random(); }
  return d;
}
function removeFolk(d) {
  if (d.hol?.t) removeTool(d.hol.t);   // (their gun goes with them)
  dropBag(d); releaseBody(d); disposeDummy(d); const i = dummies.indexOf(d); if (i >= 0) dummies.splice(i, 1);
}
// one shopper's errands
function shopperCalm(d, f, me, dist, toYou, dt) {
  const def = SHOPS[S.map];
  let st = f.plan[f.step];
  if (!def && (!st || st.leave)) {   // nowhere to shop here: just stroll about
    let to = null;
    for (let i = 0; i < 12 && !to; i++) { const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6, x = me.x + Math.sin(a) * r, z = me.z + Math.cos(a) * r; if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 && walkable(me.x, me.z, x, z)) to = [x, z]; }
    f.plan = [{ go: to ?? [me.x, me.z], yaw: Math.random() * 6.28, pose: Math.random() < 0.5 ? 'phone' : null, wait: 2 + Math.random() * 5 }]; f.step = 0; f.path = null; st = f.plan[0];
  }
  if (!st) { f.plan.push({ go: def.exits[0], leave: true }); return; }
  if (!f.path) { f.path = navPath(me.x, me.z, st.go[0], st.go[1]) ?? []; f.pi = 0; f.stuck = 0; f.best = Infinity; }
  const wp = f.path[f.pi];
  if (wp) {
    const dd = Math.hypot(wp.x - me.x, wp.z - me.z), last = f.pi === f.path.length - 1;
    if (dd < (last ? 0.45 : 0.6)) { f.pi++; f.stuck = 0; f.best = Infinity; }
    else {
      d.goal = wp; d.goalSpeed = 0.65;
      if (dd < f.best - 0.25) { f.best = dd; f.stuck = 0; }
      else if ((f.stuck += dt) > 3) {   // not getting anywhere: close enough, or find another way, or give up on it
        if (last && dd < 1.0) { f.pi++; return; }
        f.path = null; if ((f.tries = (f.tries ?? 0) + 1) > 2) { f.tries = 0; f.step++; }
      }
    }
    return;
  }
  f.tries = 0;
  // there
  if (st.leave) { if (dist > 9) removeFolk(d); else { st.go = def.exits.reduce((a, b) => Math.hypot(b[0] - head2.x, b[1] - head2.z) > Math.hypot(a[0] - head2.x, a[1] - head2.z) ? b : a); f.path = null; } return; }
  d.faceYaw = st.yaw; d.pose = st.pose;
  if (st.pay) {   // the clerk has to be there, alive and not hiding
    const clerk = dummies.find(o => o.folk?.shop === st.pay && o.alive);
    if (!clerk || clerk.folk.state !== 'calm') { f.step++; f.path = null; return; }
    if (clerk.folk.serving !== d) { clerk.folk.serving = d; folkSleep(clerk, false); }
  }
  if ((st.wait -= dt) <= 0) {
    if (st.pay) { const clerk = dummies.find(o => o.folk?.shop === st.pay); if (clerk) clerk.folk.serving = null; if (!f.bag) giveBag(d); }
    f.step++; f.path = null;
  }
}
const head2 = new V3();
// the wildlife: fed bodies, hands and head each frame; its events become sound
let lifeClock = 0, wingsCd = 0;
const lifeHands = [], lifeBodies = [];
function lifeTick(dt) {
  lifeClock += dt; wingsCd -= dt;
  lifeHands.length = 0;
  for (const h of inVR ? vrHands : [desk]) { lifeHands.push(h.pos); if (h.held?.type === 'tool') lifeHands.push(h.held.tool.b.pos); }
  lifeBodies.length = 0;
  for (const d of dummies) if (!d.alive && !d.gone) lifeBodies.push({ pos: d.p.chest.pos, deadFor: lifeClock - (d.diedAt ?? lifeClock - 60), top: 0.12 });
  let ev;
  try { ev = life.update(dt, { head: headPos(), hands: lifeHands, bodies: lifeBodies }); } catch (e) { if (!lifeTick.err) { lifeTick.err = 1; console.error(e); } return; }
  for (const e of ev) if (e.type === 'takeoff' && wingsCd <= 0) { wingsCd = 0.12; sfx.wings?.(e.pos, e.n ?? 3, e.kind === 'pigeon' || e.kind === 'crow', !!e.calm); }
  sfx.buzz?.(life.buzzLevel(headPos()));
}
// hit by something you threw, not hard enough to hurt: a flinch, a glare, a 'stop it!'
// Keep it up and they've had enough: shoppers leave, everyone else runs.
function pelted(d, b, mine) {
  const f = d.folk;
  if (d.asleep) folkSleep(d, false);
  if (!f) { if (d.state === 'stand' && Math.random() < 0.7) Dummy.say(d, 'pelted'); return; }   // the test dummies complain too
  const head = headPos();
  f.src = mine ? { x: head.x, z: head.z } : { x: b.b.pos.x, z: b.b.pos.z };
  if (!mine) { f.fear = Math.max(f.fear, 0.4); return; }   // knocked off a shelf by something else: just a fright
  const now = performance.now();
  if (now - (f.peltAt ?? 0) > 25000) f.pelts = 0;
  f.peltAt = now; f.pelts = (f.pelts ?? 0) + 1;
  if (f.state === 'flee' || f.state === 'hide' || f.state === 'handsup') { folkSay(d, 'panicked', 0.5); return; }
  folkSay(d, f.pelts >= 3 ? 'panicked' : 'pelted', 0.9);
  if (f.pelts >= 3) { f.fear = Math.max(f.fear, 0.8); f.annoyT = 0; }          // enough: get away from this person
  else if (f.pelts === 2) { f.annoyT = 6; if (f.role === 'shopper') f.fear = Math.max(f.fear, 0.36); }   // a shopper decides to go home
  else f.annoyT = 4;
}
// something you threw flew past their head or landed at their feet
function nearMiss(it) {
  for (const d of dummies) {
    const f = d.folk;
    if (!f || !d.alive || d.state !== 'stand' || it.missed?.has(d)) continue;
    const hd = Math.sqrt(segSeg(it.pos, it.pos, d.p.pelvis.pos, d.p.head.pos)), fd = Math.hypot(it.pos.x - d.p.pelvis.pos.x, it.pos.z - d.p.pelvis.pos.z);
    if (hd > 0.8 && !(fd < 0.9 && it.pos.y < 0.4)) continue;
    // only once it's gone past (still coming at them, it may yet hit)
    const p0 = it.parts[0]; tv2.subVectors(p0.pos, p0.prev); tv3.subVectors(it.pos, d.p.chest.pos); tv3.y = 0;
    if (tv2.x * tv3.x + tv2.z * tv3.z < 0 && !(it.pos.y < 0.4)) continue;
    (it.missed ??= new Set()).add(d);
    if (d.asleep) folkSleep(d, false);
    if (f.state === 'calm' || f.state === 'return' || f.state === 'annoyed') { const head = headPos(); f.src = { x: head.x, z: head.z }; f.fear = Math.max(f.fear, 0.36); f.annoyT = Math.max(f.annoyT ?? 0, 3); }
  }
}
function folkSay(d, ev, chance = 1) { if (Math.random() < chance && !ALIVE.instead(d, ev)) Dummy.say(d, ev); }
function folkTick(dt) {
  shopperTick(dt); bagsTick(); DR.tick(dt); PH.tick(dt);   // [club2] [v65 phone]
  if (!dummies.some(d => d.folk)) return;
  const head = headPos(), scan = (folkScan -= dt) <= 0;
  if (scan) folkScan = 0.4;
  // what you've got in your hands
  const arms = [];
  for (const h of inVR ? vrHands : [desk]) { const t = h.held?.type === 'tool' ? h.held.tool : null; if (t && !t.def.remote && !t.def.spawner) arms.push({ t, h }); }
  head2.copy(head);
  for (const d of [...dummies]) {
    const f = d.folk;
    if (!f) continue;
    if (!d.alive) { folkSleep(d, false); if (f.state !== 'dead') { f.state = 'dead'; d.hold = false; d.pose = null; d.goal = null; HEAT.t = performance.now() / 1000; if (f.life?.act || f.life?.mate) lifeEnd(d); } continue; }
    if (d.state !== 'stand' || d.heldBy || d.fireT > 0) { folkSleep(d, false); f.fear = Math.max(f.fear, d.heldBy || d.state === 'down' ? 1.2 : f.fear); d.goal = null; d.pose = null; continue; }   // physics has them
    if (d.sentry) { d.sentry(dt, head, arms); continue; }   // [manor] the estate's guards do their own thinking (maps/manor_guards.js)
    const me = d.p.pelvis.pos, dx = head.x - me.x, dz = head.z - me.z, dist = Math.hypot(dx, dz), toYou = Math.atan2(dx, dz);
    f.t += dt; f.say -= dt; f.waveCd -= dt;
    folkTrouble(d, f, me, dist);
    if (f.fighting && folkFight(d, f, me, dist, dt)) continue;   // squaring up to you (or in a gunfight): the fight runs them
    // a gun pointed at me, a blade in my face, a chainsaw coming
    let aimed = false;
    for (const { t } of arms) {
      if (t.def.melee) { if (dist < (t.def.saw ? 4.5 : 2.6)) f.fear = Math.min(1.3, f.fear + dt * (t.def.saw ? 0.35 : 0.12)); continue; }
      tv.copy(NEG_Z).applyQuaternion(t.mesh.quaternion); tv2.subVectors(d.p.chest.pos, t.mesh.position);
      const r = tv2.length(); if (r < 15 && tv2.dot(tv) / r > 0.965) aimed = true;
    }
    if (aimed) { f.aimT = 1.4; f.fear = Math.max(f.fear, 0.32); } else f.aimT -= dt;
    const still = f.role !== 'walker' && f.role !== 'shopper' && f.state === 'calm' && f.fear < 0.05 && !d.heldBy && !(f.waveT > 0) && !f.serving && !f.fighting && !f.pour && !d.ga && !f.life?.act && !f.life?.mate && !DR.busy(d);   // [club2] busy
    const mf = MAPS[S.map]?.folkFar, far = S.map === 'club' ? 8 : mf?.[0] ?? 13, vy = Math.abs(head.y - 1.6 - (d.base ?? 0)) > 2.5 ? mf?.[1] ?? 6 : 0;   // PRISON: folkFar
    // (in the club: a big crowd, so only the people round you are awake; other floor counts as further)
    if (d.asleep) { if (still && dist + vy > far - 2) continue; folkSleep(d, false); }
    else if (still && dist + vy > far && (f.st ?? 0) > 2.5 && Math.hypot(f.home.x - me.x, f.home.z - me.z) < 0.5 && ((d.poseK ?? 0) > 0.97 || (d.poseK ?? 0) < 0.03)) { folkSleep(d, true); continue; }
    // bodies on the floor: the first sight of each one is a shock
    if (scan) for (const o of dummies) if (o !== d && !o.alive && !f.seen.has(o)) {
      const pd = o.p.chest.pos.distanceTo(d.p.head.pos);
      if (pd < 8 && !wallsBetween(d.p.head.pos, o.p.chest.pos)) { f.seen.add(o); ALIVE.sawBody(d); f.fear = Math.min(1.3, f.fear + (pd < 4 ? 0.7 : 0.45)); f.src = { x: o.p.chest.pos.x, z: o.p.chest.pos.z }; }
    }
    // calming down takes a while, and doesn't happen at all with you standing over them armed
    f.fear = Math.max(0, f.fear - dt * (arms.length && dist < 4 ? 0.004 : f.state === 'hide' && dist < 8 ? 0.012 : 0.035));
    if (f.fear < 0.65) f.struck = false;
    const clerk = f.role === 'clerk' || f.role === 'cook', homeD = Math.hypot(f.home.x - me.x, f.home.z - me.z);
    if (ALIVE.mind(d, f, me, dist, toYou, dt, f.aimT > 0)) continue;   // [v71] frozen, on the phone to the police, dragging a friend out
    // what to do now
    let next;
    if (f.aimT > 0 && dist < 15 && !f.struck) next = 'handsup';
    else if (f.fear >= 0.65 || f.struck) {
      if (clerk && dist > 2.6 && f.state !== 'flee') next = 'hide';                   // down behind the counter
      else if (f.state === 'hide' && dist > 6.5) next = 'hide';
      else if (f.state === 'flee' && f.to) next = 'flee';
      else next = 'flee';
    } else if (f.fear >= 0.3) next = f.state === 'hide' || f.state === 'flee' ? 'hide' : 'alarm';
    else if (f.annoyT > 0) next = 'annoyed';
    if (next === 'flee' && (f.up || d.base > 1.5) && !MAPS[S.map]?.ledges) next = 'hide';   // upstairs (no way to find the stairs): get down where they are
    if (!next) next = f.state === 'calm' || f.state === 'annoyed' && f.role === 'shopper' && (f.pelts ?? 0) < 2 ? 'calm' : 'return';   // one can at a shopper: they carry on shopping
    if (next !== f.state) {
      const was = f.state; f.state = next; f.st = 0;
      if (was === 'calm' && (f.life?.act || f.life?.mate)) lifeEnd(d);
      if (was === 'calm' && d.ga?.kind === 'pickup') abortGA(d);
      if (next === 'alarm' && was === 'calm') folkSay(d, 'startled', 0.7);
      if (next === 'handsup') { folkSay(d, 'pleading', 0.8); f.say = 5 + Math.random() * 3; }
      if (next === 'flee') { f.to = fleeSpot(d, f.src && dist > 3 ? f.src : head); folkSay(d, 'panicked'); f.say = 4 + Math.random() * 3; }
      if (next === 'calm') { d.pose = null; f.t = 0; }
    }
    f.st = (f.st ?? 0) + dt; f.annoyT = (f.annoyT ?? 0) - dt;
    if (d.ga) continue;   // busy with a gun (picking one up, putting one away): that runs them
    // and do it
    d.goal = null; d.goalSpeed = 1; d.hold = true; d.pose = null; d.seated = false;
    switch (f.state) {
      case 'handsup':
        d.faceYaw = toYou; d.pose = 'handsUp';
        if (f.say <= 0) { folkSay(d, 'pleading', 0.6); f.say = 6 + Math.random() * 4; }
        break;
      case 'annoyed':   // turn round and glare at you; keep your distance
        d.faceYaw = toYou;
        if (dist < 1.4) { d.goal = { x: me.x - dx / dist * 0.9, z: me.z - dz / dist * 0.9 }; d.goalSpeed = 0.6; }
        f.serving = null;
        break;
      case 'alarm':   // stop dead and stare at whatever it was; back off if you come close
        d.faceYaw = dist < 6 || !f.src ? toYou : Math.atan2(f.src.x - me.x, f.src.z - me.z);
        if (dist < 1.8) { d.goal = { x: me.x - dx / dist * 1.2, z: me.z - dz / dist * 1.2 }; d.goalSpeed = 0.7; }
        break;
      case 'hide':
        if (clerk && homeD > 0.5 && f.fear >= 0.65 && !f.to) { d.goal = f.home; d.goalSpeed = 1.9; break; }
        d.faceYaw = toYou + Math.PI; d.pose = 'cower';
        if (f.say <= 0 && dist < 10) { folkSay(d, 'whimper', 0.7); f.say = 8 + Math.random() * 6; }
        break;
      case 'flee':
        if (!f.to || f.st > 9) f.to = null;
        if (f.to && Math.hypot(f.to.x - me.x, f.to.z - me.z) > 0.8) { d.goal = f.to; d.goalSpeed = 2.0; }
        else { f.to = dist > 8 ? null : fleeSpot(d, head); f.st = 0; if (!f.to) f.state = 'hide'; }
        if (f.say <= 0) { folkSay(d, 'panicked', 0.8); f.say = 4 + Math.random() * 4; }
        break;
      case 'return': {   // back to where they belong
        if (f.role === 'shopper') {   // shaken: forget the shopping and go home
          const ex = SHOPS[S.map]?.exits ?? [[f.home.x, f.home.z]];
          f.plan = [{ go: ex.reduce((a, b) => Math.hypot(b[0] - head.x, b[1] - head.z) > Math.hypot(a[0] - head.x, a[1] - head.z) ? b : a), leave: true }];
          f.step = 0; f.path = null; f.state = 'calm'; break;
        }
        const to = f.route ? nearestStop(f, me) : f.home;
        if (Math.hypot(to.x - me.x, to.z - me.z) > 0.5) { d.goal = to; d.goalSpeed = 0.75; } else f.state = 'calm';
        break;
      }
      case 'calm': if (DR.mind(d, f, me, dist, toYou, dt)) break;   // [club2] serving you, taken with you, or being sick
        if (f.role === 'shopper') shopperCalm(d, f, me, dist, toYou, dt); else folkCalm(d, f, me, dist, toYou, homeD, dt); break;
    }
  }
}
function nearestStop(f, me) {
  let bi = 0, bd = Infinity;
  f.route.forEach(([x, z], i) => { const dd = Math.hypot(x - me.x, z - me.z); if (dd < bd) { bd = dd; bi = i; } });
  f.ri = bi; return { x: f.route[bi][0], z: f.route[bi][1] };
}
// ------------------------------------------------------------ the club
// Its regulars: a floor full of dancers (each with their own moves, all on the beat),
// the DJ up on the stage, bar staff, people propped at the bar, a bouncer on the door.
const CLUB_ROLES = new Set(['dancer', 'dj', 'bartender', 'patron', 'bouncer', 'sitter', 'rail', 'chatter', 'phoner', 'sinker', 'stall', 'staffer', 'queue']);
// Who's in tonight. Rerolled every visit: the booths and the toilets are only sometimes in use.
// Upstairs spots carry their floor height (y); people up there stay up there.
function clubFolk(def) {
  const out = [], dj = def.dj ?? [0, 0, 0], STY = ['pump', 'sway', 'up', 'shuffle'], R = Math.random, pick = a => a[Math.floor(R() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const face = (x, z) => Math.atan2(dj[0] - x, dj[2] - z), lite = inVR;   // (the headset gets a slightly thinner crowd)
  const add = (role, x, y, z, yaw, o = {}) => out.push({ role, at: [x, z, yaw], base: y > 0.05 ? y : undefined, palette: o.shirt ? undefined : CLUB_SHIRT, ...o });
  const nD = def.crowd ? (lite ? 14 : 17) : 8;
  for (const [x, z] of (def.dancers ?? []).filter((_, i) => def.crowd || i % 2 === 0).slice(0, nD)) add('dancer', x, 0, z, face(x, z) + (R() - 0.5) * 0.8, { style: pick(STY) });
  if (def.dj) out.push({ role: 'dj', at: [dj[0], dj[2], def.djYaw ?? Math.PI], shirt: 'dj', base: dj[1], female: false });
  for (const [x, z, yaw] of (def.bar ?? []).slice(0, def.crowd ? 3 : 2)) add('bartender', x, 0, z, yaw, { shirt: 'black' });
  for (const [x, z, yaw] of (def.bar ?? []).slice(3, def.crowd ? 6 : 5)) add('patron', x, 0, z, yaw);
  for (const st of def.staff ?? []) if (st[3] === 'bouncer' || st[3] === 'security') add('bouncer', st[0], 0, st[1], st[2], { shirt: 'black', female: false });
    else if (def.crowd && (st[3] === 'cloakroom' || st[3] === 'id booth')) add('staffer', st[0], 0, st[1], st[2], { shirt: 'black' });
  // the line outside, waiting to get in
  for (const [x, z, yaw] of (def.queue ?? []).slice(0, lite ? 6 : 8)) add('queue', x, 0, z, yaw, { act: pick(['phone', 'chat', 'folded', null, 'phone']) });
  // upstairs and round the edges
  const KIND = { rail: 'rail', bar2: 'patron', barman: 'bartender', sit: 'sitter', stand: 'chatter' };
  let nl = lite ? 6 : 9;
  for (const [x, y, z, yaw, kind] of shuffle(def.lounge ?? []).sort((a, b) => (b[4] === 'barman') - (a[4] === 'barman'))) {
    if (kind === 'barman') { add('bartender', x, y, z, yaw, { shirt: 'black' }); continue; }
    if (nl-- > 0) add(KIND[kind] ?? 'chatter', x, y, z, yaw, kind === 'sit' ? { sit: pick(['sit', 'sitdrink', 'sitchat']) } : {});
  }
  const CK = { dance: 'dancer', chat: 'chatter', drink: 'patron', phone: 'phoner', rail: 'rail' };
  if (def.crowd) add('bouncer', 16.0, 0, -6.1, Math.atan2(10 - 16, -14 + 6.1), { shirt: 'black', female: false });   // one more, watching the floor
  for (const [x, y, z, yaw, kind] of shuffle(def.crowd ?? []).filter(c => Math.hypot(c[0] - 16, c[2] + 6.1) > 0.8 || c[1] > 0.05).slice(0, lite ? 7 : 10)) add(CK[kind] ?? 'chatter', x, y, z, yaw, kind === 'dance' ? { style: pick(STY) } : {});
  // private booths: some taken tonight, some empty
  for (const b of def.booths ?? []) {
    if (R() > 0.4) continue;
    const n = 2 + Math.floor(R() * 2);
    for (const [x, z, yaw] of shuffle(b.seats ?? []).slice(0, n)) add('sitter', x, b.y ?? 0, z, yaw, { sit: pick(['sit', 'sitdrink', 'sitchat', 'sitchat']), seatH: b.seatH });
    if (b.stand?.length && R() < 0.3) { const [x, z, yaw] = b.stand[0]; add('chatter', x, b.y ?? 0, z, yaw); }
  }
  // the toilets: now and then someone at the sinks, in a stall, hanging about
  for (const r of def.restrooms ?? []) {
    const sex = /wom|lad|girl|female|her/i.test(r.name ?? '') ? true : /\bmen|gent|boy|male|him/i.test(r.name ?? '') ? false : undefined;
    if (R() < 0.6 && r.sinks?.length) { const [x, z, yaw] = pick(r.sinks); add('sinker', x, r.y ?? 0, z, yaw, { female: sex }); }
    if (R() < 0.35 && r.stalls?.length) { const [x, z, yaw] = pick(r.stalls); add('stall', x, r.y ?? 0, z, yaw, { female: sex }); }
    if (R() < 0.35 && r.lean?.length) { const [x, z, yaw] = pick(r.lean); add('phoner', x, r.y ?? 0, z, yaw, { female: sex }); }
  }
  return out;
}
function clubCalm(d, f, dist, toYou, homeD, dt = 0, me = d.p.pelvis.pos) {
  if (f.role === 'sitter') d.seated = true;   // (the sofa doesn't push a sitter off their seat)
  if (clubLife(d, f, me, dist, toYou, dt)) return;
  if (f.role === 'bartender' && f.pour) {   // making someone a drink
    const c = f.pour.who, k = performance.now() / 1000 - f.pour.at;
    if (!c.alive || k > 3.8 || !dummies.includes(c)) f.pour = null;
    else { d.faceYaw = Math.atan2(c.p.pelvis.pos.x - d.p.pelvis.pos.x, c.p.pelvis.pos.z - d.p.pelvis.pos.z); d.pose = k < 2.6 ? 'pour' : 'serve'; return; }
  }
  if (homeD > (f.role === 'sitter' ? 0.25 : 0.5) && f.role !== 'dj') { d.goal = f.home; d.goalSpeed = 0.7; return; }
  d.faceYaw = f.home.yaw;
  const cyc = f.t % 24;
  switch (f.role) {
    case 'sitter': d.seated = true; d.pose = f.sit ?? 'sit'; break;
    case 'rail': d.pose = cyc < 17 ? 'rail' : cyc < 21 ? 'drink' : null; break;
    case 'chatter': d.pose = cyc < 15 ? 'chat' : cyc < 19 ? 'drink' : null; break;
    case 'phoner': d.pose = cyc < 18 ? 'phone' : cyc < 20.5 ? 'watch' : null; break;
    case 'sinker': d.pose = cyc < 14 ? 'sink' : null; break;
    case 'stall': d.pose = null; break;
    case 'staffer': d.pose = dist < 3 ? null : 'folded'; if (dist < 3) d.faceYaw = toYou; break;
    case 'queue': d.pose = f.act === 'chat' ? (cyc < 16 ? 'chat' : null) : f.act === 'phone' ? (cyc < 19 ? 'phone' : null) : f.act; if (dist < 1.6) d.faceYaw = toYou; break;
    case 'dancer': d.pose = f.style; if (dist < 1.5) d.faceYaw = toYou; if ((f.t % 40) > 36) d.pose = f.style === 'up' ? 'pump' : 'up'; break;   // every so often, hands in the air
    case 'dj': d.pose = 'dj'; break;
    case 'bartender': if (dist < 2.6) { d.faceYaw = toYou; d.pose = null; } else d.pose = f.t % 14 < 9 ? 'wipe' : null; break;
    case 'patron': d.pose = f.t % 16 < 11 ? 'lean' : 'drink'; break;
    case 'bouncer': d.pose = cyc < 15 ? 'guard' : 'folded'; if (dist < 5) d.faceYaw = toYou; break;
  }
}
// ---- the bouncers, and anyone else carrying who decides to fight rather than run
const HEAT = { t: -99, gun: -99 };   // when you last hurt someone in front of people / fired a gun
const playerGun = () => hands().some(h => h.held?.type === 'tool' && !h.held.tool.def.melee && !h.held.tool.def.spawner && !h.held.tool.def.remote);
const gunThreat = () => performance.now() / 1000 - HEAT.gun < 20 || playerGun();
function folkProvoke(d, f) {
  if (f.fighting) return;
  f.fighting = true; f.fightT = 0; d.aggro = true; d.hold = false; d.seated = false; d.pose = null; d.goal = null;
  if (f.life?.act || f.life?.mate) lifeEnd(d);
  if (d.asleep) folkSleep(d, false);
  if (!d.fight) makeFighter(d, {});
  if (d.bouncer) { d.fight.aggr = 1.25 + Math.random() * 0.25; d.dmg = 17; }
  Dummy.say(d, 'attack');
}
function folkStand(d, f) {   // it's over: back to work
  f.fighting = false; d.aggro = false; f.state = 'return'; f.st = 0; f.fear = 0.25; f.struck = false;
  d.cbMove = null; d.aimAt = null;
}
// a fighting townsperson, each frame (instead of their usual reactions); true while it goes on
function folkFight(d, f, me, dist, dt) {
  const now = performance.now() / 1000;
  f.fightT += dt;
  d.aggro = true; d.hold = false; d.goal = null; d.seated = false;
  if (!d.cb && !d.ga) d.pose = null;
  if (d.asleep) folkSleep(d, false);
  const quiet = now - Math.max(HEAT.t, HEAT.gun, f.hitAt ?? -99);
  if ((quiet > 14 && dist > 9) || quiet > 35 || (P.dead && quiet > 3)) { folkStand(d, f); return false; }
  return true;
}
// does this one go for you? (bouncers when there's trouble; some armed people when they're the ones in it)
function folkTrouble(d, f, me, dist) {
  const now = performance.now() / 1000;
  if (f.struck && !f.hitSeen) { f.hitSeen = true; f.hitAt = now; HEAT.t = now; }
  if (!f.struck) f.hitSeen = false;
  if (f.fighting) return;
  if (d.bouncer) {
    if (f.struck || (now - HEAT.t < 1.5 && dist < 24) || (now - HEAT.gun < 1.5 && dist < 28) || (f.aimT > 0 && dist < 15)) folkProvoke(d, f);
  } else if (d.hol && d.brave) {
    if (f.struck || (now - HEAT.gun < 1.5 && dist < 16) || (f.aimT > 0 && dist < 12 && d.brave > 0.6)) folkProvoke(d, f);
  }
}
// a bouncer: big, broad, a buzz cut, SECURITY across the back
let secTex = null;
function dressBouncer(d) {
  d.bouncer = true; d.brave = 1;
  secTex ??= canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ee'; g.font = 'bold 46px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SECURITY', w / 2, h / 2 + 2); });
  const mat = new THREE.MeshBasicMaterial({ map: secTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.0625), mat); back.position.set(0, 0.05, -0.128); back.rotation.y = Math.PI;
  const chest = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.025), mat); chest.position.set(0.075, 0.11, 0.126);
  d.torsoMesh.add(back, chest);
  if (Math.random() < 0.5) giveHolster(d, Math.random() < 0.6 ? 'service' : 'compact');
}

// ---- club life: people don't stay where they were put. They get bored and go and do
// something else: a drink at the bar (ordered, poured, carried about), a dance, a chat
// with someone, and now and then a man and a woman get talking, and it goes somewhere.
const LIFE_ROLES = new Set(['dancer', 'patron', 'chatter', 'phoner']);
const giveGlass = (d, kind, fill) => DR.give(d, kind, fill), dropGlass = (d, how) => DR.drop(d, how);   // [club2] (drinks.js)
const newLife = role => ({ act: null, t: 0, bore: (role === 'dancer' ? 40 : role === 'phoner' ? 15 : 25) + Math.random() * 40, mate: null, dest: null, path: null, ph: null });
function spotFree(x, z, me) {
  for (const o of dummies) {
    if (o === me || !o.alive) continue;
    const p = o.p.pelvis.pos; if (Math.abs(p.x - x) < 0.55 && Math.abs(p.z - z) < 0.55) return false;
    const L = o.folk?.life; if (L?.dest && Math.abs(L.dest.x - x) < 0.5 && Math.abs(L.dest.z - z) < 0.5) return false;
  }
  return true;
}
function lifeEnd(d) {
  const f = d.folk, L = f?.life; if (!L) return;
  const o = L.mate;
  L.act = null; L.ph = null; L.t = 0; L.path = null; L.dest = null; L.mate = null; L.bore = 20 + Math.random() * 45; d.goal = null;
  if (o?.folk?.life?.mate === d) { const M = o.folk.life; M.mate = null; M.act = null; M.ph = null; M.t = 0; M.bore = 20 + Math.random() * 45; }
}
function lifeWalk(d, L, me, dt) {   // along the path to L.dest; true when there
  const g = L.dest;
  if (!L.path) { L.path = navPath(me.x, me.z, g.x, g.z) ?? [{ x: g.x, z: g.z }]; if (!L.path.length) L.path = [{ x: g.x, z: g.z }]; L.pi = 0; L.stuck = 0; L.best = Infinity; }
  let wp = L.path[L.pi];
  while (wp && Math.hypot(wp.x - me.x, wp.z - me.z) < (L.pi === L.path.length - 1 ? 0.42 : 0.6)) wp = L.path[++L.pi];
  if (!wp) return true;
  const dd = Math.hypot(wp.x - me.x, wp.z - me.z);
  d.goal = wp; d.goalSpeed = L.speed ?? 0.7;
  if (dd < L.best - 0.2) { L.best = dd; L.stuck = 0; }
  else if ((L.stuck += dt) > 4) { if (L.pi >= L.path.length - 1 && dd < 1.3) return true; L.path = null; if ((L.tries = (L.tries ?? 0) + 1) > 2) { L.fail = true; return true; } }
  return false;
}
const yawTo2 = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
function lifePick(d, f, L, me) {
  const def = MAPS.club, R = Math.random, near = (list, n = 5) => list.map(p => [Math.hypot(p.x - me.x, p.z - me.z), p]).sort((a, b) => a[0] - b[0]).slice(0, n).map(a => a[1]);
  const opts = ['hang'];
  if (f.role !== 'dancer') opts.push('dance', 'dance');
  if (!f.glass || f.role === 'dancer') opts.push('bar', 'bar');
  if (!d.female) opts.push('couple', 'couple', 'couple');
  const act = opts[Math.floor(R() * opts.length)];
  L.path = null; L.t = 0; L.fail = false; L.tries = 0; L.speed = 0.7;
  if (act === 'dance') {
    const dj = def.dj ?? [10, 0, -22];
    const c = near((def.dancers ?? []).map(([x, z]) => ({ x, z })).filter(p => spotFree(p.x, p.z, d)));
    if (!c.length) return;
    const p = c[Math.floor(R() * c.length)]; L.act = 'dance'; L.dest = { x: p.x, z: p.z, yaw: Math.atan2(dj[0] - p.x, dj[2] - p.z) };
  } else if (act === 'bar') {
    const spots = (def.bar ?? []).slice(3).map(([x, z, yaw]) => ({ x, z, yaw })).concat((def.crowd ?? []).filter(c => c[4] === 'drink' && c[1] < 0.05 && c[0] > 18).map(([x, , z, yaw]) => ({ x, z, yaw })));
    const c = near(spots.filter(p => spotFree(p.x, p.z, d)), 4);
    if (!c.length) return;
    L.act = 'bar'; L.dest = c[Math.floor(R() * c.length)]; L.ph = 'go';
  } else if (act === 'hang' || act === 'couple') {
    let best = null, bd = act === 'couple' ? 12 : 10;
    for (const o of dummies) {
      const of = o.folk;
      if (o === d || !of || !o.alive || o.asleep || o.state !== 'stand' || of.state !== 'calm' || !LIFE_ROLES.has(of.role) || (o.base ?? 0) > 0.5 || of.life?.act || of.life?.mate) continue;
      if (act === 'couple' && !o.female) continue;
      const dd = Math.hypot(o.p.pelvis.pos.x - me.x, o.p.pelvis.pos.z - me.z) + R() * 3;
      if (dd < bd) { bd = dd; best = o; }
    }
    if (!best) return;
    L.act = act; L.mate = best; L.ph = 'go';
    if (act === 'couple') { const M = best.folk.life ??= newLife(best.folk.role); M.act = 'partner'; M.mate = d; L.reject = R() < 0.22; }
  }
}
function clubLife(d, f, me, dist, toYou, dt) {
  if (!LIFE_ROLES.has(f.role) || (d.base ?? 0) > 0.5 || !MAPS.club || S.map !== 'club' || d.hol && d.ga) return false;
  const L = f.life ??= newLife(f.role);
  L.t += dt;
  // only the crowd round you lives it up: anyone further off stays put, so they can doze (frozen, and skipped,
  // which is what keeps a 70-strong club fast on the headset). Someone who wanders out of range wraps it up.
  const near = dist + (Math.abs(headPos().y - 1.6 - (d.base ?? 0)) > 2.5 ? 6 : 0) < 9;
  if (!L.act) {
    if (L.t < L.bore || dist < 1.3 || !near) return false;
    lifePick(d, f, L, me);
    if (!L.act) { L.t = 0; L.bore = 8 + Math.random() * 15; return false; }
  }
  if (!near && dist > 14 && L.act !== 'partner') { lifeEnd(d); return false; }
  d.hold = true; d.seated = false;
  const M = L.mate;
  if (L.act === 'partner') {   // she's being chatted up: her own part in it
    const ML = M?.folk?.life;
    if (!M || !M.alive || M.state !== 'stand' || ML?.mate !== d || M.folk.state !== 'calm') { lifeEnd(d); return false; }
    if (ML.ph === 'go') return false;   // (he's on his way over: carry on)
    d.faceYaw = yawTo2(me, M.p.pelvis.pos);
    if (ML.ph === 'flirt') d.pose = ML.reject && ML.t > 4 ? (d.faceYaw = f.home.yaw, 'phone') : Math.sin(ML.t * 0.9 + 1) > 0.6 ? 'laugh' : 'flirt';
    else d.pose = ML.ph === 'kiss' ? 'kiss' : ML.ph === 'slow' ? 'couple' : null;
    return true;
  }
  if (M && (!M.alive || M.state !== 'stand' || M.folk?.state !== 'calm' || (L.act === 'couple' && M.folk.life?.mate !== d))) { lifeEnd(d); return false; }
  switch (L.act) {
    case 'dance':
      if (!lifeWalk(d, L, me, dt)) return true;
      if (!L.fail) { f.role = 'dancer'; f.style ??= ['pump', 'sway', 'up', 'shuffle'][Math.floor(Math.random() * 4)]; f.home = { x: me.x, z: me.z, yaw: L.dest.yaw }; }
      lifeEnd(d); return false;
    case 'bar': {
      if (L.ph === 'go') { if (!lifeWalk(d, L, me, dt)) return true; if (L.fail) { lifeEnd(d); return false; } L.ph = 'order'; L.t = 0; }
      d.faceYaw = L.dest.yaw; d.goal = null;
      if (L.ph === 'order') {
        d.pose = 'order';
        if (L.t > 1.2 && !L.bt) {   // the nearest bartender comes over and makes it
          let bt = null, bd = 6;
          for (const o of dummies) if (o.folk?.role === 'bartender' && o.alive && o.folk.state === 'calm' && !o.folk.pour && (o.base ?? 0) < 0.5) { const dd = Math.hypot(o.p.pelvis.pos.x - me.x, o.p.pelvis.pos.z - me.z); if (dd < bd) { bd = dd; bt = o; } }
          L.bt = bt ?? 'none'; if (bt) { bt.folk.pour = { who: d, at: performance.now() / 1000 }; folkSleep(bt, false); }
        }
        if (L.t > 5.2 || (L.bt === 'none' && L.t > 4)) { L.bt = null; dropGlass(d, 'put'); giveGlass(d, undefined, 0.9); L.ph = 'sip'; L.t = 0; }   // [club2]
      } else {
        d.pose = L.t < 2.5 ? 'drink' : 'lean';
        if (L.t > 4) { f.role = 'patron'; f.home = { x: me.x, z: me.z, yaw: L.dest.yaw }; lifeEnd(d); }
      }
      return true;
    }
    case 'hang': {
      const op = M.p.pelvis.pos, dx = me.x - op.x, dz = me.z - op.z, L0 = Math.hypot(dx, dz) || 1;
      if (L.ph === 'go') {
        L.dest = { x: op.x + dx / L0 * 0.6, z: op.z + dz / L0 * 0.6 };   // (walking stops ~0.35 m short)
        if (L0 > 1.15) { if (L.t > 20) { lifeEnd(d); return false; } if ((L.re = (L.re ?? 0) - dt) <= 0) { L.re = 1.5; L.path = null; } lifeWalk(d, L, me, dt); return true; }
        // here: chatting now, both of them
        f.role = 'chatter'; f.home = { x: me.x, z: me.z, yaw: yawTo2(me, op) };
        if (M.folk.role !== 'dancer') { M.folk.role = 'chatter'; M.folk.home.yaw = yawTo2(op, me); }
        lifeEnd(d); return false;
      }
      return false;
    }
    case 'couple': {
      const op = M.p.pelvis.pos, dx = me.x - op.x, dz = me.z - op.z, L0 = Math.hypot(dx, dz) || 1;
      if (L.ph === 'go') {
        L.dest = { x: op.x + dx / L0 * 0.5, z: op.z + dz / L0 * 0.5 };
        if (L0 > 1.0) { if (L.t > 25) { lifeEnd(d); return false; } if ((L.re = (L.re ?? 0) - dt) <= 0) { L.re = 1.5; L.path = null; } lifeWalk(d, L, me, dt); return true; }
        L.ph = 'flirt'; L.t = 0; L.dur = 8 + Math.random() * 7;
      }
      d.faceYaw = yawTo2(me, op);
      if (L.ph === 'flirt') {
        d.pose = Math.sin(L.t * 0.7) > 0.55 ? 'laugh' : 'flirt';
        if (L.reject && L.t > 5.5) { d.pose = 'watch'; if (L.t > 7.5) lifeEnd(d); return true; }   // she's not interested: he gives up
        if (L.t > L.dur) { L.ph = Math.random() < 0.45 ? 'kiss' : 'slow'; L.t = 0; L.dur = L.ph === 'kiss' ? 4 + Math.random() * 3 : 14 + Math.random() * 12; }
        return true;
      }
      // close in, then the kiss (or a slow dance)
      if (L0 > 0.52) { d.goal = { x: op.x + dx / L0 * 0.15, z: op.z + dz / L0 * 0.15 }; d.goalSpeed = 0.35; } else d.goal = null;   // (he stops ~0.35 m short of a goal: ends up about half a metre from her)
      d.pose = L.ph === 'kiss' ? 'kiss' : 'couple';
      if (L.t > L.dur) {   // and then they stay together a while, talking
        f.role = 'chatter'; f.home = { x: me.x, z: me.z, yaw: yawTo2(me, op) };
        M.folk.role = 'chatter'; M.folk.home = { x: op.x, z: op.z, yaw: yawTo2(op, me) };
        lifeEnd(d);
      }
      return true;
    }
  }
  return false;
}
// A big crowd behind walls costs the headset as much as one in plain sight, so anyone asleep
// (calm, away from you) with a wall or a floor between you isn't drawn. A few checked a frame.
const OCC = { src: null, boxes: null, i: 0 };
function occludeFolk() {
  if (S.map !== 'club') return;
  if (OCC.src !== world.boxes) { OCC.src = world.boxes; OCC.boxes = world.boxes.filter(b => { const e = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((p, q) => q - p); return e[1] >= 1.0 && e[2] >= 0.05; }); }
  const a = headPos(), B = OCC.boxes, n = dummies.length;
  for (let k = 0; k < Math.min(6, n); k++) {
    const d = dummies[OCC.i = (OCC.i + 1) % n];
    if (!d.asleep || !d.folk) { d.group.visible = true; continue; }
    const b = d.p.head.pos, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    let hid = false;
    for (const bx of B) {
      let t0 = 0.02, t1 = 0.97, ok = true;
      for (const [o, u, lo, hi] of [[a.x, dx, bx.min.x, bx.max.x], [a.y, dy, bx.min.y, bx.max.y], [a.z, dz, bx.min.z, bx.max.z]]) {
        if (Math.abs(u) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; }
        let ta = (lo - o) / u, tb = (hi - o) / u; if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 >= t1) { ok = false; break; }
      }
      if (ok) { hid = true; break; }
    }
    d.group.visible = !hid;
  }
}
// the club's sound and beat, every frame
const CL = { spk: null, occl: [], occlT: 0, free: 0 };
function clubTick(dt) {
  const def = MAPS.club;
  if (S.map !== 'club' || !def) return null;
  CL.spk ??= (def.speakers ?? []).map(p => new V3(p[0], p[1], p[2]));
  const head = headPos();
  if ((CL.occlT -= dt) <= 0) { CL.occlT = 0.25; CL.spk.forEach((p, i) => { CL.occl[i] = p.distanceTo(head) < 46 ? Math.min(3, wallsBetween(head, p)) : 3; }); }
  club.update(CL.spk, CL.occl);
  const b = club.beat();
  if (b) { BEAT.phase = b.phase; BEAT.n = b.bar; }
  else { CL.free += dt * 124 / 60; BEAT.phase = CL.free % 1; BEAT.n = Math.floor(CL.free); }   // no music (yet): they keep time anyway
  // far-off dancers are asleep (frozen, to save the headset), so they're bobbed to the beat as a whole instead
  const dn = Math.pow(0.5 + 0.5 * Math.cos(BEAT.phase * Math.PI * 2), 1.6), sw = Math.sin((BEAT.n + BEAT.phase) * Math.PI);
  for (const d of dummies) {
    if (d.folk?.role !== 'dancer') continue;
    if (d.asleep) { const k = d.folk.k ??= 0.6 + Math.random() * 0.6; d.group.position.set(sw * 0.025 * k * Math.cos(d.yaw), -0.05 * dn * k, -sw * 0.025 * k * Math.sin(d.yaw)); }
    else if (d.group.position.y) d.group.position.set(0, 0, 0);
  }
  return b;
}
// the club plays its own music; everywhere else gets the playlist back
function syncClub() {
  if (started && S.map === 'club' && !BR.on) {
    if (!club.on && !club.pending) {
      music.stopAll(0.6); score.stop(0.8);
      // if the club's own music can't load (a headset short of memory), the playlist plays instead of silence
      club.start(MAPS.club.speakers?.length ?? 2).then(ok => { if (!ok && started && S.map === 'club' && !BR.on && !club.on) { if (S.follow) score.enable(true); else music.play(S.track >= 0 ? S.track : 0); } });
    }
  } else if (club.pending) club.stop(0.1);   // left before its music had loaded: don't let it start here
  else if (club.on) {
    club.stop(0.8);
    if (started && !BR.on) { if (S.follow) score.enable(true); else if (S.track >= 0) music.play(S.track); }
  }
}
// the everyday: clerks mind the counter, campers warm their hands, people walk the block
function folkCalm(d, f, me, dist, toYou, homeD, dt) {
  if (f.calm) { f.calm(d, f, me, dist, toYou, dt); return; }   // PRISON: people with their own way of passing the time
  const cust = f.serving;
  if (cust && (!cust.alive || cust.folk?.state !== 'calm' || !dummies.includes(cust))) f.serving = null;
  else if (cust && homeD < 0.6) { d.faceYaw = Math.atan2(cust.p.pelvis.pos.x - me.x, cust.p.pelvis.pos.z - me.z); d.pose = Math.sin(f.t * 1.3) > 0.3 ? 'pay' : null; return; }   // serving someone: ringing it up
  if (CLUB_ROLES.has(f.role)) { clubCalm(d, f, dist, toYou, homeD, dt, me); return; }
  const near = dist < 4.5, facing = Math.cos(toYou - f.home.yaw) > 0.2;
  if (f.waveCd <= 0 && dist < 3.5 && dist > 1.2 && (f.role !== 'clerk' || facing)) { f.waveCd = 50 + Math.random() * 30; f.waveT = 1.8; }
  if ((f.waveT = (f.waveT ?? 0) - dt) > 0) { d.faceYaw = toYou; d.pose = 'wave'; if (f.route) return; }
  if (f.route) {
    if (f.pauseT > 0) { f.pauseT -= dt; d.pose = 'phone'; return; }
    const [x, z] = f.route[f.ri];
    if (Math.hypot(x - me.x, z - me.z) < 0.7) {
      const n = f.route.length;
      if (f.ri + f.dir >= n || f.ri + f.dir < 0) f.dir = -f.dir;   // there and back again
      f.ri += f.dir;
      if (Math.random() < 0.25) f.pauseT = 3 + Math.random() * 4;   // stop and look at their phone
    }
    d.goal = { x: f.route[f.ri][0], z: f.route[f.ri][1] }; d.goalSpeed = 0.62;
    return;
  }
  if (homeD > 0.5) { d.goal = f.home; d.goalSpeed = 0.7; return; }
  if ((f.waveT ?? 0) > 0) return;
  d.faceYaw = near && f.role !== 'cook' ? toYou : f.home.yaw;
  const cyc = f.t % 20;
  if (f.role === 'camper') d.pose = cyc < 14 ? 'warm' : null;
  else if (f.role === 'cook') d.pose = cyc < 15 ? 'warm' : null;   // working the grill
  else d.pose = near ? null : cyc < 9 ? 'lean' : cyc < 13 ? null : cyc < 17 ? 'phone' : null;
}
// ------------------------------------------------------------ the TV
// Every TV in the map shows the same set of channels (tv.js); the sound comes from the
// nearest one. The remote has to be pointed at a TV to work, like a real one.
let theTV = null, tvSets = [], tvBus = null;
// the power button on the front panel, right of the screen, with a standby light
const TV_BTN = new V3(0.172, -0.29, 0.198);
const tvBtnGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.008, 20).rotateX(Math.PI / 2);
const tvBtnMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.45, metalness: 0.2 });
const tvLedGeo = new THREE.SphereGeometry(0.0035, 10, 8);
function setupTVs() {
  for (const s of tvSets) { s.holder.removeFromParent(); s.emit?.node.disconnect(); s.led.material.dispose(); s.holder.children[0].geometry.dispose(); s.holder.children[0].material.dispose(); }   // [mem] + the tube's own shape
  tvSets = items.list.filter(it => it.kind === 'tv').map(it => {
    const holder = new THREE.Group(); holder.add(TVM.screenMesh(theTV ??= new TVM.TV())); scene.add(holder);
    const btn = new THREE.Mesh(tvBtnGeo, tvBtnMat); btn.position.copy(TV_BTN); holder.add(btn);
    const led = new THREE.Mesh(tvLedGeo, new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false })); led.position.set(TV_BTN.x, TV_BTN.y + 0.028, TV_BTN.z - 0.001); holder.add(led);
    return { it, holder, btn, led, occl: 0, press: 0 };
  });
  if (!tvSets.length && theTV?.on) theTV.power(false);
}
// how many walls stand between your head and a point (for the TV's sound)
const DOOR_MOVERS = [];
const _yq = new THREE.Euler();
function yawOf() { return _yq.setFromQuaternion(camera.getWorldQuaternion(qInvY), 'YXZ').y; }
const qInvY = new THREE.Quaternion();
function wallsBetween(a, b) {
  const mw = MAPS[S.map]?.wallsBetween; if (mw) return mw(a, b) + (doors.count ? doors.between(a, b) : 0);   // MANOR: a house with floors at its own heights
  let n = doors.count ? doors.between(a, b) : 0;   // (a shut door counts as a wall)
  const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  if (len < 0.6) return 0;
  const ux = dx / len, uz = dz / len, end = len - 0.45;   // stop short of the TV's own stand
  for (const bx of world.boxes) {
    if (bx.walk || bx.max.y < 1.4 || bx.min.y > 1.2) continue;      // only things tall enough to stand between you (walls, shelves, doors)
    let t0 = 0.3, t1 = end;
    for (const [o, u, lo, hi] of [[a.x, ux, bx.min.x, bx.max.x], [a.z, uz, bx.min.z, bx.max.z]]) {
      if (Math.abs(u) < 1e-6) { if (o < lo || o > hi) { t0 = 1; t1 = 0; } continue; }
      let ta = (lo - o) / u, tb = (hi - o) / u; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 < t1 && (bx.max.x - bx.min.x < 0.6 || bx.max.z - bx.min.z < 0.6)) n++;   // thin and tall: a wall
    if (n >= 3) break;
  }
  return n;
}
// ---- what Ambient Following hears: a look round four times a second
const SNAP = { inGame: false, threat: 0, boss: false, bossKilled: false, hp: 100, dead: false, corpses: 0, living: 0, dark: 0, blood: 0, sv: false, svInter: 0 };
let snapT = 0, bossRef = null;
function scoreTick(dt) {
  if (!score.on) return;
  if ((snapT -= dt) <= 0) {
    snapT = 0.25;
    const h = headPos(), hunt = S.hostile;
    let threat = 0, corpses = 0, living = 0, boss = null;
    for (const d of dummies) {
      const dist = d.p.chest.pos.distanceTo(h);
      if (!d.alive) { if (dist < 9) corpses++; continue; }
      if (d.fireT > 0) score.feel('burn', 0.25);
      if (d.vit && d.vit.blood < 0.8 && dist < 3) score.feel('bleed', 0.25);   // someone bleeding out at your feet
      if (((hunt && !d.folk) || d.aggro) && d.state !== 'down' && d.state !== 'dying') {
        threat += Math.max(0, 1 - dist / 14) * (d.boss || d.type === 'giant' ? 1.6 : 1);
        if ((d.boss || d.type === 'giant' || d.type === 'bomber') && dist < 22) boss = d;
      } else if (dist < 6) living++;
    }
    for (const hd of [...vrHands, desk]) if (hd.held?.type === 'particle') score.feel('hold', 0.25);
    SNAP.bossKilled = !!bossRef && !bossRef.alive; bossRef = boss;
    Object.assign(SNAP, { inGame: started && !front?.active, threat: Math.min(1, threat), boss: !!boss, hp: P.hp, dead: P.dead, corpses, living,
      dark: MAPS[S.map]?.dark || S.map === 'basement' ? 1 : 0, sv: SV.on, svInter: SV.inter ?? 0 });
  }
  score.update(dt, SNAP);
}
// the moments that get a stinger, straight from the bodies
{
  const wrap = (m, f) => { const o = Dummy.prototype[m]; if (!o) return; Dummy.prototype[m] = function (...a) { const was = this.alive, r = o.apply(this, a); try { COOL.event(m, this, was, r, a); JOBS.event(m, this, was, r, a); } catch (e) { if (!wrap.err) { wrap.err = 1; console.error(e); } } if (score.on) { try { f(this, was, r, a); } catch { /* the music must never break the game */ } } return r; }; };
  wrap('die', (d, was) => { if (was && !d.alive) score.event(d.headGone || d.bone.head.severed || d.split ? 'killbig' : 'kill'); });
  for (const m of ['sever', 'ripLimb', 'cutLimbAt', 'sawOff']) wrap(m, (d, was, r) => { if (r !== false) score.event('dismember'); });
  for (const m of ['ripHead', 'explodeHead']) wrap(m, () => score.event('decap'));
  wrap('cutHead', d => score.event(d.headGone || d.bone.head.severed ? 'decap' : 'gore'));
  for (const m of ['disembowel', 'ripHeart', 'crushOrgan']) wrap(m, (d, was, r) => { if (r !== false) { score.event('organ'); score.event('gore'); } });
  for (const m of ['splitWaist', 'splitVertical', 'cleave', 'cutTrunk']) wrap(m, (d, was, r) => { if (r !== false) score.event('gore'); });
  wrap('slitThroat', (d, was, r) => { if (r !== false) score.event('slit'); });
  for (const m of ['breakBone', 'snapNeck', 'crushHead', 'crackHead']) wrap(m, (d, was, r) => { if (r !== false) score.event('bone'); });
  wrap('ignite', (d, was) => { if (was) score.event('scream'); });
  wrap('pinch', (d, was, r) => { if (r) score.event('peel', 0.5); });
  for (const m of ['headShot', 'stab', 'saw']) { const o = Dummy.prototype[m]; if (o) Dummy.prototype[m] = function (...a) { const was = this.alive, r = o.apply(this, a); try { JOBS.event(m, this, was, r, a); } catch (e) { console.error(e); } return r; }; }   // [v71] (only the contracts want these)
  wrap('beat', () => {});   // [v71] (for cool.js: a hard punch)
  wrap('hit', (d, was, r, a) => { if (was) score.event('hit', Math.min(1, (a[1] || 0) / 30)); });
}
{
  const o = Dummy.prototype.hit;
  Dummy.prototype.hit = function (...a) { if (this.asleep) folkSleep(this, false); const r = o.apply(this, a); if (this.folk && this.alive) { this.folk.fear = 1.3; this.folk.struck = true; this.folk.src = null; } return r; };
  const od = Dummy.prototype.die;
  Dummy.prototype.die = function (...a) { const was = this.alive, r = od.apply(this, a); if (was && !this.alive) this.diedAt = lifeClock; if (was && !this.alive && dummies.includes(this)) folkAlarm(this.p.chest.pos, 0.5, 10, this); return r; };   // [club2] (in dummies: the stand-ins Dummy.rehearse kills out of sight were frightening the real crowd)
}
let tvOcclT = 0;
function updateTVs(dt, time) {
  if (!tvSets.length || !theTV) return;
  const head = headPos(); let nd = Infinity;
  if (!tvBus && sfx.context()) { tvBus = sfx.context().createGain(); theTV.attachAudio(sfx.context(), tvBus); }
  const occlNow = (tvOcclT -= dt) <= 0; if (occlNow) tvOcclT = 0.25;
  for (const s of tvSets) {
    s.holder.position.copy(s.it.pos); s.holder.quaternion.copy(s.it.quat);
    const d = s.it.pos.distanceTo(head); nd = Math.min(nd, d);
    // every set in the map plays, each from where it stands
    if (tvBus && !s.emit) { s.emit = sfx.emitter({ ref: 1.3, far: 17 }); if (s.emit) tvBus.connect(s.emit.node); }
    if (occlNow) s.occl = d < 18 ? wallsBetween(head, s.it.pos) : 3;
    s.emit?.update(s.it.pos, s.occl);
    s.led.material.color.setHex(theTV.on ? 0x30ff60 : 0xff2010);
    s.led.material.color.multiplyScalar(theTV.on ? 0.35 : 0.9);
    // press the power button with a fingertip (or poke it with anything you're holding)
    s.press = Math.max(0, s.press - dt);
    if (s.press <= 0 && d < 2.2) {
      const bw = s.btn.getWorldPosition(tv3);
      for (const h of [...vrHands, desk]) {
        if (h === desk && inVR) continue;
        const tip = h.held?.type === 'tool' ? h.tip : tv2.copy(NEG_Z).applyQuaternion(h.quat).multiplyScalar(0.09).add(h.pos);
        if (tip.distanceTo(bw) < 0.045) { theTV.power(); sfx.click?.(); s.press = 0.8; pulse(h, 0.4, 30); s.btn.position.z = TV_BTN.z - 0.003; setTimeout(() => { s.btn.position.z = TV_BTN.z; }, 180); break; }
      }
    }
  }
  if (nd < 18) theTV.update(dt, time / 1000);
}
// THE REMOTE. Point it at a TV:
//   trigger: tap = on / next channel, hold = power      B or Y: power      A or X: previous channel
//   (the sticks stay for walking and turning)
let remoteHint = false;
function useRemote(h, t, dt) {
  if (!remoteHint) { remoteHint = true; banner('TV REMOTE', inVR ? 'Point at the TV.  Trigger: on / next channel  \u00b7  B/Y: power  \u00b7  A/X: back a channel' : 'Point at the TV.  Click: on / next  \u00b7  hold: power', 5); }
  if (h.trigger && !h.wasTrigger) { t.press = 0; t.long = false; t.mesh.userData.blink?.(); }
  if (h.trigger) { t.press = (t.press ?? 0) + dt; if (t.press > 0.7 && !t.long) { t.long = true; remoteFire(t, 'power'); } }
  else if (h.wasTrigger && !t.long) remoteFire(t, 'click');
  h.wasTrigger = h.trigger;
  const gp = h.src?.gamepad;
  if (!gp) return;
  const b = gp.buttons, face1 = !!b[4]?.pressed, face2 = !!b[5]?.pressed;
  if (face2 && !t.f2) { t.mesh.userData.blink?.(); remoteFire(t, 'power'); }
  if (face1 && !t.f1) { t.mesh.userData.blink?.(); remoteFire(t, 'prev'); }
  t.f1 = face1; t.f2 = face2;
}
function remoteFire(t, what) {
  if (!theTV || !tvSets.length) return;
  const dir = tv3.copy(NEG_Z).applyQuaternion(t.mesh.quaternion), tip = t.mesh.position;
  if (!tvSets.some(s => { tv2.subVectors(s.it.pos, tip); const d = tv2.length(); return d < 12 && tv2.normalize().dot(dir) > 0.75; })) return;
  if (what === 'power') { theTV.power(); return; }
  if (!theTV.on) { if (what === 'click') theTV.power(true); return; }
  if (what === 'click' || what === 'right') theTV.next(1);
  else if (what === 'prev' || what === 'left') theTV.next(-1);
  else if (what === 'up') theTV.volumeStep(1);
  else if (what === 'down') theTV.volumeStep(-1);
}
// a thrown thing that lands hard on someone hurts
function itemHits() {
  const now = performance.now();
  for (const it of items.awake) {
    if (it.held || !(Math.max(it.speed, it.prevSpeed ?? 0) > 1.4) || !it.parts) continue;
    const mine = now - (it.thrownAt ?? -1e9) < 4000, m = it.mass ?? 1, v = Math.max(it.speed, it.prevSpeed ?? 0), big = Math.max(it.half.x, it.half.y, it.half.z);
    // a light one: a bump and a nudge, no harm done, but they know you threw it
    if (v <= 4.5 || m * v < 1.2) {
      if (it.hitCd > now) continue;
      for (const d of dummies) {
        if (!d.alive) continue;
        let hb = null;
        for (const b of d.bones) { const r = (b.name === 'head' ? 0.12 : b.r) + big * 0.6 + 0.06; if (segSeg(it.pos, it.pos, b.name === 'head' ? b.b.pos : b.a.pos, b.b.pos) <= r * r) { hb = b; break; } }
        if (!hb) continue;
        tv.subVectors(it.parts[0].pos, it.parts[0].prev).normalize();
        const k = Math.min(0.9, m * v * 0.25) * world.dt;
        for (const p of [hb.a, hb.b]) if (!p.pinned) p.prev.addScaledVector(tv, -k);
        for (const p of it.parts) p.prev.lerp(p.pos, 0.6);   // it loses most of its speed on them
        sfx.thud(it.pos); it.hitCd = now + 500;
        (it.missed ??= new Set()).add(d);   // a hit, not a miss
        pelted(d, hb, mine);
        break;
      }
      if (mine && v > 2.2) nearMiss(it);
      continue;
    }
    for (const d of dummies) {
      if (it.hitCd > performance.now()) break;
      for (const b of d.bones) {
        const r = (b.name === 'head' ? 0.12 : b.r) + big * 0.6 + 0.06;
        if (segSeg(it.pos, it.pos, b.name === 'head' ? b.b.pos : b.a.pos, b.b.pos) > r * r) continue;
        const v = it.speed, m = it.mass ?? 1;
        d.hit(b.name === 'head' ? b : b, Math.min(3, m * v / 12), tv.subVectors(it.parts[0].pos, it.parts[0].prev).normalize().multiplyScalar(Math.min(4, m * v * 0.3)), it.pos.clone(), { blunt: true, quiet: m * v < 6 });
        if (m * v > 2.5) d.stagger(tv.x, tv.z, Math.min(2.8, m * v * 0.11));   // knocked back a step or three by it
        sfx.thud(it.pos); it.hitCd = performance.now() + 400;
        if (it.hit === 'sharp' && v > 6) { d.addWound(b, it.pos, tv, 'stab'); gore.spray(it.pos, tv, 10, 3, 0.6); }
        (it.missed ??= new Set()).add(d);
        if (d.folk && d.alive && mine) { d.folk.pelts = (d.folk.pelts ?? 0) + 2; d.folk.peltAt = performance.now(); const hp = headPos(); d.folk.src = { x: hp.x, z: hp.z }; }
        break;
      }
    }
    if (mine) nearMiss(it);
  }
}
{
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a5059 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 4.35), mat);
  top.position.set(0, 0.87, 0); tableGroup.add(top);
  for (const x of [-0.5, 0.5]) for (const z of [-2.125, 0, 2.125]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.84, 0.05), mat);
    leg.position.set(x, 0.42, z); tableGroup.add(leg);
  }
  placeTable(-1.9, -1.375, 0);
}

const S = { kills: +(localStorage.getItem('goreLabKills') || 0) || 0, hostile: false, slowmo: false, lowG: false, god: false, map: 'lab', track: 0, height: 0 };
try { const o = JSON.parse(localStorage.getItem('goreLabSettings') || '{}'); for (const k of ['map', 'track', 'height', 'tall', 'follow', 'folk', 'skinning']) if (k in o) S[k] = o[k]; if (o.reload === false) S.reload = false; if (o.maim === false) S.maim = false; if (o.slips === false) S.slips = false; if (o.freeze === false) S.freeze = false; if (o.style === false) S.style = false; if (o.cops === false) S.cops = false; if ('vol' in o) music.setVolume(o.vol); } catch { /* defaults */ }
function saveSettings() { try { localStorage.setItem('goreLabSettings', JSON.stringify({ map: S.map, track: S.track, height: S.height, tall: S.tall ?? 0, vol: music.volume, maim: S.maim !== false, slips: S.slips !== false, freeze: S.freeze !== false, style: S.style !== false, cops: S.cops !== false, follow: !!S.follow, folk: S.folk !== false, reload: S.reload !== false, skinning: S.skinning !== false })); } catch { /* ignore */ } }
// picking a track turns Ambient Following off (you've chosen your music)
function setTrack(i) { S.track = i; if (S.follow) setFollow(false, true); else if (started) music.play(i); saveSettings(); drawMenu(); drawMainMenu(); }
// AMBIENT FOLLOWING: the live film score takes over every bit of music but the TV's
function setFollow(on, quiet = false) {
  S.follow = !!on; saveSettings();
  score.enable(S.follow);
  if (started && !front?.active) {
    if (S.follow) { music.stopAll(1.2); sfx.ambience?.(null); }
    else { sfx.ambience?.(MAPS[S.map]?.amb); if (S.track >= 0) music.play(S.track); }
  }
  if (!quiet) { drawMenu(); drawMainMenu(); }
}
const musicLabel = () => 'MUSIC:  ' + (S.follow ? 'AMBIENT FOLLOWING' : trackName());
function setVolume(v) { music.setVolume(v); saveSettings(); drawMenu(); drawMainMenu(); }
function setHeight(v) { S.height = Math.round(Math.max(-0.8, Math.min(0.8, v)) * 100) / 100; saveSettings(); drawMenu(); drawMainMenu(); }
const fmtHeight = () => inVR ? (S.tall ? '' : 'AUTO, ') + feet(youTall()) : (S.height >= 0 ? '+' : '\u2212') + Math.abs(S.height * 100).toFixed(0) + ' cm';
// [v65] YOUR SIZE (Atlas: "being able to actually reach onto the ground and pick something up, my character not just being super
// tall and crouching his legs ... everything should shrink with you just to make everything your size").
// In a headset the floor is always your real floor, and the whole of you (your view, your reach, your hands' speed) is scaled so
// your eyes are where the body's eyes are: a short player is a full-size body that can touch the ground, nobody squats.
// How tall you are: measured (the highest your eyes have been, standing, this session) or set by hand (S.tall, metres).
const BODY_EYE = 1.65, EYE_OF = 0.936;   // (eyes are about 93.6% of the way up a person)
const ME = { eye: 0, ema: 0, t: 0, k: 1, on: false };
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const youTall = () => S.tall || (ME.eye ? ME.eye / EYE_OF : 1.75);
const feet = m => { const i = Math.round(m / 0.0254), f = Math.floor(i / 12); return `${f}'${i - f * 12}" (${Math.round(m * 100)} CM)`; };
function nudgeHeight(d) {
  if (!inVR) { setHeight(S.height + d * 0.05); return; }
  const t = Math.round(youTall() * 100) / 100 + d * 0.02; S.tall = t < 1.2 || t > 2.15 ? 0 : t; saveSettings(); drawMenu(); drawMainMenu();   // (past either end: back to AUTO)
}
function sizeTick(dt) {
  if (!inVR) { if (rig.scale.x !== 1) rig.scale.setScalar(1); ME.on = false; return; }
  if (!ME.on) { ME.on = true; ME.eye = ME.ema = ME.t = 0; ME.k = 0; }
  const y = camera.position.y; ME.t += dt;
  if (y > 0.5 && y < 2.3) { ME.ema = ME.ema ? ME.ema + (y - ME.ema) * Math.min(1, dt * 2.5) : y; if (ME.t > 1.5 && ME.ema > ME.eye) ME.eye = ME.ema; }
  const eye = S.tall ? S.tall * EYE_OF : ME.eye; if (!eye) { rig.scale.setScalar(1); return; }
  const want = clampN(BODY_EYE / clampN(eye, 0.9, 2.1), 0.75, 1.75); ME.k = ME.k ? ME.k + (want - ME.k) * Math.min(1, dt * 1.5) : want; rig.scale.setScalar(ME.k);
}
const trackName = () => S.track < 0 ? 'Off' : music.tracks[S.track].name;
const dummies = [], barrels = [], balls = [], tools = [];
const MAX_DUMMIES = 14;

const DUMMY_TYPES = {
  dummy: {},
  woman: { female: true },
  zombie: { aggro: true, noPickup: true, mute: true, skin: 0x8faa72, speed: 1.3, hair: 0x2b2f24 },
  brute: { hp: 320, tough: 3, shirt: 0x1d1f24, speed: 0.85, hair: null },
  runner: { type: 'runner', aggro: true, skin: 0xb8b0a0, speed: 2.3, hair: 0x1a1a1a, shirt: 0x5a6a5a },
  riot: { type: 'riot', armor: 1, hp: 150, shirt: 0x1c2638, speed: 1.0, aggro: true, hair: null },
  bomber: { type: 'bomber', bomb: true, aggro: true, speed: 1.7, shirt: 0x6a5a40 },
  crawler: { type: 'crawler', legless: true, aggro: true, noPickup: true, mute: true, skin: 0x8faa72, hair: 0x2b2f24 },
  cop: { type: 'gunman', gunner: true, aggro: true, shirt: 0x18233c, pants: 0x12151d, hp: 110, female: false },   // [v71]
  gunman: { type: 'gunman', gunner: true, aggro: true, shirt: 0x2a2a2a, hp: 90 },
  giant: { type: 'giant', scale: 1.45, hp: 600, tough: 4, speed: 0.8, aggro: true, dmg: 25, shirt: 0x4a2a2a, hair: null },
  butcher: { type: 'butcher', boss: 'THE BUTCHER', scale: 1.75, hp: 1600, tough: 6, speed: 0.85, aggro: true, dmg: 35, shirt: 0xcfc6b2, hair: null, cleaver: true },
  // Street Brawler: shirtless, built, hands wrapped. They box: guard up, feint, throw combos.
  fighter: { type: 'fighter', fighter: true, noPickup: true, shirtless: true, muscle: 1.22, wraps: true, aggro: true, hp: 170, tough: 1.5, speed: 1.1, dmg: 6 },
  brick: { type: 'brick', fighter: true, noPickup: true, boss: 'THE BRICK', shirtless: true, muscle: 1.38, wraps: true, scale: 1.2, aggro: true, hp: 720, tough: 3, speed: 1.0, dmg: 10, hair: null },
  juggernaut: { type: 'juggernaut', boss: 'THE JUGGERNAUT', scale: 1.6, armor: 2, hp: 1400, tough: 6, speed: 0.75, aggro: true, dmg: 35, shirt: 0x1c2638, hair: null },
};
// things some enemies carry in their right hand
function giveItem(d, kind) {
  const g = new THREE.Group();
  g.add(buildWeapon(kind === 'gun' ? 'pistol' : 'cleaver'));
  g.scale.setScalar(d.s); scene.add(g);
  d.item = { mesh: g, kind };
}
function syncItems() {
  const head = headPos();
  for (const d of dummies) {
    const it = d.item;
    if (!it) continue;
    const hand = d.p.rHand;
    if (d.gone || d.bone.rForearm.severed && !it.dropped) { it.dropped = true; }
    if (d.bleedOut) {   // let go of it
      it.fall = (it.fall ?? 0) + 0.002;
      it.mesh.position.y = Math.max(0.03, it.mesh.position.y - it.fall);
      if (it.mesh.position.y <= 0.03) it.mesh.rotation.set(0, it.mesh.rotation.y, Math.PI / 2);
      continue;
    }
    it.mesh.position.copy(hand.pos);
    // a gunman points it at you; otherwise it follows the forearm
    if (it.kind === 'gun' && d.alive && d.state === 'stand') tv.subVectors(head, hand.pos).normalize();
    else tv.subVectors(hand.pos, d.bone.rForearm.a.pos).normalize();
    it.mesh.quaternion.setFromUnitVectors(NEG_Z, tv);
  }
}
function disposeDummy(d) { dropWeapon(d); if (d.item) scene.remove(d.item.mesh); MEM.leaving(d.group); d.dispose(); if (MEM.waiting() > 1500) sweepMem(); }   // [mem]
// [mem] whatever nobody's wearing any more leaves the graphics card (the stand-ins from the last rehearsal count as people)
function sweepMem() { MEM.sweep([scene, gore.warmPool, ...(gore.warmList ?? []), ...(gore.warmAll ?? []), ...dummies.map(d => d.group), ...(Dummy.kept ?? []).map(d => d.group)]); }
const FEM_OK = new Set(['dummy', 'zombie', 'runner', 'gunman']), FEM_HAIR_COL = [0x2a1b10, 0x5a3a1a, 0xc9a24a, 0x1a1a1a, 0x8a3b1e, 0xe0c27a, 0x3a2418, 0x7a1f2a];
// [gore2] several people at once: one now and one each frame after that, so the game never stops to make them all.
// (CLEAR ALL, a reset or another map in between: the rest don't come)
function spawnSeveral(n, f) { const turn = clearAll.turn, map = S.map; f(0); for (let i = 1; i < n; i++) gore.later(() => { if (S.map === map && clearAll.turn === turn) f(i); }); }
function spawnDummy(x, z, type = 'dummy') {
  if (dummies.length >= MAX_DUMMIES + (S.map === 'club' ? FOLK.club?.length ?? 0 : MAPS[S.map]?.folkN ?? 0)) {   // (the club's crowd doesn't count)
    const i = Math.max(0, dummies.findIndex(d => !d.alive));
    releaseBody(dummies[i]); disposeDummy(dummies[i]); dummies.splice(i, 1);
  }
  if (x == null && START.spots?.length) { const sp = START.spots[Math.floor(Math.random() * START.spots.length)]; x = sp[0] + (Math.random() - 0.5) * 0.6; z = sp[1] + (Math.random() - 0.5) * 0.6; }
  x ??= (Math.random() - 0.5) * 10; z ??= -4.2 - Math.random() * 3;
  const head = headPos();
  // some of the ordinary ones are women (their own build, clothes, hair and face; the voice pitched up a little)
  let o = typeof type === 'object' ? type : DUMMY_TYPES[type];
  if (o && o.female == null && typeof type === 'string' && FEM_OK.has(type) && Math.random() < 0.35) o = { ...o, female: true };
  if (o?.female && o.scale == null) o = { ...o, scale: 0.92 + Math.random() * 0.05 };
  const guest = (type === 'dummy' || type === 'woman') && MAPS[S.map]?.guest; if (guest) o = guest(o ?? {});   // MANOR: dressed for the evening
  const d = new Dummy(world, scene, gore, x, z, Math.atan2(head.x - x, head.z - z), o);
  if (guest) MAPS[S.map].dressGuest(d);   // MANOR
  MAPS[S.map]?.placeGuest?.(d, x, z, head);   // MANOR: up onto the hill, or the floor you're on
  d.onPeel = peelFx; d.onWrench = wrenchSound; d.onTear = tearSound; d.onSnap = at => sfx.snap(at);
  d.onDeath = () => { REPLAY.kill(d); addKill(); if (SV.on) SV.kills++; if (d.brawl && BR.on) BR.kills++; };
  d.noPickup = !!o?.noPickup; d.mute = !!o?.mute;
  if (o?.gunner) { const k = ['service', 'compact', 'pistol', 'revolver', 'snub', 'mpistol', 'handcannon'].filter(k => GUNS[k]); if (k.length) giveHolster(d, k[Math.floor(Math.random() ** 1.6 * k.length)]); else { d.gunner = true; d.shootT = 2 + Math.random() * 2; giveItem(d, 'gun'); } }
  if (o?.cleaver) giveItem(d, 'cleaver');
  if (o?.bomb) d.bomb = true;
  if (o?.boss) d.boss = o.boss;
  d.dmg = o?.dmg ?? 10;
  if (o?.fighter) makeFighter(d, o);
  dummies.push(d);
  return d;
}

// ------------------------------------------------------------ props
const barrelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.9, 14);
const barrelTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f2c230'; g.fillRect(0, 44, w, 40);
  g.fillStyle = '#1a1a1a';
  for (let x = -20; x < w; x += 32) { g.beginPath(); g.moveTo(x, 84); g.lineTo(x + 16, 84); g.lineTo(x + 36, 44); g.lineTo(x + 20, 44); g.fill(); }
});
function spawnBarrel(x, z) {
  if (x == null && START.spots?.length) { const sp = START.spots[Math.floor(Math.random() * START.spots.length)]; x = sp[0] + 0.7; z = sp[1]; }
  x ??= (Math.random() - 0.5) * 9; z ??= -3 - Math.random() * 4;
  const b = { hp: 3, mesh: new THREE.Mesh(barrelGeo, new THREE.MeshLambertMaterial({ map: barrelTex })) };
  b.a = new Particle(x, 0.28, z, 0.28, 0.15); b.b = new Particle(x, 0.62, z, 0.28, 0.15);
  b.a.body = b.b.body = b; b.a.grab = b.b.grab = b;
  world.add(b.a); world.add(b.b); world.colliders.push(b.a, b.b);
  world.stick(b.a, b.b, { body: b });
  scene.add(b.mesh); barrels.push(b);
}
const ballGeo = new THREE.SphereGeometry(0.14, 16, 12);
function spawnBall(x, y, z, color) {
  const b = { mesh: new THREE.Mesh(ballGeo, new THREE.MeshLambertMaterial({ color })) };
  b.p = new Particle(x, y, z, 0.14, 0.5); b.p.body = b; b.p.bounce = 0.65; b.p.grab = b;
  world.add(b.p); world.colliders.push(b.p);
  scene.add(b.mesh); balls.push(b);
}

let boomKept = [];   // [gore2] one blast kept out of sight: its materials stay ready on the chip
const booms = new Explosions(scene);
const muzzles = new Muzzle(scene, { world, sfx, camera });   // muzzle flashes, gun smoke, ejected brass (muzzle.js)
const tv = new V3(), tv2 = new V3(), tv3 = new V3(), tq = new THREE.Quaternion();

function explode(barrel) {
  const i = barrels.indexOf(barrel);
  if (i < 0) return;
  barrels.splice(i, 1);
  const c = new V3().addVectors(barrel.a.pos, barrel.b.pos).multiplyScalar(0.5);
  releaseBody(barrel);
  world.removeBody(barrel); scene.remove(barrel.mesh);
  blast(c, 5);
}

// explosion at c: throws everything within R, tears up dummies, sets off other explosives
function blast(c, R = 5, rocket = false, enemy = false) {
  // other explosives in reach go off a moment later. First, so nothing below can stop it, and
  // on the game's clock (updateExplosives), not a timer: slow-mo and stepped frames chain too.
  for (const b of barrels) if (Math.min(b.a.pos.distanceTo(c), b.b.pos.distanceTo(c)) < 3.5 && !(b.chainT > 0)) b.chainT = 0.12 + Math.random() * 0.2;
  for (const g of grenades) if (g.p.pos.distanceTo(c) < 3 && (g.fuse < 0 || g.fuse > 0.3)) g.fuse = 0.1 + Math.random() * 0.2;
  for (const m of mines) if (Math.hypot(m.x - c.x, m.z - c.z) < 3) m.trigger = true;
  sfx.boom(c, R, rocket ? 'rocket' : R >= 5 && !enemy ? 'barrel' : 'grenade'); pulseAll(1, 200); folkAlarm(c, 1.2, 40);
  items.push(c, R * 1.2, 9);
  if (doors.count) doors.blast(c, R * 1.4, rocket ? 1.3 : 1);
  booms.spawn(c, R, 0);
  gore.sparks(c, 40);
  {
    // measured from the middle of the player's body
    const head = headPos(), dx = head.x - c.x, dy = head.y - 0.8 - c.y, dz = head.z - c.z, d = Math.hypot(dx, dy, dz);
    if (d < R) {
      const f = 1 - d / R;
      if (rocket) {
        // rocket jump: a rocket only stings, and throws you up and away from the blast
        damagePlayer(10);
        if (!P.dead && !freecam) {
          const flat = Math.hypot(dx, dz) || 1;
          P.vy = Math.max(P.vy, 0) + 3 + 6.5 * f; P.onGround = false;
          P.vx += dx / flat * 5.5 * f * Math.min(1, flat / 0.6); P.vz += dz / flat * 5.5 * f * Math.min(1, flat / 0.6);
        }
      } else {
        damagePlayer(70 * f);
        // and it can break (or take) whatever was closest to it
        if (f > 0.35 && !P.dead) { const l = closestLimb(c); if (l) hurtLimb(l, 200 * f, 'blast'); if (f > 0.7) hurtLimb(Math.random() < 0.5 ? 'll' : 'rl', 130 * f, 'blast'); }
      }
    }
  }
  // other players caught in it (not by enemies' bombs: they aren't in each other's worlds yet)
  if (!enemy) for (const rp of remotes.values()) {
    if (!rp.have || rp.dead) continue;
    const dx = rp.head.position.x - c.x, dy = rp.head.position.y - 0.8 - c.y, dz = rp.head.position.z - c.z, d = Math.hypot(dx, dy, dz);
    if (d >= R) continue;
    const f = 1 - d / R, flat = Math.hypot(dx, dz) || 1;
    hurtPlayer(rp, rocket ? 10 : 70 * f, tv.set(dx / flat * 5.5 * f, 3 + 6.5 * f, dz / flat * 5.5 * f));
    if (!rocket && f > 0.35) {
      const near = LIMBS.map(limb => [limb, limbPoint(rp.body, limb, tv2).distanceTo(c)]).filter(x => !rp.body.inj?.[x[0]].off).sort((x, y) => x[1] - y[1])[0];
      if (near) hurtPlayer(rp, 0, null, near[0], 200 * f, 'blast');
    }
  }
  const h = world.dt;
  for (const p of world.particles) {
    const d = p.pos.distanceTo(c);
    if (d > R || p.pinned) continue;
    tv.subVectors(p.pos, c).normalize().multiplyScalar(13 * (1 - d / R)); tv.y += 4 * (1 - d / R);
    p.push(tv, h);
  }
  // [gore2] nearest first, and only that one in this same frame: what it does to the rest follows over the next few
  const near = dummies.map(d => [d, d.p.pelvis.pos.distanceTo(c)]).filter(x => x[1] <= R * 0.9).sort((x, y) => x[1] - y[1]);
  near.forEach(([d, dist], i) => {
    d.hp -= 220 * (1 - dist / (R * 0.9)); d.knockdown(3.5);
    const at = c.clone(), harm = () => {
    if (d.gone) return;
    if (dist < R * 0.64) {
      const limbs = d.bones.filter(b => !b.severed && b.name !== 'head');
      for (let n = dist < R * 0.36 ? 4 : 2; n > 0 && limbs.length; n--) d.sever(limbs.splice(Math.floor(Math.random() * limbs.length), 1)[0]);
      if (dist < R * 0.44) d.explodeHead();
      gore.spray(d.p.chest.pos, UP, 30, 5, 1.2);
      gore.gibs(d.p.chest.pos, 5, [0x8a0f0f, 0x7a1414, 0xa01818, d.skin, 0xe8dcc0]);
    }
    for (let n = dist < R * 0.7 ? 2 : 1; n > 0; n--) { const limbs = d.bones.filter(b => b.mesh && !b.broken && !b.severed); if (limbs.length && Math.random() < 0.7) d.breakBone(limbs[Math.floor(Math.random() * limbs.length)], 0.3 + Math.random() * 0.4, Math.random() < 0.5); }
    if (dist < R * 0.8) d.vit.blown(at); else d.vit.feel(0.5, { name: 'head' });
    if (d.hp <= 0) d.die();
    };
    if (i) gore.later(harm); else harm();
  });
}

const grenades = [], mines = [], rockets = [];
// Hand grenades (grenade.js builds them): they come with the pin in (g.pinned). Pull the pin
// with your other hand (desktop: P) and nothing happens until you let go: then the spoon flies
// off and the fuse runs 2.5 s. Thrown with the pin in, it's just a lump of metal.
// armed = a launcher round or an enemy's: no pin, no spoon, the caller sets the fuse.
NB.init({ world, scene, Particle, clink: (p, v) => sfx.clink?.(p, v) });
function spawnGrenade(x, y, z, armed = false) {
  const g = { fuse: -1 };
  NB.dress(g, armed);
  g.p = new Particle(x, y, z, 0.055, 0.8); g.p.body = g; g.p.grab = g; g.p.bounce = 0.35;
  world.add(g.p); world.colliders.push(g.p);
  scene.add(g.mesh); grenades.push(g);
  return g;
}
const nadeHolder = g => [...vrHands, desk].find(h => h.held?.type === 'particle' && h.held.p === g.p) ?? null;
// a pinned grenade held in your other hand with its ring within reach of this one
function nadeRingNear(h) {
  let best = null, bd = 0.065;
  for (const g of grenades) {
    if (!g.pinned) continue;
    const hd = nadeHolder(g);
    if (!hd || hd === h) continue;
    const d = NB.ringPos(g, tv).distanceTo(h.pos);
    if (d < bd) { bd = d; best = { type: 'pin', g, d0: d }; }
  }
  return best;
}
// out comes the pin: h = the hand that pulled it (it keeps the pin and ring), or null to flick it away
function pullPin(g, h) {
  if (!g.pinned) return;
  const b = NB.pullPin(g), at = b.mesh.position;
  sfx.pin?.(at);
  const hd = nadeHolder(g);
  if (hd) pulse(hd, 0.35, 30);
  if (h) { h.held = { type: 'pinOut', prop: b }; NB.holdProp(b, h); pulse(h, 0.8, 45); }
  else NB.fling(b, tv.set(0, 1.2, 0).addScaledVector(tv2.set(-1, 0, 0).applyQuaternion(g.mesh.quaternion), 1.4).add(hd?.vel ?? tv3.set(0, 0, 0)));
}
// a hand on the ring, or holding the pin it pulled
function holdPin(h, held) {
  if (held.type === 'pinOut') { NB.holdProp(held.prop, h); return; }
  const g = held.g;
  if (!g.pinned || grenades.indexOf(g) < 0 || !nadeHolder(g) || nadeHolder(g) === h) { h.held = null; return; }
  if (NB.ringPos(g, tv).distanceTo(h.pos) - held.d0 > 0.04) pullPin(g, h);
}
// letting go of a grenade: with the pin in, nothing; with it out, the spoon goes and the fuse starts
function letGoNade(g, h) {
  NB.thrown(g, h.vel);
  if (g.pinned || g.fuse !== -1) return;
  g.fuse = 2.5;
  NB.flipSpoon(g, h.vel);
  sfx.spoon?.(g.p.pos);
}
// desktop: P pulls the pin of the grenade you're holding
function pinKey() {
  const g = desk.held?.type === 'particle' ? desk.held.p.grab : null;
  if (g && grenades.includes(g) && g.pinned) pullPin(g, null);
}
function removeGrenade(g) {
  releaseBody(g); world.removeBody(g); scene.remove(g.mesh);
  grenades.splice(grenades.indexOf(g), 1);
}
const mineGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.05, 12), mineLampGeo = new THREE.SphereGeometry(0.025, 8, 6);
function spawnMine(x, z) {
  const m = { x, z, t: 0, trigger: false, mesh: new THREE.Mesh(mineGeo, new THREE.MeshLambertMaterial({ color: 0x2c3327 })) };
  m.lamp = new THREE.Mesh(mineLampGeo, new THREE.MeshBasicMaterial({ color: 0x551111 }));
  m.lamp.position.y = 0.035; m.mesh.add(m.lamp);
  m.mesh.position.set(x, 0.025, z); scene.add(m.mesh); mines.push(m);
}
const rocketGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8); rocketGeo.rotateX(Math.PI / 2);
function spawnRocket(pos, dir) {
  const r = { pos: pos.clone(), dir: dir.clone(), life: 4, mesh: new THREE.Mesh(rocketGeo, new THREE.MeshLambertMaterial({ color: 0xb3261e })) };
  r.mesh.position.copy(pos); r.mesh.lookAt(tv.copy(pos).add(dir));
  scene.add(r.mesh); rockets.push(r);
}
// sdt = simulated seconds (slow-mo applies)
function updateExplosives(sdt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    NB.pose(g, nadeHolder(g), sdt, world.gravity);
    if (g.fuse < 0) continue;
    if (g.impact && g.fuse < 1.55 && dummies.some(d => d.p.chest.pos.distanceTo(g.p.pos) < 0.45 * d.s)) g.fuse = 0;
    g.fuse -= sdt;
    if (g.fuse <= 0) { const c = g.p.pos.clone(); removeGrenade(g); blast(c, 4.5); }
  }
  for (const b of [...barrels]) if (b.chainT > 0 && (b.chainT -= sdt) <= 0) explode(b);   // set off by a blast near it
  NB.updateProps(sdt);   // pulled pins and spent spoons lying about
  for (let i = mines.length - 1; i >= 0; i--) {
    const m = mines[i];
    m.t += sdt;
    const armed = m.t > 1.5;
    m.lamp.material.color.setHex(armed && Math.sin(m.t * 8) > 0 ? 0xff2200 : 0x551111);
    if (armed && !m.trigger) {
      for (const d of dummies) for (const p of d.all) {
        const dx = p.pos.x - m.x, dz = p.pos.z - m.z;
        if (p.pos.y < 0.5 && dx * dx + dz * dz < 0.2) { m.trigger = true; break; }
      }
    }
    if (m.trigger) { scene.remove(m.mesh); mines.splice(i, 1); blast(new V3(m.x, 0.15, m.z), 4.5); }
  }
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.life -= sdt;
    const step = 30 * sdt, hit = hitscan(r.pos, r.dir);
    if (hit.t <= step + 0.15 || r.life <= 0) {
      const c = r.pos.clone().addScaledVector(r.dir, Math.max(0, Math.min(hit.t, step) - 0.15));
      scene.remove(r.mesh); r.mesh.material.dispose(); rockets.splice(i, 1);
      blast(c, 5.5, true);
    } else {
      r.pos.addScaledVector(r.dir, step); r.mesh.position.copy(r.pos);
      gore.sparks(r.pos, 1);
    }
  }
}

// ------------------------------------------------------------ tools (guns, blades, spawn gun)
const GUNS = {
  remote: { name: 'TV remote', len: 0.19, extra: true, remote: true },
  spawngun: { name: 'Spawn gun', len: 0.25, spawner: true, cool: 0.3, kick: 0.05, muzzle: [0, 0.03, -0.27] },
  pistol: { name: 'Pistol', len: 0.2, cool: 0.13, pellets: 1, spread: 0.004, dmg: 1, push: 3.5, kick: 0.25, muzzle: [0, 0.03, -0.18] },
  revolver: { name: 'Revolver', len: 0.24, cool: 0.4, pellets: 1, spread: 0.002, dmg: 3, push: 7, kick: 0.7, gib: true, sound: 'revolver', muzzle: [0, 0.035, -0.23] },
  smg: { twoHand: true, name: 'SMG', len: 0.3, auto: true, cool: 0.075, pellets: 1, spread: 0.02, dmg: 0.7, push: 2.5, kick: 0.1, sound: 'smg', muzzle: [0, 0.035, -0.27] },
  rifle: { twoHand: true, name: 'Assault rifle', len: 0.55, auto: true, cool: 0.1, pellets: 1, spread: 0.012, dmg: 1.3, push: 3.5, kick: 0.14, sound: 'rifle', muzzle: [0, 0.04, -0.6] },
  shotgun: { twoHand: true, name: 'Shotgun', len: 0.62, cool: 0.65, pellets: 9, spread: 0.06, dmg: 1, push: 3.2, kick: 0.5, gib: true, sound: 'shotgun', muzzle: [0, 0.04, -0.62] },
  rocket: { twoHand: true, name: 'Rocket launcher', len: 0.7, cool: 1.0, rocket: true, kick: 0.4, sound: 'rocket', muzzle: [0, 0.06, -0.66] },
  knife: { name: 'Knife', len: 0.27, melee: true, blade: 0.4, dmg: 2, tiltVR: 0.8, tiltDesk: 0.1, thrust: true },
  machete: { name: 'Machete', len: 0.66, melee: true, blade: 0.2, dmg: 4 },
  katana: { name: 'Katana', len: 0.98, melee: true, blade: 0.22, dmg: 6, halves: true },
  bat: { name: 'Baseball bat', len: 0.8, melee: true, blade: 0.3, dmg: 1, blunt: true },
  chainsaw: { name: 'Chainsaw', len: 0.78, melee: true, saw: true, blade: 0.32, tiltVR: 0.3, tiltDesk: 0.15, thrust: true },
  hammer: { name: 'Hammer', len: 0.31, melee: true, blade: 0.78, dmg: 1, blunt: true, chop: true, tiltDesk: 0.1 },
  handsaw: { name: 'Hand saw', len: 0.5, melee: true, handsaw: true, blade: 0.16, dmg: 1, tiltVR: 0.45, tiltDesk: 0.1, thrust: true },
  // spawn-gun only: these never go on the table
  sniper: { extra: true, twoHand: true, name: 'Sniper rifle', len: 1.05, cool: 1.1, pellets: 1, spread: 0.001, dmg: 6, push: 9, kick: 0.9, gib: true, pierce: true, sound: 'sniper', muzzle: [0, 0.045, -1.02] },
  minigun: { extra: true, twoHand: true, name: 'Minigun', len: 0.85, auto: true, cool: 0.035, pellets: 1, spread: 0.035, dmg: 0.9, push: 2.5, kick: 0.04, spin: true, sound: 'minigun', muzzle: [0, 0, -0.86] },
  launcher: { extra: true, twoHand: true, name: 'Grenade launcher', len: 0.6, cool: 0.8, launcher: true, kick: 0.5, sound: 'launcher', muzzle: [0, 0.05, -0.6] },
  crossbow: { extra: true, name: 'Crossbow', len: 0.6, cool: 1.0, bolt: true, kick: 0.2, sound: 'crossbow', muzzle: [0, 0.07, -0.52] },
  flamethrower: { extra: true, twoHand: true, name: 'Flamethrower', len: 0.75, flame: true, muzzle: [0, 0.02, -0.74] },
  axe: { extra: true, name: 'Fire axe', len: 0.85, melee: true, blade: 0.78, dmg: 6 },
  arm: { extra: true, name: 'Severed arm', len: 0.4, melee: true, blade: 0.35, dmg: 0.6, blunt: true, tiltDesk: 0.2 },
  sledge: { extra: true, name: 'Sledgehammer', len: 0.95, melee: true, blade: 0.85, dmg: 3, blunt: true, heavy: true },
};
// the newer guns and street weapons (spawn gun only: the table's full)
for (const [k, v] of Object.entries(NEW_WEAPONS)) GUNS[k] = v.def;
const DEFAULT_TOOLS = Object.keys(GUNS).filter(k => !GUNS[k].extra);
// Where the hand closes on each tool (in the tool's own space) and how far the
// fist is rolled about X so the fingers wrap the handle the way a real hand would.
const HANDLE = -Math.PI / 2;   // fist wrapped round a handle that runs along the tool
const GRIPS = {
  spawngun: [[0, -0.045, 0.005], -0.22], pistol: [[0, -0.035, 0.005], -0.22], revolver: [[0, -0.04, 0.02], -0.3],
  smg: [[0, -0.04, 0.01], -0.22], rifle: [[0, -0.04, 0.01], -0.22], shotgun: [[0, -0.012, 0.05], -0.45], rocket: [[0, -0.03, 0], -0.15],
  knife: [[0, 0, -0.03], HANDLE], machete: [[0, 0, -0.04], HANDLE], katana: [[0, 0, -0.07], HANDLE], bat: [[0, 0, -0.02], HANDLE],
  chainsaw: [[0, -0.03, 0.06], -0.2], remote: [[0, -0.012, 0.01], HANDLE + 0.25],
  sniper: [[0, -0.04, 0.02], -0.25], minigun: [[0, 0.075, 0.08], HANDLE + 0.2], launcher: [[0, -0.04, 0.02], -0.22], crossbow: [[0, -0.04, 0.05], -0.25],
  flamethrower: [[0, -0.04, 0.02], -0.22], arm: [[0, 0, -0.02], HANDLE], hammer: [[0, 0, -0.01], HANDLE], handsaw: [[0, 0, -0.012], -0.15], axe: [[0, 0, -0.05], HANDLE], sledge: [[0, 0, -0.08], HANDLE],
};
for (const [k, v] of Object.entries(NEW_WEAPONS)) GRIPS[k] = v.grip;
GR.init({ GRIPS, NEW_WEAPONS, THREE });
TZ.init({ THREE, scene, lend, sfx, hitscan: (o, d) => hitscan(o, d), dummies: () => dummies, pulse: (h, i, ms) => pulse(h, i, ms), reloadOn: () => S.reload !== false,
  // someone's had the current through them (sec 0: one barb, it only stung): they drop what they hold
  onTased: (d, sec) => { if (sec > 0) { if (d.weapon) dropWeapon(d); d.tase(sec > 1 ? 0.2 : 0.35); } score.event?.('hit'); } });
RL.init({ THREE, scene, sfx, S, hands: () => hands(), inVR: () => inVR, pulse: (h, i, ms) => pulse(h, i, ms), onEject: t => TZ.eject(t),
  floorAt: p => { let f = 0; for (const b of world.boxes) if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y + 0.06 && b.max.y > f) f = b.max.y; return f; },
  headPos: () => headPos(), bodyYaw: () => bodyYaw(), camera, holsters: () => holsters, holsterPos: (hs, o) => holsterPos(hs, o), started: () => started });
// [club2] drinks.js and wallet.js
DR.init({ scene, world, camera, rig, S, sfx, HOLD, vrHands: () => vrHands, desk: () => desk, hands: () => hands(), inVR: () => inVR, dummies: () => dummies, items, headPos: () => headPos(), bodyYaw: () => bodyYaw(), note: (t, s) => note(t, s), pulse: (h, i, ms) => pulse(h, i, ms),
  map: () => MAPS[S.map], EYES_ONLY, beat: BEAT, holsters: () => holsters, holsterPos: (hs, o) => holsterPos(hs, o), wake: d => folkSleep(d, false), lifeEnd: d => lifeEnd(d), walk: (d, L, me, dt, g) => { L.dest = g; return lifeWalk(d, L, me, dt); }, heat: () => HEAT.t,
  alarm: (p, a, r) => folkAlarm(p, a, r), hitBy: (d, part) => { pelted(d, d.bone.head, true); if (part === 'head') { d.stun = Math.max(d.stun, 0.6); gore.spurt?.(d.p.head.pos, 6, 1, 0.5); COOL.credit(d); COOL.trick('BOTTLED', 13, d); } },
  glassed: (d, v) => { const at = d.p.head.pos.clone(), dir = v.clone().normalize(); MU.strike(d, d.bone.head, at, dir, Math.min(5.5, 2.5 + v.length() * 0.6), 'bat'); d.addWound(d.bone.head, at, dir, 'cut'); if (d.hp <= 0 && d.alive) d.die(); else MOVES.open(d, 1.5); },   // [v71]
  spareHand: side => { const g = AV.buildHand(side, { glove: wornGlove(), gloveColor: wornGloveColor(), forearm: true }); scene.add(g); return g; } });
PH.init({ scene, camera, renderer, inVR: () => inVR, headPos: () => headPos(), bodyYaw: () => bodyYaw(), desk: () => desk, vrHands: () => vrHands, holsters: () => holsters, holsterPos: (hs, o) => holsterPos(hs, o), note: (t, s) => note(t, s), started: () => started, paused: () => paused,
  // [v66] the MODS app: play a mod's map, put its prop in front of you, play its song
  playMap: k => setMap(k), mapNow: () => S.map, maps: () => MAPS, trackIndex: (mod, name) => music.tracks.findIndex(t => t.mod === mod && t.name === name), playTrack: i => setTrack(i), trackNow: () => S.track,
  spawnProp: kind => { const h = headPos(), f = tv.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(); return spawnModProp(kind, { x: h.x + f.x * 0.8, y: Math.max(0.3, h.y - 0.45), z: h.z + f.z * 0.8 }); } });   // [v65]
const M = {
  dark: new THREE.MeshLambertMaterial({ color: 0x23262b }), grey: new THREE.MeshLambertMaterial({ color: 0x555b64 }),
  wood: new THREE.MeshLambertMaterial({ color: 0x7a4a26 }), steel: new THREE.MeshLambertMaterial({ color: 0xcfd6de }),
  olive: new THREE.MeshLambertMaterial({ color: 0x4d5a3a }), orange: new THREE.MeshLambertMaterial({ color: 0xe8792b }), white: new THREE.MeshLambertMaterial({ color: 0xdfe6ee }),
  red: new THREE.MeshLambertMaterial({ color: 0xb3261e }), cyan: new THREE.MeshBasicMaterial({ color: 0x35e0ff }),
  black: new THREE.MeshLambertMaterial({ color: 0x131416 }), brass: new THREE.MeshLambertMaterial({ color: 0xb08a3a }), rubber: new THREE.MeshLambertMaterial({ color: 0x2a2420 }),
  pilot: new THREE.MeshBasicMaterial({ color: 0x4fa8ff }), glass: new THREE.MeshLambertMaterial({ color: 0x1a2a3a }), tan: new THREE.MeshLambertMaterial({ color: 0x8a7a5a }),
  flash: new THREE.MeshBasicMaterial({ color: 0xffe08a }),
};
function box(parent, mat, w, h, d, x, y, z, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.x = rx; parent.add(m); return m;
}
// cylinder lying along the tool's length (z)
function cyl(parent, mat, rFront, rBack, len, x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rBack, rFront, len, 10), mat);
  m.rotation.x = Math.PI / 2; m.position.set(x, y, z); parent.add(m); return m;
}
// every tool is modelled with its grip at the origin, pointing down -Z
// a trigger guard: a little loop under the gun
function guard(g, z, y = -0.02, w = 0.006) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0035, 4, 10, Math.PI), M.black);
  t.rotation.set(0, Math.PI / 2, Math.PI); t.position.set(0, y, z); g.add(t);
  box(g, M.black, 0.006, 0.012, 0.006, 0, y - 0.004, z + 0.002);   // trigger
}
// every tool is modelled with its grip at the origin, pointing down -Z
const spawnScreen = {};   // [mem]
function buildToolMesh(kind) {
  if (kind === 'remote') return TVM.buildRemote();
  if (hasWeapon(kind)) {   // (modelled in weapons.js)
    const w = buildWeapon(kind);
    if (kind === 'spawngun') {
      const screen = new THREE.Mesh(spawnScreen.g ??= new THREE.PlaneGeometry(0.26, 0.26), spawnScreen.m ??= new THREE.MeshBasicMaterial({ map: menuTex }));   // [mem] one for every spawn gun
      screen.position.set(0, 0.24, -0.06); screen.rotation.x = -0.3; w.add(screen);
    }
    return w;
  }
  const g = new THREE.Group();
  switch (kind) {
    case 'arm': {
      // somebody's forearm: raw end in your fist, their hand at the far end
      const skin = skinMat.clone(); skin.color.lerp(new THREE.Color(0xb8b4ac), 0.35);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.029, 0.25, 16), skin); fore.rotation.x = Math.PI / 2; fore.position.z = -0.075;
      const raw = new THREE.Mesh(stumpGeos[1], stumpMats[1]); raw.scale.setScalar(0.043); raw.rotation.x = Math.PI / 2; raw.position.z = 0.045;
      const hand = oldHand('right', skin, 'realism', 0x1c1c1e, true); hand.position.set(-0.012, 0.03, -0.32); hand.userData.pose(0.35, 0.45);
      g.add(fore, raw, hand); break;
    }
    case 'hammer': return buildHammer();
    case 'handsaw': return buildSaw();
  }
  return g;
}
function makeTool(kind, x, y, z) {
  const def = GUNS[kind];
  const t = { kind, def, mesh: buildToolMesh(kind), held: null, stuck: null, cool: 0, recoil: 0, flashT: 0, engine: def.saw ? 'off' : null };
  t.a = new Particle(x + def.len / 2, y, z, 0.04, 1); t.b = new Particle(x - def.len / 2, y, z, 0.035, 1);
  t.a.body = t.b.body = t;
  world.add(t.a); world.add(t.b); world.stick(t.a, t.b, { len: def.len, body: t });
  // Solid against bodies, except while stuck in one, holstered, or a blade in the hand
  // (blades have to be able to cut). A gun in the hand shoves bodies but isn't shoved back.
  world.rods.push({ a: t.a, b: t.b, r: 0.03, body: t, skip: () => !!(t.stuck || t.holster || t.npc || t.npcHol || t.npcHand || (t.held && def.melee)) });
  if (def.muzzle) {
    t.muzzle = new THREE.Object3D(); t.muzzle.position.fromArray(def.muzzle); t.mesh.add(t.muzzle);
    t.flash = new THREE.Mesh(kind === 'shotgun' || kind === 'rocket' ? flashGeos[1] : flashGeos[0], def.spawner ? M.cyan : M.flash);
    t.flash.visible = false; t.muzzle.add(t.flash);
  }
  scene.add(t.mesh); tools.push(t);
  if (tools.length > 30) { const old = tools.find(o => !o.held && !o.stuck && !o.npc && !o.npcHol && !o.npcHand && o !== t); if (old) removeTool(old); }
  return t;
}
const flashGeos = [0.045, 0.07].map(r => new THREE.SphereGeometry(r, 8, 6));   // [mem] (one of each for every gun)
function removeTool(t) {
  if (t.def.toy) TOYS.gone(t);
  if (t.npc) { t.npc.weapon = null; t.npc = null; }
  if (t.npcHol || t.npcHand) { const d = t.npcHand; releaseNpcTool(t); if (d?.ga) endGA(d); }
  if (t.held) { t.held.held = null; t.held = null; }
  if (t.support) { t.support.held = null; t.support = null; }
  if (t.holster) { t.holster.tool = null; t.holster = null; }
  world.removeBody(t); scene.remove(t.mesh); if (t.kind === 'remote' || t.kind === 'arm') MEM.leaving(t.mesh);   // [mem] (made one at a time; the guns share theirs)
  tools.splice(tools.indexOf(t), 1);
}
function resetItems() {
  RL.clear(); TZ.clear();
  for (const t of [...tools]) removeTool(t);
  if (BARE.has(S.map)) {
    for (const b of balls) { releaseBody(b); world.removeBody(b); scene.remove(b.mesh); }
    balls.length = 0; for (const g of [...grenades]) removeGrenade(g);
    return;
  }
  const TT = MAPS[S.map]?.tools ?? DEFAULT_TOOLS;   // (a map can lay out its own: the hunt's rifles)
  TT.forEach((k, i) => { const p = tableSpot(-0.84 + i * 1.82 / (TT.length - 1), 0, tv); const t = makeTool(k, p.x, p.y, p.z); if (TBL.along) { t.a.pos.set(p.x - t.def.len / 2 * 0 , p.y, p.z + t.def.len / 2); t.b.pos.set(p.x, p.y, p.z - t.def.len / 2); t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos); } });
  for (const b of balls) { releaseBody(b); world.removeBody(b); scene.remove(b.mesh); }
  balls.length = 0;
  if (MAPS[S.map]?.tools) { for (const g of [...grenades]) removeGrenade(g); return; }   // (its own kit and nothing else, like BARE: no balls, no grenades)
  const f = tv2.set(-Math.sin(START.yaw), 0, -Math.cos(START.yaw)), rt = tv3.set(Math.cos(START.yaw), 0, -Math.sin(START.yaw));
  spawnBall(START.x + rt.x * 1.6 + f.x * 2.1, 0.3, START.z + rt.z * 1.6 + f.z * 2.1, 0x2f7fd1); spawnBall(START.x + rt.x * 2.0 + f.x * 2.4, 0.3, START.z + rt.z * 2.0 + f.z * 2.4, 0xe0c020);
  for (const g of [...grenades]) removeGrenade(g);
  for (const s of [-0.25, 0, 0.25]) { const p = tableSpot(-0.98, s, tv); spawnGrenade(p.x, p.y + 0.01, p.z); }
}

// ------------------------------------------------------------ spawn gun menu
const MENU = [
  { name: 'GUNS', items: Object.keys(GUNS).filter(k => k !== 'spawngun' && !GUNS[k].melee && !GUNS[k].toy).map(k => [GUNS[k].name, p => makeTool(k, p.x, p.y + 0.35, p.z)]).concat([['Spawn gun', p => makeTool('spawngun', p.x, p.y + 0.35, p.z)]]) },
  { name: 'MELEE', items: Object.keys(GUNS).filter(k => k !== 'spawngun' && GUNS[k].melee).map(k => [GUNS[k].name, p => makeTool(k, p.x, p.y + 0.35, p.z)]) },
  { name: 'TOYS', items: Object.keys(GUNS).filter(k => GUNS[k].toy).map(k => [GUNS[k].name, p => makeTool(k, p.x, p.y + 0.35, p.z)]).concat([['Swinging log', p => TOYS.hangLog(p), { ghost: 'npc', h: 1.8 }]]) },   // [v71] toys.js
  { name: 'NPCS', items: [
    ['Dummy', p => spawnDummy(p.x, p.z), { ghost: 'npc', h: 1.8 }],
    ['Woman', p => spawnDummy(p.x, p.z, 'woman'), { ghost: 'npc', h: 1.8 }],
    ['Zombie', p => spawnDummy(p.x, p.z, 'zombie'), { ghost: 'npc', h: 1.8 }],
    ['Brute', p => spawnDummy(p.x, p.z, 'brute'), { ghost: 'npc', h: 2.05 }],
    ['Runner', p => spawnDummy(p.x, p.z, 'runner'), { ghost: 'npc', h: 1.8 }],
    ['Riot cop', p => spawnDummy(p.x, p.z, 'riot'), { ghost: 'npc', h: 1.8 }],
    ['Bomber', p => spawnDummy(p.x, p.z, 'bomber'), { ghost: 'npc', h: 1.8 }],
    ['Crawler', p => spawnDummy(p.x, p.z, 'crawler'), { ghost: 'npc', h: 0.6 }],
    ['Gunman', p => spawnDummy(p.x, p.z, 'gunman'), { ghost: 'npc', h: 1.8 }],
    ['Giant', p => spawnDummy(p.x, p.z, 'giant'), { ghost: 'npc', h: 2.6 }],
    ['Boss: The Butcher', p => spawnDummy(p.x, p.z, 'butcher'), { ghost: 'npc', h: 2.05 }],
    ['Boss: The Juggernaut', p => spawnDummy(p.x, p.z, 'juggernaut'), { ghost: 'npc', h: 2.05 }],
    ['Townsperson', p => makeShopper(p.x, p.z), { ghost: 'npc', h: 1.8 }],
    ['Street fighter', p => spawnDummy(p.x, p.z, fighterKind()), { ghost: 'npc', h: 1.8 }],
    ['Boss: The Brick', p => spawnDummy(p.x, p.z, 'brick'), { ghost: 'npc', h: 2.05 }],
    ['Crowd x5', p => { const { x, z } = p; spawnSeveral(5, () => spawnDummy(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3)); }, { ghost: 'npc', h: 1.8 }],
    ['Zombie horde x5', p => { const { x, z } = p; spawnSeveral(5, () => spawnDummy(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3, 'zombie')); }, { ghost: 'npc', h: 1.8 }],
  ] },
  { name: 'PROPS', items: [
    ['Explosive barrel', p => spawnBarrel(p.x, p.z), { ghost: 'npc', h: 0.9, r: 0.3 }],
    ['Grenade', p => spawnGrenade(p.x, p.y + 0.3, p.z)],
    ['Land mine', p => spawnMine(p.x, p.z)],
    ['Bouncy ball', p => spawnBall(p.x, p.y + 0.4, p.z, [0x2f7fd1, 0xe0c020, 0x3f9b62, 0xd9772b][Math.floor(Math.random() * 4)])],
  ] },
  { name: 'WORLD', items: [
    [() => 'Hostile: ' + (S.hostile ? 'ON' : 'OFF'), () => { panelCd = 0; press(4); }],
    [() => 'Slow-mo: ' + (S.slowmo ? 'ON' : 'OFF'), () => { panelCd = 0; press(5); }],
    [() => 'Low gravity: ' + (S.lowG ? 'ON' : 'OFF'), () => { panelCd = 0; press(6); }],
    [() => 'Survival: ' + (SV.on ? 'ON' : 'OFF'), () => { panelCd = 0; press(8); }],
    [() => 'God mode: ' + (S.god ? 'ON' : 'OFF'), () => { panelCd = 0; press(9); }],
    ['Clear everything', () => { panelCd = 0; press(3); }],
    ['Reset items', () => { panelCd = 0; press(7); }],
  ] },
];
MENU.push(
  { name: 'MUSIC', items: [
    [() => (S.track < 0 ? '\u25B6 ' : '') + 'Music off', () => setTrack(-1)],
    ...music.tracks.map((t, i) => [() => (S.track === i ? '\u25B6 ' : '') + t.name, () => setTrack(i)]),
    [() => 'Volume + (' + Math.round(music.volume * 100) + '%)', () => setVolume(music.volume + 0.1)],
    [() => 'Volume \u2212 (' + Math.round(music.volume * 100) + '%)', () => setVolume(music.volume - 0.1)],
  ] },
  { name: 'MAPS', items: MAP_KEYS.map(k => [() => (S.map === k ? '\u25B6 ' : '') + MAPS[k].name, () => setMap(k)]) },
);
MENU.find(c => c.name === 'WORLD').items.push(
  [() => 'Height up (' + fmtHeight() + ')', () => nudgeHeight(1)],
  [() => 'Height down (' + fmtHeight() + ')', () => nudgeHeight(-1)],
  ['Main menu', () => openMenu()],
);
music.onTracks = () => {
  const cat = MENU.find(c => c.name === 'MUSIC');
  cat.items.splice(1, cat.items.length - 3, ...music.tracks.map((t, i) => [() => (S.track === i ? '\u25B6 ' : '') + t.name, () => setTrack(i)]));
  if (S.track >= music.tracks.length) S.track = 0;
  drawMenu();
};
// [v66] the spawn gun's prop pages: every loose prop the maps use, by where you'd find it
const PROP_PAGES = [['TOOLS', ['tool', 'power']], ['HOUSE', ['house', 'kitchen', 'furniture', 'toy']], ['OUTDOOR', ['garage', 'camp', 'city']]];
const propItem = (kind, label = PROP_KINDS[kind].name, sub) => [label, p => spawnKitProp(kind, p), { ghost: 'prop', kind, sub }];
MENU.splice(MENU.findIndex(c => c.name === 'PROPS') + 1, 0, ...PROP_PAGES.map(([name, cats]) => ({ name, items: Object.keys(PROP_KINDS).filter(k => PROP_KINDS[k].loose && cats.includes(PROP_KINDS[k].cat)).sort((a, b) => PROP_KINDS[a].name.localeCompare(PROP_KINDS[b].name)).map(k => propItem(k)) })));
const NO_MODS = [['No mods yet', () => {}, { none: true, sub: 'get them in the MODS app on your phone' }]];
MENU.splice(MENU.findIndex(c => c.name === 'WORLD'), 0, { name: 'MODS', items: NO_MODS });
// what you spawned last, newest first
const RECENT = { name: 'RECENT', items: [['Nothing spawned yet', () => {}, { none: true }]] };
MENU.push(RECENT);
function remember(item) {
  if (item[2]?.none) return;
  const label = typeof item[0] === 'function' ? item[0]() : item[0], list = RECENT.items.filter(i => !i[2]?.none && i !== item && (typeof i[0] === 'function' ? i[0]() : i[0]) !== label);
  RECENT.items = [item, ...list].slice(0, 12);
}
const menu = { cat: 0, idx: MENU.map(() => 0) };
// [v66] mods (mods.js): their maps, props and songs join the game's own, and go again when switched off
function dropModItems(kind) {
  if (!mapKit) return;
  for (const it of items.list.filter(q => q.kind === kind)) { for (const h of [...vrHands, desk]) if (h.held?.type === 'item' && h.held.it === it) h.held = null; if (it.parts) items.sleep(it); }
  for (const L of new Set([items.list, mapKit.items])) for (let i = L.length - 1; i >= 0; i--) if (L[i].kind === kind) L.splice(i, 1);
  const m = mapKit.meshes?.[kind]; if (m) { m.removeFromParent(); m.dispose(); delete mapKit.meshes[kind]; }
}
function spawnKitProp(kind, at) {
  if (!mapKit) { note('PROPS NEED ONE OF THE BIG MAPS', 2); return null; }
  if (!PROP_KINDS[kind]) return null;
  const it = mapKit.spawn(kind, new V3(at.x, at.y, at.z)); it.pos.y += it.half.y + 0.05; items.wake(it); return it;
}
function spawnModProp(kind, at) { return MODS.liveProps().some(p => p.kind === kind) ? spawnKitProp(kind, at) : null; }
function modMenus() {
  const cm = MENU.find(c => c.name === 'MAPS'); if (cm) cm.items = MAP_KEYS.map(k => [() => (S.map === k ? '\u25B6 ' : '') + MAPS[k].name, () => setMap(k)]);
  // the MODS page: each switched-on mod's props, then its maps and songs, with the mod's name beside them
  const out = [];
  for (const r of MODS.MODS.list) {
    const live = MODS.MODS.live.get(r.id); if (!live || !r.enabled) continue;
    const sub = r.name.length > 22 ? r.name.slice(0, 21) + '…' : r.name;
    for (const p of MODS.liveProps().filter(q => q.mod === r.id)) out.push(propItem(p.kind, p.name, sub));
    for (const k of live.maps) if (MAPS[k]) out.push([() => (S.map === k ? '\u25B6 ' : 'Go to: ') + (MAPS[k]?.name ?? '').replace(/ \u2605$/, ''), () => setMap(k), { sub, now: true }]);
    for (const t of live.tracks) out.push([() => { const i = music.tracks.findIndex(q => q.mod === r.id && q.name === t.name); return (S.track === i ? '\u25B6 ' : 'Play: ') + t.name; }, () => { const i = music.tracks.findIndex(q => q.mod === r.id && q.name === t.name); setTrack(S.track === i ? -1 : i); }, { sub, now: true }]);
  }
  MENU.find(c => c.name === 'MODS').items = out.length ? out : NO_MODS;
  // a switched-off mod's things leave RECENT too
  RECENT.items = RECENT.items.filter(i => i[2]?.kind == null || PROP_KINDS[i[2].kind]); if (!RECENT.items.length) RECENT.items = [['Nothing spawned yet', () => {}, { none: true }]];
  MENU.forEach((c, i) => { menu.idx[i] = Math.max(0, Math.min(menu.idx[i] ?? 0, c.items.length - 1)); });
  music.onTracks?.();   // (redraws the screen)
}
const MODHOST = {
  addMap(def) { MAPS[def.key] = { ...def, kit: true, wallH: def.ceil ?? WALL_H }; if (!MAP_KEYS.includes(def.key)) MAP_KEYS.push(def.key); },
  dropMap(key) { if (S.map === key && started) setMap('lab'); delete MAPS[key]; const i = MAP_KEYS.indexOf(key); if (i >= 0) MAP_KEYS.splice(i, 1); },
  addProp(kind, info, parts) { addPropKind(kind, info, parts); },
  dropProp(kind) { dropModItems(kind); dropPropKind(kind); },
  addTrack(t) { music.addModTrack(t); },
  dropTrack(t) { music.dropModTrack(t); if (S.track >= music.tracks.length) S.track = -1; },
  changed: () => modMenus(),
};
mapsReady.then(() => MODS.boot(MODHOST)).catch(e => console.warn('mods', e));
const menuCanvas = document.createElement('canvas'); menuCanvas.width = menuCanvas.height = 768;   // [v66] sharper
const menuTex = new THREE.CanvasTexture(menuCanvas); menuTex.colorSpace = THREE.SRGBColorSpace;
// [v66] the spawn gun's screen: the page with its neighbours either side, a list with a scroll bar, and what the stick does
const lbl = it => typeof it[0] === 'function' ? it[0]() : it[0];
function fitText(g, t, x, y, maxW) { let s = t; if (g.measureText(s).width > maxW) { while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1); s += '…'; } g.fillText(s, x, y); }
function drawMenu() {
  const g = menuCanvas.getContext('2d'), W = 768, cat = MENU[menu.cat], n = cat.items.length, sel = Math.min(menu.idx[menu.cat], n - 1), F = 'Helvetica, Arial, sans-serif';
  const prev = MENU[(menu.cat + MENU.length - 1) % MENU.length].name, next = MENU[(menu.cat + 1) % MENU.length].name;
  g.fillStyle = '#0d1116'; g.fillRect(0, 0, W, W);
  // the page bar
  g.fillStyle = '#35e0ff'; g.fillRect(0, 0, W, 112);
  g.textBaseline = 'middle'; g.fillStyle = '#0d1116'; g.textAlign = 'center'; g.font = 'bold 62px ' + F; fitText(g, cat.name, W / 2, 52, 380);
  g.font = 'bold 26px ' + F; g.fillStyle = 'rgba(13,17,22,.62)'; g.textAlign = 'left'; fitText(g, '◀ ' + prev, 18, 52, 170); g.textAlign = 'right'; fitText(g, next + ' ▶', W - 18, 52, 170);
  // which page of how many
  const dw = Math.min(26, (W - 80) / MENU.length), dx0 = W / 2 - dw * (MENU.length - 1) / 2;
  for (let i = 0; i < MENU.length; i++) { g.fillStyle = i === menu.cat ? '#0d1116' : 'rgba(13,17,22,.3)'; g.beginPath(); g.arc(dx0 + i * dw, 96, i === menu.cat ? 7 : 5, 0, 7); g.fill(); }
  // the list
  const rows = 8, rh = 66, top = 128, first = Math.max(0, Math.min(sel - 3, n - rows));
  for (let r = 0; r < rows && first + r < n; r++) {
    const i = first + r, it = cat.items[i], y = top + r * (rh + 4), on = i === sel, m = it[2] ?? {};
    if (on) { g.fillStyle = m.none ? '#3a4350' : '#e8792b'; g.fillRect(12, y, W - 46, rh); }
    else if (r % 2) { g.fillStyle = '#121820'; g.fillRect(12, y, W - 46, rh); }
    g.textAlign = 'left'; g.fillStyle = on ? '#0d1116' : m.none ? '#7d8794' : '#e6e9ed'; g.font = 'bold 40px ' + F;
    const sub = m.sub ?? (m.kind && PROP_KINDS[m.kind] ? (PROP_KINDS[m.kind].hit === 'sharp' ? 'sharp' : '') : '');
    if (sub && !m.none) { g.font = 'bold 36px ' + F; fitText(g, lbl(it), 30, y + 24, W - 110); g.font = '24px ' + F; g.fillStyle = on ? 'rgba(13,17,22,.7)' : '#7d8794'; fitText(g, sub, 30, y + 52, W - 110); }
    else if (m.none) { g.font = 'bold 36px ' + F; fitText(g, lbl(it), 30, y + 24, W - 110); g.font = '24px ' + F; g.fillStyle = on ? '#c8d0da' : '#7d8794'; if (m.sub) fitText(g, m.sub, 30, y + 52, W - 110); }
    else fitText(g, lbl(it), 30, y + rh / 2 + 2, W - 110);
  }
  // scroll bar
  if (n > rows) { const H = rows * (rh + 4) - 4, bh = Math.max(40, H * rows / n), by = top + (H - bh) * (first / (n - rows)); g.fillStyle = '#1c242e'; g.fillRect(W - 26, top, 12, H); g.fillStyle = '#35e0ff'; g.fillRect(W - 26, by, 12, bh); }
  // what the controls do
  g.fillStyle = '#7d8794'; g.font = '24px ' + F; g.textAlign = 'left'; g.fillText((sel + 1) + ' / ' + n, 18, W - 26);
  let vr = false; try { vr = inVR; } catch { /* (before the game's set up) */ } g.textAlign = 'right'; g.fillText(vr ? 'stick ↕ pick  ·  ↔ page  ·  trigger spawn' : 'wheel pick  ·  Q page  ·  click spawn', W - 18, W - 26);
  menuTex.needsUpdate = true;
  const hud = $('spawnHud');
  if (hud) hud.textContent = 'SPAWN GUN · ' + cat.name + ' · ' + lbl(cat.items[sel]);
  ghostFor(cat.items[sel]);
}
// what you're about to spawn, see-through, where you're aiming (props and people); a ring on the ground under it
const GH = { mat: new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), mesh: null, key: '', lift: 0, spin: 0 };
GH.ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
GH.ring.visible = false; scene.add(GH.ring);
function ghostFor(item) {
  const m = item?.[2] ?? {}, key = m.ghost === 'prop' ? 'p:' + m.kind : m.ghost === 'npc' ? 'n:' + m.h + ':' + (m.r ?? 0.24) : '';
  if (key === GH.key) return;
  GH.key = key; if (GH.mesh) { scene.remove(GH.mesh); if (GH.own) GH.mesh.geometry.dispose(); GH.mesh = null; }
  if (m.ghost === 'prop' && PROP_KINDS[m.kind]) { const P = propParts(m.kind); GH.mesh = new THREE.Mesh(P.parts[0].geo, GH.mat); GH.own = false; GH.lift = P.half.y + 0.05; }
  else if (m.ghost === 'npc') { const r = m.r ?? 0.24; GH.mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, m.h - r * 2), 4, 12), GH.mat); GH.own = true; GH.lift = m.h / 2; }
  if (GH.mesh) { GH.mesh.visible = false; GH.mesh.renderOrder = 5; scene.add(GH.mesh); }
}
function ghostAt(p, on, dt) {
  GH.ring.visible = on; if (GH.mesh) GH.mesh.visible = on && !!GH.key;
  if (!on) return;
  const npc = GH.key.startsWith('n:'), y = npc ? 0 : p.y;
  GH.ring.position.set(p.x, y + 0.01, p.z); GH.ring.scale.setScalar(1 + 0.08 * Math.sin(performance.now() / 160));
  if (GH.mesh) { GH.spin += dt * 0.9; GH.mesh.position.set(p.x, y + GH.lift, p.z); GH.mesh.rotation.y = npc ? 0 : GH.spin; GH.mat.opacity = 0.18 + 0.08 * Math.sin(performance.now() / 220); }
}
// a quick flash where something spawned
const BURSTS = [];
function spawnBurst(p) {
  const b = new THREE.Mesh(GH.ring.geometry, new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  b.position.set(p.x, p.y + 0.02, p.z); scene.add(b); BURSTS.push({ b, t: 0 });
}
function burstTick(dt) { for (let i = BURSTS.length - 1; i >= 0; i--) { const q = BURSTS[i]; q.t += dt; q.b.scale.setScalar(1 + q.t * 14); q.b.material.opacity = Math.max(0, 0.9 - q.t * 3.2); if (q.t > 0.3) { scene.remove(q.b); q.b.material.dispose(); BURSTS.splice(i, 1); } } }
function menuMove(dCat, dItem) {
  if (dCat) menu.cat = (menu.cat + dCat + MENU.length) % MENU.length;
  const n = MENU[menu.cat].items.length;
  if (dItem) menu.idx[menu.cat] = (menu.idx[menu.cat] + dItem + n) % n;
  sfx.tick(); drawMenu();
}
const spawnDot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), M.cyan);
spawnDot.visible = false; scene.add(spawnDot);
const spawnPt = new V3();
// where the spawn gun is pointing: just in front of whatever the beam hits, kept inside the room
function spawnAim(o, d) {
  const r = hitscan(o, d);
  spawnPt.copy(o).addScaledVector(d, Math.max(0.3, r.t - 0.25));
  const lim = HALF - 0.6;
  spawnPt.x = Math.max(-lim, Math.min(lim, spawnPt.x)); spawnPt.z = Math.max(-lim, Math.min(lim, spawnPt.z));
  spawnPt.y = Math.max(0, Math.min(WALL_H - 1, spawnPt.y));
  return spawnPt;
}

// ------------------------------------------------------------ tracers
const tracers = [];
{
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0, 0.5);
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, depthWrite: false }));
    m.visible = false; scene.add(m); tracers.push({ m, t: 0 });
  }
}
let tracerNext = 0;
function tracer(from, to) {
  const tr = tracers[tracerNext]; tracerNext = (tracerNext + 1) % tracers.length;
  tr.m.position.copy(from); tr.m.lookAt(to);
  tr.m.scale.set(0.008, 0.008, from.distanceTo(to)); tr.m.visible = true; tr.t = 0.07;
}

// ------------------------------------------------------------ control panel (right wall)
const PANEL = { x: 4.5, y: 1.55, z: -1, w: 2.6, h: 2.2, head: 0.22 };
const BUTTONS = [
  ['SPAWN DUMMY', () => spawnDummy()], ['SPAWN x5', () => spawnSeveral(5, () => spawnDummy())],
  ['SPAWN BARREL', () => spawnBarrel()], ['CLEAR ALL', () => clearAll()],
  [() => 'HOSTILE: ' + (S.hostile ? 'ON' : 'OFF'), () => { S.hostile = !S.hostile; }],
  [() => 'SLOW-MO: ' + (S.slowmo ? 'ON' : 'OFF'), () => { if (!S.slowmo && !COOL.canFocus()) { sfx.beep(); return; } S.slowmo = !S.slowmo; world.setScale(S.slowmo ? 0.2 : 1); }],
  [() => 'LOW GRAVITY: ' + (S.lowG ? 'ON' : 'OFF'), () => { S.lowG = !S.lowG; world.gravity = S.lowG ? -1.6 : -9.8; }],
  ['RESET ITEMS', () => resetItems()],
  [() => 'SURVIVAL: ' + (SV.on ? 'ON' : 'OFF'), () => { SV.on ? endSurvival() : startSurvival(); }],
  [() => 'GOD MODE: ' + (S.god ? 'ON' : 'OFF'), () => { S.god = !S.god; }],
  ['MAIN MENU', () => openMenu()],
  [() => 'MAP: ' + (MAPS[S.map].short ?? MAPS[S.map].name).toUpperCase(), () => setMap(MAP_KEYS[(MAP_KEYS.indexOf(S.map) + 1) % MAP_KEYS.length])],
];
const PANEL_ROWS = 6;
const panelCanvas = document.createElement('canvas'); panelCanvas.width = 832; panelCanvas.height = 704;
const panelTex = new THREE.CanvasTexture(panelCanvas); panelTex.colorSpace = THREE.SRGBColorSpace;
const panelGroup = new THREE.Group(); scene.add(panelGroup);   // (the big maps don't have it: everything on it is in the menus)
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), new THREE.MeshBasicMaterial({ map: panelTex }));
  m.position.set(PANEL.x, PANEL.y, PANEL.z); m.rotation.y = -Math.PI / 2; panelGroup.add(m);
  // it stands on its own board so it works on every map, big or small
  const standMat = new THREE.MeshLambertMaterial({ color: 0x2a2e35 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, PANEL.h + 0.12, PANEL.w + 0.12), standMat);
  board.position.set(PANEL.x + 0.045, PANEL.y, PANEL.z); panelGroup.add(board);
  for (const dz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, PANEL.y - PANEL.h / 2, 0.08), standMat);
    leg.position.set(PANEL.x + 0.045, (PANEL.y - PANEL.h / 2) / 2, PANEL.z + dz * (PANEL.w / 2 - 0.1)); panelGroup.add(leg);
  }
}
let panelFlash = -1, panelCd = 0;
function drawPanel() {
  const g = panelCanvas.getContext('2d'), W = panelCanvas.width, H = panelCanvas.height, hh = H * PANEL.head;
  g.fillStyle = '#14171c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e8792b'; g.font = 'bold 54px Helvetica, Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText('GORE LAB', 30, hh / 2);
  g.fillStyle = '#e6e9ed'; g.textAlign = 'right'; g.fillText('KILLS ' + fmtKills(), W - 30, 46);
  // reset button tucked under the kill count
  g.fillStyle = panelFlash === 'reset' ? '#e8792b' : '#5a1a14'; g.fillRect(W - 300, 84, 270, 58);
  g.fillStyle = '#f2f4f7'; g.font = 'bold 32px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('RESET KILLS', W - 165, 113);
  g.font = 'bold 38px Helvetica, Arial, sans-serif'; g.textAlign = 'center';
  const bw = W / 2, bh = (H - hh) / PANEL_ROWS;
  BUTTONS.forEach(([label], i) => {
    const x = (i % 2) * bw, y = hh + Math.floor(i / 2) * bh;
    const text = typeof label === 'function' ? label() : label;
    g.fillStyle = i === panelFlash ? '#e8792b' : text.endsWith('ON') ? '#7d1f16' : '#2a3038';
    g.fillRect(x + 12, y + 12, bw - 24, bh - 24);
    g.fillStyle = '#f2f4f7'; g.fillText(text, x + bw / 2, y + bh / 2);
  });
  panelTex.needsUpdate = true;
  drawMenu();
  $('kills').textContent = 'KILLS ' + fmtKills();
}
function panelIndex(y, z) {
  const u = (z - (PANEL.z - PANEL.w / 2)) / PANEL.w, v = (PANEL.y + PANEL.h / 2 - y) / PANEL.h;
  if (u > 0.63 && u < 0.97 && v > 0.115 && v < 0.205) return 'reset';
  if (u < 0 || u > 1 || v < PANEL.head || v > 1) return -1;
  return Math.min(PANEL_ROWS - 1, Math.floor((v - PANEL.head) / (1 - PANEL.head) * PANEL_ROWS)) * 2 + (u < 0.5 ? 0 : 1);
}
function press(i) {
  if (i === -1 || panelCd > 0) return;
  panelCd = 0.35; panelFlash = i;
  if (i === 'reset') { S.kills = 0; saveKills(); } else BUTTONS[i][1]();
  sfx.beep(); drawPanel();
  setTimeout(() => { panelFlash = -1; drawPanel(); }, 150);
}
function clearAll() {
  clearAll.turn = (clearAll.turn ?? 0) + 1;   // [gore2]
  if (SV.on) endSurvival();
  if (BR.on && !BR.busy) endBrawl();
  const wasStory = STORY.clear(); BOSS.clear(); JOBS.clear();   // [v71] [v72]
  clearBags(); DR.clear(); TOYS.clear();   // [club2] [v71]
  for (const d of dummies) { releaseBody(d); disposeDummy(d); }
  dummies.length = 0;
  for (const b of barrels) { releaseBody(b); world.removeBody(b); scene.remove(b.mesh); }
  barrels.length = 0;
  for (const g of [...grenades]) removeGrenade(g);
  NB.clearProps();
  for (const m of mines) scene.remove(m.mesh);
  for (const r of rockets) scene.remove(r.mesh);
  for (const b of bolts) b.mesh.removeFromParent();
  bolts.length = 0; gore.clearFire?.();
  mines.length = rockets.length = 0;
  gore.clear(); booms.clear();
  for (const h of [...vrHands, desk]) bloody(h, -1);
  washPlayer(); healMe();
  if (wasStory) unbare();   // [v72]
}
// [v72] the story lays out its own things: no weapon table, nothing lying about but what's in your hands or on your belt
function bare() {
  placeTable(0, 0, 0, false); for (const t of [...tools]) if (!t.held && !t.holster && !t.npcHol && !t.npc) removeTool(t);
  for (const b of balls) { releaseBody(b); world.removeBody(b); scene.remove(b.mesh); } balls.length = 0; for (const g of [...grenades]) removeGrenade(g);
}
function unbare() { if (!MAPS[S.map]) return; placeStart(MAPS[S.map]); resetItems(); }

// ------------------------------------------------------------ hands
let inVR = false, started = false, front = null;

// Jointed player hand. Built flat (fingers along -Z, palm down) then rolled so
// the palm faces inward like a hand wrapped round a controller.
const skinMat = new THREE.MeshLambertMaterial({ color: 0xe0b48c }), cuffMat = new THREE.MeshLambertMaterial({ color: 0x23262b });
// style: 'default' | 'fingerless' | 'gloves' | 'realism' (shop unlocks)
const nailMat = new THREE.MeshLambertMaterial({ color: 0xf0c8b8 });
// noCuff: the full body supplies the arm, so the hand has no sleeve stub of its own
function oldHand(side, skin = skinMat, style = 'default', gloveHex = 0x1c1c1e, noCuff = false) {
  const s = side === 'left' ? 1 : -1;   // which way the thumb sits in the flat frame
  const root = new THREE.Group(), flat = new THREE.Group();
  flat.rotation.z = s * Math.PI / 2;
  flat.position.set(-s * 0.012, -0.03, 0.075);
  root.add(flat);
  const real = style === 'realism', glove = new THREE.MeshLambertMaterial({ color: gloveHex });
  // which material each part gets: j = finger segment, 0 nearest the palm
  const matFor = (part, j = 0) => style === 'gloves' ? glove
    : style === 'fingerless' ? (part === 'finger' && j > 0 ? skin : glove)
    : part === 'cuff' ? cuffMat : skin;
  const seg = (parent, w, t, len, mat) => {
    let m;
    if (real && mat !== cuffMat) {
      // rounded capsule segments instead of blocks
      const r = Math.min(w, t) / 2;
      m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 1.2), 4, 10), mat);
      m.rotation.x = Math.PI / 2; m.scale.x = w / (2 * r);
    } else m = new THREE.Mesh(new THREE.BoxGeometry(w, t, len), mat);
    m.position.z = -len / 2; parent.add(m); return m;
  };
  const palm = seg(flat, 0.078, 0.026, 0.09, matFor('palm')); palm.position.z = 0;
  if (real) { palm.scale.set(palm.scale.x, 1.15, 0.86); for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), skin); k.position.set(s * (0.029 - i * 0.0193), 0.006, -0.043); flat.add(k); } }
  if (!noCuff) { const cuff = seg(flat, 0.07, 0.05, 0.1, matFor('cuff')); cuff.position.set(0, 0, 0.1); }
  else { const heel = seg(flat, 0.07, 0.024, 0.03, matFor('palm')); heel.position.set(0, -0.001, 0.05); }   // heel of the hand meets the forearm
  const fingers = [];
  const LEN = [[0.04, 0.026, 0.02], [0.044, 0.029, 0.022], [0.04, 0.027, 0.02], [0.031, 0.02, 0.017]];
  for (let i = 0; i < 4; i++) {
    const joints = [];
    let parent = flat, z = -0.045;
    for (let j = 0; j < 3; j++) {
      const g = new THREE.Group();
      g.position.set(j === 0 ? s * (0.029 - i * 0.0193) : 0, 0, z);
      if (real && j === 0) g.rotation.y = s * (i - 1.5) * 0.04;   // fingers fan out a little
      const w = real ? 0.0172 - j * 0.0012 - i * 0.0004 : 0.0165;
      parent.add(g); seg(g, w, w - (real ? 0.001 : j * 0.0015), LEN[i][j], matFor('finger', j));
      if (real && j === 2 && style !== 'gloves') { const n = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.002, LEN[i][j] * 0.5), nailMat); n.position.set(0, w * 0.45, -LEN[i][j] * 0.7); g.add(n); }
      joints.push(g); parent = g; z = -LEN[i][j];
    }
    fingers.push(joints);
  }
  const thumb = new THREE.Group(); thumb.position.set(s * 0.036, -0.004, 0.025); flat.add(thumb);
  seg(thumb, 0.02, 0.02, 0.042, matFor('finger', 0));
  const thumb2 = new THREE.Group(); thumb2.position.z = -0.042; thumb.add(thumb2);
  seg(thumb2, 0.018, 0.018, 0.03, matFor('finger', 2));
  if (real && style !== 'gloves') { const n = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.002, 0.014), nailMat); n.position.set(0, 0.0095, -0.022); thumb2.add(n); }
  const cur = { index: 0.15, rest: 0.15 };
  // index / rest: 0 = open, 1 = fist
  root.userData.pose = (index, rest, k = 1) => {
    cur.index += (index - cur.index) * k; cur.rest += (rest - cur.rest) * k;
    fingers.forEach((joints, i) => {
      const c = i === 0 ? cur.index : cur.rest;
      joints[0].rotation.x = -c * 1.25; joints[1].rotation.x = -c * 1.5; joints[2].rotation.x = -c * 1.0;
    });
    const c = Math.max(cur.rest, cur.index * 0.6);
    thumb.rotation.y = -s * (0.75 - 0.5 * c); thumb.rotation.x = -c * 0.35; thumb2.rotation.x = -c * 0.9;
  };
  root.userData.pose(0.15, 0.15);
  return root;
}
// ---------------------------------------------------------------- shop
// Things unlock once your kill count reaches their number; kills aren't spent.
const SHOP = { owned: [], style: 'realism', gloveColor: 0, body: true };
try { Object.assign(SHOP, JSON.parse(localStorage.getItem('goreLabShop') || '{}')); } catch { /* defaults */ }
if (!SHOP.v48) { SHOP.v48 = true; SHOP.body = true; if (SHOP.style === 'default' || SHOP.style === 'fingerless') SHOP.style = 'realism'; }
if (!SHOP.v49) { SHOP.v49 = true; if (SHOP.style === 'gloves' && !SHOP.glove) SHOP.glove = 'work'; }   // the old plain gloves become leather work gloves
const GLOVE_COLORS = [['Black', 0x1c1c1e], ['Red', 0xa01c1c], ['Blue', 0x24489a], ['Green', 0x2f6a32], ['White', 0xe4e4e4], ['Orange', 0xe8792b], ['Purple', 0x5a2a8a]];
// your bare hands and the full body are just how you are now; gloves are what you buy
const owns = k => k === 'default' || k === 'realism' || k === 'body' || SHOP.owned.includes(k);
const fullBodyOn = () => SHOP.body !== false;
function saveShop() { try { localStorage.setItem('goreLabShop', JSON.stringify(SHOP)); } catch { /* ignore */ } }
// what you can wear: unlocked once your kill count reaches its price (kills aren't spent)
const GLOVE_IDS = [null, ...Object.keys(AV.GLOVES).filter(k => !AV.GLOVES[k].exclusive)];   // (the fighter wraps are Street Brawl's own)
const unlocked = price => S.kills >= (price ?? 0);
// Everyone wears a watch on the left wrist, and it's your health: the shop's watches only restyle it
// (the digital one is the free one you start with). The WRIST row is for the bracelets on the right.
const WATCH_IDS = ['digitalwatch', 'steelwatch', 'goldwatch'];
AV.ACCESSORIES.digitalwatch.price = 0;
const slotItems = slot => [null, ...Object.keys(AV.ACCESSORIES).filter(k => AV.ACCESSORIES[k].slot === slot && !WATCH_IDS.includes(k))];
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length * 4) % list.length];
const lockNote = price => unlocked(price) ? '' : '  ·  NEEDS ' + price + ' KILLS';
const SLOT_NAME = { head: 'HAT', eyes: 'EYES', face: 'FACE', ears: 'EARS', neck: 'NECK', wrist: 'BRACELET', finger: 'RING' };
SHOP.pick ??= {}; SHOP.hair ??= 'buzz';
if (WATCH_IDS.includes(SHOP.pick.wrist)) { SHOP.watch = SHOP.pick.wrist; SHOP.pick.wrist = null; }   // (a watch bought before v58 becomes your watch's style)
const wornWatch = () => WATCH_IDS.includes(SHOP.watch) && unlocked(AV.ACCESSORIES[SHOP.watch].price) ? SHOP.watch : 'digitalwatch';
let brawlLook = false;   // in a street brawl: shirtless, hands wrapped
const wornGlove = () => brawlLook ? 'wraps' : SHOP.glove && AV.GLOVES[SHOP.glove] && !AV.GLOVES[SHOP.glove].exclusive && unlocked(AV.GLOVES[SHOP.glove].price) ? SHOP.glove : null;
const wornGloveColor = () => brawlLook ? 0 : SHOP.gloveColor ?? 0;
const OUTFIT_IDS = [null, ...Object.keys(AV.OUTFITS)];
const wornOutfit = () => brawlLook ? 'brawler' : SHOP.outfit && AV.OUTFITS[SHOP.outfit] && unlocked(AV.OUTFITS[SHOP.outfit].price) ? SHOP.outfit : null;
const wornItems = () => [wornWatch(), ...AV.SLOTS.map(sl => SHOP.pick[sl]).filter(id => id && AV.ACCESSORIES[id] && !WATCH_IDS.includes(id) && unlocked(AV.ACCESSORIES[id].price))];
SHOP.items = wornItems();
// Your hands: avatar.js's rigged ones, in the gloves you picked in the shop.
function playerHand(h) {
  const g = AV.buildHand(h.side, { glove: wornGlove(), gloveColor: wornGloveColor(), forearm: fullBodyOn() });
  h.skin = g.userData.skin; h.skinStained = false;
  return g;
}
function makeHand(ctrl) {
  return { ctrl, pos: new V3(), prevPos: new V3(), vel: new V3(), quat: new THREE.Quaternion(), held: null, trigger: false,
    skin: skinMat.clone(), bloody: 0, wasTrigger: false, src: null, active: false, punchCd: 0, tip: new V3(), prevTip: new V3(), hasTip: false, btn: [false, false], snapped: false, holdDist: 0.9 };
}
// Blood on you: splashes (bodyBlood) and stains that soak in and spread (a Soak for each part).
const bodyBlood = new BodyBlood(), bodyStains = new Map();   // part -> Soak
function stainHand(h) {
  h.stain ??= new Soak(h.glove, -1, 1);
  h.stain.mesh = h.glove; h.stain.mats.length = 0;
  const mats = new Set(), cuff = cuffMat.clone();
  h.glove.traverse(o => { if (!o.isMesh || o.userData.spat) return; if (o.material === cuffMat) o.material = cuff; if (o.material !== nailMat) mats.add(o.material); });
  // the skin outlives the hand and is already wired up
  for (const m of mats) if (m !== h.skin || !h.skinStained) h.stain.attach(m, m === h.skin ? 1 : 0);
  if (mats.has(h.skin)) h.skinStained = true;
}
const vrHands = [0, 1].map(i => {
  const c = renderer.xr.getController(i); rig.add(c);
  const h = makeHand(c);
  h.side = i ? 'right' : 'left';
  h.glove = playerHand(h); h.glove.visible = false; scene.add(h.glove);
  h.ray = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  h.ray.position.z = -0.65; h.ray.visible = false; c.add(h.ray);   // (hidden until it points at a menu)
  c.addEventListener('connected', e => {
    h.src = e.data;
    // controller index doesn't say which hand it is -- rebuild to match
    h.side = e.data.handedness === 'left' ? 'left' : 'right';
    bodyBlood.clear(h.glove);
    scene.remove(h.glove); h.glove.userData.dispose?.(); h.glove = playerHand(h); scene.add(h.glove);
    stainHand(h); dressMe();
  });
  c.addEventListener('disconnected', () => { h.src = null; h.trigger = false; drop(h); });
  c.addEventListener('selectstart', () => { if (REPLAY.key('trigger')) return; h.trigger = true; });
  c.addEventListener('selectend', () => { h.trigger = false; });
  c.addEventListener('squeezestart', () => { if (!REPLAY.key('grip')) grab(h); });
  c.addEventListener('squeezeend', () => drop(h));
  return h;
});
const desk = makeHand(null);
desk.jab = 0;
desk.side = 'right';
desk.side = 'right';
desk.glove = playerHand(desk); desk.glove.visible = false; scene.add(desk.glove);
const hands = () => inVR ? vrHands : [desk];

// hands get bloodier the more mess they're involved in; CLEAR ALL washes them
const BLOODY = new THREE.Color(0x7a0505);
function bloody(h, amt) {
  h.bloody = amt < 0 ? 0 : Math.min(1, h.bloody + amt);
  h.skin.color.setHex(0xffffff).lerp(BLOODY, h.bloody * 0.45);   // the splashes and stains do the rest
}
function shopChanged(hands) { SHOP.items = wornItems(); saveShop(); if (hands) applyHands(); else dressMe(); }
const SHOP_ROWS = [
  { label: () => '◀  BACK TO MENU', act: () => { UI.shop = false; } },
  { sel: true, label: () => 'GLOVES:  ' + (SHOP.glove ? AV.GLOVES[SHOP.glove].name + lockNote(AV.GLOVES[SHOP.glove].price) : 'BARE HANDS'),
    act: d => { SHOP.glove = cycle(GLOVE_IDS, SHOP.glove ?? null, d || 1); SHOP.gloveColor = 0; shopChanged(true); } },
  { sel: true, label: () => 'GLOVE COLOUR:  ' + (SHOP.glove ? AV.GLOVES[SHOP.glove].colors[(SHOP.gloveColor ?? 0) % AV.GLOVES[SHOP.glove].colors.length][0].toUpperCase() : '-'),
    act: d => { if (!SHOP.glove) return; const n = AV.GLOVES[SHOP.glove].colors.length; SHOP.gloveColor = ((SHOP.gloveColor ?? 0) + (d || 1) + n) % n; shopChanged(true); } },
  { sel: true, label: () => 'OUTFIT:  ' + (SHOP.outfit && AV.OUTFITS[SHOP.outfit] ? AV.OUTFITS[SHOP.outfit].name + lockNote(AV.OUTFITS[SHOP.outfit].price) : 'T-SHIRT AND JEANS'),
    act: d => { SHOP.outfit = cycle(OUTFIT_IDS, SHOP.outfit ?? null, d || 1); if (SHOP.outfit) AV.warmOutfit?.(SHOP.outfit); shopChanged(true); } },
  { sel: true, label: () => 'HAIR:  ' + (SHOP.hair ?? 'buzz').toUpperCase(), act: d => { SHOP.hair = cycle(AV.HAIR_STYLES, SHOP.hair ?? 'buzz', d || 1); shopChanged(false); } },
  { sel: true, label: () => 'HAIR COLOUR:  ' + (AV.HAIR_COLORS.find(c => c[1] === SHOP.hairColor)?.[0] ?? AV.HAIR_COLORS[0][0]).toUpperCase(),
    act: d => { const i = Math.max(0, AV.HAIR_COLORS.findIndex(c => c[1] === SHOP.hairColor)); SHOP.hairColor = AV.HAIR_COLORS[(i + (d || 1) + AV.HAIR_COLORS.length) % AV.HAIR_COLORS.length][1]; shopChanged(false); } },
  { sel: true, label: () => 'WATCH (YOUR HEALTH):  ' + AV.ACCESSORIES[SHOP.watch ?? 'digitalwatch'].name + lockNote(AV.ACCESSORIES[SHOP.watch ?? 'digitalwatch'].price),
    act: d => { SHOP.watch = cycle(WATCH_IDS, SHOP.watch ?? 'digitalwatch', d || 1); shopChanged(false); } },
  ...AV.SLOTS.map(sl => ({ sel: true, label: () => SLOT_NAME[sl] + ':  ' + (SHOP.pick[sl] ? AV.ACCESSORIES[SHOP.pick[sl]].name + lockNote(AV.ACCESSORIES[SHOP.pick[sl]].price) : 'NONE'),
    act: d => { SHOP.pick[sl] = cycle(slotItems(sl), SHOP.pick[sl] ?? null, d || 1); shopChanged(false); } })),
  { label: () => 'FULL BODY:  ' + (SHOP.body !== false ? 'ON' : 'OFF'), act: () => { SHOP.body = SHOP.body === false; saveShop(); applyHands(); } },
];
// rebuild every hand in the equipped gloves and things
function applyHands() {
  for (const h of [...vrHands, desk]) {
    const vis = h.glove.visible;
    bodyBlood.clear(h.glove); scene.remove(h.glove); h.glove.userData.dispose?.();
    h.glove = playerHand(h);
    h.glove.visible = vis; scene.add(h.glove);
    stainHand(h);
  }
  avatar.setGlove?.(wornGlove(), wornGloveColor());
  avatar.setOutfit?.(wornOutfit());
  dressMe();
}
// what you're wearing: your head (hair), and the accessories on your head, neck, wrists and fingers
let undressMe = null, headKey = '';
const myLook = () => ({ glove: wornGlove(), gloveColor: wornGloveColor(), outfit: wornOutfit(), hair: SHOP.hair ?? 'buzz', hairColor: SHOP.hairColor ?? null, items: [...(SHOP.items ?? [])] });
function dressMe() {
  undressMe?.(); undressMe = null;
  const key = (SHOP.hair ?? 'buzz') + '|' + (SHOP.hairColor ?? '');
  if (key !== headKey) {
    headKey = key; scene.remove(selfHead); selfHead.userData.dispose?.();
    selfHead = AV.buildHead({ hair: SHOP.hair ?? 'buzz', hairColor: SHOP.hairColor ?? undefined }); scene.add(selfHead);
  }
  const hand = side => (inVR ? vrHands.find(h => h.side === side) : desk.side === side ? desk : null)?.glove ?? null;
  undressMe = AV.dressPlayer({ head: selfHead.userData.accFrame, body: avatar, left: hand('left'), right: hand('right') }, SHOP.items ?? []);
  watchFace();
  mirrorOnly(selfHead);
  net.look = myLook();
  if (net.on) send({ t: 'look', look: net.look });
}

const avatar = AV.makeBody({ glove: wornGlove(), gloveColor: SHOP.gloveColor ?? 0 }); scene.add(avatar.g);
// its stains: every part gets its own material, so each can be stained on its own
function stainPart(mesh, also, down, kind) {
  const k = new Soak({ material: null }, down, kind), mat = (mesh.material ?? also[0].material).clone();
  k.mesh = mesh; k.metres = true; k.attach(mat, kind);
  for (const m of mesh.material ? [mesh, ...also] : also) { m.material = mat; bodyStains.set(m, k); }
}
stainPart(avatar.hips, [], -1, 0);
avatar.arms.forEach(([upper, fore]) => { stainPart(upper, [], 1, 0); stainPart(fore, [], 1, 0); });
for (const leg of avatar.legs) for (const m of leg) stainPart(m, [], 1, 0);
stainPart(avatar.torso, avatar.torso.children.filter(c => c.isMesh), -1, 0);
dressMe();
const av = { a: new V3(), b: new V3(), c: new V3(), e: new V3(), f: new V3(), r: new V3(), u: new V3(0, 1, 0) };
function placeLimb(m, a, b) {
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.scale.set(1, Math.max(0.01, a.distanceTo(b)), 1);
  m.quaternion.setFromUnitVectors(UP, tv2.subVectors(b, a).normalize());
}
// elbow / knee for a two-part limb from root S to end H, bending toward `bend`
function joint(S, H, L1, L2, bend, out) {
  const d = Math.min(L1 + L2 - 0.001, Math.max(0.01, S.distanceTo(H)));
  tv3.subVectors(H, S).normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  tv2.copy(bend).addScaledVector(tv3, -bend.dot(tv3)).normalize();
  return out.copy(S).addScaledVector(tv3, a).addScaledVector(tv2, hh);
}
function updateAvatar() {
  const on = started && fullBodyOn() && !freecam;
  avatar.g.visible = on;
  avatar.inj = injuries.limb;
  if (!on) return;
  poseBody(avatar, headPos(), bodyYaw(), side => inVR ? vrHands.find(h => h.active && (h.side === 'left') === (side < 0)) : ((side > 0) === (desk.side !== 'left') ? desk : null), P.y, P.onGround);
}
// Lay a body out under a head, arms reaching to the hands. hand(side) gives the
// hand for that side (-1 left, 1 right) as { glove, side }, or null to hang the arm.
const poseBody = AV.poseBody;

// ------------------------------------------------------------ blood landing on you
// Every flying drop is checked against you (a hand, the blade in it and, with the
// full body on, your arms, trunk and legs). Where it lands it leaves a splash,
// and it soaks in: enough of it and you're drenched. CLEAR ALL washes it off.
const skinCaps = [], SKIN_MAX = 20, bloodRay = new THREE.Raycaster(), brO = new V3(), brD = new V3(), brN = new V3(), brL = new V3(), brNM = new THREE.Matrix3();
const brMin = new V3(), brMax = new V3();
let skinN = 0, landed = 0;
function skinCap(a, b, r, root, hand = null) {
  const c = skinCaps[skinN] ??= { a: new V3(), b: new V3(), r: 0, root: null, hand: null };
  c.a.copy(a); c.b.copy(b); c.r = r; c.root = root; c.hand = hand;
  brMin.min(brL.copy(a).min(b).subScalar(r)); brMax.max(brL.copy(a).max(b).addScalar(r));
  if (skinN < SKIN_MAX - 1) skinN++;
}
const limbEnds = (m, out1, out2) => { m.updateWorldMatrix(true, false); out1.set(0, -0.5, 0).applyMatrix4(m.matrixWorld); out2.set(0, 0.5, 0).applyMatrix4(m.matrixWorld); };
// once a frame: where all of you is
function updateSkin(dt) {
  skinN = 0; landed = 0; brMin.setScalar(1e9); brMax.setScalar(-1e9);
  if (!started || freecam) return;
  for (const h of hands()) {
    if (!h.glove.visible) continue;
    h.glove.updateMatrixWorld(true);
    brO.set(0, -0.03, 0.12).applyMatrix4(h.glove.matrixWorld); brD.set(0, -0.03, 0).applyMatrix4(h.glove.matrixWorld);
    skinCap(brO, brD, 0.065, h.glove, h);
    h.elbow = avatar.g.visible ? avatar.elbows[h.side === 'left' ? 0 : 1] : null;   // [body2] (which way the arm runs: muscle.js keeps heads out of it)
    // the bare forearm is part of the hand now: wrist to elbow
    if (avatar.g.visible && h.glove.userData.wristPoint) { brO.copy(h.glove.userData.wristPoint).applyMatrix4(h.glove.matrixWorld); skinCap(brO, avatar.elbows[h.side === 'left' ? 0 : 1], 0.042, h.glove, h); }
    const t = h.held?.type === 'tool' ? h.held.tool : null;
    if (t?.def.melee) skinCap(t.a.pos, t.b.pos, 0.035, t.mesh);
    // hands that have had enough of it drip
    if (h.drip > 0) {
      h.drip -= dt;
      if (Math.random() < dt * 5 * Math.min(1, h.drip / 6) * Math.min(1, gore.blood)) { brO.copy(brD); gore.drop(brO.x + (Math.random() - 0.5) * 0.05, brO.y - 0.11, brO.z + (Math.random() - 0.5) * 0.05, h.vel.x * 0.4, Math.min(0, h.vel.y * 0.4), h.vel.z * 0.4, 0.005 + Math.random() * 0.006); }
    }
  }
  if (avatar.g.visible) {
    for (let i = 0; i < 2; i++) for (const [m, r] of [[avatar.arms[i][0], 0.055], [avatar.arms[i][1], 0.045], [avatar.legs[i][0], 0.07], [avatar.legs[i][1], 0.06]]) { limbEnds(m, brO, brD); skinCap(brO, brD, r, m); }
    brO.copy(avatar.torso.position).addScaledVector(UP, -0.14); brD.copy(avatar.torso.position).addScaledVector(UP, 0.17);
    skinCap(brO, brD, 0.19, avatar.torso);
    skinCap(avatar.hips.position, avatar.hips.position, 0.16, avatar.hips);
    for (const f of avatar.feet) { brO.set(0, 0, -0.11).applyQuaternion(f.quaternion).add(f.position); brD.set(0, 0, 0.11).applyQuaternion(f.quaternion).add(f.position); skinCap(brO, brD, 0.06, f); }
  }
  const now = performance.now() / 1000;
  for (const k of new Set(bodyStains.values())) k.update(now);
  for (const h of [...vrHands, desk]) h.stain?.update(now);
}
gore.onPlayer = (x, y, z, vx, vy, vz, size, h) => {
  if (!skinN || landed >= 5 || x < brMin.x || x > brMax.x || y < brMin.y || y > brMax.y || z < brMin.z || z > brMax.z) return false;
  brO.set(x, y, z); brD.set(vx, vy, vz).multiplyScalar(-h).add(brO);   // where it was a moment ago
  for (let i = 0; i < skinN; i++) {
    const c = skinCaps[i];
    if (segSeg(brD, brO, c.a, c.b) > c.r * c.r) continue;
    const v = Math.hypot(vx, vy, vz);
    if (v < 0.05) continue;
    brN.set(vx / v, vy / v, vz / v);
    bloodRay.set(brL.copy(brO).addScaledVector(brN, -0.12), brN); bloodRay.far = 0.12 + Math.max(0.02, v * h);
    const hit = bloodRay.intersectObject(c.root, true).find(q => q.face && q.object.visible && !q.object.userData.spat && !q.object.material.transparent);
    if (!hit) continue;
    landed++;
    splashPlayer(hit, brN, size, c.hand);
    return true;
  }
  return false;
};
function splashPlayer(hit, dir, size, hand) {
  const m = hit.object, n = hit.face.normal.clone().applyNormalMatrix(brNM.getNormalMatrix(m.matrixWorld)).normalize();
  // (a splat is wrapped on the mesh's rest shape and doesn't bend with bones, so on a skinned hand it
  // floats off the fingers when they curl: there the soak-in stain, which does bend, is the blood)
  if (!m.isSkinnedMesh) bodyBlood.add(m, hit.point, n, dir, Math.min(0.075, 0.014 + size * (1.6 + Math.random() * 2.6)));
  else if (hand) bloody(hand, 0.01);
  const soak = hand ? hand.stain : bodyStains.get(m);
  if (soak) {
    const arm = !!hand || avatar.arms.some(a => a.includes(soak.mesh));
    soak.mesh.updateWorldMatrix(true, false);
    const p = soak.mesh.worldToLocal(brL.copy(hit.point));
    if (soak.metres) p.multiply(soak.mesh.getWorldScale(brO));
    soak.wet(p.x, p.y, p.z, 0.012 + size * 1.5, performance.now() / 1000, arm ? 0.09 : 0.13);
  }
  if (hand) { hand.drip = Math.min(8, (hand.drip ?? 0) + 0.5); bloody(hand, 0.012); }
}
// Close work gets on you: blood flies back off the wound at whoever made it.
function backSpatter(at, h, n = 8) {
  const target = brL.copy(h?.pos ?? headPos());
  gore.jet(at, target.sub(at).normalize().clone(), n, 2.6, 0.35);
  if (avatar.g.visible) gore.jet(at, brL.copy(avatar.torso.position).sub(at).normalize().clone(), n * 0.8, 3.4, 0.3);
}
function washPlayer() {
  bodyBlood.clear();
  for (const k of bodyStains.values()) k.clear();
  for (const h of [...vrHands, desk]) { h.stain?.clear(); h.drip = 0; }
}

// ------------------------------------------------------------ other players (multiplayer)
// Each one is a full body under a head with a face: their shirt colour, their
// name floating overhead, a mouth that opens with their voice, and whatever
// they're holding. Poses arrive about 20 times a second and are smoothed.
const remotes = new Map();
const FACE_SKIN = 0xdcb58f, FACE_HAIR = 0x2a1b10;
function nameTag(name, hex) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 64px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(500, g.measureText(name).width + 60);
  g.fillStyle = 'rgba(16,20,26,.78)'; g.beginPath(); g.roundRect(256 - w / 2, 14, w, 100, 24); g.fill();
  g.fillStyle = '#' + hex.toString(16).padStart(6, '0'); g.fillRect(256 - w / 2 + 18, 98, w - 36, 8);
  g.fillStyle = '#fff'; g.fillText(name, 256, 60, 470);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set(0.56, 0.14, 1);
  return s;
}
function makeMouth() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), new THREE.MeshBasicMaterial({ color: 0x2a0d0a }));
  m.position.set(0, -0.06, 0.1); m.visible = false;   // over the drawn mouth on the face
  return m;
}
function setMouth(m, level) {
  m.visible = level > 0.04;
  m.scale.set(1.15 - level * 0.2, 0.25 + level * 1.5, 0.45);
}
function addRemote(info) {
  if (remotes.has(info.id)) return;
  const hex = SHIRTS[info.color % SHIRTS.length], look = info.look ?? {};
  const body = AV.makeBody({ shirt: hex, glove: look.glove ?? null, gloveColor: look.gloveColor ?? 0, outfit: look.outfit === 'brawler' || AV.OUTFITS[look.outfit] ? look.outfit : undefined }); scene.add(body.g);
  const head = AV.buildHead({ hair: look.hair ?? 'buzz', hairColor: look.hairColor ?? undefined });
  const tag = nameTag(info.name, hex);
  const hands = ['left', 'right'].map(side => ({ side, glove: AV.buildHand(side, { glove: look.glove ?? null, gloveColor: look.gloveColor ?? 0 }), on: false, kind: '', tool: null }));
  scene.add(head, tag);
  for (const h of hands) { h.glove.visible = false; scene.add(h.glove); }
  const undress = AV.dressPlayer({ head: head.userData.accFrame, body, left: hands[0].glove, right: hands[1].glove }, look.items ?? []);
  remotes.set(info.id, { info, body, head, tag, hands, undress, have: false, dead: false, hitCd: 0, y: 0, grounded: true, eye: new V3(), look: new THREE.Quaternion() });
}
// someone changed what they're wearing: dress them again
net.onLook = p => { if (!remotes.has(p.id)) return; removeRemote(p.id); addRemote(p); };
function removeRemote(id) {
  const rp = remotes.get(id);
  if (!rp) return;
  rp.undress?.();
  for (const h of rp.hands) { if (h.tool) scene.remove(h.tool); scene.remove(h.glove); h.glove.userData.dispose?.(); }
  scene.remove(rp.body.g); rp.body.dispose?.(); scene.remove(rp.head); rp.head.userData.dispose?.(); scene.remove(rp.tag); rp.tag.material.map.dispose();
  remotes.delete(id);
}
// what we send: head, both hands, whatever they hold, and how we're doing
const r3 = x => Math.round(x * 1000) / 1000;
const poseQ = new THREE.Quaternion(), poseV = new V3();
function handPose(h) {
  if (!h || !h.active || !h.glove.visible) return 0;
  const g = h.glove, t = h.held?.type === 'tool' ? h.held.tool : null;
  const out = [r3(g.position.x), r3(g.position.y), r3(g.position.z), r3(g.quaternion.x), r3(g.quaternion.y), r3(g.quaternion.z), r3(g.quaternion.w), h.held ? 0.9 : h.trigger ? 0.6 : 0.15];
  if (t) {
    t.mesh.getWorldPosition(poseV); t.mesh.getWorldQuaternion(poseQ);
    out.push(t.kind, r3(poseV.x), r3(poseV.y), r3(poseV.z), r3(poseQ.x), r3(poseQ.y), r3(poseQ.z), r3(poseQ.w));
  }
  return out;
}
function myPose() {
  const head = headPos(); camera.getWorldQuaternion(poseQ);
  const L = inVR ? vrHands.find(h => h.side === 'left') : desk.side === 'left' ? desk : null, R = inVR ? vrHands.find(h => h.side === 'right') : desk.side === 'left' ? null : desk;
  return { h: [r3(head.x), r3(head.y), r3(head.z), r3(poseQ.x), r3(poseQ.y), r3(poseQ.z), r3(poseQ.w)], y: r3(P.y), g: P.onGround ? 1 : 0,
    d: P.dead || freecam ? 1 : 0, i: injuries.code, b: LIMBS.reduce((c, l, n) => c | (injuries.limb[l].bleed > 0 && !heldByMe(l) ? 1 << n : 0), P.leak > 0 ? 16 : 0), L: handPose(L), R: handPose(R) };
}
const rq = new THREE.Quaternion(), rv = new V3(), rFwd = new V3();
function updateRemotes(dt) {
  const k = 1 - Math.exp(-dt * 14);
  for (const rp of remotes.values()) {
    rp.hitCd -= dt;
    const p = rp.info.pose ?? null;
    const show = !!p && !p.d;
    rp.body.g.visible = rp.head.visible = rp.tag.visible = show;
    for (const h of rp.hands) { h.glove.visible = show && h.on; if (h.tool) h.tool.visible = h.glove.visible; }
    rp.dead = !!p?.d;
    if (!show) { rp.have = false; continue; }
    const snap = !rp.have; rp.have = true;
    const kk = snap ? 1 : k;
    // p.h is their eyes; the head's centre sits a little below and behind them (as in the mirror)
    rp.eye.lerp(rv.fromArray(p.h, 0), kk);
    rp.look.slerp(rq.fromArray(p.h, 3), kk);
    rp.head.position.set(0, -0.11, 0.085).applyQuaternion(rp.look).add(rp.eye);
    rp.head.quaternion.copy(rp.look);
    rp.y += (p.y - rp.y) * kk; rp.grounded = !!p.g;
    rp.head.userData.mouthOpen?.(rp.info.level ?? 0);
    rp.tag.position.copy(rp.head.position).y += 0.27;
    [p.L, p.R].forEach((hp, i) => {
      const h = rp.hands[i];
      h.on = !!hp;
      if (!hp) { h.glove.visible = false; return; }
      h.glove.visible = true;
      const fresh = snap || !h.was;
      h.glove.position.lerp(rv.fromArray(hp, 0), fresh ? 1 : k);
      h.glove.quaternion.slerp(rq.fromArray(hp, 3), fresh ? 1 : k);
      h.glove.userData.pose(hp[7], hp[7], 0.3);
      const kind = hp.length > 8 ? hp[8] : '';
      if (kind !== h.kind) {
        if (h.tool) { scene.remove(h.tool); h.tool = null; }
        h.kind = kind;
        if (GUNS[kind]) { h.tool = buildToolMesh(kind); scene.add(h.tool); }
      }
      if (h.tool) {
        h.tool.position.lerp(rv.fromArray(hp, 9), fresh ? 1 : k);
        h.tool.quaternion.slerp(rq.fromArray(hp, 12), fresh ? 1 : k);
        h.tool.visible = true;
      }
    });
    for (const h of rp.hands) h.was = h.on;
    // the body hangs under the head, facing where they look
    rp.body.inj = Injuries.read(p.i);
    rFwd.set(0, 0, -1).applyQuaternion(rq.fromArray(p.h, 3));
    poseBody(rp.body, rp.eye, Math.atan2(-rFwd.x, -rFwd.z), side => rp.hands[side < 0 ? 0 : 1].on ? rp.hands[side < 0 ? 0 : 1] : null, rp.y, rp.grounded);
    rp.body.g.visible = true;
    rp.body.neckFrame.updateWorldMatrix(true, false); rp.head.userData.setNeckBase?.(rp.body.neckFrame.getWorldPosition(rv), rp.body.neckFrame.getWorldQuaternion(neckQ));
    const bleeding = Number.isInteger(p.b) ? p.b & 31 : 0;
    if (bleeding && Dummy.gore.wounds) {
      const beat = Math.max(0, Math.sin(performance.now() / 1000 * 10)); rFwd.y = 0.3; rFwd.normalize();
      for (let n = 0; n < 5; n++) if (bleeding >> n & 1) {
        if (n < 4) limbPoint(rp.body, LIMBS[n], rv); else rv.copy(rp.body.torso.position).addScaledVector(rFwd, 0.1);
        gore.jet(rv, rFwd, (20 + 130 * beat) * dt, 0.8 + 2 * beat, 0.2);
      }
    }
  }
}
// where a ray (a..b) first meets another player: head, body, or legs
const rpA = new V3(), rpB = new V3();
function rayPlayer(rp, a, b) {
  if (!rp.have || rp.dead) return null;
  let best = null;
  const tryCap = (p, q, r, part) => { const d2 = segSeg(a, b, p, q); if (d2 < r * r && (!best || segSeg.s < best.s)) best = { s: segSeg.s, part }; };
  tryCap(rp.head.position, rp.head.position, 0.13, 'head');
  tryCap(rp.body.neckBase, rp.body.hips.position, 0.2, 'body');
  tryCap(rp.body.hips.position, rpA.copy(rp.body.hips.position).setY(rp.y + 0.1), 0.15, 'legs');
  const limb = limbNear(rp, a, b, 0.012);
  if (limb && (!best || limb.s < best.s || best.part === 'legs')) best = { s: best?.part === 'legs' ? Math.min(best.s, limb.s) : limb.s, part: 'limb', limb: limb.limb };
  return best;
}
// The arm or leg of another player a line passes through, if any.
const lnA = new V3(), lnB = new V3();
function limbNear(rp, a, b, room = 0.03) {
  if (!rp.have || rp.dead) return null;
  let best = null;
  rp.body.arms.forEach((pair, i) => {
    const limb = (i ? 'r' : 'l') + 'a';
    if (rp.body.inj?.[limb].off) return;
    pair.forEach((m, k) => { limbEnds(m, lnA, lnB); const r = (k ? 0.036 : 0.048) + room, d = segSeg(a, b, lnA, lnB); if (d < r * r && (!best || segSeg.s < best.s)) best = { limb, s: segSeg.s, t: segSeg.t }; });
  });
  if (!best) rp.body.legs.forEach((pair, i) => pair.forEach((m, k) => {
    limbEnds(m, lnA, lnB); const r = (k ? 0.052 : 0.066) + room, d = segSeg(a, b, lnA, lnB);
    if (d < r * r && (!best || segSeg.s < best.s)) best = { limb: (i ? 'r' : 'l') + 'l', s: segSeg.s, t: segSeg.t };
  }));
  return best;
}
// how close a point is to a player, and to which part
function nearPlayer(rp, p) {
  if (!rp.have || rp.dead) return null;
  const dh = p.distanceTo(rp.head.position);
  if (dh < 0.17) return 'head';
  if (segSeg(p, p, rp.body.neckBase, rp.body.hips.position) < 0.24 * 0.24) return 'body';
  return null;
}
// friendly fire: tell them how much it hurt (and which way to throw them)
// On an arm or leg, force is how much pressure that puts it under (see injury.js).
function hurtPlayer(rp, n, knock = null, limb = null, force = 0, kind = 'blunt') {
  if (!net.on || rp.dead || (n <= 0 && !(limb && force > 0))) return;
  const m = { t: 'dmg', to: rp.info.id, n: Math.round(n * 10) / 10, by: net.name, k: knock ? [r3(knock.x), r3(knock.y), r3(knock.z)] : 0 };
  if (limb) { m.l = limb; m.f = Math.round(force); m.c = kind; }
  send(m);
}

function pulse(h, intensity, ms) { h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(intensity, ms); }
COOL.init({ head: () => headPos(), hands: () => hands(), shotAt: () => SHOT.t, playing: () => started && !paused && !P.dead && !front?.active, on: () => S.freeze !== false, online: () => net.on, thump: k => sfx.thump?.(k), pulse: (i, ms) => pulseAll(i, ms),
  scene, camera, eyes: EYES_ONLY, dummies: () => dummies, vr: () => inVR, hp: () => P.hp, slow: () => S.slowmo, setSlow: on => { S.slowmo = on; world.setScale(on ? 0.2 : 1); drawPanel(); }, metered: () => SV.on || BR.on,
  styleOn: () => S.style !== false && S.map !== 'tutorial', mood: v => { if (score.on) score.feel('shot', v); },
  rocked: (d, t) => MOVES.open(d, t), landed: (m, d, a) => {   // [v71] moves.js: a round at arm's length into somebody who's open, or a blow to the arm with the gun
    if (m === 'hit' && a[4]?.bullet) { if (d.open > 0 && d.p.chest.pos.distanceTo(headPos()) < 1.7) MOVES.blow(d, 'gun', null, a[3], a[2], 9); }
    else if (a[0] && a[0].name) MOVES.armHit(d, a[0], m === 'beat' ? (a[3] ?? 0) / 4 : a[1] ?? 0, m === 'beat' ? a[2] : a[2] ?? UP);
  },
  say: (d, ev) => Dummy.say(d, ev), spray: (at, dir) => gore.spray(at, dir, 12, 5, 0.4),
  soften: k => sfx.soften?.(k, 'focus'), sees: (a, b) => losClear(a, b), viewH: () => renderer.xr.isPresenting ? (renderer.xr.getCamera().cameras[0]?.viewport?.w ?? 1800) : renderer.domElement.height });   // [v71]
// [v71] somebody's heart started again: only if what's left of them could live
function revive(d) {
  if (d.alive || d.gone || d.headGone || d.split || d.neckSnapped || d.heartOut || d.skeleton || d.cleaved || d.bone.head.severed || d.vit.gone.has('heart') || d.vit.gone.has('brain') || d.burnT > 3) return false;
  d.alive = true; d.state = 'down'; d.downT = 2.2; d.outT = 0; d.hp = Math.max(40, d.maxHp * 0.6); d.stun = 1; d.tooHurt = false; d.twT = d.twAll = 0; d.bleeding = 0; d.bleedOut = null; d.fireT = 0; d.choked = false; d.chokeT = 0; d.tased = 0; d.gaveUp = false; d.sawT = 0;
  const v = d.vit; v.blood = Math.max(v.blood, 0.8); v.air = 1; v.heartT = -1; v.pain = 0.7; v.ache = Math.min(v.ache, 0.3); v.agony = 2.5; v.leaks.length = Math.min(v.leaks.length, 2); if (d.al) d.al.dead = false; if (d.mus) { d.mus.daze = 0.4; d.mus.limpT = 0; } if (d.folk) { d.folk.state = 'calm'; d.folk.fear = 0.6; }
  return true;
}
MACH.init({ boss: d => BOSS.train(d), dt: () => world.dt, sfx, gore, get P() { return P; }, head: () => headPos(), hands: () => hands(), dummies: () => dummies, tools: () => tools, items: () => items, halo: () => haloTexture(), segSeg, pins: () => TOYS.pins, pin: (d, p, at, o) => TOYS.pin(d, p, at, o), unpin: p => TOYS.unpin(p),
  pulse: (h, i, ms) => h ? pulse(h, i, ms) : pulseAll(i, ms), credit: (d, ms) => COOL.credit(d, ms), trick: (...a) => COOL.trick(...a), freeze: (t, k, d) => COOL.freeze(t, k, d), wake: d => folkSleep(d, false), say: (d, ev) => Dummy.say(d, ev), topple: (d, x, z) => MU.topple(d, x, z), strike: (d, b, at, dir, v) => MU.strike(d, b, at, dir, v, 'body'),
  letGo: d => { for (const h of hands()) if (h.held?.p?.body === d) { const g = h.held.grip; if (g) MU.release(h, g, new V3()); h.held = null; h.wind = 0; } }, vanish: d => { releaseBody(d); disposeDummy(d); d.gone = true; const i = dummies.indexOf(d); if (i >= 0) dummies.splice(i, 1); }, zap: at => sfx.railZap(at),
  splash: (at, n) => backSpatter(at, hands()[0], n), hurtMe: n => { if (!S.god) damagePlayer(n); }, cutMe: (h, n) => { if (!S.god) hurtLimb(handLimb(h), n, 'cut'); }, makeTool: (k, x, y, z) => makeTool(k, x, y, z) });
TOYS.init({ scene, world, gore, sfx, get P() { return P; }, head: () => headPos(), hands: () => hands(), dummies: () => dummies, tools: () => tools, items: () => items, barrels: () => barrels, half: () => HALF, dt: () => world.dt, hitscan: (o, d) => hitscan(o, d),
  ceil: () => CEIL < 30 ? CEIL : 0, floor: p => { let f = 0; for (const b of world.boxesNear(p.x, p.z)) if (!b.walk && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y + 0.1 && b.max.y > f) f = b.max.y; return f; },
  facing: () => new V3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())), grabbed: p => MU.gripped(p) || hands().some(h => h.held?.p === p), pulse: (h, i, ms) => h ? pulse(h, i, ms) : pulseAll(i, ms), note: (t, s) => note(t, s),
  fired: (o, d) => { score.event('shot'); folkAlarm(headPos(), 0.6, 20); SHOT.t = performance.now(); SHOT.o.copy(o); SHOT.d.copy(d); }, explode: b => explode(b), boom: p => { const g = spawnGrenade(p.x, p.y, p.z, true); g.fuse = 0.01; }, removeTool: t => removeTool(t), hurtMe: n => { if (!S.god) damagePlayer(n); },
  credit: (d, ms) => COOL.credit(d, ms), trick: (...a) => COOL.trick(...a), open: (d, t) => MOVES.open(d, t), threw: (d, v) => MOVES.threwBody(d, v), threwTool: (t, v) => MOVES.threwTool(t, v), wake: d => folkSleep(d, false), say: (d, ev) => Dummy.say(d, ev),
  revive: d => revive(d), topple: (d, x, z) => MU.topple(d, x, z), launch: (d, v, spin, at) => MU.launch(d, v, spin, at), strike: (d, b, at, dir, v) => MU.strike(d, b, at, dir, v, 'body') });
MOVES.init({ head: () => headPos(), hands: () => hands(), dummies: () => dummies, online: () => net.on, dt: () => world.dt, credit: d => COOL.credit(d), trick: (...a) => COOL.trick(...a), freeze: (t, k, d) => COOL.freeze(t, k, d),
  pulse: (i, ms) => pulseAll(i, ms), pulseH: (h, i, ms) => pulse(h, i, ms), spray: (at, dir) => gore.spray(at, dir, 26, 5, 0.6), sparks: at => gore.sparks(at, 14), clang: at => sfx.impact('metal', at, 1), bash: at => sfx.bash(at), thud: at => sfx.thud(at), stabSound: at => sfx.stab(at),
  strike: (d, b, at, dir, v) => MU.strike(d, b, at, dir, v, 'bat'), topple: (d, x, z) => MU.topple(d, x, z), wake: d => folkSleep(d, false), dropWeapon: d => dropWeapon(d), setTool: (t, p, q) => setTool(t, p, q),
  stickIn: (t, d, mesh) => { qInv.copy(mesh.quaternion).invert(); t.stuck = { d, mesh, lp: t.mesh.position.clone().sub(mesh.position).applyQuaternion(qInv), lq: qInv.clone().multiply(t.mesh.quaternion) }; } });
// [v71] put you somewhere, facing yaw y
function placeMe(x, z, y) { const f = MAPS[S.map]?.groundAt?.(x, z) ?? 0; P.y = f; P.vx = P.vy = P.vz = 0; P.onGround = true; world._gridOf = null; rig.position.set(x, (inVR ? 0 : S.height) + f, z); if (inVR) { rig.rotation.y = y; rig.updateMatrixWorld(true); const h = headPos(); rig.position.x += x - h.x; rig.position.z += z - h.z; } else { rig.rotation.y = 0; yaw = y; pitch = 0; } }
// [v71] the boss fights: bosses.js
BOSS.init({ scene, camera, eyes: EYES_ONLY, sfx, gore, get P() { return P; }, head: () => headPos(), hands: () => hands(), dummies: () => dummies, tools: () => tools, inVR: () => inVR, now: () => sfx.now(), online: () => net.on,
  playing: () => started && !paused && !front?.active, maps: () => MAPS, map: () => S.map, setMap: k => setMap(k), crowd: () => spawnFolk(), fresh: () => { healMe(); P.dead = false; P.deadT = 0; P.flash = 0; P.hp = 100; }, empty: () => { if (SV.on) endSurvival(); if (BR.on) endBrawl(); clearAll(); }, spawn: (x, z, t) => spawnDummy(x, z, t), fighter: d => makeFighter(d, { boss: true }),
  makeTool: (k, x, y, z) => makeTool(k, x, y, z), removeTool: t => removeTool(t), machines: () => MACH.list(), say: (d, cat, o) => ALIVE.say(d, cat, o), banner: (...a) => banner(...a), note: (t, s) => note(t, s), score: (e, k) => score.event(e, k),
  hit: (d, w, n) => enemyHit(d, w, n), hurt: n => damagePlayer(n), parried: () => MOVES.stats.parried, trick: (...a) => COOL.trick(...a), freeze: (t, k, d) => COOL.freeze(t, k, d), sparks: (at, n) => gore.sparks(at, n), segSeg,
  pulse: (i, ms) => pulseAll(i, ms), pulseH: (h, i, ms) => pulse(h, i, ms), navFree: (x, z) => navFree(x, z), clear: (a, b) => losClear(a, b), groundAt: (x, z) => MAPS[S.map]?.groundAt?.(x, z) ?? 0,
  floorAt: p => { let f = 0; for (const b of world.boxesNear(p.x, p.z)) if (!b.walk && p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && b.max.y <= p.y + 0.3 && b.max.y > f) f = b.max.y; return f; },
  reward: n => { if (S.kills !== Infinity) { S.kills += n; saveKills(); drawPanel(); } },
  place: (x, z, y) => placeMe(x, z, y) });
// [v71] KILL REPLAY: replay.js
let hidEyes = [];
REPLAY.init({ scene, camera, gore, sfx, canvas: renderer.domElement, eyes: EYES_ONLY, ghost: gore.ghost, inVR: () => inVR, online: () => net.on, head: () => headPos(), dummies: () => dummies, note: (t, s) => note(t, s), selfHead: () => selfHead,
  mine: () => [fullBodyOn() ? avatar.g : null, ...(inVR ? vrHands : [desk]).map(h => h.glove)], things: function* () { for (const t of tools) { yield t.mesh; if (t.flash?.visible) yield t.flash; } for (const b of barrels) yield b.mesh; for (const b of balls) yield b.mesh; },
  neck: h => { if (fullBodyOn()) { avatar.neckFrame.updateWorldMatrix(true, false); h.userData.setNeckBase?.(avatar.neckFrame.getWorldPosition(tv2), avatar.neckFrame.getWorldQuaternion(neckQ)); } },
  saveCam: () => { hidEyes = camera.children.filter(c => c.visible); for (const c of hidEyes) c.visible = false; $('hud').hidden = true; camera.layers.enable(MIRROR_ONLY); return { p: rig.position.clone(), r: rig.rotation.y, yaw, pitch }; },
  loadCam: k => { for (const c of hidEyes) c.visible = true; hidEyes = []; $('hud').hidden = inVR; camera.layers.disable(MIRROR_ONLY); if (renderer.xr.isPresenting) for (const c of [renderer.xr.getCamera(), ...renderer.xr.getCamera().cameras]) c.layers.disable(MIRROR_ONLY); rig.position.copy(k.p); rig.rotation.y = k.r; yaw = k.yaw; pitch = k.pitch; if (!inVR) camera.rotation.set(pitch, yaw, 0); rig.updateMatrixWorld(true); teleported = true; for (const h of [...vrHands, desk]) h.trigger = false; },
  aim: (from, to) => { rig.position.subVectors(from, camera.position); rig.rotation.y = 0; const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z; camera.rotation.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), 0); rig.updateMatrixWorld(true); },
  stand: (at, a, r) => { let x = at.x, z = at.z; for (let i = 0; i < 12; i++) { const b = a + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.5; x = at.x + Math.sin(b) * r; z = at.z + Math.cos(b) * r; if (navFree(x, z)) break; } rig.position.y = MAPS[S.map]?.groundAt?.(x, z) ?? P.y; rig.updateMatrixWorld(true); const h = headPos(); rig.rotation.y += Math.atan2(x - at.x, z - at.z) - bodyYaw(); rig.updateMatrixWorld(true); headPos(h); rig.position.x += x - h.x; rig.position.z += z - h.z; rig.updateMatrixWorld(true); },
  ray: (o, d, max) => { let t = max; for (const b of world.boxes) { if (b === TABLE || b.walk) continue; const s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((p, q) => q - p); if (s[1] < 0.13) continue; const q = rayBox(o, d, b); if (q > 0.05 && q < t) t = q; } if (d.y > 0.01 && CEIL < 30) t = Math.min(t, (CEIL - o.y) / d.y); if (d.y < -0.01) t = Math.min(t, (o.y - 0.15) / -d.y); return t; },
  // headset: left stick walks, right stick turns, and up or down on it runs the clip on or back
  stick: dt => { if (!inVR) return 0; let run = 0; for (const h of vrHands) { const gp = h.src?.gamepad; if (!gp) continue; const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0, ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0; if (h.src.handedness === 'left') { if (Math.hypot(ax, ay) > 0.15) { camera.getWorldDirection(tv); tv.y = 0; tv.normalize(); rig.position.x += (tv.x * -ay - tv.z * ax) * 2.2 * dt; rig.position.z += (tv.z * -ay + tv.x * ax) * 2.2 * dt; } } else { if (Math.abs(ax) > 0.6 && !h.snapped) { h.snapped = true; const a = -Math.sign(ax) * Math.PI / 6, p = headPos(); rig.position.sub(p).applyAxisAngle(UP, a).add(p); rig.rotation.y += a; } else if (Math.abs(ax) < 0.3) h.snapped = false; if (Math.abs(ay) > 0.4 && Math.abs(ax) < 0.5) run = -ay; } h.stickWas = !!gp.buttons[3]?.pressed; } rig.updateMatrixWorld(true); return run; },
  quiet: () => { sfx.saw(0, false); sfx.flame(false); sfx.buzz?.(0); }, give: l => l.click(),
  sound: () => { const bus = sfx.bus(); if (!bus) return null; const to = bus.context.createMediaStreamDestination(); bus.connect(to); return { stream: to.stream, off: () => { try { bus.disconnect(to); } catch { /* gone */ } } }; } });
// [v71] contracts: jobs.js (the phone's CONTRACTS app and the main menu)
JOBS.init({ scene, renderer, eyes: EYES_ONLY, sfx, online: () => net.on, inVR: () => inVR, maps: () => MAPS, map: () => S.map, setMap: k => setMap(k), head: () => headPos(), half: () => HALF, dummies: () => dummies, tools: () => tools, god: () => S.god, name: () => mpName,
  empty: () => { if (SV.on) endSurvival(); if (BR.on) endBrawl(); clearAll(); }, fresh: () => { healMe(); P.dead = false; P.deadT = 0; P.flash = 0; P.hp = 100; }, crowd: () => spawnFolk(), toStart: () => placeMe(START.x, START.z, START.yaw), navFree: (x, z) => navFree(x, z), path: (a, b, c, d) => navPath(a, b, c, d), clear: (a, b) => losClear(a, b),
  spawn: (x, z, o) => spawnDummy(x, z, o), folk: (d, role, at, route) => { d.yaw = d.faceYaw = at[2]; d.hold = true; d.folk = { role, home: { x: at[0], z: at[1], yaw: at[2] }, route, ri: route ? 1 % route.length : 0, dir: 1, state: 'calm', fear: 0, aimT: 0, t: Math.random() * 6, say: 0, waveCd: 0, seen: new Set(), src: null, to: null, look: {} }; },
  holster: (d, k) => giveHolster(d, k), provoke: d => folkProvoke(d, d.folk), makeTool: (k, x, y, z) => makeTool(k, x, y, z), removeTool: t => removeTool(t), ahead: (f, s) => { const y = bodyYaw(), h = headPos(); return new V3(h.x - Math.sin(y) * f + Math.cos(y) * s, h.y - 0.7, h.z - Math.cos(y) * f - Math.sin(y) * s); },
  banner: (...a) => banner(...a), note: (t, s) => note(t, s), pulse: (i, ms) => pulseAll(i, ms), changed: () => PH.jobsDirty(), share: m => { if (net.on && m) send({ t: 'fx', k: 'daily', ...m }); } });
// [v72] story mode: story.js
const storyQ = new THREE.Quaternion();
STORY.init({ scene, camera, eyes: EYES_ONLY, sfx, guns: GUNS, online: () => net.on, inVR: () => inVR, maps: () => MAPS, map: () => S.map, setMap: k => setMap(k), head: () => headPos().clone(), hands: () => hands(), dummies: () => dummies, tools: () => tools, dead: () => P.dead,
  dir: v => camera.getWorldDirection(v), quat: () => camera.getWorldQuaternion(storyQ), now: () => sfx.now(), has: id => !!sfx.hasLine?.(id), line: id => sfx.lineFile?.(id, headPos(), 1, false) ?? null, say: (d, cat, o) => ALIVE.say(d, cat, o), boss: BOSS, doors,
  empty: () => { if (SV.on) endSurvival(); if (BR.on) endBrawl(); clearAll(); }, bare, fresh: () => { healMe(); P.dead = false; P.deadT = 0; P.flash = 0; P.hp = 100; }, crowd: () => spawnFolk(), toStart: () => placeMe(START.x, START.z, START.yaw), place: (x, z, y) => placeMe(x, z, y),
  navFree: (x, z) => navFree(x, z), path: (a, b, c, d) => navPath(a, b, c, d), ground: (x, z) => MAPS[S.map]?.groundAt?.(x, z) ?? 0,
  top: (x, z) => { const g = MAPS[S.map]?.groundAt?.(x, z) ?? 0; let f = g; for (const b of world.boxes) if (b !== TABLE && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > f && b.max.y < g + 1.3) f = b.max.y; return f + 0.004; },
  spawn: (x, z, o) => spawnDummy(x, z, o), holster: (d, k) => giveHolster(d, k), makeTool: (k, x, y, z) => makeTool(k, x, y, z), removeTool: t => removeTool(t), ahead: (f, s) => { const y = bodyYaw(), h = headPos(); return new V3(h.x - Math.sin(y) * f + Math.cos(y) * s, h.y - 0.7, h.z - Math.cos(y) * f - Math.sin(y) * s); },
  banner: (...a) => banner(...a), note: (t, s) => note(t, s), pulse: (i, ms) => pulseAll(i, ms), score: (e, k) => score.event(e, k), reward: n => { if (S.kills !== Infinity) { S.kills += n; saveKills(); drawPanel(); } }, next: i => loadStory(i, 0) });
function loadStory(i, cp) {   // (the loading page, from the menu or straight from the end of the last chapter)
  if (!STORY.has(i)) return; if (net.on) { banner('NOT ONLINE', 'The story is for one player', 2.5); return; }
  if (!front.active) { STORY.clear(true); closeMenu(); for (const h of [...vrHands, desk]) drop(h); sfx.buzz?.(0); $('hud').hidden = true; score.stop(1); front.menu(); }
  pendingStory = { i, cp }; const c = STORY.CH[i]; front.load({ key: c.map, name: (i + 1) + '. ' + c.name, thumb: 'maps/' + c.map + '.jpg' });
}
function storyPage() { front.list('STORY: SUBJECT NINE', STORY.rows((i, cp) => loadStory(i, cp)), undefined, STORY.noteLine()); }
function playReplay() { if (!REPLAY.has()) { note(net.on ? 'No replays online' : 'Kill somebody first', 2); return; } if (UI.mesh.visible) closeMenu(); REPLAY.play(); }
function playBoss(k) { if (net.on) { banner('NOT ONLINE', 'Boss fights are for one player for now', 2.5); return; } if (UI.mesh.visible) closeMenu(); BOSS.start(k); }
const BOSS_KEYS = Object.keys(BOSS.DEF);
// [v71] people: alive.js
function sendCops(n) {
  const h = headPos(), out = [], gAt = (x, z) => MAPS[S.map]?.groundAt?.(x, z) ?? 0; let best = null, bd = 4;
  const hid = (x, z) => !losClear(h, tv.set(x, gAt(x, z) + 1.4, z));
  for (const [x, z] of exitSpots()) { const q = Math.hypot(x - h.x, z - h.z); if (q < 5) continue; const v = q + (hid(x, z) ? 8 : 0); if (v > bd) { bd = v; best = [x, z]; } }
  // you're stood in the doorway: they come round some other way, somewhere you can't see that leads to you
  for (let i = 0; !best && i < 60; i++) { const a = Math.random() * 6.283, r = 7 + Math.random() * 9, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 && navFree(x, z) && (i > 40 || hid(x, z)) && navPath(x, z, h.x, h.z)) best = [x, z]; }
  if (!best) return out;
  for (let i = 0; i < n; i++) { const d = spawnDummy(best[0] + (i - (n - 1) / 2) * 0.7, best[1], 'cop'); dressCop(d); out.push(d); }
  return out;
}
let copTex = null;
function dressCop(d) {
  d.cop = true;
  copTex ??= canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ee'; g.font = 'bold 50px Arial Black, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POLICE', w / 2, h / 2 + 2); });
  const mat = new THREE.MeshBasicMaterial({ map: copTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.0625), mat); back.position.set(0, 0.05, -0.128); back.rotation.y = Math.PI;
  const chest = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.0275), mat); chest.position.set(0.075, 0.11, 0.126); d.torsoMesh.add(back, chest);
}
// the ways out of a map: its own list, the street doors, or the way you came in
function exitSpots() { const m = MAPS[S.map]; return m?.exits ?? SHOPS[S.map]?.exits ?? (m?.playerStart ? [[m.playerStart[0], m.playerStart[1]]] : [[START.x, START.z]]); }
ALIVE.init({ scene, quat: q => camera.getWorldQuaternion(q), eyes: EYES_ONLY, head: () => headPos(), dummies: () => dummies, playing: () => started && !paused && !front?.active, online: () => net.on, metered: () => SV.on || BR.on || S.map === 'tutorial',
  hostile: () => S.hostile, copsOn: () => S.cops !== false && !STORY.on() && !/^(prison|manor|hunt|tutorial)$/.test(S.map), map: () => S.map, boozy: () => S.map === 'bar' || S.map === 'club', armed: () => hands().some(h => h.held?.type === 'tool' && !h.held.tool.def.remote && !h.held.tool.def.spawner),
  now: () => sfx.now(), has: id => !!sfx.hasLine?.(id), line: (id, d) => sfx.lineFile?.(id, d.p.chest.pos, d.brain ? 1 : d.female ? d.s / 1.1 : d.s, !!d.female) ?? null,
  sees: (a, b) => losClear(a, b), walls: (a, b) => wallsBetween(a, b), path: (a, b, c, e) => navPath(a, b, c, e), flee: (d, from) => fleeSpot(d, from), exits: exitSpots, provoke: (d, f) => folkProvoke(d, f), note: t => note(t, 3.5), sendCops,
  remove: d => { const i = dummies.indexOf(d); if (i < 0) return; releaseBody(d); disposeDummy(d); dummies.splice(i, 1); } });
function pulseAll(i, ms) { for (const h of vrHands) pulse(h, i, ms); }

const headV = new V3();
function headPos() { return camera.getWorldPosition(headV); }

// distance from point to tool / particle for grabbing
function grab(h) {
  if (front?.active || h.held || h.lost || h.limp) return;
  if (RL.grab(h)) return;   // ammo off your belt (reload.js)
  if (PH.grab(h)) return;   // [v65] your phone, from your right breast pocket
  if (DR.grab(h)) return;   // [club2] a glass, your wallet, a note
  if (!h.ctrl) { const g = MAPS[S.map]?.grabRay?.(h.aimFrom ?? h.pos, tv.copy(NEG_Z).applyQuaternion(h.quat)); if (g) { h.held = { type: 'door', g }; return; } }   // [pelt] a deer's hide, on a flat screen (before the holsters)
  // reach for a holster first
  for (const hs of holsters) {
    if (!hs.tool || (inVR && holsterPos(hs, tv).distanceTo(h.pos) > 0.27)) continue;
    const t = hs.tool;
    hs.tool = null; t.holster = null; t.held = h; h.held = { type: 'tool', tool: t }; h.hasTip = false;
    pulse(h, 0.6, 50); sfx.tick();
    return;
  }
  // the chainsaw's starter cord, with your other hand
  for (const t of tools) if (t.def.saw && !t.def.electric && t.held && t.held !== h && cordHandle(t, tv).distanceTo(h.pos) < 0.1) {
    h.held = { type: 'cord', tool: t, out: 0, counted: false, t0: 0 }; pulse(h, 0.4, 30); sfx.tick(); return;
  }
  // a grenade's pull ring, with your other hand (pull away from it and the pin comes out)
  const ring = nadeRingNear(h);
  if (ring) { h.held = ring; pulse(h, 0.3, 25); return; }
  let best = null, bd = 0.2, inside = null;
  // the loose things lying round the big maps
  const IR = h.ctrl ? 0.13 : 0.09, it = items.nearest(h.pos, IR);   // [v65] a real hand closes round things a little way off
  if (it) { best = { type: 'item', it }; bd = IR; }
  for (const t of tools) {
    if (t.holster) continue;
    const d = Math.sqrt(segSeg(h.pos, h.pos, t.a.pos, t.b.pos));
    if (t.held) {
      // second hand on a long gun someone is already holding: steady it
      if (t.held !== h && (t.def.twoHand || t.def.melee) && !t.support && !t.embed && d < 0.16 && d < bd) { bd = d; best = { type: 'support', tool: t }; }
      continue;
    }
    if (d < bd) { bd = d; best = { type: 'tool', tool: t }; }
  }
  for (const p of world.particles) {
    if (p.pinned || p.gone || !(p.grab || p.body instanceof Dummy)) continue;
    if (MU.BODY2.on && p.body instanceof Dummy && !LOOSE.has(p.name)) continue;   // [body2]
    const d = p.pos.distanceTo(h.pos) - p.r;
    if (d < bd - 0.06) { bd = d + 0.06; best = { type: 'particle', p }; }
  }
  // reaching into a hole in someone beats even that
  if (!best || best.type !== 'tool') for (const dm of dummies) {
    const o = h.ctrl ? null : (tv.copy(NEG_Z).applyQuaternion(h.quat).multiplyScalar(1.9).add(h.aimFrom), h.aimFrom);
    const name = o ? dm.vit.organBehind(o, tv) : dm.vit.organAt(h.pos);
    const p = name && (name === 'heart' ? dm.ripHeart() ?? dm.vit.pull(name) : dm.vit.pull(name));
    if (p) { sfx.squish(p.pos); sfx.splat(p.pos); backSpatter(p.pos, h, 10); bloody(h, 0.4); h.drip = 8; inside = { type: 'particle', p, dist: 0.8 }; break; }
  }
  // [body2] anywhere on somebody: the nearest bit of their surface
  if (MU.BODY2.on && (!best || bd > 0.03)) { const f = MU.find(h.pos, dummies, best ? Math.min(0.12, bd - 0.02) : 0.13); if (f) best = { type: 'particle', hit: f }; }
  // a hand round the throat beats anything else nearby
  if (!MU.BODY2.on) for (const dm of dummies) {
    if (dm.bone.head.severed || dm.headGone || dm.skeleton || dm.p.neck.pinned) continue;
    if (tv.copy(dm.p.neck.pos).lerp(dm.p.head.pos, 0.4).distanceTo(h.pos) < 0.13 * dm.s) { best = { type: 'particle', p: dm.p.neck }; break; }
  }
  if (inside) best = inside;
  // your own bad arm
  const own = !inside && (!best || best.type === 'particle') ? grabSelf(h) : null;
  if (own) { h.held = own; h.grabbedAt = performance.now(); pulse(h, 0.5, 60); if (own.how === 'stump' || own.how === 'cut') { sfx.squish(h.pos); note(own.how === 'cut' ? 'Pressing on the cut' : 'Holding the stump', 1.6); } return; }
  // another player's arm
  const other = !inside && (!best || best.type === 'particle') ? grabPlayer(h) : null;
  if (other) { h.held = other; h.grabbedAt = performance.now(); pulse(h, 0.5, 60); return; }
  if (!best && h.ctrl) { const g = MAPS[S.map]?.grabAt?.(h.pos); if (g) { h.held = { type: 'door', g }; pulse(h, 0.4, 40); return; } }   // PRISON: a map's own sliding doors
  // a door's handle (or its edge): pull it open, push it shut
  if (!best && h.ctrl && doors.count) { const g = doors.grabAt(h.pos); if (g) { h.held = { type: 'door', g }; pulse(h, 0.4, 40); return; } }
  if (!best) {
    // distance grab: whatever is nearest the pointing ray
    tv.copy(NEG_Z).applyQuaternion(h.quat);
    const range = inVR ? 8 : 4;
    tv2.copy(h.aimFrom ?? h.pos).addScaledVector(tv, range);
    let off = 0.3;
    const o = h.aimFrom ?? h.pos;
    for (const t of tools) {
      if (t.held || t.holster) continue;
      const d = Math.sqrt(segSeg(o, tv2, t.a.pos, t.b.pos));
      if (d < off) { off = d; best = { type: 'tool', tool: t }; }
    }
    if (MU.BODY2.on && !inVR && off > 0.1) { const f = MU.look(o, tv, dummies, 2.2); if (f) best = { type: 'particle', hit: f }; }   // [body2]
    if (!best?.hit) for (const p of world.particles) {
      if (p.pinned || p.gone) continue;
      const isDummy = p.body instanceof Dummy;
      if (MU.BODY2.on && isDummy && !LOOSE.has(p.name)) continue;
      if (!(p.grab || (isDummy && !inVR))) continue;
      const d = Math.sqrt(segSeg(o, tv2, p.pos, p.pos)) - p.r;
      if (d < off - 0.1) { off = d + 0.1; best = { type: 'particle', p, dist: segSeg.s * range }; }
    }
    if (!best) { const far = items.alongRay(o, tv, range, 0.22); if (far) best = { type: 'item', it: far, pull: true }; }
  }
  if (!best) return;
  if (best.hit) { grabBody(h, best.hit); return; }   // [body2]
  h.held = best;
  if (best.type === 'item') {
    if (best.pull) { items.wake(best.it); best.it.pos.copy(h.pos); }   // pulled into your hand
    items.grab(best.it, h.pos, h.quat); pulse(h, 0.4, 40); sfx.tick();
    return;
  }
  if (best.type === 'support') {
    const t = best.tool;
    t.support = h;
    // which end the second hand went on: in front of the first (a gun's barrel, a
    // sword choked up) or behind it (a two-handed bat or axe grip)
    t.supportAhead = tv.subVectors(h.pos, t.held.pos).dot(tv2.subVectors(t.b.pos, t.a.pos)) > 0;
    t.supportAlong = Math.abs(tv.dot(tv2.normalize()));
    pulse(h, 0.4, 40); return;
  }
  if (best.type === 'tool') {
    const t = best.tool;
    if (t.stuck) {
      // yank it back out
      const d = t.stuck.d;
      gore.spray(t.b.pos, tv.subVectors(t.a.pos, t.b.pos).normalize(), 18, 3.5, 0.6);
      gore.emitter(d.p.chest, 3, 20);
      d.bleeding += 0.5; d.sliceCd = 0.4; t.stuck = null;
      sfx.squish(); bloody(h, 0.2);
    }
    if (t.npc) { const d = t.npc; d.weapon = null; t.npc = null; d.gunner = !!d.item && d.item.kind === 'gun'; cbStop(d); d.aimAt = null; if (d.alive) { MOVES.stats.disarmed++; COOL.credit(d); COOL.trick('TOOK THEIR WEAPON', 14, d); } }   // disarmed
    if (t.npcHol || t.npcHand) { const d = t.npcHol || t.npcHand; releaseNpcTool(t); if (d.ga) endGA(d); if (d.alive && d.folk) { d.folk.fear = Math.max(d.folk.fear, 1); d.aggro = d.aggro || !!d.bouncer; } }   // off their hip
    t.held = h; t.a.pinned = t.b.pinned = true; h.hasTip = false; t.biting = t.turn = 0; t.caught = t.deskCaught = t.acA = t.acB = t.looked = null;
  }
  else {
    h.grabbedAt = performance.now(); h.wrench = false; h.jaw = false;
    if (best.p.body instanceof Dummy && (best.p.name === 'head' || best.p.name === 'neck')) {
      // got them by the jaw? (On desktop, that's where the crosshair is.)
      const hm = best.p.body.headMesh, s = best.p.body.s;
      if (h.ctrl) tv.copy(h.pos); else { tv.copy(NEG_Z).applyQuaternion(h.quat); tv2.subVectors(hm.position, h.aimFrom); tv.multiplyScalar(Math.max(0, tv2.dot(tv) - 0.1 * s)).add(h.aimFrom); }
      tv.sub(hm.position).applyQuaternion(qInv.copy(hm.quaternion).invert()).divideScalar(s);
      h.jaw = tv.z > 0.045 && tv.y < -0.025 && tv.y > -0.15 && Math.abs(tv.x) < 0.09;
      if (h.jaw && best.p.name === 'neck' && !best.p.body.bone.head.severed) best.p = best.p.body.p.head;
    }
    best.p.pinned = true; h.holdDist = Math.max(0.6, Math.min(1.6, best.dist ?? 0.9));
    const b = best.p.body;
    if (b instanceof Dummy && (b.bleeding || b.hp < 60)) bloody(h, 0.3);
    if (b instanceof Dummy && !LOOSE.has(best.p.name)) {
      b.heldBy = h; b.choked = best.p.name === 'neck' || best.p.name === 'head';
      if (b.alive) Dummy.say(b, b.choked ? 'choke' : 'grabbed');
    }
  }
  pulse(h, 0.4, 40);
}
// [body2] take hold of somebody, right where the hand is
function grabBody(h, f) {
  const b = f.d; if (!h.ctrl) { h.pos.copy(f.at); h.holdDist = Math.max(0.5, Math.min(1.5, f.at.distanceTo(h.aimFrom ?? headPos()))); }
  const g = MU.grab(h, f); h.held = { type: 'particle', p: g.p, grip: g }; h.grabbedAt = performance.now(); h.wrench = false; h.wind = 0;
  tv.copy(f.at).sub(b.headMesh.position).applyQuaternion(qInv.copy(b.headMesh.quaternion).invert()).divideScalar(b.s);
  h.jaw = f.kind === 'head' && tv.z > 0.045 && tv.y < -0.025 && tv.y > -0.15 && Math.abs(tv.x) < 0.09;
  if (b.bleeding || b.hp < 60) bloody(h, 0.3);
  if (b.alive && !g.loose) Dummy.say(b, f.kind === 'neck' ? 'choke' : 'grabbed');
  pulse(h, 0.4, 40); sfx.cloth?.(f.at);
}
function drop(h) {
  if (h.held?.grip) { const g = h.held.grip; h.held = null; const sp = MU.release(h, g, h.throwV); if (!g.loose) MOVES.threwBody(g.d, sp); h.throwV = null; h.wind = 0; return; }   // [body2] let go, shoved or thrown
  if (RL.letGo(h)) return;   // let go of ammo from your belt
  if (PH.letGo(h)) return;   // [v65] the phone goes back in your pocket
  if (DR.letGo(h)) return;   // [club2]
  const held = h.held;
  if (!held) return;
  h.held = null;
  if (held.type === 'tool') RL.dropped(held.tool);
  if (held.type === 'player' || held.type === 'self') return;
  if (held.type === 'door') { if (held.g.drag) held.g.release(); else doors.release(held.g); return; }   // PRISON: g.drag
  if (held.type === 'item') { items.release(held.it, h.vel); held.it.thrownAt = performance.now(); held.it.missed = null; return; }
  if (held.type === 'cord') { cordLine.visible = cordGrip.visible = false; if (held.out > 0.05) sfx.sawCord?.(held.tool.a.pos, 0.6); return; }
  if (held.type === 'pin') return;   // let go of the ring before it came out
  if (held.type === 'pinOut') { NB.dropProp(held.prop, h.vel); return; }   // the pulled pin falls away
  if (held.type === 'particle' && held.p.body instanceof Dummy && !LOOSE.has(held.p.name)) { held.p.body.heldBy = null; held.p.body.choked = false; }
  if (held.type === 'tool' && held.tool.embed) {
    // let go of a blade that's in someone: it stays in them
    const t = held.tool, e = t.embed, m = e.mesh;
    t.embed = null; t.held = null;
    qInv.copy(m.quaternion).invert();
    t.stuck = { d: e.d, mesh: m, lp: t.mesh.position.clone().sub(m.position).applyQuaternion(qInv), lq: qInv.clone().multiply(t.mesh.quaternion) };
    return;
  }
  if (held.type === 'support') { held.tool.support = null; return; }
  if (held.type === 'tool' && held.tool.support) {
    // the steadying hand keeps hold of the gun
    const t = held.tool, sup = t.support;
    t.support = null; t.held = sup; sup.held = { type: 'tool', tool: t };
    return;
  }
  if (held.type === 'tool') {
    // let go at a hip or over the shoulder and it goes in the holster there
    for (const hs of holsters) {
      if (hs.tool || holsterPos(hs, tv).distanceTo(h.pos) > 0.25) continue;
      hs.tool = held.tool; held.tool.holster = hs; held.tool.held = null;
      pulse(h, 0.6, 50); sfx.tick();
      return;
    }
  }
  const ps = held.type === 'tool' ? [held.tool.a, held.tool.b] : [held.p];
  if (held.type === 'tool') held.tool.held = null;
  for (const p of ps) { p.pinned = false; p.prev.copy(p.pos).addScaledVector(h.vel, -TICK); }
  if (held.type === 'tool') MOVES.threwTool(held.tool, h.vel);   // [v71]
  if (held.type === 'particle' && grenades.includes(held.p.grab)) letGoNade(held.p.grab, h);
}
// Holsters ride on the body: one at each hip and one over the right shoulder.
const holsters = [
  { name: 'left hip', off: [-0.25, -0.72, 0.02], tool: null },
  { name: 'right hip', off: [0.25, -0.72, 0.02], tool: null },
  { name: 'back', off: [0.14, -0.22, 0.2], tool: null },
];
// MANOR: an empty holster is shaped like one (a tapered leather pocket with rounded edges), not a plain box
const HOLSTER_GEO = (() => { const s = new THREE.Shape(); s.moveTo(-0.03, 0.05); s.quadraticCurveTo(-0.01, 0.034, 0.012, 0.046); s.lineTo(0.026, 0.066); s.lineTo(0.032, 0.03); s.quadraticCurveTo(0.026, -0.02, 0.012, -0.064); s.quadraticCurveTo(0, -0.074, -0.012, -0.064); s.quadraticCurveTo(-0.03, -0.01, -0.03, 0.05); const g = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.005, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -0.008); g.rotateY(Math.PI / 2); return g; })();
for (const hs of holsters) {
  hs.mesh = new THREE.Mesh(HOLSTER_GEO, new THREE.MeshLambertMaterial({ color: 0x4a3220 }));
  hs.mesh.visible = false; scene.add(hs.mesh);
}
const holQ = new THREE.Quaternion(), holDown = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2);
function bodyYaw() { camera.getWorldDirection(tv3); return Math.atan2(-tv3.x, -tv3.z); }
function holsterPos(hs, out) {
  const yaw = bodyYaw(), c = Math.cos(yaw), s = Math.sin(yaw), head = headPos();
  return out.set(head.x + hs.off[0] * c + hs.off[2] * s, head.y + hs.off[1], head.z - hs.off[0] * s + hs.off[2] * c);
}
function updateHolsters() {
  holQ.setFromAxisAngle(UP, bodyYaw());
  for (const hs of holsters) {
    holsterPos(hs, hs.mesh.position); hs.mesh.quaternion.copy(holQ);
    hs.mesh.visible = started && !hs.tool;
  }
}
// a holstered tool hangs barrel-down at its holster
function updateHolstered(t) {
  holsterPos(t.holster, t.mesh.position);
  t.mesh.quaternion.copy(holQ).multiply(holDown);
  if (t.holster.name === 'back') t.mesh.quaternion.multiply(gq.setFromAxisAngle(X_AXIS, Math.PI));   // long guns ride muzzle-up
  t.a.pos.copy(t.mesh.position); t.b.pos.copy(NEG_Z).applyQuaternion(t.mesh.quaternion).multiplyScalar(t.def.len).add(t.a.pos);
  t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
  t.a.pinned = t.b.pinned = true;
}
// desktop: one key puts the held weapon away, or draws the last one holstered
function holsterKey() {
  if (desk.held?.type === 'tool') {
    const hs = holsters.find(x => !x.tool);
    if (!hs) return;
    const t = desk.held.tool;
    if (t.support) return;
    desk.held = null; t.held = null; t.holster = hs; hs.tool = t; sfx.tick();
  } else if (!desk.held) grab(desk);
}

// let go of anything belonging to a body that is about to be removed
function releaseBody(body) {
  if (body instanceof Dummy) { body.heldBy = null; body.choked = false; }
  for (const h of [...vrHands, desk]) {
    if (h.held?.grip?.d === body) { MU.unhand(h.held.grip); h.held = null; }   // [body2]
    if (h.held?.type === 'particle' && h.held.p.body === body) { h.held.p.pinned = false; h.held = null; }
    if (h.held?.type === 'tool' && h.held.tool.embed?.d === body) h.held.tool.embed = null;
  }
}

const TOOL_TILT = new THREE.Quaternion(), aimM = new THREE.Matrix4();
// Put the visible hand where a real one would be: wrapped round the grip of
// the tool it holds, cupping the barrel when steadying, otherwise on the controller.
const X_AXIS = new V3(1, 0, 0), gq = new THREE.Quaternion(), gv = new V3(), gx = new V3(), gy = new V3(), gz = new V3();
// What your fingers are doing on the controller. A relaxed hand when you're not
// touching anything; the index curls onto the trigger as you touch and pull it; the
// other three close with the grip. You only point if you squeeze the grip with your
// index finger off the trigger, the way you would with a real hand.
function readFingers(h) {
  const gp = h.src?.gamepad, b0 = gp?.buttons[0], b1 = gp?.buttons[1];
  h.trigV = b0?.value ?? (h.trigger ? 1 : 0); h.gripV = b1?.value ?? 0;
  h.trigTouch = !!(b0?.touched || h.trigV > 0.05);
  // the thumb: resting on the stick, the face buttons or the thumb rest (just touching counts)
  const B = gp?.buttons;
  h.thumbTouch = B ? [3, 4, 5, 6].some(i => B[i]?.touched || B[i]?.pressed) : true;
  h.thumbV = (h.thumbV ?? 1) + ((h.thumbTouch ? 1 : 0) - (h.thumbV ?? 1)) * 0.35;
}
function restPose(h, k) {
  const ix = h.trigTouch ? 0.34 + h.trigV * 0.62 : h.gripV > 0.4 ? 0.06 : 0.26, rest = 0.3 + h.gripV * 0.66;
  h.glove.userData.pose(ix, rest, k, h.ctrl ? 0.15 + (h.thumbV ?? 1) * 0.75 : undefined);
}
function placeGlove(h) {
  const g = h.glove, held = h.held, s = h.side === 'left' ? 1 : -1;
  if (held && GR.place(h, held)) return;   // (grip.js: hands fitted to each weapon)
  if (held?.type === 'tool') {
    const t = held.tool, [pos, rot] = GRIPS[t.kind];
    g.quaternion.copy(t.mesh.quaternion).multiply(gq.setFromAxisAngle(X_AXIS, rot));
    gv.set(-0.016 * s, 0.03, -0.04).applyQuaternion(g.quaternion);   // centre of the closed fist -> the grip
    g.position.fromArray(pos).applyQuaternion(t.mesh.quaternion).add(t.mesh.position).add(gv);
  } else if (held?.type === 'support' && held.tool.def.melee) {
    // second hand wrapped round the handle, above or below the first
    const t = held.tool, [pos, rot] = GRIPS[t.kind];
    gy.copy(NEG_Z).applyQuaternion(t.mesh.quaternion);
    g.quaternion.copy(t.mesh.quaternion).multiply(gq.setFromAxisAngle(X_AXIS, rot));
    const along = (t.supportAhead ? 1 : -1) * Math.min(0.3, Math.max(0.1, t.supportAlong ?? 0.12));
    gv.set(-0.016 * s, 0.03, -0.04).applyQuaternion(g.quaternion);
    g.position.fromArray(pos).applyQuaternion(t.mesh.quaternion).add(t.mesh.position).addScaledVector(gy, along).add(gv);
  } else if (held?.type === 'support') {
    // palm up under the barrel, fingers wrapped over it
    const t = held.tool;
    gy.copy(NEG_Z).applyQuaternion(t.mesh.quaternion);                 // along the barrel
    gx.set(0, 1, 0).applyQuaternion(t.mesh.quaternion).multiplyScalar(s);
    gz.crossVectors(gx, gy);
    g.quaternion.setFromRotationMatrix(aimM.makeBasis(gx, gy, gz));
    const along = Math.max(0.14, Math.min(t.def.len - 0.04, gv.subVectors(h.pos, t.mesh.position).dot(gy)));
    gv.set(-0.016 * s, 0.03, -0.04).applyQuaternion(g.quaternion);
    g.position.copy(t.mesh.position).addScaledVector(gy, along).addScaledVector(gx, s * 0.035).add(gv);
  } else if (held?.type === 'self' && held.how === 'stump') {
    // clamped over the raw end
    myArm(held.limb);
    gy.subVectors(myElbow, myShoulder).normalize();
    g.quaternion.copy(h.quat); g.position.copy(myElbow).addScaledVector(gy, 0.03).lerp(h.pos, 0.2);
  } else { g.position.copy(h.pos); g.quaternion.copy(h.quat); }
}
let spawnDotOn = false;
function updateHand(h, dt) {
  h.prevPos.copy(h.pos);
  if (h.ctrl) {
    h.active = !!h.src && h.ctrl.visible;
    h.ctrl.getWorldPosition(h.pos); h.ctrl.getWorldQuaternion(h.quat);
    h.ray.visible = paused && !!h.uiAim;   // the pointer line: only while it's on a menu
    h.glove.visible = h.active;
    readFingers(h);
  } else {
    h.active = true;
    camera.getWorldQuaternion(h.quat);
    h.aimFrom = headPos().clone();
    h.jab = Math.max(0, h.jab - dt);
    // desktop: a blade that's gone in stays at full reach until you click to pull it out
    const u = h.held?.tool?.embed ? 1 : h.jab > 0 ? Math.sin(Math.PI * (1 - h.jab / 0.22)) : 0;
    if (h.held?.grip) { const w = h.wind ? Math.min(1, (performance.now() - h.wind) / 800) : 0; tv.set(0, 0, -h.holdDist * (1 - 0.35 * w)); }   // [body2] (drawn back for a throw)
    else if (h.held?.type === 'particle') tv.set(0, 0, -h.holdDist);
    else tv.set(0.22, -0.2, -0.45 - u * 0.65);
    if (h.held?.tool?.def.chop) {
      // up over the shoulder and down
      const v = h.jab > 0 ? 1 - h.jab / 0.22 : 0, sw = 0.75 - 1.75 * Math.sin(v * Math.PI / 2) * (h.jab > 0 ? 1 : 0);
      tv.set(0.17, -0.14 + 0.12 * (1 - v) * (h.jab > 0 ? 1 : 0), -0.46 - u * 0.42);
      h.quat.multiply(tq.setFromAxisAngle(X_AXIS, sw));
    } else if (h.held?.tool?.def.melee && !h.held.tool.def.thrust) {
      // swing the blade across the view
      const sw = h.jab > 0 ? 1.1 - 2.2 * (1 - h.jab / 0.22) : 1.1;
      tv.set(0.22 - (1.1 - sw) * 0.2, -0.2, -0.5 - u * 0.4);
      h.quat.multiply(tq.setFromAxisAngle(UP, h.jab > 0 ? sw : 0));
    }
    if (h.side === 'left') tv.x = -tv.x;
    h.pos.copy(tv).applyQuaternion(camera.getWorldQuaternion(tq)).add(h.aimFrom);
    if (h.slit) throatMove(h, dt);
    if (h.held?.tool?.def.handsaw) sawMove(h, dt);
    h.glove.visible = started && !inVR;
    h.trigV = h.trigger ? 1 : 0; h.gripV = h.jab > 0 ? 1 : 0; h.trigTouch = h.trigger;
  }
  hurtHand(h, dt);
  if (PH.hand(h, dt)) return;   // [v65] holding your phone
  if (DR.hand(h, dt)) return;   // [club2] holding a drink or money (it also sways your hands when you're drunk)
  // finger pose: wrap round whatever is held, otherwise follow trigger / grip
  const k = Math.min(1, dt * 18);
  if (h.held && GR.pose(h, h.held, k)) { /* grip.js posed it */ }
  else if (h.held?.type === 'tool') h.glove.userData.pose(h.held.tool.def.melee ? 0.95 : 0.35 + h.trigV * 0.45, 0.95, k);
  else if (h.held) h.glove.userData.pose(0.8, 0.8, k);
  else if (h.magHeld) h.glove.userData.pose(0.72, 0.78, k);   // a fresh magazine (reloading)
  else restPose(h, k);
  tv.subVectors(h.pos, h.prevPos).divideScalar(Math.max(h.ctrl ? handDt : dt, 1e-4));   // [body2] handDt
  if (teleported || tv.length() > 40) { tv.set(0, 0, 0); h.vel.set(0, 0, 0); h.hasTip = false; }   // snap turn isn't a punch
  h.vel.lerp(tv, 0.5);
  h.punchCd -= dt;

  const held = h.held;
  if (held?.type === 'tool') {
    const t = held.tool;
    t.recoil = Math.max(0, t.recoil - dt * 4);
    tq.copy(h.quat);
    if (t.def.melee && !t.support) tq.multiply(TOOL_TILT.setFromAxisAngle(tv.set(1, 0, 0), inVR ? t.def.tiltVR ?? 1.05 : t.def.tiltDesk ?? 0.45));
    if (t.support && h.pos.distanceTo(t.support.pos) > 0.08) {
      // two-handed: the tool lies along the line between the hands
      if (t.supportAhead) aimM.lookAt(h.pos, t.support.pos, tv.set(0, 1, 0).applyQuaternion(h.quat));
      else aimM.lookAt(h.pos, tv2.copy(h.pos).multiplyScalar(2).sub(t.support.pos), tv.set(0, 1, 0).applyQuaternion(h.quat));
      tq.setFromRotationMatrix(aimM);
    }
    (t.aimQ ??= new THREE.Quaternion()).copy(tq);
    tv.copy(NEG_Z).applyQuaternion(tq);
    t.a.pos.copy(h.pos); t.b.pos.copy(h.pos).addScaledVector(tv, t.def.len);
    t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
    t.mesh.position.copy(h.pos);
    t.mesh.quaternion.copy(tq).multiply(TOOL_TILT.setFromAxisAngle(tv.set(1, 0, 0), t.recoil));
    t.mesh.updateMatrixWorld(true);
    if (t.def.spawner) {
      t.muzzle.getWorldPosition(fromV);
      spawnDot.position.copy(spawnAim(h.ctrl ? fromV : h.aimFrom, dirV.copy(NEG_Z).applyQuaternion(t.aimQ)));
      spawnDotOn = true;
    }
    if (paused) h.hasTip = false;
    else if (t.embed) { h.hasTip = false; updateEmbed(h, t); }
    else if (t.def.remote) useRemote(h, t, dt);
    else if (t.def.saw) saw(h, t, dt);
    else if (t.def.handsaw) handSaw(h, t, dt);
    else if (t.def.melee) melee(h, t, dt);
    else {
      t.cool -= dt;
      if (t.def.toy && TOYS.hold(h, t, dt)) { h.wasTrigger = h.trigger; placeGlove(h); return; }   // [v71] (the gravity glove)
      if (t.def.flame) { flameTool(h, t, dt); h.wasTrigger = h.trigger; placeGlove(h); return; }
      if (t.def.spin) {
        // the barrels have to wind up before it fires
        t.spin = Math.max(0, Math.min(1, (t.spin ?? 0) + (h.trigger ? dt / 0.6 : -dt / 0.9)));
        t.mesh.userData.barrels.rotation.z += t.spin * dt * 45; sfx.spin?.(t, t.spin);   // (the barrels' whirr)
        if (t.spin < 0.95) { h.wasTrigger = h.trigger; placeGlove(h); return; }
      }
      const want = t.def.auto ? h.trigger : (h.trigger && !h.wasTrigger);
      if (t.def.taser && TZ.trigger(h, t, want && t.cool <= 0)) { /* the taser took it: another cycle, or the arc */ }
      else if (want && t.cool <= 0 && RL.canFire(h, t)) fire(h, t);
    }
  } else if (held?.type === 'item') {
    items.hold(held.it, h.pos, h.quat, dt);
  } else if (held?.type === 'cord') {
    if (!paused) holdCord(h, held);
  } else if (held?.type === 'pin' || held?.type === 'pinOut') {
    if (!paused) holdPin(h, held);
  } else if (held?.type === 'self') {
    if (!paused) holdSelf(h, held, dt);
  } else if (held?.type === 'player') {
    if (!paused) holdPlayer(h, held, dt);
  } else if (held?.type === 'door') {
    if (!paused && !(held.g.drag ? held.g.drag(h.pos) : doors.drag(held.g, h.pos))) { h.held = null; pulse(h, 0.3, 30); }   // (pulled too far: it slipped out of your hand)
  } else if (held?.type === 'particle') {
    if (held.grip) { held.p = held.grip.p; if (!paused && !MU.hold(h, held.grip, dt)) { drop(h); pulse(h, 0.3, 30); h.wasTrigger = h.trigger; placeGlove(h); return; } }   // [body2]
    else { held.p.pos.copy(h.pos); held.p.prev.copy(h.pos); }
    // Snap whatever you're holding. Desktop: click. VR: squeeze the trigger and wrench it.
    const b = held.p.body;
    if (!h.trigger) h.wrench = performance.now() - (h.grabbedAt ?? 0) > 300;
    else if (!held.pinch && h.wrench && b instanceof Dummy && !LOOSE.has(held.p.name) && (h.ctrl ? h.vel.length() > 2.1 : !h.wasTrigger)) {
      h.wrench = false;
      wrenchHeld(h, b, held.p);
    }
    // a pinch lasts as long as you squeeze
    if (held.pinch && !h.trigger) drop(h);
    else if (held.pinch && held.p.gone) h.held = null;
    // squeeze an organ until it bursts
    if (held.p.name === 'organ' && h.trigger && !h.wasTrigger && held.p.body.crushOrgan(held.p)) {
      h.held = null; sfx.squish(h.pos); sfx.splat(h.pos); pulse(h, 1, 140); bloody(h, 0.5); h.drip = 8;
      backSpatter(h.pos, h, 26);
    }
  }
  if (!h.held && h.ctrl && h.trigger && !h.wasTrigger && !paused) startPinch(h);
  placeGlove(h);
  h.wasTrigger = h.trigger;
}
// [body2] let go without it counting as a throw
function unhold(h) { if (h.held?.grip) { MU.unhand(h.held.grip); h.held = null; } else drop(h); }
// First time, it breaks. If it's already broken, it comes off.
function wrenchHeld(h, d, p) {
  let done = false;
  if (h.jaw && (p.name === 'head' || p.name === 'neck') && !d.jawless) {
    const jaw = d.ripJaw();
    if (jaw) {
      // it's in your hand now, instead of them
      unhold(h); h.held = { type: 'particle', p: jaw }; jaw.pinned = true; h.grabbedAt = performance.now(); done = true;
    }
  } else if (p.name === 'head' || p.name === 'neck') {
    if (!d.neckSnapped) done = d.snapNeck(Math.random() < 0.5 ? 1 : -1);
    else if ((done = d.ripHead()) && p.name === 'neck') { unhold(h); h.held = { type: 'particle', p: d.p.head }; d.p.head.pinned = true; h.grabbedAt = performance.now(); }
  } else {
    const limb = d.bones.find(x => x.b === p && x.mesh) ?? d.bones.find(x => x.a === p && x.mesh);
    if (!limb) return;
    // back up the limb to the first break in it
    let at = limb;
    for (let k = 0; k < 6 && at && !(at.upper && at.broken && !at.severed); k++) at = at.severed ? null : d.bones.find(x => x.b === at.a && x.mesh);
    done = at ? d.ripLimb(at) : d.breakBone(limb.broken ? null : limb, 0.5, Math.random() < 0.4);
  }
  if (done) { pulse(h, 1, 180); d.stun = 1; backSpatter(p.pos, h, 18); bloody(h, 0.2); }
}
// Pinch the skin: just the trigger in VR, or click with empty hands on desktop.
const pinchRay = new THREE.Raycaster(), pinchAt = new V3();
function startPinch(h) {
  if (h.held || h.lost || h.limp) return false;
  let got = null;
  if (h.ctrl) { for (const d of dummies) if ((got = d.pinch(tv.set(0, 0, -0.07).applyQuaternion(h.quat).add(h.pos), 0.065))) break; }
  else {
    // whatever's under the crosshair, close enough to reach
    pinchRay.set(headPos(), tv.copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(tq))); pinchRay.far = 1.7;
    let near = null;
    for (const d of dummies) {
      if (d.p.chest.pos.distanceTo(pinchRay.ray.origin) > 3) continue;
      const hit = pinchRay.intersectObject(d.group, true).find(x => x.face && x.object.visible);
      if (hit && (!near || hit.distance < near.distance)) { near = hit; near.d = d; }
    }
    if (near && (got = near.d.pinch(pinchAt.copy(near.point), 0.07))) h.holdDist = Math.max(0.45, Math.min(1.5, near.distance - 0.04));
  }
  if (!got) return false;
  h.held = { type: 'particle', p: got.end, pinch: true }; got.end.pinned = true;
  h.grabbedAt = performance.now(); h.wrench = false;
  pulse(h, 0.4, 40); sfx.squish(got.end.pos);
  return true;
}

// ------------------------------------------------------------ shooting
const rayEnd = new V3(), hitPt = new V3(), dirV = new V3(), fromV = new V3();
function rayBox(o, d, b) {
  let t0 = 0, t1 = Infinity;
  for (const ax of ['x', 'y', 'z']) {
    if (Math.abs(d[ax]) < 1e-8) { if (o[ax] < b.min[ax] || o[ax] > b.max[ax]) return Infinity; continue; }
    let a = (b.min[ax] - o[ax]) / d[ax], c = (b.max[ax] - o[ax]) / d[ax];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
function hitscan(o, d) {
  const L = 60;
  rayEnd.copy(o).addScaledVector(d, L);
  const best = { t: L, kind: 'none' };
  const take = (t, kind, extra) => { if (t > 0 && t < best.t) { best.t = t; best.kind = kind; Object.assign(best, extra); } };
  if (d.x > 0) take((HALF - o.x) / d.x, 'wall'); else if (d.x < 0) take((-HALF - o.x) / d.x, 'wall');
  if (d.z > 0) take((HALF - o.z) / d.z, 'wall'); else if (d.z < 0) take((-HALF - o.z) / d.z, 'wall');
  if (d.y > 0) take((CEIL - o.y) / d.y, 'wall'); else if (d.y < 0) take(-o.y / d.y, 'wall');
  for (const b of world.boxes) if (!b.walk) take(rayBox(o, d, b), 'wall');   // (walk: only stops your feet, like the hunt's pond edge)
  if (d.x > 0 && panelGroup.visible) {
    const t = (PANEL.x - 0.02 - o.x) / d.x, i = panelIndex(o.y + d.y * t, o.z + d.z * t);
    if (i !== -1) take(t, 'panel', { index: i });
  }
  for (const dm of dummies) { const r = dm.raycast(o, rayEnd); if (r) take(r.s * L, 'dummy', { dummy: dm, bone: r.bone }); }
  MAPS[S.map]?.herd?.ray(o, d, L, take);   // (deer)
  for (const b of barrels) if (segSeg(o, rayEnd, b.a.pos, b.b.pos) < 0.28 * 0.28) take(segSeg.s * L - 0.2, 'barrel', { barrel: b });
  for (const b of balls) if (segSeg(o, rayEnd, b.p.pos, b.p.pos) < 0.14 * 0.14) take(segSeg.s * L, 'ball', { ball: b });
  for (const g of grenades) if (segSeg(o, rayEnd, g.p.pos, g.p.pos) < 0.09 * 0.09) take(segSeg.s * L, 'grenade', { grenade: g });
  for (const rp of remotes.values()) { const r = rayPlayer(rp, o, rayEnd); if (r) take(r.s * L, 'player', { player: rp, part: r.part, limb: r.limb }); }
  { const mr = MAPS[S.map]?.ray?.(o, d, best.t); if (mr) take(mr.t, 'target', { target: mr }); }   // (a map's own targets: the range's bottles, cans and pans)
  return best;
}

function fire(h, t) {
  const def = t.def;
  if (def.toy) { TOYS.fire(h, t); return; }   // [v71]
  score.event('shot'); folkAlarm(headPos(), def.dmg >= 3 || def.pellets > 1 ? 0.8 : 0.6, 32);
  const steady = t.support ? 0.4 : 1;
  t.cool = def.cool; t.recoil = def.kick * (t.support ? 0.5 : 1); t.flashT = 0.05; t.flash.visible = true;
  if (t.support) pulse(t.support, 0.6, 50);
  t.muzzle.getWorldPosition(fromV);
  // on desktop aim through the crosshair, not along the offset gun
  const o = h.ctrl ? fromV : h.aimFrom;
  dirV.copy(NEG_Z).applyQuaternion(t.aimQ);
  if (!def.spawner) { SHOT.t = performance.now(); SHOT.o.copy(o); SHOT.d.copy(dirV); HEAT.gun = performance.now() / 1000; }   // (anyone it goes past ducks)
  if (def.spawner) {
    const p = spawnAim(o, dirV), item = MENU[menu.cat].items[menu.idx[menu.cat]];
    if (item[2]?.none) { sfx.tick(); return; }
    item[1](p.clone());
    if (!item[2]?.now && MENU[menu.cat] !== RECENT) remember(item);
    tracer(fromV, p); sfx.spawn(); pulse(h, 0.5, 40); if (item[2]?.ghost) spawnBurst(p); drawMenu();
    return;
  }
  if (def.taser) { TZ.fire(h, t, t.aimQ); return; }
  sfx.shot(def.sound ?? t.kind); pulse(h, def.kick > 0.4 ? 1 : 0.6, def.kick > 0.4 ? 120 : 50);
  muzzles.shot(t, def.sound ?? t.kind);
  if (net.on && (def.rocket || def.launcher || def.bolt)) send({ t: 'fx', k: 'shot', s: def.sound ?? t.kind, a: [r3(fromV.x), r3(fromV.y), r3(fromV.z)], e: [] });
  if (def.rocket) { spawnRocket(fromV, dirV); return; }
  if (def.launcher) {
    // lobbed grenade: bursts on a body, otherwise on a short fuse
    const g = spawnGrenade(fromV.x, fromV.y, fromV.z, true);
    g.p.setVelocity(tv.copy(dirV).multiplyScalar(15).add(tv2.set(0, 1.5, 0)), world.dt);
    g.fuse = 1.6; g.impact = true; return;
  }
  if (def.bolt) { spawnBolt(fromV, dirV); return; }
  const hitsPer = new Map(), clusters = new Map(), ffire = new Map(), limbFire = new Map(), ends = [];
  let fleshAt = null, wallAt = null, metalAt = null;   // one impact sound of each kind per shot
  for (let i = 0; i < def.pellets; i++) {
    const sp = def.spread * steady;
    dirV.copy(NEG_Z).applyQuaternion(t.aimQ);
    dirV.x += (Math.random() - 0.5) * 2 * sp; dirV.y += (Math.random() - 0.5) * 2 * sp; dirV.z += (Math.random() - 0.5) * 2 * sp;
    dirV.normalize();
    let r = hitscan(o, dirV);
    if (doors.count) doors.shot(o, dirV, Math.min(r.t, 80), (def.push ?? 3) * (def.gib ? 1.6 : 1));   // (a round knocks a door round, and goes on through)
    hitPt.copy(o).addScaledVector(dirV, r.t);
    MAPS[S.map]?.shotAt?.(o, dirV, r.t);   // PRISON: a round can take a cell door's lock off
    tracer(fromV, hitPt);
    if (net.on) ends.push(r3(hitPt.x), r3(hitPt.y), r3(hitPt.z));
    // a sniper round keeps going through the first two bodies
    if (def.pierce) for (let k = 0; k < 2 && r.kind === 'dummy'; k++) {
      const d = r.dummy;
      d.addWound(r.bone, hitPt, dirV, 'bullet', true);
      d.hit(r.bone, def.dmg, tv.copy(dirV).multiplyScalar(def.push), hitPt, { bullet: true, big: true, dir: dirV });
      gore.spray(hitPt, dirV, 14, 7, 0.3);
      const from = tv2.copy(hitPt).addScaledVector(dirV, 0.45);
      const r2 = hitscan(from, dirV);
      if (r2.kind !== 'dummy' || r2.dummy === d) { r = { kind: 'none' }; break; }
      r = r2; hitPt.copy(from).addScaledVector(dirV, r.t);
    }
    if (r.kind === 'dummy' && r.dummy.armor && !def.gib && r.dummy.alive &&
      (!r.bone ? !r.dummy.vestOff : r.bone.name === 'head' && (r.dummy.armor > 1 || hitPt.y > r.dummy.p.head.pos.y - 0.02))) {
      // stopped by the vest or helmet
      gore.sparks(hitPt, 6); metalAt ??= hitPt.clone();
      r.dummy.p.chest.push(tv.copy(dirV).multiplyScalar(1.2), world.dt); if (r.dummy.brain) BOSS.plated(r.dummy, def.dmg, hitPt);   // [v71]
      continue;
    }
    if (r.kind === 'dummy') {
      const d = r.dummy;
      fleshAt ??= hitPt.clone();
      gore.spray(hitPt, dirV, 9, 6, 0.35);
      gore.spray(hitPt, tv.copy(dirV).negate(), 4, 2, 0.6);
      if (def.pellets > 1) {
        // pellets that land on the same part are drawn as one torn-out chunk
        const key = r.bone ?? d;
        let c = clusters.get(key);
        if (!c) clusters.set(key, c = { d, bone: r.bone, pt: new V3(), dir: dirV.clone(), n: 0 });
        c.pt.add(hitPt); c.n++;
      } else d.addWound(r.bone, hitPt, dirV, 'bullet', !!def.gib);
      d.hit(r.bone, def.dmg, tv.copy(dirV).multiplyScalar(def.push), hitPt, { bullet: true, big: !!def.gib, dir: dirV, dist: r.t, pellets: def.pellets });   // [gore2] dist, pellets
      hitsPer.set(d, (hitsPer.get(d) || 0) + 1);
    } else if (r.kind === 'wall') { gore.sparks(hitPt, 3); wallAt ??= hitPt.clone(); }
    else if (r.kind === 'player') {
      // friendly fire: same damage a dummy would take, double on the head
      gore.spray(hitPt, dirV, 9, 6, 0.35); fleshAt ??= hitPt.clone();
      if (r.part === 'limb') {
        const key = r.player.info.id + r.limb, was = limbFire.get(key) ?? { rp: r.player, limb: r.limb, n: 0, f: 0 };
        was.n += def.dmg * 8; was.f += def.dmg * (def.gib ? 22 : 13); limbFire.set(key, was);
      } else ffire.set(r.player, (ffire.get(r.player) || 0) + def.dmg * 14 * (r.part === 'head' ? 2 : r.part === 'legs' ? 0.7 : 1));
    }
    else if (r.kind === 'panel') press(r.index);
    else if (r.kind === 'deer') { r.herd.hit(r, hitPt, dirV, def); fleshAt ??= hitPt.clone(); }
    else if (r.kind === 'barrel') { gore.sparks(hitPt, 6); metalAt ??= hitPt.clone(); if (--r.barrel.hp <= 0) explode(r.barrel); }
    else if (r.kind === 'grenade') r.grenade.fuse = 0.02;
    else if (r.kind === 'ball') r.ball.p.push(tv.copy(dirV).multiplyScalar(6), world.dt);
    else if (r.kind === 'target') r.target.hit(hitPt, dirV, def);
  }
  for (const c of clusters.values()) c.d.addWound(c.bone, c.pt.multiplyScalar(1 / c.n), c.dir, 'bullet', true, c.n);
  for (const [rp, n] of ffire) hurtPlayer(rp, n, tv.copy(dirV).multiplyScalar(def.push * 0.3));
  for (const x of limbFire.values()) hurtPlayer(x.rp, x.n, null, x.limb, x.f, 'shot');
  if (fleshAt) { sfx.impact('flesh', fleshAt); if (fleshAt.distanceTo(h.pos) < 1.4) backSpatter(fleshAt, h, 12); }
  if (wallAt) sfx.impact('wall', wallAt, 0.8);
  if (metalAt) sfx.impact('metal', metalAt, 0.8);
  if (net.on) send({ t: 'fx', k: 'shot', s: def.sound ?? t.kind, a: [r3(fromV.x), r3(fromV.y), r3(fromV.z)], e: ends });
  if (hitsPer.size && def.gib) sfx.squish(fleshAt);
  for (const [d, n] of hitsPer) { if (n >= 4 || def.dmg >= 3) d.fall(dirV.x, dirV.z, 2.5 + Math.random()); else d.stagger(dirV.x, dirV.z, 0.45 * n * def.dmg + 0.3); }   // a round in them: they flinch and stagger back
}

// Blades and bats. A fast sideways sweep slashes (or bashes); a thrust along
// the blade stabs, and the blade stays stuck in whatever it went into.
const throats = new Set();   // whose throat the knife is at this frame
const bladeA = new V3(), bladeDir = new V3(), tipVel = new V3(), gutV = new V3();
const qInv = new THREE.Quaternion();
// The arm or leg a blade has gone through since last frame, all along its length.
const slA = new V3(), slB = new V3();
function sweptLimb(rp, h, base) {
  const n = Math.max(1, Math.min(12, Math.ceil(h.tip.distanceTo(h.prevTip) / 0.06)));
  for (let i = 1; i <= n; i++) {
    const k = 1 - i / n;
    slA.copy(base).addScaledVector(slB.subVectors(h.prevTip, h.tip), k);
    const got = limbNear(rp, slA, slB.lerpVectors(h.prevTip, h.tip, i / n), 0.035);
    if (got) return got;
  }
  return null;
}
// ---- cutting a throat (the knife only). In VR you do it for real: lay the edge
// against the front of the neck and draw it across, fast or slow.
const TH_LO = new V3(0, -0.018, 0), TH_HI = new V3(0, 0.042, 0), dA = new V3(), dB = new V3(), dP = new V3(), dQ = new V3(), dAx = new V3(), dC = new V3();
// Returns 0 (nowhere near), 1 (at the throat: not a slash to the head or chest) or 2 (it's cut).
function drawBlade(h, d, dt) {
  if (!d.canCutThroat()) { d.draw = null; return 0; }
  const N = d.neckMesh;
  if (N.position.distanceToSquared(h.tip) > 0.49 * d.s * d.s) { d.draw = null; return 0; }
  // Both ends of the blade as the neck sees them, so it doesn't matter which of the two is moving.
  qInv.copy(N.quaternion).invert();
  dA.copy(bladeA).sub(N.position).applyQuaternion(qInv).divideScalar(d.s);
  dB.copy(h.tip).sub(N.position).applyQuaternion(qInv).divideScalar(d.s);
  const st = d.draw;
  const now = performance.now();
  if (!st || st.h !== h || now - st.at > 150) { d.draw = { h, at: now, a: dA.clone(), b: dB.clone(), x: 0, from: null }; return 0; }
  const n = Math.max(1, Math.min(30, Math.ceil(Math.max(dA.distanceTo(st.a), dB.distanceTo(st.b)) / 0.015)));
  let near = 0;
  for (let i = 1; i <= n; i++) {
    dP.lerpVectors(st.a, dA, i / n); dQ.lerpVectors(st.b, dB, i / n);
    const d2 = segSeg(dP, dQ, TH_LO, TH_HI), k = segSeg.s;
    dC.lerpVectors(dP, dQ, k); dAx.subVectors(dQ, dP).normalize();
    const flat = Math.abs(dAx.y) < 0.75;
    if (flat && d2 < 0.2 * 0.2 && dC.y > -0.045 && dC.y < 0.065 && dC.z > -0.03) near = 1;
    if (!flat || d2 > 0.088 * 0.088) { st.x = 0; st.from = null; continue; }
    st.from ??= dC.z > -0.02 ? 'front' : 'back';
    // reaching round from behind can brush the back of the neck on the way: it counts from the front on
    if (st.from === 'back' && dC.z > 0.03) { st.from = 'front'; st.x = 0; }
    if (st.from === 'back' || (h.slit && h.slit.t < SLIT_T * 0.28)) continue;
    // how far the bit of edge that's touching has been drawn across
    const step = ((dA.x - st.a.x) * (1 - k) + (dB.x - st.b.x) * k) / n;
    if (Math.abs(step) * n / Math.max(dt, 1e-4) > 0.25) st.x += step;
    if (Math.abs(st.x) > 0.055) { d.draw = null; return cutThroat(h, d) ? 2 : near; }
  }
  st.a.copy(dA); st.b.copy(dB); st.at = now;
  return near;
}
function cutThroat(h, d) {
  const alive = d.alive;
  if (!d.slitThroat()) return false;
  d.sliceCd = 0.6;
  const at = d.throatAt(new V3()), out = tv.set(0, 0.25, 1).applyQuaternion(d.neckMesh.quaternion).normalize().clone();
  // it opens all at once
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) gore.jet(d.throatAt(tv2, x), out, alive ? 14 : 5, alive ? 3.4 : 1.2, 0.3);
  backSpatter(at, h, alive ? 22 : 8);
  sfx.cut(at); sfx.squish(at);
  bloody(h, 0.2); h.drip = Math.min(8, (h.drip ?? 0) + 4); pulse(h, 1, 160);
  return true;
}
// Desktop: click with the crosshair on someone's neck, from any side, and your hand
// reaches round and draws the knife across.
function aimThroat() {
  const o = headPos(), end = new V3().copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(tq)).multiplyScalar(1.55).add(o);
  let best = null, bs = 2;
  for (const d of dummies) {
    if (!d.canCutThroat()) continue;
    const c = d.neckMesh.position;
    if (segSeg(o, end, c, c) < (0.085 * d.s) ** 2 && segSeg.s < bs) { bs = segSeg.s; best = d; }
  }
  if (!best) return false;
  desk.slit = { d: best, t: 0 };
  return true;
}
const thR = new V3(), thF = new V3(), thP = new V3(), thM = new THREE.Matrix4(), thQ = new THREE.Quaternion(), SLIT_T = 0.75;
function throatMove(h, dt) {
  const sl = h.slit, d = sl.d;
  sl.t += dt * world.scale;
  if (sl.t > SLIT_T || d.gone || !d.neckMesh.visible || h.held?.tool?.kind !== 'knife' || d.neckMesh.position.distanceTo(h.aimFrom) > 2.1) { h.slit = null; h.hasTip = false; return; }
  const u = sl.t / SLIT_T, ease = x => x * x * (3 - 2 * x), cl = x => Math.max(0, Math.min(1, x));
  const there = ease(cl(u / 0.3)) * (1 - ease(cl((u - 0.75) / 0.25))), drawn = ease(cl((u - 0.3) / 0.42));
  // along the throat, handle on whichever side your hand comes from
  thR.set(1, 0, 0).applyQuaternion(d.neckMesh.quaternion); thF.set(0, 0, 1).applyQuaternion(d.neckMesh.quaternion);
  if (thP.set(1, 0, 0).applyQuaternion(h.quat).dot(thR) < 0) thR.negate();
  const a = -0.06 + drawn * (0.12 + 0.07 * d.s);
  d.throatAt(thP).addScaledVector(thF, 0.012 * d.s).addScaledVector(thR, 0.19 + a + 0.12 * Math.sin(Math.PI * there));
  h.pos.lerp(thP, there);
  // the blade points back along the throat, edge towards it
  thM.makeBasis(dP.crossVectors(thF, thR), thF, thR);
  thQ.setFromRotationMatrix(thM).multiply(TOOL_TILT.setFromAxisAngle(X_AXIS, -GUNS.knife.tiltDesk));
  h.quat.slerp(thQ, there);
}
function melee(h, t, dt) {
  const def = t.def;
  bladeA.copy(t.a.pos).lerp(t.b.pos, def.blade);
  h.tip.copy(t.b.pos);
  if (!h.hasTip) { h.prevTip.copy(h.tip); h.hasTip = true; return; }
  tipVel.subVectors(h.tip, h.prevTip).divideScalar(Math.max(dt, 1e-4));
  const speed = tipVel.length();
  bladeDir.subVectors(t.b.pos, t.a.pos).normalize();
  const thrust = tipVel.dot(bladeDir);
  // the whoosh of a real swing (once per swing: re-armed when the blade slows down)
  if (speed < 1.6) h.swung = false;
  else if (!h.swung && speed > 3.4 && speed < 80 && !def.saw) {
    h.swung = true;
    sfx.swing(def.heavy || def.blunt || def.len > 0.75 ? 2 : def.len > 0.4 ? 1 : 0, speed);
  }
  if (speed > 2.8 && speed < 80) for (const rp of remotes.values()) {
    if (rp.hitCd > 0 || !rp.have || rp.dead) continue;
    let part = null;
    const arm = sweptLimb(rp, h, bladeA);
    if (segSeg(bladeA, h.tip, rp.head.position, rp.head.position) < 0.15 * 0.15) part = 'head';
    else if (arm) {
      rp.hitCd = 0.4;
      hurtPlayer(rp, (def.blunt ? 8 + def.dmg : 10 + def.dmg) , null, arm.limb, (LIMB_FORCE[t.kind] ?? 40) * Math.max(0.6, Math.min(1.5, speed / 6)), def.blunt ? 'blunt' : 'cut');
      gore.spray(h.tip, tv2.copy(tipVel).normalize(), def.blunt ? 5 : 14, 3, 0.6);
      def.blunt ? sfx.bash(h.tip) : sfx.cut(h.tip); bloody(h, 0.15); pulse(h, 1, 70);
      continue;
    }
    else if (segSeg(bladeA, h.tip, rp.body.neckBase, rp.body.hips.position) < 0.22 * 0.22) part = 'body';
    if (!part) continue;
    rp.hitCd = 0.4;
    const n = Math.min(70, (def.blunt ? 16 + def.dmg * 2 : 22 + def.dmg * 3) * (part === 'head' ? 1.5 : 1));
    hurtPlayer(rp, n, tv.copy(tipVel).normalize().multiplyScalar(def.blunt ? 2.5 : 1));
    gore.spray(h.tip, tv2.copy(tipVel).normalize(), def.blunt ? 5 : 12, 3, 0.6);
    def.blunt ? sfx.bash(h.tip) : sfx.cut(h.tip); bloody(h, 0.15); pulse(h, 1, 70);
  }
  const stab = !def.blunt && thrust > 1.4 && thrust > speed * 0.7;
  throats.clear();
  if (t.kind === 'knife' && speed < 80 && (h.ctrl || h.slit)) for (const d of dummies) {
    if (h.ctrl ? stab : d !== h.slit.d) { d.draw = null; continue; }
    if (drawBlade(h, d, dt)) throats.add(d);
  }
  if (h.slit) { h.prevTip.copy(h.tip); return; }   // that's all this move does
  if (speed > 1.4 && speed < 80) {
    for (const d of dummies) {
      const neck = throats.has(d);   // at the throat: not a slash to the head or chest behind it
      let hit = null, torso = false;
      for (const b of d.bones) {
        const head = b.name === 'head';
        if (head && (d.headGone || neck)) continue;
        const pa = head ? b.b.pos : b.a.pos, r = (head ? 0.12 : b.r) + 0.04;
        if (segSeg(bladeA, h.tip, pa, b.b.pos) < r * r || segSeg(h.prevTip, h.tip, pa, b.b.pos) < r * r) { hit = b; break; }
      }
      // the blade can catch an arm and still open the belly behind it
      const touch = !neck && !d.split && segSeg(bladeA, h.tip, d.p.pelvis.pos, d.p.neck.pos) < 0.2 * 0.2;
      if (touch) gutV.copy(bladeA).lerp(h.tip, segSeg.s);
      if (!hit && !neck && !d.split && (touch || segSeg(h.prevTip, h.tip, d.p.pelvis.pos, d.p.neck.pos) < 0.2 * 0.2)) torso = true;
      // A hard katana stroke goes clean through whatever it sweeps (the trunk, a
      // piece of one, the head) at whatever angle it was swung. Until it's through,
      // the stroke is remembered; a limb in the way is taken off where it was hit.
      const swept = def.halves && !stab && speed > 3.4 && !neck && strokeThrough(d, bladeA, h.tip, h, 'blade', dt);
      if (swept && (!hit || hit.name === 'head')) continue;
      if (!hit && !torso && !touch) continue;
      if (d.sliceCd > 0 || (!hit && !torso)) continue;
      if (!stab && speed < 2.8) continue;
      d.sliceCd = 0.25;
      if (d.open > 0 && !def.saw && MOVES.blow(d, def.blunt ? 'blunt' : 'blade', h, h.tip, tv.copy(tipVel).normalize(), speed)) { def.blunt ? sfx.bash(h.tip) : sfx.cut(h.tip); bloody(h, 0.6); backSpatter(h.tip, h, 24); continue; }   // [v71] they were open
      tv.copy(tipVel).normalize();
      const at = hit ? (hit.name === 'head' ? hit.b.pos : tv3.addVectors(hit.a.pos, hit.b.pos).multiplyScalar(0.5)) : h.tip;
      bloody(h, 0.15); pulse(h, 1, 70);
      if (stab) {
        gore.spray(h.tip, tv2.copy(bladeDir).negate(), 14, 3, 0.7);
        backSpatter(h.tip, h, 9);
        d.addWound(hit, h.tip, bladeDir, 'stab');
        d.stab(hit, tv2.copy(bladeDir).multiplyScalar(2));
        sfx.stab(h.tip);
        embedTool(t, d, hit, hit ? (hit.name === 'head' ? d.headMesh : hit.mesh) : d.torsoMesh);
        return;
      }
      if (def.blunt) {
        bluntHit(h, t, d, hit, tv.clone(), speed);
      } else {
        gore.spray(at, tv, 16, 4, 0.6); backSpatter(at, h, 9);
        d.addWound(hit, at, tv, 'slash', def.dmg >= 4);
        if (touch) { if (d.disembowel(gutV) && hit) d.addWound(null, gutV, tv, 'slash', def.dmg >= 4); }
        else if (!hit) d.disembowel(at);
        d.hit(hit, hit ? def.dmg : 3, tv2.copy(tv).multiplyScalar(2.5), at, { at: hit && hit.name !== 'head' ? tv3.copy(bladeA).lerp(h.tip, 0.5) : null });
        sfx.cut(at);
      }
    }
    const dh = MAPS[S.map]?.herd?.blade?.(bladeA, h.tip, h.prevTip, tipVel, { stab, speed, dmg: def.dmg, blunt: !!def.blunt, dir: bladeDir });   // (deer)
    if (dh) { bloody(h, 0.15); pulse(h, 1, 70); backSpatter(dh.at, h, 9); def.blunt ? sfx.bash(dh.at) : dh.stab ? sfx.stab(dh.at) : sfx.cut(dh.at); }
  }
  h.prevTip.copy(h.tip);
}

// Hammers and bats. What they land on caves in: skulls dent and then burst, ribs
// crack, limbs snap, hands and feet are pulped. The claw of the hammer goes in.
//              [how deep a dent, how wide, how hard on ribs, speed to break a limb, chance]
// how much pressure a solid swing puts on another player's (or your own) arm or leg
const LIMB_FORCE = { knife: 26, machete: 68, katana: 84, axe: 100, hammer: 78, bat: 62, sledge: 125, arm: 10, handsaw: 20, chainsaw: 90 };
const BLUNT = { arm: [0.004, 0.04, 0.1, 99, 0], heavy: [0.050, 0.060, 1.7, 3, 0.95], hammer: [0.034, 0.030, 0.95, 3.8, 0.65], bat: [0.024, 0.046, 0.75, 4.8, 0.6] };
function bluntHit(h, t, d, hit, dir, speed) {
  const def = t.def, head = hit?.name === 'head', ham = t.kind === 'hammer', [deep, wide, force, snapAt, odds] = BLUNT[def.heavy ? 'heavy' : ham ? 'hammer' : t.kind === 'arm' ? 'arm' : 'bat'];
  const A = head ? hit.b.pos : hit ? hit.a.pos : d.p.pelvis.pos, B = hit ? hit.b.pos : d.p.neck.pos;
  segSeg(bladeA, h.tip, A, B);
  const along = segSeg.t, at = bladeA.clone().lerp(h.tip, segSeg.s), k = Math.max(0.6, Math.min(1.5, speed / 6));
  if (ham && tv2.set(0, 1, 0).applyQuaternion(t.mesh.quaternion).dot(dir) > 0.4) {
    // swung claw first: two steel points, and then it's wrenched back out
    gore.spray(at, dir, 14, 3, 0.7); backSpatter(at, h, 14);
    d.addWound(hit, at, dir, 'stab', true);
    d.stab(hit, tv2.copy(dir).multiplyScalar(2.5));
    if (head && speed > 4.5) d.breakHead(at, dir);
    sfx.stab(at); if (head) sfx.snap(at, 0.8);
    return;
  }
  if (speed > 3.6) { gore.spray(at, dir, head ? 12 : 5, 3, 0.7); backSpatter(at, h, head ? 10 : 5); }
  d.hit(hit, def.dmg, tv2.copy(dir).multiplyScalar(Math.min(def.heavy ? 22 : 12, speed * (def.heavy ? 3 : 1.6))), at, { blunt: true });
  let dent = null;
  if (head) {
    if (def.heavy && speed > 8) { dent = 'burst'; d.explodeHead(); sfx.splat(at); sfx.squish(at); }
    else { const b = d.beat(hit, at, dir, speed, def.heavy ? 'heavy' : t.kind, false); dent = b?.steps ? 'dent' : null; if (b?.smashed) { sfx.splat(at); sfx.squish(at); } }   // [gore2]
    if (dent === 'dent' && d.alive && !d.boss && Math.random() < 0.3) { d.state = 'out'; d.outT = 6 + Math.random() * 5; }
  } else if (hit) {
    if (hit.extra && along > 0.84 && (def.heavy || ham) && speed > 3.4 && d.crushEnd(hit)) sfx.squish(at);
    else if (speed > snapAt && Math.random() < odds) d.breakBone(hit, along, def.heavy || Math.random() < 0.35);
  } else if (speed > 3.2 && d.crushTorso(at, dir, Math.min(0.012, deep * k * 0.4), wide * 1.35, force * k)) pulse(h, 1, 120);
  if (!head) d.beat(hit, at, dir, speed, def.heavy ? 'heavy' : t.kind, false);   // [gore2] (d.hit above took the health)
  d.vit.feel(def.heavy ? 0.4 : 0.2, hit);
  if (speed > 3.6) { if (def.heavy && speed > 5.5) d.fall(dir.x, dir.z, 2.5 + Math.random()); else d.stagger(dir.x, dir.z, (speed - 2) * (head ? 0.55 : 0.42) * (def.heavy ? 1.6 : 1)); }
  if (ham) { sfx.hammer(at, Math.min(1.2, 0.5 + speed * 0.1)); if (dent) sfx.snap(at, 0.7); } else sfx.bash(at, Math.min(1.2, 0.5 + speed * 0.1));
}

// ---- the hand saw. No swinging: lay the teeth on something and work it back
// and forth. Only the strokes cut. Skin and meat go easily; bone takes real work.
const swA = new V3(), swB = new V3(), swY = new V3(), swP = new V3(), swL = new V3(), swD = new V3(), swK = new V3(), swE = new V3(), swN = new V3();
const limbOf = (d, b) => b.name === 'head' ? d.neckMesh : b.mesh;
const limbR = (d, b) => b.name === 'head' ? d.neckR : b.r;
function handSaw(h, t, dt) {
  h.hasTip = false;
  swY.set(0, 1, 0).applyQuaternion(t.mesh.quaternion);
  swA.copy(t.a.pos).lerp(t.b.pos, t.def.blade).addScaledVector(swY, -0.047); swB.copy(t.b.pos).addScaledVector(swY, -0.047);   // the line of the teeth
  bladeDir.subVectors(swB, swA).normalize();
  const gap = (d, b) => {
    if (b.name === 'head') { const m = d.neckMesh; swK.set(0, -0.03 * d.s, 0).applyQuaternion(m.quaternion).add(m.position); swE.set(0, 0.04 * d.s, 0).applyQuaternion(m.quaternion).add(m.position); return Math.sqrt(segSeg(swA, swB, swK, swE)) - limbR(d, b); }
    return Math.sqrt(segSeg(swA, swB, b.a.pos, b.b.pos)) - limbR(d, b);
  };
  let cur = t.cutting;
  if (cur && (cur.d.gone || !cur.d.bones.includes(cur.bone) || !limbOf(cur.d, cur.bone)?.visible || gap(cur.d, cur.bone) > 0.06)) cur = t.cutting = null;
  if (!cur) {
    let best = 0.016;
    for (const d of dummies) for (const b of d.bones) {
      if (!limbOf(d, b)?.visible || (b.name === 'head' && (b.severed || d.headGone))) continue;
      const g = gap(d, b);
      if (g < best) { best = g; cur = t.cutting = { d, bone: b, last: null, rasp: 0, run: 0 }; }
    }
  }
  sawAccident(h, t, swA, swB, dt);
  if (!cur) { if (!sawPlayer(h, t, dt)) sawTrunk(h, t, dt); return; }
  const { d, bone } = cur, mesh = limbOf(d, bone);
  gap(d, bone); swP.lerpVectors(swA, swB, segSeg.s);
  // the blade as the limb sees it, so it doesn't matter which one is moving
  qInv.copy(mesh.quaternion).invert();
  swL.copy(swA).sub(mesh.position).applyQuaternion(qInv); swD.copy(bladeDir).applyQuaternion(qInv);
  const last = cur.last;
  cur.last = swL.clone();
  if (!last) return;
  const stroke = swE.subVectors(swL, last).dot(swD), go = Math.abs(stroke), speed = go / Math.max(dt, 1e-4);
  swK.copy(swP).sub(mesh.position).applyQuaternion(qInv);   // where it's touching
  const len = bone.name === 'head' ? 0.05 * d.s : bone.len, k = bone.kerf, across = Math.abs(swD.y) < 0.8;
  if (k && across && Math.abs(swK.y - k.y) < 0.09) {
    // the slot holds the blade, so the limb follows it
    swN.set(0, k.y, 0).applyQuaternion(mesh.quaternion).add(mesh.position);
    swE.subVectors(swP, swN); swE.addScaledVector(bladeDir, -swE.dot(bladeDir));
    swN.set(k.nx, 0, k.nz).applyQuaternion(mesh.quaternion);
    swE.addScaledVector(swN, -swE.dot(swN));
    if (swE.length() < 0.12) for (const p of bone.name === 'head' ? [d.p.neck, d.p.head] : [bone.a, bone.b]) if (!p.pinned) { p.pos.addScaledVector(swE, 0.3); p.prev.addScaledVector(swE, 0.26); }
  }
  if (speed < 0.12 || speed > 9 || !across) return;
  if (k && Math.abs(swK.y - k.y) > 0.06) return;   // one cut at a time in each limb
  let nx = swK.x, nz = swK.z, l = Math.hypot(nx, nz);
  if (l < 0.004) { swE.copy(swY).applyQuaternion(qInv); nx = swE.x; nz = swE.z; l = Math.hypot(nx, nz) || 1; }
  const got = d.saw(bone, k?.y ?? Math.max(-len * 0.44, Math.min(len * 0.44, swK.y)), nx / l, nz / l, go);
  if (!got) return;
  t.biting = SLIP;
  const out = swE.copy(bladeDir).multiplyScalar(Math.sign(stroke)).addScaledVector(UP, 0.35).clone();
  gore.jet(swP, out, go * 130, 1.3 + speed * 0.5, 0.45);
  if ((cur.run += go) > 0.22) { cur.run = 0; backSpatter(swP, h, 7); bloody(h, 0.03); }
  if ((cur.rasp += go) > 0.085) { cur.rasp = 0; sfx.rasp(got === 'bone', swP, speed); pulse(h, got === 'bone' ? 0.85 : 0.4, 30); }
  if (got === 'off') {
    t.cutting = null;
    sfx.snap(swP, 0.7); sfx.splat(swP); sfx.squish(swP); pulse(h, 1, 180);
    gore.spray(swP, UP, 26, 3, 1); backSpatter(swP, h, 20); bloody(h, 0.3); h.drip = 8;
  }
}
// another player's arm: the same back-and-forth work, until they pull away or it's through
function sawPlayer(h, t, dt) {
  for (const rp of remotes.values()) {
    const arm = limbNear(rp, swA, swB, 0.02);
    if (!arm || !isArm(arm.limb)) continue;
    const st = t.onPlayer?.rp === rp ? t.onPlayer : t.onPlayer = { rp, last: null, run: 0, rasp: 0 };
    if (st.last) {
      const go = Math.abs(swE.subVectors(swA, st.last).dot(bladeDir)), speed = go / Math.max(dt, 1e-4);
      swP.lerpVectors(swA, swB, arm.s);
      if (speed > 0.12 && speed < 9) {
        gore.jet(swP, swE.copy(bladeDir).addScaledVector(UP, 0.4).clone(), go * 110, 1.5, 0.5);
        if ((st.rasp += go) > 0.085) { st.rasp = 0; sfx.rasp(!!rp.body.inj?.[arm.limb].broken, swP, speed); pulse(h, 0.5, 30); }
        if ((st.run += go) > 0.2) { hurtPlayer(rp, 1.5, null, arm.limb, st.run * 85, 'cut'); st.run = 0; }
      }
    }
    st.last = (st.last ?? new V3()).copy(swA);
    return true;
  }
  t.onPlayer = null;
  return false;
}
// Across a trunk, a piece of one, or a head: every stroke opens it up a little
// more, and enough strokes go right through, along the line you've been sawing.
function sawTrunk(h, t, dt) {
  for (const d of dummies) {
    const tg = cutTargets(d).find(g => bladeInside(d, g, swA, swB));
    if (!tg) continue;
    const ctr = tg.head ? d.p.head.pos : tg.pc.whole ? null : tg.pc.solid.caps[0].a.pos;
    if (ctr) segSeg(swA, swB, ctr, tg.head ? ctr : tg.pc.solid.caps[0].b.pos); else segSeg(swA, swB, d.p.pelvis.pos, d.p.neck.pos);
    swP.lerpVectors(swA, swB, segSeg.s);
    const st = t.trunk?.mesh === tg.mesh ? t.trunk : t.trunk = { mesh: tg.mesh, last: null, run: 0, rasp: 0 };
    tg.mesh.updateMatrixWorld(true);
    swL.copy(swA).applyMatrix4(ctM.copy(tg.mesh.matrixWorld).invert());
    let go = 0;
    if (st.last) {
      go = Math.abs(swE.subVectors(swL, st.last).dot(swD.copy(bladeDir).applyQuaternion(qInv.copy(tg.mesh.getWorldQuaternion(ctQ)).invert()))) * d.s;
      const speed = go / Math.max(dt, 1e-4);
      if (speed > 0.12 && speed < 9) {
        gore.jet(swP, swE.copy(bladeDir).addScaledVector(UP, 0.4).clone(), go * 90, 1.4, 0.5);
        if ((st.rasp += go) > 0.085) { st.rasp = 0; sfx.rasp(false, swP, speed); pulse(h, 0.4, 30); }
        if ((st.run += go) > 0.4) {
          st.run = 0; backSpatter(swP, h, 6);
          if (tg.head) d.addWound(d.bone.head, swP, bladeDir, 'slash'); else if (tg.pc.whole) d.addWound(null, swP, bladeDir, 'slash');
          if (d.alive) { d.hp -= 8; d.hurtT = 1.2; d.aggro = true; if (d.hp <= 0) d.die(); else Dummy.say(d, 'hurtBad'); }
        }
      } else go = 0;
    }
    st.last = swL.clone();
    strokeThrough(d, swA, swB, h, 'hand', dt, go);
    return;
  }
  t.trunk = null;
}
// Desktop: point at a limb (or a neck) up close and hold the button, and your
// hand lays the saw across it and gets to work.
const smU = new V3(), smN = new V3(), smX = new V3(), smM = new THREE.Matrix4(), smQ = new THREE.Quaternion();
function sawMove(h, dt) {
  if (!h.trigger || paused) { h.sawing = null; return; }
  let s = h.sawing;
  if (!s) {
    const o = h.aimFrom, e = new V3().copy(NEG_Z).applyQuaternion(h.quat).multiplyScalar(1.8).add(o);
    let best = 2;
    for (const d of dummies) for (const b of d.bones) {
      if (!limbOf(d, b)?.visible || (b.name === 'head' && (b.severed || d.headGone))) continue;
      const neck = d.neckMesh.position, near = b.name === 'head' ? segSeg(o, e, neck, neck) : segSeg(o, e, b.a.pos, b.b.pos);
      if (near < (limbR(d, b) + 0.035) ** 2 && segSeg.s < best) { best = segSeg.s; s = { d, bone: b, at: b.name === 'head' ? 0.5 : Math.max(0.08, Math.min(0.92, segSeg.t)), t: 0, k: 0 }; }
    }
    if (!s) return;
    h.sawing = s;
  }
  const { d, bone } = s, mesh = limbOf(d, bone);
  if (d.gone || !d.bones.includes(bone) || !mesh.visible || (bone.name === 'head' && bone.severed) || (s.was !== undefined && s.was !== bone.len) || mesh.position.distanceTo(h.aimFrom) > 2.3) { h.sawing = null; h.trigger = false; return; }
  s.was = bone.len;
  s.t += dt * world.scale; s.k = Math.min(1, s.k + dt * 4);
  const axis = swD.set(0, 1, 0).applyQuaternion(mesh.quaternion), k = bone.kerf, y = k ? k.y : bone.name === 'head' ? 0.01 * d.s : (s.at - 0.5) * bone.len;
  smU.copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(smQ));
  if (k) { smN.set(k.nx, 0, k.nz).applyQuaternion(mesh.quaternion); smX.copy(smU); smU.crossVectors(smN, axis).normalize(); if (smU.dot(smX) < 0) smU.negate(); }
  else {
    smU.addScaledVector(axis, -smU.dot(axis));
    if (smU.lengthSq() < 0.05) { smU.set(1, 0, 0).applyQuaternion(smQ); smU.addScaledVector(axis, -smU.dot(axis)); }
    smU.normalize(); smN.crossVectors(axis, smU).normalize();
    if (smN.dot(smX.set(0.35, 1, 0).applyQuaternion(smQ)) < 0) smN.negate();   // from above, or from the right
  }
  const r = limbR(d, bone), reach = 0.27 + 0.105 * Math.sin(s.t * 10.5);
  swK.set(0, y, 0).applyQuaternion(mesh.quaternion).add(mesh.position).addScaledVector(smN, r * (1 - 2 * (k?.depth ?? 0)) + 0.047).addScaledVector(smU, -reach);
  h.pos.lerp(swK, s.k);
  smM.makeBasis(smX.crossVectors(smN, swE.copy(smU).negate()), smN, swE);
  smQ.setFromRotationMatrix(smM).multiply(TOOL_TILT.setFromAxisAngle(X_AXIS, -GUNS.handsaw.tiltDesk));
  h.quat.slerp(smQ, s.k);
}

// Chainsaw: no swing needed. Hold the trigger to rev it and whatever the bar
// touches gets chewed through a bit more every tenth of a second.
let sawLevel = 0, sawCutting = false;
// ---- the chainsaw's pull starter
// The cord handle sits on the left of the engine. Grab it with your free hand and
// yank: each good pull spins the engine over, and sooner or later it catches.
const CORD_AT = new V3(-0.064, 0.09, -0.08), CORD_OUT = new V3(-0.05, 0.078, -0.07);
function cordHandle(t, out) { return t.mesh.localToWorld(out.copy(CORD_AT)); }
const cordLine = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xd9d2c0 }));
const cordGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.034, 10).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1b1b1d }));
cordLine.visible = cordGrip.visible = false; scene.add(cordLine, cordGrip);
function pullCord(t) {
  if (t.engine === 'running') { sfx.sawCord?.(t.a.pos, 1); return; }
  t.pulls = (t.pulls ?? 0) + 1;
  const starts = Math.random() < [0.25, 0.45, 0.75, 1][Math.min(3, t.pulls - 1)];
  sfx.sawPull?.(t.a.pos, starts);
  if (starts) { t.engine = 'starting'; t.startT = 0.75; t.pulls = 0; }
  if (t.ownerHand) pulse(t.ownerHand, 0.7, 90);
}
function holdCord(h, held) {
  const t = held.tool;
  if (!t.held || t.held === h) { drop(h); return; }
  const at = cordHandle(t, tv), out = t.mesh.localToWorld(tv3.copy(CORD_OUT));
  const len = h.pos.distanceTo(out);
  // the cord runs out from the saw to your fist
  cordLine.visible = cordGrip.visible = true;
  cordLine.position.copy(out); cordLine.scale.set(1, Math.max(0.001, len), 1);
  cordLine.quaternion.setFromUnitVectors(UP, tv2.subVectors(h.pos, out).normalize());
  cordGrip.position.copy(h.pos); cordGrip.quaternion.copy(t.mesh.quaternion);
  const now = performance.now() / 1000;
  if (len < 0.1) { held.counted = false; held.t0 = now; }
  // a long, quick yank is a pull
  if (!held.counted && len > 0.34 && now - held.t0 < 0.7) { held.counted = true; pullCord(t); pulse(h, 0.8, 80); }
  if (len > 0.95) drop(h);   // that's as far as it goes
  held.out = len;
}
const sweepV = new V3();
function saw(h, t, dt) {
  h.hasTip = false;
  t.ownerHand = h;
  if (t.def.electric) { t.engine = 'running'; t.whine = 0; const w = t.mesh.userData.parts?.disc; if (w && h.trigger) { w.position.set(0, 0, -0.19 * (1 - 1)); w.rotation.x = 0; w.position.x = (Math.random() - 0.5) * 0.0016; } }   // [v71] the bone saw: no cord, no idling
  if (t.engine !== 'running' && !sfx.sawReady?.()) t.engine = 'running';   // (no engine recordings loaded: no starting it either)
  if (t.engine !== 'running') {
    // not running: on desktop a click gives the cord a pull (in VR you pull it with your other hand)
    if (t.engine === 'starting') { if ((t.startT -= dt) <= 0) t.engine = 'running'; else sawLevel = Math.max(sawLevel, 1); }
    else if (!inVR && h.trigger && !h.wasTrigger) pullCord(t);
    h.wasTrigger = h.trigger; t.biting = 0;
    return;
  }
  h.wasTrigger = h.trigger;
  // how fast the bar is moving, for sweep cuts
  if (h.sawPrev) { tv.subVectors(t.b.pos, h.sawPrev).divideScalar(Math.max(dt, 1e-4)); h.sawVel.lerp(tv, 0.5); }
  else { h.sawPrev = new V3(); h.sawVel = new V3(); }
  h.sawPrev.copy(t.b.pos); sweepV.copy(h.sawVel);
  if (!h.trigger) { if (!t.def.electric) sawLevel = Math.max(sawLevel, 1); t.biting = t.turn = 0; t.caught = t.deskCaught = t.acA = t.acB = t.looked = null; return; }
  if (!t.def.electric) sawLevel = 2; else t.whine = 2;   // [v71]
  t.recoil = 0.02 + Math.random() * 0.03;   // rattle
  if ((h.sawBuzz = (h.sawBuzz ?? 0) - dt) <= 0) { h.sawBuzz = 0.08; pulse(h, 0.45, 60); }
  bladeA.copy(t.a.pos).lerp(t.b.pos, t.def.blade);
  bladeDir.subVectors(t.b.pos, t.a.pos).normalize();
  sawAccident(h, t, bladeA, t.b.pos, dt);
  for (const rp of remotes.values()) {
    const arm = limbNear(rp, bladeA, t.b.pos, 0.02);
    if (!arm) continue;
    sawCutting = true;
    if (rp.hitCd > 0) continue;
    rp.hitCd = 0.12;
    hurtPlayer(rp, 2.5, null, arm.limb, 19, 'cut');
    gore.spray(tv3.copy(bladeA).lerp(t.b.pos, arm.s), UP, 12, 4, 0.9); bloody(h, 0.05);
  }
  for (const d of dummies) {
    let hit = null, torso = false;
    for (const b of d.bones) {
      const head = b.name === 'head';
      if (head && d.headGone) continue;
      const r = (head ? 0.12 : b.r) + 0.04;
      if (segSeg(bladeA, t.b.pos, head ? b.b.pos : b.a.pos, b.b.pos) < r * r) { hit = b; break; }
    }
    const limbS = segSeg.s;
    // the bar can be on an arm and in the trunk at the same time
    const touch = !d.split && segSeg(bladeA, t.b.pos, d.p.pelvis.pos, d.p.neck.pos) < 0.2 * 0.2;
    const trunkS = segSeg.s;
    if (!hit && touch) torso = true;
    // held in, the chain eats its way through, along whatever line you hold it to
    const inside = strokeThrough(d, bladeA, t.b.pos, h, 'chain', dt);
    if (!hit && !torso && !inside) continue;
    sawCutting = true; t.biting = SLIP;
    if (d.sliceCd > 0) continue;
    d.sliceCd = 0.1;
    // where on the bar it's biting
    const at = tv3.copy(bladeA).lerp(t.b.pos, hit ? limbS : trunkS);
    tv.set(Math.random() - 0.5, 0.6 + Math.random(), Math.random() - 0.5).normalize();
    gore.spray(at, tv, 14, 5, 0.9); backSpatter(at, h, 6);
    d.addWound(hit, at, bladeDir, 'slash');
    const onHead = hit?.name === 'head';
    if (onHead && !d.split) { d.hp -= 30; d.hurtT = 1; if (d.hp <= 0) d.die(); }
    else d.hit(hit, 1.6, tv2.copy(bladeDir).multiplyScalar(0.6), at, { at: hit ? at : null });
    bloody(h, 0.06);
  }
}

// The blade is in them but still in your hand. Pull back hard enough and it
// comes out; move gently and you drag them about on it; let go and it stays in.
function embedTool(t, d, bone, mesh) {
  const anchor = tv.copy(h_tip(t)).addScaledVector(bladeDir, -0.05);
  qInv.copy(mesh.quaternion).invert();
  t.embed = {
    d, mesh,
    body: anchor.clone().sub(mesh.position).applyQuaternion(qInv),   // the spot on them
    blade: t.mesh.worldToLocal(anchor.clone()),                       // the same spot on the blade
    parts: bone ? (bone.name === 'head' ? [d.p.head] : [bone.a, bone.b]) : [d.p.chest, d.p.pelvis, d.p.neck],
  };
  gore.emitter(t.b, 4, 22);
}
function h_tip(t) { return t.b.pos; }
const embA = new V3(), embB = new V3();
function updateEmbed(h, t) {
  const e = t.embed;
  if (e.d.gone || !e.mesh.visible) { t.embed = null; return; }
  embA.copy(e.body).applyQuaternion(e.mesh.quaternion).add(e.mesh.position);
  embB.copy(e.blade); t.mesh.localToWorld(embB);
  const pull = embB.sub(embA);
  if (pull.length() > 0.2) yankOut(h, t);
  else for (const p of e.parts) {
    if (p.pinned) continue;
    p.pos.addScaledVector(pull, 0.3); p.prev.addScaledVector(pull, 0.22);
  }
}
function yankOut(h, t) {
  const e = t.embed;
  if (!e) return;
  embA.copy(e.body).applyQuaternion(e.mesh.quaternion).add(e.mesh.position);
  const pull = embB.subVectors(t.a.pos, embA);
  {
    t.embed = null;
    gore.spray(embA, tv.copy(pull).normalize(), 20, 3.5, 0.6); gore.emitter(e.parts[0], 3, 25);
    e.d.bleeding += 0.5; e.d.sliceCd = 0.4; sfx.squish(); bloody(h, 0.2); pulse(h, 0.8, 60);
  }
}

// leave tool t embedded in a dummy's body part (mesh) and take it out of the hand
function stickTool(t, d, mesh, h) {
  const pos = tv.copy(t.a.pos).addScaledVector(bladeDir, 0.08);
  qInv.copy(mesh.quaternion).invert();
  t.stuck = { d, mesh, lp: pos.clone().sub(mesh.position).applyQuaternion(qInv), lq: qInv.clone().multiply(t.mesh.quaternion) };
  h.held = null; t.held = null; h.hasTip = false;
  gore.emitter(t.b, 4, 22);
}
// ---------------------------------------------------------------- cut anywhere
// A katana, chainsaw or hand saw going through a trunk (or a piece of one) or a
// head is remembered in that part's own space. Once the blade has gone most of the
// way across it, the part is cut along the flat the blade swept, at whatever angle
// and wherever that was. Saws eat their way in: a chainsaw by itself while it's
// held there, a hand saw a little with every stroke.
const ctA = new V3(), ctB = new V3(), ctM = new THREE.Matrix4(), ctQ = new THREE.Quaternion(), ctV = new V3();
function cutTargets(d) {
  const out = d.trunkPieces().map(pc => ({ mesh: pc.mesh, pc, head: false }));
  if (d.canCutHead()) out.push({ mesh: d.headMesh, pc: null, head: true });
  return out;
}
function bladeInside(d, tg, a, b) {
  if (tg.head) return segSeg(a, b, d.p.head.pos, d.p.head.pos) < (0.125 * d.s) ** 2;
  if (tg.pc.whole) return segSeg(a, b, d.p.pelvis.pos, d.p.neck.pos) < (0.19 * d.s) ** 2;
  const c = tg.pc.solid.caps[0];
  return segSeg(a, b, c.a.pos, c.b.pos) < (c.r + 0.05) ** 2;
}
const stillThere = (d, tg) => tg.mesh.parent && (tg.head ? d.canCutHead() : tg.pc.whole ? !d.split && d.torsoMesh.visible : d.pieces?.includes(tg.pc));
// mode: 'blade' | 'chain' | 'hand'; sink: how far a hand saw's strokes just took it in (metres)
function strokeThrough(d, a, b, h, mode, dt, sink = 0) {
  if (!Dummy.gore.sever) return false;
  score.feel(mode === 'blade' ? 'cut' : 'saw', dt);
  const now = performance.now() / 1000;
  let inside = false;
  d.strokes ??= new Map();
  for (const tg of cutTargets(d)) {
    if (!bladeInside(d, tg, a, b)) continue;
    inside = true;
    if (now < (d.cutFail ?? 0)) continue;   // it just failed to go through here: don't keep trying every frame
    tg.mesh.updateMatrixWorld(true);
    ctM.copy(tg.mesh.matrixWorld).invert();
    let st = d.strokes.get(tg.mesh);
    if (!st || now - st.last > (mode === 'blade' ? 0.12 : 1.5)) { st = { tg, segs: [], sink: 0, mode, hand: h, last: now }; d.strokes.set(tg.mesh, st); }
    st.last = now; st.tg = tg; st.hand = h;
    st.segs.push([ctA.copy(a).applyMatrix4(ctM).clone(), ctB.copy(b).applyMatrix4(ctM).clone()]);
    if (st.segs.length > 120) st.segs.splice(1, 1);   // (the first one says where it went in)
    if (mode === 'chain') st.sink += dt * (tg.head ? 0.3 : 0.34) / d.s;
    if (mode === 'hand') st.sink += sink * (tg.head ? 0.05 : 0.016) / d.s;   // about 4-5 m of sawing through a body, 3 through a head
    const cut = strokePlane(st);
    if (cut && cut.cov >= 0.85) { d.strokes.delete(tg.mesh); doCut(d, st, cut); }
  }
  return inside;
}
// the flat the blade has swept through the part, and how much of the way across it got
function strokePlane(st) {
  const segs = st.segs, n = segs.length, bd = new V3(), c = new V3();
  for (const [A, B] of segs) { bd.add(ctV.subVectors(B, A).normalize()); c.add(A).add(B); }
  if (bd.lengthSq() < 1e-8) return null;
  bd.normalize(); c.multiplyScalar(1 / (2 * n));
  const mid = i => segs[i][0].clone().add(segs[i][1]).multiplyScalar(0.5), m0 = mid(0);
  const sw = mid(n - 1).sub(m0);
  // a saw sinks in towards the middle of the part from where it went in
  const inward = m0.clone().negate(); inward.addScaledVector(bd, -inward.dot(bd));
  if (st.sink > 0 && inward.lengthSq() > 1e-6) sw.addScaledVector(inward.normalize(), st.sink);
  sw.addScaledVector(bd, -sw.dot(bd));
  if (sw.length() < 0.012) return null;
  const u = sw.normalize(), nrm = new V3().crossVectors(bd, u).normalize();
  let b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < n; i++) { const v = mid(i).dot(u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  // how far the part reaches across, along that flat
  const P = st.tg.mesh.geometry.attributes.position, near = st.tg.head ? 0.03 : 0.02, cd = c.dot(nrm);
  let s0 = Infinity, s1 = -Infinity;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (Math.abs(x * nrm.x + y * nrm.y + z * nrm.z - cd) > near) continue;
    const t = x * u.x + y * u.y + z * u.z; if (t < s0) s0 = t; if (t > s1) s1 = t;
  }
  if (!(s1 - s0 > 0.02)) return null;
  // a saw only counts how deep its teeth have really gone, plus however far it was dragged across
  if (st.mode !== 'blade') return { n: nrm, c, u, cov: Math.min(1, (st.sink + Math.max(0, Math.min(b1, s1) - Math.max(b0, s0))) / (s1 - s0)) };
  return { n: nrm, c, u, cov: (Math.min(b1, s1) - Math.max(b0, s0)) / (s1 - s0) };
}
function doCut(d, st, cut) {
  if (!stillThere(d, st.tg)) return false;
  const m = st.tg.mesh; m.updateMatrixWorld(true);
  const cW = cut.c.clone().applyMatrix4(m.matrixWorld), nW = cut.n.clone().applyQuaternion(m.getWorldQuaternion(ctQ)).normalize();
  const ok = st.tg.head ? d.cutHead(nW, cW) : d.cutTrunk(st.tg.pc, nW, cW);
  if (!ok) d.cutFail = performance.now() / 1000 + 0.6;
  if (ok) { sfx.slice(); sfx.splat(); pulseAll(1, 150); if (st.hand) { bloody(st.hand, 0.4); backSpatter(cW, st.hand, 12); } d.sliceCd = 0.3; }
  return ok;
}
// strokes that have left the body: a blade that got most of the way through still
// cuts; one that didn't leaves a deep slash where it went
function resolveStrokes() {
  const now = performance.now() / 1000;
  for (const d of dummies) {
    if (!d.strokes?.size) continue;
    for (const [key, st] of d.strokes) {
      if (now - st.last < (st.mode === 'blade' ? 0.08 : 1.5)) continue;
      d.strokes.delete(key);
      if (st.mode !== 'blade' || !stillThere(d, st.tg)) continue;
      const cut = strokePlane(st);
      if (!cut) continue;
      if (cut.cov >= 0.6 && doCut(d, st, cut)) continue;
      const m = st.tg.mesh, at = cut.c.clone().applyMatrix4(m.matrixWorld), dir = cut.u.clone().applyQuaternion(m.getWorldQuaternion(ctQ));
      gore.spray(at, dir, 18, 4, 0.7);
      if (st.tg.head) { d.addWound(d.bone.head, at, dir, 'slash', true); d.hp -= 70; d.hurtT = 1.2; if (d.hp <= 0) d.die(); else Dummy.say(d, 'hurtBad'); }
      else if (st.tg.pc.whole) { d.addWound(null, at, dir, 'slash', true); d.disembowel(at); d.hit(null, 3, dir.multiplyScalar(2), at); }
      sfx.cut(at);
    }
  }
}
function updateStuck(t) {
  const st = t.stuck;
  if (st.d.gone || !st.mesh.visible || (st.mesh === st.d.headMesh && st.d.headGone)) {
    t.stuck = null; t.a.pinned = t.b.pinned = false;
    return;
  }
  t.mesh.quaternion.copy(st.mesh.quaternion).multiply(st.lq);
  t.mesh.position.copy(st.lp).applyQuaternion(st.mesh.quaternion).add(st.mesh.position);
  t.a.pos.copy(t.mesh.position); t.b.pos.copy(NEG_Z).applyQuaternion(t.mesh.quaternion).multiplyScalar(t.def.len).add(t.a.pos);
  t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
}

// fists (and open hands) shove particles around
// [body2] An empty hand against somebody: it pushes the spot it touches, and a hard one's a punch. (The rules are the old ones.)
const touchP = new V3();
function touchPeople(h, speed) {
  const n0 = speed > 2 ? 3 : 1;
  for (const dm of dummies) {
    if (dm.asleep || dm.gone || dm.p.chest.pos.distanceToSquared(h.pos) > 3.5 && dm.p.pelvis.pos.distanceToSquared(h.pos) > 3.5) continue;
    if (speed < 2.2 && dm.vit.cut && dm.vit.atHole(h.pos)) { const o = dm.vit.organAt(h.pos); if (o !== h.feels) { h.feels = o; if (o) pulse(h, 0.35, 30); } continue; }   // reaching in, not pushing   [gore2] (a tick when there's something to close your hand on)
    let n = null; for (let i = 1; i <= n0 && !n; i++) n = MU.touch(dm, touchP.copy(h.prevPos).lerp(h.pos, i / n0), 0.055);
    if (!n) continue;
    MU.press(n, Math.min(0.05, 0.055 - n.dist));
    const front = n.kind === 'trunk' && tv.subVectors(n.at, dm.p.chest.pos).dot(tv3.set(0, 0, 1).applyQuaternion(dm.torsoMesh.quaternion)) > 0.02 && n.at.y > dm.p.pelvis.pos.y + 0.22 * dm.s;
    if (front && speed > (dm.fight ? 6 : 3) && (!dm.folk || h.gripV > 0.6) && h.vel.dot(n.n) < -2 && !dm.heartOut && !dm.split && dm.torsoMesh.visible && h.trigger) {   // (reach in and pull the heart: hold the trigger)
      const heart = dm.ripHeart();
      if (heart) { heart.pinned = true; h.held = { type: 'particle', p: heart }; sfx.splat(); sfx.squish(); pulse(h, 1, 160); bloody(h, 0.6); h.punchCd = 0.5; return true; }
    }
    if (dm.folk && dm.alive && !(h.gripV > 0.6 && speed > 2.8)) {
      if (speed > 0.8 && (dm.brushT ?? 0) < performance.now()) { dm.brushT = performance.now() + 500; dm.stagger(h.vel.x, h.vel.z, Math.min(0.5, speed * 0.12)); }
      continue;
    }
    if (speed <= 2.2 || h.punchCd > 0) { if (dm.alive && speed > 0.9 && -h.vel.dot(n.n) > 0.8 && (h.shoveT ?? 0) < performance.now()) { h.shoveT = performance.now() + 350; MU.shove(dm, h.vel.x, h.vel.z, speed * 0.75); } continue; }   // an open-handed shove
    h.punchCd = 0.25; const head = n.kind === 'head', limb = n.kind === 'limb' ? n.bone : null, at = n.at.clone();
    if (dm.open > 0 && MOVES.blow(dm, 'fist', h, at, tv.copy(h.vel).normalize(), speed)) { sfx.punch(8, head, at); sfx.splat(at); bloody(h, 0.8); backSpatter(at, h, 24); return false; }   // [v71]
    dm.aggro = true; if (dm.fight) { dm.stun = Math.min(0.9, dm.stun + 0.25 + speed * 0.04); fighterRocked(dm, speed, head); }
    const blow = MU.strike(dm, head || limb ? n.bone : null, at, tv.copy(h.vel).normalize().clone(), speed, 'fist');
    if (blow?.steps) { bloody(h, 0.25); pulse(h, 1, 120); }
    if (limb && !limb.broken && !limb.severed && (speed > 6.5 ? Math.random() < 0.4 : speed > 3.4 && (MU.gripped(limb.a) || MU.gripped(limb.b)))) dm.breakBone(limb, 0.5, Math.random() < 0.3);
    else if (dm.alive && dm.hp > 0 && dm.state !== 'out') Dummy.say(dm, 'punched');
    if (speed > 3.2) { gore.spray(at, tv.copy(h.vel).normalize(), head ? 10 : 4, 3, 0.7); bloody(h, 0.2); }
    if (dm.hp <= 0 && dm.alive) dm.die();
    sfx.punch(speed, head, at); pulse(h, 1, 70); return false;
  }
  return false;
}
// what it sounds like when they're put into a wall, the floor, or each other
MU.MU_HIT.on = (d, bone, at, dir, speed, how) => { if (how === 'wall' || how === 'floor' || how === 'body') sfx.punch(Math.min(9, speed), bone?.name === 'head', at); };
// A knee into somebody you've got by the head, and boots on somebody who's down.
let wasAir = 0, kneeCd = 0, bootX = 0, bootZ = 0, bootV = 0;
function kneeAndBoot(dt) {
  if (!MU.BODY2.on || P.dead) return; kneeCd -= dt; const head = headPos();
  if (P.onGround && wasAir > 0.12) {
    for (const d of dummies) {
      if (d.asleep || d.gone || Math.abs(d.p.pelvis.pos.x - head.x) > 1.5 || Math.abs(d.p.pelvis.pos.z - head.z) > 1.5) continue;
      const n = MU.touch(d, touchP.set(head.x, P.y + 0.14, head.z), 0.24); if (!n || n.at.y > P.y + 0.5) continue;
      const v = Math.min(8, 2.5 + wasAir * 6), at = n.at.clone(); MU.strike(d, n.bone, at, new V3(0, -1, 0), v, 'stomp'); sfx.punch(v, n.kind === 'head', at); if (d.alive && d.state !== 'out') Dummy.say(d, 'punched'); if (d.hp <= 0 && d.alive) d.die(); break;
    }
  }
  // [gore2] walking on what's been dropped: it bursts under your boot (standing still next to it does nothing)
  bootV = bootV * 0.8 + 0.2 * Math.hypot(head.x - bootX, head.z - bootZ) / Math.max(dt, 0.001); bootX = head.x; bootZ = head.z;
  if (P.onGround && (wasAir > 0.12 || bootV > 0.5 && bootV < 12)) for (const d of dummies) if (!d.gone && d.organs.length) for (const o of d.organs) {
    const q = o.p.pos; if (o.p.name !== 'organ' || o.p.pinned || q.y > P.y + 0.12 || q.y < P.y - 0.1 || (q.x - head.x) ** 2 + (q.z - head.z) ** 2 > 0.0225) continue;
    const at = q.clone(); if (d.crushOrgan(o.p)) { sfx.squish(at); sfx.splat(at); } break;
  }
  wasAir = P.onGround ? 0 : wasAir + dt;
  if (kneeCd > 0) return;
  for (const h of hands()) {
    const g = h.held?.grip; if (!g || g.loose || (g.kind !== 'head' && g.kind !== 'neck') || h.vel.length() < 2.2) continue;
    camera.getWorldDirection(tv); tv.y = 0; tv.normalize(); touchP.set(head.x, rig.position.y + 0.72, head.z).addScaledVector(tv, 0.28); const q = g.d.p.head.pos;
    if (q.distanceTo(touchP) > 0.26) continue; tv2.subVectors(touchP, q).normalize(); const v = h.vel.dot(tv2); if (v < 1.6) continue;
    kneeCd = 0.5; const sp = Math.min(8, v * 1.1 + 2), at = q.clone().addScaledVector(tv2, 0.1 * g.d.s); MU.strike(g.d, g.d.bone.head, at, tv2.clone().negate(), sp, 'knee'); sfx.punch(sp, true, at); pulse(h, 1, 90); if (g.d.alive && g.d.state !== 'out') Dummy.say(g.d, 'punched'); if (g.d.hp <= 0 && g.d.alive) g.d.die();
  }
}
function pushHands() {
  for (const h of hands()) {
    if (!h.active || h.held || h.lost || h.limp) continue;
    if (doors.count) doors.touch(h.pos, 0.06);   // a hand shoves a door
    const speed = h.vel.length();
    if (speed > 2.2 && h.punchCd <= 0) for (const rp of remotes.values()) {
      if (rp.hitCd > 0) continue;
      const arm = limbNear(rp, h.prevPos, h.pos, 0.06);
      const part = nearPlayer(rp, h.pos);
      if (arm && part !== 'head') {
        h.punchCd = 0.3; rp.hitCd = 0.3;
        hurtPlayer(rp, speed, null, arm.limb, speed * 5, 'blunt');
        sfx.punch(speed, false, h.pos); pulse(h, 1, 70);
        continue;
      }
      if (!part) continue;
      h.punchCd = 0.3; rp.hitCd = 0.3;
      hurtPlayer(rp, speed * (part === 'head' ? 3 : 2), tv.copy(h.vel).multiplyScalar(0.4));
      sfx.punch(speed, part === 'head', h.pos); pulse(h, 1, 70);
    }
    if (h.held) continue;
    if (MU.BODY2.on && touchPeople(h, speed)) continue;   // [body2]
    for (const p of world.particles) {
      if (p.pinned) continue;
      const isDummy = p.body instanceof Dummy;
      if (isDummy && MU.BODY2.on && !LOOSE.has(p.name)) continue;
      if (!isDummy && !p.grab) continue;
      if (isDummy && speed < 2.2 && !p.detached && p.body.vit.cut && p.body.vit.atHole(h.pos)) continue;   // reaching in, not pushing
      const dx = p.pos.x - h.pos.x, dy = p.pos.y - h.pos.y, dz = p.pos.z - h.pos.z;
      const rr = p.r + 0.07, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr || d2 < 1e-10) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, pen = rr - d;
      p.pos.x += nx * pen; p.pos.y += ny * pen; p.pos.z += nz * pen;
      const vn = h.vel.x * nx + h.vel.y * ny + h.vel.z * nz;
      if (vn > 0) { p.prev.x -= nx * vn * TICK * 0.9; p.prev.y -= ny * vn * TICK * 0.9; p.prev.z -= nz * vn * TICK * 0.9; }
      // A hard punch landing on the front of the chest tears the heart out into
      // your fist. (Any upper-chest point counts: the body gives way under the fist.)
      if (isDummy && speed > (p.body.fight ? 6 : 3) && (!p.body.folk || h.gripV > 0.6) && (p.name === 'chest' || p.name === 'lSh' || p.name === 'rSh' || p.name === 'neck')) {
        const dm = p.body;
        if (!dm.heartOut && !dm.split && dm.torsoMesh.visible) {
          tv.subVectors(dm.p.rSh.pos, dm.p.lSh.pos); tv2.subVectors(dm.p.neck.pos, dm.p.pelvis.pos); tv3.crossVectors(tv, tv2).normalize();   // body forward
          if (tv.subVectors(h.pos, dm.p.chest.pos).dot(tv3) > -0.03) {
            const heart = dm.ripHeart();
            if (heart) {
              heart.pinned = true; h.held = { type: 'particle', p: heart };
              sfx.splat(); sfx.squish(); pulse(h, 1, 160); bloody(h, 0.6); h.punchCd = 0.5;
              break;
            }
          }
        }
      }
      // Bystanders (a crowded club, a shop) only count it as a hit when it plainly is one: a
      // closed fist thrown hard. An open hand, a brush going past or a reach for something
      // just nudges them aside.
      if (isDummy && p.body.folk && p.body.alive && !(h.gripV > 0.6 && speed > 2.8)) {
        if (speed > 0.8 && (p.body.brushT ?? 0) < performance.now()) { p.body.brushT = performance.now() + 500; p.body.stagger(h.vel.x, h.vel.z, Math.min(0.5, speed * 0.12)); }
        continue;
      }
      if (isDummy && speed > 2.2 && h.punchCd <= 0) {
        const dm = p.body, head = p.name === 'head';
        h.punchCd = 0.25;
        dm.stun = dm.fight ? Math.min(0.9, dm.stun + 0.25 + speed * 0.04) : 1.2; dm.aggro = true;
        if (dm.fight) fighterRocked(dm, speed, head);
        // a limb that's being held still, or a really hard punch, and it goes
        const limb = head ? null : dm.bones.find(b => b.mesh && !b.broken && (b.b === p || (b.a === p && b.b.pinned)));
        const blow = dm.beat(head ? dm.bone.head : limb ?? null, h.pos, tv.copy(h.vel).normalize(), speed, 'fist');   // [gore2] what it does to them
        if (blow?.steps) { bloody(h, 0.25); pulse(h, 1, 120); }
        if (limb && !limb.broken && (speed > 6.5 ? Math.random() < 0.4 : speed > 3.4 && (limb.a.pinned || limb.b.pinned))) dm.breakBone(limb, 0.5, Math.random() < 0.3);
        else if (dm.alive && dm.hp > 0) Dummy.say(dm, 'punched');
        if (speed > 2.6) dm.stagger(h.vel.x, h.vel.z, (speed - 1.6) * (head ? 0.42 : 0.34));   // rocked back, stumbling; enough of them and they go over
        if (speed > 3.2) { gore.spray(p.pos, tv.copy(h.vel).normalize(), head ? 10 : 4, 3, 0.7); bloody(h, 0.2); }
        if (dm.hp <= 0) dm.die();
        sfx.punch(speed, head, p.pos); pulse(h, 1, 70);
      }
    }
  }
}

// ------------------------------------------------------------ player health + survival mode
const P = { hp: 100, dead: false, deadT: 0, flash: 0, lastHit: -99, y: 0, vy: 0, vx: 0, vz: 0, onGround: true };
const SV = { on: false, wave: 0, queue: 0, inter: 0, spawnT: 0, best: 0, kills: 0 };
try { SV.best = +(localStorage.getItem('goreLabBest') || 0); } catch { /* private mode */ }

// red wash over the view when hurt
const hurtMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0xb00000, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
hurtMesh.renderOrder = 998; hurtMesh.visible = false; hurtMesh.layers.set(EYES_ONLY); camera.add(hurtMesh);

// big text that floats in front of you: wave numbers, deaths
const bannerCanvas = document.createElement('canvas'); bannerCanvas.width = 1024; bannerCanvas.height = 320;
const bannerTex = new THREE.CanvasTexture(bannerCanvas); bannerTex.colorSpace = THREE.SRGBColorSpace;
const bannerMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6),
  new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, depthTest: false, depthWrite: false }));
bannerMesh.position.set(0, 0.28, -2.2); bannerMesh.renderOrder = 999; bannerMesh.visible = false; bannerMesh.layers.set(EYES_ONLY); camera.add(bannerMesh);
let bannerT = 0;
function banner(text, sub = '', secs = 2.5) {
  const g = bannerCanvas.getContext('2d');
  g.clearRect(0, 0, 1024, 320);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // long ones are shrunk to fit
  const fit = (str, px) => { g.font = `bold ${px}px Helvetica, Arial, sans-serif`; const w = g.measureText(str).width; if (w > 980) g.font = `bold ${Math.floor(px * 980 / w)}px Helvetica, Arial, sans-serif`; };
  fit(text, 150); g.lineWidth = 18; g.strokeStyle = '#14171c'; g.fillStyle = '#e8792b';
  g.strokeText(text, 512, 120); g.fillText(text, 512, 120);
  if (sub) {
    fit(sub, 54); g.lineWidth = 10; g.fillStyle = '#f2f4f7';
    g.strokeText(sub, 512, 255); g.fillText(sub, 512, 255);
  }
  bannerTex.needsUpdate = true; bannerT = secs; bannerMesh.visible = true;
}

// a small line along the bottom of your view, for what's happened to your arms and legs
const noteCanvas = document.createElement('canvas'); noteCanvas.width = 768; noteCanvas.height = 72;
const noteTex = new THREE.CanvasTexture(noteCanvas); noteTex.colorSpace = THREE.SRGBColorSpace;
const noteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.06), new THREE.MeshBasicMaterial({ map: noteTex, transparent: true, depthTest: false, depthWrite: false }));
noteMesh.renderOrder = 999; noteMesh.visible = false; noteMesh.layers.set(EYES_ONLY); camera.add(noteMesh);
let noteT = 0;
function note(text, secs = 3) {
  const g = noteCanvas.getContext('2d');
  g.clearRect(0, 0, 768, 72);
  let px = 34; g.font = `bold ${px}px Helvetica, Arial, sans-serif`;
  const w0 = g.measureText(text).width;
  if (w0 > 710) { px = Math.floor(px * 710 / w0); g.font = `bold ${px}px Helvetica, Arial, sans-serif`; }
  const w = g.measureText(text).width + 44;
  g.fillStyle = 'rgba(12,14,18,.72)'; g.beginPath(); g.roundRect(384 - w / 2, 6, w, 60, 16); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2f4f7'; g.fillText(text, 384, 37);
  noteTex.needsUpdate = true; noteT = secs; noteMesh.visible = true;
  noteMesh.position.set(0, inVR ? -0.46 : -0.72, -1.25);
}

// health + wave readout: on the face of the watch on your left wrist in VR (see watchFace), DOM bar on desktop
const wristCanvas = document.createElement('canvas'); wristCanvas.width = 256; wristCanvas.height = 256;
const wristTex = new THREE.CanvasTexture(wristCanvas); wristTex.colorSpace = THREE.SRGBColorSpace; wristTex.anisotropy = 4;
var watchFaceMat = new THREE.MeshBasicMaterial({ map: wristTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
var hudKey = '';
applyHands();
function drawHud() {
  const hp = Math.max(0, Math.ceil(P.hp));
  const left = SV.on ? SV.queue + dummies.filter(d => d.wave && d.alive).length : 0;
  const boss = SV.on && dummies.find(d => d.boss && d.alive);
  const info = BR.on ? brawlInfo() : SV.on ? (boss ? 'BOSS ' + Math.max(0, Math.round(boss.hp / boss.maxHp * 100)) + '%' : 'WAVE ' + SV.wave + (SV.inter > 0 ? ' incoming' : ' · ' + left + ' left')) : '';
  const key = hp + info + S.god;
  if (key === hudKey) return;
  hudKey = key;
  drawWatch(hp, info);
  $('hpFill').style.width = hp + '%'; $('hpFill').style.background = hp > 30 ? '#3fb950' : '#e5484d';
  $('hpText').textContent = S.god ? 'GOD MODE' : hp;
  $('waveInfo').textContent = info + (SV.on || !SV.best ? '' : 'Best wave ' + SV.best);
}

// The watch's screen: a ring that empties as you're hurt, your health big in the middle, kills or the wave under it.
// Drawn in the style of the watch you've got on (a backlit LCD, a steel diver's dial, a champagne gold dial).
function drawWatch(hp, info) {
  const g = wristCanvas.getContext('2d'), W = 256, c = W / 2, style = wornWatch(), lcd = style === 'digitalwatch', gold = style === 'goldwatch';
  const low = hp <= 30, col = S.god ? '#7fd4ff' : low ? '#ff3b3b' : hp <= 60 ? '#ffb020' : '#3fdc6a';
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W);
  // turned so it reads like a real watch with your wrist raised: left to right toward your fingers
  if (lcd) g.setTransform(1, 0, 0, 1, 0, 0); else g.setTransform(-1, 0, 0, -1, W, W);   // (checked from the eyes, wrist raised: the text reads along the forearm, top away from you)
  if (lcd) {   // grey-green backlit LCD
    const bg = g.createLinearGradient(0, 0, 0, W); bg.addColorStop(0, '#2a3a2c'); bg.addColorStop(1, '#162018'); g.fillStyle = bg; g.fillRect(0, 0, W, W);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(28, 58, 200, 30);
    g.fillStyle = col; g.fillRect(28, 58, 200 * Math.min(1, hp / 100), 30);
    g.strokeStyle = '#a8d8a8'; g.lineWidth = 3; g.strokeRect(28, 58, 200, 30);
    g.fillStyle = '#d8f4d0'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 22px Helvetica, Arial, sans-serif'; g.fillText('HEALTH', c, 34);
    g.font = 'bold 92px Helvetica, Arial, sans-serif'; g.fillStyle = low ? '#ff6a5a' : '#e8ffe0'; g.fillText(S.god ? 'GOD' : hp, c, 150);
    g.font = 'bold 24px Helvetica, Arial, sans-serif'; g.fillStyle = '#ffb070'; g.fillText(info || 'KILLS ' + fmtKills(), c, 222, 220);
  } else {
    g.fillStyle = gold ? '#d9c79a' : '#0d0f12'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    // minute track round the edge
    g.strokeStyle = gold ? '#6a5326' : '#cfd3d8';
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r0 = i % 5 ? 116 : 108; g.lineWidth = i % 5 ? 2 : 5; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * 124, c - Math.cos(a) * 124); g.stroke(); }
    // the health ring
    g.lineCap = 'round'; g.lineWidth = 14;
    g.strokeStyle = gold ? 'rgba(80,60,20,0.25)' : 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(c, c, 92, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(c, c, 92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, hp / 100)); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = gold ? '#2a1e0c' : '#f2f4f6'; g.font = 'bold 78px Helvetica, Arial, sans-serif'; g.fillText(S.god ? 'GOD' : hp, c, c + 4);
    g.font = 'bold 18px Helvetica, Arial, sans-serif'; g.fillStyle = gold ? '#5a4520' : '#9aa3ad'; g.fillText('HEALTH', c, c - 50);
    g.font = 'bold 19px Helvetica, Arial, sans-serif'; g.fillStyle = gold ? '#7a2a10' : '#ff9a50'; g.fillText(info || 'KILLS ' + fmtKills(), c, c + 56, 130);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  wristTex.needsUpdate = true;
}
// Put the screen on the watch you're wearing (on every left hand that has one: it's rebuilt with the hands)
function watchFace() {
  if (!watchFaceMat) return;   // (called while loading, before the screen's made: the applyHands after it does it)
  for (const h of [...vrHands, desk]) {
    const it = h.glove?.userData.items?.[wornWatch()];
    if (!it) continue;
    if (!it.visible) { it.visible = true; const sp = AV.GLOVES[wornGlove()], k = 1 + ((sp?.thick ?? 0) + 0.001) / 0.03; it.scale.set(k, k, 1); }   // (long gloves: the watch goes over the cuff, not under)
    let face = null; it.traverse(o => { if (o.name === 'dial' || o.name === 'screen') face = o; });
    if (!face || face.userData.hp) continue;
    const m = new THREE.Mesh(face.geometry, watchFaceMat); m.name = 'hpFace'; m.position.copy(face.position); m.quaternion.copy(face.quaternion); m.position.y += 0.0003; m.renderOrder = 2;
    face.parent.add(m); face.userData.hp = m;
  }
  hudKey = '';   // (redrawn in the new watch's style)
}
// limb: it landed on an arm or leg, and that never kills
function damagePlayer(n, limb = false) {
  if (!started || P.dead || S.god || freecam) return;
  n *= JOBS.armour(); JOBS.hurt(n);   // [v71]
  P.hp = limb ? Math.min(P.hp, Math.max(1, P.hp - n)) : P.hp - n; P.lastHit = performance.now() / 1000; P.flash = Math.min(0.75, 0.3 + n / 40);
  if (!limb) bodyWound(n);
  sfx.hurt(); pulseAll(0.8, 90); score.event('hurt', Math.min(1, n / 30));
  if (P.hp <= 0) { if (JOBS.second()) P.hp = 50; else playerDie(); }
}
// hit in the body: it sprays out of your front, and pumps for a few seconds
const chestV = new V3(), chestF = new V3();
function myChest() { const yaw = bodyYaw(); chestF.set(-Math.sin(yaw), 0.15, -Math.cos(yaw)).normalize(); return chestV.copy(headPos()).addScaledVector(UP, -0.42).addScaledVector(chestF, 0.12); }
function bodyWound(n) {
  if (!Dummy.gore.wounds || n < 4) return;
  P.leak = Math.min(8, Math.max(P.leak ?? 0, n * 0.14));
  ownBlood(() => { myChest(); gore.spray(chestV, chestF, Math.min(36, 8 + n * 0.6), 2.8, 0.6); gore.jet(chestV, chestF, Math.min(40, n), 3.2, 0.25); });
}
// An enemy's swing: often it lands on an arm you've got up, or a leg.
function enemyHit(d, wpn, n) {
  if (COOL.takesBlow(d, wpn && !wpn.def.blunt)) return;   // [v71] somebody you're holding got in the way
  const pr = MOVES.parry(d, wpn); if (pr === 'parry') return; if (pr === 'block') n *= 0.12;   // [v71] turned aside, or caught on whatever you're holding
  const r = Math.random(), limb = pr ? null : r < (wpn ? 0.45 : 0.3) ? closestLimb(d.p.chest.pos, true) : r < 0.6 ? (Math.random() < 0.5 ? 'll' : 'rl') : null;
  if (!limb || S.maim === false) { damagePlayer(n); return; }
  damagePlayer(n * 0.5, true);
  hurtLimb(limb, wpn ? (LIMB_FORCE[wpn.kind] ?? 30) * 0.8 : n * 2.3, wpn && !wpn.def.blunt ? 'cut' : 'blunt');
}

// ---- your arms and legs (the rules are in injury.js) -------------------------
const injuries = new Injuries(), limbName = l => ({ la: 'left arm', ra: 'right arm', ll: 'left leg', rl: 'right leg' })[l];
const handLimb = h => h.side === 'left' ? 'la' : 'ra';
const handFor = limb => [...vrHands, desk].find(h => (inVR ? h !== desk : h === desk) && handLimb(h) === limb);
// roughly the middle of a limb on a body, in the world
function limbPoint(body, limb, out) {
  const i = limb[0] === 'r' ? 1 : 0;
  if (!isArm(limb)) return limbEnds(body.legs[i][1], out, lnB), out.lerp(lnB, 0.2);
  return body.elbows ? out.copy(body.elbows[i]) : out.copy(body.torso.position);
}
// your own, whether or not you have the full body on
const myShoulder = new V3(), myElbow = new V3();
function myArm(limb) {
  const i = limb === 'ra' ? 1 : 0, side = i ? 1 : -1;
  if (avatar.g.visible && avatar.elbows) { myShoulder.copy(avatar.shoulders[i]); myElbow.copy(avatar.elbows[i]); return; }
  const yaw = bodyYaw(), head = headPos(), h = handFor(limb);
  myShoulder.set(head.x + Math.cos(yaw) * side * 0.17, head.y - 0.34, head.z - Math.sin(yaw) * side * 0.17);
  if (h?.active) myElbow.copy(h.pos).sub(myShoulder); else myElbow.set(0, -1, 0);
  if (myElbow.lengthSq() < 1e-4) myElbow.set(0, -1, 0);
  myElbow.setLength(0.3).add(myShoulder);
}
function myLimbPoint(limb, out) {
  if (isArm(limb)) { const h = handFor(limb); if (h?.active && !h.lost) return out.copy(h.pos); myArm(limb); return out.copy(myElbow); }
  const yaw = bodyYaw(), head = headPos(), s = limb[0] === 'r' ? 0.1 : -0.1;
  return out.set(head.x + Math.cos(yaw) * s, P.y + 0.5, head.z - Math.sin(yaw) * s);
}
const clV = new V3();
function closestLimb(at, arms = false) {
  let best = null, bd = Infinity;
  for (const l of LIMBS) {
    if (injuries.limb[l].off || (arms && !isArm(l))) continue;
    const d = myLimbPoint(l, clV).distanceTo(at);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
// Put one of them under pressure. by: the other player doing it, if it's one.
let squeezeT = 0;
function hurtLimb(limb, force, kind, by = null) {
  if (S.maim === false || !started || P.dead || S.god || freecam) return;
  const k = injuries.limb[limb], before = k.strain, got = injuries.press(limb, force, kind, Dummy.gore.sever);
  const h = isArm(limb) ? handFor(limb) : null, at = myLimbPoint(limb, new V3());
  if ((kind === 'cut' || kind === 'shot') && !k.off && Dummy.gore.wounds && force > 4) {   // anything sharp leaves it bleeding
    k.bleed = Math.max(k.bleed, Math.min(14, 2 + force * 0.1));
    ownBlood(() => gore.spray(at, UP, Math.min(26, 5 + force * 0.25), 2.8, 0.8));
  }
  if (!got) {
    // you can feel it coming, in time to pull away
    if (k.off || k.rest > 0) return;
    if (h) pulse(h, Math.min(1, 0.2 + k.strain / 110), 90); else pulseAll(0.4, 60);
    for (const mark of [35, 50, 75]) if (before < mark && k.strain >= mark) sfx.snap(at, 0.12 + mark / 500);
    if (by && kind === 'wrench' && performance.now() - squeezeT > 2600) { squeezeT = performance.now(); note(by + ' has your ' + limbName(limb) + '. Pull away!', 2); }
    return;
  }
  P.flash = 0.75; pulseAll(1, 260);
  if (got === 'break') {
    if (h) drop(h);
    sfx.snap(at); k.bleed = Math.max(k.bleed, 8);
    if (Dummy.gore.wounds) ownBlood(() => gore.spray(at, UP, 22, 2.8, 1));
    note('Your ' + limbName(limb) + ' is broken' + (by ? ' (' + by + ')' : ''));
  } else if (got === 'out') {
    if (h) drop(h);
    sfx.snap(at, 0.55); sfx.squish(at);
    note('Your ' + limbName(limb) + ' is dislocated. ' + (inVR ? 'Grab it and yank' : 'Press J to pop it back'), 4);
  } else limbOff(limb, at, by);
  if (net.on) send({ t: 'limb', l: limb, e: got });
}
function limbOff(limb, at, by) {
  const h = handFor(limb);
  if (h) drop(h);
  P.flash = 0.75; pulseAll(1, 260);
  myArm(limb);
  sfx.wrench(at); sfx.splat(at);
  ownBlood(() => { gore.spray(myElbow, UP, 60, 3.8, 1.1); gore.jet(myElbow, tv.subVectors(myElbow, myShoulder).normalize().clone(), 60, 4, 0.3); }); gore.gibs(myElbow, 3, undefined, 0.5);
  const t = dropArm(limb, myElbow, at);
  t.mine = limb;
  note('Your ' + limbName(limb) + ' is off' + (by ? ' (' + by + ')' : '') + '. ' + (inVR ? 'Grip the stump to slow the bleeding' : 'Pick it up and press J'), 4.5);
}
// Accidents. The saw slips off what it's cutting, or something of yours is in the way.
// It has to have been cutting something else within the last second or so: holding one
// against yourself does nothing. The hand saw gives you one bad cut and skips off. A
// running chainsaw grabs your arm and pulls itself through, skin, muscle, then bone,
// unless you yank free or let go of the trigger.
const SLIP = 1.1, acA = new V3(), acB = new V3(), acP = new V3(), acM = new V3(), acN = new V3(), acQ = new THREE.Quaternion();
const slipsOn = () => !paused && S.maim !== false && S.slips !== false && started && !P.dead && !S.god && !freecam && Dummy.gore.wounds;
// the line down the middle of each part of one of your limbs: fn(from, to, radius)
function alongLimb(limb, fn) {
  if (isArm(limb)) {
    const o = handFor(limb);
    if (!o?.active) return false;
    myArm(limb); acA.copy(myElbow);
    if (fn(acA, o.pos, 0.056)) return true;
    return fn(o.pos, acB.set(0, -0.02, -0.11).applyQuaternion(o.quat).add(o.pos), 0.062);   // the hand itself
  }
  const i = limb === 'rl' ? 1 : 0;
  if (avatar.g.visible) { for (const m of avatar.legs[i]) { limbEnds(m, acA, acB); if (fn(acA, acB, 0.08)) return true; } return false; }
  myLimbPoint(limb, acA); acB.copy(acA).setY(P.y + 0.08); acA.y = Math.max(acB.y + 0.1, headPos().y - 0.85);
  return fn(acA, acB, 0.085);
}
function sawAccident(h, t, a, b, dt) {
  const wasBiting = t.biting ?? 0, lastA = t.acA ??= a.clone(), lastB = t.acB ??= b.clone();
  t.biting = Math.max(0, wasBiting - dt); t.skip = Math.max(0, (t.skip ?? 0) - dt);   // (game seconds)
  if (!h.ctrl) {   // how far the view has just turned (kept up every frame, so it's never compared with an old one)
    camera.getWorldQuaternion(acQ);
    t.turn = paused || teleported || !t.looked ? 0 : (t.turn ?? 0) * Math.exp(-dt * 9) + t.looked.angleTo(acQ);
    (t.looked ??= new THREE.Quaternion()).copy(acQ);
  }
  const moved = Math.max(a.distanceTo(lastA), b.distanceTo(lastB)), steps = moved > 1 ? 1 : Math.min(12, Math.ceil(moved / 0.03) || 1);
  if (!slipsOn() || !t.biting || t.skip > 0) t.caught = t.deskCaught = null;
  else if (!h.ctrl) deskSlip(h, t, dt, wasBiting);
  else {
    let found = null;
    for (const limb of LIMBS) {
      if (injuries.limb[limb].off || found) continue;
      if (isArm(limb)) { const o = handFor(limb); if (!o?.active || o === h || t.support === o) continue; }   // a hand that's on the saw is behind the blade
      // everywhere the blade has been since the last frame, so a fast slip can't jump past
      alongLimb(limb, (A, B, r) => {
        for (let i = 1; i <= steps; i++) {
          acM.lerpVectors(lastA, a, i / steps); acN.lerpVectors(lastB, b, i / steps);
          if (segSeg(acM, acN, A, B) < r * r) { acP.lerpVectors(acM, acN, segSeg.s); found = { limb, u: segSeg.s }; return true; }
        }
        return false;
      });
    }
    if (!found) { if (t.caught && (t.clear += dt) > 0.25) t.caught = null; }   // (the blade jumps about)
    else if (t.def.handsaw) { if (moved / Math.max(dt, 1e-4) > 0.25) handSlip(t, found.limb, acP, moved / Math.max(dt, 1e-4)); }
    else chainCatch(h, t, found.limb, found.u, dt);
  }
  lastA.copy(a); lastB.copy(b);
}
// one slip, one cut: it takes cutting something else again before there can be another
function handSlip(t, limb, at, speed) {
  t.biting = 0; t.skip = 1.2; t.cutting = null;
  caughtLimb(limb, 0.30 + Math.min(0.4, speed * 0.10) + Math.random() * 0.08, false, at, 0, true);
}
function chainCatch(h, t, limb, u, dt) {
  const fresh = t.caught !== limb, k = injuries.limb[limb], o = isArm(limb) ? handFor(limb) : null;
  t.caught = limb; t.clear = 0; t.biting = Math.max(t.biting, 0.5);   // it won't let go by itself now
  if (fresh) {
    t.grace = 0.35; pulseAll(1, 160); sfx.cut(acP);
    gore.jet(acP, UP, 10, 2.2, 0.6);
    if (o) { o.snag = { t, by: h, u, off: new V3().subVectors(o.pos, acP) }; note('Your ' + limbName(limb) + ' is caught! Yank it out or let go of the trigger', 2.2); }
    else note('Careful! Your ' + limbName(limb) + ' is in the saw', 1.6);
    return;
  }
  if ((t.grace -= dt) > 0) return;
  // slower through the bone, and you can hear it
  const bone = k.cut > 0.42 && k.cut < 0.78;
  if ((t.grind = (t.grind ?? 0) - dt) <= 0) { t.grind = 0.11; bone ? sfx.rasp(true, acP, 4) : sfx.squish(acP); }
  caughtLimb(limb, Math.min(dt, 0.05) * (bone ? 0.75 : 1.3), Dummy.gore.sever, acP, dt, false);
  if (k.off) { t.caught = null; t.biting = 0; t.skip = 1.2; }
}
// Desktop has no second hand to get in the way: jerk the view while the saw's in
// something and it skips off into your other arm (or a leg).
function deskSlip(h, t, dt, wasBiting) {
  camera.getWorldQuaternion(acQ);
  acP.set(h.side === 'left' ? 0.16 : -0.16, -0.24, -0.5).applyQuaternion(acQ).add(headPos());
  if (t.deskCaught) { if (h.trigger) chainCatch(h, t, t.deskCaught, 0.5, dt); return; }
  if (!h.trigger || wasBiting < SLIP - 0.3 || t.turn < 0.55) return;
  const arm = h.side === 'left' ? 'ra' : 'la', limb = injuries.limb[arm].off ? (Math.random() < 0.5 ? 'll' : 'rl') : arm;
  t.turn = 0; h.sawing = null;
  if (t.def.handsaw) { h.trigger = false; handSlip(t, limb, acP, 2.5); }
  else { t.deskCaught = limb; chainCatch(h, t, limb, 0.5, dt); note('Your ' + limbName(limb) + ' is caught! Let go of the mouse button', 2.2); }
}
function caughtLimb(limb, amount, through, at, dt, once) {
  const h = isArm(limb) ? handFor(limb) : null, before = injuries.limb[limb].cut, got = injuries.catch(limb, amount, through);
  if (h) pulse(h, 1, 60); else pulseAll(0.8, 60);
  P.flash = Math.max(P.flash, 0.3);
  ownBlood(() => { gore.jet(at, UP, once ? 70 : 420 * dt, 3, 0.55); if (once) gore.spray(at, UP, 14, 2.6, 0.9); });
  if (once || got || Math.floor(before * 5) !== Math.floor(injuries.limb[limb].cut * 5)) { sfx.cut(at); damagePlayer(once ? 8 : 3, true); }
  if (got === 'off') limbOff(limb, at, null);
  else if (got || once) note('Your ' + limbName(limb) + (injuries.limb[limb].cut >= 0.5 ? ' is cut deep. It can barely hold on' : ' is cut'), 3);
  if ((got === 'half' || (once && injuries.limb[limb].cut >= 0.5)) && h?.held?.type === 'tool') drop(h);
  if (got === 'off' && net.on) send({ t: 'limb', l: limb, e: 'off' });
}
// blood coming out of you, rather than landing on you
function ownBlood(fn) { gore.own = true; try { fn(); } finally { gore.own = false; } }
// the arm itself, lying where it came off
function dropArm(limb, from, to) {
  const t = makeTool('arm', from.x, from.y, from.z);
  t.a.pos.copy(from); t.b.pos.copy(to).sub(from);
  if (t.b.pos.lengthSq() < 1e-4) t.b.pos.set(0, -1, 0);
  t.b.pos.setLength(t.def.len).add(from);
  for (const p of [t.a, t.b]) { p.prev.copy(p.pos); p.push(tv.set((Math.random() - 0.5) * 1.6, 1.4, (Math.random() - 0.5) * 1.6), world.dt); }
  if (limb === 'la') t.mesh.scale.x = -1;
  gore.emitter(t.a, 5, 25);
  return t;
}
// For trying out an injury (in CHEATS): it's just there, with nothing done to cause it.
function testArm(lost) {
  if (S.maim === false || !started || P.dead || freecam || (lost && !Dummy.gore.sever)) { sfx.beep(); return; }
  healMe();
  const h = handFor('la');
  if (h) drop(h);
  if (!lost) { injuries.catch('la', 0.6, false); note('Your left arm is limp. Close the menu to try it'); return; }
  const at = myLimbPoint('la', new V3());
  injuries.catch('la', 1, true); limbOff('la', at, null);
}
function healMe() {
  score.event('heal');
  const had = LIMBS.some(l => injuries.limb[l].off || injuries.limb[l].broken > 0 || injuries.limb[l].out > 0 || injuries.limb[l].cut > 0);
  injuries.heal(); P.leak = 0;
  for (const t of [...tools]) if (t.mine) { t.mine = null; removeTool(t); }
  for (const h of [...vrHands, desk]) { h.lost = h.limp = false; h.snag = null; if (h.held?.type === 'self') h.held = null; }
  deskArm();
  if (had && net.on) send({ t: 'limb', l: 'la', e: 'heal' });
}
function reattach(limb, t) {
  injuries.attach(limb);
  t.mine = null; removeTool(t);
  const h = handFor(limb); if (h) h.lost = false;
  deskArm();
  sfx.squish(myElbow); sfx.snap(myElbow, 0.4); pulseAll(1, 200);
  gore.spray(myElbow, UP, 16, 2, 1);
  note("Your arm's back on, but it's weak for now");
  if (net.on) send({ t: 'limb', l: limb, e: 'heal' });
}
// Back in its socket with a clunk.
function popArm(limb) {
  if (!injuries.popIn(limb)) return false;
  const h = handFor(limb), at = myLimbPoint(limb, new V3());
  if (h) { h.limp = false; h.hang = null; }
  for (const x of [...vrHands, desk]) if (x.held?.type === 'self' && x.held.limb === limb) x.held = null;
  sfx.snap(at, 0.9); sfx.thud(at); pulseAll(1, 220); P.flash = Math.max(P.flash, 0.35);
  note('Your ' + limbName(limb) + ' is back in its socket');
  deskArm();
  if (net.on) send({ t: 'limb', l: limb, e: 'in' });
  return true;
}
// Your good hand on your own bad arm. On a stump it slows the bleeding, a broken arm
// is steadier for it, and an arm that's out of its socket goes back with a yank.
function grabSelf(h) {
  if (!h.ctrl && !h.selfTest) return null;
  const limb = handLimb(h) === 'la' ? 'ra' : 'la', k = injuries.limb[limb], o = handFor(limb);
  if (k.off) { myArm(limb); return Math.sqrt(segSeg(h.pos, h.pos, myShoulder, myElbow)) < 0.14 && h.pos.distanceTo(myElbow) < 0.2 ? { type: 'self', limb, how: 'stump' } : null; }
  if (!(k.out > 0 || k.broken > 0 || k.cut > 0) || !o?.active) return null;
  if (o.held && k.out <= 0) return null;   // (two hands on a weapon does the same job)
  myArm(limb);
  const near = Math.min(Math.sqrt(segSeg(h.pos, h.pos, myElbow, o.pos)), Math.sqrt(segSeg(h.pos, h.pos, myShoulder, myElbow)));
  return near < 0.12 ? { type: 'self', limb, how: k.out > 0 ? 'out' : k.cut > 0 ? 'cut' : 'broken', off: new V3().subVectors(o.pos, h.pos), cd: 0.25 } : null;
}
const hsV = new V3();
function holdSelf(h, held, dt) {
  const k = injuries.limb[held.limb];
  if (held.how === 'stump') {
    myArm(held.limb);
    if (!k.off || h.pos.distanceTo(myElbow) > 0.32) { h.held = null; return; }
    if (k.bleed > 0) {
      k.bleed = Math.max(0, k.bleed - dt * 4);
      h.drip = Math.min(8, (h.drip ?? 0) + dt * 3); bloody(h, dt * 0.12);
      if (Math.random() < dt * 2) pulse(h, 0.25, 40);   // you can feel it pumping
    }
    return;
  }
  if (k.off || (held.how === 'out' ? k.out <= 0 : held.how === 'cut' ? k.cut <= 0 : k.broken <= 0)) { h.held = null; return; }
  if (held.how === 'cut') {
    // pressing on it: less blood, and it mends three times as fast
    const o = handFor(held.limb);
    if (!o || h.pos.distanceTo(o.pos) > 0.5) { h.held = null; return; }
    k.heal = Math.max(0.01, k.heal - dt * 2);
    if (k.bleed > 0) {
      k.bleed = Math.max(0, k.bleed - dt * 3);
      h.drip = Math.min(8, (h.drip ?? 0) + dt * 2); bloody(h, dt * 0.08);
      if (Math.random() < dt * 2) pulse(h, 0.2, 40);
      if (k.bleed === 0) note('The bleeding has stopped', 1.8);
    }
    return;
  }
  if (held.how === 'broken') { k.bleed = Math.max(0, k.bleed - dt * 3); const o = handFor(held.limb); if (!o || o.held || h.pos.distanceTo(o.pos) > 0.5) h.held = null; return; }
  // Out of its socket: it goes wherever you lift it, and a sharp pull does it. How fast
  // the hand moves compared with you, so walking about doesn't count.
  held.cd -= dt;
  const me = headPos();
  hsV.subVectors(h.pos, me);
  if (held.was && dt > 0) { const sp = hsV.distanceTo(held.was) / dt; held.sp = (held.sp ?? 0) + (Math.min(sp, 12) - (held.sp ?? 0)) * 0.5; }
  held.was = (held.was ?? new V3()).copy(hsV);
  if (held.cd <= 0) pulse(h, Math.min(0.8, (held.sp ?? 0) * 0.3), 25);
  if (held.cd <= 0 && held.sp > 1.5) popArm(held.limb);
}
// Desktop has one hand: it's your left if you can't use your right.
function deskArm() {
  const want = injuries.useless('ra') && !injuries.useless('la') ? 'left' : 'right';
  if (desk.side === want) return;
  drop(desk); desk.side = want; applyHands();
}
// An arm caught in a chainsaw gets dragged along with it. Pull hard enough and it comes
// free. So does letting go of the trigger, or the saw running out of anything else to cut.
const snP = new V3();
function snagged(h, k) {
  const s = h.snag, t = s.t;
  if (k.off || paused || P.dead || S.god || S.maim === false || S.slips === false || t.held !== s.by || !s.by.trigger || !(t.biting > 0)) { h.snag = null; return; }
  bladeEnd.copy(t.a.pos).lerp(t.b.pos, t.def.blade);
  snP.lerpVectors(bladeEnd, t.b.pos, s.u).add(s.off);
  const pull = h.pos.distanceTo(snP);
  if (pull > 0.16) {
    h.snag = null; t.skip = 1; t.caught = null; t.biting = 0;
    sfx.squish(h.pos); pulse(h, 1, 120); note('You pulled free!', 1.6);
    return;
  }
  h.pos.lerp(snP, 0.8);
  pulse(h, 0.5 + pull * 3, 30);   // the harder you pull, the harder it pulls back
}
const bladeEnd = new V3();
// Called with the hand already where the controller (or the view) puts it.
function hurtHand(h, dt) {
  const k = injuries.limb[handLimb(h)];
  if (h.snag) snagged(h, k);
  h.lost = k.off; h.limp = k.out > 0 && !k.off;
  if (k.off) { if (h.held) drop(h); h.glove.visible = false; if (h.ray) h.ray.visible = paused && !!h.uiAim; return; }
  if (h.limp) {
    // It just hangs there, swinging, unless your other hand has hold of it.
    if (h.held) drop(h);
    if (h.ray) h.ray.visible = paused && !!h.uiAim;
    const g = [...vrHands, desk].find(x => x.held?.type === 'self' && x.held.limb === handLimb(h) && x.held.how === 'out');
    const i = handLimb(h) === 'ra' ? 1 : -1, yaw = bodyYaw(), head = headPos();
    hlA.set(head.x + Math.cos(yaw) * i * 0.21, head.y - 0.38, head.z - Math.sin(yaw) * i * 0.21);
    if (g) { hlB.copy(g.pos).add(g.held.off).sub(hlA); if (hlB.length() > 0.6) hlB.setLength(0.6); hlB.add(hlA); } else hlB.copy(hlA).setY(hlA.y - 0.53);
    h.hang ??= { p: h.pos.clone(), v: new V3() };
    const step = Math.min(dt, 0.033), s = h.hang;
    if (s.p.distanceTo(hlB) > 1.5) { s.p.copy(hlB); s.v.set(0, 0, 0); }   // (after a teleport or a turn)
    s.v.addScaledVector(hlC.subVectors(hlB, s.p), (g ? 300 : 70) * step).multiplyScalar(Math.exp(-(g ? 22 : 5) * step));
    s.p.addScaledVector(s.v, step);
    hlC.subVectors(s.p, hlA);
    if (hlC.length() > 0.62) s.p.copy(hlA).add(hlC.setLength(0.62));
    h.pos.copy(s.p);
    h.quat.setFromUnitVectors(NEG_Z, hlC.normalize()).premultiply(injQ.setFromAxisAngle(hlC, i * 0.9));
    return;
  }
  h.hang = null;
  // Cut part of the way through, it hangs a little limp: the hand drops, and swings a bit behind every move.
  const loose = injuries.loose(handLimb(h)) * ([...vrHands, desk].some(x => x.held?.type === 'self' && x.held.limb === handLimb(h)) ? 0.3 : 1);   // (steadier with a hand on it)
  if (loose > 0.01) {
    const s = h.sway ??= { p: h.pos.clone(), v: new V3() }, step = Math.min(dt, 0.033);
    hlB.copy(h.pos).setY(h.pos.y - 0.035 * loose);
    if (s.p.distanceTo(hlB) > 0.6) { s.p.copy(hlB); s.v.set(0, 0, 0); }
    s.v.addScaledVector(hlC.subVectors(hlB, s.p), 190 * step).multiplyScalar(Math.exp(-9 * step));
    s.p.addScaledVector(s.v, step);
    hlC.subVectors(s.p, hlB);
    if (hlC.length() > 0.05) s.p.copy(hlB).add(hlC.setLength(0.05));
    h.pos.lerp(s.p, loose);
    const side = Math.max(-0.35, Math.min(0.35, hlC.dot(hlA.set(1, 0, 0).applyQuaternion(h.quat)) * 5));
    h.quat.multiply(injQ.setFromEuler(injE.set(-0.28 * loose, -side * loose, side * 0.6 * loose)));
  } else h.sway = null;
  if (k.broken <= 0 && loose < 0.4) { k.slip = 0; return; }
  const t = h.held?.type === 'tool' ? h.held.tool : null, now = performance.now() / 1000;
  const braced = t?.support || [...vrHands, desk].some(x => x.held?.type === 'self' && x.held.limb === handLimb(h));
  const weak = Math.max(Math.min(1, k.broken / 10), loose * 0.22) * (braced ? 0.15 : 1);   // a good hand on it nearly makes up for it
  // it droops, and it shakes
  h.quat.multiply(injQ.setFromEuler(injE.set(-(t ? 0.13 : h.held ? 0.25 : 0.7) * weak + Math.sin(now * 13) * 0.03 * weak + Math.sin(now * 1.7) * 0.06 * weak, Math.sin(now * 11 + 1) * 0.03 * weak + Math.sin(now * 1.3) * 0.05 * weak, 0)));
  h.pos.y -= 0.03 * weak; h.pos.x += Math.sin(now * 27) * 0.003 * weak; h.pos.z += Math.cos(now * 31) * 0.003 * weak;
  // and it can't keep hold of anything heavy
  if (t && !t.support && (t.def.twoHand || t.def.heavy || t.def.len > 0.7)) {
    k.slip += dt * weak;
    pulse(h, Math.min(1, k.slip * 0.6), 30);
    if (k.slip > 1.6) { k.slip = 0; drop(h); }
  } else k.slip = 0;
}
const injQ = new THREE.Quaternion(), injE = new THREE.Euler(), hlA = new V3(), hlB = new V3(), hlC = new V3();
// once a frame
// Where the saw caught you: a ragged, torn-up patch on the outside of the forearm, laid
// onto whatever's there (the cuff of the hand, or your arm with the full body on).
const gashRay = new THREE.Raycaster(), gaN = new V3(), gaX = new V3(), gaY = new V3(), gaM = new THREE.Matrix4();
function layGash(h, cut) {
  clearGash(h);
  h.gashAt = cut; h.gashOn = h.glove;
  h.glove.updateMatrixWorld(true);
  const x = h.side === 'left' ? -0.012 : 0.012;
  gaN.set(0, -1, 0).applyQuaternion(h.glove.quaternion);
  gashRay.set(new V3(x, 0.15, 0.158).applyMatrix4(h.glove.matrixWorld), gaN); gashRay.far = 0.3;
  const hit = gashRay.intersectObject(h.glove, true).find(o => o.face && o.object !== h.shard && !o.object.userData.spat && o.object.geometry.attributes.uv);
  if (!hit) return;
  const m = hit.object, sc = m.getWorldScale(new V3()), q = m.getWorldQuaternion(new THREE.Quaternion()).invert(), geo = m.geometry.clone().scale(sc.x, sc.y, sc.z);
  const pos = m.worldToLocal(hit.point.clone()).multiply(sc), n = gaN.negate().applyQuaternion(q).normalize();
  gaY.set(0.45, 0, 1).applyQuaternion(h.glove.quaternion).applyQuaternion(q); gaY.addScaledVector(n, -gaY.dot(n)).normalize();
  const turn = new THREE.Quaternion().setFromRotationMatrix(gaM.makeBasis(gaX.crossVectors(gaY, n), gaY, n));
  const g = wrapWound(geo, pos, turn, 0.042 + 0.040 * cut, 0.050 + 0.048 * cut);
  geo.dispose();
  if (!g) return;
  for (const [name, w] of [['position', true], ['normal', false]]) {
    const A = g.attributes[name];
    for (let i = 0; i < A.count; i++) {
      gaX.fromBufferAttribute(A, i).applyQuaternion(turn);
      if (w) gaX.add(pos).divide(sc); else gaX.multiply(sc).normalize();
      A.setXYZ(i, gaX.x, gaX.y, gaX.z);
    }
  }
  h.gash = new THREE.Mesh(g, woundMats[cut > 0.5 ? 2 : 1][h.side === 'left' ? 0 : 1]); h.gash.renderOrder = 3; h.gash.userData.spat = true; h.gash.raycast = () => {};
  m.add(h.gash);
}
function clearGash(h) { h.gash?.removeFromParent(); h.gash?.geometry.dispose(); h.gash = null; h.gashAt = 0; h.gashOn = null; }
const selfStumps = [0, 1].map(() => { const m = new THREE.Mesh(stumpGeos[0], stumpMats[0]); m.scale.setScalar(0.043); m.visible = false; scene.add(m); return m; });
let stumpBeat = 0;
const wndP = new V3(), wndD = new V3(), heldByMe = l => [...vrHands, desk].some(x => x.held?.type === 'self' && x.held.limb === l);
function updateInjuries(dt) {
  if (!paused) {
    for (const l of injuries.update(dt)) {
      if (isArm(l)) {
        for (const t of [...tools]) if (t.mine === l && !injuries.limb[l].off) { t.mine = null; removeTool(t); }
        const h = handFor(l); if (h) h.lost = false;
      }
      note('Your ' + limbName(l) + ' is better', 2);
    }
    deskArm();
  }
  // you don't get better while you're bleeding and nobody's holding it
  if (!paused && ['la', 'ra'].some(l => injuries.limb[l].bleed > 0 && ![...vrHands, desk].some(x => x.held?.type === 'self' && x.held.limb === l))) P.lastHit = Math.max(P.lastHit, performance.now() / 1000 - 3);
  stumpBeat += dt * 1.6;
  const squeeze = stumpBeat % 1 < 0.4 ? Math.sin((stumpBeat % 1) / 0.4 * Math.PI) : 0;
  if (started && !paused && !freecam && !P.dead && Dummy.gore.wounds) ownBlood(() => {
    if (P.leak > 0) { P.leak -= dt; myChest(); gore.jet(chestV, chestF, (10 + 110 * squeeze) * dt * Math.min(1, P.leak / 2), 0.8 + 1.8 * squeeze, 0.2); }
    for (const l of LIMBS) {
      const k = injuries.limb[l];
      if (k.off || k.bleed <= 0 || heldByMe(l)) continue;
      const deep = 0.35 + k.cut, h = isArm(l) ? handFor(l) : null;
      if (h?.active && h.glove.visible) { wndP.set(h.side === 'left' ? -0.012 : 0.012, 0.012, 0.158).applyMatrix4(h.glove.matrixWorld); wndD.set(h.side === 'left' ? -0.35 : 0.35, 1, 0.1).applyQuaternion(h.glove.quaternion).normalize(); }
      else { myLimbPoint(l, wndP); const yaw = bodyYaw(); wndD.set(-Math.sin(yaw), 0.35, -Math.cos(yaw)).normalize(); wndP.addScaledVector(wndD, 0.07); }
      gore.jet(wndP, wndD, (26 + 230 * squeeze) * deep * dt * Math.min(1, k.bleed / 5), 0.8 + (1.2 + 2 * deep) * squeeze, 0.16);
    }
  });
  for (const [i, l] of ['la', 'ra'].entries()) {
    const k = injuries.limb[l], m = selfStumps[i], show = k.off && started && !freecam && !P.dead;
    m.visible = show && !avatar.g.visible;
    if (show) {
      myArm(l);
      m.position.copy(myElbow); m.quaternion.setFromUnitVectors(UP, tv2.subVectors(myElbow, myShoulder).normalize());
      if (k.bleed > 0 && !paused && ![...vrHands, desk].some(x => x.held?.type === 'self' && x.held.limb === l)) ownBlood(() => gore.jet(tv.copy(myElbow).addScaledVector(tv2, 0.06), tv3.copy(tv2).addScaledVector(UP, 0.2), (40 + 330 * squeeze) * dt * Math.min(1, k.bleed / 6), 0.8 + 2 * squeeze, 0.12));
      // your own arm, held back where it came from
      for (const t of tools) if (t.mine === l && t.held && inVR && t.a.pos.distanceTo(myElbow) < 0.13) { reattach(l, t); break; }
    }
    // bone showing through a broken forearm
    const h = handFor(l);
    if (h) {
      if (!(k.cut > 0) || k.off) { if (h.gashOn) clearGash(h); }
      else {
        if (h.gashOn !== h.glove || k.cut - h.gashAt > 0.08 || k.cut < h.gashAt) layGash(h, k.cut);
      }
      const bad = k.broken > 0 && !k.off && Dummy.gore.wounds;
      if (bad && h.shard?.parent !== h.glove) {
        h.shard?.removeFromParent();
        h.shard = new THREE.Mesh(shardGeo, rawBoneMat);
        h.shard.position.set(h.side === 'left' ? 0.030 : -0.030, -0.012, 0.165); h.shard.rotation.set(0.9, 0, h.side === 'left' ? -0.8 : 0.8); h.shard.scale.setScalar(0.8);
        h.glove.add(h.shard);
      }
      if (h.shard) h.shard.visible = bad;
    }
  }
}

// ---- having hold of another player -------------------------------------------
// Squeeze the trigger to put their arm under pressure, or wrench it. It only
// lasts while you can keep hold: they can pull away.
function grabPlayer(h) {
  let best = null;
  for (const rp of remotes.values()) {
    const a = h.ctrl ? tv.copy(h.pos) : tv.copy(h.aimFrom), b = h.ctrl ? tv2.copy(h.pos) : tv2.copy(NEG_Z).applyQuaternion(h.quat).multiplyScalar(1.8).add(h.aimFrom);
    const l = limbNear(rp, a, b, h.ctrl ? 0.075 : 0.05);
    if (l && isArm(l.limb) && (!best || l.s < best.s)) best = { type: 'player', rp, limb: l.limb, s: l.s, load: 0, sent: 0, cd: 0 };
  }
  return best;
}
const gpA = new V3(), gpB = new V3();
function holdPlayer(h, held, dt) {
  const { rp, limb } = held;
  if (!remotes.has(rp.info.id) || !rp.have || rp.dead || rp.body.inj?.[limb].off) { h.held = null; return; }
  let gap = Infinity;
  for (const m of rp.body.arms[limb === 'ra' ? 1 : 0]) { limbEnds(m, gpA, gpB); gap = Math.min(gap, Math.sqrt(segSeg(h.ctrl ? h.pos : h.aimFrom, h.ctrl ? h.pos : h.aimFrom, gpA, gpB))); }
  if (gap > (h.ctrl ? 0.4 : 2.2)) { h.held = null; pulse(h, 0.3, 40); return; }   // they got away
  held.cd -= dt;
  if (h.ctrl) {
    if (gap > 0.14) held.load += (gap - 0.14) * 260 * dt;                     // pulling on it
    if (h.trigger) held.load += 62 * dt;                                       // squeezing
    if (h.trigger && held.cd <= 0 && h.vel.length() > 2.2) { held.cd = 0.9; held.load += 115; }
  } else if (h.trigger) {
    held.load += 62 * dt;
    if (!h.wasTrigger && held.cd <= 0) { held.cd = 0.5; held.load += 30; }
  }
  if (held.load > 0) pulse(h, Math.min(1, 0.2 + held.load / 60), 30);
  if ((held.sent -= dt) <= 0 && held.load > 1) { held.sent = 0.12; hurtPlayer(rp, 0, null, limb, held.load, 'wrench'); held.load = 0; }
}
const limbEvents = new Map();   // who -> when they last said one came off
net.onLimb = m => {
  const rp = remotes.get(m.from);
  if (!rp?.have || !LIMBS.includes(m.l) || !started) return;
  const now = performance.now(), at = limbPoint(rp.body, m.l, new V3());
  if (m.e === 'out' || m.e === 'in') { sfx.snap(at, 0.6); return; }
  if (m.e === 'break') { sfx.snap(at); if (Dummy.gore.wounds) gore.spray(at, UP, 12, 2.4, 1); return; }
  if (m.e !== 'off' || !isArm(m.l) || now - (limbEvents.get(m.from) ?? -1e9) < 700) return;
  limbEvents.set(m.from, now);
  sfx.wrench(at); sfx.splat(at);
  gore.spray(at, UP, 40, 3.4, 1.1);
  limbEnds(rp.body.arms[m.l === 'ra' ? 1 : 0][1], gpA, gpB);
  const t = dropArm(m.l, at, gpA.distanceTo(at) > gpB.distanceTo(at) ? gpA : gpB);
  // it's in your hand, if you're the one who had hold of it
  const h = hands().find(x => x.held?.type === 'player' && x.held.rp === rp && x.held.limb === m.l);
  if (h) { h.held = { type: 'tool', tool: t }; t.held = h; t.a.pinned = t.b.pinned = true; h.hasTip = false; pulse(h, 1, 200); bloody(h, 0.5); h.drip = 8; backSpatter(at, h, 20); }
};

function playerDie() {
  if (S.map === 'tutorial') { P.hp = Math.max(P.hp, 25); return; }   // [v68] nobody dies in the tutorial: you're hurt, never killed
  score.event('death');
  P.hp = 0; P.dead = true; P.deadT = 3.5;
  for (const h of [...vrHands, desk]) drop(h);
  const inStory = STORY.died();   // [v72]
  if (inStory && !BOSS.on()) { /* its own words */ } else if (BOSS.died() || JOBS.died()) { /* its own words */ } else if (BR.on) {
    const round = BR.stage + 1;
    endBrawl();
    banner('KNOCKED OUT', 'Round ' + round + ' · ' + BR.kills + ' KOs', 3.5);
  } else if (SV.on) {
    const wave = SV.wave;
    endSurvival();
    banner('GAME OVER', 'Wave ' + wave + ' · ' + SV.kills + ' kills · best wave ' + SV.best, 3.5);
  } else banner('YOU DIED', '', 3);
}
function respawn() {
  P.hp = 100; P.dead = false; P.flash = 0;
  P.y = 0; P.vy = 0; P.vx = 0; P.vz = 0;
  if (STORY.retry()) return;   // [v72] from the last checkpoint
  fullReset();
}
function updatePlayer(dt) {
  const now = performance.now() / 1000;
  P.flash = Math.max(0, P.flash - dt * 1.4);
  if (P.dead) { if ((P.deadT -= dt) <= 0) respawn(); }
  else {
    if (!SV.on && !BR.on && now - P.lastHit > (BOSS.on() ? 5 : 4)) P.hp = Math.min(100, P.hp + (BOSS.on() ? 2.5 : 8) * dt);
    // anything hostile within arm's reach hits you
    const head = headPos(), sdt = dt * world.scale;
    for (const d of dummies) {
      if (!d.alive || !(S.hostile || d.aggro) || (d.fight && !(d.brain && d.state === 'crawl')) || d.gaveUp) continue;   // (fighters throw real punches: fighterTick)
      const wpn = d.weapon && GUNS[d.weapon.kind].melee ? d.weapon : null;
      const reach = d.state === 'stand' ? 1.25 + (wpn ? wpn.def.len * 0.5 : 0) : d.state === 'crawl' ? 0.85 : 0;
      if (reach && d.stun < 0.4 && !d.vit.helpless && Math.hypot(d.p.chest.pos.x - head.x, d.p.chest.pos.z - head.z) < reach) {
        d.atkT = (d.atkT ?? 0.6) - sdt;
        if (d.atkT <= 0) { d.atkT = 0.9 * (1 + 3.5 * d.vit.level); enemyHit(d, wpn, d.state === 'crawl' ? 5 : wpn ? MELEE_HIT[wpn.kind] ?? 15 : d.dmg ?? 10); Dummy.say(d, 'attack'); if (wpn?.kind === 'chainsaw') sfx.slice(); else if (wpn) sfx.thud(); }
      } else d.atkT = 0.6;
    }
  }
  const op = Math.max(P.flash, P.dead ? 0.8 : 0, !P.dead && P.hp < 30 ? 0.14 + 0.08 * Math.sin(now * 6) : 0);
  hurtMesh.visible = op > 0.01; hurtMesh.material.opacity = op;
  if (bannerT > 0) { bannerT -= dt; bannerMesh.material.opacity = Math.min(1, bannerT * 2); if (bannerT <= 0) bannerMesh.visible = false; }
  if (noteT > 0) { noteT -= dt; noteMesh.material.opacity = Math.min(1, noteT * 2.5); if (noteT <= 0) noteMesh.visible = false; }
  drawHud();
}

// ------------------------------------------------------------ STREET BRAWLER
// A run of alleys and streets, fought through in order: each round's fighters come out
// when you walk in, the way on opens when they're down, and THE BRICK waits at the end.
// You fight shirtless in hand wraps (the mode's own outfit). Fighters box: guard up,
// circle, wind up (you can see it coming), then throw at where your head WAS, so you
// can slip a punch or catch it on your hands.
const BR = { on: false, stage: 0, queue: 0, spawnT: 0, wait: false, kills: 0, t: 0, stages: [], busy: false, best: +(localStorage.getItem('goreLabBrawlBest') || 0) || 0 };
const BRAWL_MAP = 'alley';
const STREET_KIT = ['crowbar', 'pipe', 'bottle', 'nailbat', 'knuckles', 'switchblade', 'bat', 'hammer', 'tomahawk'];
const FIGHT_SKIN = [0xdcb58f, 0xc99d74, 0xa8774f, 0x7d5436, 0x5a3a26, 0xe6c2a0], FIGHT_HAIR = [null, null, 0x161210, 0x2a1b10, 0x0e0c0b, 0x4a3020];
const fighterKind = () => ({ ...DUMMY_TYPES.fighter, skin: FIGHT_SKIN[Math.floor(Math.random() * FIGHT_SKIN.length)], hair: FIGHT_HAIR[Math.floor(Math.random() * FIGHT_HAIR.length)], muscle: 1.16 + Math.random() * 0.12 });
const GUARD = { lHand: [-0.11, 1.5, 0.3], rHand: [0.12, 1.46, 0.24], lElbow: [-0.21, 1.21, 0.14], rElbow: [0.22, 1.19, 0.1] };
// each punch: wind-up time, strike time, how it travels, damage, and whether it goes to the body
const PUNCH = {
  jab: { wind: 0.16, hit: 0.12, dmg: 1, lead: true },
  cross: { wind: 0.24, hit: 0.13, dmg: 1.35 },
  hook: { wind: 0.3, hit: 0.18, dmg: 1.5, hook: true },
  upper: { wind: 0.3, hit: 0.16, dmg: 1.6, upper: true },
  body: { wind: 0.22, hit: 0.14, dmg: 0.9, body: true },
};
const COMBOS = [['jab'], ['jab', 'cross'], ['jab', 'jab', 'cross'], ['cross', 'hook'], ['jab', 'body', 'hook'], ['body', 'upper'], ['hook'], ['jab', 'cross', 'hook'], ['upper']];
function makeFighter(d, o) {
  d.fighter = true;
  d.fight = { phase: 'guard', t: 0, cd: 0.8 + Math.random(), strafe: 0, strafeT: 0, range: 0.78 * d.s, close: 0.5 * d.s, pose: {}, snap: 0, combo: [], aim: new V3(), hitDone: false,
    aggr: o.boss ? 1.35 : 0.85 + Math.random() * 0.35, lead: Math.random() < 0.2 ? 'r' : 'l' };
  for (const k in GUARD) d.fight.pose[k] = GUARD[k].slice();
}
// you landed one: the combo they were throwing is broken off, a big one rocks them back
function fighterRocked(d, speed, head) {
  const f = d.fight;
  if (f.phase !== 'guard') { f.phase = 'recover'; f.t = 0; f.combo.length = 0; }
  f.cd = Math.max(f.cd, 0.35 + speed * 0.05);
  if (head && speed > 7.5 && !d.boss) d.stagger(d.p.head.pos.x - d.p.pelvis.pos.x, d.p.head.pos.z - d.p.pelvis.pos.z, 0.8);
}
// a world point to the fighter's own body space (x right, y up, z forward, unscaled)
function toBody(d, p, out) {
  const c = Math.cos(d.yaw), sn = Math.sin(d.yaw), dx = p.x - d.root.x, dz = p.z - d.root.z;
  return out.set((dx * c - dz * sn) / d.s, p.y / d.s, (dx * sn + dz * c) / d.s);
}
const fbA = new V3(), fbB = new V3();
let blockTest = null;   // (tests: stand-in hands)
function setP(f, name, x, y, z) { const a = f.pose[name]; a[0] = x; a[1] = y; a[2] = z; }
function fighterTick(d, dt, head) {
  const f = d.fight;
  if (!d.alive || d.state !== 'stand' || d.heldBy || d.fireT > 0 || d.vit.helpless || d.ga || (d.weapon && !d.weapon.def.melee)) { f.phase = 'guard'; f.snap = 0; f.combo.length = 0; return; }   // (a gun out: the gunfight runs them)
  const me = d.p.pelvis.pos, pd = Math.hypot(head.x - me.x, head.z - me.z), bob = Math.sin(d.time * 5.3) * 0.018;
  // footwork: circle one way, then the other
  if ((f.strafeT -= dt) <= 0) { f.strafeT = 0.8 + Math.random() * 1.6; f.strafe = (Math.random() < 0.25 ? 0 : (Math.random() < 0.5 ? -1 : 1)) * (0.35 + Math.random() * 0.3); }
  f.lunge = 0;
  // guard, with the hands following your head a little
  const guard = () => {
    toBody(d, head, fbA); const ly = Math.max(1.32, Math.min(1.62, fbA.y - 0.16));
    setP(f, 'lHand', -0.11, ly + bob, 0.3); setP(f, 'rHand', 0.12, ly - 0.04 + bob, 0.24);
    setP(f, 'lElbow', -0.21, 1.21 + bob, 0.14); setP(f, 'rElbow', 0.22, 1.19 + bob, 0.1);
  };
  f.t += dt;
  if (f.phase === 'guard') {
    guard(); f.snap = 1.6;
    f.cd -= dt * f.aggr * (d.stun > 0.3 ? 0 : 1);
    if (pd < 1.35 * d.s && f.cd <= 0) {
      f.combo = (d.boss ? [...COMBOS[Math.floor(Math.random() * COMBOS.length)], ...(Math.random() < 0.5 ? ['hook'] : [])] : COMBOS[Math.floor(Math.random() * COMBOS.length)]).slice();
      f.phase = 'wind'; f.t = 0; f.move = f.combo.shift();
      f.hand = PUNCH[f.move].lead ? f.lead : f.lead === 'l' ? 'r' : 'l';
      if (f.move === 'hook' || f.move === 'upper') f.hand = Math.random() < 0.5 ? 'l' : 'r';
      if (Math.random() < 0.25) Dummy.say(d, 'attack');
    }
    return;
  }
  const PN = PUNCH[f.move], m = f.hand === 'l' ? -1 : 1, hand = f.hand + 'Hand', elbow = f.hand + 'Elbow', other = (f.hand === 'l' ? 'r' : 'l');
  // the other hand stays up by the chin
  setP(f, other + 'Hand', m * -0.1, 1.5 + bob, 0.26); setP(f, other + 'Elbow', m * -0.2, 1.2, 0.12);
  if (f.phase === 'wind') {
    // load up: the fist comes back (a hook swings out wide, an uppercut drops)
    const k = Math.min(1, f.t / (PN.wind / f.aggr));
    const back = PN.hook ? [m * 0.36, 1.42, 0.1] : PN.upper ? [m * 0.16, 1.06, 0.18] : PN.body ? [m * 0.18, 1.18, 0.06] : [m * 0.17, 1.4, 0.04];
    setP(f, hand, m * 0.12 + (back[0] - m * 0.12) * k, 1.46 + (back[1] - 1.46) * k, 0.24 + (back[2] - 0.24) * k);
    setP(f, elbow, m * (0.22 + 0.12 * k * (PN.hook ? 1 : 0.3)), 1.19 - 0.05 * k, 0.1 - 0.12 * k);
    f.snap = 2.2;
    if (f.t >= PN.wind / f.aggr) {
      // committed: it goes where your head (or ribs) is right now
      f.aim.copy(head); if (PN.body) f.aim.y -= 0.46;
      if (PN.upper) f.aim.y -= 0.06;
      f.phase = 'strike'; f.t = 0; f.hitDone = false;
    }
    return;
  }
  if (f.phase === 'strike') {
    const k = Math.min(1, f.t / PN.hit);
    toBody(d, f.aim, fbA);
    // reach: no further than the arm goes
    const sh = fbB.set(m * 0.19, 1.45, 0), dir = fbA.clone().sub(sh), L = dir.length(), reach = 0.74;
    if (L > reach) dir.multiplyScalar(reach / L);
    const tx = sh.x + dir.x, ty = sh.y + dir.y, tz = sh.z + dir.z;
    // a hook comes round from the side, an uppercut from below
    const side = PN.hook ? Math.sin(k * Math.PI) * 0.22 * m : 0, lift = PN.upper ? -Math.sin(k * Math.PI) * 0.16 : 0;
    setP(f, hand, tx + side, ty + lift, tz * (0.55 + 0.45 * k));
    setP(f, elbow, (sh.x + tx) / 2 + m * (PN.hook ? 0.16 : 0.06), (sh.y + ty) / 2 - (PN.hook ? 0 : 0.06), (sh.z + tz) / 2);
    f.snap = 3.6; f.lunge = 0.7;
    if (!f.hitDone) {
      const fist = d.p[hand].pos;
      // caught on your hands or forearms?
      let block = null;
      for (const h of blockTest ?? (inVR ? vrHands : [desk])) if (h.active !== false && !h.lost && h.pos.distanceTo(fist) < 0.14) { block = h; break; }
      const tgt = PN.body ? tv.copy(head).addScaledVector(UP, -0.46) : tv.copy(head), reachK = PN.body ? 0.26 : 0.2;
      if (block) {
        f.hitDone = true; f.phase = 'recover'; f.t = 0;
        sfx.punch(3, false, fist); pulse(block, 1, 60);
        if (!S.god) { P.hp -= d.dmg * PN.dmg * 0.15 * (d.boss ? 1.5 : 1); P.lastHit = performance.now() / 1000; if (P.hp <= 0) playerDie(); }
        d.stun = Math.max(d.stun, 0.15);
        if (block.vel?.length() > 1.6) { MOVES.stats.parried++; COOL.credit(d); COOL.trick('PARRY', 12, d); COOL.freeze(0.07, 0.7, d); MOVES.open(d, 1.8); }   // [v71] knocked aside, not just caught
      } else if (fist.distanceTo(tgt) < reachK * d.s) {
        f.hitDone = true;
        punchPlayer(d.dmg * PN.dmg, fist, !PN.body);
      }
    }
    if (f.t >= PN.hit) { f.phase = 'recover'; f.t = 0; }
    return;
  }
  // recover: back to the guard, then the next punch of the combo
  guard(); f.snap = 2.0;
  if (f.t >= 0.2 / f.aggr) {
    if (f.combo.length && d.stun < 0.3) {
      f.move = f.combo.shift(); f.phase = 'wind'; f.t = 0;
      f.hand = PUNCH[f.move].lead ? f.lead : f.hand === 'l' ? 'r' : 'l';
    } else { f.phase = 'guard'; f.t = 0; f.cd = (0.7 + Math.random() * 1.3) * (d.boss ? 0.7 : 1); }
  }
}
// a punch that lands on you: no blood from your chest, just the hit
function punchPlayer(n, at, face) {
  if (!started || P.dead || S.god || freecam) return;
  P.hp -= n; P.lastHit = performance.now() / 1000; P.flash = Math.min(0.6, 0.22 + n / 30);
  sfx.punch(face ? 6 : 4, face, at); pulseAll(1, face ? 120 : 80); score.event('hurt', Math.min(1, n / 30));
  if (Math.random() < 0.35) sfx.hurt();
  if (P.hp <= 0) playerDie();
}
function brawlInfo() {
  const st = BR.stages[BR.stage], boss = dummies.find(d => d.boss && d.alive && d.brawl);
  if (!st) return 'STREET BRAWL';
  if (boss) return boss.boss + ' ' + Math.max(0, Math.round(boss.hp / boss.maxHp * 100)) + '%';
  if (BR.wait) return 'ROUND ' + (BR.stage + 1) + ' · move up';
  return 'ROUND ' + (BR.stage + 1) + ' · ' + (BR.queue + dummies.filter(d => d.brawl && d.alive).length) + ' left';
}
// from the menus: the alley map (if it's there) and go
function playBrawl() {
  if (MAPS[BRAWL_MAP] && S.map !== BRAWL_MAP) setMap(BRAWL_MAP);
  startBrawl();
}
function startBrawl() {
  if (MAPS[S.map]?.peaceful) { banner('PEACEFUL HERE', 'No fights on this map', 2); return; }
  BR.busy = true; clearAll(); BR.busy = false;
  if (SV.on) endSurvival();
  const def = MAPS[S.map];
  // the rounds: from the map if it has them, otherwise five rounds right here
  const counts = [2, 3, 3, 4, 2];
  BR.stages = (def.brawl?.stages ?? Array.from({ length: 5 }, (_, i) => ({ name: ['Warm-up', 'Round two', 'Round three', 'Round four', 'Main event'][i], region: null, spawns: def.survivalSpots ?? null }))).map((st, i) => ({ ...st, count: counts[Math.min(i, counts.length - 1)] }));
  if (def.closeGates) { def.closeGates(); buildNav(); }
  P.hp = 100; P.dead = false;
  Object.assign(BR, { on: true, stage: 0, kills: 0, t: 0, wait: true, queue: 0, spawnT: 0 });
  // no guns in a street fight: whatever's lying about, and your fists
  for (const t of [...tools]) removeTool(t);
  // ...but each stretch of street has a few things lying about to fight with
  for (const st of BR.stages) {
    if (!st.center) continue;
    for (let n = 0, tries = 0; n < 2 && tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 2.5, x = st.center[0] + Math.cos(a) * r, z = st.center[1] + Math.sin(a) * r;
      if (!inRegion({ x, z }, st.region) || !walkable(st.center[0], st.center[1], x, z)) continue;
      makeTool(STREET_KIT[Math.floor(Math.random() * STREET_KIT.length)], x, 0.12, z); n++;
    }
  }
  // back to the start of the run
  if (def.brawl) { rig.position.set(START.x, (inVR ? 0 : S.height) + P.y, START.z); if (inVR) rig.rotation.y = START.yaw; else { rig.rotation.y = 0; yaw = START.yaw; pitch = 0; } }
  brawlOutfit(true);
  // the street-fight track (or, without it, the playlist's action track)
  club.stop(0.4); music.stopAll(0.6); score.stop(0.6);
  club.fight(true).then(ok => { if (!ok && BR.on) { const i = music.tracks.findIndex(t => /action/i.test(t.name)); if (i >= 0) music.play(i); } });
  banner('STREET BRAWL', 'Fists up. ' + BR.stages.length + ' rounds.', 3);
  sfx.wave();
}
function endBrawl() {
  if (!BR.on) return;
  BR.on = false;
  for (const d of dummies) if (d.brawl) d.aggro = false;
  brawlOutfit(false);
  const def = MAPS[S.map];
  if (def?.openGates) { def.openGates(); buildNav(); }   // the sandbox isn't sealed in
  club.fight(false);
  if (started) { if (S.map === 'club') syncClub(); else if (S.follow) score.enable(true); else if (S.track >= 0) music.play(S.track); }
  hudKey = '';
}
const inRegion = (p, r) => !r || (p.x >= Math.min(r[0], r[2]) && p.x <= Math.max(r[0], r[2]) && p.z >= Math.min(r[1], r[3]) && p.z <= Math.max(r[1], r[3]));
function updateBrawl(dt) {
  // every fighter in the world boxes, in the mode or not (the spawn gun makes them too)
  const head = headPos();
  for (const d of dummies) if (d.fight && !d.brainBusy && (S.hostile || d.aggro)) fighterTick(d, dt, head);
  if (!BR.on || P.dead) return;
  BR.t += dt;
  const st = BR.stages[BR.stage];
  if (!st) return;
  if (BR.wait) {
    if (inRegion(head, st.region) && (BR.stage > 0 || BR.t > 2.5)) {
      BR.wait = false; BR.queue = st.count; BR.spawnT = 0.6;
      const last = BR.stage === BR.stages.length - 1;
      banner(last ? 'MAIN EVENT' : 'ROUND ' + (BR.stage + 1), st.name ?? '', 2.2); sfx.wave();
      if (last) BR.boss = true;
    }
    return;
  }
  const alive = dummies.filter(d => d.brawl && d.alive).length, cap = Math.min(3, 2 + Math.floor(BR.stage / 2));
  BR.spawnT -= dt;
  if (BR.queue > 0 && BR.spawnT <= 0 && alive < cap) {
    const pts = st.spawns?.length ? st.spawns : [[head.x + 4, head.z]];
    let pick = null;
    for (let i = 0; i < 12 && !pick; i++) { const q = pts[Math.floor(Math.random() * pts.length)]; if (Math.hypot(q[0] - head.x, q[1] - head.z) > 3 || i > 9) pick = q; }
    const kind = BR.boss ? DUMMY_TYPES.brick : fighterKind();
    BR.boss = false;
    const d = spawnDummy(pick[0] + (Math.random() - 0.5) * 0.4, pick[1] + (Math.random() - 0.5) * 0.4, kind);
    d.brawl = true; d.aggro = true;
    BR.queue--; BR.spawnT = 1.4 + Math.random() * 1.2;
  } else if (BR.queue === 0 && alive === 0) {
    if (MAPS[S.map]?.openGate && BR.stage < BR.stages.length - 1) { MAPS[S.map].openGate(BR.stage); buildNav(); }
    BR.stage++;
    P.hp = Math.min(100, P.hp + 35);
    if (BR.stage >= BR.stages.length) {
      const t = Math.round(BR.t), k = BR.kills;
      if (!BR.best || t < BR.best) { BR.best = t; try { localStorage.setItem('goreLabBrawlBest', t); } catch { /* ignore */ } }
      endBrawl();
      banner('STREETS CLEARED', Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + ' · ' + k + ' KOs', 5);
      score.event('wavedone');
      return;
    }
    BR.wait = true;
    banner('ROUND CLEARED', 'Move up: ' + (BR.stages[BR.stage].name ?? 'next round'), 2.5);
    score.event('wavedone');
  }
}
// the outfit: shirtless, hands wrapped (only in a street brawl)
function brawlOutfit(on) {
  if (brawlLook === !!on) return;
  brawlLook = !!on;
  applyHands();
}

function startSurvival() {
  if (MAPS[S.map]?.peaceful) { banner('PEACEFUL HERE', 'No fights on this map', 2); return; }
  clearAll();
  P.hp = 100; P.dead = false;
  SV.on = true; SV.wave = 0; SV.kills = 0;
  // survival has its own soundtrack: one of the action tracks
  SV.prevTrack = S.track;
  if (!S.follow) music.play(music.tracks.findIndex(t => t.name.startsWith('Action')) + Math.floor(Math.random() * 2));
  nextWave();
}
function endSurvival() {
  if (!SV.on) return;
  SV.on = false;
  if (SV.wave > SV.best) { SV.best = SV.wave; try { localStorage.setItem('goreLabBest', SV.best); } catch { /* ignore */ } }
  for (const d of dummies) if (d.wave) d.aggro = false;
  if (!S.follow) music.play(SV.prevTrack ?? S.track);   // back to whatever was on before
  hudKey = '';
}
function nextWave() {
  if (SV.wave > 0) score.event('wavedone');
  SV.wave++; SV.queue = 3 + SV.wave * 2; SV.inter = SV.wave === 1 ? 3 : 6; SV.spawnT = 0;
  // every fifth wave brings a boss
  SV.boss = SV.wave % 5 === 0 ? (SV.wave % 10 === 5 ? 'butcher' : 'juggernaut') : null;
  if (SV.boss) { SV.queue = Math.ceil(SV.queue * 0.6); banner('BOSS WAVE', DUMMY_TYPES[SV.boss].boss); }
  else banner('WAVE ' + SV.wave, SV.queue + ' incoming');
  sfx.wave();
}
function updateSurvival(sdt) {
  if (!SV.on || P.dead) return;
  if (SV.inter > 0) { SV.inter -= sdt; return; }
  const alive = dummies.filter(d => d.wave && d.alive).length;
  SV.spawnT -= sdt;
  if (SV.queue > 0 && SV.spawnT <= 0 && alive < 8 && (dummies.length < MAX_DUMMIES || dummies.some(d => !d.alive))) {
    // come in from somewhere away from the player and clear of the table
    const head = headPos();
    let x = 0, z = -6;
    const spots = MAPS[S.map].survivalSpots;
    for (let i = 0; i < 20; i++) {
      if (spots?.length) { const sp = spots[Math.floor(Math.random() * spots.length)]; x = sp[0] + (Math.random() - 0.5); z = sp[1] + (Math.random() - 0.5); }
      else { x = (Math.random() - 0.5) * 2 * (HALF - 1.5); z = (Math.random() - 0.5) * 2 * (HALF - 1.5); }
      if (Math.hypot(x - head.x, z - head.z) > 5 && !insideBox(x, z, spots ? 0.25 : 0.5)) break;
    }
    // the mix gets nastier as the waves go on
    const w = SV.wave, r = Math.random();
    let kind = { ...DUMMY_TYPES.zombie, speed: Math.min(2, 1.15 + w * 0.07) };
    if (SV.boss) { kind = DUMMY_TYPES[SV.boss]; SV.boss = null; SV.queue++; }
    else if (w >= 8 && r < 0.05) kind = DUMMY_TYPES.giant;
    else if (w >= 6 && r < 0.13) kind = DUMMY_TYPES.bomber;
    else if (w >= 6 && r < 0.23) kind = DUMMY_TYPES.riot;
    else if (w >= 4 && r < 0.33) kind = DUMMY_TYPES.gunman;
    else if (w >= 4 && r < 0.43) kind = DUMMY_TYPES.crawler;
    else if (w >= 3 && r < 0.55) kind = { ...DUMMY_TYPES.brute, aggro: true, speed: 1, dmg: 20 };
    else if (w >= 2 && r < 0.72) kind = DUMMY_TYPES.runner;
    const d = spawnDummy(x, z, kind);
    d.wave = true;
    SV.queue--; SV.spawnT = Math.max(0.35, 1.1 - SV.wave * 0.06);
  } else if (SV.queue === 0 && alive === 0) {
    // wave cleared: patch up, sweep the bodies out, go again
    P.hp = Math.min(100, P.hp + 25);
    for (let i = dummies.length - 1; i >= 0; i--) if (!dummies[i].alive) { releaseBody(dummies[i]); disposeDummy(dummies[i]); dummies.splice(i, 1); }
    nextWave();
  }
}

// ------------------------------------------------------------ main menu (floating panel, pauses the game)
let paused = false, played = false;
const UI = { w: 1.7, h: 1.617, hover: -1, side: 0, follow: 0, head: 150, rowH: 61, help: -1, shop: false, cheat: false, gore: false };
UI.canvas = document.createElement('canvas'); UI.canvas.width = 1024; UI.canvas.height = 970;
UI.tex = new THREE.CanvasTexture(UI.canvas); UI.tex.colorSpace = THREE.SRGBColorSpace;
UI.mesh = new THREE.Mesh(new THREE.PlaneGeometry(UI.w, UI.h), new THREE.MeshBasicMaterial({ map: UI.tex }));
UI.mesh.visible = false; scene.add(UI.mesh);
UI.dots = [0, 1].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); d.visible = false; scene.add(d); return d; });
// sel: true = the left half steps back, the right half steps forward
const UI_ROWS = [
  { label: () => played ? 'RESUME' : 'PLAY SANDBOX', act: () => closeMenu() },
  { label: () => SV.on ? 'RESTART SURVIVAL' : 'PLAY SURVIVAL', act: () => { closeMenu(); startSurvival(); } },
  { label: () => BR.on ? 'RESTART STREET BRAWL' : 'PLAY STREET BRAWL', act: () => { closeMenu(); playBrawl(); } },
  { label: () => 'KILL REPLAY' + (REPLAY.has() ? '' : ':  NO KILL YET'), act: () => playReplay() },   // [v71]
  { label: () => STORY.on() ? 'STORY:  ' + (STORY.objective() || STORY.now().c.name).toUpperCase() : 'BOSS FIGHTS', act: () => { if (STORY.on()) closeMenu(); else UI.sub = 'bosses'; } },   // [v71] [v72]
  { label: () => 'CHANGE MAP:  ' + MAPS[S.map].name.toUpperCase(), act: () => { UI.sub = 'maps'; } },   // [v67] its own page: nothing loads till you pick one
  { label: () => 'SHOP', act: () => { UI.shop = true; } },
  { label: () => 'GET A SPAWN GUN', act: () => giveSpawnGun() },
  { label: () => 'SETTINGS', act: () => { UI.sub = 'settings'; } },
  { label: () => 'INSTRUCTIONS', act: () => { UI.help = 0; } },
  { label: () => 'CHEATS', act: () => { UI.cheat = true; } },
  { label: () => 'QUIT TO MAIN MENU', act: () => quitToMenu() },
  { label: () => net.on ? 'ROOM ' + net.code + ' · ' + (net.players.size + 1) + ' PLAYING · MIC ' + (!net.micOk ? 'NONE' : net.muted ? 'OFF' : 'ON') : 'MULTIPLAYER: FROM THE MAIN MENU',
    act: () => { if (net.on && net.micOk) setMuted(!net.muted); else sfx.beep(); } },
];
// [v71] BOSS FIGHTS
const BOSS_ROWS = [{ label: () => '◀  BACK TO MENU', act: () => { UI.sub = null; } }, ...BOSS_KEYS.map(k => ({ label: () => BOSS.label(k), act: () => { if (MAPS[BOSS.DEF[k].map]) playBoss(k); } }))];
// [v67] SETTINGS, its own page of the pause menu (GORE opens from here, and BACK comes back here)
const PAUSE_SET_ROWS = [
  { label: () => '◀  BACK TO MENU', act: () => { UI.sub = null; } },
  { sel: true, label: musicLabel, act: d => setTrack((S.track + 1 + d + music.tracks.length + 1) % (music.tracks.length + 1) - 1) },
  { label: () => 'AMBIENT FOLLOWING:  ' + (S.follow ? 'ON' : 'OFF'), act: () => setFollow(!S.follow) },
  { sel: true, label: () => 'MUSIC VOLUME:  ' + Math.round(music.volume * 100) + '%', act: d => setVolume(music.volume + d * 0.1) },
  { sel: true, label: () => (inVR ? 'YOUR HEIGHT:  ' : 'HEIGHT:  ') + fmtHeight(), act: d => nudgeHeight(d) },
  { label: () => 'RELOADING:  ' + (S.reload !== false ? 'ON' : 'OFF (INFINITE AMMO)'), act: () => { S.reload = S.reload === false; saveSettings(); } },
  { label: () => 'BIG HITS FREEZE:  ' + (S.freeze !== false ? 'ON' : 'OFF'), act: () => { S.freeze = S.freeze === false; saveSettings(); } },   // [v71]
  { label: () => 'WITNESSES CALL THE POLICE:  ' + (S.cops !== false ? 'ON' : 'OFF'), act: () => { S.cops = S.cops === false; saveSettings(); } },   // [v71]
  { label: () => 'STYLE METER:  ' + (S.style !== false ? 'ON' : 'OFF'), act: () => { S.style = S.style === false; saveSettings(); } },   // [v71]
  { label: () => 'GORE:  ' + goreName(), act: () => { UI.gore = true; } },
];
// [v67] MAPS: every map by name. Picking one loads it once, then you're back in the game
let mapRowsKey = '', mapRows = [];
function pauseMapRows() {
  const key = MAP_KEYS.join('|');
  if (key !== mapRowsKey) {
    mapRowsKey = key;
    mapRows = [{ label: () => '◀  BACK TO MENU', act: () => { UI.sub = null; } },
      ...MAP_KEYS.map(k => ({ label: () => MAPS[k] ? MAPS[k].name.toUpperCase() + (k === S.map ? '   · YOU ARE HERE' : k === 'hunt' && huntOK ? '   · PICK AGAIN TO GO IN' : '') : '-', act: () => pickMap(k) }))];
  }
  return mapRows;
}
function pickMap(k) {
  if (!MAPS[k]) return;
  if (k === S.map) { closeMenu(); return; }
  if ((net.on && !net.host) || (k === 'hunt' && !huntOK)) { setMap(k); return; }   // (HOST PICKS, or the deer hunt's warning: setMap says so)
  UI.loading = MAPS[k].name; UI.pendingMap = k; UI.pendingWait = 3;   // the LOADING plate goes up first, then the one build
}
// a list too long for the panel turns pages: BACK stays on top, PAGE ◀ ▶ at the bottom
const UI_FIT = Math.floor((970 - UI.head) / UI.rowH);   // 13 rows fit on the panel
let pageKey = '';
function paged(list, key) {
  if (key !== pageKey) { pageKey = key; UI.page = 0; }
  if (list.length <= UI_FIT) return list;
  const per = UI_FIT - 2, body = list.slice(1), pages = Math.ceil(body.length / per);
  UI.page = Math.max(0, Math.min(UI.page ?? 0, pages - 1));
  const out = [list[0], ...body.slice(UI.page * per, UI.page * per + per)];
  while (out.length < UI_FIT - 1) out.push(null);
  out.push({ sel: true, label: () => 'PAGE ' + (UI.page + 1) + ' / ' + pages, act: d => { UI.page = (UI.page + (d || 1) + pages) % pages; } });
  return out;
}
// ---- gore level: four presets, or tune each part by hand (that makes it Custom)
const GORE_PRESETS = {
  none: { name: 'No gore', blood: 0, gibs: 0, sever: false, wounds: false, guts: false, beat: 0 },   // [gore2] beat: how far a beating's allowed to go
  medium: { name: 'Medium', blood: 0.5, gibs: 0.5, sever: true, wounds: true, guts: false, beat: 1 },
  bravin: { name: "Bravin' it", blood: 1, gibs: 1, sever: true, wounds: true, guts: true, beat: 2 },
  ultra: { name: 'ULTRAMAX!!!', blood: 2.5, gibs: 2.5, sever: true, wounds: true, guts: true, beat: 2 },
  visceral: { name: 'VISCERAL', blood: 3, gibs: 3, sever: true, wounds: true, guts: true, beat: 3 },   // [gore2]
};
const PRESET_KEYS = Object.keys(GORE_PRESETS);
S.goreSet ??= { preset: 'bravin', ...GORE_PRESETS.bravin };
try { const o = JSON.parse(localStorage.getItem('goreLabGore') || 'null'); if (o) S.goreSet = o; } catch { /* default */ }
const goreName = () => S.goreSet.preset === 'custom' ? 'Custom' : GORE_PRESETS[S.goreSet.preset].name;
function applyGore() {
  const g = S.goreSet;
  gore.blood = g.blood; gore.gibMult = g.gibs;
  Dummy.gore.sever = g.sever; Dummy.gore.wounds = g.wounds; Dummy.gore.guts = g.guts; Dummy.gore.beat = !g.wounds ? 0 : !g.guts ? 1 : g.beat === 3 ? 3 : 2;   // [gore2]
  try { localStorage.setItem('goreLabGore', JSON.stringify(g)); } catch { /* ignore */ }
}
function setGore(change) {
  if (typeof change === 'string') S.goreSet = { preset: change, ...GORE_PRESETS[change] };
  else Object.assign(S.goreSet, change, { preset: 'custom' });
  delete S.goreSet.name; applyGore();
}
const pct = v => Math.round(v * 100) + '%', onOff = v => v ? 'ON' : 'OFF';
const GORE_ROWS = [
  { label: () => '◀  BACK TO MENU', act: () => { UI.gore = false; } },
  { sel: true, label: () => 'PRESET:  ' + goreName(), act: d => {
    const i = PRESET_KEYS.indexOf(S.goreSet.preset);
    setGore(PRESET_KEYS[((i < 0 ? 2 : i) + d + PRESET_KEYS.length) % PRESET_KEYS.length]);
  } },
  { label: () => 'CUSTOM: change any of these', act: () => {} },
  { sel: true, label: () => 'BLOOD:  ' + pct(S.goreSet.blood), act: d => setGore({ blood: Math.max(0, Math.min(3, Math.round((S.goreSet.blood + d * 0.25) * 4) / 4)) }) },
  { sel: true, label: () => 'CHUNKS & GIBS:  ' + pct(S.goreSet.gibs), act: d => setGore({ gibs: Math.max(0, Math.min(3, Math.round((S.goreSet.gibs + d * 0.25) * 4) / 4)) }) },
  { label: () => 'LIMBS & HEADS COME OFF:  ' + onOff(S.goreSet.sever), act: () => setGore({ sever: !S.goreSet.sever }) },
  { label: () => 'WOUNDS & HOLES:  ' + onOff(S.goreSet.wounds), act: () => setGore({ wounds: !S.goreSet.wounds }) },
  { label: () => 'GUTS & ORGANS:  ' + onOff(S.goreSet.guts), act: () => setGore({ guts: !S.goreSet.guts }) },
  { label: () => 'YOU CAN BREAK BONES & LOSE ARMS:  ' + onOff(S.maim !== false), act: () => { S.maim = S.maim === false; if (S.maim === false) healMe(); saveSettings(); } },
  { label: () => 'SAW ACCIDENTS:  ' + onOff(S.maim !== false && S.slips !== false), locked: () => S.maim === false, act: () => { if (S.maim === false) return; S.slips = S.slips === false; saveSettings(); } },
  { label: () => 'HEAL MY ARMS AND LEGS', act: () => { healMe(); sfx.spawn(); } },
  ...DR.ROWS,   // [club2] drunk effects, vomit
];
applyGore();

// the CHEATS list (it used to hide behind DO NOT CLICK)
const CHEAT_ROWS = [
  { label: () => '◀  BACK TO MENU', act: () => { UI.cheat = false; } },
  { label: () => S.kills === Infinity ? 'INFINITE KILLS:  ON' : 'ENTER A CODE  (from the main menu)', act: () => { if (front && !front.active) note('Enter codes from the main menu: Settings, Enter a code', 3); } },
  { label: () => 'RESET KILLS', act: () => { S.kills = 0; saveKills(); drawPanel(); sfx.beep(); } },
  { label: () => 'TEST LIMP ARM (left)', locked: () => S.maim === false, act: () => testArm(false) },
  { label: () => 'TEST LOST ARM (left)', locked: () => S.maim === false || !Dummy.gore.sever, act: () => testArm(true) },
  { label: () => 'HEAL MY ARMS AND LEGS', act: () => { healMe(); sfx.spawn(); } },
  { label: () => 'INFINITE MONEY:  ' + (DR.WA.W.inf ? 'ON (UNLIMITED $100s)' : 'OFF'), act: () => { DR.WA.setInf(!DR.WA.W.inf); sfx.beep(); } },   // [v65]
  null, null, null, null,
];
// lost it? a fresh spawn gun straight into an empty hand, or at your feet
function giveSpawnGun() {
  const h = (inVR ? vrHands : [desk]).find(x => x.active && !x.held && !x.lost && !x.limp);
  const head = headPos();
  camera.getWorldDirection(tv); tv.y = 0; tv.normalize();
  const t = makeTool('spawngun', head.x + tv.x * 0.6, Math.max(0.3, head.y - 0.6), head.z + tv.z * 0.6);
  if (h) { t.held = h; t.a.pinned = t.b.pinned = true; h.held = { type: 'tool', tool: t }; h.hasTip = false; }
  sfx.spawn();
}
// what the INSTRUCTIONS button shows, a page at a time
const HELP = [
  ['MOVING', [
    'Left stick: walk.   Right stick: turn.',
    'A: jump. You can get up on crates and the table.',
    'Rocket jump: fire a rocket at your feet. 10 damage, big boost.',
    'Click either stick in: open or close this menu.',
    'Floor in the wrong place? Stand up straight for a second: it measures you. Or set YOUR HEIGHT in this menu.',
    'Desktop: WASD, mouse, Space to jump, M for menu.',
  ]],
  ['HANDS AND GUNS', [
    'Grip: grab and let go. Point and grip to pull things to you.',
    'Trigger: shoot.   Grip alone points your finger.',
    "Two hands: grip a long gun's barrel, or any melee weapon's handle,",
    'with your other hand to hold it two-handed.',
    'Holsters: let go of a weapon at either hip or over your',
    'right shoulder to stow it. Grip there to draw it again.',
    'Desktop: E grab, click shoot, B holster or draw.',
  ]],
  ['GRABBING PEOPLE', [   // [body2]
    'Grip on anybody: face, throat, shirt, arm or leg.',
    'Hold their face and crouch: they go down with you.',
    'Throat: hold on and they weaken, then pass out.',
    'Two hands on the shirt: pick them up. Swing and let go',
    'to throw them. Push or punch with an empty hand.',
    'Desktop: hold X to crouch. Tap E to let go, or hold E',
    'and let go to throw.',
  ]],
  ['GRENADES', [
    'Hold a grenade in one hand. With your other hand, grip the',
    'ring and pull it away: the pin comes out.',
    'Keep holding it and nothing happens. Let go and the spoon',
    'flies off: it goes off 2.5 seconds later. Throw it!',
    'With the pin still in, it is just a lump of metal.',
    'Desktop: E picks it up, P pulls the pin, E lets go',
    '(swing the mouse as you press it to throw).',
  ]],
  ['RELOADING', [
    'Guns run dry. Run one empty and the magazine drops out:',
    'a fresh one is in your other hand. Push it up into the gun.',
    'Pull the right stick down to reload any time.',
    'Hand full? It reloads by itself.',
    'Shotguns load a shell at a time: fire to stop loading.',
    'Infinite ammo: turn RELOADING off in this menu.',
    'Desktop: R reloads the gun you are holding.',
  ]],
  ['TASER', [
    'Get it from the spawn gun (GUNS list).',
    'Both barbs in someone: five seconds of current. They lock up',
    'and go down stiff. Trigger again while wired for another go.',
    'Spent: the trigger arcs the nose. Press it into someone.',
    'Reload to pop the cartridge off and clip a new one on.',
  ]],
  ['BLADES', [
    'Swing to slash. Thrust to stab: the blade stays stuck in.',
    'Grip a stuck blade to pull it out.',
    'Slash the belly and the guts spill out.',
    'Torn open? Reach in and grip an organ to pull it out.',
    'Trigger (or click) while holding one to crush it.',
    'Knife only: draw it across the front of a throat to slit it.',
    'Desktop: aim at the neck up close and click.',
    'Katana: swing hard through them at ANY angle: it cuts them',
    'right there. Heads too. The pieces can be cut again.',
    'Chainsaw: hold the trigger and hold it in, or rip it through.',
    'It eats through along whatever line you hold it to.',
  ]],
  ['BONES AND THE SAW', [
    'Bats, hammers and hard falls break bones. Broken limbs flop.',
    'Skulls dent, then burst. Cracked ribs can puncture a lung.',
    'Hammer: the face crushes, the claw goes in.',
    'Hold a limb or neck, squeeze the trigger and wrench: it snaps.',
    '(Desktop: hold with E, then click.)',
    'Hand saw: lay it on a limb, neck, body or head and saw back and',
    'forth. It goes through right where you cut. (Desktop: aim, hold click.)',
  ]],
  ['SKIN AND RIPPING', [
    'Pinch the edge of any wound with just the trigger, then pull:',
    'the skin peels off in a strip. Keep going and it comes away.',
    'Pinch a cut end and the whole sleeve of skin comes off.',
    '(Desktop: empty hands, hold click on a wound, pull away.)',
    'Wrench a broken limb or neck again and it rips right off.',
    'Grab them by the jaw and wrench: off it comes.',
    'VR: hold them with both hands and pull them apart.',
  ]],
  ['YOUR ARMS AND LEGS', [
    'Pressure puts arms out, breaks bones, then takes an arm off.',
    'Keep clear of saws. Caught? Yank free or release the trigger.',
    'Cut: press on it with your good hand until it stops bleeding.',
    "Arm and leg injuries can't kill you. Bones mend by themselves.",
    'Dislocated: grip it with your good hand and yank (desktop: J).',
    'Broken: brace it, or your weapon, with your good hand.',
    'Arm off: grip the stump to slow the bleeding.',
    'Hold your arm to the stump (desktop: J), or heal in GORE.',
    'Multiplayer: grip a player by the arm, then squeeze the trigger',
    'or wrench it. Been grabbed? Pull your arm away!',
    'You can turn this off in the GORE menu.',
  ]],
  ['GUNSHOTS', [
    'Each hit to the same spot goes deeper: skin, muscle, bone.',
    'Pistol, SMG and rifle take pieces off a head.',
    'Revolver and shotgun take the whole head.',
    'What you hit matters: heart, lungs, liver, spine, arteries...',
    'Pain lasts. They limp, fall, groan and slowly bleed out.',
    'Barrels, grenades, mines and rockets set each other off.',
  ]],
  ['SPAWN GUN', [
    'Hold it, then use that hand\'s stick:',
    'up / down picks an item, left / right changes tab.',
    'Trigger spawns it where the blue dot is.',
    'Tabs: Weapons, NPCs, Props, World, Music, Maps.',
    'Desktop: mouse wheel or Z / X to pick, Q for the next tab.',
  ]],
  ['SURVIVAL AND HEALTH', [
    'Your health and the wave count float over your wrists.',
    'Hostile dummies and zombies hit you at arm\'s reach.',
    'Explosions hurt you too, including your own.',
    'Survival: zombies come in waves. Each wave heals you a bit.',
    'Hurt anyone and they come for you. Hostiles grab dropped weapons.',
    'Grab the weapon out of an enemy\'s hand to disarm them.',
    'B: slow-mo.   X: hostile on / off.   Y: clear everything.',
  ]],
  ['TOWNSFOLK AND THE TV', [
    'Downtown has shopkeepers, a cook and people out walking.',
    'Campers stand round the fire at the camp.',
    'They aren\'t fighters. Shots, screams and bodies scare them.',
    'Point a gun at someone and they put their hands up.',
    'Scared enough, they hide or run. Leave them be and they calm down.',
    'Settings: TOWNSFOLK turns them off.',
    'TV: press the button under the knobs (green light = on), or use the remote.',
    'Remote: trigger = on / next channel, B or Y = power, A or X = back.',
  ]],
  ['STREET BRAWL', [
    'Main menu: STREET BRAWL. Five rounds through the Backstreets.',
    'You fight shirtless, hands wrapped. No guns: fists, and what\'s lying about.',
    'Fighters wind up before they swing. Step aside, or get your hands up.',
    'A punch caught on your hands only stings. Land a hard one to break their combo.',
    'Clear a round and the gate ahead opens. THE BRICK waits in the Cage.',
    'The club: the DJ, the bar, a full floor. Everyone dances on the beat.',
    'Spawn gun: GUNS and MELEE pages have the new pistols and street weapons.',
  ]],
  ['DRINKS AND MONEY', [   // [club2]
    'Stand at a bar, point at the menu and pull the trigger (desktop: click).',
    'Your wallet is in your left breast pocket: grip to take it out (U).',
    'Trigger opens it. Pull notes out with your other hand (6 7 8 9).',
    'Put the money on the bar and let go (E). Wait for your change.',
    'Tip a glass at your mouth to drink (hold K), or pour it out (hold L).',
    'Catch an eye, then wave, raise your glass or hand them a drink (O).',
    'Not everyone is interested. No means no, or the bouncer comes over.',
    'Too much makes you drunk, then sick. Water and time sober you up.',
  ]],
];
const HELP_ROWS = [
  { label: () => '◀  BACK TO MENU', act: () => { UI.help = -1; } },
  null, null, null, null, null, null, null, null, null,
  { sel: true, label: () => 'PAGE ' + (UI.help + 1) + ' / ' + HELP.length, act: d => { UI.help = (UI.help + d + HELP.length) % HELP.length; } },
];
// [v67] what the panel shows now; long lists come a page at a time (paged)
const uiView = () => UI.loading ? 'loading' : UI.gore ? 'gore' : UI.cheat ? 'cheat' : UI.shop ? 'shop' : UI.help >= 0 ? 'help' : UI.sub ?? 'main';
const NO_ROWS = [];
function uiRows() {
  const v = uiView();
  const list = v === 'loading' ? NO_ROWS : v === 'gore' ? GORE_ROWS : v === 'cheat' ? CHEAT_ROWS : v === 'shop' ? SHOP_ROWS : v === 'help' ? HELP_ROWS : v === 'maps' ? pauseMapRows() : v === 'settings' ? PAUSE_SET_ROWS : v === 'bosses' ? BOSS_ROWS : UI_ROWS;
  return paged(list, v);
}
const UI_TITLE = { gore: 'GORE', cheat: 'CHEATS', shop: 'SHOP', maps: 'MAPS', settings: 'SETTINGS', bosses: 'BOSS FIGHTS', loading: 'LOADING' };
function uiSub() {
  const v = uiView();
  return v === 'gore' ? 'Pick a preset, or tune it yourself.' : v === 'cheat' ? 'You clicked it.' : v === 'shop' ? 'Unlocked with kills. You have ' + fmtKills() + '.'
    : v === 'maps' ? 'Pick a map. It loads once, then you are back in.' : v === 'loading' ? '' : inVR ? 'point and pull the trigger · click a stick to close' : 'click to choose · M closes this menu';
}
// the LOADING plate, while a picked map builds
function drawLoadingPlate(g, W, H, styled) {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = styled ? '#ece6de' : '#f2f4f7'; g.font = '800 64px Roboto, Helvetica, Arial, sans-serif';
  g.fillText(UI.loading.toUpperCase(), W / 2, H / 2 - 20);
  g.fillStyle = styled ? '#a59d94' : '#8b94a1'; g.font = '500 32px Roboto, Helvetica, Arial, sans-serif';
  g.fillText('Loading the map...', W / 2, H / 2 + 50);
}
// the pause menu in the same steel-plate style as the main menu, once logos.js is in
let LG = null;
const mmTmp = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function drawMainMenuStyled() {
  const g = UI.canvas.getContext('2d'), W = 1024, H = 970;
  g.clearRect(0, 0, W, H);
  UI.bg ??= LG.drawPanel(mmTmp(W, H), '');
  g.drawImage(UI.bg, 0, 0);
  const title = UI_TITLE[uiView()] ?? 'PAUSED', tc = mmTmp(W, 120);
  LG.drawText(tc.getContext('2d'), title, W / 2, 62, 44, { align: 'center', fill: '#ece6de', track: 0.12 });   // [v67] smaller, so the line under it doesn't run over it
  g.drawImage(tc, 0, 0);
  g.fillStyle = '#a59d94'; g.font = '500 26px Roboto, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(uiSub(), W / 2, 128);
  if (UI.loading) drawLoadingPlate(g, W, H, true);
  if (uiView() === 'help') {
    const [ht, lines] = HELP[UI.help], top = UI.head + UI.rowH;
    g.fillStyle = 'rgba(8,9,10,0.85)'; g.fillRect(50, top + 6, W - 100, UI.rowH * 9 - 12);
    g.fillStyle = '#ff3b2a'; g.font = '800 46px Roboto, Helvetica, Arial, sans-serif'; g.fillText(ht, W / 2, top + 50);
    g.fillStyle = '#ece6de'; g.font = '500 30px Roboto, Helvetica, Arial, sans-serif';
    const gap = Math.min(60, (UI.rowH * 9 - 150) / lines.length);
    lines.forEach((ln, i) => g.fillText(ln, W / 2, top + 118 + i * gap));
  }
  uiRows().forEach((r, i) => {
    if (!r) return;
    const y = UI.head + i * UI.rowH, hot = i === UI.hover, label = (r.sel ? '◀  ' : '') + r.label() + (r.sel ? '  ▶' : '');
    const st = r.locked?.() ? 'disabled' : hot ? 'hover' : 'idle', key = label + '|' + st;
    UI.plates ??= new Map();
    let c = UI.plates.get(key);
    if (!c) { c = LG.drawButton(mmTmp(W - 90, UI.rowH - 8), label, st); if (UI.plates.size > 200) UI.plates.clear(); UI.plates.set(key, c); }
    g.drawImage(c, 45, y + 4);
    if (r.swatch) { g.fillStyle = r.swatch(); g.fillRect(120, y + 18, 40, UI.rowH - 36); }
  });
  UI.tex.needsUpdate = true;
}
function drawMainMenu() {
  if (!UI.mesh.visible) return;
  if (LG) return drawMainMenuStyled();
  const g = UI.canvas.getContext('2d'), W = 1024, H = 970;
  g.fillStyle = '#14171c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e8792b'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 92px Helvetica, Arial, sans-serif'; g.fillText(UI_TITLE[uiView()] ?? 'GORE LAB', W / 2, 62);
  g.fillStyle = '#8b94a1'; g.font = '28px Helvetica, Arial, sans-serif';
  g.fillText(uiSub(), W / 2, 126);
  if (UI.loading) drawLoadingPlate(g, W, H, false);
  if (uiView() === 'help') {
    const [title, lines] = HELP[UI.help], top = UI.head + UI.rowH;
    g.fillStyle = '#1c2026'; g.fillRect(40, top + 6, W - 80, UI.rowH * 9 - 12);
    g.fillStyle = '#e8792b'; g.font = 'bold 50px Helvetica, Arial, sans-serif'; g.fillText(title, W / 2, top + 50);
    g.fillStyle = '#f2f4f7'; g.font = '32px Helvetica, Arial, sans-serif';
    const gap = Math.min(60, (UI.rowH * 9 - 150) / lines.length);
    lines.forEach((ln, i) => g.fillText(ln, W / 2, top + 118 + i * gap));
  }
  uiRows().forEach((r, i) => {
    if (!r) return;
    const y = UI.head + i * UI.rowH, hot = i === UI.hover;
    g.fillStyle = hot ? '#e8792b' : r.locked?.() ? '#1e2126' : i < 2 && uiView() === 'main' ? '#3a2a1c' : '#2a3038'; g.fillRect(40, y + 6, W - 80, UI.rowH - 12);
    if (r.swatch) { g.fillStyle = r.swatch(); g.fillRect(150, y + 18, 46, UI.rowH - 36); }
    g.fillStyle = hot ? '#14171c' : r.locked?.() ? '#7d8794' : '#f2f4f7'; g.font = 'bold 36px Helvetica, Arial, sans-serif';
    g.fillText(r.label(), W / 2, y + UI.rowH / 2);
    if (r.sel) {
      g.font = 'bold 64px Helvetica, Arial, sans-serif';
      g.globalAlpha = hot && UI.side < 0 ? 1 : 0.5; g.fillText('◀', 96, y + UI.rowH / 2);
      g.globalAlpha = hot && UI.side > 0 ? 1 : 0.5; g.fillText('▶', W - 96, y + UI.rowH / 2);
      g.globalAlpha = 1;
    }
  });
  UI.tex.needsUpdate = true;
}
function placeMenu() {
  const head = headPos();
  camera.getWorldDirection(tv); tv.y = 0;
  if (tv.lengthSq() < 0.01) tv.set(0, 0, -1);
  tv.normalize();
  UI.mesh.position.copy(head).addScaledVector(tv, 1.9);
  UI.mesh.position.y = Math.max(1.0, head.y - 0.05);
  UI.mesh.lookAt(head.x, UI.mesh.position.y, head.z);
}
function openMenu() {
  paused = true; UI.mesh.visible = true; bannerMesh.visible = noteMesh.visible = false; STORY.hide(); UI.hover = -1; UI.help = -1; UI.shop = false; UI.cheat = false; UI.gore = false; UI.sub = null; UI.loading = null; UI.pendingMap = null;
  for (const h of [...vrHands, desk]) h.trigger = false;
  rig.updateMatrixWorld(true); placeMenu(); drawMainMenu();
}
function closeMenu() {
  paused = false; played = true; UI.mesh.visible = false; bannerMesh.visible = bannerT > 0; noteMesh.visible = noteT > 0;
  for (const d of UI.dots) d.visible = false;
  hudKey = '';
}
// where a ray meets the menu panel: {row, side, point} or null
const uiQ = new THREE.Quaternion(), uiO = new V3(), uiD = new V3(), uiPt = new V3();
function menuPoint(o, d) {
  uiQ.copy(UI.mesh.quaternion).invert();
  uiO.copy(o).sub(UI.mesh.position).applyQuaternion(uiQ); uiD.copy(d).applyQuaternion(uiQ);
  if (uiD.z > -1e-4) return null;
  const t = -uiO.z / uiD.z, x = uiO.x + uiD.x * t, y = uiO.y + uiD.y * t;
  const u = x / UI.w + 0.5, v = 0.5 - y / UI.h;
  if (t < 0 || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const row = Math.floor((v * 970 - UI.head) / UI.rowH);
  uiPt.copy(o).addScaledVector(d, t - 0.01);
  return { row: row >= 0 && row < uiRows().length && uiRows()[row] ? row : -1, side: u < 0.5 ? -1 : 1, point: uiPt };
}
function menuActivate(hit) {
  if (!hit || hit.row < 0) return;
  const r = uiRows()[hit.row];
  sfx.beep(); r.act(r.sel ? hit.side : 0);
  drawMainMenu();
}
// desktop: aim the menu with the mouse cursor, or the crosshair once the mouse is captured
function deskMenuRay() {
  if (locked) return tv.copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(tq));
  return tv.set(mouseN.x, mouseN.y, 0.5).unproject(camera).sub(headPos()).normalize();
}
function menuClick() { menuActivate(menuPoint(headPos(), deskMenuRay())); }
function updateMainMenu() {
  if (UI.pendingMap) {   // [v67] the LOADING plate has been on screen a few frames: build the map, then straight back into the game
    for (const d of UI.dots) d.visible = false;
    if (--UI.pendingWait > 0) return;
    const k = UI.pendingMap; UI.pendingMap = null;
    try { setMap(k); } catch (e) { console.error(e); }
    UI.loading = null; closeMenu(); return;
  }
  if (UI.follow > 0) { UI.follow--; placeMenu(); }
  let hover = -1, side = 0;
  const point = (i, o, d) => {
    const hit = menuPoint(o, d);
    UI.dots[i].visible = !!hit;
    if (hit) { UI.dots[i].position.copy(hit.point); if (hit.row >= 0) { hover = hit.row; side = hit.side; } }
    return hit;
  };
  if (inVR) {
    vrHands.forEach((h, i) => {
      if (!h.active) { UI.dots[i].visible = false; h.uiAim = false; return; }
      if (h.limp) { h.ctrl.getWorldPosition(h.pos); h.ctrl.getWorldQuaternion(h.quat); }   // a limp arm doesn't stop you using the menu
      const hit = point(i, h.pos, tv.copy(NEG_Z).applyQuaternion(h.quat));
      h.uiAim = !!hit && hit.row >= 0;
      if (h.uiAim) { const L = Math.max(0.05, hit.point.distanceTo(h.pos)); h.ray.scale.z = L / 1.2; h.ray.position.z = -L / 2; }   // (ends on the menu)
      if (h.trigger && !h.menuWas) menuActivate(hit);
      h.menuWas = h.trigger;
    });
  } else point(0, headPos(), deskMenuRay());
  if (paused && (hover !== UI.hover || side !== UI.side)) { UI.hover = hover; UI.side = side; drawMainMenu(); }
}

// the thump of a body hitting the floor: watch the heavy parts for a hard landing
function bodyFalls(dt) {
  for (const d of dummies) {
    d.fallCd = (d.fallCd ?? 0) - dt;
    for (const k of ['pelvis', 'chest', 'head']) {
      const p = d.p[k];
      if (!p || p.pinned || p.gone) continue;
      const vy = (p.pos.y - p.prev.y) / world.dt, was = p.fallV ?? 0;
      p.fallV = vy;
      // was coming down fast last frame, now resting on the floor
      if (was < -1.5 && vy > -0.4 && p.pos.y < p.r + 0.06 && d.fallCd <= 0) {
        d.fallCd = 0.35;
        sfx.bodyfall(p.pos, -was * (k === 'head' ? 0.6 : 1));
        // a long way down
        if (was < -7) {
          const limbs = d.bones.filter(b => b.mesh && !b.broken && !b.severed);
          for (let n = was < -10 ? 3 : 1; n > 0 && limbs.length; n--) d.breakBone(limbs.splice(Math.floor(Math.random() * limbs.length), 1)[0], 0.35 + Math.random() * 0.3, Math.random() < 0.35);
          if (k !== 'head' && d.torsoMesh.visible) d.crushTorso(p.pos, tv.set(0, 1, 0), 0.02, 0.08, 1);
        }
        break;
      }
    }
  }
}

// ------------------------------------------------------------ voices
// how long after one line starts before this can be said, when it isn't a big one
const GAP = { pelted: 1.6, throat: 0.25, agony: 0.2, cough: 0.5, breath: 0.6, retch: 0.3, startled: 4, panicked: 4.5, pleading: 5, whimper: 6 };
const ALWAYS = new Set(['broken', 'legs', 'dieSlow', 'throatCut', 'die', 'burnDie', 'heart', 'passout', 'dismember', 'dismemberArm']);
// One voice per dummy: a big line (death, losing a limb...) cuts off whatever he was
// saying; anything else waits until he's finished talking.
// the splat of something tearing loose
const tearSound = at => { sfx.squish(at); sfx.cut(at); };
const LOOSE = new Set(['organ', 'gut', 'skin', 'spine', 'jaw']);   // bits of them you can hold without holding them
const wrenchSound = at => { sfx.wrench(at); sfx.splat(at); };
// skin tearing: the sound, the buzz in your hand and the mess
function peelFx(k, tore, off) {
  const h = [...vrHands, desk].find(x => x.held?.p === k.end);
  k.heard = (k.heard ?? 0) + tore;
  if (off) { sfx.rip(k.chain[0].pos, 1); sfx.squish(k.chain[0].pos); if (h) { pulse(h, 1, 120); backSpatter(k.chain[0].pos, h, 12); } return; }
  gore.jet(k.chain[0].pos, brN.copy(k.normal).applyQuaternion(k.part.mesh.quaternion), tore * 170, 0.9, 0.7);
  if (h) pulse(h, 0.3 + Math.min(0.6, tore * 60), 22);
  if (k.heard > 0.016) { k.heard = 0; sfx.rip(k.chain[0].pos, Math.min(1, tore * 90)); if (h) { bloody(h, 0.02); h.drip = Math.min(8, (h.drip ?? 0) + 0.4); if (Math.random() < 0.3) backSpatter(k.chain[0].pos, h, 4); } }
}
Dummy.onSay = (d, ev) => {
  if (d.mute) return;   // zombies don't talk
  const now = performance.now() / 1000, talking = d.line && d.line.end > sfx.now() && !(d.line.soft && !GAP[ev]);   // [v71] (a subtitle never holds up a real voice)
  if (!ALWAYS.has(ev) && (talking || now - (d.saidAt ?? -9) < (GAP[ev] ?? 1.6))) return;
  if (talking) d.line.stop();
  d.saidAt = now;
  if (ev === 'throatCut') ev = 'throat';
  d.line = sfx.voice?.(ev, d.p.chest.pos, d.type, d.female ? d.s / 1.1 : d.s) ?? null;   // women: the same recordings, pitched up a little
  if (SCARY.has(ev)) folkAlarm(d.p.chest.pos, 0.3, 14, d);   // screaming frightens anyone who hears it
};

// ------------------------------------------------------------ fire
let flameOn = false;
function flameTool(h, t, dt) {
  if (!h.trigger) return;
  flameOn = true;
  t.muzzle.getWorldPosition(fromV);
  tv.copy(NEG_Z).applyQuaternion(t.aimQ ?? h.quat);
  pulse(h, 0.25, 30);
  t.flameAcc = (t.flameAcc ?? 0) + dt * 110;
  while (t.flameAcc >= 1) {
    t.flameAcc -= 1;
    gore.flame(fromV.x, fromV.y, fromV.z, tv.x * 9 + (Math.random() - 0.5) * 1.4, tv.y * 9 + (Math.random() - 0.5) * 1.4, tv.z * 9 + (Math.random() - 0.5) * 1.4, 0.55 + Math.random() * 0.25, 0.05, true);
  }
}
// flames from the thrower set alight whatever they reach; burning bodies spread it
function updateFire(sdt) {
  gore.forHotFlames((x, y, z, size, i) => {
    for (const d of dummies) {
      const c = d.p.chest.pos, dx = x - c.x, dy = y - c.y, dz = z - c.z;
      if (dx * dx + dy * dy + dz * dz > (1.1 * d.s) ** 2) continue;
      tv.set(x, y, z);
      let near = segSeg(tv, tv, d.p.pelvis.pos, d.p.neck.pos) < (0.2 + size) ** 2;
      for (const b of d.bones) if (!near && segSeg(tv, tv, b.a.pos, b.b.pos) < (b.r + 0.08 + size) ** 2) near = true;
      if (near) { d.ignite(); gore.slowFlame(i); return; }
    }
    for (const b of barrels) if (b.a.pos.distanceTo(tv.set(x, y, z)) < 0.5) { b.heat = (b.heat ?? 0) + sdt * 0.3; if (b.heat > 1) explode(b); }
  });
  for (const d of dummies) {
    if (!d.burn(sdt)) continue;
    // flames licking off the body
    for (let i = 0; i < 3; i++) {
      const p = d.all[Math.floor(Math.random() * d.all.length)];
      gore.flame(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 0.6, 1 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.3, 0.07 + Math.random() * 0.06, false);
    }
    for (const o of dummies) if (o !== d && o.fireT <= 0 && o.p.chest.pos.distanceTo(d.p.chest.pos) < 0.7) o.ignite();
  }
}

// crossbow bolts fly, drop a little, and stick in whatever they hit
const bolts = [];
const boltGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.38, 6); boltGeo.rotateX(Math.PI / 2);
function boltMesh() {
  const m = new THREE.Mesh(boltGeo, M.steel);
  for (const r of [0, Math.PI / 2]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.022, 0.05), M.red); f.position.z = 0.16; f.rotation.z = r; m.add(f); }
  return m;
}
function spawnBolt(pos, dir) {
  const m = boltMesh(); m.position.copy(pos); scene.add(m);
  bolts.push({ pos: pos.clone(), vel: dir.clone().multiplyScalar(45), mesh: m, life: 3, stuck: false });
}
function updateBolts(sdt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    if (b.stuck) { if ((b.life -= sdt) <= 0) { b.mesh.removeFromParent(); bolts.splice(i, 1); } continue; }
    b.vel.y += world.gravity * 0.15 * sdt;
    const step = b.vel.length() * sdt;
    tv2.copy(b.vel).normalize();
    const r = hitscan(b.pos, tv2);
    if (r.t <= step) {
      hitPt.copy(b.pos).addScaledVector(tv2, r.t);
      if (r.kind === 'player') {
        r.part === 'limb' ? hurtPlayer(r.player, 22, null, r.limb, 60, 'shot') : hurtPlayer(r.player, r.part === 'head' ? 80 : 45, tv.copy(tv2).multiplyScalar(1.5));
        gore.spray(hitPt, tv2, 10, 3, 0.5); sfx.stab(hitPt);
        b.mesh.removeFromParent(); bolts.splice(i, 1); continue;
      }
      b.stuck = true; b.life = 20;
      if (r.kind === 'dummy') {
        const d = r.dummy, part = r.bone ? (r.bone.name === 'head' ? d.headMesh : r.bone.mesh) : d.torsoMesh;
        d.addWound(r.bone, hitPt, tv2, 'stab');
        d.hit(r.bone, 2.5, tv.copy(tv2).multiplyScalar(4), hitPt);
        gore.spray(hitPt, tv2, 10, 3, 0.5); sfx.stab(hitPt);
        // pinned in the body part, sticking out the way it went in
        qInv.copy(part.quaternion).invert();
        b.mesh.position.copy(hitPt).addScaledVector(tv2, 0.06).sub(part.position).applyQuaternion(qInv).divideScalar(d.s);
        b.mesh.quaternion.copy(qInv).multiply(tq.setFromUnitVectors(NEG_Z, tv2));
        part.add(b.mesh); b.life = 1e9;
      } else {
        b.mesh.position.copy(hitPt).addScaledVector(tv2, -0.12); b.mesh.quaternion.setFromUnitVectors(NEG_Z, tv2);
        if (r.kind === 'barrel') { if (--r.barrel.hp <= 0) explode(r.barrel); }
        else if (r.kind === 'grenade') r.grenade.fuse = 0.02;
        else gore.sparks(hitPt, 3);
      }
      continue;
    }
    b.pos.addScaledVector(b.vel, sdt);
    b.mesh.position.copy(b.pos); b.mesh.quaternion.setFromUnitVectors(NEG_Z, tv2);
    if ((b.life -= sdt) <= 0) { b.mesh.removeFromParent(); bolts.splice(i, 1); }
  }
}

// ------------------------------------------------------------ enemy behaviour
// Hostile enemies pick up weapons left lying about and use them on you.
const MELEE_HIT = { knife: 14, machete: 20, katana: 26, bat: 16, chainsaw: 32, axe: 26, sledge: 30, hammer: 22, handsaw: 14, arm: 6 };
const onTable = t => t.a.pos.x > TABLE.min.x - 0.1 && t.a.pos.x < TABLE.max.x + 0.1 && t.a.pos.z > TABLE.min.z - 0.1 && t.a.pos.z < TABLE.max.z + 0.1 && t.a.pos.y > 0.7;
function freeTool(t) { return !t.def.toy && !(t.lostT > performance.now()) && !t.held && !t.stuck && !t.holster && !t.embed && !t.npc && !t.npcHol && !t.npcHand && t.kind !== 'spawngun' && !onTable(t); }
function dropWeapon(d) {
  const t = d.weapon;
  if (!t) return;
  d.weapon = null; t.npc = null; t.claim = null;
  t.a.pinned = t.b.pinned = false;
  d.gunner = !!d.item && d.item.kind === 'gun';
  cbStop(d); d.aimAt = null;
}
// a weapon in an enemy's hand follows the hand; guns point at you
function holdWeapon(d, head) {
  const t = d.weapon, hand = d.p.rHand;
  if (!d.alive || d.gone || d.bone.rForearm.severed || d.bone.rUpperArm.severed || d.heldBy || d.bleedOut) { dropWeapon(d); return; }
  if (t.def.melee) tv.subVectors(hand.pos, d.bone.rForearm.a.pos).normalize().lerp(UP, 0.5).normalize();
  else tv.subVectors(d.aimAt ?? head, hand.pos).normalize();
  if (!t.def.melee && d.gunLow) { npcHandPose(d, 'hand', t.mesh.quaternion); tv.copy(NEG_Z).applyQuaternion(t.mesh.quaternion); }
  else if (!t.def.melee) { tv.y += (d.kick ?? 0) * 0.35; tv.normalize(); bodyFrame(d); toolQuat(tv, hv2, t.mesh.quaternion); }
  else t.mesh.quaternion.setFromUnitVectors(NEG_Z, tv);
  t.mesh.position.copy(hand.pos);
  t.a.pos.copy(hand.pos); t.b.pos.copy(hand.pos).addScaledVector(tv, t.def.len);
  t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
}
// an armed enemy firing at you
function enemyFire(d, head) {
  const t = d.weapon, def = t.def;
  t.mesh.updateMatrixWorld(true);
  const from = t.muzzle ? t.muzzle.getWorldPosition(tv2) : tv2.copy(t.b.pos);
  t.flashT = 0.05; if (t.flash) t.flash.visible = true;
  sfx.shot(def.sound ?? t.kind, from); muzzles.shot(t, def.sound ?? t.kind);
  dirV.subVectors(head, from).normalize();
  if (def.rocket) { spawnRocket(from, dirV); return; }
  if (def.launcher) { const g = spawnGrenade(from.x, from.y, from.z, true); g.p.setVelocity(tv.copy(dirV).multiplyScalar(11).add(tv3.set(0, 2.5, 0)), world.dt); g.fuse = 1.8; g.impact = true; return; }
  if (def.bolt) { spawnBolt(from, tv.copy(dirV).add(tv3.set((Math.random() - 0.5) * 0.08, 0.02, (Math.random() - 0.5) * 0.08)).normalize()); if (Math.random() < 0.35 && !COOL.takes(d, from, head, 3)) damagePlayer(25); return; }
  let dmg = 0;
  for (let i = 0; i < (def.pellets ?? 1); i++) {
    const to = tv3.copy(head).add(tv.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6));
    tracer(from, to);
    if (Math.random() < 0.35) dmg += Math.min(20, 7 * (def.dmg ?? 1));
  }
  if (dmg) { damagePlayer(dmg); if (Math.random() < 0.4) Dummy.say(d, 'taunt'); }
}
function updateArmed(d, sdt, head, dist) {
  if (d.sheathKind) sheathTick(d);
  if (d.hol || d.ga || d.weapon || d.cb) npcArms(d, sdt, head, dist);
  if (d.ga) return;
  if (d.folk && !d.weapon) return;   // townsfolk don't go looking for weapons
  if (d.weapon) {
    holdWeapon(d, head);
    if (d.sentry) d.sentry.hold?.();   // [manor] both hands on it, the way his arms are carrying it
    const t = d.weapon;
    if (!t) return;
    const hostile = ((S.hostile && !d.folk) || d.aggro) && !d.sentry;   // [manor] (and their own shooting)
    if (t.def.melee || !hostile || !d.alive || d.state !== 'stand' || d.vit.helpless || d.heldBy) { if (d.cb) cbStop(d); return; }
    d.hold = false;
    gunBrain(d, sdt, head, dist);
    return;
  }
  // unarmed and hostile: go and get the nearest weapon lying around
  if (!d.alive || d.noPickup || d.state !== 'stand' || d.heldBy || d.item || !(S.hostile || d.aggro)) { if (d.goal) { d.goal = null; if (d.seek) d.seek.claim = null; d.seek = null; } return; }
  if (d.seek && (!freeTool(d.seek) || d.seek.claim !== d)) { d.seek = null; d.goal = null; }
  if (!d.seek && (d.seekT = (d.seekT ?? 0) - sdt) <= 0) {
    d.seekT = 0.6;
    let best = null, bd = 6;
    for (const t of tools) {
      if (!freeTool(t) || (t.claim && t.claim !== d)) continue;
      const dd = Math.hypot(t.a.pos.x - d.p.pelvis.pos.x, t.a.pos.z - d.p.pelvis.pos.z);
      if (dd < bd) { bd = dd; best = t; }
    }
    if (best) { d.seek = best; best.claim = d; }
  }
  if (d.seek) {
    const t = d.seek;
    d.goal = { x: t.a.pos.x, z: t.a.pos.z };
    if (Math.hypot(t.a.pos.x - d.p.pelvis.pos.x, t.a.pos.z - d.p.pelvis.pos.z) < 0.6 * d.s) {
      // picked it up
      d.goal = null; d.seek = null;
      d.weapon = t; t.npc = d; t.claim = null; t.a.pinned = t.b.pinned = true;
      d.gunner = !t.def.melee; d.wShootT = 1.2;
      Dummy.say(d, 'attack');
    }
  }
}
function updateEnemies(sdt) {
  const head = headPos();
  if (PV.ok && sdt > 0) PV.speed += (Math.hypot(head.x - PV.last.x, head.z - PV.last.z) / sdt - PV.speed) * Math.min(1, sdt * 4);
  PV.last.copy(head); PV.ok = true;
  pistolScan();
  for (const d of [...dummies]) {
    updateArmed(d, sdt, head, Math.hypot(d.p.chest.pos.x - head.x, d.p.chest.pos.z - head.z));
    const dist = Math.hypot(d.p.chest.pos.x - head.x, d.p.chest.pos.z - head.z);
    if (d.gunner && d.item && !d.weapon && d.alive && d.state === 'stand' && !d.heldBy && (S.hostile || d.aggro) && dist < 16 && dist > 1.2) {
      if (!d.vit.helpless && (d.shootT -= sdt / (1 + d.vit.level)) <= 0) {
        d.shootT = 1.3 + Math.random() * 1.3;
        const from = tv2.copy(NEG_Z).applyQuaternion(d.item.mesh.quaternion).multiplyScalar(0.2 * d.s).add(d.item.mesh.position);
        const to = tv3.copy(head).add(tv.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.5));
        tracer(from, to); sfx.shot('pistol', from); muzzles.at(from, to, 'pistol');
        if (Math.random() < 0.4 && !COOL.takes(d, d.p.rHand.pos, head, 1)) { damagePlayer(8); if (Math.random() < 0.5) Dummy.say(d, 'taunt'); }
      }
    }
    if (d.bomb && !d.bombDone) {
      if (d.bombT === undefined && ((d.alive && dist < 1.6 * d.s && (S.hostile || d.aggro)) || !d.alive)) { d.bombT = d.alive ? 0.9 : 0.35; if (d.alive) Dummy.say(d, 'bomber'); }
      if (d.bombT !== undefined) {
        const before = d.bombT; d.bombT -= sdt;
        if (Math.floor(before * 8) !== Math.floor(d.bombT * 8)) sfx.tick();
        if (d.bombT <= 0) { d.bombDone = true; blast(d.p.chest.pos.clone(), 5, false, true); }
      }
    }
  }
}

// ------------------------------------------------------------ NPC GUNS
// Pistols live in holsters on the right hip: some people carry one, gunmen always do.
// They're real guns: take one off a body (or off a living hip) and it's yours. Someone
// calm who sees a pistol lying about walks over, bends down for it, looks it over and
// holsters it. Anyone with a gun who decides to fight draws it first, and a gunfight is
// a fight: they use cover, peek and shoot, move, flank, reload, back off when you close in.
const PISTOLS = new Set(['pistol', 'revolver', 'compact', 'service', 'handcannon', 'mpistol', 'snub']);
const hv1 = new V3(), hv2 = new V3(), hv3 = new V3(), hb = new V3(), ht = new V3(), hx2 = new V3(), hp1 = new V3(), hM = new THREE.Matrix4(), hq1 = new THREE.Quaternion(), hq2 = new THREE.Quaternion();
const LOSD = new V3(), hidePt = new V3(), peekPt = new V3(), nsF = new V3(), nsT = new V3(), nsD = new V3(), qz = new V3(), qy = new V3(), qx = new V3(), toBody0 = new V3();
const SHOT = { t: -1, o: new V3(), d: new V3() };   // your last shot (they flinch from ones that come close)
const PV = { last: new V3(), speed: 0, ok: false };   // how fast you're moving (harder to hit)
const CB_STILL = { x: 0, z: 0 };
// nothing solid between a and b?
function losClear(a, b) {
  LOSD.subVectors(b, a); const L = LOSD.length(); if (L < 0.05) return true; LOSD.divideScalar(L);
  for (const bx of world.boxes) {
    if (bx === TABLE || bx.walk || (bx.max.y - bx.min.y < 0.3 && bx.max.y < 1.0)) continue;
    const t = rayBox(a, LOSD, bx); if (t > 0.02 && t < L - 0.05) return false;
  }
  return true;
}
// how far a ray goes before it hits a wall or a box
function worldRay(o, d, max = 40) {
  let best = max;
  for (const ax of ['x', 'z']) if (d[ax] > 1e-6) best = Math.min(best, (HALF - o[ax]) / d[ax]); else if (d[ax] < -1e-6) best = Math.min(best, (-HALF - o[ax]) / d[ax]);
  if (d.y < -1e-6) best = Math.min(best, -o.y / d.y); else if (d.y > 1e-6) best = Math.min(best, (CEIL - o.y) / d.y);
  for (const b of world.boxes) { if (b === TABLE) continue; const t = rayBox(o, d, b); if (t > 0.02 && t < best) best = t; }
  return best;
}
// a body's right (hv1), up (hv2) and forward (hv3) in the world
function bodyFrame(d) {
  const P = d.p; hv1.subVectors(P.rHip.pos, P.lHip.pos); hv1.y = 0;
  if (hv1.lengthSq() < 1e-6) hv1.set(Math.cos(d.yaw), 0, -Math.sin(d.yaw)); hv1.normalize();
  hv2.subVectors(P.chest.pos, P.pelvis.pos); if (hv2.lengthSq() < 1e-6) hv2.set(0, 1, 0); hv2.normalize();
  hv3.crossVectors(hv1, hv2).normalize();
}
// a gun's turn, given which way its barrel and the top of it point
function toolQuat(barrel, top, out) {
  const z = qz.copy(barrel).negate().normalize(), y = qy.copy(top).addScaledVector(z, -top.dot(z));
  if (y.lengthSq() < 1e-6) y.set(0, 1, 0).addScaledVector(z, -z.y);
  y.normalize(); const x = qx.crossVectors(y, z);
  hM.makeBasis(x, y, z); return out.setFromRotationMatrix(hM);
}
function setTool(t, pos, q) {
  t.mesh.position.copy(pos); t.mesh.quaternion.copy(q);
  hb.copy(NEG_Z).applyQuaternion(q);
  t.a.pos.copy(pos); t.b.pos.copy(pos).addScaledVector(hb, t.def.len); t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
}
// in the holster: grip up and back at the right hip, barrel down
function holsterPose(d, outPos, outQ) {
  bodyFrame(d); const s = d.s;
  outPos.copy(d.p.rHip.pos).addScaledVector(hv1, 0.085 * s).addScaledVector(hv3, -0.025 * s).addScaledVector(hv2, 0.05 * s);
  hb.copy(hv2).negate().addScaledVector(hv3, 0.16).normalize();
  return toolQuat(hb, hv3, outQ);
}
// A leather holster on the belt for anyone who carries one (it stays there when the gun's out).
// Someone who picks a gun up off the floor has none: theirs goes in the waistband.
const SHEATH = { geo: null, mat: null }, shP = new V3(), shQ = new THREE.Quaternion();
function sheathTick(d) {
  if (!d.sheath) {
    const def = GUNS[d.sheathKind]; if (!def) return;
    SHEATH.geo ??= (() => {   // moulded: full height at the grip end, tapering to a rounded toe at the muzzle (unit size, scaled per gun)
      const sh = new THREE.Shape();
      sh.moveTo(0.5, 0.5); sh.lineTo(-0.38, 0.42); sh.quadraticCurveTo(-0.5, 0.4, -0.5, 0.25); sh.lineTo(-0.5, -0.2);
      sh.quadraticCurveTo(-0.5, -0.42, -0.3, -0.45); sh.lineTo(0.42, -0.5); sh.quadraticCurveTo(0.5, -0.5, 0.5, -0.38); sh.lineTo(0.5, 0.5);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.06, bevelSegments: 2, curveSegments: 6 });
      g.translate(0, 0, -0.35); g.rotateY(-Math.PI / 2);   // the outline is in z / y, the thickness along x
      return g;
    })();
    SHEATH.mat ??= new THREE.MeshStandardMaterial({ color: 0x1f1912, roughness: 0.55, metalness: 0.04 });
    const mz = def.muzzle ?? [0, 0.04, -0.15], m = new THREE.Mesh(SHEATH.geo, SHEATH.mat);
    m.scale.set(0.046, 0.072, Math.abs(mz[2]) + 0.034); m.userData.off = new V3(0, mz[1] - 0.006, mz[2] / 2 + 0.012);
    d.group.add(m); d.sheath = m;
  }
  const m = d.sheath;
  m.visible = d.group.visible !== false && !d.p.rHip?.detached && !d.p.pelvis?.detached;
  if (!m.visible) return;
  holsterPose(d, shP, shQ);
  m.quaternion.copy(shQ); m.position.copy(m.userData.off).applyQuaternion(shQ).add(shP).sub(d.group.position);
}
// in the hand: along the forearm, or held up to look at (turned this way and that)
function npcHandPose(d, mode, outQ) {
  const P = d.p; bodyFrame(d);
  if (mode === 'inspect') {
    const w = Math.sin(d.time * 1.05) * 0.6;
    hb.copy(hv3).multiplyScalar(0.5 + 0.4 * Math.sin(w)).addScaledVector(hv1, -0.85 * Math.cos(w)).addScaledVector(hv2, 0.12).normalize();
    const roll = Math.sin(d.time * 1.6) * 1.2;
    ht.copy(hv2).addScaledVector(hb, -hv2.dot(hb)).normalize(); hx2.crossVectors(hb, ht);
    ht.multiplyScalar(Math.cos(roll)).addScaledVector(hx2, Math.sin(roll));
  } else { hb.subVectors(P.rHand.pos, P.rElbow.pos).normalize(); ht.copy(hv2).addScaledVector(hb, -hv2.dot(hb)); if (ht.lengthSq() < 1e-4) ht.copy(hv3); }
  return toolQuat(hb, ht, outQ);
}
function giveHolster(d, kind) {
  if (!GUNS[kind] || d.hol) return null;
  const t = makeTool(kind, d.root.x, 1, d.root.z);
  t.npcHol = d; t.a.pinned = t.b.pinned = true; d.hol = { t }; d.sheathKind = kind;
  holsterPose(d, hp1, hq1); setTool(t, hp1, hq1);
  return t;
}
function releaseNpcTool(t) {   // let go of it wherever it is (it falls)
  if (t.npcHol) { t.npcHol.hol = null; t.npcHol = null; }
  if (t.npcHand) { t.npcHand = null; }
  t.a.pinned = t.b.pinned = false; t.claim = null;
}
// the hand that's busy with a gun: what it's doing right now
function endGA(d) {
  const g = d.ga; d.ga = null; d.pose = null; d.reach = null; d.gunLow = false;
  if (g && g.hold != null) d.hold = g.hold;
}
function abortGA(d) {
  const g = d.ga; if (!g) return;
  if (g.t && g.t.npcHand === d) {
    if (g.kind === 'draw' && g.ph > 0 && d.alive && d.state === 'stand' && !d.heldBy) { armWith(d, g.t); return; }   // nearly out: keep it
    releaseNpcTool(g.t);
  }
  if (g.kind === 'pickup' && g.tool && g.tool.claim === d) g.tool.claim = null;
  endGA(d);
}
function armWith(d, t) {
  t.npcHand = null; t.npcHol = null;
  d.weapon = t; t.npc = d; t.claim = null; t.a.pinned = t.b.pinned = true;
  d.gunner = !t.def.melee; d.wShootT = 0.6; d.oneHand = !!t.def.melee;
  endGA(d);
}
function startDraw(d) {
  const t = d.hol?.t; if (!t || d.ga || d.weapon) return;
  d.ga = { kind: 'draw', ph: 0, t, time: 0, hold: d.hold }; d.hold = true;
}
function startHolster(d) {
  const t = d.weapon; if (!t || d.ga || !PISTOLS.has(t.kind) || d.hol) return;
  d.weapon = null; t.npc = null; d.gunner = false; cbStop(d); d.aimAt = null;
  t.npcHand = d; d.ga = { kind: 'holster', ph: 0, t, time: 0, hold: d.hold }; d.hold = true;
}
function startPickup(d, t) {
  t.claim = d; d.ga = { kind: 'pickup', ph: 'go', tool: t, t: null, time: 0, hold: d.hold };
}
// Run whatever a hand is doing with a gun: drawing, holstering, picking one up and looking it over.
function gaTick(d, dt) {
  const g = d.ga, P = d.p;
  if (!d.alive || d.state !== 'stand' || d.heldBy || d.bone.rForearm.severed || d.bone.rUpperArm.severed || d.fireT > 0) { abortGA(d); return; }
  g.time += dt;
  if (g.kind === 'draw') {
    // hand to the hip, grip it, up and out
    d.pose = 'reach'; d.goal = null;
    if (g.ph === 0) {
      d.reach = [0.23, 0.98, -0.03];
      holsterPose(d, hp1, hq1); setTool(g.t, hp1, hq1);
      if (g.time > 0.28 || (g.time > 0.12 && P.rHand.pos.distanceTo(hp1) < 0.09)) { g.ph = 1; g.time = 0; g.t.npcHol = null; d.hol = null; g.t.npcHand = d; }
    }
    else if (g.ph === 1) { d.reach = [0.21, 1.14, 0.12]; holsterPose(d, hp1, hq1); npcHandPose(d, 'hand', hq2); hq1.slerp(hq2, Math.min(1, g.time / 0.2)); setTool(g.t, P.rHand.pos, hq1); if (g.time > 0.2) { g.ph = 2; g.time = 0; } }
    else { d.reach = [0.16, 1.38, 0.42]; npcHandPose(d, 'hand', hq1); setTool(g.t, P.rHand.pos, hq1); if (g.time > 0.22) armWith(d, g.t); }
    return;
  }
  if (g.kind === 'holster') {
    d.pose = 'reach'; d.goal = null; d.reach = [0.23, 0.98, -0.03];
    if (g.ph !== 'done') {
      const k = Math.min(1, g.time / 0.55);
      npcHandPose(d, 'hand', hq1); holsterPose(d, hp1, hq2); hq1.slerp(hq2, Math.max(0, (k - 0.35) / 0.65)); setTool(g.t, P.rHand.pos, hq1);
      if (g.time > 0.6 || (k > 0.6 && P.rHand.pos.distanceTo(hp1) < 0.06)) { g.t.npcHand = null; g.t.npcHol = d; d.hol = { t: g.t }; g.ph = 'done'; }
    }
    else { d.pose = null; if (g.time > 0.85) endGA(d); }
    return;
  }
  // picking one up
  const t = g.tool;
  if (!g.t && (!t || t.held || t.npc || t.npcHol || (t.npcHand && t.npcHand !== d) || t.stuck || t.holster || tools.indexOf(t) < 0)) { if (t?.claim === d) t.claim = null; endGA(d); return; }
  if (d.folk && d.folk.fear > 0.3 && g.t) { releaseNpcTool(g.t); endGA(d); return; }   // something's happened: drop it
  const me = P.pelvis.pos;
  switch (g.ph) {
    case 'go': {
      const dx = t.a.pos.x - me.x, dz = t.a.pos.z - me.z, L = Math.hypot(dx, dz) || 1;
      d.hold = false; d.pose = null; d.goal = { x: t.a.pos.x - dx / L * 0.3 * d.s, z: t.a.pos.z - dz / L * 0.3 * d.s }; d.goalSpeed = 0.75;   // (walking stops ~0.35 m short of a goal)
      if (L < 0.8 * d.s || g.time > 14) { g.ph = 'bend'; g.time = 0; d.goal = null; d.hold = true; d.faceYaw = Math.atan2(dx, dz); }
      break;
    }
    case 'bend': {
      d.pose = 'pickup'; d.hold = true;
      toBody(d, t.a.pos, toBody0);
      d.reach = [Math.max(-0.05, Math.min(0.3, toBody0.x)), Math.max(0.06, toBody0.y - (d.base ?? 0) / d.s + 0.02), Math.max(0.2, Math.min(0.62, toBody0.z))];
      if (g.time > 0.55 && (P.rHand.pos.distanceTo(t.a.pos) < 0.13 || g.time > 1.3)) { g.t = t; t.npcHand = d; t.claim = null; t.a.pinned = t.b.pinned = true; g.ph = 'rise'; g.time = 0; }
      break;
    }
    case 'rise': d.pose = 'inspect'; d.pkT = 0; npcHandPose(d, 'hand', hq1); setTool(g.t, P.rHand.pos, hq1); if (g.time > 0.6) { g.ph = 'look'; g.time = 0; } break;
    case 'look': {
      d.pose = 'inspect'; d.pkT = g.time;
      npcHandPose(d, 'hand', hq2); npcHandPose(d, 'inspect', hq1); hq2.slerp(hq1, Math.min(1, g.time / 0.4)); setTool(g.t, P.rHand.pos, hq2);
      if (g.time > 2.2) { g.ph = 'stow'; g.time = 0; }
      break;
    }
    case 'stow': {
      d.pose = 'reach'; d.reach = [0.23, 0.98, -0.03];
      const k = Math.min(1, g.time / 0.6);
      npcHandPose(d, 'hand', hq1); holsterPose(d, hp1, hq2); hq1.slerp(hq2, k); setTool(g.t, P.rHand.pos, hq1);
      if (g.time > 0.65 && (P.rHand.pos.distanceTo(hp1) < 0.07 || g.time > 0.9)) { g.t.npcHand = null; g.t.npcHol = d; d.hol = { t: g.t }; g.t = null; g.ph = 'done'; g.time = 0; }
      break;
    }
    case 'done': d.pose = null; if (g.time > 0.35) endGA(d); break;
  }
}
// someone calm with an empty holster sees a pistol lying about
let pkScanI = 0;
function pistolScan() {
  if (!dummies.length) return;
  const d = dummies[pkScanI = (pkScanI + 1) % dummies.length];
  if (!d || !d.alive || d.asleep || d.state !== 'stand' || d.heldBy || d.ga || d.hol || d.weapon || d.item || d.aggro || d.noPickup || d.seated || d.bomb || d.boss) return;
  if (!d.folk && S.hostile) return;
  if (d.folk && (d.folk.state !== 'calm' || d.folk.fear > 0.1 || /dj|bartender|queue|stall|sitter|clerk|cashier/.test(d.folk.role ?? ''))) return;
  const me = d.p.pelvis.pos, eye = d.p.head.pos, fl = d.base ?? 0;
  let best = null, bd = 7;
  for (const t of tools) {
    if (!PISTOLS.has(t.kind) || !freeTool(t) || (t.claim && t.claim !== d)) continue;
    if (t.a.pos.y > fl + 1.2 || t.a.pos.y < fl - 0.4) continue;
    const dd = Math.hypot(t.a.pos.x - me.x, t.a.pos.z - me.z);
    if (dd < bd && losClear(eye, t.a.pos) && (dd < 1 || walkable(me.x, me.z, t.a.pos.x, t.a.pos.z, 0.22))) { bd = dd; best = t; }
  }
  if (best) startPickup(d, best);
}

// ---- a gunfight
const MAGS = def => def.mag ?? (def.auto ? 24 : def.pellets > 1 ? 2 : def.dmg >= 4 ? 6 : 13);
const RELOAD = def => def.pellets > 1 ? 2.4 : def.dmg >= 4 ? 2.6 : 1.7;
function newCB() { return { st: 'react', t: 0, dur: 0, see: false, losT: 0, last: new V3(), lastT: 99, sup: 0, mag: null, burst: 1 + Math.floor(Math.random() * 2), shotT: 0.3, aimT: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 0, kneel: false, cover: null, path: null, pi: 0, dest: null, phase: 'hide', hideT: 0, peekT: 0, cycles: 0, relT: 0, shotSeen: SHOT.t, chkT: 0, mv: { x: 0, z: 0 }, react: 0.3 + Math.random() * 0.5 }; }
// cover: spots round the solid things on the ground floor, worked out once per map
const COV = { src: null, n: 0, spots: [] };
function coverSpots() {
  if (COV.src === world.boxes && COV.n === world.boxes.length) return COV.spots;
  COV.src = world.boxes; COV.n = world.boxes.length;
  const out = [], o = 0.42;
  for (const b of world.boxes) {
    if (b === TABLE || b.min.y > 0.2 || b.max.y < 0.85) continue;
    const w = b.max.x - b.min.x, dz = b.max.z - b.min.z;
    if ((w < 0.15 && dz < 0.15) || w > 40 || dz > 40) continue;
    const low = b.max.y < 1.45;
    for (const [ax, az, bx, bz, nx, nz] of [[b.min.x, b.min.z, b.max.x, b.min.z, 0, -1], [b.min.x, b.max.z, b.max.x, b.max.z, 0, 1], [b.min.x, b.min.z, b.min.x, b.max.z, -1, 0], [b.max.x, b.min.z, b.max.x, b.max.z, 1, 0]]) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.6));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n, x = ax + (bx - ax) * k + nx * o, z = az + (bz - az) * k + nz * o;
        if (Math.abs(x) < HALF - 0.5 && Math.abs(z) < HALF - 0.5) out.push({ x, z, b, low, nx, nz, claim: null });
      }
    }
  }
  COV.spots = out.filter(c => !world.boxes.some(b => b !== TABLE && b.max.y > 0.45 && b.min.y < 1.6 && c.x > b.min.x - 0.18 && c.x < b.max.x + 0.18 && c.z > b.min.z - 0.18 && c.z < b.max.z + 0.18));
  return COV.spots;
}
function findCover(d, head, maxR) {
  if ((d.base ?? 0) > 0.5) return null;   // (upstairs: no nav up there)
  const me = d.p.pelvis.pos, cand = [];
  for (const c of coverSpots()) {
    if (c.claim && c.claim !== d && c.claim.alive && c.claim.cb) continue;
    const dm = Math.hypot(c.x - me.x, c.z - me.z); if (dm > maxR) continue;
    const dp = Math.hypot(c.x - head.x, c.z - head.z); if (dp < 3) continue;
    if ((head.x - c.x) * c.nx + (head.z - c.z) * c.nz > -0.25) continue;   // the box isn't between you and it
    cand.push([dm + Math.abs(dp - 7) * 0.45 + Math.random() * 1.2, c]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(7, cand.length); i++) {
    const c = cand[i][1];
    if (losClear(head, hidePt.set(c.x, c.low ? 0.92 : 1.45, c.z))) continue;   // you'd see them there
    let peek = null;   // where to shoot from: standing up over it, or stepping out past the end of it
    if (c.low) { if (losClear(head, peekPt.set(c.x, 1.5, c.z))) peek = { x: c.x, z: c.z }; }
    else for (const k of [0.6, -0.6, 1.0, -1.0]) { const px = c.x - c.nz * k, pz = c.z + c.nx * k; if (walkable(c.x, c.z, px, pz, 0.2) && losClear(head, peekPt.set(px, 1.5, pz))) { peek = { x: px, z: pz }; break; } }
    if (!peek) continue;
    if (!walkable(me.x, me.z, c.x, c.z, 0.24) && !navPath(me.x, me.z, c.x, c.z)) continue;
    return { c, peek };
  }
  return null;
}
function flankSpot(d, head) {
  if ((d.base ?? 0) > 0.5) return null;
  const me = d.p.pelvis.pos, a0 = Math.atan2(me.x - head.x, me.z - head.z), r = 5 + Math.random() * 3;
  for (const da of Math.random() < 0.5 ? [1.1, -1.1, 0.7, -0.7] : [-1.1, 1.1, -0.7, 0.7]) {
    const x = head.x + Math.sin(a0 + da) * r, z = head.z + Math.cos(a0 + da) * r;
    if (Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1 || !navFree(x, z)) continue;
    if (!losClear(head, peekPt.set(x, 1.5, z))) continue;
    if (navPath(me.x, me.z, x, z)) return { x, z };
  }
  return null;
}
function cbRelease(cb) { if (cb.cover) { cb.cover.c.claim = null; cb.cover = null; } cb.path = null; }
function cbGo(d, cb, speed) {   // walk/run the path to cb.dest; null when there
  const me = d.p.pelvis.pos;
  if (!cb.path) { cb.path = ((d.base ?? 0) < 0.5 && navPath(me.x, me.z, cb.dest.x, cb.dest.z)) || [cb.dest]; cb.pi = 0; }
  let wp = cb.path[cb.pi];
  while (wp && Math.hypot(wp.x - me.x, wp.z - me.z) < (cb.pi === cb.path.length - 1 ? 0.22 : 0.4)) wp = cb.path[++cb.pi];
  if (!wp) return null;
  const dx = wp.x - me.x, dz = wp.z - me.z, L = Math.hypot(dx, dz) || 1;
  cb.mv.x = dx / L * speed; cb.mv.z = dz / L * speed; return cb.mv;
}
function cbPlan(d, cb, head, dist) {
  cbRelease(cb); cb.t = 0; cb.dur = 0;
  const hurt = d.vit.blood < 0.6 || d.vit.level > 0.35;
  if (dist < 2.3) { cb.st = 'back'; return; }
  if (cb.mag <= 0) { const c = findCover(d, head, 5); if (c) { cb.cover = c; c.c.claim = d; cb.dest = { x: c.c.x, z: c.c.z }; cb.st = 'tocover'; return; } cb.st = 'reload'; cb.relT = 0; return; }
  const r = Math.random();
  if (!cb.see && cb.lastT > 2.5) { cb.st = 'push'; cb.dest = { x: cb.last.x, z: cb.last.z }; return; }
  if (cb.sup > 0.35 || hurt || r < 0.55) { const c = findCover(d, head, hurt ? 12 : 9); if (c) { cb.cover = c; c.c.claim = d; cb.dest = { x: c.c.x, z: c.c.z }; cb.st = 'tocover'; return; } }
  if (r > 0.72 && dist > 4 && !hurt) { const f = flankSpot(d, head); if (f) { cb.st = 'flank'; cb.dest = f; return; } }
  cb.st = 'strafe'; cb.dur = 2.5 + Math.random() * 3;
}
function npcAcc(d, cb, dist, moving) {
  let a = Math.max(0.1, Math.min(0.62, 0.72 - 0.045 * dist));
  if (moving) a *= 0.55;
  if (PV.speed > 1.3) a *= 0.6;
  a *= 1 - 0.55 * Math.min(1, cb.sup);
  if (cb.aimT < 0.6) a *= 0.6;
  a *= 1 - 0.5 * Math.min(1, d.vit.level);
  if (d.boss) a *= 1.25;
  if (d.folk && !d.bouncer) a *= 0.75;   // a bloke in a bar isn't a marksman
  return a;
}
function npcShoot(d, t, head, acc) {
  const def = t.def;
  if (def.rocket || def.launcher || def.bolt) { enemyFire(d, head); d.kick = 1; return; }
  t.mesh.updateMatrixWorld(true);
  const from = t.muzzle ? t.muzzle.getWorldPosition(nsF) : nsF.copy(t.b.pos);
  t.flashT = 0.05; if (t.flash) t.flash.visible = true; d.kick = 1;
  sfx.shot(def.sound ?? t.kind, from); muzzles.shot(t, def.sound ?? t.kind);
  folkAlarm(from, 0.7, 26, d);
  let dmg = 0;
  for (let i = 0; i < (def.pellets ?? 1); i++) {
    if (Math.random() < acc * (def.pellets > 1 ? 0.5 : 1)) {
      nsT.copy(head).add(tv.set((Math.random() - 0.5) * 0.2, -0.1 - Math.random() * 0.3, (Math.random() - 0.5) * 0.2));
      { const hit = COOL.takes(d, from, nsT, def.pellets > 1 ? 0.5 : def.dmg); if (hit) { tracer(from, hit); continue; } }   // [v71] into your human shield
      tracer(from, nsT);
      dmg += def.pellets > 1 ? 3.2 : 5 + 2.5 * Math.min(3, def.dmg ?? 1);
    } else {   // a miss: past your head, into whatever's behind you
      const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.7;
      nsD.subVectors(head, from).normalize(); tv.set(-nsD.z, 0, nsD.x).normalize();
      nsT.copy(head).addScaledVector(tv, Math.cos(a) * r); nsT.y += Math.sin(a) * r * 0.7;
      nsD.subVectors(nsT, from).normalize();
      const L = worldRay(from, nsD);
      nsT.copy(from).addScaledVector(nsD, L); tracer(from, nsT);
      if (L < 39) gore.sparks(nsT, 2);
    }
  }
  if (dmg) { damagePlayer(Math.min(28, Math.round(dmg))); if (Math.random() < 0.22) Dummy.say(d, 'taunt'); }
}
function gunBrain(d, dt, head, dist) {
  const t = d.weapon, def = t.def, cb = d.cb ??= newCB(), me = d.p.pelvis.pos, eye = d.p.head.pos, ground = (d.base ?? 0) < 0.5;
  if (cb.mag == null) cb.mag = MAGS(def);
  (d.aimAt ??= new V3()).set(head.x, head.y - 0.22, head.z);
  if ((cb.losT -= dt) <= 0) { cb.losT = 0.16 + Math.random() * 0.12; cb.see = dist < 32 && losClear(eye, head); }
  if (cb.see) { cb.last.copy(head); cb.lastT = 0; cb.aimT += dt; } else { cb.lastT += dt; cb.aimT = 0; }
  cb.sup = Math.max(0, cb.sup - dt * 0.45); cb.t += dt;
  if (SHOT.t > cb.shotSeen) {   // one of yours went past
    cb.shotSeen = SHOT.t; tv.subVectors(eye, SHOT.o); const along = tv.dot(SHOT.d);
    if (along > 0) { const r = tv.addScaledVector(SHOT.d, -along).length(); if (r < 1.6) cb.sup = Math.min(1.5, cb.sup + (r < 0.6 ? 0.9 : 0.5)); }
  }
  if (d.hurtT > 0 && !cb.hurtSeen) { cb.sup = Math.min(1.5, cb.sup + 0.6); cb.hurtSeen = true; } else if (!(d.hurtT > 0)) cb.hurtSeen = false;
  let move = null, fireOK = false, low = false, moving = false;
  const ux = (head.x - me.x) / (dist || 1), uz = (head.z - me.z) / (dist || 1);
  if (cb.st !== 'react' && cb.st !== 'back' && dist < 2.0) { cbRelease(cb); cb.st = 'back'; cb.t = 0; }
  switch (cb.st) {
    case 'react': if (cb.t > cb.react) { Dummy.say(d, 'attack'); cbPlan(d, cb, head, dist); } break;
    case 'strafe': {
      if ((cb.strafeT -= dt) <= 0) { cb.strafeT = 0.9 + Math.random() * 1.8; cb.strafe = Math.random() < 0.5 ? -1 : 1; cb.kneel = Math.random() < 0.18; }
      if (cb.kneel) low = !cb.see ? false : cb.strafeT > 0.5;
      if (!low) {
        const pref = def.pellets > 1 ? 3.5 : def.auto ? 6 : 7, rad = Math.max(-0.8, Math.min(0.8, (dist - pref) * 0.5));
        cb.mv.x = -uz * cb.strafe * 0.95 + ux * rad; cb.mv.z = ux * cb.strafe * 0.95 + uz * rad;
        if (ground && !walkable(me.x, me.z, me.x + cb.mv.x * 0.8, me.z + cb.mv.z * 0.8, 0.22)) { cb.strafe *= -1; cb.mv.x = -uz * cb.strafe * 0.95; cb.mv.z = ux * cb.strafe * 0.95; }
        move = cb.mv; moving = true;
      }
      fireOK = true;
      if (cb.mag <= 0 || cb.t > cb.dur || cb.sup > 0.8) cbPlan(d, cb, head, dist);
      break;
    }
    case 'tocover': {
      move = cbGo(d, cb, 2.1); moving = !!move;
      fireOK = dist < 10 && cb.mag > 0;
      if (!move) { cb.st = 'cover'; cb.t = 0; cb.phase = 'hide'; cb.hideT = cb.mag <= 0 ? RELOAD(def) : 0.5 + Math.random() * 1.1; cb.cycles = 0; cb.path = null; if (cb.mag <= 0) cb.relT = 0; }
      else if (cb.t > 8) cbPlan(d, cb, head, dist);
      break;
    }
    case 'cover': {
      const c = cb.cover; if (!c) { cbPlan(d, cb, head, dist); break; }
      if ((cb.chkT -= dt) <= 0) { cb.chkT = 0.5; if (losClear(head, hidePt.set(c.c.x, c.c.low ? 0.92 : 1.45, c.c.z))) { cbPlan(d, cb, head, dist); break; } }   // flanked: it's no cover now
      const at = cb.phase === 'hide' ? c.c : c.peek, dx = at.x - me.x, dz = at.z - me.z, L = Math.hypot(dx, dz);
      if (L > 0.12) { cb.mv.x = dx / L * Math.min(1.4, L * 4); cb.mv.z = dz / L * Math.min(1.4, L * 4); move = cb.mv; }
      if (cb.phase === 'hide') {
        low = c.c.low;
        if (cb.mag <= 0) { cb.relT += dt; if (cb.relT >= RELOAD(def)) { cb.mag = MAGS(def); cb.relT = 0; } }
        else if ((cb.hideT -= dt) <= 0) { cb.phase = 'peek'; cb.peekT = 1.1 + Math.random() * 1.5; cb.aimT = 0; }
      } else {
        fireOK = L < 0.3;
        if ((cb.peekT -= dt) <= 0 || cb.mag <= 0 || cb.sup > 0.95) { cb.phase = 'hide'; cb.hideT = cb.mag <= 0 ? 0 : 0.7 + Math.random() * 1.5; cb.cycles++; if (cb.mag <= 0) cb.relT = 0; }
        if (cb.cycles > 2 + Math.random() * 3 && cb.mag > 0) cbPlan(d, cb, head, dist);
      }
      break;
    }
    case 'reload': {   // nowhere to hide: back off and reload
      cb.relT += dt; cb.mv.x = -ux * 0.7 - uz * cb.strafe * 0.4; cb.mv.z = -uz * 0.7 + ux * cb.strafe * 0.4;
      if (!ground || walkable(me.x, me.z, me.x + cb.mv.x * 0.8, me.z + cb.mv.z * 0.8, 0.22)) { move = cb.mv; moving = true; }
      if (cb.relT >= RELOAD(def)) { cb.mag = MAGS(def); cb.relT = 0; cbPlan(d, cb, head, dist); }
      break;
    }
    case 'back': {   // you're too close: back away, still shooting
      const side = cb.strafe * 0.5; cb.mv.x = -ux * 1.5 - uz * side; cb.mv.z = -uz * 1.5 + ux * side;
      if (!ground || walkable(me.x, me.z, me.x + cb.mv.x * 0.7, me.z + cb.mv.z * 0.7, 0.22)) { move = cb.mv; moving = true; } else cb.strafe *= -1;
      fireOK = cb.mag > 0;
      if (cb.mag <= 0) { cb.st = 'reload'; cb.relT = 0; }
      else if (cb.t > 1.6 && dist > 3.2) cbPlan(d, cb, head, dist);
      break;
    }
    case 'flank': {
      move = cbGo(d, cb, 1.9); moving = !!move; fireOK = cb.mag > 0 && dist < 9;
      if (!move || cb.t > 9) { cb.st = 'strafe'; cb.t = 0; cb.dur = 2 + Math.random() * 2; cb.path = null; }
      break;
    }
    case 'push': {   // lost you: go to where you were last seen
      if (cb.see) { cbPlan(d, cb, head, dist); break; }
      move = cbGo(d, cb, 1.25); moving = !!move;
      if (!move || cb.t > 10) { cb.st = 'look'; cb.t = 0; cb.path = null; }
      break;
    }
    case 'look': if (cb.see || cb.t > 2.5) cbPlan(d, cb, head, dist); break;
  }
  // reloading shows: the off hand to the belt and back, the slide racked
  const reloading = cb.mag <= 0 && (cb.st === 'reload' || (cb.st === 'cover' && cb.phase === 'hide'));
  d.relK = reloading ? Math.min(1, cb.relT / RELOAD(def)) : 0; d.low = low;
  d.gunLow = reloading; d.pose = reloading ? 'reload' : low ? 'crouch' : null;
  d.cbMove = move ?? CB_STILL; d.goal = null;
  // shooting: only when facing you, with you in sight, after a moment to aim
  if (fireOK && cb.see && cb.mag > 0 && !reloading && !low) {
    let dy = Math.atan2(head.x - me.x, head.z - me.z) - d.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    if (Math.abs(dy) < 0.45 && cb.aimT > 0.25 && (cb.shotT -= dt) <= 0) {
      if (COOL.hesitates(d)) { cb.shotT = 0.45 + Math.random() * 0.6; return; }   // [v71] they'd hit the one you're holding
      npcShoot(d, t, head, npcAcc(d, cb, dist, moving)); cb.mag--;
      if (--cb.burst > 0) cb.shotT = def.auto ? Math.max(def.cool ?? 0.1, 0.07) * 1.4 : Math.max(0.28, (def.cool ?? 0.3) + 0.12 + Math.random() * 0.15);
      else { cb.burst = def.auto ? 3 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 3); cb.shotT = def.rocket || def.launcher ? 3.5 : 0.65 + Math.random() * 1.1; }
    }
  }
}
function cbStop(d) { if (d.cb) cbRelease(d.cb); d.cb = null; d.cbMove = null; if (d.pose === 'crouch' || d.pose === 'reload') d.pose = null; d.gunLow = false; d.low = false; }
// every armed (or arming) body, each frame
function npcArms(d, dt, head, dist) {
  if (d.hol && d.hol.t && !d.ga) {   // the holstered gun rides on the hip, alive or dead
    if (d.gone || d.hol.t.npcHol !== d) d.hol = null;
    else { holsterPose(d, hp1, hq1); setTool(d.hol.t, hp1, hq1); }
  }
  if (d.ga) { gaTick(d, dt); return; }
  const hostile = (S.hostile && !d.folk) || d.aggro;
  if (!d.alive) { if (d.cb) cbStop(d); return; }
  if (hostile && !d.weapon && d.hol?.t && d.state === 'stand' && !d.heldBy && dist < 22 && (!d.bouncer || gunThreat())) { startDraw(d); return; }   // (a bouncer only pulls his if you've got one)
  if (hostile && d.bouncer && d.weapon && PISTOLS.has(d.weapon.kind) && !d.hol && !gunThreat() && d.state === 'stand' && !d.heldBy) { startHolster(d); return; }   // and puts it away to use his fists
  if (!hostile && d.weapon && PISTOLS.has(d.weapon.kind) && d.state === 'stand' && !d.heldBy && !d.hol) { startHolster(d); return; }
  if (!hostile && d.cb) cbStop(d);
}

// ------------------------------------------------------------ player movement
const keys = {};
let yaw = 0, pitch = 0, locked = false, noLock = false, dragging = false, freecam = false, teleported = false;

function jump() {
  if (paused || P.dead || !P.onGround || injuries.pace < 1) return;   // not on a broken leg
  P.vy = 5; P.onGround = false;
}
// gravity for the player, plus crates and tables you can stand on or bump into
function playerPhysics(dt) {
  const head = headPos(), pad = 0.22;
  let ground = 0;
  for (const b of world.boxesNear(head.x, head.z)) {
    if (b.min.y > P.y + 1.45) continue;   // overhead (a beam, a duct, the wall over a doorway): walk under it
    const x1 = head.x - (b.min.x - pad), x2 = (b.max.x + pad) - head.x, z1 = head.z - (b.min.z - pad), z2 = (b.max.z + pad) - head.z;
    if (x1 <= 0 || x2 <= 0 || z1 <= 0 || z2 <= 0) continue;
    if (P.y >= b.max.y - 0.3) { ground = Math.max(ground, b.max.y); continue; }   // on top of it, or a step low enough to walk up
    const m = Math.min(x1, x2, z1, z2);
    if (m === x1) rig.position.x -= x1; else if (m === x2) rig.position.x += x2; else if (m === z1) rig.position.z -= z1; else rig.position.z += z2;
  }
  if (doors.count) doors.player(head, rig, P.y);
  P.vy += world.gravity * dt; P.y += P.vy * dt;
  if (P.y <= ground && P.vy < -14) { const f = 70 + (-P.vy - 14) * 16; hurtLimb('ll', f, 'blunt'); hurtLimb('rl', f * (0.5 + Math.random() * 0.6), 'blunt'); }   // a very long way down
  if (P.y <= ground) { P.y = ground; P.vy = 0; P.onGround = true; } else P.onGround = false;
  // sideways shove from a blast: carries in the air, scrubs off on the ground
  if (P.vx || P.vz) {
    rig.position.x += P.vx * dt; rig.position.z += P.vz * dt;
    const keep = Math.pow(P.onGround ? 0.002 : 0.6, dt);
    P.vx *= keep; P.vz *= keep;
    if (Math.abs(P.vx) + Math.abs(P.vz) < 0.05) P.vx = P.vz = 0;
  }
  // indoor maps have a ceiling
  if (MAPS[S.map].wallH === WALL_H && P.y > WALL_H - 1.95) { P.y = WALL_H - 1.95; P.vy = Math.min(P.vy, 0); }
  rig.position.y = (inVR ? 0 : S.height) + P.y;
}
function clampRig() {
  const p = headPos(), lim = HALF - 0.35;
  if (p.x > lim) rig.position.x -= p.x - lim; else if (p.x < -lim) rig.position.x -= p.x + lim;
  if (p.z > lim) rig.position.z -= p.z - lim; else if (p.z < -lim) rig.position.z -= p.z + lim;
}
function desktopMove(dt) {
  const look = 1.8 * dt;
  if (keys.ArrowLeft) yaw += look; if (keys.ArrowRight) yaw -= look;
  if (keys.ArrowUp) pitch += look; if (keys.ArrowDown) pitch -= look;
  pitch = Math.max(-1.5, Math.min(1.5, pitch));
  camera.rotation.set(pitch, yaw, 0);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (freecam) {
    camera.getWorldDirection(tv);
    rig.position.addScaledVector(tv, f * 7 * dt);
    rig.position.x += Math.cos(yaw) * s * 7 * dt; rig.position.z -= Math.sin(yaw) * s * 7 * dt;
    rig.position.y += ((keys.Space ? 1 : 0) - (keys.ShiftLeft ? 1 : 0)) * 5 * dt;
  } else {
    const sp = (keys.ShiftLeft ? 5.5 : 3.2) * dt * injuries.pace;
    rig.position.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s) * sp;
    rig.position.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s) * sp;
    playerPhysics(dt);
    clampRig();
  }
  // [body2] X held: crouch (take whoever you're holding down with you)
  const low = keys.KeyX && !freecam && !desk.held?.tool?.def.spawner ? 1.02 : 1.65; camera.position.y += (low - camera.position.y) * Math.min(1, dt * 7);
}
function vrMove(dt) {
  for (const h of vrHands) {
    const gp = h.src?.gamepad;
    if (!gp) continue;
    const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0, ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
    const left = h.src.handedness === 'left';
    if (h.held?.tool?.def.spawner) {
      h.navCd = (h.navCd ?? 0) - dt;
      if (Math.abs(ax) < 0.4 && Math.abs(ay) < 0.4) { h.navCd = 0; h.navRun = 0; }
      else if (h.navCd <= 0) {
        if (Math.abs(ay) > 0.6) { menuMove(0, Math.sign(ay)); h.navRun = (h.navRun ?? 0) + 1; h.navCd = h.navRun < 3 ? 0.22 : h.navRun < 8 ? 0.11 : 0.06; }   // [v66] hold it and it speeds up
        else if (Math.abs(ax) > 0.6) { menuMove(Math.sign(ax), 0); h.navCd = 0.35; }
      }
    } else if (left) {
      if (Math.hypot(ax, ay) > 0.15) {
        camera.getWorldDirection(tv); tv.y = 0; tv.normalize();
        rig.position.x += (tv.x * -ay - tv.z * ax) * 2.6 * dt * injuries.pace;
        rig.position.z += (tv.z * -ay + tv.x * ax) * 2.6 * dt * injuries.pace;
      }
    } else if (Math.abs(ax) > 0.6 && !h.snapped) {
      h.snapped = true;
      const a = -Math.sign(ax) * Math.PI / 6, p = headPos();
      rig.position.sub(p).applyAxisAngle(UP, a).add(p);
      rig.rotation.y += a;
      teleported = true;
    } else if (Math.abs(ax) < 0.3) h.snapped = false;
    // right stick pulled down: reload the gun you're holding (either hand)
    if (!left && !h.held?.tool?.def.spawner) {
      const dn = ay > 0.7 && Math.abs(ax) < 0.5;
      if (dn && !h.rlWas) { const g = vrHands.find(o => o === h && RL.wants(o)) ?? vrHands.find(o => RL.wants(o)); if (g) RL.press(g); }
      h.rlWas = dn;
    }
    // clicking either stick opens / closes the main menu
    const click = !!gp.buttons[3]?.pressed;
    if (click && !h.stickWas) paused ? closeMenu() : openMenu();
    h.stickWas = click;
    if (paused) continue;
    // face buttons: right A = jump, B = slow-mo; left X = hostile, Y = clear
    for (let i = 0; i < 2; i++) {
      const down = !!gp.buttons[4 + i]?.pressed;
      if (h.held?.tool?.def.remote) { h.btn[i] = down; continue; }   // holding the remote: that hand's buttons work the TV
      if (down && !h.btn[i]) { if (!left && !i) jump(); else { panelCd = 0; press(left ? (i ? 3 : 4) : 5); } }
      h.btn[i] = down;
    }
  }
  playerPhysics(dt);
  clampRig();
}

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (front?.active) {
    if (front.typing && (e.key.length === 1 || e.key === 'Backspace')) { e.preventDefault(); front.type(e.key); }
    else if (e.code === 'Escape' && front.mode !== 'intro' && front.mode !== 'loading') front.menu();
    else if (front.mode === 'intro' && !e.repeat) front.skip();
    return;
  }
  if (!started || inVR || e.repeat) return;
  if (REPLAY.on()) { e.preventDefault(); REPLAY.key(e.code); return; } if (e.code === 'Digit0') { playReplay(); return; }   // [v71]
  if (e.code === 'BracketLeft') nudgeHeight(-1);
  if (e.code === 'BracketRight') nudgeHeight(1);
  if (e.code === 'KeyJ' && !paused && !LIMBS.some(l => popArm(l))) { const t = desk.held?.tool; if (t?.mine && injuries.limb[t.mine].off) { myArm(t.mine); reattach(t.mine, t); } }
  if (e.code === 'KeyR' && !paused && RL.press(desk)) return;   // holding a gun: R reloads it (otherwise R resets the items)
  const map = paused ? {} : { Digit1: 0, Digit2: 2, Digit5: 1, KeyC: 3, KeyH: 4, KeyT: 5, KeyG: 6, KeyR: 7, KeyV: 8, KeyI: 9 };
  if (e.code in map) { panelCd = 0; press(map[e.code]); }
  if (e.code === 'KeyM') { paused ? closeMenu() : openMenu(); return; }
  if (e.code === 'KeyN' && net.on && net.micOk) { setMuted(!net.muted); banner(net.muted ? 'MIC OFF' : 'MIC ON', '', 1.2); drawMainMenu(); }
  if (paused) return;
  if (DR.key(e.code, true)) return;   // [club2] U wallet, 6-9 notes, K sip, L tip, O raise a glass or wave
  if (e.code === 'KeyE' && DR.wants2()) { grab(desk); return; }   // [club2]
  if (e.code === 'KeyE') desk.held?.grip || canFling() ? (desk.wind = performance.now()) : desk.held ? drop(desk) : (deskDoor() || grab(desk));
  if (e.code === 'KeyB') holsterKey();
  if (e.code === 'KeyP') pinKey();   // holding a grenade: pull the pin
  if (e.code === 'Space' && !freecam) jump();
  if (e.code === 'KeyQ' || e.code === 'Tab') { e.preventDefault(); menuMove(e.shiftKey ? -1 : 1, 0); }
  if (e.code === 'KeyZ') menuMove(0, -1);
  if (e.code === 'KeyX' && desk.held?.tool?.def.spawner) menuMove(0, 1);
  if (e.code === 'KeyF') { freecam = !freecam; $('free').hidden = !freecam; }
  if (e.code === 'Space' && !freecam) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; DR.key(e.code, false);   /* [club2] */ if (e.code === 'KeyE') deskThrow(); });
// [body2] tap to let go of somebody; hold it and let go to throw them where you're looking
function deskThrow() {
  if (desk.wind && canFling()) { const t = performance.now() - desk.wind; desk.wind = 0; if (t >= 220) desk.vel.set(0, 0.12, -1).normalize().applyQuaternion(camera.getWorldQuaternion(tq)).multiplyScalar(7 + 7 * Math.min(1, (t - 220) / 600)); drop(desk); return; }   // [v71] tap: put it down. hold: throw it
  if (!desk.wind || !desk.held?.grip) { desk.wind = 0; return; } const t = performance.now() - desk.wind;
  desk.throwV = t < 220 ? new V3() : new V3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(tq)).multiplyScalar(3 + 5 * Math.min(1, (t - 220) / 800)); drop(desk);
}
// the desktop: E (or a click with an empty hand) on a door you're looking at swings it
const canFling = () => desk.held?.type === 'tool' && !desk.held.tool.support && !desk.held.tool.def.saw;   // [v71]
function deskDoor(maxT = 9) {
  if (desk.held) return false;
  const o = headPos(), d = tv.copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(tq));
  if (MAPS[S.map]?.use?.(o, d, maxT)) return true;   // PRISON: its own doors and buttons
  if (MACH.use(o, d, maxT)) return true;   // [v71]
  if (!doors.count) return false;
  const hit = doors.ray(o, d, Math.min(2.6, maxT + 0.05));
  if (!hit) return false;
  doors.toggle(hit.door, o); return true;
}
canvas.addEventListener('mousedown', e => {
  if (front?.active) { if (e.button === 0) frontClick = true; return; }
  if (!started || inVR) return;
  sfx.init();
  if (REPLAY.on()) { dragging = true; return; }   // [v71]
  if (e.button === 2) { desk.held?.grip || canFling() ? (desk.wind = performance.now()) : desk.held ? drop(desk) : grab(desk); return; }
  if (e.button !== 0) return;
  if (paused) { mouseN.x = e.clientX / innerWidth * 2 - 1; mouseN.y = 1 - e.clientY / innerHeight * 2; menuClick(); return; }
  dragging = true;
  if (!locked && !noLock) { try { canvas.requestPointerLock()?.catch?.(() => { noLock = true; }); } catch { noLock = true; } }
  desk.trigger = true;
  if (DR.click()) return;   // [club2] the menu, or throwing a glass
  const tool = desk.held?.type === 'tool' ? desk.held.tool : null;
  if (tool?.def.saw || tool?.def.handsaw) return;   // the saw just runs while the button is held
  if (tool?.embed) { yankOut(desk, tool); return; }
  if (desk.slit) return;
  if (tool?.kind === 'knife' && desk.jab <= 0 && aimThroat()) return;
  if (!tool || tool.def.melee) {
    if (!desk.held) {
      // empty hand: press a panel button if we're pointing at one, otherwise punch
      dirV.copy(NEG_Z).applyQuaternion(camera.getWorldQuaternion(tq));
      const r = hitscan(headPos(), dirV);
      if (r.kind === 'panel' && r.t < 5) { press(r.index); return; }
      if (deskDoor(r.t)) return;
      if (startPinch(desk)) return;
    }
    if (desk.jab <= 0) desk.jab = 0.22;
  }
});
addEventListener('mouseup', e => { if (e.button === 2) deskThrow(); if (e.button === 0) { dragging = false; desk.trigger = false; } });
const mouseN = { x: 0, y: 0 };
addEventListener('mousemove', e => {
  mouseN.x = e.clientX / innerWidth * 2 - 1; mouseN.y = 1 - e.clientY / innerHeight * 2;
  if (inVR || !(locked || dragging)) return;
  if (REPLAY.look(e.movementX, e.movementY)) return;   // [v71]
  yaw -= e.movementX * 0.0024; pitch -= e.movementY * 0.0024;
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (REPLAY.zoom(Math.sign(e.deltaY))) return; if (started && !inVR && desk.held?.tool?.def.spawner) menuMove(0, Math.sign(e.deltaY)); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
document.addEventListener('pointerlockerror', () => { noLock = true; });

// ------------------------------------------------------------ start / VR session
// Into the game on map `key`, from the loading screen.
let pendingStory = null, pendingJob = null, pendingBoss = null, pendingBrawl = false;   // the main menu's STREET BRAWL: start it once the map is up
function begin(key) {
  const first = !started;
  started = true; paused = false; played = true; UI.mesh.visible = false;
  $('screen').hidden = true;
  music.stopMenu(1.5);
  if (net.on && !net.host) key = S.map;   // the host picks the map
  if (first || key !== S.map || !mapGroup) setMap(key, !(net.on && net.host)); else fullReset();
  if (S.map === 'club') syncClub();
  else if (S.follow) { score.enable(true); setTimeout(() => score.event('discover'), 3500); } else if (S.track >= 0) music.play(S.track);
  if (pendingBrawl) { pendingBrawl = false; startBrawl(); }
  if (pendingStory) { const k = pendingStory; pendingStory = null; STORY.start(k.i, k.cp); }   // [v72]
  if (pendingJob) { const j = pendingJob; pendingJob = null; JOBS.start(j); }   // [v71]
  if (pendingBoss) { const k = pendingBoss; pendingBoss = null; BOSS.start(k); }   // [v71]
  rig.updateMatrixWorld(true);
  renderer.compile(scene, camera);   // so the first look round doesn't stall
}
function toGame() { front.close(); hudKey = ''; $('hud').hidden = inVR; }
function quitToMenu() {
  closeMenu(); for (const h of [...vrHands, desk]) drop(h);
  sfx.buzz?.(0);
  $('hud').hidden = true; if (locked) document.exitPointerLock?.();
  if (STORY.clear(true)) unbare();   // [v72]
  if (SV.on) endSurvival();
  if (BR.on) endBrawl();
  club.stop(0.6); club.fight(false);
  music.stopAll(0.8); score.stop(1.2); music.menuTheme(); sfx.ambience(null); if (theTV?.on) theTV.power(false);
  front.menu();
}
// the in-game menu's settings, for the main menu
const SETTINGS_ROWS = [
  { sel: true, label: musicLabel, act: d => setTrack((S.track + 1 + (d || 1) + music.tracks.length + 1) % (music.tracks.length + 1) - 1) },
  { sel: true, label: () => 'AMBIENT FOLLOWING:  ' + (S.follow ? 'ON' : 'OFF'), act: () => setFollow(!S.follow) },
  { sel: true, label: () => 'MUSIC VOLUME:  ' + Math.round(music.volume * 100) + '%', act: d => setVolume(music.volume + (d || 1) * 0.1) },
  { label: () => 'TOWNSFOLK:  ' + (folkOn() ? 'ON' : 'OFF'), act: () => { S.folk = !folkOn(); saveSettings(); if (started && !front?.active) { for (const d of [...dummies]) if (d.folk) { releaseBody(d); disposeDummy(d); dummies.splice(dummies.indexOf(d), 1); } spawnFolk(); } } },
  { sel: true, label: () => (inVR ? 'YOUR HEIGHT:  ' : 'HEIGHT:  ') + fmtHeight(), act: d => nudgeHeight(d || 1) },
  { label: () => 'RELOADING:  ' + (S.reload !== false ? 'ON' : 'OFF (INFINITE AMMO)'), act: () => { S.reload = S.reload === false; saveSettings(); } },
  { label: () => 'BIG HITS FREEZE:  ' + (S.freeze !== false ? 'ON' : 'OFF'), act: () => { S.freeze = S.freeze === false; saveSettings(); } },   // [v71]
  { label: () => 'WITNESSES CALL THE POLICE:  ' + (S.cops !== false ? 'ON' : 'OFF'), act: () => { S.cops = S.cops === false; saveSettings(); } },   // [v71]
  { label: () => 'STYLE METER:  ' + (S.style !== false ? 'ON' : 'OFF'), act: () => { S.style = S.style === false; saveSettings(); } },   // [v71]
  { label: () => 'GORE:  ' + goreName(), act: () => front.list('GORE', GORE_ROWS.slice(1), () => front.list('SETTINGS', SETTINGS_ROWS)) },
  { label: () => 'SAFE VR PICTURE:  ' + (localStorage.getItem('goreLabSafeVR') === '1' ? 'ON (NEXT START)' : 'OFF'), act: () => { try { localStorage.setItem('goreLabSafeVR', localStorage.getItem('goreLabSafeVR') === '1' ? '0' : '1'); } catch { /* private */ } } },   // [v72] boot.js: for a headset whose picture flickers
  { label: () => 'ENTER A CODE', act: () => front.keyboard('ENTER A CODE', '', 12, enterCode, () => front.list('SETTINGS', SETTINGS_ROWS)) },
  { label: () => 'CHEATS', act: () => front.list('CHEATS', CHEAT_ROWS.slice(1), () => front.list('SETTINGS', SETTINGS_ROWS)) },
];
// you, standing in the shop, wearing whatever's picked
function makeMannequin() {
  const look = myLook(), grp = new THREE.Group(), eye = new V3(0, 1.62, 0), yaw = Math.PI;
  const body = AV.makeBody({ glove: look.glove, gloveColor: look.gloveColor, outfit: look.outfit ?? undefined });
  const head = AV.buildHead({ hair: look.hair, hairColor: look.hairColor ?? undefined });
  grp.add(body.g, head); body.g.visible = true; body.last.copy(eye);
  AV.poseBody(body, eye, yaw, () => null, 0, true);
  const lq = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  head.position.set(0, -0.11, 0.085).applyQuaternion(lq).add(eye); head.quaternion.copy(lq);
  const undress = AV.dressPlayer({ head: head.userData.accFrame, body, left: null, right: null }, look.items);
  const wv = new V3(), wq = new THREE.Quaternion();
  grp.userData.tick = () => { body.neckFrame.updateWorldMatrix(true, false); head.userData.setNeckBase?.(body.neckFrame.getWorldPosition(wv), body.neckFrame.getWorldQuaternion(wq)); };
  grp.userData.dispose = () => { undress(); body.dispose?.(); head.userData.dispose?.(); };
  return grp;
}
// secret codes
function enterCode(v) {
  const code = v.trim().toUpperCase();
  if (code === 'IMRICH') { S.kills = Infinity; saveKills(); drawPanel(); sfx.spawn(); front.list('SETTINGS', SETTINGS_ROWS, undefined, 'Code accepted: infinite kills. Everything in the shop is yours.'); }
  else { sfx.beep(); front.list('SETTINGS', SETTINGS_ROWS, undefined, 'That code does nothing.'); }
}
// ------------------------------------------------------------ multiplayer, from the main menu
let mpName = '';
try { mpName = localStorage.getItem('goreLabName') || ''; } catch { /* private mode */ }
function mpScreen(msg) {
  const rows = [
    { label: () => 'NAME:  ' + (mpName || '(point here to type it)'), act: () => front.keyboard('YOUR NAME', mpName, 16, v => { mpName = v.trim(); try { localStorage.setItem('goreLabName', mpName); } catch { /* private */ } mpScreen(); }, () => mpScreen()) },
    net.on ? { label: () => 'ROOM ' + net.code + '  ·  ' + (net.players.size + 1) + ' PLAYING  ·  MIC ' + (!net.micOk ? 'NONE' : net.muted ? 'OFF' : 'ON'), act: () => { if (net.micOk) setMuted(!net.muted); } }
      : { label: () => 'HOST A GAME', act: () => mpGo(true) },
    net.on ? { label: () => net.host ? 'PICK A MAP AND PLAY' : 'JOIN THEM: ' + MAPS[S.map].name.toUpperCase(), act: () => net.host ? front.maps() : front.load({ key: S.map, name: MAPS[S.map].name }) }
      : { label: () => 'JOIN A GAME', act: () => front.keyboard('ROOM CODE', '', 4, v => mpGo(false, v), () => mpScreen()) },
  ];
  front.list('MULTIPLAYER', rows, () => front.menu(), msg ?? (net.on ? 'Room code: ' + net.code + '. Tell your friends.' : 'Pick a name, then host a game or join one.'));
}
async function mpGo(hosting, code = '') {
  if (!mpName) { mpScreen('Type a name first.'); return; }
  front.say(hosting ? 'Starting a room...' : 'Joining room ' + code + '...');
  try {
    if (hosting) await netHost(mpName); else await netJoin(mpName, code);
    mpScreen(hosting ? 'Hosting! Your room code is ' + net.code + '.' : 'Joined room ' + net.code + '!');
  } catch (e) { mpScreen('Could not ' + (hosting ? 'host' : 'join') + ': ' + (e.message || e.type || e)); }
}
// ------------------------------------------------------------ the front end
front = new Front({
  renderer, camera, rig, music,
  mapsList: () => (net.on && !net.host ? [S.map] : MAP_KEYS).map(k => ({ key: k, name: MAPS[k].name, thumb: MAPS[k].thumb ?? (MAPS[k].mod ? null : 'maps/' + k + '.jpg') })),   // [v66] a mod's map: its mod's picture
  // [pelt] the deer hunt's warning
  warningFor: key => key !== 'hunt' ? null : {
    title: 'WARNING: DEER HUNTING', lines: ['This map is about hunting deer.', 'You can shoot them and cut them, and they bleed.', 'You can also skin them and take the pelt.', 'If that isn\'t for you, go back and pick another map.'],
    options: [['GO HUNTING', () => { S.skinning = true; huntOK = true; saveSettings(); }], ['HUNT, NO SKINNING', () => { S.skinning = false; huntOK = true; saveSettings(); }]],
  },
  onPlay: key => begin(key), onEnter: () => toGame(),
  onSettings: () => front.list('SETTINGS', SETTINGS_ROWS),
  onShop: () => front.list('SHOP', SHOP_ROWS.slice(1), undefined, 'Unlocked with kills. You have ' + fmtKills() + '.', f => f.showPreview(makeMannequin())),
  onHelp: () => front.text(HELP),
  onMultiplayer: () => mpScreen(),
  onBrawl: () => { pendingBrawl = true; const k = MAPS[BRAWL_MAP] ? BRAWL_MAP : S.map; front.load({ key: k, name: 'Street Brawl', thumb: 'maps/' + k + '.jpg' }); },
  onStory: () => storyPage(),   // [v72]
  onJobs: () => { const go = j => { pendingJob = j; front.load({ key: j.map, name: j.name, thumb: 'maps/' + j.map + '.jpg' }); }, d = JOBS.daily(), m = JOBS.mine(); front.list('CONTRACTS', [{ label: () => 'THE DAILY:  ' + JOBS.HOW[d.how].ask.toUpperCase() + (m ? '  ·  ' + m.s : ''), act: () => go(d) }, ...JOBS.board().map(j => ({ label: () => j.name.toUpperCase() + '  ·  ' + JOBS.HOW[j.how].ask + '  ·  $' + j.pay, act: () => go(j) })), { label: () => 'SHOW ME DIFFERENT JOBS', act: () => { JOBS.reroll(); front.onJobs(); } }], undefined, JOBS.RANKS[JOBS.rank()][1] + '  ·  ' + JOBS.SAVE.stars + ' stars  ·  ' + JOBS.cash()); },   // [v71]
  onBosses: () => front.list('BOSS FIGHTS', BOSS_KEYS.filter(k => MAPS[BOSS.DEF[k].map]).map(k => ({ label: () => BOSS.label(k), act: () => { pendingBoss = k; const m = BOSS.DEF[k].map; front.load({ key: m, name: BOSS.DEF[k].name, thumb: 'maps/' + m + '.jpg' }); } })), undefined, 'Read the wind-up. Use the room.'),   // [v71]
  sound: { tick: () => sfx.tick(), hit: () => sfx.beep() },
});
// the tutorial (tutorial.js): first boot shows only START TUTORIAL; it watches the game through these
TUT.init({ front, scene, camera, MAPS, WALL_H, EYES_ONLY, S, SHOP, UI, Dummy, life, net, sfx, tools, dummies, barrels, vrHands, hands, headPos, spawnDummy, quitToMenu, saveSettings, banner,
  get paused() { return paused; }, get inVR() { return inVR; }, get started() { return started; }, slowmo: on => { S.slowmo = on; world.setScale(on ? 0.2 : 1); },
  // (its rooms: each lays out its own kit and tidies the last room away)
  BARE, world, rig, grenades, makeTool, removeTool, spawnBarrel, spawnGrenade, get mirror() { return mirror; },
  removeDummy: d => { const i = dummies.indexOf(d); if (i < 0) return; releaseBody(d); disposeDummy(d); dummies.splice(i, 1); },
  removeBarrel: b => { const i = barrels.indexOf(b); if (i < 0) return; releaseBody(b); world.removeBody(b); scene.remove(b.mesh); barrels.splice(i, 1); },
  removeGrenade });
let frontClick = false;
function frontInput() {
  if (inVR) return vrHands.map(h => {
    h.glove.visible = !!h.src && h.ctrl.visible;
    if (!h.src) return null;
    h.ctrl.getWorldPosition(h.pos); h.ctrl.getWorldQuaternion(h.quat); readFingers(h);
    placeGlove(h); restPose(h, 0.3);
    const o = h.pos.clone(), d = NEG_Z.clone().applyQuaternion(h.quat);
    const down = h.trigger && !h.frontWas; h.frontWas = h.trigger;
    return { o, d, down, vr: true };
  });
  camera.updateMatrixWorld();
  const o = camera.getWorldPosition(new V3()), d = new V3(mouseN.x, mouseN.y, 0.5).unproject(camera).sub(o).normalize();
  const down = frontClick; frontClick = false;
  return [{ o, d, down }];
}
// ------------------------------------------------------------ multiplayer lobby + messages
net.getMap = () => S.map;
net.onMap = key => { if (started) setMap(key, true); else S.map = key; };
net.onPlayers = (kind, info) => {
  if (kind === 'join') { setTimeout(() => { const m = JOBS.mine(); if (net.on && m) send({ t: 'fx', k: 'daily', ...m }); }, 1500); addRemote(info); if (started) banner('JOINED', info.name, 2); }
  else { removeRemote(info.id); if (started) banner('LEFT', info.name, 2); }
  drawMainMenu();
};
net.onStatus = st => {
  if (front?.active) front.say(st);
  if (started && !net.on) { for (const id of [...remotes.keys()]) removeRemote(id); banner('DISCONNECTED', st, 3); drawMainMenu(); }
};
let dmgCount = 0, dmgSince = 0;
net.onDmg = raw => {
  if (P.dead || !remotes.has(raw.from)) return;
  // nobody can land more than this many hits a second, so a broken client can't flood you
  const now = performance.now();
  if (now - dmgSince > 1000) { dmgSince = now; dmgCount = 0; }
  if (++dmgCount > 40) return;
  const m = readHit(raw);
  if (m.n > 0) damagePlayer(m.n, !!m.limb);
  if (m.limb && m.force > 0) hurtLimb(m.limb, m.force, m.kind, m.by);
  if (m.k && !P.dead && !freecam && !S.god) { P.vx += m.k[0]; P.vz += m.k[2]; if (m.k[1] > 0) { P.vy = Math.max(P.vy, 0) + m.k[1]; P.onGround = false; } }
  if (P.dead) {
    send({ t: 'kill', killer: m.by, victim: net.name });
    banner('KILLED BY', m.by, 3);
  }
};
net.onKill = m => {
  if (m.killer === net.name) { addKill(); banner('KILL!', 'You killed ' + m.victim, 2.2); }
  else banner('R.I.P.', m.killer + ' killed ' + m.victim, 2.2);
};
net.onFx = m => {
  if (m.k === 'daily') { JOBS.add(m); return; }   // [v71] somebody in the room's score
  if (m.k !== 'shot' || !started) return;
  sfx.shot(m.s || 'pistol', tv3.fromArray(m.a));
  if (m.e.length > 2) muzzles.at(tv3, tv2.fromArray(m.e), m.s || 'pistol');   // (another player's gun)
  const a = tv.fromArray(m.a);
  for (let i = 0; i + 2 < m.e.length; i += 3) tracer(a, tv2.fromArray(m.e, i));
};
// The start page in the game's own style: the warning on a steel panel and the
// button as a steel plate, drawn by logos.js (plain text stays underneath for screen readers).
import('./logos.js?v=66').then(Lg => { LG = Lg; }).catch(() => {});
// You're put into VR by boot.js (the request has to happen on the tap, before any of
// this has loaded); this sets the game up for it, and for leaving it again.
function startVR(session) {
  // controllers that connected before the game had loaded: hook them up now
  vrHands.forEach((h, i) => { const src = BOOT.connected?.[i]; if (src && !h.src) h.ctrl.dispatchEvent({ type: 'connected', data: src }); });
  session.addEventListener('end', () => {
    inVR = false; drop(vrHands[0]); drop(vrHands[1]); dressMe();
    for (const h of vrHands) h.glove.visible = false;
    camera.position.set(0, 1.65, 0); rig.rotation.y = 0; rig.position.y = 0; yaw = pitch = 0;
    $('hud').hidden = !started || front.active; resize();
  });
  drop(desk); inVR = true; freecam = false; desk.glove.visible = false;
  for (const h of vrHands) h.glove.visible = false;
  dressMe();   // (the hands may have been dressed before inVR was set: the watch and rings go on the VR hands now)
  $('hud').hidden = true;
  rig.position.set(0, inVR ? 0 : S.height, 1.5); rig.rotation.y = 0;
  UI.follow = 30;   // keep the in-game menu in front until the headset pose arrives
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
}
function resize() {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------ main loop
let last = 0, acc = 0;
let handsInFront = false;
// One bad frame must never freeze the headset: in VR an error here would stop the
// headset drawing for good while the game carried on underneath.
let frameErrs = 0;
function frame(time) {
  try { music.frame(); } catch { /* the music keeps its own timer too */ }
  try { frameBody(time); }
  catch (e) { if (frameErrs++ < 5) console.error(e); last = time; }
}
let handDt = 0.016;   // [body2] how long the last frame really took: a tracked hand went on moving through a stutter, so its speed is over all of it
function frameBody(time) {
  const dt = Math.max(0, Math.min(0.05, (time - last) / 1000 || 0.016)); handDt = Math.min(0.25, Math.max(dt, (time - last) / 1000 || 0)); last = time;   // [body2] handDt
  sizeTick(dt);   // [v65] your size
  if (!front?.active && handsInFront) { handsInFront = false; for (const h of vrHands) scene.add(h.glove); }
  if (front?.active) {
    rig.updateMatrixWorld(true);
    if (!handsInFront) { handsInFront = true; for (const h of vrHands) front.scene.add(h.glove); }
    front.update(dt, frontInput());
    COOL.tick(dt);   // [v71] (Focus fades out behind the menu)
    if (score.on) score.update(dt, null);
    gore.warmMenu(renderer, scene, camera, front);   // [gore2] materials the loading screen had no time for
    gore.warmGlass(renderer, scene, front);   // [gore2] and the same for mirrors and security screens
    renderer.render(front.scene, camera);
    return;
  }
  if (REPLAY.on()) {   // [v71] the world's stopped: the last kill, played back
    try { REPLAY.frame(dt); } catch (e) { console.error(e); REPLAY.stop(); }
    const hp = headPos(); sfx.setListener(hp.x, hp.y, hp.z, bodyYaw()); lendLights(); eyesLayer(); if (renderer.xr.isPresenting) { const xc = renderer.xr.getCamera(); for (const c of [xc, ...xc.cameras]) c.layers.enable(MIRROR_ONLY); }
    renderer.render(scene, camera); return;
  }
  if (started) {
    if (inVR) vrMove(dt); else desktopMove(dt);
    rig.updateMatrixWorld(true);
    panelCd -= dt;
    { const hp = headPos(); sfx.setListener(hp.x, hp.y, hp.z, bodyYaw()); }
    updateHolsters();
    spawnDotOn = false; sawLevel = 0; sawCutting = false; flameOn = false;
    for (const h of hands()) updateHand(h, dt);
    RL.tick(dt); TZ.tick(dt, t => hands().find(h => h.held?.tool === t) ?? null);
    // a running chainsaw you've put down idles a few seconds, then cuts out
    for (const t of tools) if (t.def.electric) { const on = t.held && t.whine === 2; sfx.machine('bonesaw' + tools.indexOf(t), sawCutting ? 'bonecut' : 'bonesaw', t.a.pos, on ? 0.55 : 0); t.whine = 0; }   // [v71]
    for (const t of tools) if (t.def.saw && !t.def.electric && t.engine !== 'off') {
      if (t.held && !t.npc) { t.dropT = 3; continue; }
      if ((t.dropT = (t.dropT ?? 3) - dt) > 0) sawLevel = Math.max(sawLevel, 1);
      else { t.engine = 'off'; sfx.sawStop?.(t.a.pos); }
    }
    updateAvatar();
    updateInjuries(dt);
    updateSkin(dt);
    if (net.on) {
      sendPose(myPose(), time / 1000);
      updateRemotes(dt);
      updateVoices(dt, id => remotes.get(id)?.have ? remotes.get(id).head.position : null);
      if (!avatar.outfit) for (const m of [avatar.torso.children[0], avatar.arms[0][0], avatar.arms[1][0]]) m.material.color.setHex(SHIRTS[net.color % SHIRTS.length]);
    }
    selfHead.userData.mouthOpen?.(net.selfLevel ?? 0);
    sfx.saw(sawLevel, sawCutting);
    sfx.flame(flameOn && !paused);
    spawnDot.visible = spawnDotOn; ghostAt(spawnPt, spawnDotOn, dt); burstTick(dt);
    $('spawnHud').hidden = !(spawnDotOn && !inVR);
    // touching a panel button with a hand presses it
    if (inVR) for (const h of vrHands) {
      const i = panelGroup.visible && h.active && !h.lost && !h.limp && Math.abs(h.pos.x - PANEL.x) < 0.1 ? panelIndex(h.pos.y, h.pos.z) : -1;
      if (i !== -1 && i !== h.touching) press(i);
      h.touching = i;
    }
    teleported = false;

    const head = headPos();
    COOL.tick(dt); if (paused) updateMainMenu(); else acc += dt * COOL.flow();   // [v71] a big hit hangs for a moment
    let n = 0;
    while (acc >= TICK && n < 4) {
      for (const d of dummies) if (!d.asleep) d.tick(world.dt, head, ((S.hostile && !d.folk) || d.aggro) && !d.gaveUp);
      world.step();
      if (doors.count) doors.step(world.dt, world.particles);
      pushHands(); kneeAndBoot(TICK);   // [body2]
      gore.update(world.dt, head);   // [gore2] (head: for your bloody footprints)
      acc -= TICK; n++;
    }
    if (n === 4) acc = 0;

    for (const d of dummies) if (!d.asleep || d.syncOnce) { d.sync(); d.syncOnce = false; }
    bodyFalls(dt);
    syncItems();
    if (items.list.length) { items.disturb(world.particles); items.update(dt); itemHits(); }
    updateTVs(dt, time);
    folkTick(dt); if (!paused) MOVES.tick(dt * world.scale * COOL.flow()); try { ALIVE.tick(dt); } catch (e) { if (!ALIVE.alive.err) { ALIVE.alive.err = 1; console.error(e); } } occludeFolk(); lifeTick(dt); scoreTick(dt);
    try { TUT.tick(dt); } catch (e) { console.error(e); }   // the tutorial's steps and subtitle panel
    try { const b = clubTick(dt); MAPS[S.map]?.frame?.(performance.now() / 1000, dt, b); } catch (e) { console.error(e); }   // a map's own moving bits (gates, fire, lights)
    updateNav(dt);
    if (doors.count) {
      const mv = DOOR_MOVERS; mv.length = 0;
      for (const d of dummies) if (d.alive && !d.asleep && d.p?.pelvis) { const p = d.p.pelvis; mv.push({ x: p.pos.x, y: p.pos.y - 1, z: p.pos.z, vx: (p.pos.x - p.prev.x) / world.dt, vz: (p.pos.z - p.prev.z) / world.dt }); }
      try { doors.update(dt, { head, yaw: freecam ? 0 : yawOf(), movers: mv }); } catch (e) { console.error(e); }
    }
    for (const t of tools) {
      if (t.flashT > 0 && (t.flashT -= dt) <= 0) t.flash.visible = false;
      if (t.stuck) { updateStuck(t); continue; }
      if (t.npc) continue;
      if (t.npcHol || t.npcHand) { const o = t.npcHol || t.npcHand; if (o.gone || dummies.indexOf(o) < 0) releaseNpcTool(t); else continue; }
      if (t.holster) { updateHolstered(t); continue; }
      if (t.held) continue;
      t.mesh.position.copy(t.a.pos);
      t.mesh.quaternion.setFromUnitVectors(NEG_Z, tv.subVectors(t.b.pos, t.a.pos).normalize());
    }
    if (!paused) try { STORY.tick(dt * world.scale * COOL.flow(), dt); } catch (e) { if (!STORY.stats.err++) console.error(e); }   // [v72]
    if (!paused) try { JOBS.tick(dt * world.scale * COOL.flow()); } catch (e) { if (!JOBS.stats.err) { JOBS.stats.err = 1; console.error(e); } }   // [v71]
    if (!paused) try { BOSS.tick(dt * world.scale * COOL.flow()); } catch (e) { if (!BOSS.stats.err) { BOSS.stats.err = 1; console.error(e); } }   // [v71]
    if (!paused) try { MACH.tick(dt * world.scale * COOL.flow()); } catch (e) { if (!MACH.stats.err) { MACH.stats.err = 1; console.error(e); } }
    if (!paused) try { TOYS.tick(dt * world.scale * COOL.flow()); } catch (e) { if (!TOYS.stats.err) { TOYS.stats.err = 1; console.error(e); } }   // [v71]
    for (const b of barrels) {
      b.mesh.position.addVectors(b.a.pos, b.b.pos).multiplyScalar(0.5);
      b.mesh.quaternion.setFromUnitVectors(UP, tv.subVectors(b.b.pos, b.a.pos).normalize());
    }
    for (const b of balls) b.mesh.position.copy(b.p.pos);
    if (!paused) {
      updateExplosives(dt * world.scale);
      updateEnemies(dt * world.scale);
      updateFire(dt * world.scale);
      updateBolts(dt * world.scale);
      resolveStrokes();
      updateSurvival(dt * world.scale);
      updateBrawl(dt * world.scale);
      updatePlayer(dt);
    }
    gore.sync(time);
    for (const tr of tracers) if (tr.m.visible) { tr.t -= dt; tr.m.material.opacity = Math.max(0, tr.t / 0.07); if (tr.t <= 0) tr.m.visible = false; }
    booms.update(dt * world.scale);
    if (!paused) try { REPLAY.record(dt * world.scale * COOL.flow()); } catch (e) { REPLAY.opts.on = false; console.error(e); }   // [v71]
  }
  lendLights();   // [gore2]
  if (mirror && started && mirror.mesh.visible) renderMirror();   // (a map can hide its mirror: the tutorial's only shows in its last room)
  if (started) try { updateCCTV(dt); } catch (e) { console.error(e); CCTV.cams.length = 0; }
  eyesLayer();
  renderer.render(scene, camera);
}
// three r160's headset eye cameras only draw layers 0-2, not the user camera's: without this, everything on
// EYES_ONLY (the hurt flash, banners, notes) never showed in the headset. (Its eye cameras can be remade, so every frame.)
function eyesLayer() {
  if (!renderer.xr.isPresenting) return;
  const xc = renderer.xr.getCamera(); xc.layers.enable(EYES_ONLY);
  for (const c of xc.cameras) c.layers.enable(EYES_ONLY);
}
// Get the see-through-hole materials ready now, so the first hole doesn't stall the headset.
await step(0.75, 'Warming up the shaders');
{
  const was = Dummy.gore.guts; Dummy.gore.guts = true;
  const d = new Dummy(world, scene, gore, 0, 0, 0, {}), at = new V3(0, 0, 0.105);
  d.mute = true; d.vit.open(at, at, 0.03);
  d.saw(d.bone.lForearm, 0, 1, 0, 0.01); d.saw(d.bone.lThigh, 0, 1, 0, 0.01); d.saw(d.bone.head, 0, 0, 1, 0.01); d.breakBone(d.bone.rShin, 0.5, true);
  d.sync(); d.sever(d.bone.rForearm); d.pinch(d.vit.toWorld(tv.set(0.03, 0, 0.107), tv2), 0.08); d.pinch(d.bone.rUpperArm.b.pos, 0.08); d.ripJaw();
  // every weapon too, including the ones only the spawn gun makes
  const rack = new THREE.Group(); rack.add(...Object.keys(GUNS).map(buildToolMesh), buildWeapon('cleaver')); scene.add(rack);
  renderer.compile(scene, camera);
  rack.removeFromParent();
  d.group.removeFromParent(); world.removeBody(d); d.gone = true;   // (its materials are kept on purpose)
  gore.warm(renderer, scene, camera);   // [gore2]
  gore.emitters.length = 0; gore.life.fill(0); Dummy.gore.guts = was;
  window.warmed = d;
}
scene.fog ??= NO_FOG; rehearse(); await gore.warmUp(renderer, scene, camera, k => step(0.76 + 0.2 * k, 'Warming up the shaders'), BOOT);   // [gore2]
await step(0.97, 'Ready');
renderer.setAnimationLoop(frame);
// in VR already (boot.js started it on your tap), or on the flatscreen: either way, the intro
sfx.init();
if (renderer.xr.isPresenting) startVR(renderer.xr.getSession()); else { camera.position.set(0, 1.65, 0); camera.rotation.set(0, 0, 0); yaw = pitch = 0; }
$('screen').hidden = true;
front.intro();

// for poking at things from the console
window.lab = { STORY, loadStory, JOBS, PH, REPLAY, playReplay, MACH, BOSS, playBoss, navFree, losClear, playerDie, revive, TOYS, MOVES, ALIVE, COOL, MU, GR, MENU, MODS, spawnModProp, fakeVR(on) { inVR = on; }, doors, deskDoor, dressMe, applyHands, get SHOP() { return SHOP; }, set blockTest(v) { blockTest = v; }, BR, startBrawl, playBrawl, endBrawl, fighterKind, punchPlayer, get P() { return P; }, makeShopper, navPath, SHOPS, shopperTick, get BARE() { return BARE; }, folkAlarm, folkTick, spawnFolk, walkable, score, setFollow, SNAP, get tvSets() { return tvSets; }, wallsBetween, remoteFire, get front() { return front; }, get tv() { return theTV; }, tools, items, NAV, START, begin, toGame, quitToMenu, strokePlane, cutTargets, strokeThrough, resolveStrokes, booms, blast, net, remotes, myPose, updateRemotes, fire, hitscan, hurtPlayer, get mirror() { return mirror; }, renderer, step(ms = 16.7, n = 1) { for (let i = 0; i < n; i++) frame(last + ms); }, snap() { frame(last + 16.7); return renderer.domElement.toDataURL('image/jpeg', 0.6); }, makeTool, setGore, bolts, holsters, jump, HELP, UI, UI_ROWS, MAPS, setMap, setTrack, setHeight, openMenu, closeMenu, menuActivate, music, get paused() { return paused; }, P, SV, damagePlayer, startSurvival, world, dummies, tools, barrels, balls, grenades, mines, rockets, menu, menuMove, S, gore, desk, rig, camera, injuries, hurtLimb, healMe, hurtHand, reattach, vrHands, addRemote, removeRemote, damagePlayer2: damagePlayer, limbNear, grabPlayer, grabSelf, popArm, noteMesh, press, grab, drop, spawnDummy, spawnBarrel,
  look(y, p) { yaw = y; pitch = p; }, get state() { return { started, inVR, freecam, locked, noLock }; } };
