// [v71] CONTRACTS, on the phone. Somebody pays you to deal with somebody. A job is a place, a person (their picture and
// what they've got on), and how it's wanted done. Five stars: it's done, it's done the way they asked, nobody else got
// hurt, it was quick, and nobody laid a finger on you. Cash goes in your wallet; stars make your name, and a better name
// gets harder jobs that pay more. THE DAILY is one job a day, the same for everybody in the world, for points.
// Everybody in here is a grown adult and made up.
import * as THREE from '../vendor/three.module.js';
import * as WA from './wallet.js?v=66';

const V3 = THREE.Vector3, KEY = 'goreLabJobs', DAY = 86400000;
let C = null, J = null, res = null, mark = null;
export const stats = { started: 0, done: 0, failed: 0 };
export const SAVE = { seed: (Math.random() * 1e9) | 0, jobs: [0, 1, 2], next: 3, stars: 0, done: 0, earned: 0, best: 0, gear: { vest: 0, second: 0, tip: 1, clean: 0 }, daily: {}, streak: 0, last: 0, name: '' };
function load() { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o) { const g = { ...SAVE.gear, ...o.gear }; Object.assign(SAVE, o); SAVE.gear = g; } } catch { /* a clean record */ } }
function save() { const d = today(); for (const k of Object.keys(SAVE.daily)) if (+k < d - 13) delete SAVE.daily[k]; try { localStorage.setItem(KEY, JSON.stringify(SAVE)); } catch { /* private */ } }
export const today = () => Math.floor(Date.now() / DAY);
export const on = () => !!J && !J.over;
export const job = () => J;

// ------------------------------------------------------------ what there is to ask for
const rng = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = (r, a) => a[Math.floor(r() * a.length)];
const cut = (d, a) => a[0] === 'head' || a[0]?.name === 'head';
export const HOW = {
  any: { ask: 'Any way you like', short: 'your way', kit: ['pistol'] },
  head: { ask: 'One in the head', short: 'shot in the head', kit: ['pistol', 'revolver'], by: { headShot: 1, explodeHead: 1 } },
  throat: { ask: 'Cut their throat', short: 'throat cut', kit: ['knife'], by: { slitThroat: 1 } },
  neck: { ask: 'Break their neck', short: 'neck broken', kit: [], by: { snapNeck: 1 }, tip: 'Grab the head and twist it' },
  half: { ask: 'Leave them in two halves', short: 'cut in half', kit: ['chainsaw', 'katana'], by: { splitWaist: 1, splitVertical: 1, cleave: 1 } },
  off: { ask: 'Take the head clean off', short: 'head off', kit: ['machete', 'axe', 'katana'], by: { cutHead: 1, ripHead: 1, sever: cut } },
  limb: { ask: 'Take an arm or a leg first', short: 'a limb first', kit: ['handsaw', 'machete'], by: { ripLimb: 1, cutLimbAt: 1, sawOff: 1, sever: (d, a) => !cut(d, a) }, live: true },
  fire: { ask: 'Burn them', short: 'burned', kit: ['flamethrower'], by: { ignite: 1 } },
  heart: { ask: 'Take the heart out', short: 'heart taken', kit: ['knife'], by: { ripHeart: 1 } },
  fists: { ask: 'Bare hands. No weapons', short: 'bare hands', kit: [], hands: true },
};
const TIER = [['any', 'head', 'throat', 'fists', 'neck'], ['head', 'throat', 'neck', 'half', 'off', 'fists', 'fire'], ['throat', 'neck', 'half', 'off', 'limb', 'fire', 'heart', 'fists']];
export const RANKS = [[0, 'NOBODY'], [12, 'HIRED HELP'], [35, 'PROFESSIONAL'], [80, 'FEARED'], [160, 'THE ONE THEY CALL']];
export const rank = () => { let i = 0; while (i < RANKS.length - 1 && SAVE.stars >= RANKS[i + 1][0]) i++; return i; };
const HIM = ['Dale Pruitt', 'Ray Costigan', 'Victor Hask', 'Lenny Marsh', 'Carl Dombrowski', 'Eddie Vance', 'Mitch Farrow', 'Gus Teller', 'Tommy Rourke', 'Walt Briggs', 'Sal Moretti', 'Curtis Boyle', 'Denny Krol', 'Frank Oster'],
  HER = ['Marla Voss', 'Donna Quill', 'Renee Haddock', 'Trish Malone', 'Gail Sutter', 'Connie Rask', 'Paula Denton', 'Lorraine Figg', 'Vera Stroud', 'Joyce Kemp'],
  WHY = ['Took a loan off the wrong people and changed their number.', 'Skimmed eleven grand and left a thank-you note.', 'Sold my client a boat. There was no boat.', 'Has been talking to a detective over breakfast.', 'Ran the card game. Marked the cards.', 'Set fire to a competitor. The competitor was my cousin.', 'Swapped the good stuff for baking soda.', 'Drove the getaway car away without us in it.', 'Promised to stay retired.', 'Sold the same warehouse to four people.', 'Knows where something is buried. Keeps bringing it up.', 'Did the last person I sent. Your turn.'];
const PLACES = ['subway', 'bar', 'warehouse', 'town', 'city', 'alley', 'rooftop', 'yard', 'camp', 'hospital', 'meatplant', 'backyard'];
const SHIRTS = [[0xb32424, 'red'], [0x2a5ab0, 'blue'], [0x2f8a48, 'green'], [0xd8b030, 'yellow'], [0x7a3fa8, 'purple'], [0xe07a28, 'orange'], [0xe8e6e0, 'white'], [0x1a1a1c, 'black'], [0xd66a9a, 'pink']],
  HAIRS = [[0x141210, 'black'], [0x4a3020, 'brown'], [0xc9a24a, 'blond'], [0x8a3b1e, 'red'], [0xa8a49c, 'grey']], SKINS = [0xe8c4a8, 0xd9ae8c, 0xc08a64, 0x9a6844, 0x6e4a30, 0xf0d2bc];
// everything about a job comes from its number, so the same number is the same job on anybody's machine
export function make(seed, tier, daily = false) {
  const r = rng(seed), maps = PLACES.filter(k => C.maps()[k]), map = pick(r, maps), how = pick(r, daily ? TIER[1] : TIER[Math.min(2, tier)]), fem = r() < 0.35, sh = pick(r, SHIRTS), hr = pick(r, HAIRS), bald = !fem && r() < 0.18;
  const crew = tier >= 2 && r() < 0.3 ? 3 : tier >= 1 && r() < 0.25 ? 2 : 1, guards = tier === 0 ? 0 : r() < 0.35 + tier * 0.12 ? 1 + Math.floor(r() * Math.min(3, tier + 0.5)) : 0, armed = tier >= 1 && r() < 0.4;
  const pay = Math.round((60 + tier * 70 + (how === 'any' ? 0 : 30) + (crew - 1) * 60 + guards * 45 + (armed ? 30 : 0) + r() * 40) / 5) * 5, par = 75 + (crew - 1) * 35 + guards * 15 + (how === 'heart' || how === 'limb' ? 20 : 0);
  return { seed, tier, daily, map, how, fem, name: pick(r, fem ? HER : HIM), why: pick(r, WHY), shirt: sh, hair: bald ? [null, 'bald'] : hr, skin: pick(r, SKINS), scale: fem ? 0.93 + r() * 0.05 : 0.98 + r() * 0.08, crew, guards, armed, pay, par, at: (r() * 1e9) | 0 };
}
const tierOf = i => { const r = rank(), a = rng(SAVE.seed + i * 97)(); return a < 0.4 ? Math.max(0, r - 1) : r; };
export const board = () => SAVE.jobs.map(i => ({ ...make((SAVE.seed + i * 7919) >>> 0, tierOf(i)), slot: i }));
export const daily = () => make((today() * 2654435761) >>> 0, 1, true);
export const looks = j => (j.hair[1] === 'bald' ? 'Bald' : j.hair[1][0].toUpperCase() + j.hair[1].slice(1) + ' hair') + ', ' + j.shirt[1] + ' top';
export const placeName = k => (C.maps()[k]?.name ?? k);
export const asks = j => [HOW[j.how].ask, 'Nobody else gets hurt', 'Inside ' + clock(j.par), 'Don\'t get hurt'];
export const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function next(slot) { const i = SAVE.jobs.indexOf(slot); if (i >= 0) SAVE.jobs[i] = SAVE.next++; save(); }
export function reroll() { SAVE.jobs = SAVE.jobs.map(() => SAVE.next++); save(); }

// ------------------------------------------------------------ taking one
export function init(ctx) { C = ctx; load(); }
// somewhere they'd be: open floor you can walk to, a way off from you
function posts(r, from, n, near = null, lo = 9, hi = 30) {
  const H = C.half() - 1.2, out = []; let back = null;
  for (let i = 0; i < 900 && out.length < n; i++) {
    const a = r() * 6.2832, d = r(), x = near ? near[0] + Math.sin(a) * (lo + (hi - lo) * d) : (r() * 2 - 1) * H, z = near ? near[1] + Math.cos(a) * (lo + (hi - lo) * d) : (a / 3.1416 - 1) * H;
    if (Math.abs(x) > H || Math.abs(z) > H || !C.navFree(x, z) || !C.navFree(x + 0.3, z) || !C.navFree(x, z + 0.3)) continue;
    const L = Math.hypot(x - from[0], z - from[1]); if (!near && (L < lo || L > hi)) { back ??= [x, z]; continue; } if (out.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.4)) continue;
    const p = C.path(from[0], from[1], x, z); if (!p || p.length > 160) continue; out.push([x, z]);
  }
  if (!out.length && back) out.push(back); return out;
}
export function start(j) {
  if (!C.maps()[j.map]) return false; if (C.online()) { C.banner('NOT ONLINE', 'Contracts are for one player for now', 2.5); return false; }
  clear(); if (C.map() !== j.map) C.setMap(j.map); C.empty(); C.fresh(); C.crowd(); C.toStart(); stats.started++;
  const r = rng(j.at), h = C.head(), me = [h.x, h.z], half = C.half(), T = [], G = []; let at = posts(r, me, 1, null, Math.min(9, half * 0.8), 26)[0] ?? [me[0], me[1] - 4];
  const put = (x, z, o, role, route) => { const d = C.spawn(x, z, { female: false, speed: 1, ...o }); if (!d) return null; C.folk(d, role, [x, z, r() * 6.28], route); return d; };
  for (let i = 0; i < j.crew; i++) {
    const p = i ? posts(r, me, 1, at, 1.5, 7)[0] ?? at : at, round = posts(r, p, 3, p, 2.5, 8), d = put(p[0], p[1], { skin: i ? pick(r, SKINS) : j.skin, hair: i ? pick(r, HAIRS)[0] : j.hair[0], shirt: j.shirt[0], pants: 0x23252c, female: i ? r() < 0.35 : j.fem, scale: i ? 0.96 + r() * 0.06 : j.scale, hp: 100 }, 'walker', [p, ...round]);
    if (!d) continue; d.job = 'target'; T.push(d); if (j.armed && !i) C.holster(d, pick(r, ['compact', 'service', 'revolver']));
  }
  for (let i = 0; i < j.guards; i++) { const p = posts(r, me, 1, at, 1.2, 4)[0] ?? at, d = put(p[0], p[1], { skin: pick(r, SKINS), hair: 0x141210, shirt: 0x17181c, pants: 0x101114, scale: 1.08 + r() * 0.07, hp: 130 }, 'walker', [p, ...posts(r, p, 2, p, 1.5, 4)]); if (!d) continue; d.job = 'guard'; d.brave = 1; C.holster(d, pick(r, ['service', 'compact', 'pistol'])); G.push(d); }
  // where nobody lives, some people who've got nothing to do with it
  for (let i = C.dummies().length - T.length - G.length; i < 5; i++) { const p = posts(r, me, 1, null, 4, 24)[0]; if (!p) break; const f = r() < 0.4, sh = pick(r, SHIRTS.filter(s => s !== j.shirt)); put(p[0], p[1], { skin: pick(r, SKINS), hair: pick(r, HAIRS)[0], shirt: sh[0], pants: pick(r, [0x23252c, 0x2f3b52, 0x4a4238]), female: f, scale: f ? 0.93 + r() * 0.05 : 0.98 + r() * 0.07 }, 'walker', [p, ...posts(r, p, 2, p, 2, 7)]); }
  if (!T.length) return false; res = null; J = { j, T, G, t: 0, hurt: 0, others: 0, over: false, end: 0, did: new Set(), weapon: new Set(), tip: 0, kit: [], pic: null, god: C.god(), second: false, saved: 0, need: T.length };
  for (const [i, k] of HOW[j.how].kit.slice(0, 1).entries()) { const f = C.ahead(0.75, 0.25 + i * 0.3); J.kit.push(C.makeTool(k, f.x, f.y, f.z)); }
  J.pic = mugshot(T[0]); C.banner(j.daily ? 'THE DAILY' : 'CONTRACT', j.name + (j.crew > 1 ? ' + ' + (j.crew - 1) : '') + ' · ' + HOW[j.how].ask, 4.5);
  C.note(looks(j) + '. ' + (C.inVR() ? 'The picture is on your phone' : 'Y: their picture on your phone'), 7); C.changed(); return true;
}
export function clear() { if (mark) mark.visible = false; if (J && !J.over) { J.over = true; C.changed(); } if (J) for (const t of J.kit) if (t && !t.held && C.tools().includes(t)) C.removeTool(t); J = null; }
export function drop() { const k = J; if (!on()) return; for (const d of k.T) d.job = null; clear(); C.note('Contract dropped', 2.5); }

// ------------------------------------------------------------ what happened to whom (every blow and break: main.js's wrap)
const WEAPON = { hit: 1, stab: 1, saw: 1, sawOff: 1, slitThroat: 1, cutLimbAt: 1, cutHead: 1, splitWaist: 1, splitVertical: 1, cleave: 1, ignite: 1, explodeHead: 1 };
export function event(m, d, was, r, a) {
  if (!J || J.over || r === false || !d) return; const how = HOW[J.j.how], i = J.T.indexOf(d);
  if (i >= 0) {
    if (WEAPON[m] && was) J.weapon.add(i); const b = how.by?.[m]; if (b && (!how.live || was) && (b === 1 || b(d, a)) && (was || performance.now() - (d.jobDied ?? 0) < 2500)) J.did.add(i);
    if (was && (m === 'hit' || m === 'beat' || m === 'stab')) rouse();
  }
  if (m === 'die' && was && !d.alive) { d.jobDied = performance.now(); if (i >= 0) { rouse(); C.pulse(0.6, 60); } else if (!J.G.includes(d) && !d.aggro && !d.weapon) { J.others++; C.note('That wasn\'t them', 2); } }
  if (J.G.includes(d) && was) rouse();
}
function rouse() { if (J.up) return; J.up = true; for (const g of J.G) if (g.alive) C.provoke(g); }
export function hurt(n) { if (on() && n > 0) J.hurt += n; }
export const armour = () => on() && !J.j.daily && SAVE.gear.vest ? 0.5 : 1;
// you'd have gone down: not this time
export function second() { if (!on() || J.second || J.j.daily || !SAVE.gear.second) return false; J.second = true; SAVE.gear.second--; save(); C.banner('NOT YET', 'Your second chance is spent', 2.2); return true; }
export function died() { if (!on()) return false; finish(false, 'You died'); return true; }
export function tick(dt) {
  if (!J) return; if (J.over) return; J.t += dt; if (C.god()) J.god = true;
  const left = J.T.filter(d => d.alive), L = C.dummies(); if (left.some(d => !L.includes(d))) { drop(); return; }
  if ((J.sec = (J.sec ?? 0) - dt) <= 0) { J.sec = 1; C.changed(); }
  tipTick(left); if (left.length) return; if ((J.end += dt) > 2.2) finish(true);
}
function stars(k) { const h = HOW[k.j.how], way = h.hands ? k.weapon.size === 0 : !h.by || k.did.size >= k.need, spare = k.others > 0 && !k.j.daily && SAVE.gear.clean > 0 && k.others === 1; return { got: [true, way, k.others === 0 || spare, k.t - k.end <= k.j.par, k.hurt < 1], spare }; }
function finish(ok, why = '') {
  const k = J; J.over = true; if (mark) mark.visible = false; const s = stars(k), got = ok ? s.got : [false, false, false, false, false], n = got.filter(Boolean).length, t = Math.max(0, k.t - k.end); let pay = 0, pts = 0, rec = false;
  if (ok) {
    if (s.spare) SAVE.gear.clean--; stats.done++; SAVE.done++; const was = rank();
    if (k.j.daily) { pts = score(got, t, k.j.par); if (k.god) pts = 0; else rec = post(today(), pts, Math.round(t), n); pay = pts && rec ? 100 : 0; if (pts && SAVE.last !== today()) { SAVE.streak = SAVE.last === today() - 1 ? SAVE.streak + 1 : 1; SAVE.last = today(); } }
    else { pay = Math.round(k.j.pay * [0, 0.6, 0.8, 1, 1.3, 1.75][n] / 5) * 5; SAVE.stars += n; next(k.j.slot); }
    SAVE.earned += pay; SAVE.best = Math.max(SAVE.best, pay); if (pay) WA.earn(pay); k.up2 = rank() > was ? RANKS[rank()][1] : null;
  } else stats.failed++;
  save(); res = { j: k.j, ok, why, got, n, t, pay, pts, rec, god: k.god, up: k.up2, pic: k.pic };
  const st = '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(n); C.banner(ok ? st : 'CONTRACT FAILED', ok ? (k.j.daily ? (k.god ? 'God mode is on: no points' : pts + ' points' + (rec ? ' · your best today' : '')) : '$' + pay + ' in your wallet') + (k.up2 ? ' · you\'re ' + k.up2 + ' now' : '') : why || k.j.name + ' is still walking', 5);
  if (ok) C.sfx.wave?.(); C.changed(); if (k.j.daily && rec) C.share(mine()); return res;
}
export const result = () => res;
export const seen = () => { res = null; };

