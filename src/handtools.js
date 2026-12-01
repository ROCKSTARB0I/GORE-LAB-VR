// A claw hammer and a hand saw, modelled properly: turned and forged shapes, real
// wood grain, scratched steel, and something for the steel to reflect. Like
// every tool, the grip is at the origin and it points down -Z, with +Y on top.
import * as THREE from '../vendor/three.module.js';

const V2 = THREE.Vector2, V3 = THREE.Vector3;
const rnd = (seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(77);
const wob = (x, a, b, c) => Math.sin(x * a + 1.3) + 0.6 * Math.sin(x * b + 4.1) + 0.35 * Math.sin(x * c);

// draw a picture pixel by pixel: fn(u, v) -> [r, g, b] (0..255)
function paint(w, h, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const p = fn(x / w, y / h);
    im.data[i] = p[0]; im.data[i + 1] = p[1]; im.data[i + 2] = p[2]; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const mix = (a, b, t) => a + (b - a) * t;
// hickory: long growth rings along the handle, fine dark pores, darker where hands have been
function woodMaps(dark, light) {
  const N = 4096, noise = new Float32Array(N); for (let i = 0; i < N; i++) noise[i] = rnd();
  const n1 = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return mix(noise[i & N - 1], noise[i + 1 & N - 1], k); };
  const n2 = (x, y) => { const j = Math.floor(y), f = y - j, k = f * f * (3 - 2 * f); return mix(n1(x + j * 131.7), n1(x + (j + 1) * 131.7), k); };
  const grain = (u, v) => {
    const a = u * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);   // round the handle, so the two edges meet
    const bend = 0.35 * n2(v * 3 + 7, x * 1.5 + 3) + 0.25 * n2(v * 7, y * 2 + 9);
    const ring = Math.abs(((x * 2.4 + y * 0.7 + bend + v * 0.5) * 2.2 % 1 + 1) % 1 - 0.5) * 2;
    const fibre = n2(u * 180, v * 5), pore = n2(u * 420 + 50, v * 13) > 0.83 ? 1 : 0;
    return { k: Math.min(1, 0.22 + 0.5 * ring ** 1.5 + 0.35 * fibre), pore, fibre };
  };
  return {
    map: paint(256, 512, (u, v) => { const g = grain(u, v), k = g.k * (1 - 0.45 * g.pore) * (0.9 + 0.2 * n2(u * 4, v * 6)); return [0, 1, 2].map(i => mix(dark[i], light[i], k)); }),
    bump: paint(256, 512, (u, v) => { const g = grain(u, v), k = 170 + 50 * g.fibre - 130 * g.pore; return [k, k, k]; }, false),
  };
}
// steel that's been used: lengthways polishing, scratches, smudges and a few dark specks
function steelMaps(specks) {
  const W = 512, c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 2600; i++) { const k = 60 + rnd() * 75 | 0; g.strokeStyle = `rgba(${k},${k},${k},.25)`; const y = rnd() * W; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (rnd() - 0.5) * 5); g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = rnd() * W, y = rnd() * W, r = 12 + rnd() * 60, q = g.createRadialGradient(x, y, 1, x, y, r), k = rnd() < 0.6 ? 165 : 45; q.addColorStop(0, `rgba(${k},${k},${k},.28)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 130; i++) { const x = rnd() * W, y = rnd() * W, a = rnd() * 6.28, l = 6 + rnd() * 50, k = rnd() < 0.5 ? 190 : 30; g.strokeStyle = `rgba(${k},${k},${k},${0.25 + rnd() * 0.4})`; g.lineWidth = 0.5 + rnd(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const rough = new THREE.CanvasTexture(c); rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.anisotropy = 4;
  const d = document.createElement('canvas'); d.width = d.height = W;
  const q = d.getContext('2d');
  q.fillStyle = '#c4c6c8'; q.fillRect(0, 0, W, W);
  q.globalAlpha = 0.22; q.drawImage(c, 0, 0); q.globalAlpha = 1;
  for (let i = 0; i < specks; i++) { const x = rnd() * W, y = rnd() * W, r = 0.6 + rnd() ** 4 * 7; q.fillStyle = rnd() < 0.45 ? `rgba(96,58,34,${0.25 + rnd() * 0.4})` : `rgba(38,36,36,${0.2 + rnd() * 0.4})`; q.beginPath(); q.ellipse(x, y, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, 7); q.fill(); }
  const map = new THREE.CanvasTexture(d); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  return { map, rough };
}

// the criss-cross silk wrap on a sword's handle, with the pale rayskin showing in the diamonds
function wrapMaps() {
  const at = (u, v) => {
    const a = ((u * 2 + v * 9) % 1 + 1) % 1, b = ((u * 2 - v * 9) % 1 + 1) % 1, A = a < 0.62, B = b < 0.62, over = Math.floor(u * 2 + v * 9) + Math.floor(u * 2 - v * 9) & 1;
    if (!A && !B) { const n = Math.sin(u * 190) * Math.sin(v * 420); return [1, 0.55 + 0.45 * Math.max(0, n)]; }
    const t = (A && B ? over : A) ? a / 0.62 : b / 0.62;
    return [0, Math.sin(t * Math.PI) ** 0.5 * (0.8 + 0.2 * Math.sin(t * 60))];
  };
  return {
    map: paint(256, 512, (u, v) => { const [skin, h] = at(u, v); return skin ? [205 * h, 196 * h, 172 * h] : [20 + 26 * h, 21 + 26 * h, 27 + 30 * h]; }),
    bump: paint(256, 512, (u, v) => { const [skin, h] = at(u, v), k = skin ? 40 * h : 110 + 145 * h; return [k, k, k]; }, false),
  };
}
// moulded grip texture: a fine, slightly uneven stipple
function stippleMap() {
  const d = new Float32Array(128 * 128);
  for (let i = 0; i < 1500; i++) { const x = rnd() * 128, y = rnd() * 128, r = 1 + rnd() * 1.1; for (let Y = -3; Y <= 3; Y++) for (let X = -3; X <= 3; X++) { const j = ((y + Y | 0) + 128 & 127) * 128 + ((x + X | 0) + 128 & 127); d[j] = Math.max(d[j], 1 - Math.hypot(X, Y) / (r * 1.6)); } }
  const t = paint(128, 128, (u, v) => { const k = 70 + 180 * Math.max(0, d[(v * 128 | 0) * 128 + (u * 128 | 0)]); return [k, k, k]; }, false);
  t.repeat.set(5, 7);
  return t;
}
// paint that's been knocked about: faint scuffs, and chips down to dark metal
function paintMap() {
  const W = 512, c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d'); g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 90; i++) { const x = rnd() * W, y = rnd() * W, r = 20 + rnd() * 70, q = g.createRadialGradient(x, y, 1, x, y, r), k = rnd() < 0.6 ? 60 : 255; q.addColorStop(0, `rgba(${k},${k},${k},.10)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 150; i++) { const x = rnd() * W, y = rnd() * W, a = rnd() * 6.28, l = 4 + rnd() * 40, k = rnd() < 0.4 ? 255 : 70; g.strokeStyle = `rgba(${k},${k},${k},${0.1 + rnd() * 0.25})`; g.lineWidth = 0.5 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 42; i++) { const x = rnd() * W, y = rnd() * W, r = 1 + rnd() ** 3 * 8; g.fillStyle = rnd() < 0.75 ? '#4b4a49' : '#6b4a37'; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, s = r * (0.5 + rnd() * 0.7); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s * 0.7); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// a polished blade with the misty wavy line of a hardened edge (u: along it, v: 0 at the spine, 1 at the edge)
function hamonMap() {
  return paint(1024, 64, (u, v) => {
    const line = 0.70 + 0.045 * wob(u * 40, 1, 2.3, 5.1), d = v - line, k = 150 + 12 * Math.sin(v * 160 + u * 9) + (d > 0 ? 62 : 0) + 40 * Math.exp(-((d * 22) ** 2));
    return [k * 0.985, k, k * 1.015];
  });
}

let M = null;
export const toolMats = () => M;
// A small studio for the metal to reflect. Call once, before entering VR.
export function makeToolMats(renderer) {
  const room = new THREE.Scene(), xr = renderer.xr.enabled;
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x787e86, side: THREE.BackSide })));
  const lamp = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.96), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  lamp(5, 1.2, 0, 2.9, -1.5, 9); lamp(5, 1.2, 0, 2.9, 2, 7); lamp(1, 4, -4.8, 0.5, 0, 3); lamp(2.2, 2.2, 4.8, 1, -2, 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: 0x8c867a })); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.9; room.add(floor);
  renderer.xr.enabled = false;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(room, 0.03).texture;
  pm.dispose(); renderer.xr.enabled = xr;
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  const steel = steelMaps(50), forged = steelMaps(220), hick = woodMaps([104, 62, 30], [206, 156, 98]), beech = woodMaps([74, 38, 20], [150, 88, 48]);
  const std = o => new THREE.MeshStandardMaterial({ envMap: env, ...o });
  M = {
    // the striking face, claw and saw blade are ground bright; the rest of the head is dark from the forge
    bright: std({ map: steel.map, roughnessMap: steel.rough, roughness: 0.75, metalness: 1, bumpMap: steel.rough, bumpScale: 0.35 }),
    forged: std({ map: forged.map, color: 0x8d9299, roughnessMap: forged.rough, roughness: 1.1, metalness: 0.9, bumpMap: forged.rough, bumpScale: 1.0, envMapIntensity: 1.1 }),
    hickory: std({ map: hick.map, bumpMap: hick.bump, bumpScale: 0.6, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 }),
    beech: std({ map: beech.map, bumpMap: beech.bump, bumpScale: 0.6, roughness: 0.42, metalness: 0, envMapIntensity: 0.6 }),
    endgrain: std({ color: 0x9a6a3c, roughness: 0.8, metalness: 0, envMapIntensity: 0.4 }),
    brass: std({ color: 0xb88a3c, roughness: 0.34, metalness: 1 }),
    // (the guns and blades: their corners are lighter, where the finish has worn off)
    ...(() => {
      const worn = o => std({ vertexColors: true, ...o }), walnut = woodMaps([46, 22, 12], [122, 68, 36]), ash = woodMaps([150, 108, 62], [226, 188, 132]), wrap = wrapMaps(), stip = stippleMap(), chipped = paintMap();
      const painted = (color, roughness = 0.5) => worn({ map: chipped, color, roughness, metalness: 0.12, bumpMap: steel.rough, bumpScale: 0.25, envMapIntensity: 0.7 });
      return {
        blued: worn({ map: steel.map, color: 0x3d434d, roughnessMap: steel.rough, roughness: 0.95, metalness: 0.92, bumpMap: steel.rough, bumpScale: 0.3, envMapIntensity: 1.1 }),
        park: worn({ map: forged.map, color: 0x3a3c3f, roughnessMap: forged.rough, roughness: 1.5, metalness: 0.65, bumpMap: forged.rough, bumpScale: 0.5, envMapIntensity: 0.9 }),
        nickel: worn({ map: steel.map, color: 0xd2d4d6, roughnessMap: steel.rough, roughness: 0.62, metalness: 1, bumpMap: steel.rough, bumpScale: 0.2 }),
        edge: std({ map: steel.map, color: 0xe4e8ec, roughnessMap: steel.rough, roughness: 0.6, metalness: 1 }),
        hamon: std({ map: hamonMap(), roughness: 0.2, metalness: 1, envMapIntensity: 1.15 }),
        poly: worn({ color: 0x1c1d20, roughness: 0.62, metalness: 0, envMapIntensity: 0.55 }),
        grip: worn({ color: 0x191a1c, roughness: 0.85, metalness: 0, bumpMap: stip, bumpScale: 0.9, envMapIntensity: 0.45 }),
        walnut: std({ map: walnut.map, bumpMap: walnut.bump, bumpScale: 0.5, roughness: 0.36, metalness: 0, envMapIntensity: 0.65 }),
        ash: std({ map: ash.map, bumpMap: ash.bump, bumpScale: 0.4, roughness: 0.4, metalness: 0, envMapIntensity: 0.55 }),
        ito: std({ map: wrap.map, bumpMap: wrap.bump, bumpScale: 2.2, roughness: 0.8, metalness: 0, envMapIntensity: 0.4 }),
        olive: painted(0x5c6840, 0.75), orange: painted(0xe8641c, 0.4), red: painted(0xb81f17, 0.42), white: painted(0xe9edf0, 0.4),
        glass: std({ color: 0x1a1440, roughness: 0.06, metalness: 0.95, envMapIntensity: 1.5 }),
        cord: std({ color: 0xd8d2c0, roughness: 0.9, metalness: 0, envMapIntensity: 0.4 }),
        glow: new THREE.MeshBasicMaterial({ color: 0x35e0ff }),
      };
    })(),
    dark: std({ color: 0x17181a, roughness: 0.75, metalness: 0.2, envMapIntensity: 0.5 }),
  };
}

