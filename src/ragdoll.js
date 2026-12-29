// Test dummies: a 16-particle Verlet ragdoll that is pulled toward a standing /
// walking pose while alive ("active ragdoll"), goes limp when dead, and can
// lose its head and limbs.
import * as THREE from '../vendor/three.module.js';
import { Particle, HALF, segSeg } from './physics.js?v=66';
import { Vitals } from './vitals.js?v=66';
import { Peel } from './skin.js?v=66';
import * as MU from './muscle.js?v=66';   // [body2]
import { tipHead, TIP } from './grip.js?v=66';   // [body2]
import { Flesh } from './flesh.js?v=66';
import { later, catchUp } from './blood.js?v=66';
import { Face, limp } from './face.js?v=66';   // [gore2]
import { waistMat, sideMat, sideMatNH, brainMat, woundMats, stabMat, slashMat, gashMat, chestHoleMat, stainMat, stumpMats, stumpGeos, rawEnds, ragMat, ragTint, organMats, organGeos, coreMat, GutTube, Soak, wrapWound, scorchedFace, skullFace, burnBoneMat, skullGeo, scorchedGeo, longBone, vertebraGeos, throatMat, throatShapes, pressIn, reshade, burstRim, HeadOpening, scalpFlaps, neckRag, limbRag, tornMat, tearMats, gutMat, shardGeo, rawBoneMat, Kerf } from './insides.js?v=66';
import { ANATOMY } from './insides.js?v=66';
import { TOGETHER, setLite } from './shown.js?v=66';   // [gore2]
import { slice, capFor, bakeCap, capMaterial, flipCap } from './cut.js?v=66';

// rest pose, facing +Z
const REST = {
  head: [0, 1.68, 0], neck: [0, 1.5, 0], chest: [0, 1.3, 0.1],
  lSh: [-0.19, 1.45, 0], rSh: [0.19, 1.45, 0],
  pelvis: [0, 0.98, 0], lHip: [-0.1, 0.94, 0], rHip: [0.1, 0.94, 0],
  lElbow: [-0.24, 1.17, 0], lHand: [-0.26, 0.9, 0.03],
  rElbow: [0.24, 1.17, 0], rHand: [0.26, 0.9, 0.03],
  lKnee: [-0.11, 0.52, 0.02], lFoot: [-0.12, 0.07, 0],
  rKnee: [0.11, 0.52, 0.02], rFoot: [0.12, 0.07, 0],
};
// Held poses for townsfolk (body space: x right, y up, z forward), blended in by poseK.
// The club's beat (set by the game from the music each frame): dancers move on it.
export const BEAT = { phase: 0, n: 0 };
// bounce: down on the beat, up between; every upper-body part drops with it, knees bend
const bounce = (n, k = 1) => {
  const dn = Math.pow(0.5 + 0.5 * Math.cos(BEAT.phase * Math.PI * 2), 1.6) * k;
  const R = REST[n]; if (!R) return null;
  if (n === 'lKnee' || n === 'rKnee') return [R[0], R[1] - 0.03 * dn, R[2] + 0.07 * dn];
  if (n.endsWith('Foot')) return null;
  return [R[0], R[1] - 0.055 * dn - (n === 'head' ? 0.02 * dn : 0), R[2] + (n === 'head' ? 0.05 * dn : 0)];
};
const beatT = () => BEAT.n + BEAT.phase;
const DANCE = {
  // a fist pumped up on every beat
  pump: n => { const dn = 0.5 + 0.5 * Math.cos(BEAT.phase * Math.PI * 2);
    if (n === 'rHand') return [0.17, 1.62 + 0.33 * dn, 0.18]; if (n === 'rElbow') return [0.3, 1.5 + 0.12 * dn, 0.06];
    if (n === 'lHand') return [-0.24, 1.0 - 0.05 * dn, 0.16]; return bounce(n); },
  // hands in front, swaying over two beats
  sway: n => { const s = Math.sin(beatT() * Math.PI);
    if (n === 'lHand') return [-0.2 + 0.13 * s, 1.24 + 0.06 * Math.abs(s), 0.3]; if (n === 'rHand') return [0.2 + 0.13 * s, 1.24 + 0.06 * Math.abs(s), 0.3];
    if (n === 'lElbow') return [-0.27 + 0.07 * s, 1.14, 0.14]; if (n === 'rElbow') return [0.27 + 0.07 * s, 1.14, 0.14];
    const b = bounce(n, 0.6); if (b && !/Knee/.test(n)) b[0] += (n === 'pelvis' ? -0.035 : 0.03) * s; return b; },
  // both hands up, waving
  up: n => { const s = Math.sin(beatT() * Math.PI);
    if (n === 'lHand') return [-0.27 + 0.07 * s, 1.95, 0.08]; if (n === 'rHand') return [0.27 + 0.07 * s, 1.95, 0.08];
    if (n === 'lElbow') return [-0.33, 1.66, 0.04]; if (n === 'rElbow') return [0.33, 1.66, 0.04]; return bounce(n); },
  // running man: arms swinging, alternate beats
  shuffle: n => { const s = Math.sin(beatT() * Math.PI);
    if (n === 'lHand') return [-0.17, 1.12 + 0.1 * s, 0.24 + 0.16 * s]; if (n === 'rHand') return [0.17, 1.12 - 0.1 * s, 0.24 - 0.16 * s];
    if (n === 'lElbow') return [-0.27, 1.12, 0.02 + 0.08 * s]; if (n === 'rElbow') return [0.27, 1.12, 0.02 - 0.08 * s];
    if (n === 'lKnee') return [-0.1, 0.56, 0.06 + 0.07 * Math.max(0, s)]; if (n === 'rKnee') return [0.1, 0.56, 0.06 + 0.07 * Math.max(0, -s)];
    return bounce(n, 0.8); },
};
const hold3 = [0, 0, 0];   // [club2]
export const HOLD = { fn: null, head: null };   // [club2] a glass in the hand: drinks.js says where the arm (and, sipping, the head) goes
const POSES = {
  pump: DANCE.pump, sway: DANCE.sway, up: DANCE.up, shuffle: DANCE.shuffle,
  // the DJ: a hand holding the headphones to one ear, the other on the mixer
  dj: (n, t) => { if (n === 'lHand') return [-0.15, 1.7, -0.01]; if (n === 'lElbow') return [-0.33, 1.58, 0.06];
    if (n === 'rHand') return [0.08 + Math.sin(t * 1.1) * 0.1, 1.03, 0.42 + Math.sin(t * 0.7) * 0.04]; if (n === 'rElbow') return [0.24, 1.13, 0.16];
    return bounce(n, 0.7); },
  // behind the bar: wiping it down
  wipe: (n, t) => { if (n === 'rHand') return [0.1 + Math.sin(t * 3.2) * 0.12, 1.0, 0.46 + Math.cos(t * 3.2) * 0.05]; if (n === 'rElbow') return [0.24, 1.1, 0.2];
    if (n === 'lHand') return [-0.14, 1.0, 0.4]; if (n === 'lElbow') return [-0.24, 1.1, 0.16]; return null; },
  // the bouncer: arms folded
  folded: n => ({ lHand: [0.13, 1.24, 0.2], rHand: [-0.13, 1.27, 0.22], lElbow: [-0.25, 1.2, 0.14], rElbow: [0.25, 1.22, 0.14] })[n],
  // a drink to the mouth
  drink: (n, t) => { const up = Math.max(0, Math.sin(t * 0.6)) > 0.85; if (n === 'rHand') return up ? [0.05, 1.6, 0.16] : [0.12, 1.08, 0.4]; if (n === 'rElbow') return [0.24, up ? 1.32 : 1.12, 0.16]; return null; },
  handsUp: (n, t) => ({ lHand: [-0.22, 1.97 + Math.sin(t * 19) * 0.008, 0.06], rHand: [0.22, 1.97 + Math.sin(t * 17 + 1) * 0.008, 0.06], lElbow: [-0.33, 1.67, 0.02], rElbow: [0.33, 1.67, 0.02], head: [0, 1.67, -0.02] })[n],
  cower: (n, t) => ({
    head: [0, 1.0, 0.3], neck: [0, 0.94, 0.24], chest: [0, 0.8, 0.22], lSh: [-0.18, 0.9, 0.2], rSh: [0.18, 0.9, 0.2],
    pelvis: [0, 0.56, -0.1], lHip: [-0.1, 0.54, -0.1], rHip: [0.1, 0.54, -0.1], lKnee: [-0.14, 0.52, 0.3], rKnee: [0.14, 0.52, 0.3],
    lHand: [-0.07, 1.1 + Math.sin(t * 23) * 0.01, 0.26], rHand: [0.07, 1.1 + Math.sin(t * 21) * 0.01, 0.26], lElbow: [-0.2, 0.98, 0.4], rElbow: [0.2, 0.98, 0.4] })[n],
  warm: (n, t) => ({ lHand: [-0.1, 1.02 + Math.sin(t * 0.9) * 0.02, 0.44], rHand: [0.1, 1.02 + Math.sin(t * 0.9 + 2) * 0.02, 0.44], lElbow: [-0.2, 1.08, 0.18], rElbow: [0.2, 1.08, 0.18] })[n],
  wave: (n, t) => ({ rHand: [0.3 + Math.sin(t * 9) * 0.1, 1.84, 0.12], rElbow: [0.34, 1.52, 0.06] })[n],
  lean: (n, t) => ({ lHand: [-0.24, 1.07, 0.42], rHand: [0.24, 1.07, 0.42], lElbow: [-0.27, 1.17, 0.17], rElbow: [0.27, 1.17, 0.17], chest: [0, 1.29, 0.16], head: [0, 1.66, 0.08] })[n],
  browse: (n, t) => ({ rHand: [0.12 + Math.sin(t * 0.7) * 0.06, 1.28 + Math.sin(t * 0.5) * 0.08, 0.44], rElbow: [0.22, 1.14, 0.2], head: [0.02, 1.65, 0.07] })[n],   // reaching along a shelf
  pay: (n, t) => ({ rHand: [0.07, 1.1, 0.42], rElbow: [0.21, 1.08, 0.16], lHand: [-0.05, 1.12, 0.36], lElbow: [-0.2, 1.08, 0.12] })[n],
  phone: (n, t) => ({ rHand: [0.07, 1.3, 0.3], rElbow: [0.2, 1.08, 0.1], lHand: [-0.02, 1.27, 0.3], lElbow: [-0.18, 1.07, 0.1], head: [0, 1.65, 0.07] })[n],
  // sat on a sofa: the seat is about 0.45 m up, the root is the backside, feet out in front
  sit: (n, t) => sitPose(n, t, 0), sitdrink: (n, t) => sitPose(n, t, 1), sitchat: (n, t) => sitPose(n, t, 2),
  // leaning on the balcony rail, forearms on it, looking down at the floor
  rail: (n, t) => ({ lHand: [-0.17, 1.08, 0.5], rHand: [0.17, 1.08, 0.5], lElbow: [-0.27, 1.07, 0.25], rElbow: [0.27, 1.07, 0.25], chest: [0, 1.25, 0.24], neck: [0, 1.43, 0.17], head: [0, 1.58, 0.27 + Math.sin(t * 0.4) * 0.02] })[n],
  // at a washbasin: hands in the sink, looking at the mirror now and then
  sink: (n, t) => ({ lHand: [-0.09 + Math.sin(t * 5) * 0.03, 0.9, 0.42], rHand: [0.09 - Math.sin(t * 5) * 0.03, 0.9, 0.42], lElbow: [-0.24, 1.03, 0.2], rElbow: [0.24, 1.03, 0.2], chest: [0, 1.27, 0.17], head: [0, 1.62, Math.sin(t * 0.3) > 0.4 ? 0.06 : 0.16] })[n],
  // talking: one hand making the point
  chat: (n, t) => { const g = Math.sin(t * 2.3) * Math.max(0, Math.sin(t * 0.37));
    if (n === 'rHand') return [0.16 + g * 0.06, 1.16 + g * 0.1, 0.34]; if (n === 'rElbow') return [0.25, 1.1, 0.12]; if (n === 'head') return [Math.sin(t * 0.5) * 0.03, 1.68, 0.03]; return null; },
};
// ---- poses with a third argument: the body itself (where to reach, whose turn it is, man or woman)
// low behind cover: knees down, back bent, head up over it
const lowBody = (n, drop = 0.36, fwd = 0.08) => {
  switch (n) {
    case 'pelvis': return [0, 0.6, -0.08]; case 'lHip': return [-0.1, 0.58, -0.07]; case 'rHip': return [0.1, 0.58, -0.07];
    case 'lKnee': return [-0.15, 0.48, 0.3]; case 'rKnee': return [0.15, 0.3, 0.14];   // (right knee nearly down)
    case 'lFoot': return [-0.15, 0.07, 0.22]; case 'rFoot': return [0.14, 0.07, -0.26];
  }
  const R = REST[n]; return R ? [R[0], R[1] - drop, R[2] + fwd] : null;
};
// the arm reaching for a point (body space), elbow out and back of it
const reachArm = (n, r, side = 1) => {
  if (n === (side > 0 ? 'rHand' : 'lHand')) return r;
  if (n === (side > 0 ? 'rElbow' : 'lElbow')) return [(side * 0.24 + r[0]) / 2 + side * 0.08, (1.3 + r[1]) / 2, (r[2] - 0.02) / 2 - 0.04];
  return undefined;
};
const POSES3 = {
  crouch: (n, t, d) => lowBody(n),
  // ducking from fire: low, hands up round the head
  duck: (n, t, d) => n === 'lHand' ? [-0.1, 1.24, 0.22] : n === 'rHand' ? [0.1, 1.24, 0.22] : n === 'lElbow' ? [-0.22, 1.08, 0.26] : n === 'rElbow' ? [0.22, 1.08, 0.26] : n === 'head' ? [0, 1.2, 0.2] : lowBody(n, 0.42, 0.14),
  // bending down for something on the floor: d.reach is where (body space)
  pickup: (n, t, d) => {
    const r = d?.reach ?? [0.15, 0.1, 0.45];
    switch (n) {
      case 'pelvis': return [0, 0.74, -0.14]; case 'lHip': return [-0.1, 0.72, -0.12]; case 'rHip': return [0.1, 0.72, -0.12];
      case 'lKnee': return [-0.14, 0.5, 0.2]; case 'rKnee': return [0.14, 0.46, 0.26];
      case 'chest': return [0, 1.02, 0.3]; case 'neck': return [0, 1.14, 0.4]; case 'head': return [0, 1.2, 0.52];
      case 'lSh': return [-0.18, 1.1, 0.34]; case 'rSh': return [0.18, 1.1, 0.34];
      case 'lHand': return [-0.14, 0.64, 0.3]; case 'lElbow': return [-0.24, 0.84, 0.28];   // a hand on the knee
      case 'rHand': return r; case 'rElbow': return [(0.18 + r[0]) / 2 + 0.07, (1.1 + r[1]) / 2 + 0.06, (0.34 + r[2]) / 2];
    }
    return null; },
  // a hand going to a point (the hip to draw or holster, out to take something)
  reach: (n, t, d) => { const a = reachArm(n, d?.reach ?? [0.22, 0.96, -0.02]); if (a !== undefined) return a; if (n === 'head') return [0.02, 1.64, 0.06]; return null; },
  // looking a gun over: held up in front, turned this way and that, the other hand checking it
  inspect: (n, t, d) => { const k = d?.pkT ?? 0, chk = k > 0.8 && k < 1.3;
    switch (n) {
      case 'rHand': return [0.07 + Math.sin(t * 1.3) * 0.02, 1.2, 0.36]; case 'rElbow': return [0.24, 1.08, 0.12];
      case 'lHand': return chk ? [0.02, 1.25, 0.32] : [-0.05, 1.17, 0.33]; case 'lElbow': return [-0.22, 1.08, 0.14];
      case 'head': return [0.02, 1.6, 0.1]; case 'neck': return [0, 1.48, 0.04]; }
    return null; },
  // a fresh magazine: the off hand down to the belt, up into the grip, then racking the slide
  reload: (n, t, d) => { const k = d?.relK ?? 0;
    switch (n) {
      case 'rHand': return [0.06, 1.18, 0.34]; case 'rElbow': return [0.24, 1.07, 0.12];
      case 'lHand': return k < 0.35 ? [-0.16, 0.96, 0.06] : k < 0.72 ? [0.05, 1.08, 0.32] : [0.03, 1.25, 0.3 - Math.sin((k - 0.72) / 0.28 * Math.PI) * 0.06];
      case 'lElbow': return k < 0.35 ? [-0.26, 1.12, -0.04] : [-0.2, 1.06, 0.12];
      case 'head': return [0.02, 1.62, 0.08]; }
    return d?.low ? lowBody(n) : null; },
  // at the bar, trying to get served: leaning on it, a hand up
  order: (n, t, d) => { const w = Math.sin(t * 0.9) > 0.3;
    switch (n) { case 'lHand': return [-0.2, 1.07, 0.44]; case 'lElbow': return [-0.27, 1.16, 0.18];
      case 'rHand': return w ? [0.2 + Math.sin(t * 6) * 0.02, 1.52, 0.42] : [0.2, 1.07, 0.44]; case 'rElbow': return w ? [0.28, 1.32, 0.2] : [0.27, 1.16, 0.18];
      case 'chest': return [0, 1.29, 0.15]; }
    return null; },
  // behind the bar: pouring, then handing it over
  pour: (n, t, d) => ({ rHand: [0.1, 1.16 - Math.max(0, Math.sin(t * 1.6)) * 0.06, 0.4], rElbow: [0.26, 1.18, 0.14], lHand: [-0.06, 1.04, 0.42], lElbow: [-0.22, 1.08, 0.16], head: [0, 1.62, 0.09] })[n] ?? null,
  serve: (n, t, d) => ({ rHand: [0.1, 1.12, 0.62], rElbow: [0.24, 1.2, 0.3], chest: [0, 1.29, 0.16] })[n] ?? null,
  // chatting someone up: leaning in, a hand on their arm, a laugh now and then
  flirt: (n, t, d) => { const laugh = Math.sin(t * 0.8 + (d?.time0 ?? 0)) > 0.75;
    switch (n) {
      case 'rHand': return [0.08 + Math.sin(t * 1.7) * 0.03, 1.2, 0.42]; case 'rElbow': return [0.23, 1.12, 0.18];
      case 'lHand': return d?.female ? [-0.08, 1.48, 0.12] : [-0.21, 0.98, -0.03]; case 'lElbow': return d?.female ? [-0.26, 1.32, 0.04] : [-0.31, 1.12, -0.06];   // her hand in her hair; his on his hip
      case 'head': return laugh ? [0.03, 1.67, -0.03 + Math.sin(t * 13) * 0.01] : [0.05, 1.66, 0.08];
      case 'chest': return [0, 1.3, 0.13]; }
    return null; },
  // a kiss: leaning in, holding each other (her hands up round his neck, his round her waist)
  kiss: (n, t, d) => { const f = d?.female;
    switch (n) {
      case 'chest': return [0, 1.3, 0.15]; case 'neck': return [0, 1.5, 0.14]; case 'head': return [0, 1.65 - (f ? 0 : 0.03), 0.19];
      case 'lHand': return f ? [-0.1, 1.53, 0.34] : [-0.16, 1.1, 0.36]; case 'rHand': return f ? [0.1, 1.53, 0.34] : [0.16, 1.1, 0.36];
      case 'lElbow': return f ? [-0.26, 1.38, 0.2] : [-0.27, 1.14, 0.17]; case 'rElbow': return f ? [0.26, 1.38, 0.2] : [0.27, 1.14, 0.17]; }
    return null; },
  // slow dancing as a couple: swaying on the beat, holding each other
  couple: (n, t, d) => { const f = d?.female, sw = Math.sin((BEAT.n + BEAT.phase) * Math.PI * 0.5) * 0.045;
    let r;
    switch (n) {
      case 'lHand': r = f ? [-0.14, 1.45, 0.3] : [-0.16, 1.1, 0.33]; break; case 'rHand': r = f ? [0.14, 1.45, 0.3] : [0.16, 1.1, 0.33]; break;
      case 'lElbow': r = f ? [-0.27, 1.3, 0.16] : [-0.27, 1.14, 0.15]; break; case 'rElbow': r = f ? [0.27, 1.3, 0.16] : [0.27, 1.14, 0.15]; break;
      case 'head': r = [0, 1.67, 0.08]; break;
      default: r = bounce(n, 0.45); }
    if (r && !n.endsWith('Foot') && !n.endsWith('Knee')) r = [r[0] + sw * (n === 'pelvis' ? -0.6 : 1), r[1], r[2]];
    return r; },
  // a proper laugh
  laugh: (n, t, d) => ({ head: [0, 1.66, -0.05 + Math.sin(t * 14) * 0.012], lHand: [-0.07, 1.06, 0.2], rHand: [0.09, 1.1, 0.22], lElbow: [-0.24, 1.08, 0.06], rElbow: [0.25, 1.1, 0.06], chest: [0, 1.3, 0.06] })[n] ?? null,
  // bored: checking the time
  watch: (n, t, d) => ({ lHand: [-0.05, 1.2, 0.3], lElbow: [-0.23, 1.1, 0.1], head: [-0.02, 1.62, 0.08] })[n] ?? null,
  // security: hands clasped in front, feet apart, looking about
  guard: (n, t, d) => ({ lHand: [-0.02, 0.98, 0.22], rHand: [0.03, 0.97, 0.23], lElbow: [-0.25, 1.1, 0.1], rElbow: [0.25, 1.1, 0.1], lFoot: [-0.17, 0.07, 0], rFoot: [0.17, 0.07, 0], head: [Math.sin(t * 0.37) * 0.04, 1.68, 0.01] })[n] ?? null,
};
for (const k in POSES3) POSES[k] = POSES3[k];
function sitPose(n, t, act) {
  const L = { pelvis: [0, 0.56, -0.04], lHip: [-0.1, 0.53, 0], rHip: [0.1, 0.53, 0], lKnee: [-0.13, 0.53, 0.42], rKnee: [0.13, 0.53, 0.42], lFoot: [-0.15, 0.07, 0.5], rFoot: [0.15, 0.07, 0.5] }[n];
  if (L) return L;
  const up = act === 1 && Math.sin(t * 0.55) > 0.82, g = act === 2 ? Math.sin(t * 2.1) * Math.max(0, Math.sin(t * 0.33)) : 0;
  switch (n) {
    case 'lHand': return [-0.16, 0.62, 0.3];
    case 'lElbow': return [-0.24, 0.8, 0.06];
    case 'rHand': return up ? [0.05, 1.18, 0.12] : act === 1 ? [0.18, 0.78, 0.32] : [0.16 + g * 0.06, 0.66 + g * 0.16, 0.3 + g * 0.05];
    case 'rElbow': return up ? [0.22, 0.92, 0.1] : [0.24, 0.8, 0.06];
  }
  const R = REST[n]; return R ? [R[0], R[1] - 0.42, R[2] - 0.05 + (n === 'head' ? 0.04 : 0)] : null;
}
const RADIUS = { head: 0.11, neck: 0.07, chest: 0.1, pelvis: 0.1, lFoot: 0.06, rFoot: 0.06 };
const TORSO = ['neck', 'chest', 'lSh', 'rSh', 'pelvis', 'lHip', 'rHip'];
// [name, proximal, distal, radius, hit points, is leg]
const BONES = [
  ['head', 'neck', 'head', 0.12, 2, false],
  ['lUpperArm', 'lSh', 'lElbow', 0.05, 3, false], ['lForearm', 'lElbow', 'lHand', 0.042, 3, false],
  ['rUpperArm', 'rSh', 'rElbow', 0.05, 3, false], ['rForearm', 'rElbow', 'rHand', 0.042, 3, false],
  ['lThigh', 'lHip', 'lKnee', 0.07, 4, true], ['lShin', 'lKnee', 'lFoot', 0.055, 3, true],
  ['rThigh', 'rHip', 'rKnee', 0.07, 4, true], ['rShin', 'rKnee', 'rFoot', 0.055, 3, true],
];
// joint limits: keep these pairs at least this far apart
const LIMITS = [
  ['head', 'chest', 0.3], ['head', 'lSh', 0.24], ['head', 'rSh', 0.24],
  ['lHand', 'lSh', 0.2], ['rHand', 'rSh', 0.2], ['lElbow', 'chest', 0.16], ['rElbow', 'chest', 0.16],
  ['lFoot', 'lHip', 0.35], ['rFoot', 'rHip', 0.35], ['lKnee', 'rKnee', 0.13], ['lFoot', 'rFoot', 0.12],
  ['lKnee', 'chest', 0.3], ['rKnee', 'chest', 0.3],
];

const SHIRTS = [0x3b6fb5, 0xb5483b, 0x3f9b62, 0xc9a227, 0x7a4fb0, 0xd9772b, 0x4aa7b8];
const SKIN = 0xdcb58f, PANTS = 0x2e3b52, GORE_COL = new THREE.Color(0x5e0000);
const UP = new THREE.Vector3(0, 1, 0);
const geoCache = {};
const capsule = (r, len) => geoCache[r + '_' + len.toFixed(2)] ??= new THREE.CapsuleGeometry(r, len, 3, 8);
const headGeo = new THREE.SphereGeometry(0.115, 14, 10);
const fineHeadGeo = new THREE.SphereGeometry(0.1155, 40, 28);   // [gore2] for wounds on a beaten head
const torsoGeo = new THREE.BoxGeometry(0.4, 0.6, 0.21);

// ---------------------------------------------------------------- realistic body parts
// (used when REAL is on) A torso shaped like one: broad shoulders, narrower
// waist, hips; rounded-rectangle cross-section, flat enough at the front that
// wounds sit on it. Same footprint as the old box: x ±0.2, y ±0.3, z ±0.105.
function torsoHalfW(y) {
  const u = (y + 0.3) / 0.6;   // 0 hips .. 1 top of the shoulders
  let w = u < 0.3 ? 0.183 - 0.07 * Math.sin(u / 0.3 * Math.PI / 2) * 0.33   // hips narrowing to the waist
    : u < 0.72 ? 0.16 + 0.04 * ((u - 0.3) / 0.42) ** 1.3                      // waist widening to the chest
      : 0.2 + 0.006 * Math.sin((u - 0.72) / 0.16 * Math.PI / 2);              // chest to shoulders
  if (u > 0.86) w *= 0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2));   // round over the shoulders
  return w;
}
function torsoHalfD(y) {
  const u = (y + 0.3) / 0.6;
  let d = 0.105;
  if (u > 0.82) d *= 0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2));
  if (u < 0.3) d *= 1 + 0.12 * (1 - u / 0.3);   // the belly and backside fill out toward the hips
  return d;
}
// the part of the torso between y0..y1 and x0..x1, moved by (sx, sy)
function shapedTorso(y0 = -0.3, y1 = 0.3, x0 = -1, x1 = 1, sx = 0, sy = 0, wf = torsoHalfW, df = torsoHalfD) {
  const RINGS = 26, SEG = 36, n = 3.2, pos = [], uv = [], idx = [];
  for (let j = 0; j <= RINGS; j++) {
    const y = y0 + (y1 - y0) * j / RINGS, a = wf(y), b = df(y);
    for (let i = 0; i <= SEG; i++) {
      const th = i / SEG * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      let x = a * Math.sign(c) * Math.abs(c) ** (2 / n), z = b * Math.sign(sn) * Math.abs(sn) ** (2 / n);
      x = Math.max(x0, Math.min(x1, x));
      pos.push(x + sx, y + sy, z); uv.push(i / SEG * 3, (y + 0.3) / 0.6 * 2);   // v from the hips, so cut halves keep their part of the picture
    }
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEG; i++) {
    const a = j * (SEG + 1) + i, b = a + SEG + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);   // wound so the faces point outward
  }
  // close top and bottom
  for (const [j, flip] of [[0, true], [RINGS, false]]) {
    const y = y0 + (y1 - y0) * j / RINGS, centre = pos.length / 3;
    pos.push(Math.max(x0, Math.min(x1, 0)) + sx, y + sy, 0); uv.push(0.75, (y + 0.3) / 0.6 * 2);
    for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i; flip ? idx.push(centre, a, a + 1) : idx.push(centre, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const realTorsoGeo = shapedTorso();
// [v70] points round the trunk's surface (its own space), for keeping it out of the floor
const TORSO_HULL = []; for (const u of [0.08, 0.25, 0.42, 0.6, 0.78]) { const y = -0.3 + 0.6 * u, a = torsoHalfW(y), b = torsoHalfD(y); for (let i = 0; i < 14; i++) { const th = i / 14 * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th); TORSO_HULL.push([a * Math.sign(c) * Math.abs(c) ** 0.625, y, b * Math.sign(sn) * Math.abs(sn) ** 0.625]); } }
const FLOOR_LIFT = new Float32Array(7);
// A bare, muscled trunk for the street fighters: pecs, abs, obliques, the spine groove and
// shoulder blades shaded into a picture that wraps the torso (u: round from the right side,
// front at 0.25, left 0.5, back 0.75; v: hips at the bottom, collar at the top).
let _muscleTex = null;
function muscleTex() {
  if (_muscleTex) return _muscleTex;
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgb(232,232,232)'; g.fillRect(0, 0, W, H);
  const X = u => u * W, Y = ty => (1 - (ty + 0.3) / 0.6) * H;   // ty = torso y (-0.3 .. 0.3)
  const soft = (fn, col, blur, lw) => { g.save(); g.filter = `blur(${blur}px)`; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; fn(); g.restore(); };
  const fx = 0.25 * W, bx = 0.75 * W, sx = W / 3.3;   // front and back centres, px per metre-ish across
  // pecs: a heavy shadow under each, lighter over the top
  for (const m of [-1, 1]) {
    soft(() => { g.beginPath(); g.ellipse(fx + m * 0.085 * sx * 3, Y(0.12), 0.1 * sx * 3, 0.07 * H * 1.6, 0, 0, Math.PI * 2); g.fill(); }, 'rgba(255,255,255,0.55)', 14, 0);
    soft(() => { g.beginPath(); g.moveTo(fx + m * 0.01 * sx * 3, Y(0.07)); g.quadraticCurveTo(fx + m * 0.1 * sx * 3, Y(0.02), fx + m * 0.19 * sx * 3, Y(0.13)); g.stroke(); }, 'rgba(120,96,84,0.75)', 6, 14);
    // nipples
    soft(() => { g.beginPath(); g.arc(fx + m * 0.105 * sx * 3, Y(0.085), 7, 0, Math.PI * 2); g.fill(); }, 'rgba(140,90,80,0.7)', 2, 0);
    // serratus / obliques down the sides
    for (let i = 0; i < 3; i++) soft(() => { g.beginPath(); g.moveTo(fx + m * 0.17 * sx * 3, Y(0.02 - i * 0.045)); g.lineTo(fx + m * 0.135 * sx * 3, Y(-0.005 - i * 0.045)); g.stroke(); }, 'rgba(130,104,92,0.5)', 4, 6);
    soft(() => { g.beginPath(); g.moveTo(fx + m * 0.15 * sx * 3, Y(-0.12)); g.quadraticCurveTo(fx + m * 0.1 * sx * 3, Y(-0.22), fx + m * 0.035 * sx * 3, Y(-0.29)); g.stroke(); }, 'rgba(120,96,84,0.6)', 6, 10);   // the V at the hips
    // collarbones
    soft(() => { g.beginPath(); g.moveTo(fx + m * 0.02 * sx * 3, Y(0.255)); g.quadraticCurveTo(fx + m * 0.09 * sx * 3, Y(0.27), fx + m * 0.17 * sx * 3, Y(0.255)); g.stroke(); }, 'rgba(130,104,92,0.45)', 4, 7);
    // shoulder blades and lats on the back
    soft(() => { g.beginPath(); g.ellipse(bx + m * 0.09 * sx * 3, Y(0.15), 0.06 * sx * 3, 0.1 * H, m * 0.3, 0, Math.PI * 2); g.stroke(); }, 'rgba(130,104,92,0.4)', 8, 9);
    soft(() => { g.beginPath(); g.moveTo(bx + m * 0.17 * sx * 3, Y(0.12)); g.quadraticCurveTo(bx + m * 0.12 * sx * 3, Y(-0.05), bx + m * 0.05 * sx * 3, Y(-0.2)); g.stroke(); }, 'rgba(130,104,92,0.35)', 10, 12);
  }
  // sternum and the line down the middle of the abs
  soft(() => { g.beginPath(); g.moveTo(fx, Y(0.2)); g.lineTo(fx, Y(-0.18)); g.stroke(); }, 'rgba(120,96,84,0.6)', 4, 7);
  // six-pack: three rows of blocks, lit on top, shadowed under
  for (let r = 0; r < 3; r++) for (const m of [-1, 1]) {
    const cy = 0.005 - r * 0.062, cx = fx + m * 0.045 * sx * 3;
    soft(() => { g.beginPath(); g.ellipse(cx, Y(cy), 0.038 * sx * 3, 0.024 * H * 1.4, 0, 0, Math.PI * 2); g.fill(); }, 'rgba(255,255,255,0.5)', 6, 0);
    soft(() => { g.beginPath(); g.moveTo(cx - 0.035 * sx * 3, Y(cy - 0.03)); g.quadraticCurveTo(cx, Y(cy - 0.036), cx + 0.035 * sx * 3, Y(cy - 0.03)); g.stroke(); }, 'rgba(120,96,84,0.55)', 3, 5);
  }
  soft(() => { g.beginPath(); g.ellipse(fx, Y(-0.2), 6, 9, 0, 0, Math.PI * 2); g.fill(); }, 'rgba(90,66,58,0.8)', 2, 0);   // navel
  // spine groove down the back
  soft(() => { g.beginPath(); g.moveTo(bx, Y(0.26)); g.lineTo(bx, Y(-0.27)); g.stroke(); }, 'rgba(120,96,84,0.55)', 6, 10);
  // a few scars and skin tone noise
  const im = g.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(im, 0, 0);
  soft(() => { g.beginPath(); g.moveTo(fx + 0.12 * sx * 3, Y(-0.05)); g.lineTo(fx + 0.19 * sx * 3, Y(-0.09)); g.stroke(); }, 'rgba(200,150,140,0.6)', 1, 3);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(1 / 3, 0.5);
  return (_muscleTex = t);
}
const wrapMat = new THREE.MeshLambertMaterial({ color: 0xe4ddcf });   // fighters' hand wraps
const realUpperGeo = shapedTorso(-0.04, 0.3, -1, 1, 0, -0.13), realLowerGeo = shapedTorso(-0.3, -0.06, -1, 1, 0, 0.18);
const realHalfR = shapedTorso(-0.3, 0.3, 0, 1, -0.1, 0), realHalfL = shapedTorso(-0.3, 0.3, -1, 0, 0.1, 0);

// limbs taper (thicker at the shoulder and hip) and swell at the biceps, thigh and calf
const limbCache = {};
function taperedLimb(r0, r1, len, bulge = 0, at = 0.35) {
  const key = [r0, r1, len, bulge, at].map(v => v.toFixed(3)).join('_');
  if (limbCache[key]) return limbCache[key];
  const pts = [];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r0), -len / 2 + Math.sin(a) * r0)); }
  for (let i = 1; i < 10; i++) {
    const t = i / 10, r = r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / 0.22) ** 2));
    pts.push(new THREE.Vector2(r, -len / 2 + t * len));
  }
  for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1), len / 2 + Math.sin(a) * r1)); }
  return limbCache[key] = new THREE.LatheGeometry(pts, 12);
}
// the stretch of a limb between t0 and t1 (0..1), rounded off at both ends
function limbPart([r0, r1, bulge, at, L], t0, t1) {
  const key = 'p' + [r0, r1, L, bulge, at, t0, t1].map(v => v.toFixed(3)).join('_');
  if (limbCache[key]) return limbCache[key];
  const R = t => r0 + (r1 - r0) * t + bulge * Math.exp(-(((t - at) / 0.22) ** 2)), len = (t1 - t0) * L, pts = [], a0 = R(t0), a1 = R(t1);
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * a0), -len / 2 + Math.sin(a) * a0)); }
  for (let i = 1; i < 8; i++) pts.push(new THREE.Vector2(R(t0 + (t1 - t0) * i / 8), -len / 2 + i / 8 * len));
  for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * a1), len / 2 + Math.sin(a) * a1)); }
  return limbCache[key] = new THREE.LatheGeometry(pts, 14);
}
// [radius at the joint nearer the body, radius at the far end, swelling, where it swells]
const LIMB_SHAPE = {
  lUpperArm: [1.0, 0.82, 0.008, 0.4], rUpperArm: [1.0, 0.82, 0.008, 0.4],
  lForearm: [1.05, 0.72, 0.006, 0.25], rForearm: [1.05, 0.72, 0.006, 0.25],
  lThigh: [0.98, 0.78, 0.008, 0.3], rThigh: [0.98, 0.78, 0.008, 0.3],
  lShin: [0.95, 0.66, 0.012, 0.28], rShin: [0.95, 0.66, 0.012, 0.28],
};

// join several geometries (each already placed) into one
function merge(list) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const base = pos.length / 3, p = g.attributes.position, nm = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(nm.getX(i), nm.getY(i), nm.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const placed = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  geo.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));

// ---- clothes, hair and shoe detail (all painted here, small, and shared by everyone)
// Pictures are pale grey: they multiply into each person's own colours.
const paint = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const blurDo = (g, px, fn) => { g.save(); g.filter = `blur(${px}px)`; fn(); g.restore(); };
// a fine woven grain over a base tone
function weave(g, w, h, base, r, twill = 0) {
  g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.25; i++) { const v = base + (r() - 0.5) * 34 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w | 0, r() * h | 0, 1, 1 + (r() * 2 | 0)); }
  g.globalAlpha = 0.07; g.fillStyle = '#000';
  if (twill) for (let i = -h; i < w; i += 3) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h * twill, 0); g.lineTo(i + h * twill + 1, 0); g.lineTo(i + 1, h); g.fill(); }
  else for (let i = 0; i < h; i += 2) g.fillRect(0, i, w, 1);
  g.globalAlpha = 1;
}
// a seam: a shaded fold with a row of stitches beside it
function seam(g, pts, r, dark = 0.22, stitch = 0.35, lw = 1.6) {
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = `rgba(0,0,0,${dark})`; g.lineWidth = lw; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  g.strokeStyle = `rgba(255,255,255,${dark * 0.6})`; g.lineWidth = 0.8; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x + 1.2, y + 0.6) : g.moveTo(x + 1.2, y + 0.6)); g.stroke();
  if (stitch) { g.setLineDash([2, 2]); g.strokeStyle = `rgba(0,0,0,${stitch})`; g.lineWidth = 0.7; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x - 2.4, y) : g.moveTo(x - 2.4, y)); g.stroke(); }
  g.restore();
}
const clothCanvasTex = (cv, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; };
// The shirt round the trunk: u round from the right side (front 0.25, left 0.5, back 0.75), v hips to collar.
// kinds: tee, shirt (buttoned, collar, pocket), polo; for women top (scoop neck), vneck
const SHIRT_KINDS = ['tee', 'shirt', 'polo'], TOP_KINDS = ['top', 'vneck', 'top'];
const shirtCache = {};
function shirtTex(kind) {
  if (shirtCache[kind]) return shirtCache[kind];
  const r = seeded(kind.length * 977 + kind.charCodeAt(0));
  const cv = paint(512, 256, (g, W, H) => {
    weave(g, W, H, 224, r);
    const X = u => u * W, Y = ty => (1 - (ty + 0.3) / 0.6) * H, F = 0.25, B = 0.75;
    // folds: drape from the armpits toward the waist, bunching above the belt, creases across the back
    blurDo(g, 5, () => {
      g.lineCap = 'round';
      for (const m of [-1, 1]) for (const c of [F, B]) {
        g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = 9;
        g.beginPath(); g.moveTo(X(c + m * 0.2), Y(0.16)); g.quadraticCurveTo(X(c + m * 0.14), Y(0.0), X(c + m * 0.11), Y(-0.17)); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 7;
        g.beginPath(); g.moveTo(X(c + m * 0.17), Y(0.17)); g.quadraticCurveTo(X(c + m * 0.11), Y(0.02), X(c + m * 0.08), Y(-0.15)); g.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const y = -0.2 - i * 0.017;
        g.strokeStyle = `rgba(0,0,0,${0.07 + i * 0.02})`; g.lineWidth = 3;
        g.beginPath(); for (let u = 0; u <= 1.001; u += 0.02) { const yy = Y(y + 0.004 * Math.sin(u * 60 + i * 2)); u ? g.lineTo(X(u), yy) : g.moveTo(X(u), yy); } g.stroke();
      }
      // under the arms the cloth is in shadow
      for (const c of [0, 0.5, 1]) { g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.ellipse(X(c), Y(0.2), 22, 28, 0, 0, Math.PI * 2); g.fill(); }
    });
    // side seams
    for (const u of [0, 0.5, 1]) seam(g, [[X(u), Y(0.24)], [X(u), Y(-0.3)]], r, 0.2, 0);
    const fem = kind === 'top' || kind === 'vneck';
    // neckline at the top of the front, and the band round the back of the neck
    const neckDip = kind === 'vneck' ? 0.1 : kind === 'top' ? 0.07 : 0.03, nw = fem ? 0.09 : 0.065;
    if (kind === 'vneck') {
      for (const m of [-1, 1]) seam(g, [[X(F + m * nw), Y(0.3)], [X(F), Y(0.3 - neckDip)]], r, 0.32, 0.3, 2.2);
    } else {
      const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; pts.push([X(F + t * nw), Y(0.3 - neckDip * (1 - t * t))]); }
      seam(g, pts, r, 0.3, kind === 'tee' || fem ? 0.3 : 0, 2.2);
      if (kind === 'tee') { const p2 = pts.map(([x, y]) => [x, y + 5]); seam(g, p2, r, 0.12, 0.25, 1.2); }   // ribbed band
    }
    seam(g, [[X(B - 0.08), Y(0.288)], [X(B), Y(0.282)], [X(B + 0.08), Y(0.288)]], r, 0.2, 0.25);
    if (kind === 'shirt' || kind === 'polo') {
      // placket with buttons down the front, and a collar lying round the neck
      const end = kind === 'shirt' ? -0.29 : 0.17;
      for (const m of [-1, 1]) seam(g, [[X(F + m * 0.014), Y(0.29)], [X(F + m * 0.014), Y(end)]], r, 0.22, 0.3, 1.2);
      for (let y = 0.25; y > end + 0.02; y -= kind === 'shirt' ? 0.075 : 0.045) {
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(X(F), Y(y) + 0.8, 3.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgb(246,246,244)'; g.beginPath(); g.arc(X(F), Y(y), 2.8, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,.3)'; for (const d of [-0.8, 0.8]) { g.beginPath(); g.arc(X(F) + d, Y(y), 0.55, 0, Math.PI * 2); g.fill(); }
      }
      for (const m of [-1, 1]) {
        const tip = kind === 'shirt' ? 0.235 : 0.245;
        g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.moveTo(X(F + m * 0.006), Y(0.3) + 2); g.lineTo(X(F + m * 0.05), Y(tip) + 3); g.lineTo(X(F + m * 0.09), Y(0.29) + 2); g.closePath(); g.fill();
        g.fillStyle = 'rgb(232,232,232)'; g.beginPath(); g.moveTo(X(F + m * 0.006), Y(0.3)); g.lineTo(X(F + m * 0.05), Y(tip)); g.lineTo(X(F + m * 0.09), Y(0.29)); g.lineTo(X(F + m * 0.09), Y(0.3)); g.closePath(); g.fill();
        seam(g, [[X(F + m * 0.006), Y(0.3)], [X(F + m * 0.05), Y(tip)], [X(F + m * 0.09), Y(0.29)]], r, 0.35, 0.25, 1.4);
      }
      seam(g, [[X(B - 0.11), Y(0.3)], [X(B + 0.11), Y(0.3)]], r, 0.3, 0, 3);   // collar round the back
      if (kind === 'shirt') {
        seam(g, [[X(B - 0.2), Y(0.19)], [X(B), Y(0.175)], [X(B + 0.2), Y(0.19)]], r, 0.18, 0.3);   // yoke across the back
        const pu = F + 0.08, py = 0.15;   // a pocket on the left of the chest
        seam(g, [[X(pu - 0.03), Y(py)], [X(pu - 0.03), Y(py - 0.07)], [X(pu), Y(py - 0.08)], [X(pu + 0.03), Y(py - 0.07)], [X(pu + 0.03), Y(py)]], r, 0.22, 0.3, 1.2);
        seam(g, [[X(pu - 0.03), Y(py)], [X(pu + 0.03), Y(py)]], r, 0.2, 0.3, 1);
      }
    }
    if (fem) for (const m of [-1, 1]) seam(g, [[X(F + m * 0.11), Y(0.27)], [X(F + m * 0.075), Y(0.12)], [X(F + m * 0.07), Y(-0.05)], [X(F + m * 0.075), Y(-0.29)]], r, 0.12, 0.2, 1.2);   // shaped seams down the front
    // keep the very top and bottom rows plain (the caps of the trunk sample them)
    g.fillStyle = 'rgb(222,222,222)'; g.fillRect(0, 0, W, 2); g.fillRect(0, H - 2, W, 2);
  });
  return (shirtCache[kind] = clothCanvasTex(cv, 1 / 3, 0.5));
}
// Limbs: u round the limb (back 0, the body's right 0.25, front 0.5, left 0.75), v from the joint nearer the
// body (0) to the far end (1); the straight part runs v 0.25..0.75, the rounded ends beyond.
const limbCacheTex = {};
function limbTex(kind) {
  if (limbCacheTex[kind]) return limbCacheTex[kind];
  const r = seeded(kind.length * 131 + kind.charCodeAt(1));
  const cv = paint(128, 256, (g, W, H) => {
    const jeans = kind.startsWith('jeans'), shin = kind.endsWith('Shin'), sleeve = kind === 'sleeve';
    weave(g, W, H, jeans ? 214 : 224, r, jeans ? 0.6 : 0);
    const V = v => v * H;
    if (jeans) {
      // worn paler down the front and over the knee, with a few whiskers
      blurDo(g, 6, () => {
        g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(W * 0.5, V(shin ? 0.3 : 0.48), 18, 60, 0, 0, Math.PI * 2); g.fill();
        if (!shin) { g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(W * (0.38 + r() * 0.08), V(0.27 + i * 0.022)); g.lineTo(W * (0.5 + r() * 0.06), V(0.29 + i * 0.022)); g.stroke(); } }
      });
      for (const u of [0.25, 0.75]) { seam(g, [[W * u, 0], [W * u, H]], r, 0.25, 0, 1.4); g.save(); g.setLineDash([2, 2]); g.strokeStyle = 'rgba(255,240,200,.55)'; g.lineWidth = 0.7; for (const d of [-2.5, 2.5]) { g.beginPath(); g.moveTo(W * u + d, 0); g.lineTo(W * u + d, H); g.stroke(); } g.restore(); }
    } else if (!sleeve) {
      // pressed trousers: a crease down the front and back, quiet seams at the sides
      for (const u of [0.5, 0, 1]) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(W * u, 0); g.lineTo(W * u, H); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.moveTo(W * u + 2, 0); g.lineTo(W * u + 2, H); g.stroke(); }
      for (const u of [0.25, 0.75]) seam(g, [[W * u, 0], [W * u, H]], r, 0.16, 0, 1.2);
    } else {
      seam(g, [[0, V(0.24)], [W, V(0.24)]], r, 0.14, 0, 1.2);   // the shoulder seam
      seam(g, [[W * 0.5, 0], [W * 0.5, V(0.7)]], r, 0.1, 0, 1);   // under the arm (faces the body when the arm hangs)
    }
    if (shin || sleeve) {
      // the hem: a turned-up edge with stitching, and the cloth bunching a little above it
      const y = V(0.7);
      blurDo(g, 3, () => { g.fillStyle = 'rgba(0,0,0,.1)'; for (let i = 0; i < 3; i++) g.fillRect(0, y - 26 + i * 8 + r() * 3, W, 3); });
      seam(g, [[0, y], [W, y]], r, 0.32, 0, 2);
      g.save(); g.setLineDash([2, 2]); g.strokeStyle = jeans ? 'rgba(255,240,200,.5)' : 'rgba(0,0,0,.3)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(0, y + 5); g.lineTo(W, y + 5); g.stroke(); g.restore();
      g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, y + 1, W, H - y);
    }
  });
  return (limbCacheTex[kind] = clothCanvasTex(cv));
}
// clothes, shoes and belts for one person; shirt/pants are the picture kinds
function dressKinds(female, muscle) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  return { shirt: female ? pick(TOP_KINDS) : muscle > 1.2 ? 'tee' : pick(SHIRT_KINDS), pants: Math.random() < (female ? 0.5 : 0.6) ? 'jeans' : 'slacks',
    shoe: female ? pick([0, 4, 2, 3]) : muscle > 1.2 ? pick([1, 1, 3]) : pick([0, 4, 4, 1, 2, 3]) };
}
// Shoes, in the shin's frame: origin at the ankle (the foot particle), +y down the shin, -z toward the toe.
// Standing, the floor is 0.06 below the ankle (SHOE_FLOOR: the foot particle rests on it at its radius). Kinds: 0 leather shoes, 1 work boots,
// 2 white trainers, 3 dark trainers, 4 black leather shoes. Each is two lofts, an upper and a sole, laid out on one small
// painted picture per kind (laces, eyelets, stitching, panels); vertex colours carry the shading.
// The upper's picture: x along the shoe (heel 0 to toe 1), y round it (0 under the foot, 0.25 the
// outside, 0.5 the top, 0.75 the inside) over the top 7/8; the sole's side wall is the bottom strip.
const SHOE_FLOOR = 0.0605, SHOE_HEEL = 0.052, SHOE_TOE = -0.212;
const SHOE_S = [0, 0.03, 0.08, 0.15, 0.22, 0.275, 0.305, 0.37, 0.45, 0.54, 0.63, 0.72, 0.8, 0.87, 0.93, 0.975, 1];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function shoeShape(kind, s) {
  const F = SHOE_FLOOR, boot = kind === 1, trainer = kind === 2 || kind === 3;
  if (kind === 4) kind = 0;   // black leather: the same shoe
  // the outline seen from above: narrow at the heel, widest across the ball, a rounded toe
  const toeT = Math.max(0, (s - 0.7) / 0.3), heelT = Math.max(0, 1 - s / 0.14);
  const W = (0.031 + 0.019 * sstep(0.04, 0.64, s) + (trainer ? 0.002 : 0)) * Math.sqrt(Math.max(0, 1 - toeT ** (trainer ? 2.2 : 2.6))) * Math.sqrt(Math.max(0, 1 - heelT * heelT));
  // the sole: flat on the floor under the heel and the ball, the toe sprung up off it
  const spring = (trainer ? 0.017 : 0.014) * Math.max(0, (s - 0.76) / 0.24) ** 1.8;
  const arch = kind === 0 ? 0.013 * sstep(0.275, 0.31, s) * (1 - sstep(0.47, 0.58, s)) : boot ? 0.007 * sstep(0.27, 0.31, s) * (1 - sstep(0.46, 0.56, s)) : 0.004 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - 0.25) / 0.35)));
  const bot = F - spring - arch;
  // how high the sole comes: a stacked heel, a thin waist and forefoot (a chunky midsole on a trainer)
  const heelH = kind === 0 ? 0.026 : boot ? 0.032 : 0.033, foreH = kind === 0 ? 0.009 : boot ? 0.015 : 0.021;
  const top = F - spring - (heelH + (foreH - heelH) * sstep(0.2, 0.62, s));
  // the upper: the heel counter and collar (hidden in the trouser leg), the instep rising to the
  // laces, the toe box falling away to the sole. A boot's shaft comes well up the shin.
  const collar = boot ? -0.072 : kind === 0 ? -0.004 : -0.008;
  const instep = F - (boot ? 0.088 : trainer ? 0.084 : 0.078);
  const toeBox = F - spring - (trainer ? 0.052 : kind === 0 ? 0.044 : 0.054);
  let up = s < 0.4 ? collar + (instep - collar) * (boot ? sstep(0.3, 0.4, s) : sstep(0.18, 0.4, s)) : instep + (toeBox - instep) * sstep(0.4, 0.9, s);
  up += (top - up) * 0.55 * toeT ** 3;   // the tip closes down toward the sole
  return { W, bot, top, up, welt: kind === 0 ? 0.0035 : boot ? 0.005 : 0.0035 };
}
function shoeGeo(kind) {
  const NA = 12, S = SHOE_S, ns = S.length, pos = [], uv = [], col = [], idx = [];
  const loft = (ring, nr, rv) => {   // ring(s) -> points [[x, y, v, shade]...], nr points; stitched along the shoe
    const base = pos.length / 3;
    for (let j = 0; j < ns; j++) {
      const s = S[j], z = SHOE_HEEL + (SHOE_TOE - SHOE_HEEL) * s, pts = ring(s);
      for (const [x, y, v, k] of pts) { pos.push(x, y, z); uv.push(s * 0.996 + 0.002, 1 - v); col.push(k, k, k); }
    }
    for (let j = 0; j < ns - 1; j++) for (let i = 0; i < nr - 1; i++) {
      const a = base + j * nr + i, b = a + nr;
      if (rv) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  // the upper: round from under the foot, up the outside, over the top, down the inside
  loft(s => {
    const { W, up, top } = shoeShape(kind, s), out = [], mid = top - (top - up) * 0.3;
    for (let i = 0; i <= NA; i++) {
      const a = i / NA, ang = a * Math.PI * 2, sx = Math.sin(ang), cy = Math.cos(ang);   // cy 1 under the foot, -1 on top
      const x = Math.sign(sx) * Math.abs(sx) ** (cy > 0 ? 0.35 : 0.75) * W * (cy > 0 ? 1 : 1 - 0.1 * (-cy));
      const y = cy > 0 ? mid + (top - mid) * Math.abs(cy) ** 0.4 : mid + (up - mid) * (-cy) ** 0.85;
      const k = 0.62 + 0.38 * sstep(0.95, -0.35, cy);   // darker low down, where it meets the sole
      out.push([x, y, a * 0.875, k]);
    }
    return out;
  }, NA + 1, true);
  // the sole: the welt ledge round the upper, the side wall, the tread
  loft(s => {
    const { W, bot, top, welt } = shoeShape(kind, s), w = W + welt * Math.min(1, W / 0.02);
    const wall = (y, v, k) => [[-w, y, v, k]];
    return [[-W * 0.85, top, 0.879, 0.7], [-w, top, 0.883, 0.9], ...wall(bot - 0.0015, 0.99, 0.75), [-w * 0.92, bot, 0.997, 0.5],
      [w * 0.92, bot, 0.997, 0.5], [w, bot - 0.0015, 0.99, 0.75], [w, top, 0.883, 0.9], [W * 0.85, top, 0.879, 0.7]];
  }, 8, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// the picture for each kind of shoe (256 square: the upper over the top 224 rows, the sole's wall below)
function shoeTex(kind) {
  const r = seeded(31 + kind * 7), black = kind === 4;
  if (black) kind = 0;
  const cv = paint(256, 256, (g, W, H) => {
    const UH = 224, X = s => s * W, Y = a => a * UH;
    const pal = [
      black ? { up: '#17151a', hi: 'rgba(255,255,255,.13)', lace: '#0c0c0e', eye: '#55524e', sole: '#0e0d0d', wall: '#141313', stitch: 'rgba(120,120,120,.4)' }
        : { up: '#2c180d', hi: 'rgba(255,200,150,.12)', lace: '#160d07', eye: '#7a6a4a', sole: '#140d08', wall: '#21150d', stitch: 'rgba(170,130,90,.5)' },
      { up: '#4a3420', hi: 'rgba(255,220,170,.10)', lace: '#2a1c10', eye: '#9a8a68', sole: '#141210', wall: '#1d1a17', stitch: 'rgba(230,190,90,.85)' },
      { up: '#ecebe6', hi: 'rgba(255,255,255,.2)', lace: '#f6f5f1', eye: '#c9c7c0', sole: '#f2f0ea', wall: '#f4f2ec', stitch: 'rgba(0,0,0,.18)', panel: '#d9d8d2', accent: '#c9cdd4' },
      { up: '#2b2e34', hi: 'rgba(255,255,255,.06)', lace: '#1c1d21', eye: '#4a4e56', sole: '#ecebe5', wall: '#ecebe5', stitch: 'rgba(255,255,255,.18)', panel: '#3a3e46', accent: '#5a606a' },
    ][kind];
    g.fillStyle = pal.up; g.fillRect(0, 0, W, UH);
    // grain: pebbled leather, or a knit / mesh
    for (let i = 0; i < 5000; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${kind >= 2 ? 0.05 : 0.035})`; g.fillRect(r() * W, r() * UH, kind >= 2 ? 1 + r() * 1.5 : 1, 1); }
    if (kind < 2) for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 1; const s0 = 0.4 + r() * 0.3, a0 = 0.3 + r() * 0.4; g.beginPath(); g.moveTo(X(s0), Y(a0)); g.quadraticCurveTo(X(s0 + 0.03), Y(a0 + 0.02), X(s0 + 0.01), Y(a0 + 0.06)); g.stroke(); }   // creases across the vamp
    if (kind === 3) for (let y = 0; y < UH; y += 3) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, W, 1); }
    // a sheen along the top and the toe (polished leather catches it most)
    const sheen = g.createLinearGradient(0, Y(0.2), 0, Y(0.5)); sheen.addColorStop(0, 'rgba(0,0,0,0)'); sheen.addColorStop(1, pal.hi);
    g.fillStyle = sheen; g.fillRect(0, Y(0.2), W, Y(0.6) - Y(0.2));
    const mirror = fn => { fn(a => a); fn(a => 1 - a); };   // both sides of the shoe
    g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (pts, colour, w, dash) => { g.save(); g.strokeStyle = colour; g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); pts.forEach(([s, a], i) => i ? g.lineTo(X(s), Y(a)) : g.moveTo(X(s), Y(a))); g.stroke(); g.restore(); };
    const seamL = (pts, w = 1.4) => { line(pts, 'rgba(0,0,0,.42)', w); line(pts.map(([s, a]) => [s + 0.008, a]), pal.stitch, 0.8, [2, 2]); };
    // the collar: a padded rim, dark inside, round the heel (mostly in the trouser leg)
    g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(X(0.17), Y(0.5), X(0.15), Y(0.1), 0, 0, Math.PI * 2); g.fill();
    // stitching low round the upper, just above the sole
    mirror(m => line([[0, m(0.075)], [1, m(0.075)]], pal.stitch, 0.9, [2, 2]));
    // the heel counter: a curved panel over the back of the heel
    mirror(m => seamL([[0.0, m(0.4)], [0.12, m(0.36)], [0.22, m(0.2)], [0.26, m(0.08)]]));
    // the lacing: the tongue, two rows of eyelets, laces criss-crossing between them
    const l0 = kind === 1 ? 0.31 : 0.33, l1 = kind === 1 ? 0.58 : 0.55, gap = kind >= 2 ? 0.05 : 0.04;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(X(l0), Y(0.5 - gap), X(l1 - l0), Y(gap * 2));   // the tongue in the gap
    mirror(m => seamL([[l0 - 0.01, m(0.5 - gap - 0.035)], [l1 + 0.02, m(0.5 - gap - 0.012)], [l1 + 0.06, m(0.5)]]));
    const nE = kind === 1 ? 6 : 5;
    for (let i = 0; i < nE; i++) {
      const s = l0 + 0.02 + (l1 - l0 - 0.03) * i / (nE - 1);
      for (const a of [0.5 - gap - 0.012, 0.5 + gap + 0.012]) {
        g.fillStyle = pal.eye; g.beginPath(); g.arc(X(s), Y(a), 2.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.arc(X(s), Y(a), 1.3, 0, Math.PI * 2); g.fill();
      }
      if (i < nE - 1) {   // a lace crossing over (shadow, then the lace)
        const s2 = l0 + 0.02 + (l1 - l0 - 0.03) * (i + 1) / (nE - 1);
        for (const [a, b] of [[0.5 - gap - 0.012, 0.5 + gap + 0.012], [0.5 + gap + 0.012, 0.5 - gap - 0.012]]) {
          line([[s, a], [s2, b]], 'rgba(0,0,0,.45)', 4.2); line([[s, a], [s2, b]], pal.lace, 2.6);
          line([[s, a], [s2, b]], 'rgba(255,255,255,.18)', 0.8);
        }
      }
    }
    // a bow at the top of the laces, on the shin side
    g.fillStyle = pal.lace; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(X(l0 + 0.012), Y(0.5 + d * 0.035), 4, 7, d * 0.5, 0, Math.PI * 2); g.fill(); }
    if (kind === 0 || kind === 1) {
      // a toe cap: a curved seam across the toe (with a row of punched holes on the leather shoe)
      const cap = []; for (let i = 0; i <= 16; i++) { const a = 0.12 + 0.76 * i / 16, d = (a - 0.5) / 0.38; cap.push([0.79 + 0.1 * d * d, a]); }
      seamL(cap, 1.6);
      if (kind === 0) for (const [s, a] of cap) { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(X(s - 0.025), Y(a), 1.1, 0, Math.PI * 2); g.fill(); }
      // the vamp's seam down each side from the laces to the sole
      mirror(m => seamL([[l1 - 0.03, m(0.5 - gap - 0.04)], [0.5, m(0.3)], [0.44, m(0.12)]]));
      if (kind === 1) {   // a boot: a padded collar round the top of the shaft and a pull tab at the back
        g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, Y(0.38), X(0.3), Y(0.05)); g.fillRect(0, Y(0.57), X(0.3), Y(0.05));
        g.fillStyle = '#2a1c12'; g.fillRect(0, Y(0.45), X(0.05), Y(0.1));
      }
    } else {
      // trainers: a toe overlay, a swept panel along each side and a heel tab, perforations over the toe
      const toe = []; for (let i = 0; i <= 16; i++) { const a = 0.1 + 0.8 * i / 16, d = (a - 0.5) / 0.4; toe.push([0.8 + 0.12 * d * d, a]); }
      g.fillStyle = pal.panel; g.beginPath(); toe.forEach(([s, a], i) => i ? g.lineTo(X(s), Y(a)) : g.moveTo(X(s), Y(a))); g.lineTo(W, Y(0.9)); g.lineTo(W, Y(0.1)); g.fill();
      line(toe, 'rgba(0,0,0,.3)', 1.2);
      for (let i = 0; i < 26; i++) { const s = 0.64 + r() * 0.13, a = 0.38 + r() * 0.24; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(X(s), Y(a), 0.9, 0, Math.PI * 2); g.fill(); }
      mirror(m => {
        g.fillStyle = pal.accent; g.beginPath();
        g.moveTo(X(0.08), Y(m(0.12))); g.quadraticCurveTo(X(0.35), Y(m(0.13)), X(0.6), Y(m(0.33))); g.quadraticCurveTo(X(0.47), Y(m(0.24)), X(0.22), Y(m(0.21))); g.closePath(); g.fill();
        line([[0.08, m(0.12)], [0.35, m(0.13)], [0.6, m(0.33)]], 'rgba(0,0,0,.25)', 1);
        seamL([[0.04, m(0.43)], [0.16, m(0.32)], [0.24, m(0.1)]], 1.2);
      });
      g.fillStyle = pal.accent; g.fillRect(0, Y(0.44), X(0.04), Y(0.12));   // heel tab
    }
    // the sole's side wall (rows 224-256): the welt or midsole edge on top, the tread below
    const wy = UH + 4;
    g.fillStyle = pal.wall; g.fillRect(0, UH, W, H - UH);
    if (kind < 2) {
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, UH, W, 4);
      line([[0, (wy + 2) / UH], [1, (wy + 2) / UH]], pal.stitch, 1, [2, 2]);
      g.fillStyle = pal.sole; g.fillRect(0, wy + 8, W, H - wy - 8);
      if (kind === 1) for (let x = 0; x < W; x += 7) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, H - 9, 3, 9); }   // lugs
      else { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(X(0.275), wy + 8, X(0.25), H - wy - 8); }   // the shadow under the arch
    } else {
      g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(0, UH + 2, W, 1.5); g.fillRect(0, H - 13, W, 1.2);
      for (let x = 0; x < W; x += 12) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(x, UH + 6, 6, 12); }   // moulded ribs
      g.fillStyle = kind === 2 ? '#b9b5aa' : '#2a2a2c'; g.fillRect(0, H - 7, W, 7);   // the rubber outsole
    }
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
const SHOES = [0, 1, 2, 3, 4].map(shoeGeo);
let SHOE_MATS = null;   // (made on first use: the painting needs seeded(), defined further down)
const shoeMat = kind => (SHOE_MATS ??= [0, 1, 2, 3, 4].map(k => { const m = new THREE.MeshLambertMaterial({ map: shoeTex(k), vertexColors: true }); TOGETHER.set(m, 'wear'); return m; }))[kind];
// a leather belt with a buckle at the front (a ring of radius 1: it's scaled to the waist)
const beltGeo = (() => {
  const band = new THREE.CylinderGeometry(1, 1, 0.035, 26, 1, true), buckle = new THREE.BoxGeometry(0.24, 0.042, 0.06).translate(0, 0, 1.0);
  const g = merge([band, buckle]), n = band.attributes.position.count, a = new THREE.Color(0x2a1d14), b = new THREE.Color(0x8c8a84), cols = [];
  for (let i = 0; i < g.attributes.position.count; i++) { const c = i < n ? a : b; cols.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
})();
// an ear: a cupped shell with a rim and a fuller lobe (m: 1 the right side, -1 the left)
function earGeo(m) {
  const g = new THREE.SphereGeometry(1, 14, 10), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), rim = Math.min(1, Math.hypot(y, z));
    const X = x * m > 0 ? x * (0.3 + 0.7 * rim ** 2.5) : x;   // hollow on the outside
    P.setXYZ(i, X * 0.012, y * 0.03 * (y < 0 ? 0.92 : 1), z * 0.021 * (1 + 0.18 * y) - 0.003 * y);
  }
  g.computeVertexNormals();
  return placed(g, m * 0.113, -0.005, -0.005, -0.08, m * 0.25, 0);
}

// A relaxed hand in the forearm's frame: +y runs from the wrist to the fingertips,
// -z is forward (where the thumb points), the palm faces the body (-x for the right hand).
function handGeo(side) {
  const m = side === 'l' ? -1 : 1, parts = [];
  parts.push(placed(new THREE.SphereGeometry(1, 12, 8), 0, 0.045, 0, 0, 0, 0, 0.017, 0.05, 0.041));   // palm
  const fingers = [[-0.026, 0.044], [-0.009, 0.049], [0.008, 0.046], [0.024, 0.038]];
  for (const [z, len] of fingers) {
    // two bones per finger, gently curled toward the palm
    parts.push(placed(new THREE.CapsuleGeometry(0.0085, len * 0.5, 3, 6), m * -0.004, 0.095 + len * 0.25, z, 0, 0, m * 0.25));
    parts.push(placed(new THREE.CapsuleGeometry(0.0078, len * 0.42, 3, 6), m * -0.016, 0.095 + len * 0.62, z, 0, 0, m * 0.7));
  }
  parts.push(placed(new THREE.CapsuleGeometry(0.0105, 0.035, 3, 6), m * -0.012, 0.042, -0.042, -0.55, 0, m * 0.35));   // thumb
  return merge(parts);
}
const realHand = { l: handGeo('l'), r: handGeo('r') };
// nose and ears, in the head's frame (face toward +z)
// The nose: one smooth shape sculpted from a sphere. A narrow bridge between
// the eyes, a rounded tip in the lower third, flared wings at the base, and the
// underside shaded dark at the nostrils. Its back sinks into the face.
function noseGeo() {
  const g = new THREE.SphereGeometry(1, 22, 18), p = g.attributes.position, cols = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), yn = p.getY(i), z = p.getZ(i), t = (yn + 1) / 2;   // t: 0 under the nose, 1 between the eyes
    const w = 0.0075 + 0.0105 * (1 - t) ** 1.6 + 0.0045 * Math.exp(-(((t - 0.14) / 0.1) ** 2));
    const d = 0.0055 + 0.0205 * Math.exp(-(((t - 0.27) / 0.24) ** 2));
    const Y = -0.004 + yn * 0.027, surface = Math.sqrt(0.115 * 0.115 - Y * Y) - 0.005;
    p.setXYZ(i, x * w, Y - (z > 0 ? 0.004 * z * (1 - t) : 0), surface + (z > 0 ? z * d : z * 0.004));
    // nostrils: two dark ovals on the underside, and a little shadow round the wings
    const under = yn < -0.45 && z > 0.05, hole = under && Math.abs(Math.abs(x) - 0.45) < 0.28;
    const k = hole ? 0.32 : under ? 0.82 : t < 0.2 && Math.abs(x) > 0.75 ? 0.86 : 1;
    cols.push(k, k * 0.97, k * 0.96);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}
const realNose = noseGeo();
const realFace = merge([earGeo(1), earGeo(-1)]);   // ears
// ---------------------------------------------------------------- hair
// Everyone's hair is one mesh on the head (head frame: radius 0.115, face toward +z, the back -z),
// coloured by its material (the hair colour) times a shared picture of strands times vertex shading
// (darker in the partings between clumps, underneath and toward the ends). Cuts are built the first
// time someone wears one and shared after that. Beards are part of the same mesh.
const hh3 = (i, j, k) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function vnoise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sstep(0, 1, x - i), v = sstep(0, 1, y - j), w = sstep(0, 1, z - k), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hh3(i, j, k), hh3(i + 1, j, k), u), L(hh3(i, j + 1, k), hh3(i + 1, j + 1, k), u), v),
    L(L(hh3(i, j, k + 1), hh3(i + 1, j, k + 1), u), L(hh3(i, j + 1, k + 1), hh3(i + 1, j + 1, k + 1), u), v), w);
}
// the strands (256 square, repeated 4 times round the head): clumps of fine strands running down the
// picture, each lit along its middle, with darker partings between them and a faint band of shine
let _hairTex = null, _curlTex = null;
function hairTex() {
  if (_hairTex) return _hairTex;
  const r = seeded(5), W = 256, H = 256;
  const cv = paint(W, H, g => {
    g.fillStyle = 'rgb(160,160,160)'; g.fillRect(0, 0, W, H);
    // soft clumps: brighter and darker stretches across, wavering, not stripes
    const clumpAt = x => 0.5 + 0.3 * Math.sin(x / W * Math.PI * 2 * 5 + 1.3 * Math.sin(x / W * Math.PI * 2 * 3)) + 0.2 * Math.sin(x / W * Math.PI * 2 * 13 + 2);
    g.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const x0 = r() * W, y0 = r() * H * 1.3 - 60, len = 40 + r() * 170, sway = Math.sin(x0 * 0.05) * 5;
      const v = Math.max(60, Math.min(255, 105 + 95 * clumpAt(x0) + (r() - 0.5) * 120)) | 0;
      g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.45})`; g.lineWidth = 0.5 + r() * 0.8;
      for (const dx of [-W, 0, W]) { g.beginPath(); g.moveTo(x0 + dx, y0); g.quadraticCurveTo(x0 + dx + sway * 0.5 + (r() - 0.5) * 2, y0 + len / 2, x0 + dx + sway + (r() - 0.5) * 4, y0 + len); g.stroke(); }
    }
    // a soft band of shine across the strands
    const sh = g.createLinearGradient(0, H * 0.2, 0, H * 0.5); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.fillRect(0, H * 0.2, W, H * 0.3);
  });
  const t = clothCanvasTex(cv, 4, 1); t.wrapT = THREE.ClampToEdgeWrapping; return (_hairTex = t);
}
// tight curls and coils (afros, curly tops): little lit arcs with dark hollows between them
function curlTex() {
  if (_curlTex) return _curlTex;
  const r = seeded(9), W = 256, H = 256;
  const cv = paint(W, H, g => {
    g.fillStyle = 'rgb(165,165,165)'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = r() * H, rad = 2.5 + r() * 4, a0 = r() * Math.PI * 2, v = 190 + r() * 65 | 0;
      for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.6; g.beginPath(); g.arc(x + dx + 0.8, y + dy + 1, rad, a0, a0 + 4); g.stroke();
        g.strokeStyle = `rgba(${v},${v},${v},.7)`; g.lineWidth = 0.9; g.beginPath(); g.arc(x + dx, y + dy, rad, a0, a0 + 4); g.stroke();
      }
    }
  });
  const t = clothCanvasTex(cv, 6, 3); return (_curlTex = t);
}
// join hair parts, keeping their vertex colours
function mergeC(list) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); col.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(base + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData = { ...(list.find(x => x.userData?.edge)?.userData ?? {}) };
  return g;
}
// a grid of points (nw+1 round, nh+1 along) as a mesh: skip quads none of whose corners are wanted,
// smooth the normals across the seam, and face it outward (away from the head's middle)
function gridMesh(pos, uv, col, nw, nh, want, out = [0, 0, 0]) {
  const idx = [], W = nw + 1;
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const a = j * W + i, b = a + W;
    if (want && !(want[a] || want[a + 1] || want[b] || want[b + 1])) continue;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, P = g.attributes.position;
  let s = 0; for (let i = 0; i < P.count; i++) { const o = typeof out === 'function' ? out(i) : out; s += N.getX(i) * (P.getX(i) - o[0]) + N.getY(i) * (P.getY(i) - o[1]) + N.getZ(i) * (P.getZ(i) - o[2]); }
  if (s < 0) { for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
const seamNormals = (g, nw, nh, pole) => {
  const N = g.attributes.normal, W = nw + 1, v = new THREE.Vector3();
  for (let j = 0; j <= nh; j++) { const a = j * W, b = a + nw; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  if (pole) { v.set(0, 0, 0); for (let i = 0; i <= nw; i++) v.add(new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i))); v.normalize(); for (let i = 0; i <= nw; i++) N.setXYZ(i, v.x, v.y, v.z); }
  return g;
};
// Hair on the scalp: one shell, its strands combed out from a whorl (the crown, a side parting, or the
// forehead for hair swept back), bounded by a hairline (high over the forehead, down to sideburns,
// round above the ears, low at the nape) and fullest on top. o: thick, front / side / nape (hairline
// angles down from the crown), ear (lift over the ears), temple, recede (temples gone back), quiff,
// mess, part, thinAll (thin toward the hairline all round, or only at the front), fray (locks at the
// edge), whorl, clump / nClump (ridged clumps of strands), curl (tight lumpy curls), sides (cropped short
// on the sides), crest (a mohawk's ridge), bald ([side, back] bound of a bald crown), rows (cornrows),
// gloss (a band of shine), reach (how far round from the whorl the grid runs)
function hairShell(o) {
  const { thick, front, side = 1.36, nape, ear = 0.1, temple = 0.05, recede = 0, quiff = 0, mess = 0, part = 0, thinAll = true, fray = 0.03,
    whorl = [0, 0.93, -0.36], clump = 0.0018, nClump = 18, curl = 0, curlF = 30, sides = 1, crest = 0, crestW = 0.02, bald = null, rows = 0, gloss = 0, reach = 2.35, nw = 48, nh = 18 } = o;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...whorl).normalize()), v = new THREE.Vector3();
  const lineAt = psi => { const a = Math.abs(psi); return front + (side - front) * sstep(0.25, 1.25, a) + (nape - side) * sstep(1.72, 2.3, a) - ear * Math.exp(-(((a - Math.PI / 2) / 0.32) ** 2))
    + temple * Math.exp(-(((a - 0.95) / 0.12) ** 2)) - recede * Math.exp(-(((a - 0.62) / 0.3) ** 2)) + fray * (0.6 * Math.sin(psi * 14 + 1.3) + 0.4 * Math.sin(psi * 9 - 0.7)) * (0.4 + 0.6 * Math.max(0, Math.cos(psi))); };
  // a bald crown: no hair above this (and none at all over the front)
  const loAt = psi => { const a = Math.abs(psi); return bald[0] + (bald[1] - bald[0]) * sstep(1.6, 2.8, a) + 1.8 * sstep(1.3, 0.8, a) + 0.035 * Math.sin(psi * 11); };
  const pos = [], uv = [], col = [], want = [];
  for (let j = 0; j <= nh; j++) {
    const tg = reach * j / nh, away = sstep(0.06, 0.5, tg / reach);
    for (let i = 0; i <= nw; i++) {
      const ph = i / nw * Math.PI * 2;
      v.set(Math.sin(tg) * Math.cos(ph), Math.cos(tg), Math.sin(tg) * Math.sin(ph)).applyQuaternion(q);
      let th = Math.acos(Math.max(-1, Math.min(1, v.y)));
      const psi = Math.atan2(v.x, v.z), line = lineAt(psi), lo = bald ? Math.min(loAt(psi), line) : 0;
      want.push(th >= lo - 0.03 && th <= line + 0.03 ? 1 : 0);
      th = Math.min(Math.max(th, lo), line);
      const u = th / line, uLo = bald ? Math.min(1, (th - lo) / 0.22) : 1;   // u: 0 at the crown, 1 at the hairline
      let t = thick * (1 - 0.82 * u ** 3 * (thinAll ? 1 : Math.max(0, Math.cos(psi)) ** 2));
      if (sides !== 1) t *= sides + (1 - sides) * sstep(1.3, 0.75, th);   // cropped short over the ears and round the back
      const ridge = 0.5 + 0.5 * Math.cos(nClump * ph + Math.sin(ph * 3 + 1.7) + 0.6 * Math.sin(ph * 5 - 0.4));
      if (crest) {   // a mohawk: a ridge down the middle, spiked, the sides shaved to nothing
        const x = 0.115 * Math.sin(th) * Math.sin(psi), along = th * Math.sign(Math.cos(psi) || 1);
        t = t * 0.1 + crest * Math.exp(-((x / crestW) ** 2)) * (0.62 + 0.38 * Math.abs(Math.sin(along * 7))) * (1 - 0.45 * sstep(1.2, 2.2, th) * (Math.cos(psi) < 0 ? 1 : 0));
      }
      if (quiff) t += quiff * Math.exp(-((psi / 0.6) ** 2)) * sstep(0.35, 0.8, u) * (1 - sstep(0.92, 1, u));
      if (mess) t += mess * Math.sin(psi * 9 + th * 7) * Math.sin(th * 5) * (1 - u * 0.5);
      if (part) t += part * Math.tanh((psi - 0.35) * 6) * (1 - u) * (psi > -1.2 && psi < 1.6 ? 1 : 0);
      if (clump) t += clump * (ridge - 0.45) * away;
      if (rows) t = 0.0012 + rows * ridge ** 3 * sstep(0.02, 0.12, tg / reach);
      if (curl) t += curl * (vnoise3(v.x * curlF + 3.1, v.y * curlF, v.z * curlF - 5.3) - 0.4) * (1 - 0.5 * u);
      const fade = sstep(1.0, 0.94, u) * sstep(0, 1, uLo), R = 0.1136 + fade * (0.0026 + Math.max(0, t)), s2 = Math.sin(th);
      pos.push(Math.sin(psi) * s2 * R, Math.cos(th) * R, Math.cos(psi) * s2 * R);
      uv.push(i / nw, 1 - j / nh);
      let k = (0.72 + 0.28 * Math.max(0, Math.cos(th * 1.1)) ** 0.7) * (0.86 + 0.14 * (1 - u));
      if (clump || rows) k *= 1 - (rows ? 0.6 : 0.16) * (1 - ridge) * (rows ? 1 : away);
      if (curl) k *= 0.8 + 0.3 * vnoise3(v.x * curlF + 3.1, v.y * curlF, v.z * curlF - 5.3);
      if (gloss) k *= 1 + gloss * 0.3 * Math.exp(-(((tg / reach - 0.35) / 0.15) ** 2));
      k *= 0.94 + 0.12 * hh3(Math.round(ph * nClump / (Math.PI * 2)) % nClump, 7, 3);   // each clump a shade of its own
      col.push(k, k, k);
    }
  }
  const g = seamNormals(gridMesh(pos, uv, col, nw, nh, want), nw, nh, true);
  // where the shell comes out of the scalp (it tucks in over the last few per cent): the face's picture
  // paints the scalp to just under this, feathered, so no painted patch shows past the hair
  // (taken from the triangles actually drawn: a tilted grid can fall short of the line, at the nape say)
  const reachd = new Float32Array(65), P = g.attributes.position, I = g.index, sph = i => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return [Math.atan2(x, z), Math.acos(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z))))]; };
  for (let f = 0; f < I.count; f += 3) for (let e = 0; e < 3; e++) {
    const [pa, ta] = sph(I.getX(f + e)), [pb, tb] = sph(I.getX(f + (e + 1) % 3));
    if (Math.abs(pa - pb) > Math.PI) continue;
    for (let s = 0; s <= 4; s++) { const ps = pa + (pb - pa) * s / 4, ts = ta + (tb - ta) * s / 4, k = Math.round((ps + Math.PI) / (Math.PI * 2) * 64); reachd[k] = Math.max(reachd[k], ts); }
  }
  reachd[0] = reachd[64] = Math.max(reachd[0], reachd[64]);
  g.userData.edge = Float32Array.from({ length: 65 }, (_, k) => Math.min(lineAt(-Math.PI + k / 64 * Math.PI * 2), reachd[k]) * 0.965);
  return g;
}
// Beards (in the same head frame): 1 goatee, 2 full, 3 short and close, 4 moustache. A patch over the
// lower face that tucks into the skin at its edges, with a hole for the mouth.
function beardGeo(kind) {
  const NW = 32, NH = 16, P0 = -1.5, P1 = 1.5, T0 = 1.5, T1 = 2.95, pos = [], uv = [], col = [], want = [];
  for (let j = 0; j <= NH; j++) for (let i = 0; i <= NW; i++) {
    const psi = P0 + (P1 - P0) * i / NW, th = T0 + (T1 - T0) * j / NH, a = Math.abs(psi);
    const mouth = sstep(0.75, 1.35, ((th - 2.22) / 0.19) ** 2 + (psi / 0.32) ** 2);   // 0 over the lips
    const rag = 0.03 * (vnoise3(psi * 14, th * 14, 3.3) - 0.5);   // a ragged edge, not a cut line
    const mous = sstep(1.85, 1.9, th + rag) * sstep(2.06 + 0.08 * a, 1.99 + 0.08 * a, th + rag) * sstep(0.4, 0.3, a + rag);   // under the nose, over the lip
    let c = 0, t = 0;
    if (kind === 2 || kind === 3) {
      const top = (a > 1.12 ? 1.52 : 2.0 - 0.3 * sstep(0.35, 1.08, a)) + rag;   // sideburns, the cheek line, down to the corners of the mouth
      c = Math.max(mous, sstep(top, top + 0.14, th) * sstep(1.5, 1.36, a + rag) * mouth);
      t = kind === 2 ? 0.0035 + 0.011 * Math.exp(-((psi / 0.75) ** 2)) * sstep(2.3, 2.75, th) + 0.003 * sstep(1.9, 2.3, th) : 0.0016 + 0.0018 * sstep(2.3, 2.7, th);
    } else if (kind === 1) {
      const chin = sstep(0.44, 0.32, a / (0.8 + 0.45 * sstep(2.45, 2.8, th))) * sstep(2.38, 2.45, th) * sstep(2.95, 2.82, th);
      const corner = Math.exp(-(((a - 0.36) / 0.06) ** 2)) * sstep(1.95, 2.02, th) * sstep(2.5, 2.4, th);
      c = Math.max(mous, chin, corner * mouth); t = 0.003 + 0.004 * sstep(2.5, 2.8, th);
    } else { c = mous; t = 0.0035; }
    want.push(c > 0.02 ? 1 : 0);
    const R = 0.1105 + c * (0.0068 + t), s2 = Math.sin(th);
    let y = Math.cos(th) * R;
    if (kind === 2) y -= 0.012 * Math.exp(-((psi / 0.7) ** 2)) * sstep(2.45, 2.85, th) * c;   // a full beard hangs a little below the chin
    pos.push(Math.sin(psi) * s2 * R, y, Math.cos(psi) * s2 * R);
    uv.push((psi - P0) / (P1 - P0) * 1.2, 1 - (th - T0) / (T1 - T0) * 0.5);
    const k = (0.68 + 0.22 * sstep(2.9, 2.2, th)) * (0.85 + 0.2 * vnoise3(psi * 9, th * 9, 1.7));
    col.push(k, k, k);
  }
  return gridMesh(pos, uv, col, NW, NH, want);
}
// Long hair falling round the back and sides of the head from the crown, flattening against the back of
// the neck as it falls, in locks (each its own length, slightly bulging) that curl under a little at the
// ends (u: round from one side of the face to the other; v: crown to tips)
function fallingHair(len, spread, o = {}) {
  const { flat = 0.7, sw = 0, clump = 0.004, wave = 0, jag = 0.15, flare = 0, curlUnder = 0.012, top = 0.085 } = o;
  const NU = 28, NV = 10, pos = [], uv = [], col = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV, open = spread * (1 - 0.12 * v);
    const tuck = 0;   // (starting under the cap)
    const rx = 0.127 - tuck + 0.012 * Math.sin(v * Math.PI) + sw * v + flare * v * v, rz = (0.127 - tuck + 0.008 * Math.sin(v * Math.PI)) * (1 - (1 - flat) * Math.min(1, v * 1.6)) + flare * 0.5 * v * v, cz = -0.018 * Math.min(1, v * 1.5);
    const tip = v > 0.82 ? (v - 0.82) / 0.18 : 0;
    for (let i = 0; i <= NU; i++) {
      const a = Math.PI - open + 2 * open * i / NU, edge = Math.min(i, NU - i) / NU;   // a = 0 is the face
      const ridge = 0.5 + 0.5 * Math.cos(i / NU * Math.PI * 2 * 7 + 0.8 * Math.sin(i * 0.9)), lock = hh3(i, 3, 9);
      const y = top - (len + top - 0.04) * v * (1 + jag * (lock - 0.5) * v * v) + curlUnder * tip;
      const dr = clump * (ridge - 0.5) * 2 * Math.min(1, v * 2) + (wave ? wave * Math.sin(v * 10 + i * 0.4) * v : 0);
      const k = 1 - 0.07 * tip - (edge < 0.08 ? (0.08 - edge) * 0.6 : 0);
      // up under the cap the locks hug the head (inside the cap), coming out from under it lower down
      const hug = y > 0 ? Math.sqrt(Math.max(0, 0.1235 ** 2 - y * y)) / 0.127 : 9, kx = Math.min(k, hug * 0.127 / rx), kz = Math.min(k, hug * 0.127 / Math.max(0.05, rz));
      const x = Math.sin(a) * (rx * kx + dr * Math.min(1, v * 3)), z = Math.cos(a) * (rz * kz + dr * Math.min(1, v * 3)) + cz * Math.min(1, v * 3);
      pos.push(x, y, z); uv.push(i / NU, 1 - v);
      const sh = (0.66 + 0.34 * Math.min(1, Math.max(0, (y + 0.22) / 0.34)) ** 0.8 * (1 - 0.15 * Math.max(0, -z / 0.13))) * (0.78 + 0.22 * ridge) * (1 - 0.15 * tip);
      col.push(sh, sh, sh);
    }
  }
  return gridMesh(pos, uv, col, NU, NV, null);
}
// a lock of hair swept along a path (root first): a ponytail, or a plait (braid > 0: that many crossings)
function lockGeo(pts, r0, r1, o = {}) {
  const { K = 10, M = 14, braid = 0, ridges = 5, band = 0 } = o;
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), fr = curve.computeFrenetFrames(M, false);
  const pos = [], uv = [], col = [], mid = [], c = new THREE.Vector3();
  for (let j = 0; j <= M; j++) {
    const t = j / M; curve.getPointAt(t, c); mid.push([c.x, c.y, c.z]);
    const N = fr.normals[j], B = fr.binormals[j], lobe = braid ? Math.abs(Math.sin(t * braid * Math.PI)) : 1;
    let r = (r0 + (r1 - r0) * t ** 1.3) * (braid ? 0.72 + 0.4 * lobe : 1) * (t > 0.92 ? 1 - (t - 0.92) / 0.08 * 0.8 : 1);
    const shift = braid ? 0.3 * r * Math.cos(t * braid * Math.PI) : 0;
    for (let i = 0; i <= K; i++) {
      const ang = i / K * Math.PI * 2 + (braid ? 0 : t * 1.5), ridge = 0.5 + 0.5 * Math.cos(ridges * ang), rr = r * (1 + 0.16 * (ridge - 0.5));
      pos.push(c.x + N.x * Math.cos(ang) * rr + B.x * (Math.sin(ang) * rr + shift), c.y + N.y * Math.cos(ang) * rr + B.y * (Math.sin(ang) * rr + shift), c.z + N.z * Math.cos(ang) * rr + B.z * (Math.sin(ang) * rr + shift));
      uv.push(i / K * 0.5, 1 - t);
      let k = (0.66 + 0.3 * ridge) * (braid ? 0.62 + 0.38 * lobe : 1) * (1 - 0.2 * t);
      if (band && Math.abs(t - band) < 0.05) k *= 0.3;   // the band holding it
      col.push(k, k, k);
    }
  }
  const g = gridMesh(pos, uv, col, K, M, null, i => mid[Math.floor(i / (K + 1))]);   // (faced away from its own middle)
  return seamNormals(g, K, M, false);
}
// a bun: a ball of hair twisted round on itself
function bunGeo(x, y, z, rx, ry, rz) {
  const g = new THREE.SphereGeometry(1, 16, 10), P = g.attributes.position, col = [];
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), ph = Math.atan2(pz, px), th = Math.acos(Math.max(-1, Math.min(1, py))), ridge = 0.5 + 0.5 * Math.cos(6 * ph + 5 * th);
    const k = 1 + 0.08 * (ridge - 0.5); P.setXYZ(i, x + px * rx * k, y + py * ry * k, z + pz * rz * k);
    const s = (0.66 + 0.3 * ridge) * (0.8 + 0.2 * Math.max(0, py)); col.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
// the top of long hair: parted, full at the sides where it falls; or pulled back (for a ponytail, a bun, a plait)
const CAP = { thick: 0.0118, front: 0.72, side: 1.48, nape: 1.6, ear: 0, temple: 0, part: 0.005, thinAll: false, whorl: [0.35, 0.9, 0.2], clump: 0.0012 };
const CAP_BACK = { thick: 0.0075, front: 0.74, side: 1.3, nape: 2.08, temple: 0, part: 0, whorl: [0, 0.5, 0.86], clump: 0.0012, nClump: 22, gloss: 0.6, reach: 2.8 };
// men: [name, how it's built, scalp, two, curly]; women likewise. scalp: how the face's picture paints the
// scalp under it (1 receding temples, 2 a bald crown, 3 shaved sides). two: long hair, seen from both
// sides. curly: tight curls in the picture instead of straight strands.
const MAN_CUTS = [
  ['side part', () => hairShell({ thick: 0.011, front: 0.8, nape: 2.1, part: 0.003, whorl: [0.55, 0.83, 0.05] })],
  ['buzz cut', () => hairShell({ thick: 0.0042, front: 0.86, nape: 2.1, temple: 0, clump: 0, fray: 0.012, nw: 36, nh: 12 })],
  ['quiff', () => hairShell({ thick: 0.016, front: 0.76, nape: 2.1, quiff: 0.014, whorl: [0, 0.95, -0.3], clump: 0.0024 })],
  ['messy', () => hairShell({ thick: 0.019, front: 0.74, nape: 2.16, mess: 0.004, clump: 0.0032, fray: 0.05 })],
  ['crew cut', () => hairShell({ thick: 0.0095, front: 0.8, nape: 2.1, sides: 0.3, quiff: 0.004, clump: 0.0012, fray: 0.015 })],
  ['slicked back', () => hairShell({ thick: 0.0085, front: 0.76, nape: 2.12, whorl: [0, 0.5, 0.86], clump: 0.0011, nClump: 24, gloss: 1, reach: 2.85, fray: 0.01 })],
  ['curly top', () => hairShell({ thick: 0.02, front: 0.8, nape: 2.1, sides: 0.25, curl: 0.016, curlF: 40, clump: 0, fray: 0.02 }), 0, false, true],
  ['afro', () => hairShell({ thick: 0.058, front: 0.8, side: 1.42, nape: 2.05, ear: 0.03, curl: 0.022, curlF: 22, clump: 0, fray: 0, thinAll: false, nh: 20 }), 0, false, true],
  ['cornrows', () => hairShell({ thick: 0.004, front: 0.8, nape: 2.1, whorl: [0, 0.45, 0.89], rows: 0.0058, nClump: 18, clump: 0, reach: 2.85, fray: 0.005 })],
  ['man bun', () => mergeC([hairShell({ ...CAP_BACK, thick: 0.007, front: 0.78, side: 1.36, nape: 2.1, ear: 0.1 }), bunGeo(0, 0.088, -0.09, 0.034, 0.03, 0.032)])],
  ['mohawk', () => hairShell({ thick: 0.004, front: 0.84, nape: 2.1, whorl: [0, 0.45, 0.89], crest: 0.045, crestW: 0.017, clump: 0.001, nClump: 30, reach: 2.85, nw: 56 }), 3],
  ['receding', () => hairShell({ thick: 0.0085, front: 0.62, nape: 2.1, recede: 0.3, temple: 0, clump: 0.0014 }), 1],
  ['balding', () => hairShell({ thick: 0.0065, front: 0.8, nape: 2.1, bald: [1.05, 0.95], clump: 0.0012, whorl: [0, -0.2, -1], reach: 2.0 }), 2],
  ['long', () => mergeC([hairShell({ ...CAP, thick: 0.011 }), fallingHair(0.22, 2.0, { flat: 0.7, sw: 0.01, clump: 0.004, jag: 0.25 })]), 0, true],
];
const FEM_CUTS = [
  ['long', () => mergeC([hairShell(CAP), fallingHair(0.33, 1.95, { flat: 0.62, sw: 0.012, jag: 0.22 })]), 0, true],
  ['bob', () => mergeC([hairShell(CAP), fallingHair(0.16, 2.15, { flat: 0.9, sw: 0.01, jag: 0.06, curlUnder: 0.018, clump: 0.003 })]), 0, true],
  ['ponytail', () => mergeC([hairShell(CAP_BACK), bunGeo(0, 0.05, -0.118, 0.026, 0.024, 0.022), lockGeo([[0, 0.05, -0.12], [0, 0.0, -0.16], [0, -0.1, -0.165], [0, -0.2, -0.15]], 0.026, 0.008, { band: 0.06 })])],
  ['bun', () => mergeC([hairShell(CAP_BACK), bunGeo(0, 0.085, -0.095, 0.056, 0.05, 0.05)])],
  ['pixie', () => hairShell({ thick: 0.011, front: 0.98, side: 1.3, nape: 2.05, part: 0.003, mess: 0.0015, whorl: [0.5, 0.82, 0.28], fray: 0.07, clump: 0.0028, ear: 0.14 })],
  ['wavy', () => mergeC([hairShell(CAP), fallingHair(0.24, 2.05, { flat: 0.75, sw: 0.016, wave: 0.008, clump: 0.005, jag: 0.25, flare: 0.03 })]), 0, true],
  ['plait', () => mergeC([hairShell(CAP_BACK), lockGeo([[0, 0.02, -0.12], [0, -0.06, -0.14], [0, -0.17, -0.14], [0, -0.3, -0.125]], 0.024, 0.012, { braid: 7, M: 28, band: 0.9 })])],
  ['curls', () => hairShell({ thick: 0.045, front: 0.76, side: 1.55, nape: 1.95, ear: 0, curl: 0.024, curlF: 22, clump: 0, fray: 0.03, thinAll: false, reach: 2.45, nh: 20 }), 0, false, true],
  ['fringe', () => mergeC([hairShell({ ...CAP, front: 1.1, whorl: [0, 0.95, -0.3], part: 0, fray: 0.05 }), fallingHair(0.3, 1.95, { flat: 0.65, sw: 0.012, jag: 0.2 })]), 0, true],
  ['high ponytail', () => mergeC([hairShell({ ...CAP_BACK, whorl: [0, 0.82, 0.57] }), bunGeo(0, 0.105, -0.07, 0.024, 0.022, 0.022), lockGeo([[0, 0.105, -0.075], [0, 0.11, -0.13], [0, 0.02, -0.175], [0, -0.12, -0.165]], 0.024, 0.007, { band: 0.05 })])],
];
const hairCache = {};
// the hair mesh for a cut (and a beard: 0 none)
function hairGeoFor(female, cut, beard = 0) {
  const key = (female ? 'f' : 'm') + cut + '_' + beard;
  if (hairCache[key]) return hairCache[key];
  const [, make] = (female ? FEM_CUTS : MAN_CUTS)[cut];
  const g = hairCache[key] = beard ? mergeC([make(), beardGeo(beard)]) : make();
  g.userData.edgeId = (female ? 'f' : 'm') + cut;
  return g;
}
// A woman's trunk: the same frame as a man's (so wounds and cuts still land on it) but with a
// narrower waist, fuller hips and the bust shaped into the front of it: one smooth surface.
function femW(y) {
  const u = (y + 0.3) / 0.6, w = torsoHalfW(y);
  return w * (1 - 0.1 * Math.exp(-(((u - 0.36) / 0.13) ** 2)) + 0.06 * Math.exp(-(((u - 0.06) / 0.12) ** 2)) - 0.05 * Math.max(0, (u - 0.7) / 0.3));
}
const femTorsoGeo = (() => {
  const g = shapedTorso(-0.3, 0.3, -1, 1, 0, 0, femW, torsoHalfD), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (z <= 0) continue;
    const front = Math.min(1, z / 0.08), lobe = q => Math.exp(-(((x - q) / 0.058) ** 2) - (((y - 0.085) / (y < 0.085 ? 0.05 : 0.075)) ** 2));
    const b = Math.max(lobe(-0.072), lobe(0.072)) + 0.7 * Math.min(lobe(-0.072), lobe(0.072));   // two, softly joined
    P.setZ(i, z + 0.034 * b * front ** 2);
  }
  g.computeVertexNormals(); return g;
})();
let femSeat = null;
// a woman's frame: narrower shoulders, wider hips, a little shorter
const FREST = Object.fromEntries(Object.entries(REST).map(([k, [x, y, z]]) => [k,
  [/Sh$|Elbow/.test(k) ? x * 0.9 : /Hand/.test(k) ? x * 0.92 : /Hip$|Knee/.test(k) ? x * 1.1 : x, y, z]]));
const LIPS = [0xb0384a, 0x9c2f3c, 0xc4606a, 0x8a3b4a, 0xb56a68, 0x7a2034];
const TOPS = [0x1a1a1f, 0xd9d4cc, 0xb02848, 0x2f6f8f, 0x6c3f8f, 0xc98a2a, 0x2a7a5a, 0xe07aa0, 0x3a3f6a];
const FPANTS = [0x23262e, 0x2e3b52, 0x4a5a78, 0x15151a, 0x5a4636];
// trousers from the belt down over the tops of the thighs (the seat), so the legs come out of something
const seatRound = y => y < -0.34 ? 0.82 + 0.18 * Math.sqrt(Math.max(0, 1 - ((y + 0.34) / 0.04) ** 2)) : 1;
// (its picture is the trousers': once round, the side seams at the sides, a stretch from partway down the leg)
const seatUV = g => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3 + 0.25, 0.12 + (uv.getY(i) + 0.27) * 0.3); return g; };
const realSeat = seatUV(shapedTorso(-0.38, -0.255, -1, 1, 0, 0,
  y => torsoHalfW(Math.max(y, -0.3)) * 1.03 * seatRound(y), y => (torsoHalfD(Math.max(y, -0.3)) + 0.005) * seatRound(y)));
const realBelt = beltGeo;
const beltMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true });   // (colours are in the shapes)
TOGETHER.set(beltMat, 'wear');

const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), mb = new THREE.Matrix4();
const w1 = new THREE.Vector3(), w2 = new THREE.Vector3(), wn = new THREE.Vector3(), wq = new THREE.Quaternion(), wq2 = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

// ---------------------------------------------------------------- faces
// The head is a sphere wrapped in a 256x128 texture; the face sits at x=64
// (the +Z side). One texture per skin / hair / expression, shared by everyone.
const HAIR = [0x2a1b10, 0x5a3a1a, 0xc9a24a, 0x1a1a1a, 0x8a3b1e, 0x6b6b6b];
const css = hex => '#' + hex.toString(16).padStart(6, '0');
const faceCache = {}; let faceUses = 0;
// [mem] Everybody's a slightly different size and colour, so these three grow with every person who ever turns up. Once the
// place has been filled again (mem.js), shapes nobody's wearing go, and so do faces, except the last few dozen: those only
// leave the card, so the next black eye doesn't have to be painted twice. used: everything that's still being worn.
export function trimCaches(used, keep = 60) {
  for (const c of [geoCache, limbCache]) for (const k in c) if (!used.has(c[k])) { c[k].dispose(); delete c[k]; }
  const spare = Object.keys(faceCache).filter(k => !used.has(faceCache[k])).sort((a, b) => (faceCache[b].userData.at ?? 0) - (faceCache[a].userData.at ?? 0));
  spare.forEach((k, i) => { faceCache[k].dispose(); if (i >= keep) delete faceCache[k]; });
}
// Realistic look (shaped bodies, hands, shoes, detailed faces). false = the
// original simple dummies; flip it back if the new look isn't wanted.
let REAL = true;
// the realistic faces are painted half as big again (384x192) so eyes, brows and lips stay crisp up close
const FS = 1.5;
// a little seeded random, so the same person's brows, stubble and eyes come out the same every time
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rgbOf = hex => [hex >> 16 & 255, hex >> 8 & 255, hex & 255];
// faint blotchy unevenness soft-lit over the skin (one small picture shared by every face)
let _skinGrain = null;
function skinGrain() {
  if (_skinGrain) return _skinGrain;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d'), im = g.createImageData(128, 64), r = seeded(11);
  for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - 0.5) * 60; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  return (_skinGrain = c);
}
const EYE_COLS = ['#5b3a22', '#3f2716', '#6b5528', '#4f6848', '#4c6d90', '#657680'];
// bruise: 0-3, how badly the face has been beaten (black eyes, cuts, swelling)
// fem: 0 for a man, or a lipstick colour for a woman (lashes, liner, finer arched brows, painted lips)
// scalp: 0 a full head of hair, 1 receding at the temples, 2 a bald crown, 3 shaved sides (a mohawk)
export function faceTex(skin, hair, expr, bruise = 0, fem = 0, scalp = 0, edge = null) {
  if (!edge?.edge) edge = null;
  const key = skin + '_' + hair + '_' + expr + '_' + bruise + (REAL ? '_r' : '') + (fem ? '_f' + fem : '') + (scalp ? '_s' + scalp : '') + (edge ? '_e' + edge.edgeId : '');
  if (faceCache[key]) { faceCache[key].userData.at = ++faceUses; return faceCache[key]; }   // [mem] (when it was last wanted)
  if (expr === 'skeleton') return skullFace.map;
  if (expr === 'scorched') return scorchedFace.map;
  const fs = REAL ? FS : 1, c = document.createElement('canvas'); c.width = 256 * fs; c.height = 128 * fs;
  const g = c.getContext('2d'), cx = 64, LINE = 'rgba(45,22,14,.95)', BLOOD = '#8a0303';
  g.scale(fs, fs);
  // this person's own details: the same whatever their expression
  const rnd = seeded((skin * 7 + (hair ?? 77) * 13 + (fem || 0) * 3) | 0);
  const [sr, sg, sb] = rgbOf(skin), dark = sr * 0.3 + sg * 0.59 + sb * 0.11 < 120;
  const eyeCol = EYE_COLS[dark ? (rnd() < 0.7 ? 1 : 0) : Math.floor(rnd() * EYE_COLS.length)];
  const stubble = REAL && !fem && rnd() < 0.6;
  g.fillStyle = css(skin); g.fillRect(0, 0, 256, 128);
  if (REAL) {   // skin isn't one flat colour
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.3; g.drawImage(skinGrain(), 0, 0, 256, 128); g.restore();
  }
  if (expr === 'dead' || expr === 'out') { g.fillStyle = 'rgba(170,185,200,.35)'; g.fillRect(0, 0, 256, 128); }
  // the hairline: across the forehead, down the temples (to sideburns on a man), round the ears to the nape
  // with the haircut's own edge (edge.edge: the angle down from the crown where the shell meets the scalp, 65
  // samples round from the back through the front): paint to just under it, so it's feathered into the shell's edge
  const edgeY = x => {
    let psi = (x - cx) / 256 * Math.PI * 2; psi -= Math.PI * 2 * Math.round(psi / (Math.PI * 2));
    const f = (psi + Math.PI) / (Math.PI * 2) * 64, i = Math.min(63, Math.max(0, Math.floor(f))), t = f - i;
    return (edge.edge[i] * (1 - t) + edge.edge[i + 1] * t) / Math.PI * 128;
  };
  const softFill = (style, blur = 1.6) => { g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = style; g.fill(); g.restore(); };
  const hairline = (dy = 0.6) => {
    if (edge) { g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= 256; x += 2) g.lineTo(x, edgeY(x) + dy); g.lineTo(256, 0); g.closePath(); return null; }
    const pts = fem ? [[0, 28], [12, 27.6], [24, 28.6], [34, 31.5], [41, 37], [45, 46], [48, 56], [53, 61], [58, 63], [64, 66]]
      : scalp === 1 ? [[0, 25], [6, 23.5], [12, 18.5], [18, 15.5], [24, 16.5], [30, 24], [34, 32], [39, 37.5], [43, 45], [44.5, 55], [45.5, 64], [49, 64], [54, 60], [64, 62]]   // receding
      : [[0, 29.5], [9, 29], [17, 30.6], [25, 30.2], [33, 32.5], [39, 37.5], [43, 45], [44.5, 55], [45.5, 64], [49, 64], [54, 60], [64, 62]];
    g.beginPath(); g.moveTo(cx, 0);
    for (const [dx, y] of pts) g.lineTo(cx + dx, y);
    g.lineTo(cx + 64, 84); g.lineTo(256, 84); g.lineTo(256, 0); g.closePath();
    g.moveTo(cx, 0);
    for (const [dx, y] of pts) g.lineTo(cx - dx, y);
    g.lineTo(0, 84); g.lineTo(0, 0); g.closePath();
    return pts;
  };
  if (hair !== null && !REAL) {
    g.fillStyle = css(hair);
    g.fillRect(0, 0, 256, 30);                       // top of the head
    g.fillRect(112, 0, 144, 78); g.fillRect(0, 0, 16, 78);   // sides and back
    g.beginPath(); g.ellipse(cx, 30, 50, 9, 0, 0, Math.PI * 2); g.fill();   // fringe
  } else if (hair !== null && scalp === 3) {
    // shaved sides (a mohawk's): stubble shadow all over, the strip down the middle in the hair's colour
    hairline(); softFill('rgba(40,30,24,.13)', 2.5);
    g.save(); g.clip(); g.fillStyle = 'rgba(30,22,18,.22)';
    for (let i = 0; i < 700; i++) g.fillRect(rnd() * 256, rnd() * 84, 0.55, 0.55);
    g.fillStyle = css(hair);
    for (let y = 0; y < 84; y++) {
      const th = (y + 0.5) / 128 * Math.PI, half = Math.asin(Math.min(1, 0.016 / (0.115 * Math.max(0.05, Math.sin(th))))) / (Math.PI * 2) * 256;
      if (y > 28) g.fillRect(192 - half, y, half * 2, 1); else { g.fillRect(64 - half, y, half * 2, 1); g.fillRect(192 - half, y, half * 2, 1); }
    }
    g.restore();
  } else if (hair !== null) {
    const pts = hairline(), hc = css(hair), [hr, hg, hb] = rgbOf(hair);
    if (edge) {
      softFill(hc);
      if (!fem) {   // a man's sideburns, short, in front of the ears, down from the shell's edge
        g.beginPath();
        for (const m of [-1, 1]) { const x0 = cx + m * 55, x1 = cx + m * 60.5; g.moveTo(x0, edgeY(x0) - 3); g.lineTo(x0, 61); g.quadraticCurveTo((x0 + x1) / 2, 66, x1, 62); g.lineTo(x1, edgeY(x1) - 3); g.closePath(); }
        const fadeDown = g.createLinearGradient(0, 54, 0, 65); fadeDown.addColorStop(0, hc); fadeDown.addColorStop(1, `rgba(${hr},${hg},${hb},0.15)`);
        softFill(fadeDown, 0.7);
        g.save(); g.clip(); g.lineWidth = 0.5;   // combed down, strand by strand
        for (let i = 0; i < 90; i++) { const x = cx + (rnd() < 0.5 ? -1 : 1) * (55 + rnd() * 5.5), y = 46 + rnd() * 12, k = rnd() < 0.5 ? 1.3 : 0.6; g.strokeStyle = `rgba(${Math.min(255, hr * k + 10) | 0},${Math.min(255, hg * k + 8) | 0},${Math.min(255, hb * k + 6) | 0},.5)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 0.8, y + 3 + rnd() * 5); g.stroke(); }
        g.restore(); hairline();
      }
    } else { g.fillStyle = hc; g.fill(); }
    g.save(); g.clip();
    // strands: lighter and darker streaks running back from the hairline
    g.lineWidth = 0.8; g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 256, y = rnd() * 84, len = 4 + rnd() * 9, k = rnd() < 0.5 ? 1.35 : 0.65;
      g.strokeStyle = `rgba(${Math.min(255, hr * k + 12) | 0},${Math.min(255, hg * k + 10) | 0},${Math.min(255, hb * k + 8) | 0},.35)`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 2, y + len); g.stroke();
    }
    g.restore();
    // a soft edge: fine hairs along the line instead of a hard cut
    g.strokeStyle = hc; g.lineWidth = 0.6; g.globalAlpha = 0.6;
    if (edge) for (let i = 0; i < 420; i++) { const x = rnd() * 256, y = edgeY(x); g.beginPath(); g.moveTo(x, y - 1.5); g.lineTo(x + (rnd() - 0.5) * 1.2, y + 0.5 + rnd() * 1.6); g.stroke(); }
    else for (const m of [-1, 1]) for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      for (let k = 0; k < 6; k++) {
        const t = rnd(), x = cx + m * (ax + (bx - ax) * t), y = ay + (by - ay) * t;
        g.beginPath(); g.moveTo(x, y - 1.5); g.lineTo(x + (rnd() - 0.5) * 1.2, y + 1 + rnd() * 1.8); g.stroke();
      }
    }
    g.globalAlpha = 1;
    if (scalp === 2) {
      // a bald crown: skin over the top, a horseshoe of hair round the sides and back, a fringe of fine hairs at its edge
      const lo = x => { let psi = (x - 64) / 256 * Math.PI * 2; if (psi > Math.PI) psi -= Math.PI * 2; const a = Math.abs(psi); return (1.05 - 0.1 * sstep(1.6, 2.8, a) + 1.8 * sstep(1.3, 0.8, a) + 0.035 * Math.sin(psi * 11)) / Math.PI * 128; };
      g.save(); g.beginPath(); g.moveTo(0, 0); for (let x = 0; x <= 256; x += 4) g.lineTo(x, Math.min(48, lo(x)) + 1.5); g.lineTo(256, 0); g.closePath();
      g.filter = 'blur(1.2px)'; g.fillStyle = css(skin); g.fill(); g.filter = 'none'; g.clip();
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.3; g.drawImage(skinGrain(), 0, 0, 256, 128); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      const shine = g.createLinearGradient(0, 0, 0, 30); shine.addColorStop(0, 'rgba(255,245,235,.12)'); shine.addColorStop(1, 'rgba(255,245,235,0)'); g.fillStyle = shine; g.fillRect(0, 0, 256, 30);   // shine on the dome
      g.restore();
      g.strokeStyle = hc; g.lineWidth = 0.5; g.globalAlpha = 0.5;
      for (let i = 0; i < 400; i++) { const x = rnd() * 256, y = lo(x); if (y > 47) continue; g.beginPath(); g.moveTo(x, y + 1.5); g.lineTo(x + (rnd() - 0.5), y - 1 - rnd() * 2); g.stroke(); }
      g.globalAlpha = 1;
    }
  } else if (REAL && !fem) {
    // shaved: a faint shadow of stubble where the hair would grow
    hairline(); softFill('rgba(40,30,24,.13)', 2.5);
    g.save(); g.clip(); g.fillStyle = 'rgba(30,22,18,.22)';
    for (let i = 0; i < 700; i++) g.fillRect(rnd() * 256, rnd() * 84, 0.55, 0.55);
    g.restore();
  }
  if (bruise > 0) {
    const L0 = cx - 15, R0 = cx + 15;
    const blot = (x, y, rx, ry, a, col = '90,30,90') => { const gr = g.createRadialGradient(x, y, 1, x, y, Math.max(rx, ry)); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
    blot(R0 + 6, 72, 13, 10, 0.45, '120,60,90');                        // bruised cheek
    if (bruise >= 2) { blot(L0, 59, 12, 10, 0.85, '55,20,60'); blot(cx + 2, 88, 7, 5, 0.5, '130,30,40'); }   // black eye, fat lip
    if (bruise >= 3) { blot(R0, 59, 12, 10, 0.85, '55,20,60'); blot(L0 - 6, 74, 12, 11, 0.5, '110,70,40'); }  // second black eye, swelling
  }
  // ears
  if (!REAL) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(14, 54, 6, 16); g.fillRect(108, 54, 6, 16); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const BROW = hair !== null && hair !== undefined ? css(hair) : '#3a2616';
  // a soft round patch of light or shade
  const patch = (x, y, rx, ry, col, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
  if (REAL) {
    // soft shading: light across the middle of the face, shadow at the temples, under the jaw and in the eye sockets
    let gr = g.createRadialGradient(cx, 66, 10, cx, 66, 64);
    gr.addColorStop(0, 'rgba(255,240,225,.10)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); gr.addColorStop(0.86, 'rgba(40,15,5,.14)'); gr.addColorStop(1, 'rgba(40,15,5,0)');   // [gore2] fades out by the ear: it used to stop dead in a line down the side of the head
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    gr = g.createLinearGradient(0, 96, 0, 128); gr.addColorStop(0, 'rgba(40,15,5,0)'); gr.addColorStop(1, 'rgba(40,15,5,.28)');
    g.fillStyle = gr; g.fillRect(0, 96, 256, 32);
    patch(cx, 40, 24, 9, '255,245,235', 0.09);                                        // forehead catching the light
    for (const m of [-1, 1]) {
      patch(cx + m * 15, 57, 12, 8.5, '70,30,20', 0.17);                              // eye sockets
      patch(cx + m * 21, 68, 9, 5, '255,240,230', 0.08);                              // cheekbones
      patch(cx + m * 25, 85, 8, 10, '60,25,15', 0.07);                                // hollow under them
      patch(cx + m * 5.5, 64, 2.6, 9, '70,30,20', 0.1);                               // sides of the nose bridge
      if (!fem) patch(cx + m * 22, 76, 11, 11, '200,85,70', 0.11);                // a little colour in the cheeks
    }
    // jaw: a shade along the bottom of the face, and the chin catching the light
    patch(cx, 118, 36, 11, '50,20,10', 0.16);
    for (const m of [-1, 1]) patch(cx + m * 36, 100, 10, 18, '50,20,10', 0.1);
    patch(cx, 101, 7, 4, '255,240,230', 0.07);
  }
  if (stubble) {   // a shadow of beard over the jaw, chin and upper lip, fading out at its edges
    const sc = hair !== null && hair !== undefined ? rgbOf(hair).map(v => v * 0.8 | 0).join(',') : '40,30,24';
    const areas = [[cx, 101, 27, 17], [cx, 81.2, 9, 2.6], [cx - 29, 93, 9, 14], [cx + 29, 93, 9, 14]];
    for (const [x, y, rx, ry] of areas) patch(x, y, rx * 1.15, ry * 1.15, sc, 0.13);
    g.fillStyle = `rgba(${sc},.24)`;
    for (const [x, y, rx, ry] of areas) for (let i = 0, n = rx * ry * 1.4; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
      if (rnd() < d * d) continue;
      g.fillRect(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, 0.5, 0.5);
    }
  }
  const eye = REAL ? (x, open, pupilY = 0) => {
    // an almond-shaped eye: white, iris with a dark rim, pupil, a glint, the upper lid's shadow on it
    const o = x < cx ? -1 : 1, w = 6.5, up = 4.4 * open, dn = 3.1 * open, ey = 58;
    const top = () => { g.moveTo(x - o * w, ey + 0.5); g.bezierCurveTo(x - o * w * 0.45, ey - up * 1.28, x + o * w * 0.5, ey - up * 1.18, x + o * w, ey - 0.4); };
    const bottom = () => { g.bezierCurveTo(x + o * w * 0.5, ey + dn * 1.2, x - o * w * 0.45, ey + dn * 1.25, x - o * w, ey + 0.5); };
    // the crease of the upper lid
    if (open > 0.3) { g.strokeStyle = 'rgba(70,32,22,.33)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x - o * (w - 1), ey - up - 1.6); g.quadraticCurveTo(x + o * 1, ey - up * 1.45 - 3, x + o * (w + 0.5), ey - up * 0.8 - 1.8); g.stroke(); }
    g.save(); g.beginPath(); top(); bottom(); g.closePath(); g.clip();
    let gr = g.createRadialGradient(x, ey, 1, x, ey, w + 1); gr.addColorStop(0, '#f2ece4'); gr.addColorStop(0.7, '#e6dcd2'); gr.addColorStop(1, '#c8aaa0');
    g.fillStyle = gr; g.fillRect(x - 8, ey - 8, 16, 16);
    if (pupilY !== null) {
      const iy = ey + pupilY - 0.3;
      gr = g.createRadialGradient(x, iy, 0.5, x, iy, 3.4); gr.addColorStop(0, eyeCol); gr.addColorStop(0.75, eyeCol); gr.addColorStop(1, '#1c120c');
      g.fillStyle = gr; g.beginPath(); g.arc(x, iy, 3.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x + 0.8, iy + 1.2, 1.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0c0806'; g.beginPath(); g.arc(x, iy, 1.45, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(x - 1.2, iy - 1.3, 0.75, 0, Math.PI * 2); g.fill();
    }
    gr = g.createLinearGradient(0, ey - up * 1.1, 0, ey - up * 1.1 + 3.2); gr.addColorStop(0, 'rgba(60,28,18,.55)'); gr.addColorStop(1, 'rgba(60,28,18,0)');
    g.fillStyle = gr; g.fillRect(x - 8, ey - 8, 16, 10);   // the lid's shadow
    g.restore();
    // lash line along the top, a soft lower lid, the pink corner by the nose
    g.strokeStyle = 'rgba(32,16,10,.95)'; g.lineWidth = fem ? 1.9 : 1.3; g.beginPath(); top(); g.stroke();
    g.strokeStyle = 'rgba(110,55,45,.38)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x + o * w, ey - 0.4); bottom(); g.stroke();
    if (open > 0.3) { g.fillStyle = 'rgba(205,120,115,.7)'; g.beginPath(); g.ellipse(x - o * (w - 0.9), ey + 0.3, 0.9, 0.7, 0, 0, Math.PI * 2); g.fill(); }
    if (fem && open > 0.3) {   // shadow on the lid, liner flicked out at the corner, lashes
      g.save(); g.globalCompositeOperation = 'multiply';
      patch(x + o * 1, ey - up - 1.5, 8.5, 3.6, '120,70,90', 0.22); g.restore();
      g.strokeStyle = 'rgba(20,10,8,.95)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + o * (w - 0.4), ey - 0.6); g.lineTo(x + o * (w + 2.8), ey - 3); g.stroke();
      g.lineWidth = 0.7;
      for (let i = 0; i <= 6; i++) {
        const t = 0.2 + i * 0.13, u = 1 - t, X0 = x - o * w, X3 = x + o * w;
        const px = u * u * u * X0 + 3 * u * u * t * (x - o * w * 0.45) + 3 * u * t * t * (x + o * w * 0.5) + t * t * t * X3;
        const py = u * u * u * (ey + 0.5) + 3 * u * u * t * (ey - up * 1.28) + 3 * u * t * t * (ey - up * 1.18) + t * t * t * (ey - 0.4);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + o * (0.4 + t * 1.4), py - 1.9 - t * 0.5); g.stroke();
      }
    }
  } : (x, open, pupilY = 0) => {
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.ellipse(x, 58, 6.5, 5 * open, 0, 0, Math.PI * 2); g.fill();
    if (pupilY !== null) { g.fillStyle = '#1c1410'; g.beginPath(); g.arc(x, 58 + pupilY, 2.8, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = LINE; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, 58, 6.5, 5 * open, 0, Math.PI, Math.PI * 2); g.stroke();
  };
  // brows: drawn hair by hair, thick and upswept by the nose, thinning to the tail
  const browR = seeded((skin * 5 + (hair ?? 3) * 11) | 0);
  const brow = (x, inner, outer) => {   // inner / outer = height offsets at the nose side and the ear side
    const dir = x < cx ? 1 : -1;
    if (REAL) {
      const x0 = x + dir * 7, y0 = (fem ? 46 : 47) + inner, x2 = x - dir * 9, y2 = (fem ? 47 : 48) + outer;
      const xm = x - dir * (fem ? 2 : 1), ym = (fem ? 41.5 : 44) + (inner + outer) / 2;
      const P = t => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * xm + t * t * x2, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * ym + t * t * y2];
      g.strokeStyle = BROW; g.globalAlpha = 0.4; g.lineWidth = fem ? 1.7 : 2.8;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(xm, ym, x2, y2); g.stroke();
      g.globalAlpha = 0.85; g.lineWidth = fem ? 0.5 : 0.65;
      const n = fem ? 26 : 38;
      for (let i = 0; i < n; i++) {
        const t = browR(), [px, py0] = P(t), [qx, qy] = P(Math.min(1, t + 0.05)), th = (fem ? 1.5 : 2.5) * (1 - 0.6 * t);
        let tx = qx - px, ty = qy - py0; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const lift = (1 - t) * 1.1; let dx = tx, dy = ty - lift; const m = Math.hypot(dx, dy); dx /= m; dy /= m;
        const py = py0 + (browR() - 0.5) * th, len = (fem ? 1.8 : 2.4) + browR() * 1.3;
        g.beginPath(); g.moveTo(px - dx * len * 0.5, py - dy * len * 0.5); g.lineTo(px + dx * len * 0.5, py + dy * len * 0.5); g.stroke();
      }
      g.globalAlpha = 1; return;
    }
    g.strokeStyle = LINE; g.lineWidth = 3; g.beginPath(); g.moveTo(x - dir * 8, 47 + outer); g.lineTo(x + dir * 7, 47 + inner); g.stroke();
  };
  const blood = (x0, y0, x1, y1, w = 2.5) => { g.strokeStyle = BLOOD; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // nose (the real one is modelled: just its shadow and nostrils here)
  if (REAL) {
    g.fillStyle = 'rgba(70,30,20,.18)'; g.beginPath(); g.ellipse(cx, 76, 8, 3, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(50,20,12,.55)'; for (const nx of [cx - 3.5, cx + 3.5]) { g.beginPath(); g.ellipse(nx, 75, 1.8, 1.1, 0, 0, Math.PI * 2); g.fill(); }
    // the folds from the nose to the corners of the mouth, and the groove above the lip
    g.strokeStyle = `rgba(80,35,22,${fem ? 0.04 : 0.065})`; g.lineWidth = 2.4;
    for (const m of [-1, 1]) { g.beginPath(); g.moveTo(cx + m * 8.5, 74.5); g.quadraticCurveTo(cx + m * 13.5, 80, cx + m * 13, 89); g.stroke(); }
    g.strokeStyle = 'rgba(80,35,22,.1)'; g.lineWidth = 0.9;
    for (const m of [-1, 1]) { g.beginPath(); g.moveTo(cx + m * 1.8, 78); g.lineTo(cx + m * 2.6, 83.2); g.stroke(); }
  } else { g.strokeStyle = 'rgba(45,22,14,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, 62); g.lineTo(cx - 3, 73); g.lineTo(cx + 2, 74); g.stroke(); }
  const L = cx - 15, R = cx + 15;
  if (fem && REAL && expr !== 'dead') {   // a little blusher
    for (const ex of [cx - 23, cx + 23]) { const gr = g.createRadialGradient(ex, 74, 1, ex, 74, 11); gr.addColorStop(0, 'rgba(215,90,100,.2)'); gr.addColorStop(1, 'rgba(215,90,100,0)'); g.fillStyle = gr; g.beginPath(); g.arc(ex, 74, 11, 0, Math.PI * 2); g.fill(); }
  }
  if (expr === 'neutral') {
    eye(L, 1); eye(R, 1); brow(L, 0, 0); brow(R, 0, 0);
    if (REAL) {
      // lips: a darker upper lip with a bow in it, a fuller lower lip that catches the light, the line between them
      const lc = fem ? rgbOf(fem) : [(sr * 0.68 + 150 * 0.32) * 0.84, (sg * 0.68 + 78 * 0.32) * 0.84, (sb * 0.68 + 78 * 0.32) * 0.84];
      const lip = k => `rgb(${lc[0] * k | 0},${lc[1] * k | 0},${lc[2] * k | 0})`;
      g.fillStyle = lip(0.86); g.beginPath(); g.moveTo(cx - 10, 86);
      g.bezierCurveTo(cx - 7, 84.6, cx - 5, 82.6, cx - 3, 83); g.quadraticCurveTo(cx - 1.4, 83.3, cx, 84.1); g.quadraticCurveTo(cx + 1.4, 83.3, cx + 3, 83);
      g.bezierCurveTo(cx + 5, 82.6, cx + 7, 84.6, cx + 10, 86); g.quadraticCurveTo(cx, 87.2, cx - 10, 86); g.fill();
      g.fillStyle = lip(1); g.beginPath(); g.moveTo(cx - 9, 86.3); g.bezierCurveTo(cx - 6, fem ? 92.4 : 91, cx + 6, fem ? 92.4 : 91, cx + 9, 86.3); g.quadraticCurveTo(cx, 87.3, cx - 9, 86.3); g.fill();
      patch(cx, 88.9, 4.2, 1.3, '255,240,235', fem ? 0.32 : 0.16);           // light on the lower lip
      patch(cx, 94.5, 7, 2.2, '60,25,15', 0.14);                              // shade under it
      g.strokeStyle = 'rgba(60,20,15,.78)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(cx - 10, 86); g.quadraticCurveTo(cx, 87.5, cx + 10, 86); g.stroke();
      g.fillStyle = 'rgba(60,20,15,.3)'; for (const m of [-1, 1]) { g.beginPath(); g.arc(cx + m * 10.4, 86.2, 0.9, 0, Math.PI * 2); g.fill(); }
    } else { g.strokeStyle = LINE; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx - 9, 86); g.quadraticCurveTo(cx, 89, cx + 9, 86); g.stroke(); }
  } else if (expr === 'sip' || expr === 'gulp' || expr === 'smile') {   // [club2] at a glass: lips round the rim, cheeks drawn in, eyes half shut; swallowing; and a smile
    const sp = expr === 'sip', sm = expr === 'smile', o = sm ? 0.84 : sp ? 0.42 : 0.26;
    eye(L, o, sp ? 1.1 : sm ? 0 : 1.4); eye(R, o, sp ? 1.1 : sm ? 0 : 1.4); brow(L, sp ? -1.6 : -0.8, sp ? -0.4 : sm ? -1 : 0.4); brow(R, sp ? -1.6 : -0.8, sp ? -0.4 : sm ? -1 : 0.4);
    const lc = fem ? rgbOf(fem) : [(sr * 0.68 + 150 * 0.32) * 0.84, (sg * 0.68 + 78 * 0.32) * 0.84, (sb * 0.68 + 78 * 0.32) * 0.84], lip = k => `rgb(${lc[0] * k | 0},${lc[1] * k | 0},${lc[2] * k | 0})`;
    if (!sm) for (const m of [-1, 1]) {   // the cheeks, sucked in
      patch(cx + m * 21, 83, 7.5, 10, '60,22,14', sp ? 0.34 : 0.14); patch(cx + m * 24, 70, 8, 4, '255,240,230', sp ? 0.13 : 0.05); patch(cx + m * 10.5, 87, 3.4, 5, '60,22,14', 0.2);
    }
    if (sp) {   // parted and pushed forward round the glass: a small dark gap, the lower lip under it
      g.fillStyle = '#23100d'; g.beginPath(); g.ellipse(cx, 87.2, 6.6, 2.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = lip(0.9); g.beginPath(); g.moveTo(cx - 8, 87); g.bezierCurveTo(cx - 6.5, 83, cx - 3, 81.6, cx, 83); g.bezierCurveTo(cx + 3, 81.6, cx + 6.5, 83, cx + 8, 87); g.quadraticCurveTo(cx, 83.2, cx - 8, 87); g.fill();
      g.fillStyle = lip(1.06); g.beginPath(); g.moveTo(cx - 8, 87); g.bezierCurveTo(cx - 5.5, 94.5, cx + 5.5, 94.5, cx + 8, 87); g.quadraticCurveTo(cx, 91.4, cx - 8, 87); g.fill();
      patch(cx, 91.6, 3.6, 1.1, '255,240,235', 0.28); patch(cx, 96, 7, 2.4, '60,25,15', 0.2);
    } else if (sm) {   // the corners up, a little of the teeth, the cheeks lifted
      for (const m of [-1, 1]) { patch(cx + m * 21, 72, 9, 6, '255,235,225', 0.17); patch(cx + m * 15, 80.5, 3, 7, '80,32,20', 0.22); patch(cx + m * 15, 64.5, 8, 2, '70,30,20', 0.22); }
      g.fillStyle = '#2a100d'; g.beginPath(); g.moveTo(cx - 12, 83.2); g.quadraticCurveTo(cx, 87.4, cx + 12, 83.2); g.quadraticCurveTo(cx, 93.4, cx - 12, 83.2); g.fill();
      g.fillStyle = '#ece4d6'; g.beginPath(); g.moveTo(cx - 9.6, 84.6); g.quadraticCurveTo(cx, 87.8, cx + 9.6, 84.6); g.quadraticCurveTo(cx, 91, cx - 9.6, 84.6); g.fill();
      g.fillStyle = lip(0.88); g.beginPath(); g.moveTo(cx - 12.6, 82.6); g.bezierCurveTo(cx - 8, 83.6, cx - 4, 83.6, cx, 85); g.bezierCurveTo(cx + 4, 83.6, cx + 8, 83.6, cx + 12.6, 82.6); g.quadraticCurveTo(cx, 88.4, cx - 12.6, 82.6); g.fill();
      g.fillStyle = lip(1.02); g.beginPath(); g.moveTo(cx - 11.6, 84); g.quadraticCurveTo(cx, 96.4, cx + 11.6, 84); g.quadraticCurveTo(cx, 92.2, cx - 11.6, 84); g.fill(); patch(cx, 92.4, 4, 1.2, '255,240,235', 0.25);
    } else {   // pressed shut, swallowing
      g.fillStyle = lip(0.9); g.beginPath(); g.ellipse(cx, 86, 8.6, 1.7, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = lip(1); g.beginPath(); g.ellipse(cx, 88, 7.4, 1.9, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(60,20,15,.8)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(cx - 9, 86.8); g.quadraticCurveTo(cx, 87.6, cx + 9, 86.8); g.stroke();
    }
  } else if (expr === 'angry') {
    eye(L, 0.75); eye(R, 0.75); brow(L, 5, -3); brow(R, 5, -3);
    g.fillStyle = '#2a0d0a'; g.beginPath(); g.ellipse(cx, 87, 11, 5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ece6d8'; g.fillRect(cx - 8, 84, 16, 3);
  } else if (expr === 'hurt') {
    g.strokeStyle = LINE; g.lineWidth = 3;
    g.beginPath(); g.moveTo(L - 6, 54); g.lineTo(L + 5, 58); g.lineTo(L - 6, 62); g.stroke();
    g.beginPath(); g.moveTo(R + 6, 54); g.lineTo(R - 5, 58); g.lineTo(R + 6, 62); g.stroke();
    brow(L, -5, 2); brow(R, -5, 2);
    g.fillStyle = '#2a0d0a'; g.beginPath(); g.ellipse(cx, 88, 9, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ece6d8'; g.fillRect(cx - 6, 80, 12, 3);
    g.fillStyle = '#b5484a'; g.beginPath(); g.ellipse(cx, 93, 5, 3, 0, 0, Math.PI * 2); g.fill();
  } else if (expr === 'bleed') {
    eye(L, 0.55, 1.5); eye(R, 0.55, 1.5); brow(L, -5, 1); brow(R, -5, 1);
    g.strokeStyle = LINE; g.lineWidth = 2.5; g.beginPath();
    g.moveTo(cx - 10, 87); g.lineTo(cx - 5, 85); g.lineTo(cx, 88); g.lineTo(cx + 5, 85); g.lineTo(cx + 10, 88); g.stroke();
    blood(cx + 9, 88, cx + 11, 104); blood(cx - 2, 75, cx - 3, 83, 2);
    g.fillStyle = 'rgba(140,200,255,.8)'; g.beginPath(); g.ellipse(cx + 30, 46, 2, 3.5, 0, 0, Math.PI * 2); g.fill();   // sweat
  } else if (expr === 'choke') {
    // eyes bulging, brows pinched up, mouth gaping with the tongue out
    eye(L, 1.35, -0.5); eye(R, 1.35, -0.5); brow(L, -6, 2); brow(R, -6, 2);
    g.fillStyle = '#2a0d0a'; g.beginPath(); g.ellipse(cx, 89, 10, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c0505a'; g.beginPath(); g.ellipse(cx, 96, 6, 7, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(160,30,40,.6)'; g.lineWidth = 1; for (const ex of [L, R]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(ex - 6, 57 + i); g.lineTo(ex - 2, 58); g.stroke(); }
  } else if (expr === 'out') {
    // knocked out: eyes shut, mouth hanging open
    g.strokeStyle = LINE; g.lineWidth = 2.5;
    for (const ex of [L, R]) { g.beginPath(); g.moveTo(ex - 6, 58); g.quadraticCurveTo(ex, 61, ex + 6, 58); g.stroke(); }
    brow(L, 1, 1); brow(R, 1, 1);
    g.fillStyle = '#2a0d0a'; g.beginPath(); g.ellipse(cx + 2, 88, 6, 4, 0.2, 0, Math.PI * 2); g.fill();
    blood(cx + 6, 90, cx + 7, 97, 1.5);
  } else {   // dead
    eye(L, 0.45, null); eye(R, 0.6, null);
    g.fillStyle = '#1c1410'; g.beginPath(); g.arc(L, 56, 2.5, 0, Math.PI); g.fill(); g.beginPath(); g.arc(R + 1, 56, 2.5, 0, Math.PI); g.fill();
    brow(L, 1, 1); brow(R, 1, 1);
    g.fillStyle = '#2a0d0a'; g.beginPath(); g.ellipse(cx, 88, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
    blood(cx - 6, 89, cx - 9, 108, 3); blood(cx + 1, 75, cx + 2, 84, 2); blood(cx - 3, 75, cx - 4, 82, 2);
  }
  if (bruise >= 2) {
    // cuts and scabbed scars
    g.strokeStyle = '#7a0c0c'; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + 22, 44); g.lineTo(cx + 30, 52); g.stroke();
    g.beginPath(); g.moveTo(cx - 6, 92); g.lineTo(cx - 2, 96); g.stroke();
    if (bruise >= 3) { g.beginPath(); g.moveTo(cx - 28, 40); g.lineTo(cx - 18, 46); g.lineTo(cx - 12, 44); g.stroke(); g.beginPath(); g.moveTo(cx + 4, 66); g.lineTo(cx + 9, 70); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.userData.at = ++faceUses; return faceCache[key] = t;   // [mem]
}

// ---------------------------------------------------------------- wounds
// (the pictures for these, and for everything inside a body, come from insides.js)
const MAX_WOUNDS = 36;
// Layered wounds: 1 = through the skin, 2 = into muscle, 3 = down to bone.
const woundMat = layer => woundMats[layer - 1][Math.floor(Math.random() * 3)];
const FLESH_SIZE = [0.038, 0.052, 0.066];

// ---------------------------------------------------------------- insides
const BONE_COL = 0xe8dcc0, BRAIN_COL = 0xd98a9a;
// a cut face seen from the other side: same shape, picture mirrored
const mirrored = geo => { const g = geo.clone(), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); return g; };
const waistCapGeo = new THREE.PlaneGeometry(0.4, 0.21), sideCapGeo = new THREE.PlaneGeometry(0.236, 0.6), brainCapGeo = new THREE.CircleGeometry(0.113, 32);
const sideCapGeoL = mirrored(sideCapGeo), brainCapGeoL = mirrored(brainCapGeo);
const upperGeo = new THREE.BoxGeometry(0.4, 0.34, 0.21), lowerGeo = new THREE.BoxGeometry(0.38, 0.24, 0.2), halfGeo = new THREE.BoxGeometry(0.2, 0.6, 0.21);

// loose organs
const ORGANS = {
  liver: [0x6b1f1a, 0.062, [1.5, 0.7, 1.0]], stomach: [0xd98a8a, 0.052, [1.25, 0.9, 0.8]], kidney: [0x7a2a2a, 0.03, [0.8, 1.35, 0.7]],
  heart: [0x9c1a1a, 0.046, [1.0, 1.2, 1.0]], lung: [0xd9a0a8, 0.062, [0.75, 1.45, 0.8]],
};

// The head breaks apart in twelve pieces of scalp and face over a skull core.
const HEAD_R = 0.115, BANDS = [0, 0.36, 0.66, 1].map(v => v * Math.PI);
// A partial sphere gets texture coordinates stretched over the whole image, so
// every piece would show an entire face. Squeeze them back to the slice of the
// image that part of the head actually covers.
function sliceGeo(r, ws, hs, phi0, phiLen, th0, thLen) {
  const g = new THREE.SphereGeometry(r, ws, hs, phi0, phiLen, th0, thLen), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = Math.min(1, Math.max(0, uv.getX(i))), v = 1 - uv.getY(i);
    uv.setXY(i, (phi0 + u * phiLen) / (Math.PI * 2), 1 - (th0 + v * thLen) / Math.PI);
  }
  return g;
}
const pieceGeo = [0, 1, 2].map(b => [0, 1, 2, 3].map(q => sliceGeo(HEAD_R, 5, 4, q * Math.PI / 2, Math.PI / 2, BANDS[b], BANDS[b + 1] - BANDS[b])));
const EMPTY_GEO = new THREE.BufferGeometry();
const coreGeo = new THREE.SphereGeometry(0.099, 14, 10);
const coreHalfGeo = [sliceGeo(0.099, 8, 10, Math.PI / 2, Math.PI, 0, Math.PI), sliceGeo(0.099, 8, 10, Math.PI * 1.5, Math.PI, 0, Math.PI)];   // right, left
const pieceDir = (b, q, out) => { const th = (BANDS[b] + BANDS[b + 1]) / 2, ph = (q + 0.5) * Math.PI / 2; return out.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)); };

// ribcage, spine, breastbone, collarbones, shoulder blades and pelvis as one shape
const makeCage = lite => {   // [gore2] lite: for further off
  const parts = [];
  for (let i = 0; i < 10; i++) if (lite) parts.push(placed(new THREE.CylinderGeometry(0.019, 0.019, 0.044, 6), 0, -0.27 + i * 0.058, -0.06), placed(new THREE.ConeGeometry(0.010, 0.05, 4), 0, -0.28 + i * 0.058, -0.10, -Math.PI / 2 - 0.5)); else for (const g of vertebraGeos) parts.push(placed(g, 0, -0.27 + i * 0.058, -0.06));
  for (let i = 0; i < 9; i++) for (const m of [-1, 1]) {
    // each rib leaves the spine, swings out and round, and droops toward the front
    const w = 0.105 + 0.055 * Math.sin((i + 1.5) / 10 * Math.PI), y = 0.235 - i * 0.04, reach = i < 7 ? 1 : 0.62;
    const pts = [];
    for (let k = 0; k <= 7; k++) { const a = k / 7 * Math.PI * 0.93 * reach; pts.push(new THREE.Vector3(m * (0.014 + Math.sin(a) * w), y + 0.012 * Math.sin(a) - 0.05 * (k / 7) ** 1.5 * reach, 0.012 - Math.cos(a) * 0.085)); }
    parts.push(placed(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), lite ? 9 : 12, 0.0065, lite ? 3 : 5), 0, 0, 0));
  }
  parts.push(placed(new THREE.SphereGeometry(1, lite ? 6 : 10, lite ? 5 : 10), 0, 0.09, 0.094, 0.06, 0, 0, 0.017, 0.105, 0.007));   // breastbone
  for (const m of [-1, 1]) {
    parts.push(placed(lite ? new THREE.CylinderGeometry(0.0085, 0.0085, 0.13, 5) : longBone(0.0085, 0.13), m * 0.095, 0.245, 0.055, 0, m * 0.5, Math.PI / 2 - m * 0.1));       // collarbones
    parts.push(placed(new THREE.SphereGeometry(1, lite ? 6 : 10, lite ? 4 : 8), m * 0.115, 0.14, -0.092, 0.1, m * -0.25, m * 0.2, 0.048, 0.078, 0.007));   // shoulder blades
    parts.push(placed(new THREE.SphereGeometry(1, lite ? 7 : 12, lite ? 5 : 10, 0, Math.PI * 2, 0, Math.PI), m * 0.078, -0.245, -0.01, 0.25, m * 0.75, m * 0.35, 0.062, 0.068, 0.013));   // hip blades
    parts.push(placed(new THREE.TorusGeometry(0.034, 0.011, lite ? 4 : 6, lite ? 8 : 14), m * 0.045, -0.31, 0.01, 0.3, m * 0.5, 0));      // the rings below them
  }
  parts.push(placed(new THREE.ConeGeometry(0.036, 0.1, 8), 0, -0.3, -0.06, Math.PI, 0, 0, 1, 1, 0.45));          // tailbone
  return merge(parts);
}, cageGeo = makeCage(false); setLite(cageGeo, makeCage(true));

// one bone of the spine; and the parts of a torn-off jaw (in the head's space, or about its own middle)
const vertebraGeo = merge(vertebraGeos);
const toothMat = new THREE.MeshPhongMaterial({ color: 0xe6dcc0, specular: 0x777777, shininess: 70 }), tongueMat = new THREE.MeshPhongMaterial({ color: 0xa8383f, specular: 0x9a7a7a, shininess: 55 });
const teethArc = (R, y, z, up) => merge(Array.from({ length: 12 }, (_, i) => {
  const a = (i / 11 - 0.5) * 2.1, front = 1 - Math.abs(i - 5.5) / 5.5, w = 0.0042 - 0.0008 * front, h = 0.0075 + 0.0015 * front;
  return placed(new THREE.SphereGeometry(1, 8, 6), Math.sin(a) * R, y + up * h * 0.6, z + Math.cos(a) * R * 1.15, 0, a, 0, w, h, 0.0026 + 0.0016 * (1 - front));
}));
const upperTeethGeo = teethArc(0.034, -0.047, 0.045, -1), lowerTeethGeo = teethArc(0.033, 0.006, 0.012, 1);
const jawGeo = (() => {
  const pts = [];
  for (let i = 0; i <= 16; i++) { const a = (i / 16 - 0.5) * 2.75, back = Math.max(0, Math.abs(a) - 0.95); pts.push(new THREE.Vector3(Math.sin(a) * 0.040 * (1 + back * 0.2), -0.006 + back ** 1.3 * 0.105, 0.010 + Math.cos(a) * 0.042 - back * 0.02)); }
  const end = pts[16];
  return merge([placed(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.0082, 8), 0, 0, 0, 0, 0, 0, 1, 1.15, 1),
    placed(new THREE.SphereGeometry(1, 10, 8), 0, -0.010, 0.053, 0, 0, 0, 0.014, 0.011, 0.008),
    ...[-1, 1].map(m => placed(new THREE.SphereGeometry(1, 10, 8), m * end.x, end.y + 0.003, end.z, 0, 0, 0, 0.0115, 0.0095, 0.0085))]);
})();
const jawMeatGeo = placed(new THREE.SphereGeometry(1, 18, 10), 0, -0.010, 0.012, 0, 0, 0, 0.038, 0.011, 0.040);
const palateGeo = placed(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI), 0, -0.043, 0.040, 0, 0, 0, 0.040, 0.010, 0.046);
const tongueGeo = (() => {
  const g = new THREE.SphereGeometry(1, 16, 20), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), t = (1 - y) / 2;   // 0 at the root, 1 at the tip
    const groove = 0.25 * Math.exp(-((x / 0.3) ** 2)) * Math.max(0, z);
    P.setXYZ(i, x * (0.0155 - 0.003 * t) * (1 + 0.12 * Math.sin(y * 9)), -t * 0.062, (z - groove) * 0.0055 + 0.016 * Math.sin(t * 2.4));
  }
  g.computeVertexNormals();
  return g;
})();
// [gore2] how hard each thing hits, how wide, and how much it hurts
const BLOWS = { fist: [1, 0.034, 1], knee: [1.5, 0.045, 1.1], elbow: [1.4, 0.03, 1], kick: [1.6, 0.045, 1.1], stomp: [2.2, 0.05, 1.1], wall: [1.5, 0.06, 1], floor: [1.4, 0.06, 1], head: [1.2, 0.05, 1],
  hammer: [2.3, 0.022, 0.8], bat: [2.1, 0.038, 0.85], heavy: [4.2, 0.055, 0.7], sledge: [4.2, 0.055, 0.7], arm: [0.5, 0.036, 0.6], tool: [1.7, 0.036, 0.9] };
const G_SEVER = () => Dummy.gore.sever, w3b = new THREE.Vector3(), ANATOMY_AT = k => ANATOMY[k].at;
// The real ribs that cross a hole in the trunk, snapped at its edge and bent out of it. at, n: the hole and which way it
// faces (the trunk's space), R: how big it is.
const ribLine = (i, m) => { const w = 0.105 + 0.055 * Math.sin((i + 1.5) / 10 * Math.PI), y = 0.235 - i * 0.04, reach = i < 7 ? 1 : 0.62, pts = []; for (let k = 0; k <= 7; k++) { const a = k / 7 * Math.PI * 0.93 * reach; pts.push(new THREE.Vector3(m * (0.014 + Math.sin(a) * w) * 0.96, (y + 0.012 * Math.sin(a) - 0.05 * (k / 7) ** 1.5 * reach) * 0.95, (0.012 - Math.cos(a) * 0.085) * 0.93)); } return new THREE.CatmullRomCurve3(pts); };
const ribSpikes = (at, n, R) => {
  const parts = [], p = new THREE.Vector3(), t0 = new THREE.Vector3();
  for (let i = 0; i < 9; i++) for (const m of [-1, 1]) {
    const L = ribLine(i, m); let a = -1, b = -1; for (let k = 0; k <= 50; k++) if (L.getPoint(k / 50, p).distanceTo(at) < R) { if (a < 0) a = k / 50; b = k / 50; } if (a < 0) continue;
    for (const [t, way] of [[a, 1], [b, -1]]) {
      if (way > 0 ? a < 0.06 : b > 0.97) continue; const long = Math.min(0.5 * R, 0.014 + Math.random() * 0.026), out = 0.010 + Math.random() * 0.022, up = (Math.random() - 0.5) * 0.014;
      L.getPoint(Math.max(0, Math.min(1, t)), p); L.getTangent(Math.max(0, Math.min(1, t)), t0).multiplyScalar(way); const back = L.getPoint(Math.max(0, Math.min(1, t - way * 0.10)), new THREE.Vector3());
      const c = new THREE.CatmullRomCurve3([back, p.clone().addScaledVector(n, 0.001), p.clone().addScaledVector(t0, long * 0.55).addScaledVector(n, out * 0.4), p.clone().addScaledVector(t0, long).addScaledVector(n, out).setY(p.y + t0.y * long + up)]);
      const g = new THREE.TubeGeometry(c, 8, 0.0068, 7), P = g.attributes.position, q = new THREE.Vector3(), sp = Math.random() * 6; for (let j = 0; j < P.count; j++) { const u = Math.floor(j / 8) / 8; if (u > 0.60) { const e = (u - 0.60) / 0.40, an = (j % 8) / 7 * 6.28; c.getPointAt(u, q); const w = Math.max(0.10, 1 - e * (0.95 + 0.5 * Math.sin(an * 2 + sp))); P.setXYZ(j, q.x + (P.getX(j) - q.x) * w, q.y + (P.getY(j) - q.y) * w, q.z + (P.getZ(j) - q.z) * w); } } parts.push(g);
    }
  }
  if (!parts.length) return null; const g = merge(parts); g.computeVertexNormals(); return g;
};
const SILENT = new Set(['die', 'dieSlow', 'burnDie', 'heart', 'passout', 'wake', 'attack', 'taunt', 'grabbed', 'bomber']);
export class Dummy {
  // the game sets this to play a voice line: (dummy, event)
  // With their throat cut they can only choke on it, and they die without a word.
  static say(d, ev) {
    if (d.jawless) { if (!d.alive || d.state === 'out' || SILENT.has(ev)) return; ev = 'jaw'; }   // no jaw, no words
    else if (d.bleedOut) { if (!d.alive || d.state === 'out' || SILENT.has(ev)) return; if (ev !== 'throatCut') ev = 'throat'; }
    Dummy.onSay?.(d, ev);
  }
  // [gore2] Everything that can happen to a body, done once to stand-ins out of sight while a map is loading, so the first
  // wound, the first burst head and the first limb off don't each stop the headset to build their materials. The stand-ins'
  // materials are kept until the next map (they're what keeps the programs alive).
  static rehearse(world, scene, gore, renderer, camera, also = null) {   // also(): puts anything else that only turns up later (a blast, a muzzle flash) in the scene; returns what takes it away
    let off = null; const made = Dummy.kept ?? [], go = () => { const groups = made.map(d => d.group); if (gore.shown) groups.push(gore.warmShown ??= gore.shown.rehearse(made)); try { off = also?.(); } catch (e) { console.error(e); } gore.warm(renderer, scene, camera, groups); try { const k = off?.(); if (k?.length) { const g = new THREE.Group(); g.add(...k); groups.push(g); } } catch (e) { console.error(e); } gore.clear(); return groups; };
    if (Dummy.kept) return go();   // (they're only made once: every map after the first just asks for its own version of their materials)
    const was = { ...Dummy.gore }, blood = gore.blood, snd = gore.sound, say = Dummy.onSay, at = new THREE.Vector3(), dir = new THREE.Vector3(0, 0, -1);
    Object.assign(Dummy.gore, { wounds: true, guts: true, sever: true, beat: 3 }); gore.blood = 1; gore.sound = null; Dummy.onSay = null;
    const one = (o, f) => { try { const d = new Dummy(world, scene, gore, 0, 0, 0, o); d.mute = true; made.push(d); d.sync(); f(d); d.sync(); } catch (e) { console.error(e); } };
    const hit = (d, b, kind, big, n) => { const p = b ? b.a.pos.clone().lerp(b.b.pos, 0.5) : d.vit.toWorld(at.set(0.03, 0.02, 0.107), new THREE.Vector3()); d.addWound(b, p, dir, kind, big, n); };
    for (const female of [false, true]) {
      one({ female, hair: 0x2a1b10, hairStyle: female ? 0 : 13 }, d => { for (const b of [null, d.bone.lUpperArm, d.bone.lForearm, d.bone.rThigh, d.bone.rShin]) { hit(d, b, 'bullet', false); hit(d, b, 'bullet', true); hit(d, b, 'stab'); hit(d, b, 'slash', true); } hit(d, d.bone.head, 'bullet', false); hit(d, d.bone.head, 'slash'); d.vit.open(at.set(0, 0, 0.105), at.clone(), 0.03); d.headShot(d.p.head.pos.clone(), dir, 3, { big: true, dist: 3 }); });   // (3: always a hole, never the whole head)
      one({ female, hair: 0x2a1b10, hairStyle: 3 }, d => { d.disembowel(d.vit.toWorld(at.set(0, -0.12, 0.1), new THREE.Vector3())); d.breakBone(d.bone.rShin, 0.5, true); d.sawOff(d.bone.lUpperArm, 0); d.ripLimb(d.bone.rThigh); d.ripJaw(); });
      one({ female, hair: 0x2a1b10, hairStyle: 3, beard: female ? undefined : 2, shirtless: !female }, d => { d.slitThroat(); d.saw(d.bone.lForearm, 0, 1, 0, 0.01); d.saw(d.bone.lThigh, 0, 1, 0, 0.01); d.explodeHead(); });
    }
    // beaten open too, dressed and bare: trunk, limbs, hand, neck, and a face all the way to the skull
    const thump = (d, b, t, n, v = null) => { for (let i = 0; i < n; i++) { if (b && (b.severed || b.lost)) return; d.state = 'stand'; const p = v ? d.vit.toWorld(at.fromArray(v), new THREE.Vector3()) : b.a.pos.clone().lerp(b.b.pos, t).addScaledVector(dir, -0.05); d.beat(b, p, dir, 6.5, 'fist'); } };
    for (const bare of [false, true]) one({ hair: 0x2a1b10, hairStyle: 11, beard: 2, shirtless: bare, hp: 1e9 }, d => {
      d.sync(); thump(d, null, 0, 9, [0.06, 0.10, 0.11]); thump(d, null, 0, 7, [0, -0.13, 0.11]); thump(d, null, 0, 3, [0, 0.33, 0.06]); for (const [n, t, k] of [['rUpperArm', 0.6, 5], ['rForearm', 1.2, 4], ['lForearm', 0.5, 4], ['rThigh', 0.5, 5], ['rShin', 0.95, 5]]) thump(d, d.bone[n], t, k);
      const H = d.headMesh; for (const [x, y, k] of bare ? [[0.04, -0.02, 3]] : [[0.05, -0.02, 5], [-0.04, 0.03, 5], [0, -0.01, 4], [0.03, 0.05, 5], [-0.05, -0.03, 4], [0, -0.06, 5], [0.04, 0.02, 4]]) for (let i = 0; i < k; i++) if (H.visible && !d.headGone) d.beat(d.bone.head, at.set(x, y, 0.11).applyQuaternion(H.quaternion).add(H.position).clone(), dir, 6.5, 'fist');
    });
    // the first light blow on bare skin, and a shot in a face that's been beaten already
    for (const bare of [false, true]) for (const hairStyle of [11, 3]) one({ hair: 0x2a1b10, hairStyle, beard: 2, shirtless: bare, hp: 1e9 }, d => {
      d.sync(); thump(d, null, 0, 1, [0.06, 0.10, 0.11]); for (const n of ['lUpperArm', 'rForearm', 'lThigh', 'rShin']) thump(d, d.bone[n], 0.5, 1);
      const H = d.headMesh; for (let i = 0; i < 4; i++) d.beat(d.bone.head, at.set(0.04, -0.01, 0.11).applyQuaternion(H.quaternion).add(H.position).clone(), dir, 6.5, 'fist'); if (hairStyle === 11) d.headShot(d.p.head.pos.clone(), dir, 3, { big: true, dist: 3 });
    });
    // [gore2] what the manor's people wear and nobody else does (things sewn onto a trunk, gloves, sleeves to the wrist): beaten, opened, sawn at and all of them together
    const bit = new THREE.PlaneGeometry(0.01, 0.01); bit.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    const sew = (d, m, kind, o) => { const t = new THREE.MeshLambertMaterial(o); d.soaks.get(m).attach(t, kind); (d.ownMats ??= []).push(t); m.add(new THREE.Mesh(bit, t)); };
    const cut = (d, n) => d.saw(d.bone[n], 0, 1, 0, 0.01), open = d => d.vit.open(at.set(0, 0, 0.105), at.clone(), 0.05), hitAll = d => { thump(d, null, 0, 2, [0.06, 0.10, 0.11]); for (const n of ['lForearm', 'rForearm', 'lUpperArm', 'rThigh', 'rShin']) thump(d, d.bone[n], 0.5, 1); };
    for (const way of [d => hitAll(d), d => { open(d); cut(d, 'lForearm'); cut(d, 'rForearm'); }, d => { cut(d, 'lForearm'); cut(d, 'rForearm'); cut(d, 'lUpperArm'); cut(d, 'rShin'); hitAll(d); }, d => { cut(d, 'lForearm'); cut(d, 'rForearm'); cut(d, 'lUpperArm'); cut(d, 'rShin'); hitAll(d); open(d); hitAll(d); }])
      for (const dressed of [true, false]) one({ hair: 0x2a1b10, hairStyle: 11, beard: 0, shirtless: !dressed, hp: 1e9 }, d => {
        if (dressed) { const T = d.torsoMesh; sew(d, T, 0, { vertexColors: true, side: THREE.DoubleSide }); sew(d, T, 0, {}); for (const [n, kind] of [['lForearm', 0], ['rForearm', 1]]) { const m = d.bone[n].mesh; m.material.map = T.material.map; sew(d, m, kind, {}); } }
        d.sync(); way(d); });
    one({ hair: null, beard: 0, armor: 1 }, d => sew(d, d.torsoMesh, 0, { vertexColors: true, side: THREE.DoubleSide }));   // (and not a mark on them: the first one to walk in)
    one({ hair: 0x2a1b10, hairStyle: 11, beard: 0 }, d => d.splitWaist(d.p.pelvis.pos.clone()));
    catchUp(1e9); for (const d of made) d.sync();
    for (const d of made) { d.group.removeFromParent(); world.removeBody(d); for (const p of d.all) p.gone = true; d.gone = true; }
    Dummy.kept = made;
    Object.assign(Dummy.gore, was); gore.blood = blood; gore.sound = snd; Dummy.onSay = say; return go();
  }
  // the realistic look (true) or the original simple dummies (false); applies to new dummies
  static get realistic() { return REAL; }
  static set realistic(v) { REAL = !!v; }
  // what the gore setting allows
  static cage = cageGeo;
  static gore = { sever: true, wounds: true, guts: true };
  constructor(world, scene, fx, x, z, yaw, opts = {}) {
    this.world = world; this.scene = scene; this.fx = fx; fx?.shown?.add(this);
    const sc = this.s = opts.scale ?? 1;
    this.type = opts.type ?? 'dummy'; this.armor = opts.armor ?? 0; this.dmgToPlayer = opts.dmg ?? 10;
    this.root = { x, z }; this.yaw = yaw;
    this.alive = true; this.hp = opts.hp ?? 100; this.state = 'stand';
    this.aggro = !!opts.aggro; this.speed = opts.speed ?? 1; this.gone = false;
    this.downT = 0; this.rise = 1; this.stun = 0; this.bleeding = 0; this.headGone = false;
    this.phase = Math.random() * 6; this.moveAmt = 0; this.time = Math.random() * 10;
    this.wanderT = 0; this.wanderYaw = yaw; this.wandering = false;
    this.sliceCd = 0;
    this.gutted = false; this.guts = [];
    this.heldBy = null; this.choked = false; this.chokeT = 0; this.outT = 0; this.heartOut = false; this.cleaved = false;
    this.burnT = 0; this.fireT = 0; this.skeleton = false; this.bruise = 0; this.organs = []; this.split = null; this.halves = [];
    this.throatCut = false; this.bleedOut = false; this.throatT = 0; this.throb = 0;
    this.headPieces = null; this.headL = null; this.woundCount = new Map();
    this.maxHp = this.hp; this.hurtT = 0; this.angry = false; this.expr = ''; this.clutch = null; this.wounds = [];
    this.onDeath = null;
    this.vit = new Vitals(this);
    this.peels = []; this.strain = 0;
    this.stg = { vx: 0, vz: 0, lx: 0, lz: 0, a: 0 }; this.fallDir = null;

    // a woman: her own frame, clothes, hair, face and (from the game) a higher voice
    this.female = !!opts.female; this.fem = this.female ? LIPS[Math.floor(Math.random() * LIPS.length)] : 0;
    const R = this.R = this.female ? FREST : REST;
    if (this.female && opts.muscle == null) opts = { ...opts, muscle: 0.86 };
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.p = {}; this.all = []; this.sticks = [];
    for (const k in R) {
      const [rx, ry, rz] = R[k];
      const p = new Particle(x + (rx * c + rz * s) * sc, ry * sc, z + (-rx * s + rz * c) * sc, (RADIUS[k] ?? 0.05) * sc, TORSO.includes(k) ? 0.6 : 1);
      p.body = this; p.name = k;
      p.noSelf = k === 'head' || TORSO.includes(k);   // these sit inside the body's own collision shapes
      this.p[k] = p; this.all.push(p); world.add(p);
    }
    const stick = (a, b, opts) => { const st = world.stick(this.p[a], this.p[b], { ...opts, body: this }); this.sticks.push(st); return st; };
    for (let i = 0; i < TORSO.length; i++) for (let j = i + 1; j < TORSO.length; j++) stick(TORSO[i], TORSO[j]);
    for (const [a, b, len] of LIMITS) stick(a, b, { len: len * sc, min: true });

    this.group = new THREE.Group(); scene.add(this.group);
    const skin = opts.skin ?? SKIN, shirt = opts.shirtless ? skin : opts.shirt ?? (this.female ? TOPS : SHIRTS)[Math.floor(Math.random() * (this.female ? TOPS : SHIRTS).length)];
    const pants = opts.pants ?? (this.female ? FPANTS[Math.floor(Math.random() * FPANTS.length)] : PANTS);
    this.shirtless = !!opts.shirtless;
    this.bones = []; this.bone = {};
    const dress = this.dress = REAL ? dressKinds(this.female, opts.muscle ?? 1) : null;
    if (dress && opts.shoe != null) dress.shoe = opts.shoe;   // which shirt, trousers and shoes
    for (const [name, a, b, r, hp, leg] of BONES) {
      const st = stick(a, b);
      const bone = { name, a: this.p[a], b: this.p[b], r: r * sc, hp: hp * (opts.tough ?? 1), leg, stick: st, severed: false, mesh: null };
      if (name !== 'head') {
        const col = leg ? pants : (name.includes('Upper') ? shirt : skin);
        bone.len = st.len;
        if (REAL) {
          const mu = opts.muscle && /Arm|Forearm/.test(name) ? opts.muscle : opts.muscle && !leg ? 1 : opts.muscle ? 1 + (opts.muscle - 1) * 0.6 : 1;   // thicker arms (and legs, a bit)
          const [k0, k1, bulge0, at] = LIMB_SHAPE[name], bulge = bulge0 * mu * mu, r0 = r * sc * k0 * mu, r1 = r * sc * k1 * (1 + (mu - 1) * 0.6), L = st.len;
          bone.mesh = new THREE.Mesh(taperedLimb(r0, r1, L, bulge * sc, at), new THREE.MeshLambertMaterial({ color: col, map: col === skin ? null : limbTex(leg ? dress.pants + (name.endsWith('Shin') ? 'Shin' : '') : 'sleeve') }));
          bone.shape = [r0, r1, bulge * sc, at, L]; bone.from = 0; bone.to = 1;
          // radius at a point along it (local y), so wounds sit on the skin
          bone.rAt = y => { const t = Math.max(0, Math.min(1, y / L + 0.5)); return r0 + (r1 - r0) * t + bulge * sc * Math.exp(-(((t - at) / 0.22) ** 2)); };
          if (name.endsWith('Forearm')) {
            const hand = new THREE.Mesh(realHand[name[0]], bone.mesh.material); hand.position.y = L / 2 + r1 * 0.5; hand.scale.setScalar(sc); bone.mesh.add(hand); bone.extra = hand;
            if (opts.wraps) {   // cloth wraps round the wrist and across the knuckles
              const wr = new THREE.Mesh(new THREE.CylinderGeometry(r1 * 1.14, r1 * 1.2, 0.075 * sc, 12, 1, true), wrapMat); wr.position.y = L / 2 - 0.02 * sc; bone.mesh.add(wr);
              const kn = new THREE.Mesh(new THREE.CylinderGeometry(r1 * 1.32, r1 * 1.22, 0.07 * sc, 12, 1, true), wrapMat); kn.position.y = 0.06 * sc; kn.scale.set(1.08, 1, 0.62); hand.add(kn);
            }
          }
          if (name.endsWith('Shin')) { const shoe = new THREE.Mesh(SHOES[dress.shoe], shoeMat(dress.shoe)); shoe.position.y = L / 2; shoe.scale.setScalar(sc); bone.mesh.add(shoe); bone.extra = shoe; (this.shoes ??= []).push(shoe); }
        } else bone.mesh = new THREE.Mesh(capsule(r * sc, st.len), new THREE.MeshLambertMaterial({ color: col }));
        this.group.add(bone.mesh);
      }
      this.bones.push(bone); this.bone[name] = bone;
    }
    this.skin = skin;
    this.hair = opts.hair !== undefined ? opts.hair : HAIR[Math.floor(Math.random() * HAIR.length)];
    // the haircut (opts.hairStyle: an index into MAN_CUTS / FEM_CUTS) and, on a man, a beard (opts.beard: 0 none,
    // 1 goatee, 2 full, 3 short, 4 moustache); the scalp under it is painted to match (receding, balding, shaved)
    const pick = a => a[Math.floor(Math.random() * a.length)];
    this.cut = Math.min((this.female ? FEM_CUTS : MAN_CUTS).length - 1, opts.hairStyle ?? (this.female ? Math.floor(Math.random() * FEM_CUTS.length)
      : opts.muscle > 1.2 ? pick([1, 1, 4, 8, 10, 12, 5]) : pick([0, 0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 12, 13])));
    this.beard = this.female || !REAL ? 0 : opts.beard ?? (Math.random() < (opts.muscle > 1.2 ? 0.6 : 0.45) ? pick([1, 2, 2, 3, 3, 4]) : 0);
    this.scalp = REAL && !this.female && this.hair !== null ? MAN_CUTS[this.cut][2] ?? 0 : 0;
    this.edge = REAL ? hairGeoFor(this.female, this.cut, this.beard).userData : null;   // (the hair's edge, for the scalp's paint)
    this.headMesh = new THREE.Mesh(headGeo, new THREE.MeshLambertMaterial({ map: faceTex(skin, this.hair, 'neutral', 0, this.fem, this.scalp, this.edge) }));
    this.torsoMesh = new THREE.Mesh(REAL ? (this.female ? femTorsoGeo : realTorsoGeo) : torsoGeo, new THREE.MeshLambertMaterial({ color: shirt, map: REAL ? (opts.shirtless ? muscleTex() : shirtTex(dress.shirt)) : null }));
    this.headMesh.scale.setScalar(sc); this.torsoMesh.scale.setScalar(sc);
    if (opts.muscle && !this.female) this.torsoMesh.scale.set(sc * (1 + (opts.muscle - 1) * 0.55), sc, sc * (1 + (opts.muscle - 1) * 0.4));   // broad in the chest
    if (this.female) this.torsoMesh.scale.set(sc * 0.92, sc, sc * 0.95);
    // a neck you can see (and get a hand round)
    this.neckMesh = new THREE.Mesh(capsule(0.046 * sc, 0.1 * sc), new THREE.MeshLambertMaterial({ color: skin }));
    this.group.add(this.headMesh, this.torsoMesh, this.neckMesh);
    if (REAL) {
      // nose and ears, hair with some volume, a shirt collar and a belt
      this.faceMesh = new THREE.Mesh(realFace, this.neckMesh.material);
      this.noseMat = new THREE.MeshLambertMaterial({ color: skin, vertexColors: true });   // its own, so it burns with its face
      this.faceMesh.add(new THREE.Mesh(realNose, this.noseMat));
      const cut = this.cut, cuts = this.female ? FEM_CUTS : MAN_CUTS;
      this.hairMesh = new THREE.Mesh(hairGeoFor(this.female, cut, this.beard), new THREE.MeshLambertMaterial({ color: this.hair ?? 0x2a1b10, map: cuts[cut][4] ? curlTex() : hairTex(), vertexColors: true, side: THREE.DoubleSide }));
      this.hairMesh.visible = this.hair !== null && !opts.armor;
      this.headMesh.add(this.faceMesh, this.hairMesh);
      const seat = new THREE.Mesh(this.female ? (femSeat ??= seatUV(shapedTorso(-0.38, -0.255, -1, 1, 0, 0, y => femW(Math.max(y, -0.3)) * 1.03 * seatRound(y), y => (torsoHalfD(Math.max(y, -0.3)) + 0.005) * seatRound(y)))) : realSeat, this.bone.lThigh.mesh.material);
      this.torsoMesh.add(seat);
      const belt = new THREE.Mesh(realBelt, beltMat);
      belt.position.y = -0.262; belt.scale.set(torsoHalfW(-0.262) + 0.004, 1, torsoHalfD(-0.262) + 0.004);
      this.torsoMesh.add(belt);
      this.neckMesh.geometry = capsule(0.054 * sc, 0.1 * sc);
    }
    if (opts.armor) {
      // riot gear: helmet with a visor and a padded vest
      const navy = new THREE.MeshLambertMaterial({ color: 0x1c2638 });
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), navy);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.131, 14, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.3, Math.PI * 0.22), new THREE.MeshLambertMaterial({ color: 0x0a0e14, transparent: true, opacity: 0.6 }));
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.25), navy); vest.position.y = 0.03;
      this.headMesh.add(helm, visor); this.torsoMesh.add(vest);
    }
    if (opts.bomb) {
      // a vest of dynamite
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.23), new THREE.MeshLambertMaterial({ color: 0x4a3a24 })); strap.position.y = -0.05;
      this.torsoMesh.add(strap);
      for (let i = 0; i < 6; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0xb3261e })); st.position.set(-0.15 + i * 0.06, -0.05, 0.125); strap.parent.add(st); }
      this.bombLight = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), new THREE.MeshBasicMaterial({ color: 0x330000 })); this.bombLight.position.set(0, 0.06, 0.13); this.torsoMesh.add(this.bombLight);
    }
    this.stumps = [];
    // everything that goes pale, and its healthy colour
    this.skins = new Map([this.headMesh.material, this.neckMesh.material, ...(this.noseMat ? [this.noseMat] : []),
      ...this.bones.filter(b => b.name.endsWith('Forearm') || this.shirtless && b.name.endsWith('UpperArm')).map(b => b.mesh.material), ...(this.shirtless ? [this.torsoMesh.material] : [])].map(m => [m, m.color.clone()]));
    this.soaks = new Map();
    for (const m of [this.torsoMesh, this.headMesh, ...this.bones.filter(b => b.mesh).map(b => b.mesh)]) {
      const bare = m === this.headMesh || this.bones.some(b => b.mesh === m && (b.name.endsWith('Forearm') || this.shirtless && b.name.endsWith('UpperArm'))) || this.shirtless && m === this.torsoMesh;
      this.soaks.set(m, new Soak(m, m === this.torsoMesh || m === this.headMesh ? -1 : 1, bare ? 1 : 0));
    }
    this.soaks.set(this.neckMesh, new Soak(this.neckMesh, -1, 1));
    if (this.hairMesh) { this.soaks.get(this.headMesh).attach(this.hairMesh.material); this.soaks.get(this.headMesh).attach(this.noseMat, 1); }
    // solid shapes: trunk, head and every limb, against outsiders and against the body's own loose parts
    const P = this.p;
    this.torsoCaps = [{ a: P.pelvis, b: P.neck, r: 0.115 * sc, self: true }, { a: P.lSh, b: P.lHip, r: 0.075 * sc, self: true }, { a: P.rSh, b: P.rHip, r: 0.075 * sc, self: true }];
    this.headCap = { a: P.head, b: P.head, r: 0.105 * sc, self: true };
    this.solid = { owner: this, center: P.chest, caps: [...this.torsoCaps, this.headCap, ...this.bones.filter(b => b.name !== 'head').map(b => ({ bone: b, r: b.r, self: true }))] };
    world.bodies.push(this.solid);
    if (opts.legless) {   // crawlers come already missing their legs
      this.ripping = true; this.sever(this.bone.lThigh); this.sever(this.bone.rThigh); this.ripping = false;
      this.bleeding = 0; this.state = 'crawl'; this.vit = new Vitals(this);   // (they've always been like this)
    }
    for (const b of this.bones) if (b.name !== 'head') world.rods.push({ bone: b, r: b.r, body: this });
    this.sync();
  }

  // A neck only bends so far: keep the head from folding back or sideways into
  // the shoulders (it used to when someone grabbed the throat and pulled).
  _neckLimit() {
    const P = this.p, hd = P.head;
    if (this.bone.head.severed || this.headGone || this.split || hd.pinned || hd.detached || this.neckSnapped) return;
    const up = t1.subVectors(P.neck.pos, P.pelvis.pos).normalize();
    const fwd = t3.crossVectors(t2.subVectors(P.rSh.pos, P.lSh.pos), up).normalize();
    const d = w1.subVectors(hd.pos, P.neck.pos), len = d.length();
    if (len < 1e-4) return;
    d.divideScalar(len);
    const along = d.dot(up), back = -d.dot(fwd);
    // alive: held fairly upright; dead or out cold ([body2]): floppy, but never through the shoulders
    if (this.alive && this.state !== 'out' ? along > 0.6 && back < (this.throatCut ? 0.42 : 0.2) : (this.mus?.lk > 0 ? along > -0.1 : along > 0.15) && back < (this.throatCut ? 0.75 : 0.55)) return;   // [body2] (hanging limp from a hand it lolls right over: muscle.js stops it, and the two mustn't fight)
    const k = this.alive ? 0.35 : 0.2;
    w2.copy(up).multiplyScalar(0.95).addScaledVector(fwd, 0.16).normalize().multiplyScalar(len).add(P.neck.pos);
    const ex = (w2.x - hd.pos.x) * k, ey = (w2.y - hd.pos.y) * k, ez = (w2.z - hd.pos.z) * k;
    hd.pos.x += ex; hd.pos.y += ey; hd.pos.z += ez;
    hd.prev.x += ex * 0.85; hd.prev.y += ey * 0.85; hd.prev.z += ez * 0.85;
  }

  canStand() { const b = this.bone; return !(this.tooHurt || this.vit.cantStand || b.lThigh.severed || b.rThigh.severed || b.lShin.severed || b.rShin.severed || b.lThigh.lost || b.rThigh.lost || b.lShin.lost || b.rShin.lost); }

  // one physics tick of "muscles"
  tick(h, player, hostile) {
    this.time += h;
    this.sliceCd -= h;
    // in someone's hand: steady it instead of letting it swing round and round
    if (this.heldBy && !MU.BODY2.on) for (const p of this.all) if (!p.pinned) p.prev.lerp(p.pos, 0.12);
    // both ends of a limb in your hands: force them together and it snaps
    if (this.heldBy) for (const b of this.bones) if ((b.a.pinned || MU.gripped(b.a)) && (b.b.pinned || MU.gripped(b.b)) && !b.broken && b.len && b.a.pos.distanceTo(b.b.pos) < b.len * 0.72) { this.breakBone(b, 0.5, Math.random() < 0.5); break; }
    if (!this.choked) this.chokeT = Math.max(0, this.chokeT - h * 0.5);
    this._neckLimit();
    if (this.throatCut) this._throat(h);
    this.vit.update(h);
    if (this.peels.length) this._peeling(h);
    this._straining(h);
    // a broken limb never lies straight again
    for (const b of this.bones) if (b.bent && b.fold) {
      const A = b.fold.a, B = b.fold.b, d = A.pos.distanceTo(B.pos);
      if (d <= b.bent || d < 1e-4) continue;
      const wa = A.pinned ? 0 : 1, wb = B.pinned ? 0 : 1;
      if (wa + wb === 0) continue;
      t1.subVectors(B.pos, A.pos).multiplyScalar((d - b.bent) / d / (wa + wb) * 0.5);
      A.pos.addScaledVector(t1, wa); B.pos.addScaledVector(t1, -wb); A.prev.addScaledVector(t1, wa * 0.9); B.prev.addScaledVector(t1, -wb * 0.9);
    }
    if (MU.BODY2.on && MU.after(this, h)) return;   // [body2] limp joints, landings, and being held
    if (!this.alive) { if (this.twT > 0) this._twitch(h); return; }
    if (this.state === 'out') {
      // passed out; comes round after ten seconds
      if ((this.outT -= h) <= 0) { this.state = 'down'; this.downT = 0.6; Dummy.say(this, 'wake'); }
      return;
    }
    if (this.tased > 0) { this.taseTick(h); return; }
    if (this.heldBy) {
      this.stun = 0.5;
      if (this.choked && !this.bleedOut) {
        // hands up to claw at the hand round their throat
        this.chokeT += h;
        if (this.chokeT > 1 && Math.random() < h * 0.6) Dummy.say(this, 'choke');
        for (const k of ['lHand', 'rHand']) {
          const p = this.p[k]; if (p.detached || p.pinned || p.limp) continue;
          const tx = this.heldBy.pos.x - p.pos.x, ty = this.heldBy.pos.y - 0.04 - p.pos.y, tz = this.heldBy.pos.z - p.pos.z;
          p.pos.x += tx * 0.22; p.pos.y += ty * 0.22; p.pos.z += tz * 0.22;
          p.prev.x += tx * 0.17; p.prev.y += ty * 0.17; p.prev.z += tz * 0.17;
        }
        if (this.chokeT > 4) { this.state = 'out'; this.outT = 10; this.chokeT = 0; Dummy.say(this, 'passout'); }
      }
      return;
    }
    const v = this.vit, lv = v.level;
    this.stun = Math.max(0, this.stun - h * 1.4 * (1 - 0.6 * lv));
    this.hurtT -= h; this.angry = hostile;
    const P = this.p;
    // press a hand over the latest wound for a while
    if (this.clutch) {
      const c = this.clutch, hand = P[c.hand], part = c.decal.parent;
      if ((c.t -= h) <= 0 || !part || !part.visible || hand.detached || hand.limp) { hand.ghost = false; this.clutch = null; }
      else if (!hand.pinned) {
        w1.copy(c.decal.position).applyQuaternion(part.quaternion).add(part.position);
        const k = 0.2, ex = (w1.x - hand.pos.x) * k, ey = (w1.y - hand.pos.y) * k, ez = (w1.z - hand.pos.z) * k;
        hand.pos.x += ex; hand.pos.y += ey; hand.pos.z += ez;
        hand.prev.x += ex * 0.75; hand.prev.y += ey * 0.75; hand.prev.z += ez * 0.75;
        // [gore2] it comes through their fingers, and the hand's red from then on
        if (w1.distanceToSquared(hand.pos) < 0.012 && (c.wet = (c.wet ?? 0.4) - h) <= 0) {
          c.wet = 0.8 + Math.random() * 0.8; const fore = this.bone[c.hand[0] + 'Forearm'];
          if (fore?.mesh && !fore.severed) this.soak(fore.mesh, 0, fore.len / 2 + 0.05 * this.s, 0, 0.055);
          this.fx.jet(hand.pos, t1.set(0, -1, 0), 2, 0.25, 0.3);
        }
      }
    }

    // it goes on hurting, so they keep going back to it
    if (!this.clutch && !this.bleedOut && !v.armsDead && (v.clutchT -= h) <= 0) {
      v.clutchT = 1 + Math.random() * 4 * (1.4 - lv);
      const sore = this.wounds.filter(w => w.decal.parent && w.decal.parent !== this.headMesh && w.decal.parent.visible);
      if (lv > 0.18 && sore.length) this._holdWound(sore[Math.floor(Math.random() * sore.length)], 4 + Math.random() * 3 + 6 * lv);
    }

    if (MU.BODY2.on && MU.upright(this, h)) return;   // [body2] off balance, going over, down, getting up
    if (this.state === 'down') {
      const fd = this.fallDir;
      if (fd && fd.t < 0.9) {
        // the reflex: hands out ahead to catch the floor, chin tucked
        fd.t += h;
        const k = 0.05 * (1 - fd.t / 0.9), pel = P.pelvis.pos;
        for (const [hk, sd] of [['lHand', -1], ['rHand', 1]]) {
          const p = P[hk]; if (p.detached || p.pinned || p.limp) continue;
          const tx = pel.x + fd.x * 0.55 - fd.z * sd * 0.22, tz = pel.z + fd.z * 0.55 + fd.x * sd * 0.22, ty = Math.max(0.08, Math.min(p.pos.y, pel.y - 0.2));
          const ex = (tx - p.pos.x) * k, ey = (ty - p.pos.y) * k, ez = (tz - p.pos.z) * k;
          p.pos.x += ex; p.pos.y += ey; p.pos.z += ez; p.prev.x += ex * 0.8; p.prev.y += ey * 0.85; p.prev.z += ez * 0.8;
        }
      }
      this.downT -= h;
      if (this.downT <= 0 && this.canStand() && !this.bleedOut && v.failRise()) this.downT = 1.3 + Math.random() * 1.8;
      if (this.downT <= 0) {
        if (this.canStand()) { this.state = 'stand'; this.rise = 0; this.root.x = P.pelvis.pos.x; this.root.z = P.pelvis.pos.z; }
        else this.state = 'crawl';
      }
      return;
    }
    if (this.state === 'dying') hostile = false;
    if (this.drive) { this.goal = this.drive; this.goalSpeed = this.driveK ?? 1; }   // [v71] a boss, going where his move takes him (bosses.js)
    const gx = this.goal ? this.goal.x : player.x, gz = this.goal ? this.goal.z : player.z;
    const dx = gx - P.pelvis.pos.x, dz = gz - P.pelvis.pos.z, dist = Math.hypot(dx, dz) || 1;
    if (this.state === 'crawl') {
      if (this.begTo) { this._beg(h, this.begTo); return; }   // [v71] (alive.js)
      if (this.crawlTo && !v.armsDead) { this._crawl(h, this.crawlTo, lv); return; }
      if (hostile && dist > 0.6 && !v.armsDead) {
        t1.set(dx / dist * 7 * h, 0, dz / dist * 7 * h);
        for (const k of ['chest', 'lHand', 'rHand']) if (!P[k].detached && !P[k].pinned && !P[k].limp) P[k].push(t1, h);
      }
      return;
    }

    // standing / walking
    this.rise = Math.min(1, this.rise + h * (0.9 - 0.6 * lv));
    let speed = 0, want = this.yaw;
    if (this.state === 'dying') { if (Math.random() < h * 1.5) this.wanderYaw = this.yaw + (Math.random() - 0.5) * 1.2; want = this.wanderYaw; speed = 0.35; }
    else if (this.panic) { if (Math.random() < h * 2) this.wanderYaw = Math.random() * 6.28; want = this.wanderYaw; speed = 2.0; }
    else if (this.goal) { want = Math.atan2(dx, dz); speed = dist > 0.35 ? 1.3 * this.speed * (this.goalSpeed ?? 1) : 0; if (!speed && this.faceYaw != null) want = this.faceYaw; }
    else if (hostile && this.cbMove) {   // a gunfight: moving one way (cover, flanking, backing off) while facing you
      const m = this.cbMove, a = this.aimAt;
      want = a ? Math.atan2(a.x - P.pelvis.pos.x, a.z - P.pelvis.pos.z) : this.yaw;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      speed = m.x * sy + m.z * cy; this.strafe = m.x * cy - m.z * sy;
    }
    else if (hostile && this.fight) {   // a fighter: square up, keep range, circle
      const f = this.fight; want = Math.atan2(player.x - P.pelvis.pos.x, player.z - P.pelvis.pos.z);
      const pd = Math.hypot(player.x - P.pelvis.pos.x, player.z - P.pelvis.pos.z);
      if (this.steer && pd > 2.2) want = Math.atan2(this.steer.x - P.pelvis.pos.x, this.steer.z - P.pelvis.pos.z);
      speed = pd > f.range + 0.15 ? 1.15 * this.speed * (pd > 2.5 ? 1 : 0.6) : pd < f.close ? -0.55 * this.speed : (f.lunge ?? 0) * this.speed;
      this.strafe = (f.strafe ?? 0) * this.speed * (pd < 2.5 ? 1 : 0);
    }
    else if (hostile) { want = this.steer ? Math.atan2(this.steer.x - P.pelvis.pos.x, this.steer.z - P.pelvis.pos.z) : Math.atan2(dx, dz); speed = dist > (this.gunner ? 5 : 0.95 * this.s) ? 1.15 * this.speed : 0; }
    else if (!this.hold) {
      this.wanderT -= h;
      if (this.wanderT <= 0) { this.wanderT = 2 + Math.random() * 4; this.wandering = Math.random() < 0.5; this.wanderYaw = Math.random() * Math.PI * 2; }
      if (this.wandering) { want = this.wanderYaw; speed = 0.55; }
    }
    if (this.hold && !this.goal && !this.panic && this.state !== 'dying') { want = this.faceYaw ?? this.yaw; speed = 0; }   // townsfolk standing their spot
    this.poseK = (this.poseK ?? 0) + ((this.pose && !this.panic ? 1 : 0) - (this.poseK ?? 0)) * Math.min(1, h * 4);
    if (this.pose) this.poseNow = this.pose;
    const POSE = this.poseK > 0.01 ? POSES[this.poseNow] : null;
    let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, h * 3.5);
    const ll = v.leg('l'), lr = v.leg('r');
    speed *= this.rise * (1 - Math.min(1, this.stun)) * (1 - 0.35 * lv) * (1 - 0.6 * Math.max(ll, lr)) * (1 - 0.5 * v.weak) * (v.agony > 0 ? 0.15 : 1);
    this.wince = (this.wince ?? 0) + ((v.agony > 0 ? Math.min(1, v.agony / 2) : 0) - (this.wince ?? 0)) * Math.min(1, h * 5);
    if (v.agony > 0) hostile = false;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.root.x += s * speed * h; this.root.z += c * speed * h;
    const lat = (this.fight || this.cbMove) && hostile ? (this.strafe ?? 0) * this.rise * (1 - Math.min(1, this.stun)) * (1 - 0.6 * lv) : 0;
    if (lat) { this.root.x += c * lat * h; this.root.z -= s * lat * h; speed = Math.hypot(speed, lat) * Math.sign(speed || 1); }
    // get shoved around rather than rubber-banding back
    this.root.x += (P.pelvis.pos.x - this.root.x) * 0.03; this.root.z += (P.pelvis.pos.z - this.root.z) * 0.03;
    const lim = HALF - 0.5;
    if (Math.abs(this.root.x) > lim || Math.abs(this.root.z) > lim) { this.wanderYaw += Math.PI; this.wanderT = 3; }
    this.root.x = Math.max(-lim, Math.min(lim, this.root.x)); this.root.z = Math.max(-lim, Math.min(lim, this.root.z));
    // What they're standing on: the floor, a stage, a stair, the floor upstairs. (Knocked off
    // the balcony they land downstairs and stand up there.)
    if (!this.fixedBase && !this.seated) {
      const fy = Math.min(P.lFoot.pos.y, P.rFoot.pos.y) - P.lFoot.r; let fl0 = 0;
      for (const b of this.world.boxesNear(this.root.x, this.root.z)) if (b.max.y > fl0 && b.max.y <= fy + 0.3 && this.root.x > b.min.x && this.root.x < b.max.x && this.root.z > b.min.z && this.root.z < b.max.z) fl0 = b.max.y;
      this.base = (this.base ?? 0) + (fl0 - (this.base ?? 0)) * Math.min(1, h * (fl0 > (this.base ?? 0) ? 10 : 30));
    }
    // walls and furniture: walk round them, not through (unless sat down on them)
    let slam = false; const fl = this.base ?? 0;
    if (!this.seated) for (const b of this.world.boxesNear(this.root.x, this.root.z)) {
      if (b.max.y < 0.45 + fl || b.min.y > 1.6 + fl) continue;
      const r = 0.22 * this.s, x1 = this.root.x - (b.min.x - r), x2 = b.max.x + r - this.root.x, z1 = this.root.z - (b.min.z - r), z2 = b.max.z + r - this.root.z;
      if (x1 <= 0 || x2 <= 0 || z1 <= 0 || z2 <= 0) continue;
      const m = Math.min(x1, x2, z1, z2);
      if (m === x1) this.root.x -= x1; else if (m === x2) this.root.x += x2; else if (m === z1) this.root.z -= z1; else this.root.z += z2;
      slam = true;
      if (!hostile) { this.wanderYaw += Math.PI * (0.5 + Math.random()); this.wanderT = 2; }
    }
    // off balance: carried along by the blow, bleeding it off with quick catching steps
    const g = this.stg; let sv = Math.hypot(g.vx, g.vz);
    if (sv > 0.03) {
      this.root.x += g.vx * h; this.root.z += g.vz * h;
      if (slam && sv > 1.1) { this.fall(g.vx, g.vz); return; }   // backed into a wall or the bar and went over it
      const dec = Math.exp(-h * (1.5 + 0.9 * this.rise)); g.vx *= dec; g.vz *= dec; sv *= dec;
      this.phase += sv * h * 7; speed = Math.max(Math.abs(speed), sv);
    } else g.vx = g.vz = 0;
    // the top half is carried further than the feet: lean with it, arms out the further it goes
    const lk = Math.min(1, h * 9); g.lx += (g.vx * 0.15 - g.lx) * lk; g.lz += (g.vz * 0.15 - g.lz) * lk;
    g.a += (Math.min(1, Math.max(0, (sv - 0.45) / 1.1)) - g.a) * Math.min(1, h * 10);
    this.phase += Math.abs(speed) * h * 3.4;
    this.moveAmt += ((Math.abs(speed) > 0.05 ? 1 : 0) - this.moveAmt) * Math.min(1, h * 6);

    const sw = Math.sin(this.phase), cw = Math.cos(this.phase), amt = this.moveAmt;
    const k = 0.2 * this.rise * (1 - Math.min(0.92, this.stun)) * Math.max(0.3, v.strength) * (this.mus?.ease ?? 1);   // [body2] (ease: just steadied, taking over gently)
    // Bent over a wound in the trunk, limping on a bad leg (dropping onto it and
    // hopping off again), and shaking.
    const hunch = Math.min(1, v.belly * 0.6 + v.weak * 0.5 + lv * 0.25 + this.wince * 0.4) * (1 - 0.6 * (this.boss ? 1 : 0));
    const dip = 0.025 * (ll + lr) + 0.07 * amt * (ll * Math.max(0, -cw) + lr * Math.max(0, cw)) + 0.05 * hunch, lean = (ll - lr) * 0.06;
    const attack = hostile && dist < 1.3;
    const RR = this.R;
    this.kick = Math.max(0, (this.kick ?? 0) - h * 7);
    let gunW = null;
    if (this.gunner && hostile && this.aimAt && !this.gunLow && !P.rSh.detached) {
      const sh = P.rSh.pos, a = this.aimAt; let ax = a.x - sh.x, ay = a.y - sh.y, az = a.z - sh.z; const L = Math.hypot(ax, ay, az) || 1; ax /= L; ay /= L; az /= L;
      const rch = 0.5 * this.s, kk2 = this.kick, rx = c, rz = -s;   // (this body's right, in the world)
      const hx = sh.x + ax * rch - rx * 0.05 * this.s, hy = sh.y + ay * rch + kk2 * 0.07, hz = sh.z + az * rch - rz * 0.05 * this.s;
      gunW = { rHand: [hx - ax * kk2 * 0.05, hy, hz - az * kk2 * 0.05], rElbow: [sh.x + ax * rch * 0.5, sh.y + ay * rch * 0.5 - 0.07 * this.s, sh.z + az * rch * 0.5] };
      if (!this.oneHand && !P.lSh.detached) {   // the other hand cupping the grip
        const ls = P.lSh.pos;
        gunW.lHand = [hx - rx * 0.035 * this.s - ax * 0.03, hy - 0.035 * this.s, hz - rz * 0.035 * this.s - az * 0.03];
        gunW.lElbow = [ls.x + ax * 0.26 * this.s + rx * 0.04, ls.y + ay * 0.26 * this.s - 0.1 * this.s, ls.z + az * 0.26 * this.s + rz * 0.04];
      }
    }
    for (const name in RR) {
      const p = P[name];
      if (p.detached || p.pinned || p.limp) continue;
      if (this.clutch && name === this.clutch.hand) continue;   // that hand is busy
      if (this.bleedOut && name.endsWith('Hand')) continue;     // both at the throat
      let [x, y, z] = RR[name];
      switch (name) {
        case 'lFoot': z += sw * 0.24 * amt * (1 - 0.65 * ll); y += Math.max(0, cw) * 0.11 * amt * (1 - 0.5 * ll) + 0.035 * ll; break;
        case 'rFoot': z -= sw * 0.24 * amt * (1 - 0.65 * lr); y += Math.max(0, -cw) * 0.11 * amt * (1 - 0.5 * lr) + 0.035 * lr; break;
        case 'lKnee': z += sw * 0.13 * amt + 0.03; y += Math.max(0, cw) * 0.05 * amt; break;
        case 'rKnee': z -= sw * 0.13 * amt - 0.03; y += Math.max(0, -cw) * 0.05 * amt; break;
        case 'lHand': if (hostile) { x = -0.16; y = 1.36; z = 0.5 + (attack ? Math.sin(this.time * 9) * 0.18 : 0); } else z -= sw * 0.14 * amt; break;
        case 'rHand': if (hostile) { x = 0.16; y = 1.36; z = 0.5 - (attack ? Math.sin(this.time * 9) * 0.18 : 0); } else z += sw * 0.14 * amt; break;
        case 'lElbow': if (hostile) { x = -0.22; y = 1.36; z = 0.24; } break;
        case 'rElbow': if (hostile) { x = 0.22; y = 1.36; z = 0.24; } break;
        case 'head': case 'neck': case 'chest': x += Math.sin(this.time * 1.3) * 0.012; if (hostile) z += 0.05; if (this.bleedOut) { x += Math.sin(this.time * 2.3) * 0.03; if (name === 'head') z -= 0.06; } break;
      }
      if (POSE) { const tg = POSE(name, this.time, this); if (tg) { const q = this.poseK; x += (tg[0] - x) * q; y += (tg[1] - y) * q; z += (tg[2] - z) * q; } }
      if ((this.cup || this.gest) && HOLD.fn && !hostile) { hold3[0] = x; hold3[1] = y; hold3[2] = z; const tg = HOLD.fn(name, this, hold3); if (tg) { x = tg[0]; y = tg[1]; z = tg[2]; } }   // [club2]
      const FP = this.fight && hostile ? this.fight.pose?.[name] : null;
      if (FP) { x = FP[0]; y = FP[1]; z = FP[2]; }
      if (!name.endsWith('Foot') && !name.endsWith('Knee')) {
        const high = (RR[name][1] - 0.94) / 0.74;   // 0 at the hips, 1 at the head
        y -= dip + 0.15 * hunch * high * high; z += 0.24 * hunch * high * high; x += lean * high;
        x += Math.sin(this.time * 33 + y * 9) * 0.006 * lv; z += Math.cos(this.time * 29 + x * 9) * 0.005 * lv;
        // a bad arm is held in against the body
        const sd = name[0] === 'l' ? 'l' : 'r', bad = /Hand|Elbow/.test(name) ? Math.min(1, v.arm(sd) * 1.4) : 0;
        if (bad > 0.2) {
          const m = sd === 'l' ? -1 : 1, [gx2, gy2, gz2] = name.endsWith('Hand') ? [m * 0.05, 1.1, 0.24] : [m * 0.25, 1.14, 0.05];
          x += (gx2 - x) * bad; y += (gy2 - dip - y) * bad; z += (gz2 - z) * bad;
        }
      }
      if (this.panic && (name.endsWith('Hand') || name.endsWith('Elbow'))) { y += 0.35 + Math.sin(this.time * 14 + x * 9) * 0.15; x *= 1.4; }   // on fire: arms flailing
      if (this.gunner && hostile && (name === 'rHand' || name === 'rElbow')) { x = name === 'rHand' ? 0.12 : 0.18; y = 1.42; z = name === 'rHand' ? 0.55 : 0.3; }   // gun arm out
      if (this.rise < 0.55 && (name.endsWith('Hand') || name.endsWith('Elbow'))) {   // getting up: pushing off the floor with both hands first
        const sd = name[0] === 'l' ? -1 : 1, hd = name.endsWith('Hand'), w = 1 - this.rise / 0.55;
        x += (sd * 0.3 - x) * w; y += ((hd ? 0.07 : 0.32) - y) * w; z += ((hd ? 0.32 : 0.16) - z) * w;
      }
      if (g.a > 0.02 && (name.endsWith('Hand') || name.endsWith('Elbow'))) {   // arms thrown out, windmilling for balance
        const sd = name[0] === 'l' ? -1 : 1, hd = name.endsWith('Hand'), ph = this.time * 11 + (sd > 0 ? 0 : Math.PI), w = g.a;
        x += (sd * (hd ? 0.52 : 0.36) - x) * w; y += ((hd ? 1.42 : 1.36) + Math.sin(ph) * (hd ? 0.22 : 0.1) - y) * w; z += (Math.cos(ph) * (hd ? 0.2 : 0.08) - z) * w;
      }
      x *= this.s; y *= this.s; z *= this.s;
      // leaning with the shove: the head goes furthest, the hips some, the feet trail behind
      const hl = name.endsWith('Foot') ? -0.2 : Math.max(0, (RR[name][1] - 0.3) / 1.4), lx = g.lx * hl, lz = g.lz * hl;
      y -= (Math.abs(g.lx) + Math.abs(g.lz)) * 0.35 * Math.max(0, hl);
      x += lx * c - lz * s; z += lx * s + lz * c;   // (back into body space: the target is turned by the yaw below)
      let kk = (name.endsWith('Hand') || name.endsWith('Elbow')) ? k * 0.5 : k;
      kk *= 1 - 0.35 * g.a;
      if (FP && this.fight.snap && (name.endsWith('Hand') || name.endsWith('Elbow'))) kk = Math.min(0.85, kk * this.fight.snap);   // a punch is fast
      if (this.clutch && name === this.clutch.hand.replace('Hand', 'Elbow')) kk *= 0.25;
      if (this.bleedOut && name.endsWith('Elbow')) kk *= 0.25;
      const gw = gunW?.[name];
      if (gw) kk = Math.min(0.6, k * 1.4);
      const ex = gw ? (gw[0] - p.pos.x) * kk : (this.root.x + x * c + z * s - p.pos.x) * kk, ey = gw ? (gw[1] - p.pos.y) * kk : (y + (this.base ?? 0) - p.pos.y) * kk, ez = gw ? (gw[2] - p.pos.z) * kk : (this.root.z - x * s + z * c - p.pos.z) * kk;
      p.pos.x += ex; p.pos.y += ey; p.pos.z += ez;
      // move prev most of the way too so the pull doesn't turn into a bouncy spring
      p.prev.x += ex * 0.75; p.prev.y += ey * 0.75; p.prev.z += ez * 0.75;
      p.prev.lerp(p.pos, 0.06 * this.rise);
    }
  }

  // Hit hard, a body is shoved off balance rather than switched off: it's carried with the
  // blow, leans into it, throws its arms out and takes quick steps to catch itself. Push it
  // further than it can catch (or into a wall) and it goes over. dx, dz: the way it's shoved;
  // power: how fast (m/s) for an ordinary-sized man. Returns true if it fell.
  stagger(dx, dz, power) {
    if (MU.BODY2.on && (power > 0.5 || this.mus?.mode)) return MU.shove(this, dx, dz, power);   // [body2]
    if (!this.alive || this.state !== 'stand' || this.heldBy || !(power > 0)) return false;
    const L = Math.hypot(dx, dz); if (L < 1e-6) return false;
    const mass = this.s * this.s * (this.boss ? 2.2 : 1) * (this.fighter ? 1.3 : 1) * (this.female ? 0.85 : 1);
    const g = this.stg, k = power / mass;
    g.vx += dx / L * k; g.vz += dz / L * k;
    const v = Math.hypot(g.vx, g.vz), legs = 1 - 0.5 * Math.max(this.vit.leg('l'), this.vit.leg('r')) - 0.12 * this.vit.level;   // [gore2] (pain alone doesn't stop someone running for their life)
    if (v > (this.boss ? 3.6 : 2.5) * Math.max(0.35, legs)) { this.fall(g.vx, g.vz); return true; }
    return false;
  }
  // over they go, the way they were going: carried on by it, hands thrown out to break the fall
  fall(vx, vz, secs) {
    if (MU.BODY2.on) return MU.topple(this, vx, vz, secs);   // [body2]
    if (!this.alive || this.state === 'crawl' || this.state === 'out') return;
    const L = Math.hypot(vx, vz) || 1, sp = Math.min(3.5, L);
    this.fallDir = { x: vx / L, z: vz / L, t: 0 };
    for (const [k, f] of [['chest', 1], ['neck', 1.05], ['head', 1.1], ['pelvis', 0.55], ['lSh', 1], ['rSh', 1]]) {
      const p = this.p[k]; if (p.detached || p.pinned) continue;
      p.prev.x = p.pos.x - vx / L * sp * f * this.world.dt; p.prev.z = p.pos.z - vz / L * sp * f * this.world.dt;
    }
    for (const k of ['lFoot', 'rFoot']) { const p = this.p[k]; if (!p.detached && !p.pinned) p.prev.copy(p.pos); }   // the feet stay where they were: tripped over them
    this.stg.vx = this.stg.vz = 0;
    this.knockdown(secs ?? 1.4 + Math.random() * 1.2);
  }
  // A taser's current through them: every muscle locks at once. Arms clench up to the chest, fists shut,
  // legs go rigid, the whole body shudders, and with nothing holding them up they go over like a plank.
  // Called every frame the current is on (sec: how much longer at least).
  tase(sec) {
    if (!this.alive || this.state === 'crawl') return;
    if (!(this.tased > 0)) { this.taseT = 0; Dummy.say(this, 'agony'); }
    this.tased = Math.max(this.tased ?? 0, sec); this.aggro = true; this.hurtT = 1.4;
  }
  taseTick(h) {
    const P = this.p, c = P.chest.pos, pv = P.pelvis.pos, ls = P.lSh.pos, rs = P.rSh.pos;
    this.tased -= h; this.taseT += h; this.stun = 1.5;
    let ux = c.x - pv.x, uy = c.y - pv.y, uz = c.z - pv.z; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    let rx = rs.x - ls.x, ry = rs.y - ls.y, rz = rs.z - ls.z; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const fx = ry * uz - rz * uy, fy = rz * ux - rx * uz, fz = rx * uy - ry * ux;   // forward (right x up)
    const pull = (name, x, y, z, k) => {
      const p = P[name]; if (!p || p.detached || p.pinned || p.limp) return;
      const ex = (x - p.pos.x) * k, ey = (y - p.pos.y) * k, ez = (z - p.pos.z) * k;
      p.pos.x += ex; p.pos.y += ey; p.pos.z += ez; p.prev.x += ex * 0.8; p.prev.y += ey * 0.8; p.prev.z += ez * 0.8;
    };
    const s = this.s ?? 1;
    for (const side of [-1, 1]) {
      const hand = side < 0 ? 'lHand' : 'rHand', elbow = side < 0 ? 'lElbow' : 'rElbow';
      // fists up under the chin, elbows locked in to the ribs
      pull(hand, c.x + (fx * 0.12 + ux * 0.1 + rx * side * 0.06) * s, c.y + (fy * 0.12 + uy * 0.1 + ry * side * 0.06) * s, c.z + (fz * 0.12 + uz * 0.1 + rz * side * 0.06) * s, 0.3);
      pull(elbow, c.x + (fx * 0.06 - ux * 0.12 + rx * side * 0.17) * s, c.y + (fy * 0.06 - uy * 0.12 + ry * side * 0.17) * s, c.z + (fz * 0.06 - uz * 0.12 + rz * side * 0.17) * s, 0.25);
      // legs straight and stiff: the knee pulled onto the line from hip to foot
      const hp = P[side < 0 ? 'lHip' : 'rHip'], ft = P[side < 0 ? 'lFoot' : 'rFoot'];
      if (hp && ft && !ft.detached) pull(side < 0 ? 'lKnee' : 'rKnee', (hp.pos.x + ft.pos.x) / 2, (hp.pos.y + ft.pos.y) / 2, (hp.pos.z + ft.pos.z) / 2, 0.35);
    }
    // the head jammed back, the spine arched straight
    pull('head', c.x + (ux * 0.27 - fx * 0.03) * s, c.y + (uy * 0.27 - fy * 0.03) * s, c.z + (uz * 0.27 - fz * 0.03) * s, 0.2);
    // and the hips locked straight: the chest held on the line up from the feet through the pelvis
    const lf = P.lFoot, rf = P.rFoot;
    if (lf && rf && !lf.detached && !rf.detached) {
      let lx = pv.x - (lf.pos.x + rf.pos.x) / 2, ly = pv.y - (lf.pos.y + rf.pos.y) / 2, lz = pv.z - (lf.pos.z + rf.pos.z) / 2; const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll;
      pull('chest', pv.x + lx * ul * 0.97 + fx * 0.02, pv.y + ly * ul * 0.97 + fy * 0.02, pv.z + lz * ul * 0.97 + fz * 0.02, 0.22);
    }
    // and the shudder: the pulses come about twenty times a second
    if ((this.taseBuzz = (this.taseBuzz ?? 0) + h * 19) >= 1) {
      this.taseBuzz %= 1;
      for (const k in P) { const p = P[k]; if (p.detached || p.pinned) continue; const a = 0.006; p.pos.x += (Math.random() - 0.5) * a; p.pos.y += (Math.random() - 0.5) * a; p.pos.z += (Math.random() - 0.5) * a; }
    }
    if (this.taseT > 0.6 && Math.random() < h * 0.5) Dummy.say(this, 'agony');
    if (this.tased <= 0) {   // it stops: they go slack and lie there, dazed, before they can get up
      this.tased = 0; this.state = 'down'; this.downT = Math.max(this.downT, 2.5 + Math.min(4, this.taseT * 0.6)); this.stun = 1.5;
    }
  }
  knockdown(seconds) {
    if (!this.alive || this.state === 'crawl' || this.state === 'out') return;
    if (this.state === 'dying') { this.throatT = Math.max(this.throatT, 2.6); return; }
    this.state = 'down'; this.downT = Math.max(this.downT, seconds * (1 + 1.3 * this.vit.level));
  }
  // [gore2] the last of it: a hand, a foot or a shoulder jerks, further and further apart
  _twitch(h) {
    this.twT -= h;
    if ((this.twN -= h) > 0) return;
    const left = Math.max(0, this.twT / this.twAll), P = this.p, k = ['lHand', 'rHand', 'lFoot', 'rFoot', 'lKnee', 'rElbow', 'chest'][Math.floor(Math.random() * 7)], p = P[k];
    this.twN = Math.random() < 0.45 ? 0.05 + Math.random() * 0.09 : 0.25 + Math.random() * (1.8 - 1.3 * left);
    if (!p || p.detached || p.pinned || p.limp || this.split && k === 'chest') return;
    const v = (k === 'chest' ? 0.35 : 0.9) * (0.35 + 0.65 * left) * (0.6 + Math.random() * 0.8);
    p.push(t1.set((Math.random() - 0.5) * v, v * (0.5 + 0.5 * Math.random()), (Math.random() - 0.5) * v), h);
  }
  die() {
    if (!this.alive) return;
    if (this.alive && !this.split && !this.headGone && !this.bone.head.severed && !this.neckSnapped) Dummy.say(this, this.fireT > 0 ? 'burnDie' : this.vit.blood < 0.45 ? 'dieSlow' : 'die');
    this.alive = false; this.state = 'dead';
    this.twT = this.twAll = this.skeleton || this.burnT > 3 ? 0 : 2 + Math.random() * 6; this.twN = 0.5 + Math.random() * 0.6;   // [gore2]
    if (this.bleedOut) this.p.lHand.ghost = this.p.rHand.ghost = false;
    if (this.clutch) { this.p[this.clutch.hand].ghost = false; this.clutch = null; }
    this.onDeath?.(this);
  }

  // part = a bone, or null for the torso. dv = velocity kick.
  hit(part, dmg, dv, point, opts = {}) {
    const h = this.world.dt, P = this.p;
    this.stun = Math.min(1.5, this.stun + 0.5 * dmg);
    this.hurtT = 1.1; this.aggro = true;
    if (!part) {
      for (const k of ['chest', 'pelvis', 'neck']) P[k].push(dv, h * 0.6);
      this.tint(this.torsoMesh);
      this.hp -= 14 * dmg;
    } else {
      part.a.push(dv, h); part.b.push(dv, h);
      if (!opts.blunt) part.hp -= dmg;   // blunt things break bones; they don't cut
      this.hp -= (part.name === 'head' ? 60 : 6) * dmg;
      if (part.mesh) this.tint(part.mesh); else this.tint(this.headMesh);
      if (part.name === 'head') {
        if (opts.bullet) { if (this.headShot(point, opts.dir ?? dv, dmg, opts)) { /* [gore2] done there */ } else if (opts.big) this.explodeHead(); else { this.fx.emitter(this.p.head, 4, 30); this.bleeding += 0.4; } }
        else if (opts.blunt) { /* see crushHead */ }
        else if (part.severed) this.explodeHead();
        else if (part.hp <= 0) this.sever(part);
      } else if (part.hp <= 0 && !part.severed && !opts.blunt) { if (opts.at) this.cutLimbAt(part, opts.at); else this.sever(part); }
    }
    if (this.alive && opts.bullet && part?.leg && this.state === 'stand' && !this.boss && Math.random() < 0.3 + 0.25 * dmg) {
      // [gore2] the leg goes from under them
      const knee = P[part.name[0] + 'Knee']; if (knee && !knee.detached) knee.push(t1.copy(dv).multiplyScalar(0.4).add(t2.set(0, -1.6, 0)), h);
      P.pelvis.push(t1.set(0, -1.1, 0), h); this.knockdown(0.9 + 0.5 * dmg);
    }
    if (this.alive && this.hp > 0 && !opts.quiet) Dummy.say(this, dmg >= 2 || this.hp < this.maxHp * 0.35 ? 'hurtBad' : 'hurt');
    if (this.hp <= 0) this.die();
  }
  // a blade pushed in: big damage, no dismemberment
  stab(part, dv) {
    const h = this.world.dt, P = this.p;
    this.stun = 1.5; this.hurtT = 1.4; this.aggro = true;
    if (!part) { for (const k of ['chest', 'pelvis']) P[k].push(dv, h); this.tint(this.torsoMesh); this.hp -= 45; }
    else { part.a.push(dv, h); part.b.push(dv, h); this.tint(part.mesh ?? this.headMesh); this.hp -= part.name === 'head' ? 400 : 12; }
    this.bleeding += 0.5;
    if (this.hp > 0) Dummy.say(this, 'stabbed');
    if (this.hp <= 0) this.die();
  }
  // Wounds are drawn as decals now; cloth only darkens slightly, and only on
  // limbs, which are too thin to carry a soak stain.
  tint(mesh) { if (mesh !== this.torsoMesh && mesh !== this.headMesh) { mesh.material.color.lerp(GORE_COL, 0.1); this.skins.get(mesh.material)?.lerp(GORE_COL, 0.1); } }

  // Put a wound on a body part where something went in. bone = null for the
  // torso; point / dir are in world space; kind = 'bullet' | 'stab' | 'slash'.
  // cluster = how many shotgun pellets landed together: they tear out one ragged chunk
  // A wound wrapped onto a body part's surface (and onto the hair, if it's there). Null if it missed.
  _wrap(mesh, material, pos, quat, w, h, order = 2) {
    const head = mesh === this.headMesh;
    const geo = wrapWound(head && mesh.geometry === EMPTY_GEO ? headGeo : head && this.face ? fineHeadGeo : mesh.geometry, pos, quat, w, h);
    if (!geo) return null;
    const d = new THREE.Mesh(geo, material);
    d.position.copy(pos); d.quaternion.copy(quat); d.renderOrder = order;
    if (head && this.hairMesh?.visible) {
      const hg = wrapWound(this.hairMesh.geometry, pos, quat, w, h);
      if (hg) { d.userData.hair = new THREE.Mesh(hg, material); d.userData.hair.renderOrder = order; d.add(d.userData.hair); }
    }
    mesh.add(d);
    return d;
  }
  // torso wounds go with whichever half they're on (the ones the cut went through are lost in it)
  _moveWounds(half, on, dx, dy) {
    for (const { decal } of this.wounds) if (decal.parent === this.torsoMesh && on(decal.position)) { half.add(decal); decal.position.x += dx; decal.position.y += dy; }
  }
  _dropWound(w) {
    for (const d of [w.decal, w.stain]) if (d) { d.removeFromParent(); d.geometry.dispose(); d.userData.hair?.geometry.dispose(); }
  }
  // blood soaking into a body part round a point in that part's own space
  soak(mesh, x, y, z, r) { if (this.fx.blood > 0 && !this.skeleton) this.soaks.get(mesh)?.add(x, y, z, r, this.time); }
  addWound(bone, point, dir, kind, big = false, cluster = 1) {
    if (!Dummy.gore.wounds) { if (this.alive) this.bleeding += 0.05; return; }
    const head = bone?.name === 'head';
    const mesh = bone ? (head ? this.headMesh : bone.mesh) : this.torsoMesh;
    if (!mesh.visible) return;
    wq.copy(mesh.quaternion).invert();
    const lp = w1.copy(point).sub(mesh.position).applyQuaternion(wq), ld = w2.copy(dir).applyQuaternion(wq);
    if (!bone) lp.divideScalar(this.s);   // big bodies' trunks are scaled up
    let first = null, at = null;
    // Each hit to the same area digs a layer deeper: skin, then muscle, then bone.
    const area = bone ?? ('torso' + (lp.x > 0 ? 'R' : 'L') + (lp.y > 0 ? 'U' : 'D'));
    const hits = (this.woundCount.get(area) ?? 0) + 1;
    this.woundCount.set(area, hits);
    const depth = Math.min(3, hits + (big ? 1 : 0) + (cluster >= 3 ? 1 : 0));
    // one decal on the side the hit came from, and for bullets an exit wound opposite
    for (const side of kind === 'bullet' ? [-1, 1] : [-1]) {
      const pos = new THREE.Vector3();
      if (head) { wn.copy(ld).multiplyScalar(side * 0.75).addScaledVector(t1.copy(lp).normalize(), 0.25).normalize(); pos.copy(wn).multiplyScalar(0.1175); }
      else if (bone) {
        wn.set(ld.x * side, 0, ld.z * side);
        if (wn.lengthSq() < 1e-4) wn.set(lp.x, 0, lp.z);
        wn.normalize();
        pos.y = Math.max(-bone.len / 2, Math.min(bone.len / 2, lp.y));
        const rr = (bone.rAt ? bone.rAt(pos.y) : bone.r) + 0.002;
        pos.x = wn.x * rr; pos.z = wn.z * rr;
      } else if (Math.abs(ld.z) >= Math.abs(ld.x)) {
        wn.set(0, 0, Math.sign(ld.z * side) || 1);
        const y = Math.max(-0.27, Math.min(0.27, lp.y)), xm = REAL ? torsoHalfW(y) - 0.035 : 0.17;
        pos.set(Math.max(-xm, Math.min(xm, lp.x)), y, wn.z * (REAL ? torsoHalfD(y) + 0.002 : 0.107));
      } else {
        wn.set(Math.sign(ld.x * side) || 1, 0, 0);
        const y = Math.max(-0.27, Math.min(0.27, lp.y));
        pos.set(wn.x * (REAL ? torsoHalfW(y) + 0.002 : 0.202), y, Math.max(-0.08, Math.min(0.08, lp.z)));
      }
      const exit = side === 1;
      const layer = Math.min(3, depth + (exit ? 1 : 0));
      const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, wn), turn = a => q.multiply(wq2.setFromAxisAngle(Z_AXIS, a));
      const out = q.clone();   // before it's turned: up is still up
      let mat, dw, dh;
      if (kind === 'bullet' && head) {
        // through the skull: a small round hole in, a bigger one out the back
        mat = woundMat(3); dw = dh = exit ? 0.05 : 0.03;
      } else if (kind === 'bullet') {
        mat = woundMat(layer);
        dw = dh = FLESH_SIZE[layer - 1] * (cluster > 1 ? 1.4 + Math.min(cluster, 7) * 0.2 : 1) * (cluster > 1 && bone ? 0.7 : 1);
        turn(Math.random() * 6.28);
        if (cluster > 1) dw *= 0.8 + Math.random() * 0.5;   // a torn chunk, not a neat circle
      } else if (kind === 'stab') {
        mat = stabMat; dw = 0.024; dh = 0.06; turn((Math.random() - 0.5) * 1.2);
      } else {
        mat = slashMat; dw = 0.038; dh = 0.17; turn(Math.PI / 2 + (Math.random() - 0.5) * 1.4);
      }
      at ??= { pos, n: wn.clone(), up: t1.set(0, 1, 0).applyQuaternion(q).clone() };
      const d = !bone && this.vit.cut && this.vit.cut.edge(pos) < 0.004 ? null : this._wrap(mesh, mat, pos, q, dw, dh);   // (nothing to draw it on inside a hole)
      this.soak(mesh, pos.x, pos.y, pos.z, (kind === 'slash' ? 0.1 : kind === 'stab' ? 0.075 : 0.05 + layer * 0.012 + (exit ? 0.015 : 0)) * (cluster > 1 ? 1.5 : 1) * (head ? 0.75 : 1));
      if (!d) continue;
      if (kind === 'bullet' && (exit || cluster > 1) && layer > 1) burstRim(d.geometry, dw, dh, 5 + Math.floor(Math.random() * 3) + Math.min(cluster, 4), layer > 2 ? 0.50 : 0.40, Math.min(0.045, dw * (exit ? 0.30 : 0.20)));   // [gore2] torn outwards
      const w = { decal: d, stain: null, born: this.time };
      if (head && kind === 'bullet' && !exit) {
        // a run of blood down from the hole
        w.stain = this._wrap(mesh, stainMat, pos.clone().setY(pos.y - 0.022).setLength(0.1175), out, 0.045, 0.09, 1);
      }
      this.wounds.push(w); first ??= w;
      if (exit && kind === 'bullet' && !head) this.fx.shot(new THREE.Vector3().copy(pos).multiplyScalar(bone ? 1 : this.s).applyQuaternion(mesh.quaternion).add(mesh.position), dir, big ? 0.85 : 0.28 + 0.10 * layer);   // [gore2] out the far side
      if (cluster > 1 && !exit) {
        // stray pellets pepper the skin round the main chunk
        const span = bone ? 0.05 : 0.15;
        for (let i = Math.min(cluster - 1, 4); i > 0; i--) {
          const sp = pos.clone().add(t1.set((Math.random() - 0.5) * span, (Math.random() - 0.5) * span, 0).applyQuaternion(q)), size = 0.022 + Math.random() * 0.014;
          const sat = this._wrap(mesh, woundMat(Math.random() < 0.5 ? 1 : 2), sp, q, size, size);
          if (sat) this.wounds.push({ decal: sat, stain: null, born: this.time });
        }
      }
      while (this.wounds.length > MAX_WOUNDS) this._dropWound(this.wounds.shift());
    }
    if (this.alive) this.bleeding += (kind === 'slash' ? 0.2 : 0.12 * Math.min(cluster, 4)) * (bone?.mesh && !bone.leg && !head ? 0.2 : 1);   // [gore2] (nobody bleeds out from an arm in a minute)
    this.vit.wounded(bone, point, dir, kind, big, cluster, hits, mesh, at.pos, at.n, at.up);
    if (!this.alive || this.bleedOut || this.vit.armsDead) return;   // their hands are busy
    // grab at it with whichever good hand is nearer
    if (head || !first?.decal.parent || this.clutch?.t > 3.5) return;
    this._holdWound(first, 4.5 + Math.random() * 2 + 4 * this.vit.level);
  }
  _holdWound(w, time) {
    const part = w.decal.parent, bone = this.bones.find(b => b.mesh === part);
    t1.copy(w.decal.position).applyQuaternion(part.quaternion).add(part.position);
    let best = null, bd = Infinity;
    for (const s of ['l', 'r']) {
      const up = this.bone[s + 'UpperArm'], fore = this.bone[s + 'Forearm'];
      if (this.p[s + 'Hand'].detached || this.p[s + 'Hand'].limp || up.severed || fore.severed || (bone && bone.name[0] === s && !bone.leg && bone.name !== 'head') || this.p[s + 'Hand'].pinned || this.vit.arm(s) > 0.75) continue;
      if (s === 'r' && (this.weapon || this.item) && !this.vit.helpless) continue;
      const dd = this.p[s + 'Hand'].pos.distanceToSquared(t1);
      if (dd < bd) { bd = dd; best = s + 'Hand'; }
    }
    if (best) { if (this.clutch) this.p[this.clutch.hand].ghost = false; this.p[best].ghost = true; this.clutch = { hand: best, decal: w.decal, t: time }; }
  }

  // Belly opened up: loops of intestine spill out and hang from the wound.
  // They're Verlet ropes pinned to the hips, so they swing, drag and can be grabbed.
  disembowel(point, half = 0.09) {
    if (this.gutted || this.split || this.skeleton || !Dummy.gore.guts) return false;
    const P = this.p, w = this.world;
    t1.subVectors(P.rSh.pos, P.lSh.pos).normalize();          // body right
    t2.subVectors(P.neck.pos, P.pelvis.pos).normalize();      // body up
    t3.crossVectors(t1, t2).normalize();                      // body forward
    if (w1.subVectors(point, P.pelvis.pos).dot(t2) > 0.36) return false;   // too high: that's the chest
    this.gutted = true;
    const side = Math.max(-0.08, Math.min(0.08, w1.dot(t1)));
    const front = w1.dot(t3) >= 0 ? 1 : -1;
    const ends = [], strands = [];
    for (const s of [-1, 1]) {
      let prev = null;
      const strand = []; strands.push(strand);
      for (let i = 0; i < 6; i++) {
        const p = new Particle(0, 0, 0, 0.03, 1.5);
        // [gore2] out of the hole, over the belt (both held to the trunk there), then hanging free
        p.pos.copy(P.pelvis.pos).addScaledVector(t2, i === 0 ? 0.135 : 0.135 - 0.056 * i).addScaledVector(t3, front * (i === 0 ? torsoHalfD(-0.15) - 0.004 : torsoHalfD(-0.262) + 0.046 + 0.004 * i) * this.s).addScaledVector(t1, side + s * (i < 2 ? 0.026 : 0.021));
        p.prev.copy(p.pos); p.body = this; p.detached = true; p.name = 'gut'; p.noSelf = i < 2;
        w.add(p); this.all.push(p);
        if (prev) {
          this.sticks.push(w.stick(prev, p, { len: 0.075, body: this }));
          w.rods.push({ a: prev, b: p, r: 0.027, body: this });
        }
        if (i < 2) p.invMass = 0.15;
        if (i < 2) for (const k of ['pelvis', 'lHip', 'rHip', 'chest']) this.sticks.push(w.stick(P[k], p, { body: this }));
        prev = p; strand.push(p);
      }
      ends.push(prev);
    }
    // join the two strands into one hanging loop
    // [gore2] the two sides lie against each other further up, one of them hanging lower, and what's left sags
    for (const [i, j] of [[2, 2], [3, 4]]) this.sticks.push(w.stick(strands[0][i], strands[1][j], { len: 0.042, body: this }));
    { const A = ends[0], B = ends[1], p = this._extra('gut', w2.lerpVectors(A.pos, B.pos, 0.5).addScaledVector(t2, -0.05).clone(), 0.03, 1.5); for (const q of [A, B]) { this.sticks.push(w.stick(q, p, { len: 0.075, body: this })); w.rods.push({ a: q, b: p, r: 0.027, body: this }); } strands[0].push(p); }
    (this.feeds ??= []).push({ tube: this._gut([...strands[0], ...strands[1].reverse()]), ends: [0, 1], left: 36 });   // [gore2]
    this.vit.open(new THREE.Vector3(side - half, -0.15, front * 0.108), new THREE.Vector3(side + half, -0.13, front * 0.108), 0.021, 0.05);
    this.vit.feel(0.9);
    this.soak(this.torsoMesh, side, -0.14, front * 0.1, 0.19);
    this.fx.spray(point, t3.multiplyScalar(front), 40, 3.5, 0.9);
    this.fx.emitter(ends[0], 7, 30); this.fx.emitter(P.pelvis, 5, 25);
    this.hp -= 35; this.bleeding += 1.1; this.hurtT = 2.5;
    if (this.hp > 0) Dummy.say(this, 'gutted');
    if (this.hp <= 0) this.die(); else this.knockdown(2.5);
    return true;
  }

  // ---- bones ---------------------------------------------------------------
  // Split a limb in two at t (0 = its top end, 1 = its far end). Both pieces are
  // ordinary limbs, joined by a loose point, so everything else works on either.
  _splitBone(bone, t) {
    const a = bone.a, b = bone.b, w = this.world, L = bone.len, up = L * t, low = L - up;
    if (bone.kerf) { bone.kerf.view?.dispose(); bone.kerf = null; }
    for (const k of this.peels) if (k.part.bone === bone) k.release();
    const M = new Particle(0, 0, 0, 0.04 * this.s, 1);
    M.pos.lerpVectors(a.pos, b.pos, t); M.prev.lerpVectors(a.prev, b.prev, t);
    M.body = this; M.name = 'break'; M.noSelf = true; M.detached = b.detached || a.detached;
    w.add(M); this.all.push(M);
    w.sticks = w.sticks.filter(st => st !== bone.stick && st !== bone.fold); this.sticks = this.sticks.filter(st => st !== bone.stick && st !== bone.fold);
    const link = (x, y, o) => { const st = w.stick(x, y, { ...o, body: this }); this.sticks.push(st); return st; };
    const far = { ...bone, name: bone.name + '2', a: M, b, len: low, stick: link(M, b, { len: low }), severed: false, upper: bone, cutA: false, kerf: null, lost: false, shard: null, hp: Math.max(1, bone.hp) };
    const cutB0 = bone.cutB; bone.b = M; bone.len = up; bone.cutB = false; bone.stick = link(a, M, { len: up });
    bone.fold = far.fold = link(a, b, { len: L * 0.5, min: true });   // it doesn't fold right back on itself

    const mat = bone.mesh.material.clone(), kind = bone.mesh.material.defines?.BURN_KIND ?? 0, old = bone.mesh;
    if (bone.shape) {
      const cut = bone.from + (bone.to - bone.from) * t, [r0, r1, bulge, at] = bone.shape;
      const rAt = (f, n, len) => y => { const k = f + (n - f) * Math.max(0, Math.min(1, y / len + 0.5)); return r0 + (r1 - r0) * k + bulge * Math.exp(-(((k - at) / 0.22) ** 2)); };
      far.from = cut; far.to = bone.to; bone.to = cut;
      far.rAt = rAt(far.from, far.to, low); bone.rAt = rAt(bone.from, bone.to, up);
      far.mesh = new THREE.Mesh(limbPart(bone.shape, far.from, far.to), mat); old.geometry = limbPart(bone.shape, bone.from, bone.to);
    } else { far.mesh = new THREE.Mesh(new THREE.CapsuleGeometry(bone.r, low, 3, 10), mat); old.geometry = new THREE.CapsuleGeometry(bone.r, up, 3, 10); (this.own ??= []).push(far.mesh.geometry, old.geometry); }
    this.group.add(far.mesh);
    if (this.skeleton) { const g = r => longBone((bone.leg ? 0.022 : 0.017) * this.s, r); far.mesh.geometry = g(low); old.geometry = g(up); far.mesh.material = burnBoneMat; mat.dispose(); }
    else {
      const base = this.skins.get(old.material);
      if (base) this.skins.set(mat, base.clone());
      if (bone.cutA) { far.cutB = !!cutB0; this._openEnds(bone); } if (cutB0) { far.cutB = true; this._openEnds(far); }   // [gore2]
      const soak = this.soaks.get(old), mine = new Soak(far.mesh, 1, kind), dn = L * t / 2, uq = -low / 2;   // how far each half's middle is from the old one
      mine.burn.value = soak.burn.value;
      this.soaks.set(far.mesh, mine);
      soak.copyTo(mine, 0, -dn, this.time);
      for (let i = 0; i < soak.size.length; i++) soak.spots[i].y -= uq;
      soak.splitBruises(mine, dn, uq);
      const fl = this.fleshes?.get(old); if (fl) this.fleshes.set(far.mesh, fl.halved(far.mesh, far, dn, uq));   // [gore2]
      // whatever was on it stays where it was
      for (const { decal } of this.wounds) if (decal.parent === old) {
        if (decal.position.y / L + 0.5 > t) { far.mesh.add(decal); decal.position.y -= dn; } else decal.position.y -= uq;
      }
      for (const k of this.vit.leaks) if (k.mesh === old) { if (k.pos.y / L + 0.5 > t) { k.mesh = far.mesh; k.pos.y -= dn; } else k.pos.y -= uq; }
    }
    if (bone.extra) {   // the hand or foot is on the far half now
      const e = bone.extra;
      e.position.y -= L * t / 2; if (e.material === old.material) e.material = far.mesh.material;
      far.mesh.add(e); bone.extra = null;
    }
    this.bones.push(far);
    w.rods.push({ bone: far, r: far.r, body: this });
    (w.bodies.find(B => B.caps.some(c => c.bone === bone)) ?? this.solid).caps.push({ bone: far, r: far.r, self: true });
    return far;
  }
  // Snap a limb. open: the bone comes out through the skin.
  breakBone(bone, t = 0.5, open = false, way = null) {   // way: [gore2] which side the end of it comes out (the bone's own space)
    if (!bone?.mesh || bone.name === 'head' || bone.broken || this.skeleton || this.boss || bone.len < 0.12 * this.s) return false;
    const far = this._splitBone(bone, Math.max(0.28, Math.min(0.72, t))), M = far.a;
    bone.broken = far.broken = true;
    bone.bent = (bone.len + far.len) * (0.80 + Math.random() * 0.1);
    // nothing past the break obeys them any more
    const D = new Set([far.b]);
    for (let grew = true; grew;) { grew = false; for (const o of this.bones) if (D.has(o.a) && !D.has(o.b)) { D.add(o.b); grew = true; } }
    for (const q of D) q.limp = true;
    this.vit.broken[bone.name[0] + (bone.leg ? 'Leg' : 'Arm')] = true;
    M.push(t1.set(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize().multiplyScalar(2.4), this.world.dt);
    // swollen and bruised all round the break
    for (const [b, y] of [[bone, bone.len / 2], [far, -far.len / 2]]) this.soaks.get(b.mesh)?.bruise(0, y, 0, b.r * 1.9, this.time);
    this.onSnap?.(M.pos);
    const attached = !bone.severed && !M.detached;
    if (attached) {
      this.vit.feel(0.75, bone);
      if (this.alive) { Dummy.say(this, 'broken'); if (bone.leg) this.knockdown(2); else this.stun = Math.max(this.stun, 0.8); }
    }
    if (open && Dummy.gore.wounds) {
      const side = way ? way.clone().setY(0).normalize() : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), end = bone.len / 2;
      const r = bone.rAt ? bone.rAt(end) : bone.r, pos = side.clone().multiplyScalar(r * 0.9).setY(end - 0.004);
      const sh = bone.shard = new THREE.Mesh(shardGeo, rawBoneMat);
      sh.scale.setScalar(Math.max(0.8, bone.r / 0.052) * (way ? 1.35 : 1));
      sh.position.copy(pos).addScaledVector(side, 0.010); sh.quaternion.setFromUnitVectors(UP, t1.copy(side).setY(0.75).normalize());
      bone.mesh.add(sh);
      const torn = Dummy.gore.guts && Dummy.gore.beat !== 1 ? this._flesh(bone.mesh, 'limb', bone) : null;   // [gore2] torn open over it
      if (torn) later(() => { if (torn.dead || this.gone || bone.lost) return; const at = torn.onto(side.clone().multiplyScalar(r).setY(end - 0.016), new THREE.Vector3()); torn.step(3, at, Math.min(r * 0.85, 0.036)); torn.flush(); this._spread(w3b.copy(at).applyQuaternion(bone.mesh.quaternion).add(bone.mesh.position), Math.min(r * 0.8, 0.032), 2, bone.mesh); }); else {
      const d = this._wrap(bone.mesh, woundMat(3), side.clone().multiplyScalar(r + 0.002).setY(end - 0.012), new THREE.Quaternion().setFromUnitVectors(Z_AXIS, side), 0.075, 0.085);
      if (d) this.wounds.push({ decal: d, stain: null, born: this.time }); }
      this.soak(bone.mesh, pos.x, pos.y, pos.z, 0.12); this.soak(far.mesh, side.x * r, -far.len / 2, side.z * r, 0.12);
      this.vit.leak(bone.mesh, pos, side, 0.9, attached && Math.random() < 0.35 ? 0.03 : 0.004, attached && Math.random() < 0.35);
      this.fx.spray(M.pos, UP, 16, 2.8, 1);
      if (this.alive && attached) this.bleeding += bone.leg ? 0.35 : 0.06;
    }
    return true;
  }
  // Wrung like a chicken's. dir: which way the head goes round.
  snapNeck(dir = 1) {
    if (this.neckSnapped || this.headGone || this.bone.head.severed || this.headL || this.skeleton || this.boss) return false;
    this.neckSnapped = dir; if (this.fx.sound) this.fx.sound('neck', this.p.neck.pos, 1); else this.onSnap?.(this.p.neck.pos);   // [v70] its own sound: grind, pop pop pop
    this.vit.legsDead = this.vit.armsDead = true;
    if (this.alive) { this.hp = 0; this.die(); }
    return true;
  }
  // Something drawn on the skin that isn't a hole. Kept with the wounds.
  _mark(mesh, mat, pos, q, w, h, order = 1) {
    const d = this._wrap(mesh, mat, pos, q, w, h, order);
    if (!d) return null;
    this.wounds.push({ decal: d, stain: null, born: this.time });
    while (this.wounds.length > MAX_WOUNDS) this._dropWound(this.wounds.shift());
    return d;
  }
  // A bruise coming up where something blunt landed; split: the skin has torn a little too.
  bruiseAt(point, dir, r, bone = null, split = false) {
    if (!Dummy.gore.wounds || this.skeleton) return;
    const head = bone?.name === 'head', mesh = head ? this.headMesh : bone?.mesh;
    if (!mesh?.visible || (head && this.headGone)) return;
    wq.copy(mesh.quaternion).invert();
    const lp = new THREE.Vector3().copy(point).sub(mesh.position).applyQuaternion(wq), ld = w1.copy(dir).applyQuaternion(wq), n = new THREE.Vector3();
    if (head) { n.copy(lp).normalize().multiplyScalar(0.5).sub(ld).normalize(); lp.copy(n).multiplyScalar(0.115); }
    else {
      n.set(lp.x, 0, lp.z); if (n.lengthSq() < 1e-6) n.set(-ld.x, 0, -ld.z); if (n.lengthSq() < 1e-6) n.set(1, 0, 0); n.normalize();
      const y = Math.max(-bone.len / 2, Math.min(bone.len / 2, lp.y)), rr = bone.rAt ? bone.rAt(y) : bone.r;
      lp.set(n.x * rr, y, n.z * rr);
    }
    this.soaks.get(mesh)?.bruise(lp.x, lp.y, lp.z, r, this.time);
    if (split) this._tear(mesh, lp, n, r * 1.5, head || bone.name.includes('Forearm'));
  }
  // bare: skin. Otherwise the cloth has worn through and you see the skin under it.
  _tear(mesh, at, n, size, bare) {
    for (const { decal: d } of this.wounds) if (d.parent === mesh && d.material.userData.tear && d.position.distanceTo(at) < size * 0.35) return;
    const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, n).multiply(wq2.setFromAxisAngle(Z_AXIS, Math.random() * 6.28));
    if (this._mark(mesh, tearMats[bare ? 0 : 1][Math.floor(Math.random() * 3)], at.clone().addScaledVector(n, 0.002), q, size, size * (0.8 + Math.random() * 0.3))) this.vit.leak(mesh, at.clone().multiplyScalar(mesh === this.headMesh || mesh === this.torsoMesh ? this.s : 1), n, 0.35);
  }
  // ---- beaten ----------------------------------------------------------------
  // [gore2] One blunt blow, and everything it does to the flesh: bruises, split skin, bare muscle, bone, guts, and the hurt
  // of it. Not what it does to their balance, and nothing they say about it: that's for whoever's calling.
  //   bone: what it hit (null or the trunk's: the trunk), point and dir: in the world, speed: metres a second,
  //   how: 'fist', 'knee', 'stomp', 'wall', 'floor', or a tool's kind ('hammer', 'bat', 'sledge', 'arm', ...)
  // Returns { kind: 'head' | 'trunk' | 'limb', steps (how many things gave way), broke, teeth, eye, off, smashed, guts } or null.
  beat(bone, point, dir, speed, how = 'fist', harm = true) {   // (harm false: the caller has already taken the health)
    if (this.gone || this.skeleton || !(speed > 0)) return null;
    const [mul, wide, hurts] = BLOWS[how] ?? BLOWS.tool, G = Dummy.gore, level = !G.wounds ? 0 : G.beat ?? (G.guts ? 2 : 1);
    let f = Math.max(0, Math.min(3.4, (speed - 1.2) / 4.6)) * mul; if (this.armor) f *= 0.3; if (this.fight) f *= 0.6;
    if (f < 0.03) return null;
    const way = new THREE.Vector3().copy(dir); if (way.lengthSq() < 1e-8) way.set(0, -1, 0); way.normalize();
    const head = bone?.name === 'head', r = { kind: head ? 'head' : bone ? 'limb' : 'trunk', steps: 0, broke: false, teeth: 0, eye: false, off: false, smashed: false, guts: false };
    if (head) this._beatHead(point, way, f, wide, level, r); else if (bone?.mesh) this._beatLimb(bone, point, way, f, wide, level, r); else if (this.split !== 'vertical' && this.torsoMesh.visible) this._beatTrunk(point, way, f, wide, level, r);
    this.vit.feel(Math.min(0.6, 0.05 + 0.10 * f + 0.12 * r.steps), bone ?? null);
    if (harm) this.hp -= (head ? 15 : 8) * f * hurts + 5 * r.steps; if (this.alive && this.hp <= 0) this.die();
    return r;
  }
  // can this head be beaten layer by layer?
  canBeat() { return REAL && !!this.faceMesh && !this.headGone && !this.headL && !this.headCut && !this.headPieces && !this.skeleton && this.burnT <= 3 && this.split !== 'vertical' && this.headMesh.visible && this.headMesh.geometry !== EMPTY_GEO; }
  _beatHead(point, dir, f, wide, level, r) {
    const hm = this.headMesh, fx = this.fx;
    if (!this.canBeat()) { if (level > 1 && !this.headGone && f > 1.6 && G_SEVER()) { this.breakHead(point, dir); r.steps = 1; r.smashed = this.headGone; } return; }
    const F = this.face ??= new Face(this, { nose: realNose, ears: realFace });
    wq.copy(hm.quaternion).invert(); const at = new THREE.Vector3().copy(point).sub(hm.position).applyQuaternion(wq).divideScalar(this.s), d = new THREE.Vector3().copy(dir).applyQuaternion(wq);
    const R = F.hit(at, d, f, wide, this.boss ? Math.min(level, 2) : level), out = (v, l = 1) => new THREE.Vector3().copy(v).multiplyScalar(l * this.s).applyQuaternion(hm.quaternion).add(hm.position);
    r.steps = R.steps.length; r.teeth = R.teeth; r.eye = R.eye !== null; if (!level) return;
    this.bruise = 0; const away = w1.copy(dir).negate().addScaledVector(UP, 0.4).normalize().clone();
    // a nose and a mouth that bleed, and blood knocked off whatever's already open
    if (F.hurt.nose > 0.7 && !this.noseBled) { this.noseBled = true; this.soak(hm, 0, -0.040, 0.112, 0.011); this.vit.leak(hm, new THREE.Vector3(0, -0.036, 0.118).multiplyScalar(this.s), Z_AXIS, 0.5, 0.0015); }
    if (F.hurt.mouth > 0.9 && !this.lipBled) { this.lipBled = true; this.soak(hm, 0.008, -0.066, 0.100, 0.010); this.vit.leak(hm, new THREE.Vector3(0.008, -0.066, 0.098).multiplyScalar(this.s), Z_AXIS, 0.4, 0.001); }
    const wet = Math.min(1, F.raw); if (wet > 0.25 && f > 0.4) { fx.spray(point, away, Math.round(5 + 12 * wet * Math.min(2, f)), 2.6, 0.5); if (wet > 0.9) fx.sheet(point, away, 0.05 + 0.04 * f, 1, 0.7); }
    const hair = this.hair;
    for (const q of R.steps) {
      const P = out(q.at), N = q.at.clone().normalize(), side = N.clone().applyQuaternion(hm.quaternion);
      this.soak(hm, q.at.x, q.at.y, q.at.z, 0.012 + 0.008 * q.stage);
      this.vit.leak(hm, q.at.clone().multiplyScalar(this.s), N, 0.3 + 0.18 * q.stage, 0.002 * q.stage); this.bleeding += 0.03 * q.stage;
      fx.sound?.(q.stage < 3 ? 'tear' : 'skull', P, 0.3 + 0.17 * q.stage); fx.spray(P, side, 6 + 7 * q.stage, 2.8, 0.6);
      if (q.stage >= 2) { for (let i = Math.round((q.stage === 2 ? 1 : 2) * fx.gibMult); i > 0; i--) fx.gib(P, q.stage === 2 ? this.skin : 0x8a0f0f, 0.35, side); if (!this.split) this.soak(this.torsoMesh, q.at.x * 0.5, 0.22, 0.09, 0.03 + 0.015 * q.stage); }
      if (q.stage === 4) {
        // the skull: bits of it, and what was in it
        fx.shot(P, side, 0.45); fx.sheet(P, side, 0.16, 1.2, 0.9); const brains = !/jaw|chin|nose|mouth|eye|cheek|nape/.test(q.part);
        for (let i = Math.round(3 * fx.gibMult); i > 0; i--) fx.gib(P, BONE_COL, 0.5, side); if (brains) for (let i = Math.round(4 * fx.gibMult); i > 0; i--) fx.gib(P, BRAIN_COL, 0.28, side);
        if (brains) { fx.emitter(this.p.head, 4, 30); this.bleeding += 0.5; if (F.holes.length > 1 || this.hp < 40) { this.hp = 0; } else if (this.alive && !this.boss) { this.state = 'out'; this.outT = 12; } }
      }
    }
    for (let i = R.teeth; i > 0; i--) { const t = fx.gib(out(w2.set((Math.random() - 0.5) * 0.04, -0.062, 0.115)), BONE_COL, 0.4, away); if (t) t.shape = [0.0062, 0.0062, 0.0085]; }
    if (R.steps.length) this.wounds = this.wounds.filter(w => w.decal.parent !== hm || F.tear[F.near(w.decal.position)] < 0.6 || this._dropWound(w));
    if (R.off) {
      // what's left of the face slides off in pieces
      r.off = true; r.steps++; fx.sound?.('tear', hm.position, 1.2); fx.sound?.('slap', hm.position, 1);
      for (const q of F.takeOff()) {
        const mesh = new THREE.Mesh(q.geo, q.mat); mesh.scale.setScalar(this.s); this.group.add(mesh); (this.own ??= []).push(q.geo);
        const p = this._extra('face', out(q.at), 0.020, 1.4); p.noSelf = false; p.push?.(w1.set(Math.random() - 0.5, 0.1, Math.random() - 0.5).addScaledVector(dir, 0.5).addScaledVector(w2.copy(q.at).applyQuaternion(hm.quaternion).normalize(), 1.2), this.world.dt);
        mesh.quaternion.copy(hm.quaternion); this.organs.push({ p, mesh, kind: 'face', limp: q, turn: Math.random() * 6 }); fx.emitter(p, 3, 20);
      }
      this.wounds = this.wounds.filter(w => w.decal.parent !== hm || w.decal.position.z < 0.02 || this._dropWound(w));
      fx.spray(hm.position, w1.copy(Z_AXIS).applyQuaternion(hm.quaternion), 45, 2.6, 1); this.bleeding += 0.6; this.soak(this.neckMesh, 0, 0.02, this.neckR, 0.06); if (!this.split) this.soak(this.torsoMesh, 0, 0.18, 0.1, 0.11);
      for (const s of [-1, 1]) this.vit.leak(hm, new THREE.Vector3(s * 0.04, -0.07, 0.07).multiplyScalar(this.s), Z_AXIS, 0.8, 0.004);
    }
    if (R.smashed && G_SEVER() && !this.boss) { r.smashed = true; this.explodeHead(); }
  }
  // [gore2] What a part of the body remembers of being hurt (see flesh.js). Made the first time it's hit.
  _flesh(mesh, kind, bone = null) {
    const had = (this.fleshes ??= new Map()).get(mesh); if (had) return had;
    if (!REAL || !this.soaks.get(mesh) || mesh.geometry === EMPTY_GEO) return null;
    const e = bone?.extra, extra = e ? [[e.geometry, e.position.y, e.scale.x, bone.leg ? 'foot' : 'hand']] : [];
    if (e && bone.leg && e.material !== bone.mesh.material) { const k = this.soaks.get(mesh); e.material = e.material.clone(); (this.ownMats ??= []).push(e.material); k.attach(e.material, 0); }   // (its own shoe, so it can tear)
    const F = new Flesh(this, mesh, kind, bone, extra); this.fleshes.set(mesh, F); return F;
  }
  // A wound that reaches over a joint opens the part next door as well. P: where (world), from: the part it started on.
  _spread(P0, r, stage0, from) { const P = P0.clone();
    const near = (m, kind, bone) => { let stage = stage0;
      if (m === from || !m.visible) return; const k = kind === 'trunk' ? this.s : 1, lp = new THREE.Vector3().copy(P).sub(m.position).applyQuaternion(wq.copy(m.quaternion).invert()).divideScalar(k), q = lp.clone();
      const had = this.fleshes?.get(m); let gap; if (bone && Math.abs(lp.y) > bone.len / 2 + r + (bone.extra ? 0.1 : 0)) return;
      if (had) { had.onto(q); gap = q.distanceTo(lp); if (Math.abs(lp.y) > had.T.H * 0.62) return; }
      else if (bone) { const h = bone.len / 2, y = Math.max(-h, Math.min(h, lp.y)); gap = Math.hypot(lp.x, lp.y - y, lp.z) - bone.r; } else if (kind === 'trunk') { if (Math.abs(lp.y) > 0.30) return; this._surface({})(q, w3b); gap = q.distanceTo(lp); } else gap = Math.hypot(lp.x, Math.max(0, Math.abs(lp.y) - 0.05 * this.s), lp.z) - this.neckR;
      if (gap > r * 0.55) return; stage = Math.min(stage, gap < r * 0.15 ? 3 : 2); later(() => { if (this.gone || !m.visible || bone?.lost) return; const F = this._flesh(m, kind, bone); if (!F || F.dead) return; F.onto(q.copy(lp)); if (kind === 'trunk' && stage > 2) this.vit.openUp(); F.step(stage, q, r * 0.92, true); F.flush(); });
    };
    near(this.torsoMesh, 'trunk', null); if (!this.throatCut) near(this.neckMesh, 'neck', null); for (const b of this.bones) if (b.mesh && !b.lost) near(b.mesh, 'limb', b);
  }
  _beatLimb(bone, point, dir, f, wide, level, r) {
    const m = bone.mesh, fx = this.fx; if (!m.visible) return; const F = level ? this._flesh(m, 'limb', bone) : null;
    if (!F) { this.bruiseAt(point, dir, wide * 0.8 + 0.012 + 0.006 * f, bone, false); return; }
    const inv = wq.copy(m.quaternion).invert(), lp = new THREE.Vector3().copy(point).sub(m.position).applyQuaternion(inv), end = bone.len / 2, low = -end * 0.9, high = bone.extra ? end + 0.13 * this.s : end * 0.9; lp.y = Math.max(low, Math.min(high, lp.y));
    const ld = new THREE.Vector3().copy(dir).applyQuaternion(inv).setY(0); if (Math.hypot(lp.x, lp.z) < 0.012) { if (ld.lengthSq() < 1e-6) ld.set(0, 0, -1); lp.x = -ld.x; lp.z = -ld.z; } else if (ld.lengthSq() > 1e-6) { ld.normalize(); const l = Math.hypot(lp.x, lp.z); lp.x = lp.x / l - ld.x * 0.7; lp.z = lp.z / l - ld.z * 0.7; }
    const n = new THREE.Vector3(), tip = bone.extra && lp.y > end * 0.96; F.onto(lp, n); const side = n.clone().applyQuaternion(m.quaternion), steps = F.hit(lp, f, wide, level, tip ? 0.92 : bone.leg ? 1.15 : 0.9), was = F.stageAt(lp);
    if (tip && !bone.swollen && !bone.pulped && f > 0.4) { bone.swollen = true; const e = bone.extra.scale; e.x *= bone.leg ? 1.05 : 1.20; e.z *= 1.06; }   // [gore2] it swells up
    if (!steps.length) { if (was > 1 && f > 0.4) { fx.spray(point, side, 8, 2.4, 0.5); this.soak(m, lp.x, lp.y, lp.z, 0.03); } return; }
    for (const q of steps) {
      const st = q.stage, P = q.at.clone().applyQuaternion(m.quaternion).add(m.position); r.steps++;
      this.soak(m, lp.x, lp.y, lp.z, tip && st < 3 ? 0.005 + 0.007 * st : 0.018 + 0.014 * st); this.vit.leak(m, lp, n, 0.25 + 0.17 * st, 0.001 * st); this.bleeding += 0.045 * st; fx.sound?.(st < 3 ? 'tear' : 'skull', P, 0.3 + 0.16 * st); fx.spray(P, side, 7 * st, 2.6, 0.6);
      if (st >= 2) { fx.gib(P, st === 2 ? this.skin : 0x8a0f0f, 0.3, side); this._spread(P, q.r, st, m); this._dropIn(m, lp, q.r); }
      if (tip && !bone.leg && st >= 3 && G_SEVER()) for (let i = F.finger(st === 3 ? 1 : 2); i > 0; i--) fx.gib(P, this.skin, 0.28, side);
      if (st === 4 && G_SEVER()) {
        for (let i = Math.round(2 * fx.gibMult); i > 0; i--) fx.gib(P, BONE_COL, 0.35, side);
        if (tip) { if (this.crushEnd(bone, false)) r.broke = true; } else if (this.breakBone(bone, lp.y / bone.len + 0.5, true, n)) { r.broke = true; return; }
      }
      if (st === 5 && G_SEVER() && tip) { F.pulp(); if (!bone.leg) { bone.extra.scale.x *= 0.72; bone.extra.scale.z *= 1.12; } r.smashed = true; fx.sound?.('slap', P, 1); fx.sheet(P, side, 0.09, 1, 0.8); for (let i = Math.round(5 * fx.gibMult); i > 0; i--) fx.gib(P, i % 2 ? BONE_COL : 0x8a0f0f, 0.22, side); }
      if (st === 5 && G_SEVER() && level > 2 && !tip) { fx.gibs(P, 5, [0x8a0f0f, 0x7a1414, BONE_COL, this.skin], 0.5); fx.sheet(P, side, 0.14, 1.2, 0.9); const b = bone.upper ?? bone, lower = this.bones.find(o => o.upper === b) ?? null; if (lower && !lower.severed && !this.boss) this.ripLimb(lower); return; }
    }
  }
  // stickers that were where the skin's just gone
  _dropIn(m, at, r) { this.wounds = this.wounds.filter(w => w.decal.parent !== m || w.decal.position.distanceTo(at) > r || this._dropWound(w)); }
  _beatTrunk(point, dir, f, wide, level, r) {
    const m = this.torsoMesh, fx = this.fx, lp = this.vit.toTorso(point, new THREE.Vector3());
    if (lp.y > 0.285 && Math.hypot(lp.x, lp.z) < 0.10 && this.neckMesh.visible && level) return this._beatNeck(point, dir, f, wide, level, r);
    const F = level ? this._flesh(m, 'trunk') : null; if (!F) { this.bruiseAt(point, dir, wide + 0.016 + 0.008 * f, null, false); return; }
    const ld = new THREE.Vector3().copy(dir).applyQuaternion(wq.copy(m.quaternion).invert()).setY(0); lp.y = Math.max(-0.27, Math.min(0.265, lp.y)); if (ld.lengthSq() > 1e-6) { ld.normalize(); lp.x -= ld.x * 0.10; lp.z -= ld.z * 0.10; }
    const n = new THREE.Vector3(), at = F.onto(lp, n).clone(), belly = at.y < -0.055, front = n.z > 0.5, back = n.z < -0.5, side = n.clone().applyQuaternion(m.quaternion);
    if (f > 0.35) { const cracked = this.vit.battered(at, 0.28 * f * (level > 2 ? 1.3 : 1)); if (cracked) { this.onSnap?.(point); r.broke = true; } }
    const steps = F.hit(at, f, wide, level, belly ? 1 : back ? 1.3 : 1.15), was = F.stageAt(at);
    if (!steps.length) { if (was > 1 && f > 0.4) { fx.spray(point, side, 10, 2.4, 0.6); this.soak(m, at.x, at.y, at.z, 0.04); } return; }
    for (const q of steps) {
      const st = q.stage, P = this.vit.toWorld(q.at, new THREE.Vector3()); r.steps++;
      this.soak(m, at.x, at.y, at.z, 0.025 + 0.020 * st); this.vit.leak(m, at.clone().multiplyScalar(this.s), n, 0.35 + 0.18 * st, 0.002 * st); this.bleeding += 0.07 * st; fx.sound?.(st < 3 ? 'tear' : 'skull', P, 0.35 + 0.17 * st); fx.spray(P, side, 8 * st, 2.6, 0.7);
      if (st >= 2) { fx.gib(P, st === 2 ? this.skin : 0x8a0f0f, 0.3, side); this._dropIn(m, at, q.r); this._spread(P, q.r * this.s, st, m); }
      if (st === 3) this.vit.openUp();   // ribs, and what's behind them
      if (st === 4) {
        fx.sheet(P, side, 0.15, 1.2, 0.9); for (let i = Math.round(3 * fx.gibMult); i > 0; i--) fx.gib(P, Math.random() < 0.5 ? 0x8a0f0f : belly ? 0xd9a441 : BONE_COL, 0.4, side);
        if (belly && front && this.disembowel(P, 0.035)) r.guts = true;
        else if (this.vit.open(at, at, 0.044 + wide * 0.2, 0.085)) { if (!belly) this._ribs(at, n, 0.040 + wide * 0.2); if (back && Math.abs(at.x) < 0.035) this.vit.pierce('spine', at.clone(), at.clone(), false, at.y); }
      }
      if (st === 5) {
        // all the way: the hole's torn wide, and whatever was behind it is pulp
        fx.shot(P, side, 0.6); fx.sheet(P, side, 0.20, 1.3, 1); fx.gibs(P, 5, [0x8a0f0f, 0x6e0a0a, BONE_COL, this.skin], 0.6);
        this.vit.open(at, at, (belly ? 0.066 : 0.080) + wide * 0.2, 0.125); if (!belly) this._ribs(at, n, 0.074 + wide * 0.2);
        let best = null, bd = 0.11; for (const k in this.vit.organs) { const d = w1.fromArray(ANATOMY_AT(k)).distanceTo(at); if (k !== 'guts' && d < bd) { bd = d; best = k; } } if (best) { this.vit.pierce(best, at.clone(), at.clone().multiplyScalar(0.3), true); this.vit.burst(best); }
        this.bleeding += 1; if (!this.boss) this.hp -= 60;
      }
    }
  }
  // the neck: the windpipe and the big vessels are right there
  _beatNeck(point, dir, f, wide, level, r) {
    const m = this.neckMesh, fx = this.fx, F = this.throatCut ? null : this._flesh(m, 'neck'); if (!F) return;
    const inv = wq.copy(m.quaternion).invert(), lp = new THREE.Vector3().copy(point).sub(m.position).applyQuaternion(inv), ld = new THREE.Vector3().copy(dir).applyQuaternion(inv).setY(0); lp.y = Math.max(-0.05 * this.s, Math.min(0.045 * this.s, lp.y)); if (ld.lengthSq() > 1e-6) { ld.normalize(); lp.x = -ld.x; lp.z = -ld.z; } if (Math.hypot(lp.x, lp.z) < 1e-3) lp.z = 1;
    const n = new THREE.Vector3(); F.onto(lp, n); const side = n.clone().applyQuaternion(m.quaternion), steps = F.hit(lp, f, wide, level, 0.9); r.kind = 'neck';
    for (const q of steps) {
      const st = q.stage, P = q.at.clone().applyQuaternion(m.quaternion).add(m.position); r.steps++; this.soak(m, lp.x, lp.y, lp.z, 0.02 + 0.014 * st); this.vit.leak(m, lp, n, 0.4 + 0.2 * st, 0.004 * st, st > 2 && Math.abs(n.x) > 0.3); this.bleeding += 0.1 * st;
      fx.sound?.(st < 3 ? 'tear' : 'skull', P, 0.3 + 0.16 * st); fx.spray(P, side, 9 * st, 2.8, 0.7); if (st >= 2) { fx.gib(P, this.skin, 0.28, side); this._spread(P, q.r, st, m); }
      if (st === 3 && !this.split) this.soak(this.torsoMesh, n.x * 0.06, 0.2, n.z * 0.09, 0.10); if (st >= 4 && G_SEVER()) { this.snapNeck(Math.random() < 0.5 ? 1 : -1); r.broke = true; }
    }
  }
  // ribs snapped outwards through the hole (made again if it's been torn wider)
  _ribs(at, n, R) {
    const g = ribSpikes(at, n, R); if (!g) return; let mesh = (this.spikes ??= []).find(q => q.userData.at?.distanceTo(at) < 0.06);
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; } else { mesh = new THREE.Mesh(g, rawBoneMat); this.torsoMesh.add(mesh); this.spikes.push(mesh); } mesh.userData.at = at.clone(); (this.own ??= []).push(g);
  }
  // A dent in the skull. Returns 'burst' when it can't take any more.
  crushHead(point, dir, depth, w) {
    if (this.headGone || this.headPieces || this.headL || this.skeleton || !this.headMesh.visible || !Dummy.gore.wounds) return null;
    if (this.armor) depth *= 0.4;
    this.caved = (this.caved ?? 0) + depth * (w > 0.04 ? 1 : 0.6);
    if (this.caved > 0.125) return 'burst';
    const hm = this.headMesh;
    wq.copy(hm.quaternion).invert();
    const n = new THREE.Vector3().copy(point).sub(hm.position).applyQuaternion(wq).normalize().multiplyScalar(0.6).sub(w1.copy(dir).applyQuaternion(wq)).normalize();
    if (!this.headOwn) {
      this.headOwn = true; this.own ??= [];
      // its own copy of everything on the head, with enough detail to bend
      const take = m => { if (m) { m.geometry = m.geometry.clone(); this.own.push(m.geometry); } };
      if (hm.geometry === headGeo) { hm.geometry = new THREE.SphereGeometry(0.115, 34, 26); this.own.push(hm.geometry); } else take(hm);
      take(this.hairMesh); take(this.faceMesh); take(this.faceMesh?.children[0]);
    }
    const at = n.clone().multiplyScalar(0.115), inward = n.clone().negate();
    for (const m of [hm, this.hairMesh, this.faceMesh, this.faceMesh?.children[0]]) if (m && pressIn(m.geometry, at, inward, depth, w)) reshade(m.geometry);
    for (const { decal, stain } of this.wounds) for (const d of [decal, stain]) if (d?.parent === hm) {
      pressIn(d.geometry, at, inward, depth, w, d.position, d.quaternion);
      if (d.userData.hair) pressIn(d.userData.hair.geometry, at, inward, depth, w, d.position, d.quaternion);
    }
    const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, n);
    // It bruises all round, and the stretched skin splits. A hammer goes deeper in the
    // middle; a sledge leaves it open.
    const low = at.clone().addScaledVector(n, -depth * 0.9);
    this.soaks.get(hm)?.bruise(at.x, at.y, at.z, w * 1.55 + 0.012, this.time);
    this._tear(hm, low, n, w * 2.3, true);
    if (w < 0.035 || depth > 0.04) { const size = w < 0.035 ? 0.034 : 0.05; this._mark(hm, woundMat(w < 0.035 ? 3 : 2), low.clone().addScaledVector(n, 0.002), q, size, size * 0.8, 2); }
    this.soak(hm, at.x, at.y, at.z, 0.018 + w * 0.35);
    this.vit.leak(hm, at.clone().multiplyScalar(this.s), n, 0.9);
    this.bruise = Math.min(3, this.bruise + 0.7); this.bleeding += 0.25;
    return 'dent';
  }
  // The chest or belly caves in. Returns how many ribs went.
  crushTorso(point, dir, depth, w, force) {
    if (this.split || this.skeleton || !this.torsoMesh.visible) return 0;
    if (this.armor) { depth *= 0.35; force *= 0.4; }
    const m = this.torsoMesh, lp = this.vit.toTorso(point, new THREE.Vector3()), ld = w1.copy(dir).applyQuaternion(wq.copy(m.quaternion).invert());
    const n = Math.abs(ld.z) >= Math.abs(ld.x) ? new THREE.Vector3(0, 0, -Math.sign(ld.z) || 1) : new THREE.Vector3(-Math.sign(ld.x) || 1, 0, 0);
    const y = Math.max(-0.25, Math.min(0.24, lp.y)), xm = torsoHalfW(y) - 0.03;
    const at = n.z ? new THREE.Vector3(Math.max(-xm, Math.min(xm, lp.x)), y, n.z * torsoHalfD(y)) : new THREE.Vector3(n.x * torsoHalfW(y), y, Math.max(-0.07, Math.min(0.07, lp.z)));
    const cracked = this.vit.battered(at, force);
    // only so far in any one place
    let gone = 0;
    for (const k of this.dents ??= []) gone += k.depth * Math.exp(-((k.at.distanceTo(at) / 0.07) ** 2));
    depth = Math.min(depth * (cracked ? 1 : 0.35), 0.055 - gone);
    if (depth > 0.002 && Dummy.gore.wounds) {
      this.dents.push({ at, depth });
      if (!this.torsoOwn) { this.torsoOwn = true; m.geometry = m.geometry.clone(); (this.own ??= []).push(m.geometry); }
      const inward = n.clone().negate(), cut = this.vit.cut;
      pressIn(m.geometry, at, inward, depth, w); reshade(m.geometry);
      for (const { decal: d } of this.wounds) if (d.parent === m) pressIn(d.geometry, at, inward, depth, w, d.position, d.quaternion);
      if (cut) cut.wall.geometry = cut.lining.geometry = m.geometry;
      this.vit.bendCage();
      if (!(cut && cut.edge(at) < 0.03)) this._tear(m, at.clone().addScaledVector(inward, depth * 0.9), n, w * 1.5, false);
    }
    if (cracked) { this.onSnap?.(point); this.soak(m, at.x, at.y, at.z, 0.035 + 0.01 * cracked); }
    return cracked;
  }
  // a hand or foot pulped
  crushEnd(bone, flat = true) {   // flat: [gore2] trodden on (a fist breaks it without changing its shape much)
    const e = bone?.extra;
    if (!e || bone.pulped || this.skeleton || !Dummy.gore.wounds) return false;
    bone.pulped = true;
    const s = this.s;
    const fk = flat ? null : this._flesh(bone.mesh, 'limb', bone); if (!fk) { if (bone.leg) e.scale.set(1.22 * s, 0.52 * s, 1.1 * s); else e.scale.set(0.42 * s, 1.16 * s, 1.34 * s); }
    this.soak(bone.mesh, 0, bone.len / 2 + 0.07 * s, 0, 0.13);
    this.fx.spray(bone.b.pos, UP, 26, 2.6, 1.3); this.fx.gibs(bone.b.pos, 2, [0x8a0f0f, this.skin, BONE_COL], 0.5);
    this.vit.leak(bone.mesh, new THREE.Vector3(0, bone.len / 2 + 0.05 * s, 0), UP, 1);
    this.onSnap?.(bone.b.pos); this.vit.feel(0.7, bone); this.bleeding += 0.3;
    this.vit.broken[bone.name[0] + (bone.leg ? 'Leg' : 'Arm')] = true;
    if (this.alive) { Dummy.say(this, 'broken'); if (bone.leg) this.knockdown(2); }
    return true;
  }

  // ---- skin ----------------------------------------------------------------
  // Puts a point back on the surface of a part, and says which way is out from there.
  _surface(part) {
    if (part.head) return (p, o) => { if (p.lengthSq() < 1e-8) p.set(0, 0, 1); p.setLength(0.116); o.copy(p).normalize(); };
    if (part.bone) return (p, o) => {
      const b = part.bone, end = b.len * 0.49;
      p.y = Math.max(-end, Math.min(end, p.y));
      const r = b.rAt ? b.rAt(p.y) : b.r, l = Math.hypot(p.x, p.z);
      if (l < 1e-5) { p.x = r; p.z = 0; } else { p.x *= r / l; p.z *= r / l; }
      o.set(p.x, 0, p.z).normalize();
    };
    const e = this.faceMesh ? 3.2 : 9;
    return (p, o) => {
      p.y = Math.max(-0.275, Math.min(0.27, p.y));
      const A = this.faceMesh ? torsoHalfW(p.y) : 0.2, B = this.faceMesh ? torsoHalfD(p.y) : 0.105;
      const k = ((Math.abs(p.x) / A) ** e + (Math.abs(p.z) / B) ** e) ** (1 / e);
      if (k < 1e-4) { p.x = 0; p.z = B; } else { p.x /= k; p.z /= k; }
      o.set(Math.sign(p.x) * (Math.abs(p.x) / A) ** (e - 1) / A, 0, Math.sign(p.z) * (Math.abs(p.z) / B) ** (e - 1) / B).normalize();
    };
  }
  // Pinch the skin at a point in the world. It has to be at the edge of something:
  // a wound, a hole, a saw cut, or where a limb's been taken off. Returns what you're holding.
  pinch(point, reach = 0.06) {
    if (!Dummy.gore.wounds || !Dummy.gore.guts || this.skeleton || this.burnT > 4) return null;
    // a strip that's already hanging off them
    for (const k of this.peels) if (!k.end.pinned && k.mesh.visible && k.end.pos.distanceTo(point) < reach + 0.03) return k;
    if (this.peels.length >= 8) return null;
    let best = null, bd = reach;
    const see = (part, at, d, round = 0) => { if (d < bd && this.soaks.has(part.mesh)) { bd = d; best = { part, at: at.clone(), round }; } };
    const partOf = mesh => mesh === this.torsoMesh ? { mesh, bone: null } : mesh === this.headMesh ? (this.headPieces || this.headL || this.headGone ? null : { mesh, bone: this.bone.head, head: true }) : (b => b && { mesh, bone: b })(this.bones.find(b => b.mesh === mesh));
    const size = part => part.head || !part.bone ? this.s : 1;
    for (const { decal: d } of this.wounds) {
      const part = d.parent?.visible && partOf(d.parent);
      if (!part) continue;
      t1.copy(d.position).multiplyScalar(size(part)).applyQuaternion(part.mesh.quaternion).add(part.mesh.position);
      see(part, d.position, t1.distanceTo(point) - 0.012);
    }
    const cut = this.vit.cut;
    if (cut && this.torsoMesh.visible) {
      const lp = this.vit.toTorso(point, w1), e = cut.edge(lp);
      see({ mesh: this.torsoMesh, bone: null }, lp, Math.abs(e) * this.s + Math.max(0, Math.abs(lp.z) - 0.16));
    }
    for (const b of this.bones) {
      if (!b.mesh?.visible) continue;
      const part = { mesh: b.mesh, bone: b };
      if (b.kerf) see(part, t2.set(b.kerf.nx * b.r, b.kerf.y, b.kerf.nz * b.r), t1.set(0, b.kerf.y, 0).applyQuaternion(b.mesh.quaternion).add(b.mesh.position).distanceTo(point) - b.r);
      // from a cut end the whole sleeve comes off
      if (b.cutA) see(part, t2.set(b.r, -b.len * 0.48, 0), b.a.pos.distanceTo(point) - b.r - 0.01, 1);
      if (b.cutB) see(part, t2.set(b.r, b.len * 0.48, 0), b.b.pos.distanceTo(point) - b.r - 0.01, -1);
    }
    if (!best) return null;
    const { part, at, round } = best, soak = this.soaks.get(part.mesh);
    if (soak.peelN >= soak.peelA.length) return null;
    const r = part.bone && !part.head ? part.bone.r : 0;
    const peel = new Peel(this, part, at, this._surface(part), round ? part.bone.len * 0.93 : part.head ? 0.22 : part.bone ? part.bone.len * 0.85 : 0.27,
      round ? r : part.head ? 0.040 : part.bone ? Math.min(0.045, r * 0.85) : 0.044, round);
    peel.bled = 0;
    this.peels.push(peel);
    return peel;
  }
  _peeling(h) {
    for (const k of this.peels) {
      const tore = k.update(h), { mesh, bone } = k.part;
      if (k.torn) { k.torn = false; this.onPeel?.(k, 0, true); this.vit.feel(0.4, bone); }
      if (tore <= 0) continue;
      this.onPeel?.(k, tore, false);
      const on = !bone || (!bone.severed && !bone.b.detached);
      k.bled += tore;
      if (k.bled > 0.035) {
        k.bled = 0;
        this.vit.leak(mesh, t1.copy(k.front).multiplyScalar(k.k), k.normal, 0.5);
        // wounds on it have gone with it
        const d = t2.subVectors(k.front, k.start), l = d.lengthSq();
        this.wounds = this.wounds.filter(w => {
          if (w.decal.parent !== mesh) return true;
          const p = w1.subVectors(w.decal.position, k.start), u = l > 1e-7 ? p.dot(d) / l : 0;
          const gone = k.round ? u > -0.3 && u < 1 : u > -0.1 && u < 1 && p.addScaledVector(d, -u).length() < k.width * 0.9;
          return !gone || this._dropWound(w);
        });
      }
      if (!on) continue;
      this.vit.feel(tore * 2.2, bone); this.vit.agony = Math.max(this.vit.agony, 4 * this.vit.tough);
      this.bleeding += tore * 0.8; this.hp -= tore * 30; this.hurtT = 1.5; this.aggro = true;
      if (!this.boss) this.stun = Math.max(this.stun, 0.8);
      if (this.alive) { if (this.hp <= 0) this.die(); else if (Math.random() < tore * 9) Dummy.say(this, 'peeled'); }
    }
  }

  // ---- tearing them apart by hand --------------------------------------------
  // Held in two places and pulled: whatever's stretched furthest gives.
  _straining(h) {
    if (this.boss || !Dummy.gore.sever) return;
    let held = 0;
    for (const p of this.all) if ((p.pinned || MU.gripped(p)) && p.name !== 'skin' && p.name !== 'organ' && p.name !== 'gut') held++;
    if (held < 2) { this.strain = 0; return; }
    let worst = null, most = 0.055 * this.s;
    for (const b of this.bones) {
      if (b.severed || b.a.detached || !(b.name === 'head' ? !this.headGone : b.mesh)) continue;
      const over = b.a.pos.distanceTo(b.b.pos) - b.stick.len;
      if (over > most) { most = over; worst = b; }
    }
    this.strain = worst ? this.strain + h * (most > 0.14 * this.s ? 3 : 1) : 0;
    if (worst && this.alive && this.strain > 0.06 && Math.random() < h * 3) Dummy.say(this, 'agony');
    if (this.strain > 0.28) { this.strain = 0; worst.name === 'head' ? this.ripHead() : this.ripLimb(worst); }
  }
  ripLimb(bone) {
    if (!bone || bone.severed || this.skeleton || this.boss || !Dummy.gore.sever) return false;
    const joint = bone.a;
    this.ripping = true; this.sever(bone); this.ripping = false;
    if (!bone.severed) return false;
    this.vit.sinews(joint, bone.a, 5);
    this.fx.spray(joint.pos, UP, 34, 3.6, 1.2); this.fx.gibs(joint.pos, 4, [0x8a0f0f, 0x7a1414, 0x6e0a0a, this.skin], 0.5);
    this.bleeding += 0.8;
    this.onWrench?.(joint.pos);
    return true;
  }
  // Off it comes, and some of the spine with it.
  ripHead() {
    const hb = this.bone.head;
    if (hb.severed || this.headGone || this.headL || this.skeleton || this.boss || !Dummy.gore.sever) return false;
    const down = new THREE.Vector3().subVectors(this.p.pelvis.pos, this.p.neck.pos).normalize();
    this.sever(hb);
    if (!hb.severed) return false;
    const top = hb.a, chain = [top], bones = [];
    for (let i = 1; i <= 7; i++) {
      const p = this._extra('spine', w2.copy(top.pos).addScaledVector(down, 0.034 * i * this.s), 0.014, 1.3);
      p.noSelf = true;
      this.sticks.push(this.world.stick(chain[i - 1], p, { len: 0.034 * this.s, body: this }));
      if (i > 1) this.sticks.push(this.world.stick(chain[i - 2], p, { len: 0.058 * this.s, min: true, body: this }));   // it bends, but not double
      const m = new THREE.Mesh(vertebraGeo, rawBoneMat);
      m.scale.setScalar((0.74 - i * 0.012) * this.s); this.group.add(m); bones.push(m);
      chain.push(p);
    }
    this.spine = { chain, bones };
    this._gut(chain, 0.0075);
    this.vit.sinews(this.p.neck, top, 5);
    for (const p of chain) this.fx.emitter(p, 2.5, 8);
    this.fx.spray(this.p.neck.pos, UP, 60, 4.5, 0.8); this.fx.emitter(this.p.neck, 7, 55);
    this.onWrench?.(this.p.neck.pos);
    return true;
  }
  _syncSpine() {
    const { chain, bones } = this.spine;
    w2.set(1, 0, 0).applyQuaternion(this.headMesh.quaternion);   // turned the way the head is
    for (let i = 0; i < bones.length; i++) {
      const m = bones[i], p = chain[i + 1];
      m.visible = !this.headGone || i > 0;
      m.position.copy(p.pos);
      t2.subVectors(chain[i].pos, (chain[i + 2] ?? p).pos);
      if (t2.lengthSq() < 1e-8) continue;
      t2.normalize(); t1.copy(w2).addScaledVector(t2, -w2.dot(t2));
      if (t1.lengthSq() < 1e-4) t1.set(t2.y, -t2.x, 0);
      if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0);
      t1.normalize(); t3.crossVectors(t1, t2);
      m.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
    }
  }
  // The lower jaw torn off. Returns the particle it's on, to hold.
  ripJaw() {
    if (this.jawless || this.headGone || this.headL || this.skeleton || this.boss || !this.headMesh.visible || this.burnT > 3 || !Dummy.gore.sever) return null;
    const hm = this.headMesh;
    this.crackHead();
    const chin = this.headPieces.filter(m => m.userData.b === 2 && m.userData.q < 2);
    if (!chin.length) return null;
    this.jawless = true;
    const mid = new THREE.Vector3(0, -0.062, 0.030), jaw = new THREE.Group(), s = this.s;
    for (const m of chin) { this.headPieces.splice(this.headPieces.indexOf(m), 1); jaw.add(m); m.position.copy(mid).negate(); }
    const bone = new THREE.Mesh(jawGeo, rawBoneMat), teeth = new THREE.Mesh(lowerTeethGeo, toothMat);
    const meat = new THREE.Mesh(jawMeatGeo, coreMat);
    jaw.add(bone, teeth, meat); jaw.scale.setScalar(s); this.group.add(jaw);
    const p = this._extra('jaw', w2.copy(mid).multiplyScalar(s).applyQuaternion(hm.quaternion).add(hm.position), 0.035, 1.2);
    p.noSelf = false;
    this.organs.push({ p, mesh: jaw, kind: 'jaw', turn: Math.random() * 6 });
    // what's left: top teeth, and the tongue hanging out over nothing
    this.mouth = new THREE.Group();
    const tongue = new THREE.Mesh(tongueGeo, tongueMat);
    tongue.position.set(0.004, -0.052, 0.062); tongue.rotation.x = 0.25;
    this.mouth.add(new THREE.Mesh(upperTeethGeo, toothMat), tongue, new THREE.Mesh(palateGeo, coreMat));
    hm.add(this.mouth);
    this.wounds = this.wounds.filter(w => w.decal.parent !== hm || w.decal.position.y > -0.03 || w.decal.position.z < 0 || this._dropWound(w));
    this.soak(hm, 0, -0.04, 0.10, 0.085); this.soak(this.neckMesh, 0, 0.02, this.neckR, 0.07);
    if (!this.split) { this.soak(this.torsoMesh, 0, 0.25, 0.085, 0.12); this.soak(this.torsoMesh, 0.02, 0.15, 0.1, 0.13); }
    this.vit.leak(hm, new THREE.Vector3(0.035, -0.055, 0.06).multiplyScalar(s), t1.set(0.4, -0.4, 0.8), 1, 0.018, true);
    this.vit.leak(hm, new THREE.Vector3(-0.035, -0.055, 0.06).multiplyScalar(s), t1.set(-0.4, -0.4, 0.8), 1, 0.012, true);
    this.vit.feel(1.2, { name: 'head' }); this.bleeding += 0.9; this.hp -= 30;
    this.fx.spray(p.pos, w1.set(0, -0.2, 1).applyQuaternion(hm.quaternion), 40, 3, 1);
    this.vit.sinews(this.p.head, p, 3);
    this.onWrench?.(p.pos);
    if (this.alive) { if (this.hp <= 0) this.die(); else { Dummy.say(this, 'jaw'); this.knockdown(1.5); } }
    return p;
  }

  // ---- sawing ----------------------------------------------------------------
  // One bit of a saw stroke. y: how far along the limb (its own space), (nx, nz): the side
  // the saw is on, travel: how far the teeth moved, in metres. Returns what they're
  // going through ('flesh' or 'bone'), 'off' when it comes away, or null.
  saw(bone, y, nx, nz, travel) {
    const head = bone.name === 'head', mesh = head ? this.neckMesh : bone.mesh;
    if (!mesh?.visible || !Dummy.gore.wounds || bone.severed && head || this.boss) return null;
    let k = bone.kerf;
    if (!k) {
      const r = head ? this.neckR : bone.rAt ? bone.rAt(y) : bone.r, core = (head ? 0.36 : 0.30) * r, soak = this.soaks.get(mesh);
      k = bone.kerf = { y, r, core, depth: 0, blood: 0, nx, nz, view: null };
      if (soak && !this.skeleton && !(head && this.throatCut)) k.view = new Kerf(mesh, soak, mesh.material.defines?.BURN_KIND ?? 0, y, nx, nz, r, core, head ? 2 : /Forearm|Shin/.test(bone.name) ? 1 : 0);
    }
    const bony = Math.abs(1 - 2 * k.depth) < k.core / k.r;
    // thicker takes longer, and bone takes much longer
    k.depth += travel * (bony ? 0.125 : 0.30) * Math.min(1.4, 0.05 * this.s / k.r);
    if (!Dummy.gore.sever) k.depth = Math.min(k.depth, 0.85);
    k.view?.set(Math.min(1, k.depth));
    const live = !bone.severed && !bone.b.detached;
    if (live) {
      this.vit.feel(travel * (bony ? 0.9 : 0.7), bone); this.vit.agony = Math.max(this.vit.agony, 3 * this.vit.tough);
      this.bleeding += travel * 0.22; this.hp -= travel * (head ? 60 : 4); this.hurtT = 1.5; this.aggro = true; this.stun = Math.max(this.stun, 0.9);
      if (this.alive && Math.random() < travel * 3) Dummy.say(this, 'agony');
      if (this.alive && bone.leg && k.depth > 0.12) this.knockdown(1.5);
      if (!k.artery && k.depth > 0.3) { k.artery = true; this.vit.leak(mesh, t1.set(nx * k.r * 0.8, k.y, nz * k.r * 0.8), t2.set(nx, 0, nz), 1, head ? 0.08 : 0.035, true); }
      if (this.hp <= 0) this.die();
    }
    if ((k.blood += travel) > 0.18) { k.blood = 0; this.soak(mesh, nx * k.r, k.y, nz * k.r, 0.05 + 0.1 * Math.min(1, k.depth)); }
    if (k.depth < 1) return bony ? 'bone' : 'flesh';
    this.sawOff(bone, k.y);
    return 'off';
  }
  // take a limb off exactly there
  // a blade through a limb takes it off right where it went in, not at the joint
  cutLimbAt(bone, at) {
    const ab = w1.subVectors(bone.b.pos, bone.a.pos), t = Math.max(0, Math.min(1, w2.subVectors(at, bone.a.pos).dot(ab) / Math.max(1e-6, ab.lengthSq())));
    return this.sawOff(bone, (t - 0.5) * (bone.len ?? ab.length()));
  }
  sawOff(bone, y) {
    if (bone.kerf) { bone.kerf.view?.dispose(); bone.kerf = null; }
    const t = bone.name === 'head' ? 0 : y / bone.len + 0.5;
    if (bone.name !== 'head' && !this.skeleton && t > 0.08 && t < 0.92 && bone.len > 0.08 * this.s) bone = this._splitBone(bone, t);
    this.sever(bone);
    return bone;
  }

  // ---- throat --------------------------------------------------------------
  canCutThroat() {
    return !this.throatCut && Dummy.gore.wounds && !this.skeleton && !this.headGone && !this.bone.head.severed
      && this.split !== 'vertical' && !this.headL && this.neckMesh.visible;
  }
  // where the cut is (x along it, -1 to 1), in the world
  throatAt(out, x = 0) {
    const a = x * 1.2, r = this.neckR * 0.8;
    return out.set(Math.sin(a) * r, (0.018 + 0.006 * x * x) * this.s, Math.cos(a) * r).applyQuaternion(this.neckMesh.quaternion).add(this.neckMesh.position);
  }
  get neckR() { return (this.faceMesh ? 0.054 : 0.046) * this.s; }
  // Opened from side to side. A boss is badly hurt by it; anyone else staggers about
  // with both hands at their neck, goes down, and chokes on it until they've bled out.
  slitThroat() {
    if (!this.canCutThroat()) return false;
    this.throatCut = true; this.throatT = 0; this.throb = 0; this.spilled = 0;
    const { neck, cut } = throatShapes(this.neckR, 0.1 * this.s);
    this.neckMesh.geometry = neck;
    this.throatMesh = new THREE.Mesh(cut, throatMat); this.throatMesh.renderOrder = 2;
    this.neckMesh.add(this.throatMesh);
    this.soak(this.neckMesh, 0, -0.02 * this.s, this.neckR, 0.05 * this.s);
    this.hurtT = 9; this.aggro = true;
    t1.set(0, 0.15, -1).applyQuaternion(this.headMesh.quaternion);
    this.p.head.push(t1.multiplyScalar(1.1), this.world.dt);   // the head goes back and it opens up
    if (!this.alive) return true;
    if (this.boss) { this.bleeding += 2; this.hp -= this.maxHp * 0.25; Dummy.say(this, 'throat'); if (this.hp <= 0) this.die(); return true; }
    this.bleedOut = true;
    if (this.clutch) { this.p[this.clutch.hand].ghost = false; this.clutch = null; }
    Dummy.say(this, 'throatCut');
    this.stun = Math.max(this.stun, 0.45);
    if (this.state === 'stand') { this.state = 'dying'; this.wanderYaw = this.yaw; }
    return true;
  }
  _throat(h) {
    const t = this.throatT += h;
    if (this.skeleton || this.headGone || this.bone.head.severed) {
      // nothing left to bleed from
      if (this.throatMesh) this.throatMesh.visible = false;
      if (t > 30) return;
    } else {
      // Two arteries, pumping with the heart: fast and strong, then slower and weaker.
      // Once the heart stops it only runs out.
      const left = Math.max(0, 1 - t / 8), pumping = this.alive;
      t1.set(0, 0, 1).applyQuaternion(this.neckMesh.quaternion);         // forward
      t2.set(1, 0, 0).applyQuaternion(this.neckMesh.quaternion);         // right
      t3.set(0, 1, 0).applyQuaternion(this.neckMesh.quaternion);         // up
      if (pumping) {
        const power = this.bleedOut ? 0.25 + 0.75 * left : 0.7 * Math.max(0, 1 - t / 5);
        this.throb += h / (0.42 + 0.5 * (1 - left));
        const ph = this.throb % 1, squeeze = ph < 0.42 ? Math.sin(ph / 0.42 * Math.PI) : 0;
        if (squeeze > 0.05 && power > 0.02) for (const s of [-1, 1]) {
          const side = s * (0.45 + 0.12 * Math.sin(this.time * 3.1 + s));
          w1.copy(t1).addScaledVector(t2, side).addScaledVector(t3, 0.28 + 0.1 * Math.sin(this.time * 2.2 + s * 2)).normalize();
          this.fx.jet(this.throatAt(w2, s * 0.55), w1, 300 * h * squeeze * power, 1.0 + 3.3 * squeeze * power, 0.07);
        }
        // bubbling out of the windpipe as they try to breathe
        if (this.state !== 'out' && this.bleedOut && Math.sin(this.time * 5) > 0.3) {
          w1.copy(t1).addScaledVector(t3, 0.5);
          this.fx.jet(this.throatAt(w2), w1, 60 * h, 0.9, 0.5);
        }
      }
      // and a steady sheet of it running down
      const run = pumping ? 1 : Math.max(0, 1 - t / 18);
      if (run > 0) {
        w1.copy(t1).multiplyScalar(0.5); w1.y -= 0.6;
        this.throatAt(w2, Math.random() * 1.6 - 0.8);
        if (w2.y < 0.35) this.fx.pool(this.neckPool ??= {}, w2.x + w1.x * 0.1, w2.y, w2.z + w1.z * 0.1, h * run * (pumping ? 0.14 : 0.06));   // [gore2] lying down, it pools
        this.fx.jet(w2, w1, (pumping ? 45 : 22) * run * h * (w2.y < 0.35 ? 0.3 : 1), 0.5, 0.5);
      }
      // soaking down the chest, and over the hands pressed to it
      const stage = Math.floor(t / 1.1);
      if (this.spilled < 5 && stage >= this.spilled) {
        const k = this.spilled++;
        if (!this.split) {
          const [x, y, r] = [[0, 0.27, 0.11], [0.05, 0.19, 0.12], [-0.05, 0.12, 0.13], [0.03, 0.02, 0.14], [0, -0.1, 0.14]][k];
          this.soak(this.torsoMesh, x, y, torsoHalfD(y), r);
        }
        if (k === 1 && this.bleedOut && this.alive) for (const s of ['l', 'r']) {
          const b = this.bone[s + 'Forearm'];
          if (!b.severed && !b.lost && !this.bone[s + 'UpperArm'].severed && !b.broken) { this.soak(b.mesh, 0, b.len / 2 + 0.05 * this.s, 0, 0.1); this.soak(b.mesh, 0, b.len * 0.2, 0.03, 0.06); }
        }
      }
    }
    if (!this.alive || !this.bleedOut) return;
    // a bit over six seconds, whoever they are
    this.hp -= this.maxHp / 6.5 * h;
    if (this.hp <= 0 || t > 7) { this.hp = 0; this.die(); return; }
    if (this.state === 'out') return;
    this.hurtT = 1;
    Dummy.say(this, 'throat');   // (only once the last one's finished)
    if (this.state === 'dying' && (t > 2.6 || !this.canStand())) this.state = 'down';
    if (this.state === 'stand' || this.state === 'crawl') this.state = 'down';
    if (this.state === 'down') {
      this.downT = 9;
      // legs kicking, weaker and weaker
      if (Math.random() < h * 5) {
        const p = this.p[['lKnee', 'rKnee', 'lFoot', 'rFoot'][Math.floor(Math.random() * 4)]];
        if (!p.detached && !p.pinned) p.push(w1.set(Math.random() - 0.5, 0.5 + Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(2.2 * Math.max(0.2, 1 - t / 7)), h);
      }
    }
    for (const s of [-1, 1]) {
      const name = s < 0 ? 'lHand' : 'rHand', p = this.p[name], k = 0.16 * Math.max(0.15, 1 - t / 7.5);
      p.ghost = !p.detached && !p.limp;
      if (p.detached || p.pinned || p.limp) continue;
      this.throatAt(w1, s * 0.5).addScaledVector(t1.set(0, 0, 1).applyQuaternion(this.neckMesh.quaternion), 0.05 * this.s);
      w1.y -= 0.035 * this.s;
      const ex = (w1.x - p.pos.x) * k, ey = (w1.y - p.pos.y) * k, ez = (w1.z - p.pos.z) * k;
      p.pos.x += ex; p.pos.y += ey; p.pos.z += ez;
      p.prev.x += ex * 0.8; p.prev.y += ey * 0.8; p.prev.z += ez * 0.8;
    }
  }

  // ---- head damage -------------------------------------------------------
  // [gore2] A bullet through the head. What it leaves depends on the round, how far off it was fired and the angle: a small
  // hole in and a bigger one out, half of the skull gone, or (returns false) nothing left to speak of.
  headShot(point, dir, dmg, o = {}) {
    if (this.headGone || this.skeleton || this.boss || this.armor || this.headL || this.headCut || this.headPieces || this.split === 'vertical' || !Dummy.gore.wounds || !dir || this.headMesh.geometry === EMPTY_GEO) return false;
    if (this.headT === this.time) return true;   // the rest of the same load of shot
    const shot = (o.pellets ?? 1) > 1, far = o.dist ?? 3, R = 0.115, hm = this.headMesh, rnd = Math.random;
    let p = !o.big ? 0.12 + 0.10 * dmg : shot ? (far < 1.3 ? 1.05 : far < 3 ? 0.85 : far < 6 ? 0.6 : 0.4) : Math.min(0.92, 0.42 + dmg * 0.085) + (far < 1 ? 0.1 : 0);
    p *= 0.85 + 0.3 * rnd();
    if (!Dummy.gore.sever) p = Math.min(p, 0.34);
    if (o.big && Dummy.gore.sever && (p > 1 || (this.headOpen?.gone ?? 0) > 0.75)) return false;
    this.headT = this.time; this.fx.sound?.('skull', point, p);
    wq.copy(hm.quaternion).invert();
    const d = new THREE.Vector3().copy(dir).normalize().applyQuaternion(wq), e = new THREE.Vector3().copy(point).sub(hm.position).applyQuaternion(wq).divideScalar(this.s);
    e.addScaledVector(d, -e.dot(d)).clampLength(0, 0.085);   // the line it took, nearest the middle
    const half = Math.sqrt(R * R - e.lengthSq()), A = e.clone().addScaledVector(d, -half), X = e.clone().addScaledVector(d, half);
    const H = this.headOpen ??= new HeadOpening(hm, this.soaks.get(hm)), up = new THREE.Vector3(0, 1, 0), C = X.clone();
    if (this.faceMesh && !this.earMat) { this.earMat = new THREE.MeshLambertMaterial({ color: this.neckMesh.material.color }); this.soaks.get(hm).attach(this.earMat, 1); this.faceMesh.material = this.earMat; this.skins.set(this.earMat, (this.skins.get(this.neckMesh.material) ?? this.earMat.color).clone()); }
    let r = 0.016 + 0.034 * p;
    if (p > 0.42) {
      // it takes the side it comes out of with it, and part of the top
      r = 0.034 + 0.044 * p; C.multiplyScalar(0.80).addScaledVector(up, 0.030 + 0.035 * rnd());
      if (C.y < -0.015) C.y = -0.015;   // (the bottom of it is what's still on the neck)
      H.add(C.clone(), C.clone().multiplyScalar(0.45), r, 0.12);
      for (let i = rnd() < p ? 2 : 1; i > 0; i--) { const q = C.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 - 0.1, rnd() - 0.5).multiplyScalar(0.10)); H.add(q, q.clone().lerp(A, 0.35 * rnd()), r * (0.45 + 0.35 * rnd()), 0.1); }
      if (p > 0.55) H.add(A.clone(), A.clone().multiplyScalar(0.88), 0.008 + 0.014 * p, 0.04);   // and it's broken open where it went in
      H.gone += p * 0.75;
    } else { H.add(X.clone().multiplyScalar(1.0), X.clone().multiplyScalar(0.80), r, 0.06); H.gone += 0.2; }
    const fl = new THREE.Mesh(scalpFlaps(R, C, Math.min(0.10, r * (p > 0.42 ? 1.08 : 0.95)), this.hair !== null && this.hair !== undefined && C.z < 0.06 ? this.hair : this.skin), tornMat);
    H.group.add(fl); H.flaps.push(fl); if (H.flaps.length > 3) { const f = H.flaps.shift(); f.removeFromParent(); f.geometry.dispose(); }
    // anything drawn where there's no head any more goes
    this.wounds = this.wounds.filter(w => w.decal.parent !== hm || (H.edge(w.decal.position) > 0.003 && w.decal.position.distanceTo(X) > 0.055) || this._dropWound(w));
    const out = (v, l) => new THREE.Vector3().copy(v).multiplyScalar(l * this.s).applyQuaternion(hm.quaternion).add(hm.position), from = out(X, 1), away = new THREE.Vector3().copy(dir).normalize();
    this.fx.shot(from, away, Math.min(1, 0.35 + p * 0.75)); if (p > 0.42) { this.fx.shot(out(C, 1), t1.copy(away).addScaledVector(UP, 0.7).normalize(), p); this.fx.sheet(out(C, 0.8), UP, 0.22 * p, 1.5, 0.9); }
    this.fx.sheet(out(A, 1), t1.copy(away).negate(), 0.07 + 0.07 * p, 1, 0.8);
    for (let i = Math.round((1.5 + 8 * p * p) * this.fx.gibMult); i > 0; i--) this.fx.gib(from, rnd() < 0.36 ? BONE_COL : rnd() < 0.62 ? BRAIN_COL : rnd() < 0.5 ? 0x8a0f0f : this.hair ?? this.skin, 0.55 + 0.6 * p, away);
    // it runs down the face, the neck and the front of them
    this.soak(hm, A.x, A.y, A.z, 0.030 + 0.03 * p); this.soak(hm, C.x, C.y, C.z, r + 0.03);
    this.soak(this.neckMesh, X.x * 0.4, 0.02, X.z * 0.4, 0.05); if (p > 0.42) this.soak(this.neckMesh, 0, 0.105 * this.s, 0, 0.085);   // (the top of the neck's in there)
    if (!this.split) { this.soak(this.torsoMesh, X.x * 0.5, 0.24, Math.sign(X.z || 1) * 0.08, 0.06 + 0.05 * p); if (p > 0.42) this.soak(this.torsoMesh, A.x * 0.6, 0.22, Math.sign(A.z || 1) * 0.09, 0.07); }
    this.vit.leak(hm, X.clone().multiplyScalar(this.s), X.clone().normalize(), 1, 0.03, false); this.fx.emitter(this.p.head, 3 + 4 * p, 26 + 26 * p);
    this.bleeding += 0.6; this.bleedHead?.();
    if (p > 0.42) { this.hp = 0; this.die(); }
    return true;
  }
  // First damage swaps the smooth head for its twelve pieces over a skull core.
  crackHead() {
    if (this.headPieces || this.headCut) return;
    this.face?.hide();   // [gore2]
    if (this.headOpen) this.headOpen.group.visible = false;   // [gore2]
    this.headPieces = [];
    for (let b = 0; b < 3; b++) for (let q = 0; q < 4; q++) {
      const m = new THREE.Mesh(pieceGeo[b][q], this.headMesh.material);
      m.userData.b = b; m.userData.q = q;
      this.headMesh.add(m); this.headPieces.push(m);
    }
    this.headCore = new THREE.Mesh(coreGeo, coreMat);
    this.headMesh.add(this.headCore);
    this.headMesh.geometry = EMPTY_GEO;
  }
  // A small-calibre hit blows off the piece of head it struck, not the whole thing.
  breakHead(point, dir) {
    if (this.headGone) return;
    if (this.headCut) return this.explodeHead();
    this.crackHead();
    wq.copy(this.headMesh.quaternion).invert();
    w1.copy(point).sub(this.headMesh.position).applyQuaternion(wq).normalize();
    if (dir) w1.multiplyScalar(0.3).addScaledVector(w2.copy(dir).applyQuaternion(wq), -0.7).normalize();
    let best = null, bd = -2;
    for (const m of this.headPieces) { const d = pieceDir(m.userData.b, m.userData.q, wn).dot(w1); if (d > bd) { bd = d; best = m; } }
    if (!best) return this.explodeHead();
    pieceDir(best.userData.b, best.userData.q, wn);
    this.soak(this.headMesh, wn.x * 0.115, wn.y * 0.115, wn.z * 0.115, 0.12);
    best.removeFromParent(); this.headPieces.splice(this.headPieces.indexOf(best), 1);
    // wounds drawn on that piece go with it
    this.wounds = this.wounds.filter(w => {
      if (w.decal.parent !== this.headMesh || t1.copy(w.decal.position).normalize().dot(wn) < 0.55) return true;
      this._dropWound(w); return false;
    });
    this.fx.gibs(point, 4, [0x8a0f0f, this.skin, BONE_COL, BRAIN_COL], 0.6);
    this.fx.spray(point, wn.applyQuaternion(this.headMesh.quaternion), 16, 3.5, 0.8);
    this.fx.emitter(this.p.head, 3, 25);
    this.bleeding += 0.6;
    if (this.headPieces.length <= 6) this.explodeHead();
  }

  // ---- cutting in half ---------------------------------------------------
  _extra(name, pos, r = 0.08, invMass = 0.6) {
    const p = new Particle(pos.x, pos.y, pos.z, r, invMass);
    p.body = this; p.detached = true; p.name = name;
    p.noSelf = name !== 'organ' && name !== 'gut';
    this.world.add(p); this.all.push(p);
    return p;
  }
  _link(a, b) { this.sticks.push(this.world.stick(a, b, { body: this })); }
  // drop every constraint joining a particle named in A to one named in B
  _cut(A, B) {
    for (const st of this.sticks) if ((A.has(st.a.name) && B.has(st.b.name)) || (B.has(st.a.name) && A.has(st.b.name))) st.dead = true;
    this.world.sticks = this.world.sticks.filter(st => !st.dead); this.sticks = this.sticks.filter(st => !st.dead);
  }
  _frame() {   // body right / up / forward into t1 / t2 / t3
    const P = this.p;
    t1.subVectors(P.rSh.pos, P.lSh.pos).normalize();
    t2.subVectors(P.neck.pos, P.pelvis.pos).normalize();
    t3.crossVectors(t1, t2).normalize();
  }
  heightOf(point) { return w1.subVectors(point, this.p.pelvis.pos).dot(t2.subVectors(this.p.neck.pos, this.p.pelvis.pos).normalize()); }
  // draw a chain of particles as one smooth length of gut
  _gut(chain, r = undefined) {
    const tube = new GutTube(chain, r, this.torsoMesh);
    this.group.add(tube.mesh); this.guts.push(tube); return tube;
  }
  // [gore2] More of it comes out when you pull. f: { tube, ends: which ends of it go back inside (0 the first, 1 the
  // last), left: how many more lengths there are }. Returns true if some did.
  _payOut(f) {
    const C = f.tube.chain, w = this.world; if (!f.ends.length || this.split || !this.torsoMesh.visible) return false; let did = false;
    for (const end of f.ends) {
      const n = f.tube.chain.length, i = end ? n - 2 : 1, step = end ? -1 : 1, root = C[i], next = C[i + step]; if (!next) continue;
      let far = 0, m = 0; for (let k = i + step, c = 1; k >= 0 && k < n; k += step, c++) if (C[k].pinned) { far = C[k].pos.distanceTo(root.pos); m = c; break; }
      if (!m || far < m * 0.075 * 0.86) continue;
      if (f.left <= 0) {   // that's all of it: pull harder and it tears off at that end
        if (far < m * 0.075 * 1.10) continue;
        const cut = this.sticks.filter(q => !q.dead && (q.a === root && q.b === next || q.a === next && q.b === root)); for (const q of cut) q.dead = true; w.sticks = w.sticks.filter(q => !q.dead); this.sticks = this.sticks.filter(q => !q.dead); w.rods = w.rods.filter(q => !(q.body === this && (q.a === root && q.b === next || q.a === next && q.b === root)));
        f.ends = f.ends.filter(q => q !== end); const old = f.tube, keep = end ? C.slice(0, n - 2) : C.slice(2), bit = end ? C.slice(n - 2) : C.slice(0, 2); this.guts = this.guts.filter(q => q !== old); old.mesh.removeFromParent(); old.dispose();
        if (bit.length > 1) this._gut(bit); f.tube = keep.length > 1 ? this._gut(keep) : old; if (keep.length < 2) f.ends = []; if (!end && f.ends.includes(1) === false) f.ends = [];
        this.fx.emitter(root, 3, 25); this.fx.emitter(next, 2, 15); this.fx.spray(root.pos, UP, 18, 2.2, 0.7); this.fx.sound?.('tear', root.pos, 0.8); this.bleeding += 0.4; return true;
      }
      const st = this.sticks.find(q => !q.dead && (q.a === root && q.b === next || q.a === next && q.b === root)); if (!st) continue;
      const p = this._extra('gut', w2.lerpVectors(root.pos, next.pos, 0.5), 0.03, 1.5);
      st.dead = true; w.sticks = w.sticks.filter(q => q !== st); this.sticks = this.sticks.filter(q => q !== st);
      this.sticks.push(w.stick(root, p, { len: 0.075, body: this }), w.stick(p, next, { len: 0.075, body: this }));
      const rod = w.rods.find(q => q.body === this && (q.a === root && q.b === next || q.a === next && q.b === root)); if (rod) { rod.a = root; rod.b = p; } w.rods.push({ a: p, b: next, r: 0.027, body: this });
      C.splice(end ? i : i + 1, 0, p); f.left--;
      const old = f.tube, tube = new GutTube(C, old.r, this.torsoMesh); tube.bend = old.bend; tube.mesh.material = old.mesh.material; this.guts = this.guts.map(q => q === old ? tube : q); this.group.add(tube.mesh); old.mesh.removeFromParent(); old.dispose(); f.tube = tube;
      this.fx.spray(root.pos, UP, 4, 1.2, 0.4); if (f.left % 3 === 0) { this.fx.sound?.('slap', root.pos, 0.35); this.fx.emitter(p, 1, 8); } did = true;
    }
    return did;
  }
  // a length of intestine starting at `from`; pinned to `anchor` if given
  // lip: the hole it comes out of, in the trunk's own space: it's draped over the bottom edge of that instead
  _rope(from, n, anchor, lip = null) {
    let prev = anchor;
    const chain = anchor ? [anchor] : [];
    if (lip && anchor) {   // [gore2]
      chain.length = 0; const P = this.p, l = Math.hypot(lip.x, lip.z) || 1, ux = lip.x / l, uz = lip.z / l, y1 = Math.max(-0.262, lip.y - lip.w - 0.045), over = Math.hypot(ux * torsoHalfW(y1), uz * torsoHalfD(y1)) + 0.044;
      for (const [x, y, z] of [[lip.x * 0.94, lip.y - lip.w * 0.6, lip.z * 0.94], [ux * over, y1, uz * over]]) {
        const p = this._extra('gut', this.vit.toWorld(w2.set(x, y, z), new THREE.Vector3()), 0.03, 1.5); p.noSelf = true; p.invMass = 0.15;
        for (const k of ['pelvis', 'lHip', 'rHip', 'chest']) this._link(P[k], p);
        prev = p; chain.push(p);
      }
    }
    for (let i = 0; i < n; i++) {
      const p = this._extra('gut', w2.copy(from).add(w1.set((Math.random() - 0.5) * 0.1, -i * 0.03, (Math.random() - 0.5) * 0.1)), 0.03, 1.5);
      p.noSelf = i < 2;
      if (prev) {
        this.sticks.push(this.world.stick(prev, p, { len: 0.075, body: this }));
        if (prev !== anchor || i > 0) { this.world.rods.push({ a: prev, b: p, r: 0.027, body: this }); }
      }
      prev = p; chain.push(p);
    }
    const tube = this._gut(chain); if (lip && anchor) (this.feeds ??= []).push({ tube, ends: [0], left: 26 });   // [gore2]
    return prev;
  }
  // organs that drop out of the opening
  _spill(names, from) {
    const had = {};
    for (const name of names) {
      if ((had[name] = (had[name] ?? 0) + 1) > this.vit.left(name)) continue;   // that one's already out
      const [, r, sc] = ORGANS[name];
      const p = this._extra('organ', w2.copy(from).add(w1.set((Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.12)), r, 1.2);
      p.setVelocity(w1.set((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2), this.world.dt);
      const mesh = new THREE.Mesh(organGeos[name], organMats[name]);
      mesh.scale.set(r * sc[0], r * sc[1], r * sc[2]);
      this.group.add(mesh); this.organs.push({ p, mesh, kind: name });
      this.fx.emitter(p, 1.5, 15);
    }
  }
  // one loose organ
  _organ(kind, at) {
    const [, r, sc] = ORGANS[kind], p = this._extra('organ', at, r, 1.2), mesh = new THREE.Mesh(organGeos[kind], organMats[kind]);
    mesh.scale.set(r * sc[0], r * sc[1], r * sc[2]);
    this.group.add(mesh); this.organs.push({ p, mesh, kind, beats: kind === 'heart' ? 6 : 0, size: mesh.scale.clone() });
    this.fx.emitter(p, 3, 20);
    return p;
  }
  // squeezed until it bursts
  crushOrgan(p) {
    const i = this.organs.findIndex(o => o.p === p);
    if (i < 0) return false;
    this.organs[i].mesh.removeFromParent(); this.organs.splice(i, 1);
    p.gone = true; p.pinned = false;
    const w = this.world;
    w.particles = w.particles.filter(q => q !== p); this.all = this.all.filter(q => q !== p);
    w.sticks = w.sticks.filter(st => st.a !== p && st.b !== p); this.sticks = this.sticks.filter(st => st.a !== p && st.b !== p);
    this.fx.gibs(p.pos, 5, [0x8a0f0f, 0x6e0a0a, 0x7a1414], 0.6);
    this.fx.spray(p.pos, UP, 34, 3.2, 1.3);
    return true;
  }
  _halfMesh(geo, capGeo, capMat, capPos, capRot) {
    const m = new THREE.Mesh(geo, this.torsoMesh.material.clone());
    this.soaks.set(m, new Soak(m));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.fromArray(capPos); cap.rotation.fromArray(capRot);
    m.add(cap); this.group.add(m);
    return m;
  }

  // Cut through at the waist: chest, arms and head come away from hips and legs.
  splitWaist(point) {
    if (this.split || !Dummy.gore.sever) return false;
    if (point) { const hgt = this.heightOf(point); if (hgt < -0.02 || hgt > 0.36) return false; }
    const P = this.p;
    this._frame();
    const right = t1.clone(), up = t2.clone(), fwd = t3.clone();
    this.split = 'waist';
    this._cut(new Set(['neck', 'chest', 'lSh', 'rSh', 'head', 'lElbow', 'lHand', 'rElbow', 'rHand']),
      new Set(['pelvis', 'lHip', 'rHip', 'lKnee', 'rKnee', 'lFoot', 'rFoot', 'gut']));
    const cutAt = P.pelvis.pos.clone().addScaledVector(up, 0.2);
    const wu = this._extra('waistU', cutAt), wl = this._extra('waistL', P.pelvis.pos.clone().addScaledVector(up, 0.15).addScaledVector(fwd, 0.08));
    for (const k of ['neck', 'chest', 'lSh', 'rSh']) this._link(P[k], wu);
    for (const k of ['pelvis', 'lHip', 'rHip']) this._link(P[k], wl);
    for (const c of this.torsoCaps) c.dead = true;
    // each half is its own solid body now
    const legs = this.solid.caps.filter(c => c.bone?.leg);
    this.solid.caps = this.solid.caps.filter(c => !c.bone?.leg);
    this.solid.caps.push({ a: P.neck, b: wu, r: 0.11, self: true });
    this.world.bodies.push({ owner: this, center: P.pelvis, caps: [{ a: P.pelvis, b: wl, r: 0.1, self: true }, ...legs] });
    this.torsoMesh.visible = false; this.vit.close();
    const upper = this._halfMesh(REAL ? realUpperGeo : upperGeo, waistCapGeo, waistMat, [0, -0.171, 0], [Math.PI / 2, 0, 0]);
    const lower = this._halfMesh(REAL ? realLowerGeo : lowerGeo, waistCapGeo, waistMat, [0, 0.121, 0], [-Math.PI / 2, 0, Math.PI]);
    lower.children[0].scale.set(0.95, 0.95, 1);
    if (REAL) { upper.children[0].scale.set(torsoHalfW(-0.04) / 0.2, 0.98, 1); lower.children[0].scale.set(torsoHalfW(-0.06) / 0.2, 0.98, 1); }
    for (const [m, shift, y] of [[upper, -0.13, -0.17], [lower, 0.18, 0.12]]) {
      this.soaks.get(this.torsoMesh).copyTo(this.soaks.get(m), 0, shift, this.time); this.soaks.get(this.torsoMesh).copyPeels(this.soaks.get(m), 0, shift);
      this._moveWounds(m, p => (m === upper ? p.y > -0.04 : p.y < -0.06), 0, shift);
      for (const [x, z] of [[0.14, 0], [-0.14, 0], [0, 0.1], [0, -0.1]]) this.soak(m, x, y, z, 0.13);
    }
    this.halves.push(() => {
      t1.subVectors(P.rSh.pos, P.lSh.pos).normalize(); t2.subVectors(P.neck.pos, wu.pos).normalize();
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      upper.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      upper.position.copy(P.neck.pos).addScaledVector(t2, -0.15).addScaledVector(t3, 0.02);
    }, () => {
      t1.subVectors(P.rHip.pos, P.lHip.pos).normalize(); t2.subVectors(wl.pos, P.pelvis.pos);
      t3.crossVectors(t1, t2).normalize(); t2.crossVectors(t3, t1);
      lower.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      lower.position.copy(P.pelvis.pos).addScaledVector(t2, 0.03);
    });
    // intestines trail from the top half; the rest slops out on the floor
    this._rope(cutAt, 7, wu); this._rope(cutAt, 5, wu); this._rope(cutAt, 5, wl);
    this._spill(['liver', 'stomach', 'kidney', 'kidney'], cutAt);
    for (const k of ['neck', 'chest', 'lSh', 'rSh']) P[k].push(w1.copy(up).multiplyScalar(1.6).addScaledVector(fwd, -1.2), this.world.dt);
    this.fx.spray(cutAt, up, 60, 4.5, 1.2); this.fx.gibs(cutAt, 5, [0x8a0f0f, 0x7a1414, this.skin, 0xe9cf7a]);
    this.fx.emitter(wu, 8, 45); this.fx.emitter(wl, 8, 45);
    this.bleeding += 3; this.hp = Math.min(this.hp, 0); this.die();
    return true;
  }

  // Cut from the crown down through the groin: a left half and a right half.
  // depth: how far down the cut went (height above the pelvis); short of the
  // crotch it only cleaves the head and chest
  splitVertical(depth) {
    if (this.split || !Dummy.gore.sever) return false;
    if (depth !== undefined && depth > 0.14 * this.s) return this.cleave(depth);
    const P = this.p;
    this._frame();
    const right = t1.clone(), up = t2.clone();
    this.split = 'vertical';
    this._cut(new Set(['lSh', 'lHip', 'lElbow', 'lHand', 'lKnee', 'lFoot']),
      new Set(['neck', 'chest', 'pelvis', 'head', 'rSh', 'rHip', 'rElbow', 'rHand', 'rKnee', 'rFoot', 'gut']));
    const nL = this._extra('neckL', P.neck.pos.clone().addScaledVector(right, -0.02)), cL = this._extra('chestL', P.chest.pos.clone().addScaledVector(right, -0.02)),
      pL = this._extra('pelvisL', P.pelvis.pos.clone().addScaledVector(right, -0.02));
    const L = [nL, cL, pL, P.lSh, P.lHip];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (!(i >= 3 && j >= 3)) this._link(L[i], L[j]);
    this._link(P.lSh, P.lHip);
    for (const c of this.torsoCaps) c.dead = true;
    const leftSide = this.solid.caps.filter(c => c.bone?.name[0] === 'l');
    this.solid.caps = this.solid.caps.filter(c => c.bone?.name[0] !== 'l');
    this.solid.caps.push({ a: P.rSh, b: P.rHip, r: 0.08, self: true });
    this.world.bodies.push({ owner: this, center: cL, caps: [{ a: P.lSh, b: P.lHip, r: 0.08, self: true }, ...leftSide] });
    this.torsoMesh.visible = false; this.vit.close();
    const halfR = this._halfMesh(REAL ? realHalfR : halfGeo, sideCapGeo, this.heartOut ? sideMatNH : sideMat, [-0.101, 0, 0], [0, -Math.PI / 2, 0]);
    const halfL = this._halfMesh(REAL ? realHalfL : halfGeo, sideCapGeoL, this.heartOut ? sideMatNH : sideMat, [0.101, 0, 0], [0, Math.PI / 2, 0]);
    for (const [m, shift] of [[halfR, -0.1], [halfL, 0.1]]) {
      this.soaks.get(this.torsoMesh).copyTo(this.soaks.get(m), shift, 0, this.time); this.soaks.get(this.torsoMesh).copyPeels(this.soaks.get(m), shift, 0);
      this._moveWounds(m, p => (m === halfR ? p.x > 0.02 : p.x < -0.02), shift, 0);
      for (const y of [-0.24, -0.08, 0.08, 0.24]) this.soak(m, shift, y, 0, 0.17);
    }
    if (!REAL) halfR.children[0].scale.x = halfL.children[0].scale.x = 0.21 / 0.236;   // the simple body is a plain box
    this.halves.push(() => {
      t2.subVectors(P.neck.pos, P.pelvis.pos).normalize(); t1.subVectors(P.rSh.pos, P.neck.pos);
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      halfR.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      halfR.position.addVectors(P.neck.pos, P.pelvis.pos).multiplyScalar(0.5).addScaledVector(t1, 0.1).addScaledVector(t3, 0.02);
    }, () => {
      t2.subVectors(nL.pos, pL.pos).normalize(); t1.subVectors(nL.pos, P.lSh.pos);
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      halfL.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      halfL.position.addVectors(nL.pos, pL.pos).multiplyScalar(0.5).addScaledVector(t1, -0.1).addScaledVector(t3, 0.02);
    });
    // the head goes too, if it's still on
    if (this.headL) { this.headL.mesh.visible = false; this.headL = null; }   // already split by an earlier cut
    this._headHalves(nL, cL, P.lSh, right);
    const mid = P.chest.pos.clone();
    this._spill([...(this.heartOut ? [] : ['heart']), 'lung', 'lung', 'liver', 'stomach', 'kidney', 'kidney'], mid);
    this._rope(P.pelvis.pos.clone().addScaledVector(up, 0.15), 7, null); this._rope(P.pelvis.pos.clone().addScaledVector(up, 0.15), 6, pL);
    for (const p of this.all) {
      if (p.pinned) continue;
      const side = ['lSh', 'lHip', 'lElbow', 'lHand', 'lKnee', 'lFoot', 'neckL', 'chestL', 'pelvisL', 'headL'].includes(p.name) ? -1 : p.name === 'organ' || p.name === 'gut' ? 0 : 1;
      if (side) p.push(w1.copy(right).multiplyScalar(side * 1.8), this.world.dt);
    }
    this.fx.spray(mid, up, 80, 5, 1.4); this.fx.gibs(mid, 6, [0x8a0f0f, 0x7a1414, this.skin, BONE_COL]);
    this.fx.emitter(P.chest, 8, 50); this.fx.emitter(cL, 8, 50); this.fx.emitter(P.pelvis, 6, 30);
    this.bleeding += 3; this.hp = Math.min(this.hp, 0); this.die();
    return true;
  }

  // Punched hard in the chest: the heart comes out in the fist. Returns the heart.
  ripHeart() {
    if (this.heartOut || this.split || this.skeleton || !Dummy.gore.guts) return null;
    this.heartOut = true;
    const P = this.p;
    this._frame();
    const at = P.chest.pos.clone().addScaledVector(t3, 0.12 * this.s);
    const heart = this._organ('heart', at);
    const spot = new THREE.Vector3(-0.025, 0.09, 0.106);
    if (this.vit.organs.heart) { this.vit.drop(this.vit.organs.heart); delete this.vit.organs.heart; }
    this.vit.gone.add('heart');
    if (!this.vit.open(spot, spot, 0.05, 0.07)) {
      const hole = this._wrap(this.torsoMesh, chestHoleMat, spot, new THREE.Quaternion(), 0.17, 0.17);
      if (hole) this.wounds.push({ decal: hole, stain: null, born: this.time });
    }
    this.soak(this.torsoMesh, -0.03, 0.06, 0.1, 0.17);
    this.fx.spray(at, t3, 50, 4, 0.9); this.fx.emitter(P.chest, 8, 45);
    Dummy.say(this, 'heart');
    this.bleeding += 3; this.hp = 0; this.die();
    return heart;
  }

  // both halves of the head, the left half on its own particle
  _headHalves(neckP, chestP, shP, right) {
    const P = this.p, hb = this.bone.head;
    if (this.headGone || hb.severed) return;
    this.crackHead();
    const hL = this._extra('headL', P.head.pos.clone().addScaledVector(right, -0.02), 0.09, 1);
    this._link(hL, neckP); this._link(hL, chestP); this._link(hL, shP);
    const meshL = new THREE.Mesh(EMPTY_GEO, this.headMesh.material);
    meshL.scale.setScalar(this.s);
    for (const m of [...this.headPieces]) if (m.userData.q === 0 || m.userData.q === 3) meshL.add(m);
    this.headCore.geometry = coreHalfGeo[0];
    meshL.add(new THREE.Mesh(coreHalfGeo[1], coreMat));
    const capR = new THREE.Mesh(brainCapGeo, brainMat); capR.rotation.y = -Math.PI / 2; capR.position.x = -0.001; this.headMesh.add(capR);
    const capL = new THREE.Mesh(brainCapGeoL, brainMat); capL.rotation.y = Math.PI / 2; capL.position.x = 0.001; meshL.add(capL);
    this.group.add(meshL);
    this.headL = { mesh: meshL, head: hL, neck: neckP, sh: shP };
    return hL;
  }
  // A downward cut that stopped short of the crotch: the head comes apart and the
  // chest is laid open only as far as the blade went. depth = height above the pelvis.
  cleave(depth) {
    if (this.split || this.cleaved || !Dummy.gore.sever) return false;
    this.cleaved = true;
    const P = this.p;
    this._frame();
    const right = t1.clone(), up = t2.clone();
    const hL = this._headHalves(P.neck, P.chest, P.lSh, right);
    if (hL) {
      // let the two halves fall apart
      this.sticks.push(this.world.stick(hL, P.head, { len: 0.1 * this.s, min: true, body: this }));
      hL.push(w1.copy(right).multiplyScalar(-1.2), this.world.dt); P.head.push(w1.copy(right).multiplyScalar(1.2), this.world.dt);
    }
    const top = 0.52 * this.s, len = Math.max(0, top - depth);
    if (len > 0.04 && this.torsoMesh.visible) {
      const gash = this._wrap(this.torsoMesh, gashMat, new THREE.Vector3(0, 0.27 - len / this.s / 2, 0.106), new THREE.Quaternion(), 0.11, len / this.s);
      if (gash) this.wounds.push({ decal: gash, stain: null, born: this.time });
      this.vit.open(new THREE.Vector3(0, 0.25, 0.1), new THREE.Vector3(0, Math.min(0.24, 0.285 - len / this.s), 0.106), 0.017, 0.03);
      for (const k of [0.1, 0.5, 0.9]) this.soak(this.torsoMesh, 0, 0.27 - len / this.s * k, 0.1, 0.12);
      this.fx.emitter(P.chest, 6, 40);
    }
    this.fx.spray(P.head.pos, up, 50, 4, 1.2); this.fx.emitter(P.neck, 6, 40);
    this.bleeding += 2; this.hp = 0; this.die();
    return true;
  }

  // ---- cut anywhere -------------------------------------------------------
  // Once cut, the trunk is a set of pieces. Every piece keeps the torso's own
  // space, so its stains, wounds and the pictures of its cut faces stay exactly
  // where they were, and any piece can be cut again. Each is carried by three or
  // more of the body's particles, held rigid.
  trunkPieces() {
    if (this.pieces) return this.pieces.length < 8 ? this.pieces : [];   // enough is enough
    if (!this.torsoMesh.visible || this.skeleton || this.split) return [];
    return [this.wholeTrunk ??= { mesh: this.torsoMesh, parts: TORSO.map(k => this.p[k]), whole: true }];
  }
  // Cut piece pc (from trunkPieces) along the plane through point c (world) facing n.
  // Returns false if it barely touched it.
  cutTrunk(pc, n, c) {
    if (!Dummy.gore.sever || this.skeleton) return false;
    const m = pc.mesh, s = this.s;
    m.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
    const cL = c.clone().applyMatrix4(inv), nL = n.clone().applyQuaternion(m.getWorldQuaternion(wq).invert()).normalize();
    const body = slice(m.geometry, nL, cL);
    if (!body.front || !body.back || body.points.length < 6) return false;
    // a sliver off the edge is a deep slash, not a piece
    const share = body.front.attributes.position.count / (body.front.attributes.position.count + body.back.attributes.position.count);
    if (share < 0.04 || share > 0.96) return false;
    const kids = [], points = [...body.points];
    for (const ch of [...m.children]) {
      if (ch.userData.flesh) { ch.visible = false; continue; }
      if (!ch.isMesh || !ch.geometry?.attributes?.position || ch.geometry === EMPTY_GEO || !ch.visible) continue;
      ch.updateMatrix();
      const r = slice(ch.geometry, nL, cL, ch.matrix);
      kids.push([ch, r.front, r.back]);
      if (ch.userData.cap) points.push(...r.points);   // an earlier cut face is part of the edge too
    }
    const capGeo = capFor(points, nL), rt = capGeo ? bakeCap('torso', capGeo) : null;
    if (rt) (this.capRTs ??= []).push(rt);
    const ahead = p => (p.pos.x - c.x) * n.x + (p.pos.y - c.y) * n.y + (p.pos.z - c.z) * n.z >= 0;
    const live = pc.parts.filter(p => !p.gone);
    const made = [true, false].map(front => this._piece(m, front ? body.front : body.back, live.filter(p => ahead(p) === front), kids, front, capGeo, rt, inv));
    // nothing holds the two together now
    const A = new Set(made[0].parts), B = new Set(made[1].parts);
    for (const st of this.sticks) if ((A.has(st.a) && B.has(st.b)) || (B.has(st.a) && A.has(st.b))) st.dead = true;
    this.world.sticks = this.world.sticks.filter(st => !st.dead); this.sticks = this.sticks.filter(st => !st.dead);
    // the old one goes
    const old = this.soaks.get(m);
    if (pc.whole) {
      m.visible = false; this.vit.close(); this.split = 'cut';
      for (const k of this.torsoCaps) k.dead = true;
      for (const k of this.peels) if (k.part.mesh === m) k.release();
      this.pieces = [];
      this.halves.push(() => { for (const q of this.pieces) this._placePiece(q); });
    } else {
      this.pieces.splice(this.pieces.indexOf(pc), 1);
      this.world.bodies = this.world.bodies.filter(b => b !== pc.solid);
      m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); old?.dispose(); this.soaks.delete(m);
      for (const ch of m.children) if (!ch.userData.cap) ch.geometry?.dispose();
    }
    this.wounds = this.wounds.filter(w => w.decal.parent !== m || (this._dropWound(w), false));
    this.pieces.push(...made);
    // what the blade went through
    const mid = capGeo ? capGeo.userData.middle.clone().multiplyScalar(s).applyQuaternion(m.quaternion).add(m.position) : c.clone();
    const spill = [];
    for (const k in ANATOMY) {
      const o = ANATOMY[k];
      if (this.vit.gone.has(k)) continue;
      const d = (o.at[0] - cL.x) * nL.x + (o.at[1] - cL.y) * nL.y + (o.at[2] - cL.z) * nL.z;
      if (Math.abs(d) > (o.r[0] + o.r[1] + o.r[2]) / 3) continue;
      if (o.kind === 'guts') {
        // loops of gut trail from both sides
        const near = q => q.parts.reduce((a, b) => a.pos.distanceTo(mid) < b.pos.distanceTo(mid) ? a : b);
        this._rope(mid, 6, near(made[0])); this._rope(mid, 5, near(made[1])); this._rope(mid, 4, null);
      } else if (Math.random() < 0.75) { spill.push(o.kind); this.vit.gone.add(k); }
    }
    if (spill.length) this._spill(spill, mid);
    for (const [q, way] of [[made[0], 1], [made[1], -1]]) for (const p of q.parts) if (!p.pinned) p.push(w1.copy(n).multiplyScalar(way * 1.1), this.world.dt);
    this.fx.spray(mid, n, 45, 4.5, 1.2); this.fx.spray(mid, w1.copy(n).negate(), 45, 4.5, 1.2);
    this.fx.gibs(mid, 5, [0x8a0f0f, 0x7a1414, this.skin, 0xe9cf7a]);
    for (const q of made) this.fx.emitter(q.parts.reduce((a, b) => a.pos.distanceTo(mid) < b.pos.distanceTo(mid) ? a : b), 8, 45);
    this.bleeding += 3;
    if (pc.whole) {
      // through the spine: that's it. A shoulder or a side taken off, they live a little while.
      const sp = (y) => (0 - cL.x) * nL.x + (y - cL.y) * nL.y + (-0.05 - cL.z) * nL.z;
      if (Math.sign(sp(-0.3)) !== Math.sign(sp(0.3)) || Math.abs(sp(0)) < 0.06) { this.hp = Math.min(this.hp, 0); this.die(); }
      else { this.hp -= 60; this.hurtT = 2; this.vit.feel?.(1, { name: 'chest' }); if (this.hp <= 0) this.die(); else Dummy.say?.(this, 'dismember'); }
    }
    this.neckPiece = this.pieces.find(q => q.parts.includes(this.p.neck)) ?? null;
    return true;
  }
  // one side of a cut: its own mesh, stains, clothes, wounds, cut faces and particles
  _piece(m, geo, parts, kids, front, capGeo, rt, inv) {
    const s = this.s, mesh = new THREE.Mesh(geo, m.material.clone());
    mesh.scale.setScalar(s); mesh.position.copy(m.position); mesh.quaternion.copy(m.quaternion);
    this.group.add(mesh);
    const soak = new Soak(mesh, -1, 0), old = this.soaks.get(m);
    if (old) { old.copyTo(soak, 0, 0, this.time); old.copyPeels(soak, 0, 0); }
    this.soaks.set(mesh, soak);
    for (const [ch, f, b] of kids) {
      const g = front ? f : b;
      if (!g) continue;
      const k = new THREE.Mesh(g, ch.material); k.renderOrder = ch.renderOrder; k.userData.cap = !!ch.userData.cap;
      mesh.add(k);
      const w = this.wounds.find(x => x.decal === ch);
      if (w) this.wounds.push({ decal: k, stain: null, born: w.born });
    }
    if (capGeo) { const cap = new THREE.Mesh(front ? flipCap(capGeo) : capGeo, capMaterial(rt)); cap.userData.cap = true; mesh.add(cap); }
    // blood soaks into the skin and clothes all round the cut, and keeps spreading
    if (capGeo) {
      const edge = capGeo.userData.edge, k = Math.max(1, Math.floor(edge.length / 6));
      for (let i = 0; i < edge.length; i += k) soak.add(edge[i].x, edge[i].y, edge[i].z, 0.075 + Math.random() * 0.04, this.time - Math.random() * 2);
      const u = capGeo.userData.middle; soak.add(u.x, u.y, u.z, 0.13, this.time);
    }
    // at least three particles, spread out, to carry it
    geo.computeBoundingBox();
    const bb = geo.boundingBox, mid = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
    parts = [...parts];
    if (parts.length < 3) {
      const ax = [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a)), e = (i, k) => new THREE.Vector3().setComponent(ax[i], size.getComponent(ax[i]) * k);
      const r = Math.max(0.025, Math.min(0.06, size.getComponent(ax[2]) * 0.4)) * s;
      for (const off of [e(0, 0.3), e(0, -0.3).add(e(1, 0.2)), e(1, -0.25)]) {
        if (parts.length >= 3) break;
        const at = off.add(mid).multiplyScalar(s).applyQuaternion(m.quaternion).add(m.position);
        if (parts.some(p => p.pos.distanceTo(at) < 0.04 * s)) continue;
        parts.push(this._extra('trunk', at, r, 0.9));
      }
      while (parts.length < 3) parts.push(this._extra('trunk', mid.clone().addScalar(0.02 * parts.length).multiplyScalar(s).applyQuaternion(m.quaternion).add(m.position), 0.03 * s, 0.9));
    }
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) this._link(parts[i], parts[j]);
    // the three that make the biggest triangle set its frame
    let best = null, area = -1;
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) for (let k = j + 1; k < parts.length; k++) {
      const a = w1.subVectors(parts[j].pos, parts[i].pos).cross(w2.subVectors(parts[k].pos, parts[i].pos)).lengthSq();
      if (a > area) { area = a; best = [parts[i], parts[j], parts[k]]; }
    }
    const L = best.map(p => p.pos.clone().applyMatrix4(inv));
    const f1 = L[1].clone().sub(L[0]).normalize(), f2 = L[2].clone().sub(L[0]), f3 = new THREE.Vector3();
    f2.addScaledVector(f1, -f2.dot(f1)).normalize(); f3.crossVectors(f1, f2);
    // a solid shape for it, between its two furthest particles
    let pa = parts[0], pb = parts[1], far = -1;
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const d = parts[i].pos.distanceTo(parts[j].pos); if (d > far) { far = d; pa = parts[i]; pb = parts[j]; } }
    const solid = { owner: this, center: pa, caps: [{ a: pa, b: pb, r: Math.max(0.05, Math.min(0.12, size.getComponent([0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b))[1]) * 0.4)) * s, self: true }] };
    this.world.bodies.push(solid);
    return { mesh, parts, frame: best, l0: L[0], LbT: new THREE.Matrix4().makeBasis(f1, f2, f3).transpose(), solid };
  }
  _placePiece(q) {
    const [a, b, c] = q.frame;
    t1.subVectors(b.pos, a.pos).normalize(); t2.subVectors(c.pos, a.pos); t2.addScaledVector(t1, -t2.dot(t1)).normalize(); t3.crossVectors(t1, t2);
    mb.makeBasis(t1, t2, t3).multiply(q.LbT);
    q.mesh.quaternion.setFromRotationMatrix(mb);
    q.mesh.position.copy(q.l0).multiplyScalar(this.s).applyQuaternion(q.mesh.quaternion).negate().add(a.pos);
  }
  // The head, cut along any plane: the side still on the neck stays, the other comes away.
  canCutHead() { return (this.headCuts ?? 0) < 2 && !this.headOpen && !this.face?.open && !this.headPieces && !this.headL && !this.headGone && !this.skeleton && this.headMesh.visible && this.headMesh.geometry !== EMPTY_GEO && !this.bone.head.severed; }
  cutHead(n, c) {
    if (!Dummy.gore.sever || !this.canCutHead()) return false;
    if (this.face) this.face.plain();   // [gore2] only bruised: cut it as it was
    const m = this.headMesh, s = this.s;
    m.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
    const cL = c.clone().applyMatrix4(inv), nL = n.clone().applyQuaternion(m.getWorldQuaternion(wq).invert()).normalize();
    if (Math.abs(cL.dot(nL)) > 0.085) return false;   // just a slice off the edge: a wound, not a cut
    const head = slice(m.geometry, nL, cL);
    if (!head.front || !head.back || head.points.length < 6) return false;
    const hs = head.front.attributes.position.count / (head.front.attributes.position.count + head.back.attributes.position.count);
    if (hs < 0.08 || hs > 0.92) return false;
    // what's on the head goes in two as well (nose inside the face mesh too)
    const kids = [], points = [...head.points];
    const cutKid = (ch, mat) => { const r = slice(ch.geometry, nL, cL, mat); kids.push([ch, r.front, r.back, mat]); if (ch.userData.cap) points.push(...r.points); };
    for (const ch of [...m.children]) {
      if (!ch.isMesh || !ch.visible || !ch.geometry?.attributes?.position || ch.geometry === EMPTY_GEO) continue;
      ch.updateMatrix(); cutKid(ch, ch.matrix.clone());
      for (const g of ch.children) if (g.isMesh && g.visible && g.geometry?.attributes?.position) { g.updateMatrix(); cutKid(g, ch.matrix.clone().multiply(g.matrix)); }
    }
    const capGeo = capFor(points, nL), rt = capGeo ? bakeCap('head', capGeo) : null;
    if (rt) (this.capRTs ??= []).push(rt);
    // the side with the neck on it stays
    const neckSide = (0 - cL.x) * nL.x + (-0.1 - cL.y) * nL.y + (0 - cL.z) * nL.z >= 0;
    const stayG = neckSide ? head.front : head.back, goG = neckSide ? head.back : head.front;
    const bit = new THREE.Mesh(goG, m.material.clone()); bit.scale.setScalar(s); bit.position.copy(m.position); bit.quaternion.copy(m.quaternion);
    this.group.add(bit);
    // its own stains (the head's are worked out from where the head is)
    const bitSoak = new Soak(bit, -1, 1), headSoak = this.soaks.get(m);
    if (headSoak) headSoak.copyTo(bitSoak, 0, 0, this.time);
    this.soaks.set(bit, bitSoak); this.ownMats = [...(this.ownMats ?? []), bit.material];
    m.geometry = stayG;
    for (const [ch, f, b] of kids) {
      const stay = neckSide ? f : b, go = neckSide ? b : f, nested = ch.parent !== m;
      if (go) { const k = new THREE.Mesh(go, ch.material); k.userData.cap = !!ch.userData.cap; k.renderOrder = ch.renderOrder; bit.add(k); }
      if (nested) { ch.visible = false; if (stay) { const k = new THREE.Mesh(stay, ch.material); k.userData.cap = !!ch.userData.cap; m.add(k); } continue; }
      if (stay) { ch.geometry = stay; ch.position.set(0, 0, 0); ch.quaternion.identity(); ch.scale.set(1, 1, 1); for (const g of [...ch.children]) if (g.isMesh) g.visible = false; }
      else ch.visible = false;
      const w = this.wounds.find(x => x.decal === ch);
      if (w && go) this.wounds.push({ decal: bit.children[bit.children.length - 1], stain: null, born: w.born });
    }
    if (capGeo) {
      const stayCap = new THREE.Mesh(neckSide ? flipCap(capGeo) : capGeo, capMaterial(rt)); stayCap.userData.cap = true; m.add(stayCap);
      const goCap = new THREE.Mesh(neckSide ? capGeo : flipCap(capGeo), capMaterial(rt)); goCap.userData.cap = true; bit.add(goCap);
    }
    this.headCut = true; this.headCuts = (this.headCuts ?? 0) + 1;
    if (capGeo) { const edge = capGeo.userData.edge, k = Math.max(1, Math.floor(edge.length / 5)); for (let i = 0; i < edge.length; i += k) { this.soak(m, edge[i].x, edge[i].y, edge[i].z, 0.06); bitSoak.add(edge[i].x, edge[i].y, edge[i].z, 0.06, this.time); } }
    // three particles carry the piece that came off
    goG.computeBoundingBox();
    const bb = goG.boundingBox, mid = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
    const ax = [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a)), e = (i, k) => new THREE.Vector3().setComponent(ax[i], size.getComponent(ax[i]) * k);
    const r = Math.max(0.02, Math.min(0.05, size.getComponent(ax[2]) * 0.4)) * s;
    const parts = [e(0, 0.28), e(0, -0.28).add(e(1, 0.18)), e(1, -0.22)].map(o => this._extra('headBit', o.add(mid).multiplyScalar(s).applyQuaternion(m.quaternion).add(m.position), r, 1));
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) this._link(parts[i], parts[j]);
    const L = parts.map(p => p.pos.clone().applyMatrix4(inv));
    const f1 = L[1].clone().sub(L[0]).normalize(), f2 = L[2].clone().sub(L[0]), f3 = new THREE.Vector3();
    f2.addScaledVector(f1, -f2.dot(f1)).normalize(); f3.crossVectors(f1, f2);
    const q = { mesh: bit, parts, frame: parts, l0: L[0], LbT: new THREE.Matrix4().makeBasis(f1, f2, f3).transpose() };
    (this.headBits ??= []).push(q);
    const at = capGeo ? capGeo.userData.middle.clone().multiplyScalar(s).applyQuaternion(m.quaternion).add(m.position) : c.clone();
    const hv = w2.subVectors(this.p.head.pos, this.p.head.prev).divideScalar(this.world.dt);
    for (const p of parts) p.setVelocity(w1.copy(n).multiplyScalar(neckSide ? -1.4 : 1.4).add(hv), this.world.dt);
    this.fx.spray(at, n, 40, 4, 1.1); this.fx.spray(at, w1.copy(n).negate(), 30, 4, 1.1);
    this.fx.gibs(at, 4, [0x8a0f0f, this.skin, BONE_COL, BRAIN_COL], 0.6);
    this.fx.emitter(this.p.head, 6, 40); this.fx.emitter(parts[0], 5, 30);
    this.bleeding += 2;
    // through the brain is the end of them
    if (Math.abs(cL.dot(nL)) < 0.07) { this.hp = 0; this.die(); }
    return true;
  }

  // ---- fire ----------------------------------------------------------------
  ignite() {
    if (this.skeleton) return;
    if (this.fireT <= 0 && this.alive) Dummy.say(this, 'burn');
    this.fireT = 4;
  }
  // called every frame with simulated seconds; returns true while it's alight
  burn(sdt) {
    if (this.fireT <= 0) { this.panic = false; return false; }
    this.fireT -= sdt; this.burnT += sdt;
    if (this.alive) {
      this.hp -= 9 * sdt; this.panic = this.state === 'stand'; this.vit.feel(0.16 * sdt, { name: 'head' });
      if (Math.random() < sdt * 0.8) Dummy.say(this, 'burning');
      if (this.hp <= 0) this.die();
    }
    if (this.burnT > 8) this.skeletonize();   // until then the surfaces char by themselves (see Soak)
    return true;
  }
  // burned long enough: nothing left but bone
  skeletonize() {
    if (this.skeleton) return;
    for (const k of this.soaks.values()) k.clear();
    for (const b of this.bones) { if (b.kerf) { b.kerf.view?.dispose(); b.kerf = null; } if (b.shard) b.shard.visible = false; }
    for (const k of this.peels) { k.release(); k.mesh.visible = false; }
    if (this.mouth) this.mouth.visible = false;
    this.face?.hide();
    if (this.headOpen) this.headOpen.group.visible = false;   // [gore2]
    this.skeleton = true; this.bleeding = 0; this.vit.close(); this.vit.leaks.length = 0; this.fireT = Math.min(this.fireT, 1.5);
    for (const w of this.wounds) this._dropWound(w);
    this.wounds.length = 0;
    for (const b of this.bones) if (b.mesh) { b.mesh.geometry = longBone((b.leg ? 0.022 : 0.017) * this.s, b.len ?? 0.3); b.mesh.material = burnBoneMat; if (b.extra) b.extra.visible = false; }
    this.neckMesh.geometry = longBone(0.02 * this.s, 0.1 * this.s); this.neckMesh.material = burnBoneMat;
    if (this.headMesh.geometry !== EMPTY_GEO && !this.headCut) this.headMesh.geometry = skullGeo;
    for (const q of this.pieces ?? []) q.mesh.material.color.setHex(0x1c130e);
    if (this.throatMesh) this.throatMesh.visible = false;
    for (const st of this.stumps) st.mesh.visible = false;
    for (const g of this.guts) g.mesh.visible = false;
    for (const o of this.organs) o.mesh.visible = false;
    if (this.headPieces) for (const m of this.headPieces) m.visible = true;
    if (this.headCore) this.headCore.visible = false;
    // ribcage, spine and pelvis instead of the torso
    const cage = new THREE.Group();
    cage.add(new THREE.Mesh(cageGeo, burnBoneMat));
    this.torsoMesh.add(cage);
    this.torsoMesh.material = new THREE.MeshBasicMaterial({ visible: false });
    for (const ch of [...this.torsoMesh.children]) if (ch !== cage) ch.visible = false;
    for (const ch of [...this.headMesh.children]) if (ch.material === coreMat || ch.material?.color?.getHex?.() === 0x1c2638) ch.visible = false;
    if (this.alive) this.die();
  }

  sever(bone) {
    if (bone.severed || !Dummy.gore.sever) return;
    bone.severed = true;
    for (let u = bone.upper; u; u = u.upper) u.lost = true;   // (broken first, so this is the far half of it)
    if (bone.kerf) { bone.kerf.view?.dispose(); bone.kerf = null; }
    const a = bone.a, b = bone.b, w = this.world;
    const stub = new Particle(a.pos.x, a.pos.y, a.pos.z, 0.045, 1);
    stub.prev.copy(a.prev); stub.body = this; stub.detached = true; stub.name = 'stub'; stub.noSelf = true;
    w.add(stub); this.all.push(stub);
    // everything further down the limb comes off with it
    const D = new Set([b]);
    for (let grew = true; grew;) { grew = false; for (const o of this.bones) if (D.has(o.a) && !D.has(o.b)) { D.add(o.b); grew = true; } }
    for (const st of this.sticks) { if (st !== bone.stick && D.has(st.a) !== D.has(st.b)) st.dead = true; }
    bone.stick.a = stub; bone.a = stub; bone.cutA = true;
    for (const q of D) q.detached = true;
    w.sticks = w.sticks.filter(st => !st.dead); this.sticks = this.sticks.filter(st => !st.dead);

    // the raw ends: one on the body, pointing away from whatever it's still joined to, one on the piece
    const P = this.p, above = this.bones.find(o => o.b === a), hip = bone.name.endsWith('Thigh');
    const look = bone.name === 'head' ? 2 : /Forearm|Shin/.test(bone.name) ? 1 : 0;
    this._openEnds(bone); if (above) { above.cutB = true; this._openEnds(above); }   // (cut ends are somewhere to get hold of the skin)
    const r = bone.name === 'head' ? 0.075 * this.s : bone.rAt ? bone.rAt(-bone.len / 2) * 1.02 : bone.r * (this.fx.blood > 0 ? 1.02 : 1.12);
    const M = bone.mesh?.material, cover = M?.map && M.color ? (M.color.getHex() === 0xffffff ? 0x55504c : M.color.getHex()) : null;   // [gore2]
    this.addStump(a, above?.mesh && above.rAt ? above.rAt(above.len / 2) * 1.03 : r, look, () => above ? above.a.pos : bone.name === 'head' ? (this.split === 'waist' ? P.chest : P.pelvis).pos
      : hip ? (this.split === 'waist' ? P.pelvis : P[a.name[0] + 'Sh']).pos : P[a.name[0] === 'l' ? 'rSh' : 'lSh'].pos, cover, !above && look === 0);
    if (!above && look === 0 && this.fx.blood > 0) this.stumps[this.stumps.length - 1].lift = r * (hip ? 1.32 : 0.6);   // [gore2] (the joint's inside the body: the raw end has to be out where the skin is)
    this.addStump(stub, bone.name === 'head' ? this.neckR * 1.04 : r, look, () => bone.b.pos, cover);
    // both sides of the cut are soaked. (The torso's joints are always in the same place in its own space.)
    if (above) this.soak(above.mesh, 0, above.len / 2, 0, 0.13);
    else { const [x, y, z] = REST[a.name] ?? REST.neck; this.soak(this.torsoMesh, x, y - 1.24, z, 0.16); }
    if (bone.mesh) this.soak(bone.mesh, 0, -bone.len / 2, 0, 0.13); else this.soak(this.headMesh, 0, -0.11, 0, 0.09);
    this.fx.emitter(a, 5, 45); this.fx.emitter(stub, 2.5, 30);
    if (!this.ripping && bone.name !== 'head') { this.vit.sinews(a, stub, 2); this.fx.sound?.('tear', a.pos, 0.8); }   // [gore2] the last strands of it stretch and go
    if (bone.name !== 'head') {
      // [gore2] and the artery: it goes on squirting with every beat, weaker and weaker, until there's nothing left to pump
      if (above) this.vit.leak(above.mesh, new THREE.Vector3(0.012, above.len / 2 + 0.02, 0), t1.set(0, 1, 0), 1, 0.01, true);
      else { const [x, y, z] = REST[a.name] ?? REST.neck; this.vit.leak(this.torsoMesh, new THREE.Vector3(x * 1.08, y - 1.24, z).multiplyScalar(this.s), t1.set(hip ? 0 : Math.sign(x), hip ? -1 : -0.1, 0.1).normalize(), 1, 0.01, true); }
      this.fx.sheet(a.pos, t1.subVectors(b.pos, a.pos).normalize(), 0.30, 1.6, 0.8);
    }
    t1.subVectors(b.pos, a.pos).normalize();
    this.fx.spray(a.pos, t1, 24, 3.5, 0.8);
    // pop the limb away a little
    t2.copy(t1).multiplyScalar(1.5).add(t3.set((Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2));
    for (const q of D) q.push(t2, w.dt);
    stub.push(t2, w.dt);
    this.bleeding += 1; this.vit.feel(0.8, { name: 'head' });
    if (this.alive && bone.name !== 'head') Dummy.say(this, bone.leg ? 'dismember' : 'dismemberArm');
    if (bone.name === 'head') this.die();
    else if (bone.leg && this.alive) { this.state = 'down'; this.downT = 1.2; }
  }

  explodeHead() {
    if (this.headGone) return;
    if (!Dummy.gore.sever) { this.hp = 0; this.die(); return; }
    const hb = this.bone.head, head = this.p.head;
    if (!hb.severed) this.sever(hb);
    if (this.headL) { this.headL.mesh.visible = false; this.headL = null; }
    this.headGone = true; head.gone = true; hb.a.gone = true; this.headCap.dead = true;
    this.headMesh.visible = false;
    this.fx.gibs(head.pos, 14, [0x8a0f0f, 0x7a1414, this.skin, BONE_COL, BONE_COL, BRAIN_COL, BRAIN_COL]);
    this.fx.spray(head.pos, UP, 45, 4.5, 1.3);
    const w = this.world;
    w.particles = w.particles.filter(p => p !== head && p !== hb.a);
    w.sticks = w.sticks.filter(st => st !== hb.stick);
    this.all = this.all.filter(p => p !== head && p !== hb.a);
    this.stumps = this.stumps.filter(st => { if (st.p === hb.a) { this.group.remove(st.mesh); return false; } return true; });
    // [gore2] and what's left on the neck: torn skin, now and then the jaw still hanging on to it
    const on = this.stumps.find(st => st.p === this.p.neck);
    if (on && !this.split) {
      const rag = new THREE.Group(), tube = new THREE.Mesh(neckRag(0.077, this.skin), tornMat);
      rag.scale.setScalar(1 / on.mesh.scale.x * this.s); rag.position.y = 0.45; if (!on.mesh.userData.neckRag) rag.add(tube);   // [v70] (the cut neck has its torn skin already)
      if (!this.jawless && Math.random() < 0.6) {
        const jaw = new THREE.Group(), tongue = new THREE.Mesh(tongueGeo, tongueMat); tongue.position.set(0.004, 0.004, 0.030); tongue.rotation.set(-0.5, 0, (Math.random() - 0.5) * 0.8);
        jaw.add(new THREE.Mesh(jawGeo, rawBoneMat), new THREE.Mesh(lowerTeethGeo, toothMat), new THREE.Mesh(jawMeatGeo, coreMat), tongue);
        jaw.position.set((Math.random() - 0.5) * 0.02, 0.040, 0.022); jaw.rotation.set(0.25 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7); rag.add(jaw);
      }
      on.mesh.add(rag);
    }
    this.fx.sound?.('skull', head.pos, 1); this.fx.shot(head.pos, UP, 1); for (let i = 0; i < 3; i++) this.fx.sheet(head.pos, w1.set(Math.random() - 0.5, 0.2 + Math.random(), Math.random() - 0.5), 0.3, 2, 0.8);
    this.fx.mist(head.pos, UP, 0.3);
  }

  // look: 0 one bone, 1 two bones, 2 neck. from() is the point the stump faces away from.
  // [gore2] A limb's ends are round, like a sausage. Where it's been cut the round part's pushed in, so the meat sits in it.
  _openEnds(bone) {
    const m = bone?.mesh; if (!m || this.skeleton || !(bone.cutA || bone.cutB) || this.fx.blood <= 0) return; const h = bone.len / 2, g = m.geometry.clone(), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (bone.cutB && y > h + 1e-4) { P.setY(i, h - 0.35 * (y - h)); N.setXYZ(i, 0, 1, 0); } else if (bone.cutA && y < -h - 1e-4) { P.setY(i, -h - 0.35 * (y + h)); N.setXYZ(i, 0, -1, 0); } }
    m.geometry = g; (this.own ??= []).push(g);
  }
  // cover: what was round it there (the colour of its cloth, or null for bare skin)
  addStump(p, r, look, from, cover = null, joint = false) {
    const raw = this.fx.blood > 0, mesh = new THREE.Mesh(raw ? rawEnds[joint ? 3 : look] : stumpGeos[look], stumpMats[look]);
    mesh.scale.setScalar(r);
    if (raw && look === 2) { const rag = new THREE.Mesh(neckRag(0.077, this.skin), tornMat); rag.scale.setScalar(this.s / r); rag.position.y = 0.45; mesh.add(rag); mesh.userData.neckRag = true; this.group.add(mesh); this.fx.share(mesh); this.stumps.push({ p, mesh, from }); return; }   // [v70] a neck cut through: torn skin round it, the spine showing, not a ball
    if (raw) { const rag = new THREE.Mesh(limbRag(cover !== null, joint), ragMat); rag.userData.tint = ragTint(this.skin, cover); rag.rotation.y = Math.random() * 6.28; mesh.add(rag); this.fx.share(rag); }   // [gore2] torn skin round it
    this.group.add(mesh); this.fx.share(mesh); this.stumps.push({ p, mesh, from });
  }

  // nearest hit of segment o->end. Returns {s, bone} (bone null = torso) or null
  // [v71] Dragging themselves along the floor: an arm out in front, a grip, and the rest of them hauled up to it.
  _crawl(h, to, lv) {
    const P = this.p, pel = P.pelvis.pos, dx = to.x - pel.x, dz = to.z - pel.z, L = Math.hypot(dx, dz); if (L < 0.3) return;
    const x = dx / L, z = dz / L, was = this.crawlK ?? 0; this.crawlK = was + h * (0.95 - 0.4 * lv);
    const ok = k => !P[k].detached && !P[k].pinned && !P[k].limp, turn = Math.floor(this.crawlK) & 1, s = this.crawlK % 1;
    const hk = ok(turn ? 'rHand' : 'lHand') ? (turn ? 'rHand' : 'lHand') : ok('lHand') ? 'lHand' : ok('rHand') ? 'rHand' : null; if (!hk) return;
    const hd = P[hk], sd = hk === 'rHand' ? 1 : -1, c = P.chest.pos, fl = this.base ?? 0;
    if (s < 0.42) {   // reach
      const k = 0.16, u = s / 0.42, tx = c.x + x * 0.62 * this.s + z * -sd * 0.16, tz = c.z + z * 0.62 * this.s + x * sd * 0.16, ty = fl + 0.05 + Math.sin(u * Math.PI) * 0.13;
      const ex = (tx - hd.pos.x) * k, ey = (ty - hd.pos.y) * k, ez = (tz - hd.pos.z) * k;
      hd.pos.x += ex; hd.pos.y += ey; hd.pos.z += ez; hd.prev.x += ex * 0.8; hd.prev.y += ey * 0.85; hd.prev.z += ez * 0.8;
    } else {          // and pull
      const pull = Math.sin((s - 0.42) / 0.58 * Math.PI), want = (1.05 - 0.45 * lv) * pull;
      hd.prev.x += (hd.pos.x - hd.prev.x) * 0.8; hd.prev.z += (hd.pos.z - hd.prev.z) * 0.8;
      for (const [q, w] of [['chest', 1], ['neck', 1], ['pelvis', 0.95], ['head', 0.9], ['lKnee', 0.6], ['rKnee', 0.6]]) {
        const p = P[q]; if (!p || p.detached || p.pinned) continue;
        const sp = ((p.pos.x - p.prev.x) * x + (p.pos.z - p.prev.z) * z) / h, dv = Math.max(0, Math.min(0.42, want * w - sp)); if (dv > 0) p.push(t1.set(x * dv, 0, z * dv), h);
      }
    }
    if (!P.head.detached && P.head.pos.y < fl + 0.3 * this.s) P.head.push(t1.set(0, 14 * h, 0), h);   // looking where they're going
  }
  // on the floor with you standing over them: both hands up between you, shrinking back
  _beg(h, to) {
    const P = this.p, c = P.chest.pos, dx = to.x - c.x, dz = to.z - c.z, L = Math.hypot(dx, dz) || 1, x = dx / L, z = dz / L, sh = Math.sin(this.time * 23) * 0.012;
    for (const [hk, sd] of [['lHand', -1], ['rHand', 1]]) {
      const p = P[hk]; if (p.detached || p.pinned || p.limp || this.clutch?.hand === hk) continue;
      const k = 0.11, ex = (c.x + x * 0.34 - z * sd * 0.13 + sh - p.pos.x) * k, ey = (c.y + 0.36 + sh * sd - p.pos.y) * k, ez = (c.z + z * 0.34 + x * sd * 0.13 - p.pos.z) * k;
      p.pos.x += ex; p.pos.y += ey; p.pos.z += ez; p.prev.x += ex * 0.8; p.prev.y += ey * 0.82; p.prev.z += ez * 0.8;
    }
    if (!P.head.detached) P.head.push(t1.set(x * 2 * h, 12 * h, z * 2 * h), h);
    if (L < 1.7) for (const q of ['pelvis', 'chest']) { const p = P[q], sp = -((p.pos.x - p.prev.x) * x + (p.pos.z - p.prev.z) * z) / h; if (sp < 0.22) p.push(t1.set(-x * 0.12, 0, -z * 0.12), h); }
  }
  raycast(o, end) {
    let best = null, bs = 2;
    for (const b of this.bones) {
      if (b.name === 'head') {
        if (this.headGone) continue;
        if (segSeg(o, end, b.b.pos, b.b.pos) < 0.13 * 0.13 && segSeg.s < bs) { bs = segSeg.s; best = b; }
      } else if (segSeg(o, end, b.a.pos, b.b.pos) < (b.r + 0.025) ** 2 && segSeg.s < bs) { bs = segSeg.s; best = b; }
    }
    // [gore2] the ball round the top of the trunk reaches up over the face: a shot at the head is a shot at the head
    const near = best?.name === 'head' ? 0.10 : 0.17;
    if (!this.split && segSeg(o, end, this.p.pelvis.pos, this.p.neck.pos) < near * near && segSeg.s < bs) { bs = segSeg.s; best = null; }
    return bs <= 1 ? { s: bs, bone: best } : null;
  }

  // [v70] The trunk is wider than the points it's simulated with, so lying on its front or side its edge
  // sank into the floor and you saw the floorboards through the ribs. Check points round the trunk's
  // real shape; any under the floor lift the body back up, nearest first, with no bounce in it.
  _floorTorso() {
    const P = this.p, T = this.torsoMesh, W = this.world;
    let low = Infinity; for (const k of TORSO) low = Math.min(low, P[k].pos.y);
    if (low > 0.45 * this.s + (this._floorY ?? 0)) return;
    T.updateMatrix();
    const lift = FLOOR_LIFT; lift.fill(0); let any = false, fy = 0;
    for (const [lx, ly, lz] of TORSO_HULL) {
      w1.set(lx, ly, lz).applyMatrix4(T.matrix);
      let g = 0; for (const b of W.boxesNear(w1.x, w1.z)) if (w1.x > b.min.x && w1.x < b.max.x && w1.z > b.min.z && w1.z < b.max.z && b.max.y <= w1.y + 0.25 && b.max.y > g) g = b.max.y;
      fy = g; const pen = g + 0.003 - w1.y; if (pen <= 0) continue; any = true;
      for (let i = 0; i < TORSO.length; i++) { const q = P[TORSO[i]], wt = 1 - q.pos.distanceTo(w1) / (0.38 * this.s); if (wt > 0) lift[i] = Math.max(lift[i], pen * Math.min(1, wt * 1.6)); }
    }
    this._floorY = fy;
    if (any) for (let i = 0; i < TORSO.length; i++) if (lift[i] > 0) { const q = P[TORSO[i]]; if (q.pinned) continue; q.pos.y += lift[i]; q.prev.y += lift[i]; }
  }
  sync() {
    const P = this.p;
    // the body's right, so hands and feet keep facing the right way round their limb
    if (REAL) { wn.subVectors(P.rSh.pos, P.lSh.pos); if (wn.lengthSq() < 1e-6) wn.set(1, 0, 0); wn.normalize(); }
    for (const b of this.bones) {
      if (!b.mesh) continue;
      b.mesh.position.addVectors(b.a.pos, b.b.pos).multiplyScalar(0.5);
      t1.subVectors(b.b.pos, b.a.pos).normalize();
      if (REAL) {
        t2.copy(wn).addScaledVector(t1, -wn.dot(t1));
        if (t2.lengthSq() < 1e-4) t2.set(t1.y, -t1.x, 0);
        t2.normalize(); t3.crossVectors(t2, t1);
        b.mesh.quaternion.setFromRotationMatrix(mb.makeBasis(t2, t1, t3));
      } else b.mesh.quaternion.setFromUnitVectors(UP, t1);
    }
    // ankles: a foot under an upright shin sets its sole flat on the floor; a leg lying about lets it hang
    if (this.shoes) for (const sh of this.shoes) {
      const m = sh.parent; if (!m) continue;
      wq.copy(m.quaternion).invert(); w1.set(0, -1, 0).applyQuaternion(wq);   // straight down, in the shin's frame
      const k = Math.min(1, Math.max(0, (w1.y - 0.45) / 0.35));
      // (lying face down, the foot points back along the floor instead of the toe digging into it)
      let hang = 0.38; while (hang < 1.5 && Math.sin(hang) * w1.y - Math.cos(hang) * w1.z > 0.1) hang += 0.1;
      const pitch = Math.max(-0.55, Math.min(0.75, Math.atan2(w1.z, w1.y))) * k + hang * (1 - k), roll = Math.max(-0.35, Math.min(0.35, Math.atan2(w1.x, Math.hypot(w1.y, w1.z)))) * k;
      w2.set(Math.sin(roll), Math.cos(roll) * Math.cos(pitch), Math.cos(roll) * Math.sin(pitch));
      sh.quaternion.setFromUnitVectors(UP, w2);   // (the sole's normal, +y, turned to face the floor)
    }
    // torso + head share a frame built from the spine and the shoulders
    if (!this.split) {
      t1.subVectors(P.rSh.pos, P.lSh.pos).normalize();
      t2.subVectors(P.neck.pos, P.pelvis.pos).normalize();
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      this.torsoMesh.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      this.torsoMesh.position.addVectors(P.neck.pos, P.pelvis.pos).multiplyScalar(0.5).addScaledVector(t3, 0.02);
      if (REAL) this._floorTorso();
    } else for (const update of this.halves) update();
    if (!this.headGone) {
      const hb = this.bone.head;
      if (this.split === 'vertical') t1.subVectors(P.rSh.pos, P.neck.pos);
      else if (this.split === 'cut' && this.neckPiece) t1.set(1, 0, 0).applyQuaternion(this.neckPiece.mesh.quaternion);
      else t1.subVectors(P.rSh.pos, P.lSh.pos);
      t2.subVectors(hb.b.pos, hb.a.pos).normalize();
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      this.headMesh.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      this.headMesh.position.copy(hb.b.pos);
      if ((this.gest || this.look2) && this.alive && !hb.severed) HOLD.head?.(this, this.headMesh);   // [club2] a nod, a shake, looking at you
      if (this.throatCut && !hb.severed && !this.skeleton) {
        // nothing holds it at the front now: it hinges back on the spine and the cut gapes
        const k = Math.min(1, this.throatT * 3.5), g = k * k * (3 - 2 * k) * (1 + 0.12 * Math.sin(this.throatT * 5) * (this.alive ? 1 : 0)) * this.s;
        this.neckMesh.quaternion.copy(this.headMesh.quaternion);
        this.headMesh.position.addScaledVector(t2, 0.024 * g).addScaledVector(t3, -0.018 * g);
        this.headMesh.quaternion.multiply(wq2.setFromAxisAngle(X_AXIS, -0.42 * g / this.s));
      } else this.neckMesh.quaternion.copy(this.headMesh.quaternion);   // faces the way the head does
      if (this.mus?.tip > 0.02 && !hb.severed && !this.throatCut && !this.split) tipHead(this, this.headMesh, this.neckMesh, this.mus.tipAxis, TIP * this.mus.tip);   // [body2] a hand round the throat forces it over
      if (this.neckSnapped && !hb.severed) {
        this.twist = (this.twist ?? 0) + (1 - (this.twist ?? 0)) * 0.22;
        this.headMesh.quaternion.multiply(wq2.setFromAxisAngle(UP, this.neckSnapped * 2.35 * this.twist));
      }
    }
    const hb2 = this.bone.head;
    this.neckMesh.visible = !hb2.severed || !this.headGone;
    if (hb2.severed && !this.headGone) {
      // cut off, the neck goes with the head, down to the raw end of it
      this.neckMesh.position.copy(hb2.a.pos).lerp(P.head.pos, 0.42); this.neckMesh.scale.y = 0.62;
    } else
    if (this.neckMesh.visible) {
      this.neckMesh.position.addVectors(P.neck.pos, P.head.pos).multiplyScalar(0.5).addScaledVector(t2, -0.03 * this.s);
    }
    if (this.headBits) for (const q of this.headBits) this._placePiece(q);
    if (this.headL) {
      const hl = this.headL;
      t1.subVectors(hl.neck.pos, hl.sh.pos); t2.subVectors(hl.head.pos, hl.neck.pos).normalize();
      t3.crossVectors(t1, t2).normalize(); t1.crossVectors(t2, t3);
      hl.mesh.quaternion.setFromRotationMatrix(mb.makeBasis(t1, t2, t3));
      hl.mesh.position.copy(hl.head.pos);
    }
    for (const o of this.organs) {
      o.mesh.position.copy(o.p.pos); o.mesh.rotation.set(o.p.pos.z * 4, 0, o.p.pos.x * 4);
      if (o.kind === 'jaw') o.mesh.rotation.set(o.p.pos.z, o.turn, o.p.pos.x);
      if (o.limp) { const low = o.p.pos.y < o.p.r + 0.05; if (low && o.limp.k < 1) { limp(o.limp, 0.012); } o.lie = Math.min(1, (o.lie ?? 0) + (low ? 0.05 : -0.1)); if (o.lie < 0) o.lie = 0; o.mesh.rotation.set(-Math.PI / 2 * o.lie + (1 - o.lie) * Math.sin(o.p.pos.y * 5) * 0.8, 0, o.turn * o.lie, 'YXZ'); o.mesh.position.y -= o.lie * (o.p.r - 0.002); }   // [gore2] a piece of face
      // a heart goes on beating for a while
      if (o.beats > 0) { o.beats -= 0.008; const k = o.beats % 1; o.mesh.scale.copy(o.size).multiplyScalar(k > 0.6 ? 1 - 0.2 * Math.sin((k - 0.6) / 0.4 * Math.PI) : 1); }
    }
    this.vit.sync();
    if (this.face) { const now = this.time, h = Math.min(0.05, Math.max(0, now - (this.faceT ?? now))); this.faceT = now; this.face.tick(h || 0.011, this.fx.eye); }   // [gore2]
    if (this.fleshes) for (const k of this.fleshes.values()) k.tick(this.fx.eye);   // [gore2]
    for (const k of this.peels) k.sync();
    if (this.spine) this._syncSpine();
    if (this.stumps.length) {
      w2.subVectors(P.rSh.pos, P.lSh.pos);
      for (const st of this.stumps) {
        st.mesh.position.copy(st.p.pos);
        t1.subVectors(st.p.pos, st.from());
        if (t1.lengthSq() < 1e-6) continue;
        t1.normalize(); if (st.lift) st.mesh.position.addScaledVector(t1, st.lift); t2.copy(w2).addScaledVector(t1, -w2.dot(t1));
        if (t2.lengthSq() < 1e-4) t2.set(t1.y, -t1.x, 0).addScaledVector(t1, 0);
        if (t2.lengthSq() < 1e-4) t2.set(1, 0, 0);
        t2.normalize(); t3.crossVectors(t2, t1).normalize();
        st.mesh.quaternion.setFromRotationMatrix(mb.makeBasis(t2, t1, t3));
      }
    }
    for (const gt of this.guts) if (gt.mesh.visible) gt.update();
    const expr = this.skeleton ? 'skeleton' : this.burnT > 3 ? 'scorched' : !this.alive ? 'dead' : this.state === 'out' ? 'out'
      : this.bleedOut || (this.choked && this.chokeT > 0.3) ? 'choke' : this.hurtT > 0 || this.vit.agony > 0.5 || (this.vit.level > 0.45 && Math.sin(this.time * 0.9) > 0.2 - this.vit.level) ? 'hurt'
      : (this.vit.level > 0.15 || this.vit.blood < 0.92 || this.hp < this.maxHp * 0.6) ? 'bleed' : this.angry ? 'angry' : this.mood ?? 'neutral';   // [club2] (mood: sip, gulp, smile)
    if (this.faceMesh) {
      // nose, ears and hair only on a whole head with skin on it
      const whole = !this.headPieces && !this.headL && !this.headGone && !this.skeleton && this.split !== 'vertical';
      this.faceMesh.visible = whole && expr !== 'scorched';
      this.hairMesh.visible = whole && expr !== 'scorched' && this.hair !== null && !this.armor;
    }
    const worn = this.face ? 0 : Math.floor(this.bruise), look = expr + worn;   // [gore2] (a beaten face has bruises of its own)
    if (look !== this.expr) { this.expr = look; 
      const hm = this.headMesh.material, bumps = this.skeleton ? skullFace.normalMap : expr === 'scorched' ? scorchedFace.normalMap : null;
      hm.map = faceTex(this.skin, this.hair, expr, worn, this.fem, this.scalp, this.edge);
      if (expr === 'scorched' && this.headMesh.geometry !== EMPTY_GEO && this.headMesh.geometry !== scorchedGeo && !this.skeleton && !this.headCut && !this.face?.open) {
        this.face?.plain();
        // the skin has shrunk onto the skull, and any wounds in it have burned away
        this.headMesh.geometry = scorchedGeo;
        this.wounds = this.wounds.filter(w => w.decal.parent !== this.headMesh || this._dropWound(w));
      }
      if (hm.normalMap !== bumps) { hm.normalMap = bumps; hm.needsUpdate = true; }
    }
    if (this.bombLight) this.bombLight.material.color.setHex(this.bombT > 0 && Math.sin(this.time * 30) > 0 ? 0xff2200 : 0x330000);
    if (this.burnT > 0 && !this.skeleton) for (const [m, k] of this.soaks) {
      // a burned face has its own picture, so the fire stops changing the head once that's on
      k.burn.value = m === this.headMesh ? (this.burnT > 3 ? 0 : this.burnT / 6.5) : Math.min(1, this.burnT / 6.5);
      k.glow.value = Math.max(0, Math.min(1, this.fireT));
    }
    for (const k of this.soaks.values()) k.update(this.time);
    if (this.hairMesh) for (const w of this.wounds) for (const d of [w.decal, w.stain]) if (d?.userData.hair) d.userData.hair.visible = this.hairMesh.visible;
  }

  dispose() {
    this.scene.remove(this.group); this.gone = true; this.fx?.shown?.drop(this);
    for (const p of this.all) p.gone = true;
    this.p.head.gone = true;
    this.world.removeBody(this);
    this.vit.dispose(); if (this.fleshes) for (const k of this.fleshes.values()) k.dispose();
    for (const k of this.peels) k.dispose();
    for (const gt of this.guts) gt.dispose();
    this.face?.dispose();   // [gore2]
    this.headOpen?.dispose(); if (this.neckMesh && this.neckMesh.material !== burnBoneMat) this.neckMesh.material.dispose(); this.noseMat?.dispose();   // [mem] a hole in the head: its flaps and its layers
    for (const g of this.own ?? []) g.dispose();
    for (const b of this.bones) b.kerf?.view?.dispose();
    for (const w of this.wounds) this._dropWound(w);
    for (const k of this.soaks.values()) k.dispose();
    for (const b of this.bones) b.mesh?.material.dispose();
    this.headMesh.material.dispose(); this.torsoMesh.material.dispose();
    for (const q of this.pieces ?? []) { q.mesh.geometry.dispose(); q.mesh.material.dispose(); }
    for (const rt of this.capRTs ?? []) rt.dispose();
    for (const mt of this.ownMats ?? []) mt.dispose();
    this.hairMesh?.material.dispose();
  }
}