// ------------------------------------------------------------ the tip-off: a mark over them for as long as the job lasts
export function tip() { if (!on() || J.tip || J.j.daily || !(SAVE.gear.tip > 0)) return false; SAVE.gear.tip--; J.tip = 1; save(); C.note('They\'re marked', 2); return true; }
function tipTick(left) {
  if (!J.tip) return; if (!mark) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#e2281c'; g.strokeStyle = '#120404'; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 14); g.lineTo(54, 14); g.lineTo(32, 54); g.closePath(); g.fill(); g.stroke(); mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })); mark.renderOrder = 995; mark.layers.set(C.eyes); C.scene.add(mark); }
  const d = left[0]; mark.visible = !!d; if (!d) return; const p = d.p.head.pos, L = p.distanceTo(C.head()); mark.scale.setScalar(Math.max(0.12, L * 0.035)); mark.position.set(p.x, p.y + 0.3 + L * 0.02 + Math.sin(J.t * 4) * 0.02, p.z);
}

// ------------------------------------------------------------ their picture: really them, off a long lens, in black and white
function mugshot(d) {
  const W = 200, H = 240, R = C.renderer, rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace }), cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 30), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  try {
    d.sync?.(); C.scene.updateMatrixWorld(true); const p = d.p.head.pos, f = new V3(0, 0, 1).applyQuaternion(d.headMesh.getWorldQuaternion(new THREE.Quaternion())), y = Math.atan2(f.x, f.z); let best = null; for (const a of [0.35, -0.35, 0.8, -0.8, 0]) { const q = new V3(p.x + Math.sin(y + a) * 1.55, p.y + 0.05, p.z + Math.cos(y + a) * 1.55); if (!best || C.clear(p, q)) { best = q; if (C.clear(p, q)) break; } }
    cam.position.copy(best); cam.lookAt(p.x, p.y - 0.1, p.z); cam.updateMatrixWorld(true); const xr = R.xr.enabled, old = R.getRenderTarget(), px = new Uint8Array(W * H * 4); R.xr.enabled = false; R.setRenderTarget(rt); R.clear(); R.render(C.scene, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, px); R.setRenderTarget(old); R.xr.enabled = xr;
    const im = g.createImageData(W, H), l = new Float32Array(W * H), S = []; for (let i = 0; i < W * H; i++) { l[i] = Math.sqrt((px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255); if (i % 7 === 0) S.push(l[i]); } S.sort((a, b) => a - b); const lo = S[Math.floor(S.length * 0.03)], hi = Math.max(lo + 0.05, S[Math.floor(S.length * 0.985)]);
    for (let yy = 0; yy < H; yy++) for (let x = 0; x < W; x++) { const v = Math.max(0, Math.min(1, (l[(H - 1 - yy) * W + x] - lo) / (hi - lo))), n = (Math.random() - 0.5) * 18, o = (yy * W + x) * 4, k = v * 235 + 12 + n; im.data[o] = k; im.data[o + 1] = k * 0.97; im.data[o + 2] = k * 0.9; im.data[o + 3] = 255; } g.putImageData(im, 0, 0);
  } catch (e) { console.warn('[jobs] no picture', e); g.fillStyle = '#222'; g.fillRect(0, 0, W, H); } rt.dispose(); return c;
}

// ------------------------------------------------------------ gear, for cash
export const GEAR = [['tip', 'TIP-OFF', 40, 'Puts a mark over your target. Once.'], ['clean', 'CLEANER', 120, 'One bystander gets forgotten about.'], ['second', 'SECOND CHANCE', 200, 'The first time you\'d die on a job, you don\'t.'], ['vest', 'VEST', 450, 'Half the damage on every job. Yours to keep.']];
export function buy(k) { const G = GEAR.find(g => g[0] === k); if (!G || k === 'vest' && SAVE.gear.vest) return false; if (!WA.spend(G[2])) return false; SAVE.gear[k]++; save(); return true; }
export const cash = () => WA.W.inf ? 'UNLIMITED' : '$' + WA.total();

// ------------------------------------------------------------ the daily's points and its board
export const score = (got, t, par) => got[0] ? 1000 + (got[1] ? 800 : 0) + (got[2] ? 600 : 0) + (got[4] ? 500 : 0) + Math.round(Math.max(0, Math.min(1, 1.25 - t / (par * 2))) * 2000) : 0;
const boardOf = d => SAVE.daily[d] ??= { best: 0, t: 0, n: 0, others: [] };
function post(d, pts, t, n) { const b = boardOf(d), rec = pts > b.best; if (rec) { b.best = pts; b.t = t; b.n = n; } save(); return rec; }
export const mine = () => { const b = boardOf(today()); return b.best ? { day: today(), n: (SAVE.name || C.name() || 'YOU').slice(0, 12), s: b.best, t: b.t, st: b.n } : null; };
export function add(o) {   // somebody else's (from a room you're both in, or a code)
  if (!o || !(o.day <= today() && o.day > today() - 14) || !(o.s > 0 && o.s <= 4900) || !(o.t >= 0) || !(o.st >= 1 && o.st <= 5)) return false; const n = String(o.n ?? '').replace(/[^\w .'-]/g, '').slice(0, 12).toUpperCase() || '???', b = boardOf(o.day), was = b.others.find(q => q.n === n), my = o.day === today() && mine(), q = { n, s: Math.round(o.s), t: Math.round(o.t), st: Math.round(o.st) };
  if (my && my.s === q.s && my.t === q.t && (my.n.toUpperCase().startsWith(n) || my.n.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) === n.slice(0, 3))) return true;   // (it's you)
  if (was) { if (q.s > was.s) Object.assign(was, q); } else b.others.push(q); b.others.sort((a, c) => c.s - a.s); b.others.length = Math.min(b.others.length, 40); save(); C.changed(); return true;
}
export function table(d = today()) { const b = boardOf(d), L = b.others.map(o => ({ ...o })); if (b.best) L.push({ n: (SAVE.name || C.name() || 'YOU').toUpperCase().slice(0, 12), s: b.best, t: b.t, st: b.n, me: true }); return L.sort((a, c) => c.s - a.s); }
// a score as twelve letters you can send to anybody
const AB = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', sum = v => { let h = 0x5bd1n; for (let q = v; q > 0n; q >>= 7n) h = (h * 33n + (q & 127n)) & 1023n; return h; };
export function code() {
  const m = mine(); if (!m) return null; const nm = (m.n.toUpperCase().replace(/[^A-Z]/g, '') + 'XXX').slice(0, 3); let v = BigInt(m.day % 512); for (const [x, b] of [[m.s, 13], [Math.min(1023, m.t), 10], [m.st, 3], [nm.charCodeAt(0) - 65, 5], [nm.charCodeAt(1) - 65, 5], [nm.charCodeAt(2) - 65, 5]]) v = v << BigInt(b) | BigInt(x); v = v << 10n | sum(v);
  let s = ''; for (let i = 0; i < 12; i++) { s = AB[Number(v & 31n)] + s; v >>= 5n; } return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8);
}
export function enter(txt) {
  const s = String(txt).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (s.length !== 12) return 'A code is twelve letters and numbers'; let v = 0n; for (const c of s) { const i = AB.indexOf(c); if (i < 0) return 'That isn\'t a code'; v = v << 5n | BigInt(i); }
  const k = v & 1023n; v >>= 10n; if (sum(v) !== k) return 'That isn\'t a code'; const take = b => { const x = Number(v & (1n << BigInt(b)) - 1n); v >>= BigInt(b); return x; }, c = take(5), b = take(5), a = take(5), st = take(3), t = take(10), sc = take(13), dm = take(9); let day = today() - (today() % 512) + dm; if (day > today()) day -= 512;
  if (day !== today()) return 'That one\'s from another day'; return add({ day, n: String.fromCharCode(65 + a, 65 + b, 65 + c), s: sc, t, st }) ? '' : 'That isn\'t a code';
}