// A tube with any cross-section: rings = [{ at: V3, x, y (half sizes), n (2 = oval, more = boxier), turn }]
// lying across `side` and `up`. Smooth all over, with closed ends.
export function loft(rings, seg = 24, uvLen = 1) {
  const pos = [], uv = [], idx = [], R = rings.length;
  rings.forEach((r, j) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (r.n ?? 2);
      const x = Math.sign(c) * Math.abs(c) ** e * r.x, y = Math.sign(s) * Math.abs(s) ** e * r.y;
      pos.push(r.at.x + r.side.x * x + r.up.x * y, r.at.y + r.side.y * x + r.up.y * y, r.at.z + r.side.z * x + r.up.z * y);
      uv.push(i / seg, j / (R - 1) * uvLen);
    }
  });
  const W = seg + 1;
  for (let j = 0; j + 1 < R; j++) for (let i = 0; i < seg; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  for (const [j, flip] of [[0, true], [R - 1, false]]) {   // ends, with their own corners so the edge stays crisp
    const c = pos.length / 3, r = rings[j];
    pos.push(r.at.x, r.at.y, r.at.z); uv.push(0.5, 0.5);
    for (let i = 0; i <= seg; i++) { const k = (j * W + i) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); const a = i / seg * Math.PI * 2; uv.push(0.5 + 0.2 * Math.cos(a), 0.5 + 0.2 * Math.sin(a)); }
    for (let i = 0; i < seg; i++) flip ? idx.push(c, c + i + 2, c + i + 1) : idx.push(c, c + i + 1, c + i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // make sure it faces outwards, whichever way the rings run
  let vol = 0; const a = new V3(), b = new V3(), c = new V3(), P = g.attributes.position;
  for (let k = 0; k < idx.length; k += 3) { a.fromBufferAttribute(P, idx[k]); b.fromBufferAttribute(P, idx[k + 1]); c.fromBufferAttribute(P, idx[k + 2]); vol += a.dot(b.cross(c)); }
  if (vol < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal;   // no seam down the side
  for (let j = 0; j < R; j++) { const p = j * W, q = p + seg; a.fromBufferAttribute(N, p).add(b.fromBufferAttribute(N, q)).normalize(); N.setXYZ(p, a.x, a.y, a.z); N.setXYZ(q, a.x, a.y, a.z); }
  return g;
}
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);

const cache = {};
export function buildHammer() {
  const g = new THREE.Group(), H = cache.hammer ??= (() => {
    const HZ = -0.285;   // how far along the handle the head is
    // the handle: swells at the butt, slims at the throat, then fills out to fit the eye
    const prof = [[0.062, 0.0125, 0.0155], [0.058, 0.0145, 0.018], [0.045, 0.0155, 0.0195], [0.01, 0.0142, 0.0182], [-0.04, 0.0132, 0.0165], [-0.09, 0.0120, 0.0148], [-0.15, 0.0100, 0.0128], [-0.21, 0.0094, 0.0124], [-0.255, 0.0098, 0.0130], [-0.272, 0.0094, 0.0124], [-0.3022, 0.0092, 0.0122]];
    const curve = new THREE.CatmullRomCurve3(prof.map(p => new V3(p[1], p[2], p[0])), false, 'centripetal'), handle = [];
    for (let i = 0; i <= 44; i++) { const p = curve.getPoint(i / 44); handle.push({ at: new V3(0, 0, p.z), x: p.x, y: p.y, n: 2.35, side: X, up: Y }); }
    // the middle of the head: a block with the eye for the handle through it
    const block = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14 * 2 - 1, k = Math.abs(t);
      block.push({ at: new V3(0, t * 0.0215, HZ), x: 0.0148 - 0.0022 * k * k - (k > 0.93 ? 0.0008 : 0), y: 0.0165 - 0.0012 * k * k, n: 4.2, side: X, up: Z });
    }
    // neck, then the round poll and its chamfered, very slightly domed face
    const poll = [[-0.018, 0.0118, 3.4], [-0.023, 0.0100, 2.8], [-0.029, 0.0094, 2.2], [-0.034, 0.0100, 2], [-0.0385, 0.0122, 2], [-0.0405, 0.0136, 2], [-0.0425, 0.0140, 2], [-0.0545, 0.0142, 2]]
      .map(([y, r, n]) => ({ at: new V3(0, y, HZ), x: r, y: r * (n > 2.5 ? 1.12 : 1), n, side: X, up: Z }));
    const face = new THREE.LatheGeometry([[0.0142, 0], [0.01415, 0.0006], [0.0127, 0.0021], [0.0124, 0.0023], [0.0085, 0.0028], [0.004, 0.00305], [0, 0.0031]].map(p => new V2(...p)), 40);
    face.rotateX(Math.PI); face.translate(0, -0.0544, HZ);
    // two prongs that curve up and back towards the hand, with the V between them narrowing to nothing
    const claw = m => {
      const rings = [], N = 22;
      for (let i = 0; i <= N; i++) {
        const t = i / N, a = t * 1.28, rad = 0.062;
        const y = 0.0125 + Math.sin(a) * rad, z = HZ + (1 - Math.cos(a)) * rad;
        const along = new V3(0, Math.cos(a), Math.sin(a)), up = new V3().crossVectors(X, along).normalize();
        const outer = 0.0138 + 0.0020 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2) - 0.0025 * t, gap = t < 0.24 ? 0 : 0.0052 * ((t - 0.24) / 0.76) ** 0.9;
        const half = Math.max(0.0012, (outer - gap) / 2), thick = mix(0.0150, 0.0013, t ** 0.55);
        rings.push({ at: new V3(m * (gap + half), y, z), x: half, y: thick, n: 3.2, side: X, up });
      }
      return loft(rings, 18, 1);
    };
    return {
      handle: loft(handle, 28, 1), block: loft(block, 36, 0.5), poll: loft(poll, 36, 0.5), face, claws: [claw(-1), claw(1)], HZ,
      end: new THREE.CylinderGeometry(0.0118, 0.0118, 0.002, 24).rotateX(Math.PI / 2).scale(0.78, 1.02, 1).translate(0, 0, -0.3024),
      wedge: new THREE.BoxGeometry(0.0016, 0.0185, 0.0016).translate(0, 0, -0.3032),
      rim: new THREE.TorusGeometry(0.0112, 0.0012, 8, 28).scale(0.86, 1.12, 1).translate(0, 0, HZ + 0.0168),
    };
  })();
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  add(H.handle, M.hickory); add(H.block, M.forged); add(H.poll, M.forged); add(H.face, M.bright);
  for (const c of H.claws) add(c, M.bright);
  add(H.end, M.endgrain); add(H.wedge, M.dark); add(H.rim, M.dark);
  return g;
}

