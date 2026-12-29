// The loading screen. index.html has already asked for the headset (on your tap);
// this puts you in VR straight away, in a dark room with the logo, a progress bar
// and tips, and keeps drawing it while the game loads (main.js hands back a frame
// between each big step). Flatscreen gets the same thing on the page.
import * as THREE from '../vendor/three.module.js';

const B = window.__boot ?? (window.__boot = { mode: 'flat' });
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false });   // [v72] (nothing here uses a stencil, and the headset was copying one out every frame)
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
// [v72] the right eye blinked on the Quest: its blurred edges (foveation, which three.js turns right up) are a known cause of that, so they're off
renderer.xr.setFoveation(0);
renderer.setSize(innerWidth, innerHeight, false);
B.renderer = renderer;

const TIPS = [
  'A katana swung hard enough goes clean through. Any angle.',
  'Pull the chainsaw’s cord with your other hand to start it.',
  'The hand saw cuts bodies and heads too. Keep sawing.',
  'Point the TV remote at the TV and pull the trigger.',
  'Grip a wound’s edge and pull to peel the skin back.',
  'Wrench a held limb and it snaps. Wrench again and it rips.',
  'Everything on the shelves can be picked up and thrown.',
  'Turn on Ambient Following in Settings for a live score.',
];

// ---- the room: black, a little fog, one plate in front of you
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
const cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100);
cam.position.set(0, 1.6, 0);
const plateC = document.createElement('canvas'); plateC.width = 1536; plateC.height = 864;
const plateT = new THREE.CanvasTexture(plateC); plateT.colorSpace = THREE.SRGBColorSpace;
const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: plateT, transparent: true, toneMapped: false }));
plate.position.set(0, 1.6, B.mode === 'vr' ? -2.6 : -1.45); scene.add(plate);   // (on a monitor it can sit closer)
let logo = null, k = 0, what = 'Loading', tip = Math.floor(Math.random() * TIPS.length), tipT = 0;
import('./logos.js?v=66').then(L => { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; L.drawGoreLab(c, { layer: 'all' }); logo = c; draw(); }).catch(() => {});
// The Quest store app skips the start page, so the content warning lives here instead
const WARN = [
  'This game contains extreme graphic violence, dismemberment, mutilation, blood and gore, and realistic depictions of injury, including accidental self-injury with power tools.',
  'It is intended for mature audiences only. Player discretion is advised.',
  'If at any point it becomes too much, take off the headset and stop playing.',
];
function wrap(g, text, x, y, maxW, lh) {
  let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; } else line = t; }
  if (line) { g.fillText(line, x, y); y += lh; }
  return y;
}
function drawWarning(g, W, H) {
  if (logo) g.drawImage(logo, (W - 560) / 2, 0, 560, 280);
  else { g.fillStyle = '#b3120c'; g.font = '900 96px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('GORE LAB', W / 2, 180); }
  g.textAlign = 'center';
  g.fillStyle = '#e0261c'; g.font = '900 46px Roboto, Arial, sans-serif'; g.fillText('CONTENT WARNING', W / 2, 320);
  let y = 378;
  g.fillStyle = '#ece6de'; g.font = '500 32px Roboto, Arial, sans-serif'; y = wrap(g, WARN[0], W / 2, y, 1300, 42) + 10;
  g.font = '700 32px Roboto, Arial, sans-serif'; y = wrap(g, WARN[1], W / 2, y, 1300, 42) + 10;
  g.fillStyle = '#9a938b'; g.font = '400 28px Roboto, Arial, sans-serif'; wrap(g, WARN[2], W / 2, y, 1300, 38);
  g.fillStyle = '#d9d2c8'; g.font = '700 34px Roboto, Arial, sans-serif'; g.fillText(what.toUpperCase(), W / 2, 760);
  g.fillStyle = '#1a1a1c'; g.fillRect(268, 784, 1000, 16);
  g.fillStyle = '#a0110b'; g.fillRect(268, 784, 1000 * Math.min(1, k), 16);
}
function draw() {
  const g = plateC.getContext('2d'), W = plateC.width, H = plateC.height;
  g.clearRect(0, 0, W, H);
  if (B.app) { drawWarning(g, W, H); plateT.needsUpdate = true; return; }
  if (logo) g.drawImage(logo, (W - 1024) / 2, 20);
  else { g.fillStyle = '#b3120c'; g.font = '900 140px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('GORE LAB', W / 2, 300); }
  g.fillStyle = '#1a1a1c'; g.fillRect(268, 600, 1000, 18);
  g.fillStyle = '#a0110b'; g.fillRect(268, 600, 1000 * Math.min(1, k), 18);
  g.fillStyle = '#d9d2c8'; g.font = '700 40px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.fillText(what.toUpperCase(), W / 2, 580);
  g.fillStyle = '#8f8880'; g.font = '500 38px Roboto, Arial, sans-serif'; g.fillText(TIPS[tip % TIPS.length], W / 2, 700);
  plateT.needsUpdate = true;
}
draw();

// ---- keep drawing it; main.js waits a frame between its steps so you're never left in the dark
let placed = false, last = performance.now();
const waiting = [];
const loop = () => {
  const now = performance.now(), dt = (now - last) / 1000; last = now;
  if ((tipT += dt) > 5) { tipT = 0; tip++; draw(); }
  // put the plate in front of wherever you're facing once the headset says where that is
  if (renderer.xr.isPresenting && !placed) {
    const xc = renderer.xr.getCamera(), p = new THREE.Vector3().setFromMatrixPosition(xc.matrixWorld);
    if (p.lengthSq() > 1e-6) {
      const d = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(xc.matrixWorld)); d.y = 0; d.normalize();
      plate.position.copy(p).addScaledVector(d, 2.6); plate.position.y = Math.max(1.2, p.y - 0.05); plate.lookAt(p.x, plate.position.y, p.z); placed = true;
    }
  }
  try { B.warm?.(); renderer.render(scene, cam); } catch (e) { console.error(e); }   // [gore2] (warm: things drawn once behind the loading screen, so they're ready later)
  while (waiting.length) waiting.shift()();
};
renderer.setAnimationLoop(loop);
// main.js calls this between its big steps: show progress, let one frame draw, carry on
B.step = (amount, label) => { k = amount; what = label; draw(); return new Promise(res => { waiting.push(res); setTimeout(res, 120); }); };

// ---- into VR (the session was asked for on the tap), then load the game
(async () => {
  if (B.mode === 'vr') {
    // make the controllers before VR starts, so three.js hooks up the real ones as they arrive;
    // the game reads which is which from here (it loads after they've already connected)
    B.connected = [null, null];
    for (const i of [0, 1]) { const c = renderer.xr.getController(i); c.addEventListener('connected', e => { B.connected[i] = e.data; }); c.addEventListener('disconnected', () => { B.connected[i] = null; }); }
    try {
      await B.sessionP;
      const ss = B.session;
      if (ss) {
        // three.js only hears about controllers that arrive AFTER it takes the session; on the
        // Quest they're already there by now (three.js took a while to download), so catch its
        // listener and hand it the ones that are already connected
        let onSources = null;
        const add = ss.addEventListener.bind(ss);
        ss.addEventListener = (type, fn, o) => { if (type === 'inputsourceschange') onSources = fn; return add(type, fn, o); };
        // [v72] SAFE PICTURE (Settings): the headset makes the picture's own buffer the older, plainer way instead of three.js managing it
        let safe = false; try { safe = localStorage.getItem('goreLabSafeVR') === '1'; } catch { /* private */ }
        if (safe) { const rs = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(ss), 'renderState'); try { Object.defineProperty(ss, 'renderState', { configurable: true, get() { const r = rs?.get ? rs.get.call(ss) : null; return { baseLayer: r?.baseLayer, depthNear: r?.depthNear, depthFar: r?.depthFar, layers: undefined }; } }); B.safe = true; } catch { /* as normal */ } }
        await renderer.xr.setSession(ss);
        ss.addEventListener = add;
        if (onSources && ss.inputSources?.length) onSources({ type: 'inputsourceschange', session: ss, added: [...ss.inputSources], removed: [] });
      }
    } catch (e) { B.err = e; }
    if (!renderer.xr.isPresenting) { B.mode = 'flat'; document.getElementById('vrNote').textContent = 'Could not start VR' + (B.err ? ': ' + B.err.message : '') + '. Loading on the flatscreen.'; }
  }
  document.getElementById('screen').hidden = true;
  await B.step(0.02, 'Loading the game');
  try { await import('./main.js?v=72'); }
  catch (e) { console.error(e); what = 'Something went wrong loading. Reload the page.'; draw(); }
})();
addEventListener('resize', () => { if (!renderer.xr.isPresenting) { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } });
