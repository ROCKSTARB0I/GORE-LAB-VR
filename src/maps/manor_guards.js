// The security at Ravenscourt: seven private guards in dark suits (overcoats and torches for the ones out
// in the rain), each with an earpiece, a radio and the game's compact 9 mm SMG. They walk the grounds and
// the whole house on their own rounds, stopping, looking about, checking in on the radio.
//   calm      they leave you be. Carry a gun or a blade past one and you get a hard look and a raised muzzle
//   a shot    whoever hears it comes to see
//   someone's hurt (his lordship, the staff, a guard): whoever sees or hears it turns on you, and if one of
//             them is still on his feet a few seconds later it goes out on the radio and they all come
//   a fight   they give you a moment (they have to see you, turn, shoulder the gun), then short bursts, cover,
//             reloads, closing in. Never more than two firing at once, never through each other or the staff
//   lost you  they go where they last saw you, search round it, and in the end go back to their rounds
// Nobody speaks: LINES is a list for someone to record, and nothing plays it. The whole lot starts again
// with the map. main.js: the [manor] lines (guardIO, d.sentry).
import * as THREE from '../../vendor/three.module.js';
import { PB } from '../props.js?v=65';
import { Nav } from './manor_nav.js?v=65';
import { Sew, hw, hd, zf, css, canvas, toTex, grain, wrapTrunk, agedFace, fist, pmat } from './manor_people.js?v=65';

const V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2, HP = PI / 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const UPV = new V3(0, 1, 0), XV = new V3(1, 0, 0), ZV = new V3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = new V3(), _b = new V3(), _c = new V3(), _v = new V3(), _w = new V3(), _f = new V3(), _u = new V3(), _s = new V3();

// Lines for someone to record one day: [id, who, when, words]. Nothing plays these.
export const LINES = [
  ['guard_nod_1', 'any guard', 'you walk past him, hands empty', 'Evening.'],
  ['guard_warn_1', 'any guard', 'he sees a weapon in your hand', 'Put that away. Now.'],
  ['guard_warn_2', 'any guard', 'he sees a weapon in your hand, second time', 'I will not ask again.'],
  ['guard_warn_3', 'any guard', 'you point a weapon at someone', 'Lower it. Slowly.'],
  ['guard_shot_1', 'any guard', 'he hears a shot', 'Shot fired. Going to look.'],
  ['guard_spot_1', 'any guard', 'he sees you hurt someone', 'You! Stay where you are!'],
  ['guard_spot_2', 'any guard', 'he finds you again', 'There! Got him in sight!'],
  ['guard_radio_1', 'any guard', 'radio, raising the alarm', 'All posts, we have an attacker in the house. Armed. Move.'],
  ['guard_radio_2', 'any guard', 'radio, his lordship is hurt', 'His lordship is down. Repeat, his lordship is down.'],
  ['guard_radio_3', 'any guard', 'radio, answering', 'On my way.'],
  ['guard_radio_4', 'any guard', 'radio, a quiet round', 'East side, all quiet.'],
  ['guard_radio_5', 'gate guard', 'radio, a quiet round', 'Gate. Nothing but rain.'],
  ['guard_body_1', 'any guard', 'he finds a body', 'Man down! Man down!'],
  ['guard_cover_1', 'any guard', 'he goes to reload', 'Reloading!'],
  ['guard_push_1', 'any guard', 'he moves up', 'Moving. Cover me.'],
  ['guard_hit_1', 'any guard', 'he is hit and still up', 'I am hit. Still up.'],
  ['guard_lost_1', 'any guard', 'he loses sight of you', 'Lost him. Check every room.'],
  ['guard_search_1', 'any guard', 'searching', 'You are not leaving this house.'],
  ['guard_clear_1', 'any guard', 'gives up the search', 'Nothing. Back to your posts, and stay sharp.'],
];

// ------------------------------------------------------------------ the clothes
const TEX = {}, GEO = {}, MAT = {};
const KIT = {
  suit: { cloth: 0x2b303b, lap: 0x343a47, tie: 0x3a1620, shirt: 0xdedbd2, pants: '#22252d', glove: null },
  navy: { cloth: 0x26344c, lap: 0x2d3d58, tie: 0x1a1c22, shirt: 0xd6dae0, pants: '#1c2636', glove: null },
  coat: { cloth: 0x3b3a3d, lap: 0x464449, tie: 0x15161a, shirt: 0xd8d6d0, pants: '#20222a', glove: 0x1a1817 },
};
const vAt = (kind, y) => kind === 'coat' ? clamp((y - 0.1) / 0.2, 0, 1) * 0.058 : clamp((y + 0.02) / 0.32, 0, 1) ** 0.85 * 0.072;   // how open the front is at a height
function trunk(kind) {
  if (TEX[kind]) return TEX[kind];
  const K = KIT[kind], coat = kind === 'coat', W = 1024, H = 768, Y = y => (0.3 - y) / 0.6 * H, X = (x, y) => W / 2 + x / hw(y) * W / 2, front = canvas(W, H), back = canvas(W, H);
  for (const [cv, isF] of [[front, 1], [back, 0]]) {
    const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round';
    const path = pts => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(X(x, y), Y(y)) : g.moveTo(X(x, y), Y(y))); }, poly = (pts, col) => { path(pts); g.closePath(); g.fillStyle = col; g.fill(); }, line = (pts, col, w) => { path(pts); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
    const soft = (pts, col, w, b = 14) => { g.save(); g.filter = `blur(${b}px)`; line(pts, col, w); g.restore(); };
    const dot = (x, y, r, col) => { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(X(x, y) + 1, Y(y) + 2, r * 1.15, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(X(x, y), Y(y), r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(X(x, y) - r * 0.3, Y(y) - r * 0.3, r * 0.35, 0, TAU); g.fill(); };
    g.fillStyle = css(K.cloth); g.fillRect(0, 0, W, H);
    if (kind === 'navy') for (let x = -0.2; x < 0.2; x += 0.0125) line([[x, 0.3], [x * 0.94, 0], [x, -0.3]], 'rgba(170,185,215,.10)', 1.5);
    if (isF) {
      const col = []; for (let y = 0.3; y >= (coat ? 0.1 : -0.021); y -= 0.02) col.push(y);
      poly([...col.map(y => [-vAt(kind, y), y]), ...col.slice().reverse().map(y => [vAt(kind, y), y])], css(K.shirt));
      for (const x of [-0.03, 0.03]) soft([[x * 1.2, 0.3], [x * 0.4, 0.08]], 'rgba(70,70,80,.35)', 10, 5);
      for (const m of [-1, 1]) { soft(col.map(y => [m * (vAt(kind, y) - 0.004), y]), 'rgba(0,0,0,.6)', 12, 5); line(col.map(y => [m * vAt(kind, y), y]), 'rgba(0,0,0,.8)', 3); }
      // the front edge, buttons, pockets
      const e = coat ? 0.06 : 0.012, y0 = coat ? 0.1 : -0.02; line([[0, y0], [e * 0.6, y0 - 0.04], [e, -0.3]], 'rgba(0,0,0,.75)', 4); line([[0.003, y0], [e * 0.6 + 0.004, y0 - 0.04], [e + 0.004, -0.3]], 'rgba(255,255,255,.07)', 2);
      if (coat) for (const y of [0.06, -0.06, -0.18]) for (const m of [-1, 1]) dot(m * 0.05 - 0.004, y, 8, '#17171a'); else for (const y of [-0.035, -0.135]) dot(-0.002, y, 7, '#15161a');
      for (const m of [-1, 1]) { poly([[m * 0.075, -0.16], [m * 0.15, -0.15], [m * 0.152, -0.175], [m * 0.078, -0.187]], css(K.lap)); line([[m * 0.075, -0.16], [m * 0.15, -0.15]], 'rgba(0,0,0,.6)', 3); line([[m * 0.078, -0.187], [m * 0.152, -0.175]], 'rgba(0,0,0,.4)', 3);
        soft([[m * 0.185, 0.2], [m * 0.135, 0.07], [m * 0.12, -0.07]], 'rgba(0,0,0,.35)', 22); soft([[m * 0.165, 0.2], [m * 0.15, 0.1]], 'rgba(255,255,255,.07)', 14); line([[m * 0.1, 0.1], [m * 0.118, -0.14]], 'rgba(0,0,0,.22)', 2.5); }
      line([[-0.1, 0.112], [-0.145, 0.12]], 'rgba(0,0,0,.55)', 4);   // the breast pocket
      if (!coat) soft([[0.0, -0.03], [0.09, 0.06]], 'rgba(0,0,0,.3)', 8, 5);
    } else {
      line([[0, 0.28], [0.004, -0.3]], 'rgba(0,0,0,.45)', 3); line([[0.004, 0.28], [0.008, -0.3]], 'rgba(255,255,255,.06)', 2);
      for (const m of [-1, 1]) { soft([[m * 0.17, 0.22], [m * 0.11, 0.1], [m * 0.1, -0.06]], 'rgba(0,0,0,.28)', 22); line([[m * 0.165, 0.2], [m * 0.1, 0.07], [m * 0.085, -0.3]], 'rgba(0,0,0,.25)', 2.5); } soft([[-0.13, 0.235], [0, 0.215], [0.13, 0.235]], 'rgba(0,0,0,.25)', 12);
      if (coat) line([[-0.1, -0.1], [0.1, -0.1]], 'rgba(0,0,0,.5)', 14);
    }
    grain(g, W, H, coat ? 0.075 : 0.045, 18000);
  }
  return TEX[kind] = wrapTrunk(front, back);
}
function sleeve(kind, top = false) {   // (top: above the elbow, no cuff or buttons)
  const key = (top ? 'su' : 'sl') + kind; if (TEX[key]) return TEX[key];
  const K = KIT[kind], coat = kind === 'coat', W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), V = v => H - v * H; g.fillStyle = css(K.cloth); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) { g.save(); g.filter = 'blur(5px)'; g.strokeStyle = i & 1 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.07)'; g.lineWidth = 8; g.beginPath(); const y = V(0.22 + i * 0.06); g.moveTo(0, y + 8); g.bezierCurveTo(W * 0.3, y - 16, W * 0.6, y + 18, W, y - 6); g.stroke(); g.restore(); }
  if (kind === 'navy') for (let x = 4; x < W; x += 18) { g.fillStyle = 'rgba(170,185,215,.10)'; g.fillRect(x, 0, 2, H); }
  for (let i = 0; i < (top ? 0 : coat ? 2 : 3); i++) { g.fillStyle = '#121216'; g.beginPath(); g.arc(W * 0.08, V(0.69 - i * 0.03), coat ? 7 : 5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(W * 0.08 - 1.5, V(0.69 - i * 0.03) - 1.5, 1.6, 0, TAU); g.fill(); }
  if (!top) { g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(0, V(0.722), W, 5); } if (!coat && !top) { g.fillStyle = css(K.shirt); g.fillRect(0, 0, W, V(0.728)); } grain(g, W, H, 0.05, 6000); return TEX[key] = toTex(c);
}
function trouser(kind) {
  const key = 'tr' + kind; if (TEX[key]) return TEX[key];
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d'); g.fillStyle = KIT[kind].pants; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(W * 0.5 - 1, 0, 2, H); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(W * 0.5 + 1, 0, 3, H);
  g.filter = 'blur(6px)'; for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 60 + i * 44); g.quadraticCurveTo(W / 2, 40 + i * 50, W, 66 + i * 40); g.stroke(); } g.filter = 'none'; grain(g, W, H, 0.05, 3500); return TEX[key] = toTex(c);
}
const cube = (s, x, y, z, w, h, d, col, rz = 0) => { const c = Math.cos(rz), q = Math.sin(rz), P = (a, b, e) => [x + (a * w * c - b * h * q) / 2, y + (a * w * q + b * h * c) / 2, z + e * d / 2]; for (const [A, B, C, D, k] of [[P(-1, 1, 1), P(1, 1, 1), P(-1, -1, 1), P(1, -1, 1), 1], [P(1, 1, -1), P(-1, 1, -1), P(1, -1, -1), P(-1, -1, -1), 0.8], [P(1, 1, 1), P(1, 1, -1), P(1, -1, 1), P(1, -1, -1), 0.9], [P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, -1), P(-1, -1, 1), 0.9], [P(-1, 1, -1), P(1, 1, -1), P(-1, 1, 1), P(1, 1, 1), 1.25], [P(-1, -1, 1), P(1, -1, 1), P(-1, -1, -1), P(1, -1, -1), 0.6]]) s.sheet([[A, B], [C, D]], col, k); };
// what stands proud: lapels, collars, the tie, the strap the gun hangs from, the radio on the hip and its lead up to the lapel, the skirts of a jacket
function trimmings(kind) {
  if (GEO[kind]) return GEO[kind];
  const s = new Sew(), K = KIT[kind], coat = kind === 'coat', N = 14, y0 = 0.298, y1 = coat ? 0.1 : -0.015;
  const wide = y => { const t = clamp((y - y1) / (y0 - y1), 0, 1), b = coat ? 0.088 : 0.062; return t > 0.8 ? b * (1 - (t - 0.8) * 2.2) : t > 0.72 ? b * (0.7 + (0.8 - t) * 3.2) : b * (t / 0.72) ** 0.8; };   // (the notch, then narrowing to the button)
  for (const m of [-1, 1]) { const ys = []; for (let i = 0; i <= N; i++) ys.push(y0 + (y1 - y0) * i / N); const n2 = y1 + (y0 - y1) * 0.72; ys.push(n2 + 0.003, n2 - 0.003); ys.sort((a, b) => b - a);
    s.sheet(ys.map(y => { const a = vAt(kind, y), w = wide(y), f = (q, o) => { const x = a + w * q; return [m * x, y, zf(x, y, o)]; }; return [f(0, 0.001), f(0.04, coat ? 0.013 : 0.009), f(0.25, coat ? 0.015 : 0.0112), f(0.65, 0.009), f(0.97, 0.008), f(1, 0.001)]; }), K.lap, (i, j) => [0.7, 1.25, 1.1, 1, 1.15, 0.6][j]); }
  const ring = (a0, a1, n, rows, col, k) => s.sheet(rows.map(([y, rx, rz, dy = 0, cz = -0.012]) => { const r = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, f = Math.cos(a); r.push([Math.sin(a) * rx, y + dy * f, cz + Math.cos(a) * rz]); } return r; }), col, k);
  if (coat) ring(0.7, TAU - 0.7, 16, [[0.255, 0.112, 0.094, 0.02], [0.3, 0.1, 0.085, 0.005], [0.345, 0.09, 0.08, -0.004], [0.36, 0.084, 0.076, -0.006], [0.345, 0.08, 0.071, 0], [0.3, 0.078, 0.066, 0]], K.lap, i => [0.75, 1.0, 1.2, 1.2, 0.8, 0.5][i]);   // turned up against the rain
  else ring(0.82, TAU - 0.82, 16, [[0.262, 0.101, 0.083, 0.02], [0.3, 0.09, 0.074, 0.005], [0.322, 0.079, 0.07, 0], [0.324, 0.074, 0.065, 0], [0.295, 0.072, 0.062, 0]], K.lap, i => [0.75, 1.05, 1.25, 0.9, 0.6][i]);
  ring(0.12, TAU - 0.12, 20, [[0.275, 0.069, 0.066, 0, 0.002], [0.315, 0.064, 0.062, -0.004, 0.002], [0.338, 0.062, 0.06, -0.006, 0.002], [0.338, 0.059, 0.057, -0.006, 0.002], [0.31, 0.058, 0.056, 0, 0.002]], K.shirt, i => [0.85, 1, 1.05, 0.9, 0.7][i]);
  for (const m of [-1, 1]) s.sheet([[[m * 0.006, 0.334, 0.063], [m * 0.038, 0.336, 0.054]], [[m * 0.012, 0.316, 0.073], [m * 0.046, 0.318, 0.058]], [[m * 0.036, 0.288, 0.078], [m * 0.05, 0.292, 0.07]]], K.shirt, i => [0.95, 1.08, 1][i]);
  // the tie: the knot, then the blade of it down into the jacket
  s.sheet([[0.33, 0.012, 0.07], [0.322, 0.0185, 0.079], [0.302, 0.012, 0.082], [0.296, 0.0115, 0.081]].map(([y, w, z]) => [-1, -0.5, 0, 0.5, 1].map(q => [q * w, y, z + 0.005 * (1 - q * q)])), K.tie, (i, j) => [0.8, 1.2, 1.35, 1.1, 0.8][j]);
  const tb = coat ? 0.11 : 0.0, tr = []; for (let i = 0; i <= 8; i++) { const y = 0.296 - (0.296 - tb) * i / 8, w = 0.011 + 0.02 * (i / 8); tr.push([-1, -0.5, 0, 0.5, 1].map(q => [q * w, y, Math.max(zf(q * w, y, 0.004), 0.08 * (i < 1 ? 1 : 0)) + 0.005 * (1 - q * q)])); } s.sheet(tr, K.tie, (i, j) => [0.7, 1.05, 1.3, 1.05, 0.7][j] + (Math.abs((i * 2 + j) % 5) < 1 ? 0.25 : 0));
  // the sling: over the left shoulder, across the chest and the back, to the right hip (the rest of it, down to the gun itself, moves: see sling())
  for (const back of [1]) { const R = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = -0.115 + (back ? 0.3 : 0.015) * t, y = 0.285 - (back ? 0.325 : 0.023) * t, o = 0.017, z = back && t === 1 ? 0.001 : zf(Math.min(0.175, Math.abs(x)), y, o), zz = back ? -z : z, dx = 0.0135 * 0.84, dy = 0.0135 * 0.54; R.push([[x - dx, y - dy, zz - Math.sign(zz) * 0.003], [x, y, zz], [x + dx, y + dy, zz - Math.sign(zz) * 0.003]]); } s.sheet(R, 0x15161a, (i, j) => [0.8, 1.3, 0.8][j]); }
  s.sheet([[[-0.128, 0.278, 0.07], [-0.1, 0.293, 0.07]], [[-0.13, 0.3, 0], [-0.102, 0.312, 0]], [[-0.128, 0.278, -0.07], [-0.1, 0.293, -0.07]]], 0x15161a);
  // the radio at the back of the left hip, its curly lead round to a button microphone on the lapel
  const rx = -0.178, rz = -0.05; cube(s, rx, -0.2, rz, 0.032, 0.1, 0.055, 0x1c1d20); cube(s, rx - 0.004, -0.15, rz, 0.026, 0.012, 0.04, 0x2a2b2f); s.tube([[rx, -0.15, rz - 0.018], [rx, -0.06, rz - 0.02]], 0.0045, 0x111214, 5); s.blob(rx - 0.017, -0.18, rz + 0.012, 0.003, 0.004, 0.004, 0x40c060, 5, 3);
  { const p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = -0.158 + 0.052 * t ** 0.7, y = -0.02 + 0.19 * t; p.push([x, y, zf(-x, y, 0.012)]); } s.tube(p, 0.0022, 0x121316, 4); const q = p[p.length - 1]; cube(s, q[0], q[1], q[2] + 0.004, 0.018, 0.03, 0.012, 0x17181b); }
  if (!coat) {   // the skirts of the jacket over the hips
    const R = []; for (const [y, o] of [[-0.2, 0.003], [-0.25, 0.008], [-0.3, 0.015], [-0.35, 0.022], [-0.4, 0.027], [-0.401, 0.023]]) { const r = []; for (let i = 0; i <= 30; i++) { const a = 0.16 + (TAU - 0.32) * i / 30 + (y < -0.3 ? (i < 2 ? 0.06 : i > 28 ? -0.06 : 0) : 0), c = Math.cos(a), q = Math.sin(a), yy = Math.max(y, -0.3), e = 0.625; r.push([Math.sign(q) * Math.abs(q) ** e * (hw(yy) + o), y, Math.sign(c) * Math.abs(c) ** e * (hd(yy) + o)]); } R.push(r); } s.sheet(R, K.cloth, (i, j) => (i > 4 ? 0.6 : 0.97) + 0.1 * Math.sin(j * 1.9)); }
  return GEO[kind] = s.done();
}
// the long skirts of an overcoat: hung from the waist to above the knee, and pushed about by the legs inside them
const ROWS = [-0.17, -0.22, -0.3, -0.38, -0.46, -0.54, -0.62, -0.7, -0.705], COLS = 30;
function skirt() {
  const s = new Sew(), R = ROWS.map((y, i) => { const o = 0.006 + 0.052 * clamp((-0.2 - y) / 0.5, 0, 1) ** 0.8 - (i === ROWS.length - 1 ? 0.008 : 0), r = []; for (let j = 0; j <= COLS; j++) { const a = 0.05 + (TAU - 0.02) * j / COLS, c = Math.cos(a), q = Math.sin(a), yy = Math.max(y, -0.3), e = 0.68, over = j === COLS ? 0.012 : 0; r.push([Math.sign(q) * Math.abs(q) ** e * (hw(yy) + o), y, Math.sign(c) * Math.abs(c) ** e * (hd(yy) + o) + over]); } return r; });
  s.sheet(R, KIT.coat.cloth, (i, j) => (i === ROWS.length - 1 ? 0.5 : 0.96) + 0.12 * Math.sin(j * 1.7) * clamp(i / 5, 0, 1) - (j % 15 === 0 ? 0.2 : 0)); const g = s.done(); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.userData.rest = Float32Array.from(g.attributes.position.array); return g;
}
const earpiece = () => GEO.ear ??= (() => { const s = new Sew(); s.blob(0, 0, 0, 0.005, 0.007, 0.007, 0xd8cfc0, 6, 4); const p = []; for (let i = 0; i <= 44; i++) { const t = i / 44, a = t * 46, r = t < 0.12 ? 0 : 0.0034; p.push([0.003 - 0.062 * t ** 1.3 + Math.cos(a) * r, 0.002 - 0.118 * t + (t < 0.12 ? 0.014 * Math.sin(t / 0.12 * PI) : 0), -0.008 - 0.052 * t ** 0.6 + Math.sin(a) * r]); } s.tube(p, 0.0013, 0xe6e2da, 4); return s.done(); })();
const torchGeo = () => GEO.torch ??= (() => { const b = new PB(); b.rod('iron', 0x1b1c1f, 0.0115, 0.13, { z: -0.02, ry: HP, seg: 10 }); b.cyl('iron', 0x232428, 0.0165, 0.035, { z: 0.06, rx: HP, c: true, seg: 12 }); b.cyl('plain', 0xfff4d8, 0.0138, 0.003, { z: 0.079, rx: HP, c: true, seg: 12, glow: 3 }); return b.done(); })();
// the beam in the wet air: bright at the glass, gone by the far end (added light, so black is nothing)
let BEAM = null; const beamMat = () => BEAM ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  vertexShader: 'varying float vZ, vE, vD; void main(){ vZ = position.z; vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 c = (modelViewMatrix * vec4(0.0, 0.0, position.z, 1.0)).xyz, n = normalize(p.xyz - c), v = normalize(-p.xyz), ax = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz); vec3 q = normalize(v - ax * dot(v, ax) + vec3(1e-5)); vE = dot(n, q); vD = -p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying float vZ, vE, vD; void main(){ float e = clamp(vE, 0.0, 1.0), k = (0.22 * exp(-vZ * 9.0) + 0.085 * exp(-vZ * 2.6)) * (1.0 - smoothstep(0.55, 1.0, vZ)) * e * e * e * smoothstep(0.15, 0.9, vD); gl_FragColor = vec4(vec3(1.0, 0.94, 0.8) * k, 1.0); }' });
const beamGeo = () => GEO.beam ??= (() => { const P = [], C = [], I = [], n = 14, Z = [[0, 0.013, 0.1], [0.1, 0.033, 0.045], [0.3, 0.09, 0.021], [0.6, 0.19, 0.009], [1, 0.31, 0]]; for (const [z, r, k] of Z) for (let i = 0; i <= n; i++) { const a = i / n * TAU; P.push(Math.cos(a) * r, Math.sin(a) * r, z); C.push(k, k * 0.95, k * 0.8); } for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; })();
const poolGeo = () => GEO.pool ??= (() => { const P = [], C = [], I = [], n = 20, Z = [[0, 0.34], [0.3, 0.27], [0.6, 0.12], [0.8, 0.045], [1, 0]]; for (const [r, k] of Z) for (let i = 0; i <= n; i++) { const a = i / n * TAU; P.push(Math.cos(a) * r, Math.sin(a) * r, 0); C.push(k * 0.5, k * 0.47, k * 0.38); } for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; })();
const lightMat = () => MAT.light ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const poolMat = () => MAT.pool ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

function strapGeo() {
  const n = (SLN + 1) * 4, g = new THREE.BufferGeometry(), I = [], C = new Float32Array(n * 3), q = new THREE.Color(0x1b1c22); for (let i = 0; i < n; i++) { C[i * 3] = q.r; C[i * 3 + 1] = q.g; C[i * 3 + 2] = q.b; }
  for (const b of [0, (SLN + 1) * 2]) for (let i = 0; i < SLN; i++) { const p = b + i * 2; I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); return g;
}
function clothe(d, kind, r) {
  const T = d.torsoMesh, K = KIT[kind], soak = m => d.soaks.get(m); d.ownMats ??= []; T.material.color.setHex(0xffffff); T.material.map = trunk(kind);
  const trim = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); soak(T)?.attach(trim, 0); d.ownMats.push(trim); const over = new THREE.Mesh(trimmings(kind), trim); over.name = 'livery'; T.add(over);
  for (const c of T.children) if (c.isMesh && Math.abs(c.position.y + 0.262) < 0.01 && Math.abs(c.scale.x - 0.18) < 0.02) c.visible = false;
  if (T.children[0]?.material === d.bone.lThigh?.mesh?.material) { const sm = new THREE.MeshLambertMaterial({ color: new THREE.Color(K.pants) }); soak(T)?.attach(sm, 0); d.ownMats.push(sm); T.children[0].material = sm; T.children[0].scale.set(0.97, 1, 0.95); }
  if (kind === 'coat') { r.skirt = new THREE.Mesh(skirt(), trim); r.skirt.frustumCulled = false; T.add(r.skirt); }
  r.strap = new THREE.Mesh(strapGeo(), trim); r.strap.frustumCulled = false; r.strap.name = 'sling'; T.add(r.strap);
  for (const s of ['l', 'r']) {
    const ua = d.bone[s + 'UpperArm']?.mesh?.material; if (ua) { ua.color.setHex(0xffffff); ua.map = sleeve(kind, true); ua.needsUpdate = true; }
    const fa = d.bone[s + 'Forearm']; if (!fa?.mesh) continue; const m = fa.mesh.material, skin = d.skins.get(m) ?? m.color.clone(); m.color.setHex(0xffffff); m.map = sleeve(kind); m.needsUpdate = true; d.skins.delete(m);
    const gm = new THREE.MeshLambertMaterial({ color: K.glove ?? skin }); soak(fa.mesh)?.attach(gm, K.glove ? 0 : 1); d.ownMats.push(gm); if (fa.extra) fa.extra.material = gm; if (!K.glove) d.skins.set(gm, skin.clone());
    for (const n of ['Thigh', 'Shin']) { const q = d.bone[s + n]?.mesh?.material; if (q) { q.color.setHex(0xffffff); q.map = trouser(kind); } }
  }
}

// ------------------------------------------------------------------ how the gun is carried (body space: x their right, y up, z ahead)
// g: where the gun's grip is, f: which way it points, le/re: elbows, h: the head, c: the chest
const CARRY = {
  low: { g: [0.115, 1.14, 0.2], f: [-0.74, -0.5, 0.45], le: [-0.27, 1.14, 0.06], re: [0.28, 1.17, -0.04], c: [0, 1.31, 0.1], h: [0, 1.688, -0.005] },        // across the body, muzzle down
  port: { g: [0.11, 1.17, 0.21], f: [-0.22, -0.3, 0.93], le: [-0.24, 1.16, 0.12], re: [0.27, 1.17, -0.02], c: [0, 1.305, 0.105], h: [0, 1.685, 0.005] },    // pointing ahead and down: where the torch looks
  ready: { g: [0.11, 1.25, 0.27], f: [-0.1, -0.42, 0.9], le: [-0.29, 1.17, 0.2], re: [0.28, 1.2, 0.02], c: [0, 1.29, 0.125], h: [0, 1.665, 0.035] },
  aim: { g: [0.105, 1.507, 0.3], f: [0, 0, 1], le: [-0.107, 1.317, 0.23], re: [0.297, 1.255, 0.15], c: [0.01, 1.29, 0.13], h: [0.064, 1.585, 0.14] },   // the stock in the shoulder, the cheek down on it
  reload: { g: [0.13, 1.24, 0.26], f: [-0.45, 0.3, 0.85], le: [-0.33, 1.15, 0.12], re: [0.28, 1.17, 0.0], c: [0, 1.285, 0.13], h: [0.01, 1.64, 0.06] },
  radio: { g: [0.17, 1.08, 0.17], f: [-0.5, -0.8, 0.3], le: [-0.29, 1.28, 0.1], re: [0.28, 1.16, -0.05], c: [0, 1.31, 0.1], h: [-0.02, 1.675, 0.02], lh: [-0.135, 1.405, 0.175] },   // a hand to the lapel
};
const CROUCH = 0.42;
const ARM = ['rElbow', 'lElbow', 'rHand', 'lHand'], MINE = 2;
const SLING_A = [-0.115, 0.29, 0.06], SLING_B = [0.185, -0.04, 0.0], SLN = 12;   // where the sling leaves his chest, and his right side

// ------------------------------------------------------------------ who they are and where they walk
// day: the round. at: [x, y, z] (y near the floor there), yaw, t: [least, most] seconds, and maybe do: 'radio' | 'look'
const F0 = 3.45, F1 = 7.85, F2 = 11.85, F3 = 15.85, E = 3, GF = 3.12;
const MEN = [
  { id: 'gate', kit: 'coat', torch: true, age: 0.75, opts: { skin: 0xd9ab8c, hair: 0x3c332c, hairStyle: 4, beard: 2, scale: 1.05, muscle: 1.25 }, pace: 0.62, head: [1.06, 1.0],
    day: [{ at: [1.6, 0, 33.2], yaw: 0, t: [12, 22], do: 'radio' }, { at: [-3.4, 0, 31], yaw: 0.5, t: [4, 8] }, { at: [-6.4, 1, 23], yaw: 2.6, t: [4, 7] }, { at: [-2.2, 2, 16], yaw: -2.4, t: [5, 9] }, { at: [4.6, 3, 8.4], yaw: 2.6, t: [5, 9] }, { at: [9.5, 2, 17], yaw: 1.2, t: [4, 8] }, { at: [6, 0, 29.5], yaw: 0.2, t: [5, 9] }] },
  { id: 'grounds', kit: 'coat', torch: true, age: 0.55, opts: { skin: 0x7a5238, hair: 0x120f0e, hairStyle: 5, beard: 4, scale: 1.04, muscle: 1.22 }, pace: 0.66, head: [1.0, 1.04],
    day: [{ at: [-8.5, E, 0], yaw: 2.2, t: [4, 8] }, { at: [-20.5, E, -9.5], yaw: -2.2, t: [4, 8] }, { at: [-28.4, E, -19], yaw: -1.4, t: [5, 9], do: 'radio' }, { at: [-21, E, -29], yaw: 3.1, t: [4, 8] }, { at: [-6, E, -33.4], yaw: 0, t: [5, 9] }, { at: [7, E, -33.4], yaw: 3.0, t: [4, 7] }, { at: [20.4, E, -28], yaw: 1.2, t: [4, 8] }, { at: [20.6, E, -15], yaw: 1.5, t: [5, 9], do: 'radio' }, { at: [14, E, -3], yaw: 0.2, t: [5, 9] }] },
  { id: 'garage', kit: 'coat', torch: true, age: 0.45, opts: { skin: 0xd2a07e, hair: 0x2c211a, hairStyle: 5, beard: 1, scale: 1.03, muscle: 1.2 }, pace: 0.62, head: [1.01, 1.02],
    day: [{ at: [30, GF, -12.2], yaw: 0, t: [9, 16], do: 'radio' }, { at: [30, GF, -20.4], yaw: 2.9, t: [5, 9] }, { at: [33.3, GF, -20.6], yaw: 2.4, t: [5, 10] }, { at: [26.7, GF, -20.3], yaw: -2.2, t: [5, 9] }, { at: [30, GF, -14.2], yaw: 0.5, t: [5, 9] }, { at: [21.6, E, -10.2], yaw: -1.2, t: [5, 9] }, { at: [19.6, E, -5.2], yaw: -0.6, t: [4, 8] }] },
  { id: 'door', kit: 'suit', age: 0.6, opts: { skin: 0xe4bfa4, hair: 0x8a8378, hairStyle: 5, beard: 0, scale: 1.07, muscle: 1.32 }, pace: 0.6, head: [1.07, 1.0],
    day: [{ at: [2.9, F0, -6.5], yaw: 0, t: [16, 28] }, { at: [-2.9, F0, -6.4], yaw: -0.4, t: [10, 18], do: 'radio' }, { at: [1.6, F0, -9.8], yaw: -2.7, t: [8, 14] }, { at: [3.0, F0, -6.5], yaw: 0.5, t: [10, 18] }] },
  { id: 'hall', kit: 'navy', age: 0.35, opts: { skin: 0xc79a78, hair: 0x1c1613, hairStyle: 4, beard: 3, scale: 1.02, muscle: 1.18 }, pace: 0.62, head: [0.98, 1.05],
    day: [{ at: [4.6, F0, -17.8], yaw: -0.9, t: [6, 12] }, { at: [8, F0, -18], yaw: HP, t: [5, 9] }, { at: [13.6, F0, -11.2], yaw: 3.0, t: [5, 9] }, { at: [8.4, F0, -24.6], yaw: 1.2, t: [5, 9], do: 'radio' }, { at: [1.6, F0, -24.9], yaw: 3.1, t: [5, 10] }, { at: [-4.0, F0, -28.6], yaw: 3.1, t: [6, 10] }, { at: [-4.7, F0, -21], yaw: 0.4, t: [4, 7] }, { at: [-7.6, F0, -19.1], yaw: -1.7, t: [5, 9] }, { at: [-7.7, F0, -12.4], yaw: -1.8, t: [6, 10] }] },
  { id: 'upstairs', kit: 'suit', age: 0.8, opts: { skin: 0xe9c6ae, hair: 0x2a211b, hairStyle: 12, beard: 2, scale: 1.01, muscle: 1.15 }, pace: 0.6, head: [1.02, 1.03],
    day: [{ at: [0, F1, -18.6], yaw: 0, t: [7, 13] }, { at: [-7.6, F1, -16.9], yaw: -HP, t: [4, 7] }, { at: [-16.8, F1, -17.2], yaw: HP, t: [5, 9], do: 'radio' }, { at: [-12.2, F2, -17.2], yaw: 1.2, t: [5, 9] }, { at: [8, F2, -17.2], yaw: HP, t: [5, 9] }, { at: [-12.2, F1, -17.2], yaw: -0.3, t: [3, 6] }, { at: [16.6, F1, -17.2], yaw: -HP, t: [5, 9] }, { at: [3.4, F1, -18.4], yaw: -0.6, t: [5, 10] }] },
  { id: 'kitchen', kit: 'navy', age: 0.5, opts: { skin: 0xa87850, hair: 0x191412, hairStyle: 5, beard: 1, scale: 1.0, muscle: 1.2 }, pace: 0.62, head: [1.03, 0.99],
    day: [{ at: [-19.6, F0, -22.8], yaw: -1.2, t: [7, 13] }, { at: [-23.8, F0, -18.4], yaw: 2.8, t: [5, 9] }, { at: [-25, F0, -22.6], yaw: 1.1, t: [4, 8], do: 'radio' }, { at: [-16.8, F0, -19.2], yaw: 1.2, t: [5, 9] }, { at: [-10.4, F0, -19.2], yaw: 2.9, t: [4, 8] }, { at: [-22.6, F0, -17.2], yaw: 2.2, t: [3, 5] }, { at: [-13.2, 0.2, -16.4], yaw: 2.2, t: [5, 9] }, { at: [-8.6, 0.2, -23.1], yaw: -0.9, t: [6, 11], do: 'radio' }, { at: [-14.6, 0.2, -23.4], yaw: 1.4, t: [4, 7] }, { at: [-17.4, E, -28.6], yaw: 3.0, t: [4, 8] }] },
];
export const GUARDS = MEN;

// ------------------------------------------------------------------ the detail
export class Security {
  constructor() { this.all = []; this.o = 0; this.last = new V3(); this.nav = null; this.reset(); }
  attach(io) { this.io = { ...this.io, ...io }; this.nav = null; }
  reset() { this.alarm = false; this.radioAt = 0; this.told = null; this.lastT = -99; this.knowTil = -99; this.shot = -1; this.tell = null; this.rec = new Map(); this.age = 0; this.fireAt = 0; this.warned = -99; }
  list() { this.all = []; this.reset(); return MEN.map(w => { const s = w.day[0]; return { role: 'guard', at: [s.at[0], s.at[2], s.yaw], base: s.at[1], female: false, opts: { shoe: 4, speed: 1, female: false, hp: 120, ...w.opts, shirt: KIT[w.kit].cloth, pants: 0xffffff }, dress: (d, f) => this.dress(d, f, w) }; }); }
  get level() { return this.nav ??= new Nav(this.io.world.boxes); }
  dress(d, f, w) {
    const r = d.mg = { w, d, kit: w.kit, R0: d.R, mode: 'patrol', i: 0, t: rnd(0, 4), k: JSON.parse(JSON.stringify(CARRY[w.torch ? 'port' : 'low'])), gz: 0, gp: 0, look: 0, lookT: 0, mag: 30, rel: 0, spot: 0, lost: 9, seeT: 0, aim: 0, crouch: 0, hold: 1, burst: 0, shotT: 0, path: null, unseen: 0, hk: { l: 1, r: 1 }, hg: {}, sup: 0, age: 0, nodT: 0, warnT: -99, see: false };
    d.R = Object.fromEntries(Object.entries(d.R).map(([k, v]) => [k, [...v]]));
    clothe(d, w.kit, r); r.face = w.age ? agedFace(d, w.age) : null; if (r.face) d.headMesh.material.map = r.face; d.headMesh.scale.x *= w.head[0]; d.headMesh.scale.y *= w.head[1];
    const ear = new THREE.Mesh(earpiece(), MAT.ear ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); ear.position.set(...EAR); ear.name = 'ear'; d.headMesh.add(ear); r.ear = ear;
    if (w.torch) { r.torch = new THREE.Group(); const body = new THREE.Mesh(torchGeo(), pmat()), beam = new THREE.Mesh(beamGeo(), beamMat()), pool = new THREE.Mesh(poolGeo(), poolMat()); beam.position.z = 0.08; beam.renderOrder = 7; pool.renderOrder = 5; body.frustumCulled = true; r.torch.add(body, beam); r.beam = beam; r.pool = pool; d.group.add(r.torch, pool); }
    const t = this.io.makeTool('smg', d.root.x, (d.base ?? 0) + 1, d.root.z); this.io.armWith(d, t); d.gunner = false; d.noPickup = true; r.gun = t;
    d.sentry = (dt, H, arms) => this.brain(d, r, dt, H, arms); d.sentry.hold = () => { if (d.weapon && d.alive && d.state === 'stand' && !d.heldBy) this.gunIn(d, r); if (d.group.visible) this.sling(d, r); if (r.torch && d.group.visible) this.light(d, r); }; f.home.yaw = w.day[0].yaw;
    const tick = d.tick; d.tick = (h, me, hot) => this.arms(d, r, h, hot, () => tick.call(d, h, me, hot));
    this.all.push(d);
  }
  put(d, x, z, y, yaw) { const dx = x - d.root.x, dz = z - d.root.z, dy = y - (d.base ?? 0); for (const p of d.all) { p.pos.x += dx; p.pos.z += dz; p.pos.y += dy; p.prev.copy(p.pos); } d.root.x = x; d.root.z = z; d.base = y; if (d.folk) d.folk.baseY = y; if (yaw != null) d.yaw = d.faceYaw = yaw; d.syncOnce = true; }
  // ---------------------------------------------------------------- what they can see and hear
  doorShut(a, b) { for (const q of this.io.doors?.list ?? []) { if (Math.abs(q.a) > 0.45 || q.st.pane || Math.min(a.y, b.y) > q.y + q.h + 0.3 || Math.max(a.y, b.y) < q.y) continue; const ex = q.x + Math.cos(q.base) * q.w, ez = q.z - Math.sin(q.base) * q.w, c = (px, pz) => (ex - q.x) * (pz - q.z) - (ez - q.z) * (px - q.x), e = (px, pz) => (b.x - a.x) * (pz - a.z) - (b.z - a.z) * (px - a.x); if (c(a.x, a.z) * c(b.x, b.z) < 0 && e(q.x, q.z) * e(ex, ez) < 0) return true; } return false; }
  clear(a, b) { return this.level.sees(a, b) && !this.doorShut(a, b); }
  eyes(d, p, cone = 1.35, far = 30) { const e = d.p.head.pos, L = Math.hypot(p.x - e.x, p.z - e.z); if (L > far) return false; if (L > 2.6 && Math.abs(wrap(Math.atan2(p.x - e.x, p.z - e.z) - d.yaw - (d.mg?.gz ?? 0) * 0.6)) > cone) return false; return this.clear(e, p); }
  up(d) { return d.alive && !d.gone && d.state !== 'out' && d.state !== 'dying' && !d.vit?.helpless; }
  // someone's been hurt
  trouble(v, how) {
    const io = this.io; if (io.dead?.()) return; const p = v.p.chest.pos, H = io.headPos(), by = Math.hypot(p.x - H.x, p.z - H.z) < 3.5; let any = false;
    for (const g of this.all) { if (!this.up(g)) continue; const r = g.mg, me = g.p.head.pos, L = Math.hypot(me.x - p.x, me.z - p.z), dy = Math.abs(me.y - p.y), self = g === v, far = this.level.sees(me, p);
      const saw = self || this.eyes(g, p, 1.7, 26) || this.eyes(g, H, 1.5, 20) && by, heard = L + dy * 2 < (how === 'quiet' ? 5 : far ? 16 : 10);
      if (!saw && !heard) continue; any = true; this.provoke(g, saw ? rnd(0.15, 0.45) : rnd(0.6, 1.2), self || by || this.eyes(g, H, 1.7) ? H : p); }
    if (any && !this.alarm && !this.radioAt) this.radioAt = io.now() + rnd(2.4, 3.8);
    // none of the guards noticed, but one of the household did: they'll fetch one, if they're still able to
    if (!any && !this.alarm && !this.tell) { const w = (this.staff?.() ?? []).filter(b => this.up(b) && (b === v || this.eyes(b, p, 1.7, 14) || Math.hypot(b.p.head.pos.x - p.x, b.p.head.pos.z - p.z) < 7 && Math.abs(b.p.head.pos.y - p.y) < 2)); if (w.length) this.tell = { w, p: p.clone(), H: H.clone(), at: io.now() + rnd(7, 11) }; }
  }
  provoke(g, wait, at) {
    const r = g.mg; this.io.sleep(g, false); if (at) { this.last.copy(at); this.lastT = this.io.now(); } if (r.mode === 'fight') return;
    r.mode = 'fight'; r.react = wait + rnd(0.75, 1.2); r.spot = 0; r.first = true; r.plan = null; r.path = null; r.pk = null; r.lost = 0; r.burst = 0; r.shotT = 0; this.nav?.cancel(g); this.io.say?.(g, 'startled', 0.5);
  }
  calm(quiet = false) { for (const g of this.all) { const r = g.mg; if (r.mode !== 'patrol') { r.mode = 'patrol'; r.path = null; r.pk = null; r.plan = null; r.t = 0; r.until = null; g.aggro = false; } } this.alarm = false; this.radioAt = 0; this.tell = null; if (!quiet) this.knowTil = this.io.now() + 90; }
  squelch(p, n = 1) {   // a radio keying up: a breath of static and a blip (no voices: there aren't any recorded)
    const ac = this.io.sfx?.context?.(), out = this.io.sfx?.bus?.(); if (!ac || !out || ac.state !== 'running') return; const H = this.io.headPos(), L = Math.hypot(p.x - H.x, p.y - H.y, p.z - H.z); if (L > 16) return; const v = 0.12 / (1 + L * 0.45) * (this.level.sees(H, p) ? 1 : 0.35), t = ac.currentTime;
    MAT.noise ??= (() => { const b = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    for (let i = 0; i < n; i++) { const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), t0 = t + i * 0.42; s.buffer = MAT.noise; f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 1.2; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.01); g.gain.setValueAtTime(v * 0.6, t0 + 0.13); g.gain.linearRampToValueAtTime(0, t0 + 0.17); s.connect(f).connect(g).connect(out); s.start(t0, 0, 0.2); const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = 1250; q.gain.setValueAtTime(0, t0 + 0.16); q.gain.linearRampToValueAtTime(v * 0.35, t0 + 0.165); q.gain.linearRampToValueAtTime(0, t0 + 0.2); o.connect(q).connect(out); o.start(t0 + 0.15); o.stop(t0 + 0.22); }
  }
  // ---------------------------------------------------------------- getting about
  go(d, r, p, speed, dt) {
    const me = d.p.pelvis.pos, y = d.base ?? 0, L = Math.hypot(p.x - me.x, p.z - me.z);
    if (L < 0.43 && Math.abs(p.y - y) < 0.7) { r.path = null; r.pk = null; return true; }
    const key = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`;
    if (r.pk !== key) { r.pk = key; r.path = null; r.pi = 0; r.best = 1e9; r.stuck = 0; r.tries = 0; this.level.ask(d, { x: me.x, y, z: me.z }, p, w => { if (r.pk !== key) return; r.path = w ?? 'none'; r.pi = 0; r.best = 1e9; }); }
    if (!r.path) return false; if (r.path === 'none') { r.pk = null; r.path = null; return 'lost'; }
    const wp = r.path[r.pi], dd = Math.hypot(wp.x - me.x, wp.z - me.z);
    if (dd < (r.pi < r.path.length - 1 ? 0.45 : 0.42)) { r.best = 1e9; r.stuck = 0; if (++r.pi >= r.path.length) { r.path = null; r.pk = null; return true; } return false; }
    if (dd < r.best - 0.12) { r.best = dd; r.stuck = 0; } else if ((r.stuck += dt * (d.stun > 0.3 ? 0 : 1)) > 1.6) { r.stuck = 0; r.best = 1e9; if (++r.tries > 5) { r.pk = null; r.path = null; return 'lost'; } if (r.tries === 3) { r.pk = null; return false; } r.side = (r.side ?? 1) * -1; r.sideT = 0.7; }
    let gx = wp.x, gz = wp.z; const ux = (wp.x - me.x) / dd, uz = (wp.z - me.z) / dd;
    if ((r.sideT = (r.sideT ?? 0) - dt) > 0) { const s = r.side; gx = me.x + ux * 0.35 - uz * s; gz = me.z + uz * 0.35 + ux * s; if (this.level.floor(gx, gz, y) == null) r.side *= -1; }
    else if (dd > 0.6) for (const o of this.io.dummies) {   // someone in the way: keep to your own side of them
      if (o === d || o.gone || Math.abs((o.base ?? 0) - y) > 1) continue; const ox = o.p.pelvis.pos.x - me.x, oz = o.p.pelvis.pos.z - me.z, a = ox * ux + oz * uz; if (a < 0.05 || a > 1.5) continue; const c = -ox * uz + oz * ux; if (Math.abs(c) > 0.55) continue;
      const s = Math.abs(c) < 0.12 ? -1 : -Math.sign(c), q = (0.62 - Math.abs(c)) * 1.5; let X = me.x + ux - uz * -s * -q, Z = me.z + uz + ux * -s * -q; if (this.level.floor(X, Z, y) == null) { X = me.x + ux + uz * -s * q; Z = me.z + uz - ux * -s * q; if (this.level.floor(X, Z, y) == null) continue; } gx = X; gz = Z; break; }
    if (!(r.sideT > 0)) { const q = this.leaf(me, wp, y); if (q) { const L = Math.max(0.05, Math.hypot(q.x - me.x, q.z - me.z)), k = Math.max(1, 0.9 / L); gx = me.x + (q.x - me.x) * k; gz = me.z + (q.z - me.z) * k; } }   // (on past the end of it: a goal at your feet is a stop)
    d.goal = { x: gx, z: gz }; d.goalSpeed = speed; r.walk = true; return false;
  }
  // a door standing wide open across the way, as far round as it goes: walk round the end of it
  leaf(a, b, y) {
    for (const q of this.io.doors?.list ?? []) {
      const hx = q.x - a.x, hz = q.z - a.z; if (hx * hx + hz * hz > 2.9 || Math.abs(q.y - y) > 0.8 || Math.abs(q.a) < 0.6 || q.a > q.lo + 0.15 && q.a < q.hi - 0.15) continue;
      const ux = Math.cos(q.base + q.a), uz = -Math.sin(q.base + q.a), w = q.w + 0.22, dx = b.x - a.x, dz = b.z - a.z, D = dx * uz - dz * ux; if (Math.abs(D) < 1e-4) continue;
      const t = (hx * uz - hz * ux) / D, s = (hx * dz - hz * dx) / D; if (t < 0 || t > 1 || s < 0 || s > w) continue;
      const g = { x: q.x + ux * (w + 0.14), z: q.z + uz * (w + 0.14) }; if (this.level.floor(g.x, g.z, y) != null) return g;
    }
    return null;
  }
  // well away from you and out of sight: the round goes on, but nothing's acted out. They slide along the same way they'd have walked
  ghost(d, r, dt) {
    const s = r.w.day[r.i], p = { x: s.at[0], y: s.at[1], z: s.at[2] }, q = d.root; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.35 && Math.abs(p.y - d.base) < 0.8) { r.path = null; r.pk = null; if (d.yaw !== s.yaw) this.put(d, q.x, q.z, d.base, s.yaw); if ((r.t += dt) > (r.until ??= rnd(...s.t))) this.next(r); return; }
    const key = 'g' + r.i; if (r.pk !== key) { r.pk = key; r.path = null; r.pi = 0; this.level.ask(d, { x: q.x, y: d.base, z: q.z }, p, w => { if (r.pk === key) { r.path = w ?? 'none'; r.pi = 0; } }); } if (!r.path) return; if (r.path === 'none') { r.pk = null; r.path = null; this.next(r); return; }
    if ((r.gh = (r.gh ?? 0) + dt) < 0.2) return; let m = r.gh * r.w.pace * 1.25, x = q.x, z = q.z, y = d.base; r.gh = 0; while (m > 0 && r.pi < r.path.length) { const w = r.path[r.pi], L = Math.hypot(w.x - x, w.z - z); if (L <= m) { x = w.x; z = w.z; y = w.y; m -= L; r.pi++; } else { x += (w.x - x) / L * m; z += (w.z - z) / L * m; y = this.level.floor(x, z, y) ?? y; d.yaw = Math.atan2(w.x - x, w.z - z); m = 0; } } this.put(d, x, z, y, d.yaw); if (r.pi >= r.path.length) { this.put(d, p.x, p.z, y, d.yaw); }
  }
  next(r) { r.i = (r.i + 1) % r.w.day.length; r.t = 0; r.until = null; r.path = null; r.pk = null; r.told = false; }
  // ---------------------------------------------------------------- what each one's thinking (main.js folkTick, every frame he's on his feet)
  brain(d, r, dt, H, arms) {
    const f = d.folk, io = this.io, now = io.now(), me = d.p.pelvis.pos, dx = H.x - me.x, dz = H.z - me.z, dist = Math.hypot(dx, dz), toYou = Math.atan2(dx, dz);
    f.fear = 0; f.aimT = 0; f.annoyT = 0; f.state = 'calm'; d.goal = null; d.goalSpeed = 1; d.hold = true; d.pose = null; d.seated = false; d.cbMove = null; r.walk = false; r.eye = null; r.age += dt; r.want = null; r.low = false;
    if (d.asleep) { this.ghost(d, r, dt); return; }
    d.aggro = r.mode === 'fight'; const level = Math.abs(H.y - 1.6 - (d.base ?? 0)) < 2.6;
    if (r.mode === 'fight') { this.fight(d, r, dt, H, dist, toYou, now); return; }
    if (!d.weapon && r.gun) { if (!this.rearm(d, r, dt)) r.gun = null; else return; }
    // looking out
    if ((r.seeT -= dt) <= 0) { r.seeT = rnd(0.15, 0.25); r.see = dist < (this.alarm ? 34 : 16) && this.eyes(d, H); }
    const armed = arms?.some(a => a.t), wary = now < this.knowTil || this.alarm;
    if (r.see && wary) { if ((r.knowT = (r.knowT ?? 0) + dt) > (this.alarm ? 0.25 : 1.3 + dist * 0.05)) { r.knowT = 0; this.provoke(d, 0.2, H); if (!this.alarm && !this.radioAt) this.radioAt = now + rnd(2.4, 3.6); return; } r.eye = 'you'; } else r.knowT = Math.max(0, (r.knowT ?? 0) - dt);
    if ((r.scanT = (r.scanT ?? rnd(0, 0.5)) - dt) <= 0) { r.scanT = 0.5; const b = this.body(d); if (b) { b.known = true; const p = b.d.p.chest.pos; if (r.see && dist < 13) this.provoke(d, 0.4, H); else { r.mode = 'search'; r.center = { x: p.x, y: b.d.base ?? p.y, z: p.z }; r.srT = rnd(22, 30); r.to = null; this.last.copy(p); this.lastT = now; } if (!this.alarm && !this.radioAt) this.radioAt = now + rnd(2, 3.2); return; } }
    if (r.mode === 'search') { this.search(d, r, dt, now); return; }
    if (r.mode === 'check') {   // a shot: go and see
      r.want = 'ready'; if (r.see && level) { r.eye = 'you'; d.faceYaw = toYou; r.chT = (r.chT ?? 0) + dt; if (r.chT > 5) { r.mode = 'patrol'; r.pk = null; r.chT = 0; } return; }
      const g = this.go(d, r, r.target, 1.15, dt); if (g) { r.chT = (r.chT ?? 0) + dt; if (r.chT > 5) { r.mode = 'patrol'; r.pk = null; r.chT = 0; } } return;
    }
    // a weapon in your hand: a hard look, the muzzle comes up a little
    if (armed && r.see && level && dist < 9) { if (now - r.warnT > 16) { r.warnT = now; r.warnFor = rnd(4, 6); } }
    if (now - r.warnT < (r.warnFor ?? 0) && r.see) { r.want = 'ready'; r.eye = 'you'; d.faceYaw = toYou; return; }
    if (r.see && dist < 3.4) r.eye = 'you';
    // the round
    const s = r.w.day[r.i], g = this.go(d, r, { x: s.at[0], y: s.at[1], z: s.at[2] }, r.w.pace, dt);
    if (g === 'lost') { this.next(r); return; }
    if (g !== true) { const o = this.all.find(q => q !== d && !q.asleep && q.mg.mode === 'patrol' && Math.hypot(q.p.pelvis.pos.x - me.x, q.p.pelvis.pos.z - me.z) < 2.2 && Math.abs((q.base ?? 0) - (d.base ?? 0)) < 1); if (o && now - r.nodT > 25) { r.nodT = now; r.nod = 0.9; r.eyeAt = o; r.eyeT = 1.4; } return; }
    d.faceYaw = s.yaw + (r.turn ?? 0); r.t += dt; if ((r.turnT = (r.turnT ?? 2) - dt) < 0) { r.turnT = rnd(3, 6); r.turn = rnd(-0.5, 0.5); }
    if (s.do === 'radio' && r.t > 2 && r.t < 5.2) { r.want = 'radio'; if (!r.told) { r.told = true; this.squelch(d.p.head.pos, 1); } }
    if (r.t > (r.until ??= rnd(...s.t))) this.next(r);
  }
  body(d) { for (const [b, q] of this.rec) if (q.bad && !q.known && b !== d && Math.hypot(b.p.chest.pos.x - d.p.head.pos.x, b.p.chest.pos.z - d.p.head.pos.z) < 12 && this.eyes(d, _v.copy(b.p.chest.pos).setY(b.p.chest.pos.y + 0.15), 1.4, 12)) { q.d = b; return q; } return null; }
  // his gun's on the floor: get it back if he can
  rearm(d, r, dt) { const t = r.gun; if (r.dropT2 > 0) { r.dropT2 -= dt; return true; } if (t.held || t.npc || t.holster || t.npcHol || !this.io.tools.includes(t)) return false; const p = t.a.pos, me = d.p.pelvis.pos, L = Math.hypot(p.x - me.x, p.z - me.z); if (L > 9 || Math.abs(p.y - (d.base ?? 0)) > 1.2) return false; if (d.bone.rForearm.severed || d.bone.rUpperArm.severed || d.bone.rForearm.broken) return false;
    if (L < 0.62) { if ((r.bend = (r.bend ?? 0) + dt) > 0.5) { r.bend = 0; this.io.armWith(d, t); d.gunner = false; r.pk = null; } d.pose = 'crouch'; return true; } const g = this.go(d, r, { x: p.x, y: d.base ?? 0, z: p.z }, 1.7, dt); if (g === 'lost') return false; if (g === true) { d.goal = { x: p.x, z: p.z }; d.goalSpeed = 0.8; } return true; }
  // ---------------------------------------------------------------- the fight
  fight(d, r, dt, H, dist, toYou, now) {
    const io = this.io, me = d.p.pelvis.pos, y = d.base ?? 0, L = this.last;
    if ((r.seeT -= dt) <= 0) { r.seeT = rnd(0.12, 0.2); r.see = dist < 42 && this.eyes(d, H, r.spot > 0.2 ? 2.2 : 1.6, 42); }
    if (r.see) { L.copy(H); this.lastT = now; r.lost = 0; } else { r.lost += dt; if (r.lost > 1.4) r.spot = Math.min(r.spot, 0.35); if (r.lost > 3) r.spot = 0; }
    (d.aimAt ??= new V3()).set(L.x, L.y - 0.28, L.z); const toL = Math.atan2(L.x - me.x, L.z - me.z); r.eye = r.see ? 'you' : null; d.hold = false; d.cbMove = STILL;
    r.sup = Math.max(0, r.sup - dt * 0.45); if (d.hurtT > 0 && !r.hs) { r.hs = true; r.sup = Math.min(1.4, r.sup + 0.6); if (r.plan === 'stand') r.plan = null; } else if (!(d.hurtT > 0)) r.hs = false;
    // the moment it takes: see you, turn, bring it up
    if (r.react > 0) { r.react -= dt; r.want = r.react < 0.7 ? 'aim' : 'ready'; if (r.react <= 0) io.say?.(d, 'attack', 0.8); return; }
    if (!d.weapon) { this.disarmed(d, r, dt, H, dist, toYou, now); return; }
    if (r.see) r.spot += dt;
    const reloading = r.rel > 0; if (reloading) { r.rel -= dt; if (r.rel <= 0) { r.mag = 30; r.rel = 0; } }
    // nobody's seen you for a while: whoever's nearest goes to look, then they search
    if (!r.see && r.lost > 1.1 && r.plan !== 'cover') {
      if (r.lost > 9 && now - this.lastT > 7 || Math.hypot(L.x - me.x, L.z - me.z) < 1.6 && Math.abs(L.y - 1.6 - y) < 1.5) { r.mode = 'search'; r.center = { x: L.x, y: L.y - 1.6, z: L.z }; r.srT = rnd(24, 34); r.to = null; r.pk = null; d.aggro = false; return; }
      r.want = 'ready'; r.plan = null; const g = this.go(d, r, { x: L.x, y: L.y - 1.6, z: L.z }, 1.75, dt); if (g === 'lost') r.lost = 99; return;
    }
    if (r.see && r.pk && r.plan !== 'cover') { r.pk = null; r.path = null; this.level.cancel(d); }
    r.pt = (r.pt ?? 0) - dt;
    if (!r.plan || r.plan === 'stand' && r.pt <= 0) this.choose(d, r, H, dist);
    r.want = 'aim'; let moving = false;
    if (dist < 2.1 && r.see) { const ux = -Math.sin(toYou), uz = -Math.cos(toYou); if (this.level.floor(me.x + ux * 0.8, me.z + uz * 0.8, y) != null) { d.cbMove = { x: ux * 1.25, z: uz * 1.25 }; moving = true; } }
    else if (r.plan === 'cover') moving = this.cover(d, r, dt, H, dist, now);
    else if (r.plan === 'close') {   // moving up on you, gun up
      const g = r.see && dist < 7 ? true : this.go(d, r, { x: L.x, y: L.y - 1.6, z: L.z }, 1, dt); if (g) { r.plan = null; r.pk = null; } else { this.walkFacing(d, r, 1.35); moving = true; if (r.pt <= 0) { r.plan = null; r.pk = null; } }
    } else if (r.plan === 'step') { const s = r.sd; if (r.pt <= 0 || this.level.floor(me.x + Math.cos(toYou) * s * 0.6, me.z - Math.sin(toYou) * s * 0.6, y) == null) r.plan = null; else { d.cbMove = { x: Math.cos(toYou) * s * 1.1, z: -Math.sin(toYou) * s * 1.1 }; moving = true; } }
    if (this.room(d, r, toYou, y, dt)) moving = false;
    if (r.rel > 0) { r.want = 'reload'; return; }
    this.shoot(d, r, dt, H, dist, toYou, moving, now);
  }
  // not on top of each other: the one behind stops short of his colleague's back with the gun lowered, and steps out to the side if he's stuck there
  room(d, r, toYou, y, dt) {
    const me = d.p.pelvis.pos, fx = Math.sin(toYou), fz = Math.cos(toYou); let ahead = false, px = 0, pz = 0;
    for (const q of this.all) {
      if (q === d || !q.alive || Math.abs((q.base ?? 0) - y) > 0.9) continue; const p = q.p.pelvis.pos, x = p.x - me.x, z = p.z - me.z, l = Math.hypot(x, z); if (l > 1.15) continue;
      const a = x * fx + z * fz, side = Math.abs(x * fz - z * fx); if (a > 0.25 && side < 0.45) ahead = true; if (l < 0.75) { const k = (0.75 - l) * (a > 0.1 ? 2.4 : 1.2) / (l || 1); px -= x * k; pz -= z * k; }
    }
    const l = Math.hypot(px, pz); if (l > 0.02) { const s = Math.min(1, 1 / l), X = px * s, Z = pz * s, n = Math.hypot(X, Z); if (this.level.floor(me.x + X / n * 0.45, me.z + Z / n * 0.45, y) != null) { const m = ahead ? STILL : d.cbMove ?? STILL; d.cbMove = { x: m.x + X, z: m.z + Z }; } else if (ahead) d.cbMove = STILL; } else if (ahead && r.plan !== 'step' && r.plan !== 'cover') d.cbMove = STILL;
    if (!ahead) { r.jam = 0; return false; }
    if (!(r.rel > 0)) r.want = 'ready'; if ((r.jam = (r.jam ?? 0) + dt) > 0.9 && r.see && r.plan !== 'cover') { r.jam = 0; r.plan = 'step'; r.sd = Math.random() < 0.5 ? -1 : 1; r.pt = 0.8; } return true;
  }
  walkFacing(d, r, sp) { const g = d.goal; if (!g) return; const me = d.p.pelvis.pos, x = g.x - me.x, z = g.z - me.z, l = Math.hypot(x, z) || 1; d.goal = null; d.cbMove = { x: x / l * sp, z: z / l * sp }; }
  choose(d, r, H, dist) {
    r.cv = null; r.pk = null; const hurt = d.vit.blood < 0.65 || d.vit.level > 0.35, q = Math.random(), shooting = this.all.filter(g => g !== d && g.mg.mode === 'fight' && g.mg.plan === 'stand' && this.up(g)).length;
    if (r.mag <= 0 || r.sup > 0.4 || hurt || q < 0.5 || shooting >= 2) { const c = this.findCover(d, r, H); if (c) { r.cv = c; r.plan = 'cover'; r.ph = 'to'; r.pt = 9; r.cyc = 0; return; } }
    if (r.mag <= 0) { if (!(r.rel > 0)) r.rel = 2.3; r.plan = 'step'; r.sd = Math.random() < 0.5 ? -1 : 1; r.pt = 1.1; return; }
    if (dist > 24 || dist > 8 && q > 0.4) { r.plan = 'close'; r.pt = rnd(2, 4); return; }
    if (q > 0.72) { r.plan = 'step'; r.sd = Math.random() < 0.5 ? -1 : 1; r.pt = rnd(0.7, 1.4); return; }
    r.plan = 'stand'; r.pt = rnd(2.2, 4.2);
  }
  // somewhere near with something solid between you and them, and a place to lean or stand up from
  findCover(d, r, H) {
    const N = this.level, me = d.p.pelvis.pos, y = d.base ?? 0, at = { x: me.x, y, z: me.z }; let best = null, bs = 1e9;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, l = 0.6 + Math.random() * 5.5, q = N.at(N.I(me.x + Math.sin(a) * l), N.I(me.z + Math.cos(a) * l), y, 0.6); if (q < 0) continue; const p = N.pos(q), dp = Math.hypot(p.x - H.x, p.z - H.z); if (dp < 3 || dp > 26) continue;
      if (this.all.some(g => g !== d && g.mg.cv && Math.hypot(g.mg.cv.x - p.x, g.mg.cv.z - p.z) < 1)) continue; const hi = N.sees(_v.set(p.x, p.y + 1.5, p.z), H), lo = N.sees(_v.set(p.x, p.y + 0.85, p.z), H); if (lo) continue; if (!N.straight(at, p)) continue;
      let pk = null; if (hi) pk = p; else { const ux = (H.x - p.x) / dp, uz = (H.z - p.z) / dp; for (const k of [0.6, -0.6, 0.95, -0.95]) { const X = p.x + uz * k, Z = p.z - ux * k; if (N.floor(X, Z, p.y) != null && N.sees(_v.set(X, p.y + 1.5, Z), H)) { pk = { x: X, y: p.y, z: Z }; break; } } } if (!pk) continue;
      const sc = l + Math.abs(dp - 8) * 0.25; if (sc < bs) { bs = sc; best = { x: p.x, y: p.y, z: p.z, low: hi, pk }; }
    }
    return best;
  }
  cover(d, r, dt, H, dist, now) {
    const c = r.cv, me = d.p.pelvis.pos, to = (p, sp) => { const x = p.x - me.x, z = p.z - me.z, l = Math.hypot(x, z); if (l < 0.14) return false; const s = Math.min(sp, l * 4.5); d.cbMove = { x: x / l * s, z: z / l * s }; return l > 0.3; }; if (!c) { r.plan = null; return false; }
    if (r.ph === 'to') { const m = to(c, 2.1); if (!m) { r.ph = 'hide'; r.hT = r.mag <= 4 ? 0 : rnd(0.5, 1.3); } else if (r.pt <= 0) r.plan = null; return m; }
    if (r.ph === 'hide') {
      to(c, 1.5); r.low = c.low; r.want = 'ready'; if (r.mag <= 4 && !(r.rel > 0)) r.rel = 2.2;
      if (r.rel > 0) return false; if ((r.hT -= dt) <= 0) { r.ph = 'peek'; r.hT = rnd(1.6, 3); r.spot = Math.min(r.spot, 0.3); } if ((r.ck = (r.ck ?? 0) - dt) <= 0) { r.ck = 0.5; if (this.level.sees(_v.set(c.x, c.y + (c.low ? 0.85 : 1.5), c.z), H)) r.plan = null; } return false;
    }
    const m = to(c.pk, 1.4); r.hT -= dt; if (r.hT <= 0 || r.mag <= 0 || r.sup > 1) { r.ph = 'hide'; r.hT = rnd(0.7, 1.7); if (++r.cyc > 2 + Math.random() * 2 || !r.see && r.lost > 2) { r.plan = null; if (!r.see) r.lost = Math.max(r.lost, 1.2); } } return m;
  }
  shoot(d, r, dt, H, dist, toYou, moving, now) {
    r.shotT -= dt; const io = this.io, t = d.weapon; if (r.low || !r.see || dist > 27 || io.dead?.()) { r.burst = 0; return; }
    if (r.mag <= 0) { r.burst = 0; if (r.plan !== 'cover') this.choose(d, r, H, dist); return; }
    const cam = io.camera.getWorldDirection(_w), g = t.mesh.position, on = (g.x - H.x) * cam.x + (g.z - H.z) * cam.z > 0.5 * Math.hypot(g.x - H.x, g.z - H.z);   // are you looking his way?
    if (r.spot < (on ? 0.35 : 0.9) || r.aim < 0.8 || (r.off > 0.07 && r.set < 0.7) || Math.abs(wrap(toYou - d.yaw)) > 0.4 || r.shotT > 0) return;
    if (r.burst <= 0) {
      if (now < this.fireAt || this.all.filter(q => q !== d && q.mg.burst > 0).length >= 2) return;
      for (const o of io.dummies) { if (o === d || o.gone) continue; for (const k of ['chest', 'head', 'pelvis']) { const p = o.p[k].pos; _s.subVectors(H, g); const len = _s.length(); _s.divideScalar(len); _v.subVectors(p, g); const a = _v.dot(_s); if (a < 0.2 || a > len) continue; if (_v.addScaledVector(_s, -a).length() < 0.42) { if (r.plan === 'stand') { r.plan = 'step'; r.sd = Math.random() < 0.5 ? -1 : 1; r.pt = 0.8; } r.shotT = 0.3; return; } } }   // not through one of his own
      r.burst = 2 + Math.floor(Math.random() * 4); this.fireAt = now + 0.35;
    }
    let acc = clamp(0.5 - 0.022 * dist, 0.1, 0.42); if (moving) acc *= 0.5; if (r.first) acc *= 0.3; if (!on) acc *= 0.35; acc *= (1 - 0.5 * Math.min(1, r.sup)) * (1 - 0.5 * Math.min(1, d.vit.level)); if (this.speed > 1.3) acc *= 0.65;
    if (r.first && !on) acc = 0; io.npcShoot(d, t, H, acc); r.mag--; r.shotT = 0.085; d.kick = 1; r.kick = 1;
    if (--r.burst <= 0) { r.first = false; r.shotT = rnd(0.8, 1.7) + (on ? 0 : 0.5); }
  }
  // his gun's gone: go back for it, or keep out of your way
  disarmed(d, r, dt, H, dist, toYou, now) {
    if (r.gun && this.rearm(d, r, dt)) { d.aggro = false; d.cbMove = null; d.hold = true; return; } r.gun = null; d.aggro = false; d.cbMove = null; d.hold = true;
    if (dist < 5 && r.see) { d.pose = 'handsUp'; d.faceYaw = toYou; return; }
    if (!r.run) { const N = this.level, me = d.p.pelvis.pos; let b = null, bs = 0; for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, l = rnd(6, 14), q = N.at(N.I(me.x + Math.sin(a) * l), N.I(me.z + Math.cos(a) * l), d.base ?? 0, 0.6); if (q < 0) continue; const p = N.pos(q), s = Math.hypot(p.x - H.x, p.z - H.z) - l * 0.3; if (s > bs) { bs = s; b = p; } } r.run = b ?? { x: me.x, y: d.base, z: me.z }; }
    const g = this.go(d, r, r.run, 1.9, dt); if (g) { d.pose = 'cower'; d.faceYaw = toYou + PI; if ((r.cow = (r.cow ?? 0) + dt) > 10) { r.cow = 0; r.run = null; } }
  }
  // round the place they lost you, corner by corner, then home
  search(d, r, dt, now) {
    r.want = 'ready'; r.srT -= dt; if (r.srT <= 0) { r.mode = 'patrol'; r.pk = null; r.path = null; r.t = 0; this.squelch(d.p.head.pos, 1); if (!this.all.some(g => /fight|search/.test(g.mg.mode) && this.up(g))) { this.alarm = false; this.knowTil = now + 90; for (const q of this.rec.values()) if (q.bad) q.known = true; } return; }
    if (!r.to) { const N = this.level, c = r.center; let b = null; for (let i = 0; i < 14 && !b; i++) { const a = Math.random() * TAU, l = i < 1 && !r.been ? 0 : rnd(2.5, 9), q = N.near(c.x + Math.sin(a) * l, c.y, c.z + Math.cos(a) * l, 1); if (q >= 0) { const p = N.pos(q); if (!this.all.some(g => g !== d && g.mg.to && Math.hypot(g.mg.to.x - p.x, g.mg.to.z - p.z) < 2)) b = p; } } r.been = true; r.to = b ?? r.center; r.lookFor = rnd(1.4, 3); r.pk = null; }
    const g = this.go(d, r, r.to, 1.0, dt); if (g === 'lost') { r.to = null; return; } if (g === true) { r.lookFor -= dt; d.faceYaw = d.yaw + Math.sin(now * 1.1 + r.i) * 0.9; if (r.lookFor <= 0) r.to = null; else r.to = { ...d.p.pelvis.pos, x: d.p.pelvis.pos.x, y: d.base ?? 0, z: d.p.pelvis.pos.z }; }
  }
  // ---------------------------------------------------------------- every frame, after the bodies are drawn up
  watch(dt, H, now) {   // who's been hurt since last time
    this.age += dt; const list = [...this.all, ...(this.staff?.() ?? [])];
    for (const b of list) { let q = this.rec.get(b); if (!q) this.rec.set(b, q = { alive: b.alive, n: 0, held: 0, bad: false, down: false }); if (this.age < 1.2) { if (b.mg) b.folk.struck = false; q.struck = !!b.folk?.struck; q.alive = b.alive; continue; }
      const struck = !!b.folk?.struck; let how = null; if (struck && !q.struck) how = 'hit'; if (q.alive && !b.alive) how = how ?? (q.struck || q.bad ? 'hit' : 'quiet'); q.held = b.heldBy ? q.held + dt : 0; if (q.held > 1.5 && !q.grab) { q.grab = true; how ??= 'hit'; } if (!b.heldBy) q.grab = false;
      q.struck = struck; q.alive = b.alive; q.bad = !b.alive || b.state === 'out' || b.state === 'crawl' && b.vit?.level > 0.4; if (b.mg && struck) { b.folk.struck = false; q.struck = false; } if (how && (!q.evT || now - q.evT > 0.8)) { q.evT = now; this.trouble(b, how); } }
    const T = this.tell; if (T && now > T.at) { this.tell = null; const by = T.w.find(b => this.up(b) && b.state === 'stand' && !b.heldBy); let g = null, bl = 1e9; if (by && !this.alarm) for (const q of this.all) { if (!this.up(q) || q.mg.mode !== 'patrol') continue; const c = q.p.chest.pos, L = Math.hypot(c.x - T.p.x, c.z - T.p.z) + Math.abs(c.y - T.p.y) * 3; if (L < bl) { bl = L; g = q; } } if (g) { this.io.sleep(g, false); const r = g.mg; r.mode = 'search'; r.center = { x: T.H.x, y: T.H.y - 1.6, z: T.H.z }; r.srT = 40; r.to = null; r.been = false; r.pk = null; this.last.copy(T.H); this.lastT = now; this.radioAt = now + rnd(2, 3.5); } }
    const S = this.io.shots?.(); if (S && S.t !== this.shot) { const first = this.shot < 0; this.shot = S.t; if (S.t > 0 && !first && this.age > 1) for (const g of this.all) { if (!this.up(g)) continue; const r = g.mg, p = S.o, e = g.p.head.pos, L = Math.hypot(e.x - p.x, e.z - p.z) + Math.abs(e.y - p.y) * 2;
      if (r.mode === 'fight') { _v.subVectors(e, S.o); const a = _v.dot(S.d); if (a > 0 && _v.addScaledVector(S.d, -a).length() < 1.4) r.sup = Math.min(1.4, r.sup + 0.5); } else if (r.mode === 'patrol' && L < (e.y < 6 && p.y < 6 ? 34 : 24)) { this.io.sleep(g, false); r.mode = 'check'; r.chT = 0; r.pk = null; r.target = { x: p.x, y: p.y - 1.5, z: p.z }; } } }
    if (this.radioAt && now > this.radioAt) { this.radioAt = 0; const who = this.all.filter(g => /fight|search/.test(g.mg.mode) && this.up(g)); if (who.length) { this.alarm = true; this.squelch(who[0].p.head.pos, 2); let i = 0; for (const g of this.all) if (this.up(g)) { if (g !== who[0]) this.squelch(g.p.head.pos, 1); if (g.mg.mode !== 'fight' && g.mg.mode !== 'search') this.provoke(g, 0.6 + 0.5 * i++, null); } } }
  }
  frame(dt) {
    const io = this.io; if (!io?.dummies || !this.all.length) return; dt = clamp(dt, 0, 0.1); const H = io.headPos(), now = io.now(); this.all = this.all.filter(d => !d.gone && io.dummies.includes(d)); if (!this.all.length) return;
    this.hp ??= H.clone(); this.speed = (this.speed ?? 0) + (Math.hypot(H.x - this.hp.x, H.z - this.hp.z) / Math.max(dt, 0.004) - (this.speed ?? 0)) * Math.min(1, dt * 4); this.hp.copy(H);
    this.level.tick(this.alarm ? 2200 : 1200); this.watch(dt, H, now); if (io.dead?.()) { if (!this.wasDead) { this.wasDead = true; this.calm(); } } else this.wasDead = false;
    // one of them checked a frame: is he in sight? (not drawn when he isn't; put to sleep if he's calm as well)
    const c = this.all[this.o = (this.o + 1) % this.all.length]; { const r = c.mg, p = c.p.pelvis.pos, L = Math.hypot(p.x - H.x, p.z - H.z), dy = Math.abs(H.y - 1.6 - (c.base ?? 0)); r.vis = L < 2.5 && dy < 3 || L < 55 && (this.clear(H, c.p.head.pos) || this.clear(H, p) || this.clear(H, c.p.lHand.pos)); r.near = L + dy * 2; }
    for (const d of this.all) {
      const r = d.mg; r.unseen = r.vis ? 0 : r.unseen + dt; const up = d.alive && d.state === 'stand' && !d.heldBy && !(d.fireT > 0);
      if (d.asleep) { if (r.vis || r.near < 5 || r.mode !== 'patrol') io.sleep(d, false); } else if (up && r.mode === 'patrol' && r.unseen > 1.5 && r.near > 7 && r.age > 1) io.sleep(d, true);
      d.group.visible = r.vis || !d.alive || !up; if (d.weapon) d.weapon.mesh.visible = d.group.visible;
      // hit in the gun arm, or hit hard: it goes out of his hands (with whatever was left in it)
      const arm = (d.bone.rForearm?.hp ?? 0) + (d.bone.rUpperArm?.hp ?? 0), shotArm = r.armHp != null && arm < r.armHp - 0.4, hard = r.hp0 != null && d.hp < r.hp0 - 28 && Math.random() < 0.5; r.armHp = arm; r.hp0 = d.hp;
      if (d.weapon && (shotArm || hard || !d.alive || d.state !== 'stand' && ((r.fallT = (r.fallT ?? 0) + dt) > 0.12))) { const t = d.weapon; io.dropWeapon(d); t.ammo = Math.max(1, r.mag); r.rel = 0; r.dropT2 = rnd(0.9, 1.7); if (shotArm && Math.random() < 0.6) r.gun = null; t.b.prev.x -= rnd(-0.02, 0.02); t.a.prev.y -= 0.01; } if (d.state === 'stand') r.fallT = 0;
      if (!d.group.visible || d.asleep && !r.vis) continue;
      if (r.face && d.expr === 'neutral0' && d.headMesh.material.map !== r.face) d.headMesh.material.map = r.face;
      this.shape(d, r, up, dt); this.free(d, r, up, dt); this.brace(d, r, up, dt); this.hands(d, r, up, dt); if (r.torch && !d.weapon) this.light(d, r);
      if (up && !d.headGone && !d.bone.head.severed && !d.neckSnapped && !d.throatCut && !d.split) this.gaze(d, r, H, dt);
      if (r.skirt && Math.hypot(d.p.pelvis.pos.x - H.x, d.p.pelvis.pos.z - H.z) < 22) this.drape(d, r, dt);
    }
  }
  // a body that's after you throws both arms straight out in front of it. His are on a gun: they sit that out, and are pulled to the carry instead
  arms(d, r, h, hot, go) {
    const own = hot && d.weapon && d.alive && d.state === 'stand' && !d.heldBy && !d.pose && r.hold >= 0.8 && d.rise >= 0.55 && !d.clutch && !d.panic && !d.bleedOut && !((d.stg?.a ?? 0) > 0.02) && !d.p.rSh.detached, held = [];
    if (own) for (const n of ARM) { const p = d.p[n]; if (p && !p.detached && !p.pinned && !p.limp && !(r.fr?.[n[0]] >= 0)) { p.limp = MINE; held.push(n); } }
    try { go(); } finally { for (const n of held) if (d.p[n].limp === MINE) d.p[n].limp = false; }
    if (!held.length || !d.alive || d.state !== 'stand' || d.heldBy) return;
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw), k = d.s ?? 1, S = d.p.rSh.pos, B = d.R.rSh, v = d.vit, K = 0.2 * d.rise * (1 - Math.min(0.92, d.stun)) * Math.max(0.3, v?.strength ?? 1);
    for (const n of held) {
      const p = d.p[n], T = d.R[n]; if (p.limp || p.detached || p.pinned) continue; let x = (T[0] - B[0]) * k, y = (T[1] - B[1]) * k, z = (T[2] - B[2]) * k; const bad = Math.min(1, (v?.arm?.(n[0]) ?? 0) * 1.4), hd = n.endsWith('Hand');
      if (bad > 0.2) { const m = n[0] === 'l' ? -1 : 1; x += (m * (hd ? 0.05 : 0.25) - B[0] - x) * bad; y += ((hd ? 1.1 : 1.14) - B[1] - y) * bad; z += ((hd ? 0.24 : 0.05) - B[2] - z) * bad; }   // (a bad arm's held in against him)
      const ex = (S.x + x * c + z * s - p.pos.x) * K, ey = (S.y + y - p.pos.y) * K, ez = (S.z - x * s + z * c - p.pos.z) * K; p.pos.x += ex; p.pos.y += ey; p.pos.z += ez; p.prev.x += ex * 0.75; p.prev.y += ey * 0.75; p.prev.z += ez * 0.75; p.prev.lerp(p.pos, 0.06 * d.rise);
    }
  }
  // a man holding a gun holds it up: his arms are brought to where the carry wants them, measured from the shoulder the stock sits in
  brace(d, r, up, dt) {
    r.off = 0; if (!up || !d.weapon || d.pose || r.hold < 0.8 || !d.p.rSh || d.p.rSh.detached) { r.set = 0; return; }
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw), k = d.s ?? 1, S = d.p.rSh.pos, B = d.R.rSh, o = d.p.pelvis.pos, ok = 1 - Math.min(1, d.stun ?? 0); r.set = r.aim >= 0.8 ? (r.set ?? 0) + dt : 0;
    for (const n of ['rElbow', 'lElbow', 'rHand', 'lHand', 'head']) {
      const p = d.p[n], T = d.R[n], hd2 = n === 'head', side = n[0]; if (!p || !T || p.detached || p.pinned || p.limp || d.clutch?.hand === n) continue;
      let w = hd2 ? r.aim * 0.6 : (0.4 + 0.6 * r.aim) * (1 - Math.min(1, d.vit?.arm?.(side) ?? 0)); if (hd2 && (d.headGone || d.neckSnapped || d.throatCut || d.split)) continue; if (!hd2 && r.fr?.[side] >= 0) continue;
      const lx = (T[0] - B[0]) * k, ly = (T[1] - B[1]) * k, lz = (T[2] - B[2]) * k; _v.set(S.x + lx * c + lz * s - p.pos.x, S.y + ly - p.pos.y, S.z - lx * s + lz * c - p.pos.z); const off = _v.length(); if (n === 'rHand') r.off = off;
      if (n === 'rHand' || hd2) { const a = (r.lift ??= {})[n] ??= new V3(); if (off < 0.2) a.addScaledVector(_v, Math.min(1, dt * 6)).clampLength(0, 0.07); a.multiplyScalar(1 - Math.min(1, dt * 0.5)); _v.add(a); }   // (what his arm and neck sag by, made up for)
      if (!hd2 && (p.pos.x - o.x) * s + (p.pos.z - o.z) * c < 0.03 && off > 0.2) continue;   // (behind him: free() brings it round)
      w *= ok * Math.min(1, dt * 15); _v.multiplyScalar(w).clampLength(0, dt * 2.6); p.pos.add(_v); p.prev.add(_v);
    }
  }
  // the sling: from the front of the gun up over his left shoulder, and from under his right arm to the back of it
  sling(d, r) {
    const T = d.torsoMesh, m = r.strap; if (!m) return; const t = d.weapon, P = m.geometry.attributes.position.array, N = m.geometry.attributes.normal.array, sc = T.scale; if (!t && r.slung === false) return; r.slung = !!t;
    _q.copy(T.quaternion).invert(); const loc = v => { v.sub(T.position).applyQuaternion(_q); v.x /= sc.x; v.y /= sc.y; v.z /= sc.z; return v; }, dn = _s.set(0, -1, 0).applyQuaternion(_q); let o = 0;
    if (t) { _f.set(0, 0, -1).applyQuaternion(t.mesh.quaternion); _u.set(0, 1, 0).applyQuaternion(t.mesh.quaternion); }
    for (const back of [0, 1]) {
      const a = back ? SLING_B : SLING_A, E = _v; if (t) loc(E.copy(t.mesh.position).addScaledVector(_f, back ? -0.052 : 0.19).addScaledVector(_u, 0.03)); else E.set(...SLING_B);
      const D = Math.hypot(E.x - a[0], E.y - a[1], E.z - a[2]), L = back ? 0.36 : 0.56, sag = D < L ? Math.min(0.16, Math.sqrt(0.375 * D * (L - D))) : 0, at = (q, out) => { const g = 4 * sag * q * (1 - q), x = a[0] + (E.x - a[0]) * q + dn.x * g, y = a[1] + (E.y - a[1]) * q + dn.y * g; let z = a[2] + (E.z - a[2]) * q + dn.z * g; if (y > -0.3 && y < 0.3 && q < 0.98) z = Math.max(z, Math.abs(x) < hw(y) ? zf(x, y, 0.016) : -1); return out.set(x, y, z); };
      for (let i = 0; i <= SLN; i++) { const q = i / SLN; at(q, _a); at(Math.min(1, q + 0.04), _b); at(Math.max(0, q - 0.04), _c); _b.sub(_c); _c.set(_a.x * 2.2, 0, Math.max(0.15, _a.z) + 0.1).normalize(); _b.cross(_c); if (_b.lengthSq() < 1e-9) _b.set(1, 0, 0); _b.normalize().multiplyScalar(0.0125);
        for (const e of [-1, 1]) { P[o] = _a.x + _b.x * e; P[o + 1] = _a.y + _b.y * e; P[o + 2] = _a.z + _b.z * e; N[o] = _c.x; N[o + 1] = _c.y; N[o + 2] = _c.z; o += 3; } }
    }
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true;
  }
  // the body round the gun: it's put where the carry says, and the hands are worked out from where the gun is
  shape(d, r, up, dt) {
    const R = d.R, want = up && d.weapon && !d.pose ? CARRY[r.want ?? (r.w.torch ? 'port' : 'low')] : null; r.aim = clamp(r.aim + (r.want === 'aim' && up ? dt * 3.2 : -dt * 4), 0, 1); r.kick = Math.max(0, (r.kick ?? 0) - dt * 9);
    r.crouch += ((r.low && up ? 1 : 0) - r.crouch) * Math.min(1, dt * 6); r.hold += ((want ? 1 : 0) - r.hold) * Math.min(1, dt * 6);
    const k = r.k, e = Math.min(1, dt * (r.want === 'aim' ? 8 : 4.5)); if (want) { for (const n of ['g', 'f', 'le', 're', 'c', 'h']) for (let i = 0; i < 3; i++) k[n][i] += (want[n][i] - k[n][i]) * e; r.lhk = (r.lhk ?? 0) + ((want.lh ? 1 : 0) - (r.lhk ?? 0)) * e; if (want.lh) r.lh = want.lh; }
    const K = r.hold, t = d.time, w = (d.moveAmt ?? 0), bob = Math.sin(d.phase * 2) * 0.012 * w, sway = Math.sin(d.phase) * 0.014 * w, br = Math.sin(t * 1.5 + r.i) * 0.004; r.G ??= new V3(); r.Fd ??= new V3(); r.U ??= new V3();
    _f.set(...k.f); if (r.aim > 0.01 && d.aimAt) { const sh = [k.g[0], k.g[1]]; _v.subVectors(d.aimAt, d.p.pelvis.pos); const c = Math.cos(d.yaw), s = Math.sin(d.yaw), bx = _v.x * c - _v.z * s, bz = _v.x * s + _v.z * c, by = d.aimAt.y - ((d.base ?? 0) + sh[1] - CROUCH * r.crouch); _v.set(bx - sh[0], by, bz - 0.25).normalize(); _f.lerp(_v, r.aim); } _f.normalize();
    r.G.set(k.g[0] + sway, k.g[1] + bob + br, k.g[2] - r.kick * 0.018); if (r.aim > 0.01) { _c.set(0.105, 1.507 + br + bob * 0.4, 0.09 - r.kick * 0.014).addScaledVector(_f, 0.21); r.G.lerp(_c, r.aim); } r.Fd.copy(_f);   // (aiming, it swings about the shoulder)
    r.U.set(0, 1, 0).addScaledVector(_f, -_f.y); if (r.U.lengthSq() < 0.02) r.U.set(0, 0.2, 1).addScaledVector(_f, -_f.dot(r.U)); r.U.normalize(); if (r.want !== 'aim') { r.U.addScaledVector(_c.crossVectors(r.U, _f), 0.25 * (1 - r.aim)).normalize(); }   // (tipped in a little when it's hanging)
    _s.crossVectors(r.U, r.Fd);   // (the gun's left to its right hand side: the body's +x when it points ahead)
    const put = (n, x, y, z) => { const b = r.R0[n]; if (!R[n] || !b) return; R[n][0] = b[0] + (x - b[0]) * K; R[n][1] = b[1] + (y - b[1]) * K - CROUCH * r.crouch * DROP[n]; R[n][2] = b[2] + (z - b[2]) * K; };
    const G = r.G, F = r.Fd, U = r.U, S = _s, rp = 0.02, lp = 0.02;
    _v.copy(G).addScaledVector(U, -0.042).addScaledVector(F, -0.01).addScaledVector(S, rp).addScaledVector(F, -0.07); put('rHand', _v.x, _v.y, _v.z);
    _v.copy(G).addScaledVector(U, -0.03).addScaledVector(F, 0.122).addScaledVector(S, -lp).addScaledVector(F, -0.07); if (r.want === 'reload' && r.rel > 0) { const q = Math.sin(clamp((2.2 - r.rel) / 2.2, 0, 1) * PI); _v.x += (-0.2 - _v.x) * q; _v.y += (1.06 - _v.y) * q; _v.z += (0.27 - _v.z) * q; } else if (r.near2) _v.add(r.near2); if (r.lhk > 0.01 && r.lh) _v.lerp(_b.set(...r.lh), r.lhk); put('lHand', _v.x, _v.y, _v.z);
    put('lElbow', ...k.le); put('rElbow', ...k.re); put('chest', ...k.c); put('head', k.h[0], k.h[1] + 0.13 * _f.y * r.aim, k.h[2]); for (const n of ['pelvis', 'neck', 'lSh', 'rSh', 'lHip', 'rHip']) put(n, ...r.R0[n]);
    if (r.crouch > 0.01) { const q = r.crouch; for (const [n, x, y, z] of [['lKnee', -0.15, 0.5, 0.32], ['rKnee', 0.15, 0.25, 0.14], ['lFoot', -0.15, 0.07, 0.2], ['rFoot', 0.14, 0.09, -0.26]]) { const b = r.R0[n]; if (!b) continue; R[n][0] = b[0] + (x - b[0]) * q; R[n][1] = b[1] + (y - b[1]) * q; R[n][2] = b[2] + (z - b[2]) * q; } } else for (const n of ['lKnee', 'rKnee', 'lFoot', 'rFoot']) if (r.R0[n]) for (let i = 0; i < 3; i++) R[n][i] = r.R0[n][i];
  }
  // a hand that got caught behind his back (he swung round, or someone knocked it there) can't come through him: it goes round his side to the gun
  free(d, r, up, dt) {
    const fr = r.fr ??= { l: -1, r: -1, wl: 0, wr: 0 }; if (!up || !d.weapon || d.pose || r.hold < 0.8) { fr.l = fr.r = -1; fr.wl = fr.wr = 0; return; }
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw), o = d.p.pelvis.pos, k = d.s ?? 1, base = d.base ?? 0;
    for (const side of ['l', 'r']) {
      const H = d.p[side + 'Hand'], L = d.p[side + 'Elbow'], T = d.R[side + 'Hand'], E = d.R[side + 'Elbow'], b = d.bone[side + 'Forearm']; if (!H || !L || !T || !E || !b || b.severed || H.pinned || H.detached || L.detached) continue;
      const x = H.pos.x - o.x, z = H.pos.z - o.z, bx = x * c - z * s, bz = x * s + z * c, by = H.pos.y - base, m = side === 'l' ? -1 : 1, off = Math.hypot(bx - T[0] * k, by - T[1] * k, bz - T[2] * k);
      if (fr[side] < 0) { fr['w' + side] = off > 0.15 && (bz < 0.06 || bx * m > 0.1 && bz < T[2] * k - 0.1) ? fr['w' + side] + dt : 0; if (fr['w' + side] < (r.age < 0.4 ? 0 : 0.35)) continue; fr[side] = 0; fr['w' + side] = 0; }
      const q = fr[side] = Math.min(1, fr[side] + (r.age < 0.4 ? 1 : dt / 0.45)), e = q >= 1 ? 1 : Math.min(1, dt * 16), w = clamp((q - 0.45) / 0.55, 0, 1);   // out to the side first, then in to the gun
      const mv = (p, ax, ay, az) => { const wx = o.x + ax * c + az * s, wz = o.z - ax * s + az * c, dx = (wx - p.pos.x) * e, dy = (base + ay - p.pos.y) * e, dz = (wz - p.pos.z) * e; p.pos.x += dx; p.pos.y += dy; p.pos.z += dz; p.prev.x += dx; p.prev.y += dy; p.prev.z += dz; };
      const sx = m * 0.36 * k, sy = 1.0 * k, sz = 0.16 * k; mv(H, sx + (T[0] * k - sx) * w, sy + (T[1] * k - sy) * w, sz + (T[2] * k + 0.04 - sz) * w); mv(L, E[0] * k + m * 0.07 * (1 - w), E[1] * k, E[2] * k + 0.03); if (q >= 1) fr[side] = -1;
    }
  }
  hands(d, r, up, dt) {
    for (const side of ['l', 'r']) {
      const b = d.bone[side + 'Forearm'], h = b?.extra; if (!h) continue; const on = up && d.weapon && !d.pose && !b.severed && !(side === 'l' && (r.lhk > 0.5 || r.want === 'reload')); r.hk[side] = clamp(r.hk[side] + (on ? dt * 5 : -dt * 5), 0, 1); r.hg[side] ??= h.geometry;
      const want = on ? fist(side, r.hg[side], side === 'r' ? 0.02 : 0.02) : r.hg[side]; if (h.geometry !== want && (h.geometry === r.hg[side] || h.geometry === r.fist?.[side])) h.geometry = want; if (on) (r.fist ??= {})[side] = want; const k = r.hk[side]; if (k <= 0 || !r.Fd) { h.quaternion.identity(); continue; }
      _b.copy(r.Fd); _c.copy(r.U).negate(); _a.crossVectors(_b, _c); _q2.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)).premultiply(_q.setFromAxisAngle(UPV, d.yaw)); _q3.copy(b.mesh.quaternion).invert().multiply(_q2); h.quaternion.identity().slerp(_q3, k);
    }
  }
  gunIn(d, r) {   // in his right fist, pointing where his arms hold it
    const t = d.weapon, b = d.bone.rForearm, h = b?.extra; if (!h || r.hold < 0.2) return; if (!r.Fd) this.shape(d, r, true, 0); _q.setFromAxisAngle(UPV, d.yaw); _f.copy(r.Fd).applyQuaternion(_q); _u.copy(r.U).applyQuaternion(_q); if (r.kick) _f.addScaledVector(_u, r.kick * 0.03).normalize();
    b.mesh.updateMatrixWorld(true); _v.set(-0.02, 0.07, 0); h.localToWorld(_v); _c.copy(_f).negate(); _a.crossVectors(_u, _c).normalize(); _b.crossVectors(_c, _a); t.mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)); t.mesh.position.copy(_v).addScaledVector(_b, 0.042).addScaledVector(_f, 0.01); t.a.pos.copy(t.mesh.position); t.b.pos.copy(t.mesh.position).addScaledVector(_f, t.def.len); t.a.prev.copy(t.a.pos); t.b.prev.copy(t.b.pos);
    // the other hand: how far it is from the front of the gun, and reach that much further next time
    const lh = d.bone.lForearm?.extra; if (lh && r.hk.l > 0.5) { lh.parent.updateMatrixWorld(true); _v.set(0.02, 0.07, 0); lh.localToWorld(_v); _c.copy(t.mesh.position).addScaledVector(_b, -0.03).addScaledVector(_f, 0.125).sub(_v).applyQuaternion(_q.invert()); (r.near2 ??= new V3()).addScaledVector(_c, 0.12).clampLength(0, 0.16); r.gap = _c.length(); }
  }
  light(d, r) {
    const T = r.torch, w = d.weapon; if (!w) { if (!r.dropT) { r.dropT = 1; const p = T.position; r.beam.visible = false; r.pool.visible = false; p.y = (d.base ?? 0) + 0.02; } return; } r.dropT = 0; r.beam.visible = r.pool.visible = true;
    _a.set(1, 0, 0).applyQuaternion(w.mesh.quaternion); _b.set(0, 1, 0).applyQuaternion(w.mesh.quaternion); _f.set(0, 0, -1).applyQuaternion(w.mesh.quaternion); T.position.copy(w.mesh.position).addScaledVector(_f, 0.15).addScaledVector(_a, -0.034).addScaledVector(_b, 0.012); T.quaternion.setFromRotationMatrix(_m.makeBasis(_c.copy(_a).negate(), _b, _f));
    const o = _v.copy(T.position).addScaledVector(_f, 0.1), L = Math.min(9, this.io.worldRay(o, _f, 9)); r.beam.scale.set(L * 0.55 + 0.3, L * 0.55 + 0.3, L); const gy = this.level.floor(o.x + _f.x * L, o.z + _f.z * L, o.y + _f.y * L) ?? null, hit = _w.copy(o).addScaledVector(_f, L), flat = gy != null && Math.abs(hit.y - gy) < 0.3;
    r.pool.visible = L < 8.9; const s = 0.2 + L * 0.17; r.pool.position.copy(hit); if (flat) { r.pool.position.y = hit.y + 0.03; r.pool.quaternion.setFromAxisAngle(UPV, Math.atan2(_f.x, _f.z)).multiply(_q2.setFromAxisAngle(XV, -HP)); r.pool.scale.set(s, s * clamp(1 / Math.max(0.2, -_f.y), 1, 3.2), 1); } else { r.pool.position.addScaledVector(_f, -0.04); r.pool.quaternion.setFromUnitVectors(ZV, _s.set(-_f.x, 0, -_f.z).normalize()); r.pool.scale.setScalar(s); }
  }
  gaze(d, r, H, dt) {
    const p = d.p.head.pos; let y = 0, pit = 0, at = r.eye === 'you' ? H : (r.eyeT = (r.eyeT ?? 0) - dt) > 0 && r.eyeAt ? r.eyeAt.p.head.pos : null; r.lookT -= dt; if (r.lookT < 0) { r.lookT = rnd(1.2, 3.8); r.look = r.walk ? rnd(-0.6, 0.6) : rnd(-0.95, 0.95); }
    if (at) { y = wrap(Math.atan2(at.x - p.x, at.z - p.z) - d.yaw); pit = clamp(-Math.atan2(at.y - p.y, Math.hypot(at.x - p.x, at.z - p.z)), -0.4, 0.45); if (Math.abs(y) > 1.9) y = pit = 0; } else y = r.look; if (r.nod > 0) { r.nod -= dt; pit += 0.3 * Math.sin(clamp(1 - r.nod, 0, 1) * PI); }
    y = clamp(y, -1.15, 1.15); r.gz += clamp((y - r.gz) * Math.min(1, dt * 5), -dt * 3.2, dt * 3.2); r.gp += (pit - r.gp) * Math.min(1, dt * 5); d.headMesh.quaternion.multiply(_q.setFromAxisAngle(UPV, r.gz)).multiply(_q2.setFromAxisAngle(XV, r.gp)); if (r.aim > 0.01) d.headMesh.quaternion.multiply(_q.setFromAxisAngle(ZV, -0.17 * r.aim));   // (cheek to the stock)
  }
  // the coat's skirts: they trail a little as he walks, and the thighs push them out from inside
  drape(d, r, dt) {
    const T = d.torsoMesh, g = r.skirt.geometry, P = g.attributes.position, A = P.array, R = g.userData.rest, s = d.s ?? 1; _q.copy(T.quaternion).invert(); const loc = (p, o) => o.subVectors(p, T.position).applyQuaternion(_q).divide(T.scale);
    const legs = r.legs ??= [[new V3(), new V3()], [new V3(), new V3()]]; loc(d.p.lHip.pos, legs[0][0]); loc(d.p.lKnee.pos, legs[0][1]); loc(d.p.rHip.pos, legs[1][0]); loc(d.p.rKnee.pos, legs[1][1]); _v.set(0, -1, 0).applyQuaternion(_q); const gx = clamp(_v.x / Math.max(0.3, -_v.y), -0.8, 0.8), gz = clamp(_v.z / Math.max(0.3, -_v.y), -0.8, 0.8);
    r.sw ??= [0, 0]; const v = (d.moveAmt ?? 0), tz = gz - 0.1 * v, tx = gx + Math.sin(d.phase) * 0.035 * v; r.sw[0] += (tx - r.sw[0]) * Math.min(1, dt * 7); r.sw[1] += (tz - r.sw[1]) * Math.min(1, dt * 7);
    for (let i = 0; i < A.length; i += 3) { const y = R[i + 1], h = clamp((-0.22 - y) / 0.48, 0, 1); let x = R[i] + r.sw[0] * h * 0.48, z = R[i + 2] + r.sw[1] * h * 0.48;
      if (h > 0) for (const [a, b] of legs) { const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (y - a.y) * ey + (z - a.z) * ez) / (ex * ex + ey * ey + ez * ez || 1), 0, 1.15), cx = a.x + ex * t, cz = a.z + ez * t, rr = 0.1 - 0.018 * t; let dx = x - cx, dz = z - cz; const l = Math.hypot(dx, dz); if (l < rr) { if (Math.sign(dz) !== Math.sign(R[i + 2]) && Math.abs(R[i + 2]) > 0.05) dz = -dz * 0.2 + Math.sign(R[i + 2]) * 0.03; const m = Math.hypot(dx, dz) || 1; x = cx + dx / m * rr; z = cz + dz / m * rr; } }
      A[i] = x; A[i + 2] = z; }
    P.needsUpdate = true; g.computeVertexNormals();
  }
}
const EAR = [0.117, -0.012, -0.002], STILL = { x: 0, z: 0 };
const DROP = { head: 1, neck: 1, chest: 1, pelvis: 1, lSh: 1, rSh: 1, lHip: 1, rHip: 1, lElbow: 1, rElbow: 1, lHand: 1, rHand: 1 };