export function buildSaw() {
  const g = new THREE.Group(), S = cache.saw ??= (() => {
    // the blade: deep at the handle, narrower at the toe, with real teeth along the bottom
    const heel = -0.045, toe = -0.50, top = [0.040, 0.012], low = -0.048, blade = new THREE.Shape(), TEETH = 64;
    blade.moveTo(-heel, top[0]); blade.lineTo(-toe - 0.012, top[1]); blade.quadraticCurveTo(-toe, top[1] - 0.001, -toe, top[1] - 0.012);
    blade.lineTo(-toe, low);
    const step = (heel - toe) / TEETH;
    for (let i = 0; i < TEETH; i++) { const x = -toe - i * step; blade.lineTo(x - step * 0.28, low - 0.0052); blade.lineTo(x - step, low); }
    blade.closePath();
    const bl = new THREE.ExtrudeGeometry(blade, { depth: 0.0013, bevelEnabled: false });
    bl.translate(0, 0, -0.00065);
    const uv = bl.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
    bl.rotateY(Math.PI / 2);   // along +x -> along -z
    // the closed wooden handle, with a hole for the hand and a horn top and bottom
    const h = new THREE.Shape();
    h.moveTo(0.083, 0.043); h.bezierCurveTo(0.060, 0.052, 0.030, 0.050, 0.004, 0.061); h.bezierCurveTo(-0.018, 0.069, -0.040, 0.064, -0.052, 0.052);
    h.bezierCurveTo(-0.044, 0.046, -0.036, 0.038, -0.034, 0.020); h.bezierCurveTo(-0.032, 0.000, -0.036, -0.022, -0.048, -0.040);
    h.bezierCurveTo(-0.056, -0.052, -0.050, -0.062, -0.034, -0.064); h.bezierCurveTo(-0.010, -0.066, 0.012, -0.056, 0.034, -0.052);
    h.bezierCurveTo(0.054, -0.049, 0.074, -0.050, 0.088, -0.044); h.bezierCurveTo(0.094, -0.020, 0.078, -0.004, 0.084, 0.014); h.bezierCurveTo(0.088, 0.026, 0.090, 0.036, 0.083, 0.043);
    const hole = new THREE.Path();
    hole.moveTo(0.020, 0.036); hole.bezierCurveTo(0.034, 0.030, 0.040, 0.014, 0.038, -0.002); hole.bezierCurveTo(0.036, -0.020, 0.028, -0.034, 0.012, -0.040);
    hole.bezierCurveTo(-0.002, -0.044, -0.010, -0.036, -0.008, -0.022); hole.bezierCurveTo(-0.004, -0.004, -0.004, 0.010, -0.006, 0.024); hole.bezierCurveTo(-0.006, 0.036, 0.006, 0.041, 0.020, 0.036);
    h.holes.push(hole);
    const wood = new THREE.ExtrudeGeometry(h, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.0055, bevelSize: 0.0055, bevelOffset: -0.0045, bevelSegments: 5, curveSegments: 14 });
    wood.translate(0, 0, -0.0055);
    const wu = wood.attributes.uv, wp = wood.attributes.position;
    for (let i = 0; i < wu.count; i++) wu.setXY(i, wp.getY(i) * 5.5 + wp.getZ(i) * 4, wp.getX(i) * 4);
    wood.rotateY(Math.PI / 2);
    const bolt = new THREE.LatheGeometry([[0, 0.0128], [0.0035, 0.0126], [0.0052, 0.0120], [0.0058, 0.0111], [0.0058, -0.0111], [0.0052, -0.0120], [0.0035, -0.0126], [0, -0.0128]].map(p => new V2(p[0], -p[1])), 20).rotateZ(Math.PI / 2);
    return { bl, wood, bolt, slot: new THREE.BoxGeometry(0.0258, 0.0009, 0.0078) };
  })();
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(S.bl, M.bright); add(S.wood, M.beech);
  for (const [z, y, r] of [[-0.062, 0.030, 1], [-0.066, 0.008, 1.35], [-0.063, -0.014, 1], [-0.068, -0.034, 1]]) {
    const b = add(S.bolt, M.brass, 0, y, z); b.scale.set(1, r, r);
    const s = add(S.slot, M.dark, 0, y, z); s.rotation.x = z * 900 % 3;
  }
  return g;
}
