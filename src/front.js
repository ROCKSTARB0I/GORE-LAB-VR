// The front end: the boot intro, the main menu, the wall of maps and the loading
// screen. It's its own little 3D stage, drawn instead of the game while it's up, so
// the same thing works in a headset (you're standing in it) and on a flat screen.
import * as THREE from '../vendor/three.module.js';

const V3 = THREE.Vector3;
let LOGO = null;   // the artwork (logos.js), when it's there
const logosReady = import('./logos.js?v=66').then(m => { LOGO = m; }).catch(() => {});

// ---------------------------------------------------------------- drawing
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c, c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.canvas = c;
  return t;
}
const FONT = (px, w = 900) => `${w} ${px}px Roboto, "Helvetica Neue", Arial, sans-serif`;
// stand-ins until the real artwork is in
function plainLogo(c, g, big, small, col) {
  g.clearRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = col; g.font = FONT(c.height * 0.3); g.fillText(big, c.width / 2, c.height * 0.45);
  if (small) { g.fillStyle = '#d8d2c8'; g.font = FONT(c.height * 0.09, 700); g.fillText(small, c.width / 2, c.height * 0.72); }
}
function plainButton(c, g, label, state) {
  const w = c.width, h = c.height, hot = state === 'hover' || state === 'press';
  g.clearRect(0, 0, w, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, hot ? '#5a0d0d' : '#24262a'); grad.addColorStop(1, hot ? '#2a0404' : '#121315');
  g.fillStyle = grad; g.beginPath(); g.moveTo(h * 0.3, 6); g.lineTo(w - 6, 6); g.lineTo(w - h * 0.3, h - 6); g.lineTo(6, h - 6); g.closePath(); g.fill();
  g.lineWidth = 6; g.strokeStyle = hot ? '#ff2a1a' : '#5d6168'; g.stroke();
  g.fillStyle = state === 'disabled' ? '#6b6e74' : hot ? '#fff1ea' : '#e7e3dc'; g.font = FONT(h * 0.42); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, w / 2, h * 0.53);
}
function plainCard(c, g, title, img, state) {
  const w = c.width, h = c.height, hot = state === 'hover' || state === 'press';
  g.fillStyle = '#0d0e10'; g.fillRect(0, 0, w, h);
  if (img) g.drawImage(img, 8, 8, w - 16, h * 0.8 - 8);
  else { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a2c30'); gr.addColorStop(1, '#141517'); g.fillStyle = gr; g.fillRect(8, 8, w - 16, h * 0.8 - 8); }
  g.fillStyle = hot ? '#7a0c0c' : '#1b1c1f'; g.fillRect(0, h * 0.8, w, h * 0.2);
  g.lineWidth = hot ? 12 : 4; g.strokeStyle = hot ? '#ff2a1a' : '#45484e'; g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = '#f1ece4'; g.font = FONT(h * 0.1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title.toUpperCase(), w / 2, h * 0.9);
}
const art = {
  ruff: (c, g) => LOGO?.drawRuffDogs ? LOGO.drawRuffDogs(c) : plainLogo(c, g, 'RUFF DOGS', 'S T U D I O S', '#d8a15a'),
  // the second hit: the studio presents...
  presents: (c, g) => {
    g.clearRect(0, 0, c.width, c.height);
    if (LOGO?.drawText) { const ctx = c.getContext('2d'); ctx.save(); LOGO.drawText(ctx, 'PRESENTS', c.width / 2, c.height * 0.56, c.height * 0.16, { align: 'center', track: 0.22, fill: '#e8e0d4' }); ctx.restore(); }
    else plainLogo(c, g, 'PRESENTS', '', '#e8e0d4');
  },
  gore: (c, g, layer) => LOGO?.drawGoreLab ? LOGO.drawGoreLab(c, { layer }) : layer === 'letters' || layer === 'all' ? plainLogo(c, g, 'GORE LAB', '', '#b3120c') : g.clearRect(0, 0, c.width, c.height),
  button: (c, g, label, state) => LOGO?.drawButton ? LOGO.drawButton(c, label, state) : plainButton(c, g, label, state),
  card: (c, g, title, img, state) => LOGO?.drawCard ? LOGO.drawCard(c, title, img, state) : plainCard(c, g, title, img, state),
};
const unlit = (map, opts = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...opts });

// ---------------------------------------------------------------- tips
export const TIPS = [
  'A katana swung hard enough goes clean through. Any angle, any part.',
  'Hold a running chainsaw in them and it eats its way through.',
  'The hand saw works on bodies and heads too. Keep sawing.',
  'Pull the chainsaw\'s cord with your other hand to start it.',
  'Throat slitting is knife only: lay the blade on the neck and draw it across.',
  'Grip an organ through a hole and pull. Pull the trigger to crush it.',
  'Wrench a held limb or neck and it snaps. Do it again and it rips.',
  'Grip a wound\'s edge and pull to peel the skin back.',
  'Hammers dent skulls, then burst them. The claw goes in.',
  'Saw accidents happen. Grip your cut arm to slow the bleeding.',
  'Pull a grenade\'s pin with your other hand (desktop: P), then throw it. Then get away from it.',
  'Shoot the barrels. Or put a dummy on one first.',
  'Too tall or too short? Change your height in Settings.',
  'Cut pieces can be cut again.',
  'Everything on the shelves can be picked up and thrown.',
];

// ---------------------------------------------------------------- the stage
export class Front {
  // o: { renderer, camera, rig, maps: () => [{ key, name, blurb, thumb }], onPlay(key), onSettings(), onShop(), onMultiplayer(), onHelp(), sound: { tick, hit } }
  constructor(o) {
    Object.assign(this, o);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.FogExp2(0x050304, 0.08);
    this.anchor = new THREE.Group(); this.scene.add(this.anchor);
    this.active = false; this.mode = ''; this.t = 0; this.clock = null;
    this.hits = []; this.hover = null; this.page = 0;
    this.ray = new THREE.Raycaster();
    // pointers: a laser and a dot for each hand (VR), nothing on a flat screen (the mouse is the pointer)
    this.lasers = [0, 1].map(() => {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), unlit(null, { color: 0xff3020, opacity: 0.6 }));
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), unlit(null, { color: 0xff5040 }));
      l.visible = dot.visible = false; this.scene.add(l, dot);
      return { l, dot };
    });
    // a black shell round your head for fades
    this.fade = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 1, side: THREE.BackSide, depthTest: false, depthWrite: false }));
    this.fade.renderOrder = 999; this.scene.add(this.fade);
    this.fadeTo = 1; this.fadeNow = 1;
    this._lights();
  }

  // ---- the room the menu stands in: a black void, a swinging bulb, drips
  _lights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0x5a4a48, 0x0a0606, 0.35); s.add(this.hemi);
    this.bulb = new THREE.PointLight(0xffc89a, 0, 14, 1.6); s.add(this.bulb);
    this.redLight = new THREE.PointLight(0xff2010, 0, 16, 1.4); s.add(this.redLight);
    this.room = new THREE.Group(); this.anchor.add(this.room); this.room.visible = false;
    // wet concrete floor with a pool of light under the bulb
    const floorTex = canvasTex(512, 512, (c, g) => {
      g.fillStyle = '#141212'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) { const v = Math.random() * 30 | 0; g.fillStyle = `rgba(${v + 30},${v + 26},${v + 24},0.35)`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
      for (let i = 0; i < 14; i++) { const x = Math.random() * 512, y = Math.random() * 512, r = 10 + Math.random() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(70,4,4,0.85)'); gr.addColorStop(1, 'rgba(40,2,2,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.1, color: 0x8a8080 }));
    floor.rotation.x = -Math.PI / 2; this.room.add(floor);
    // the bulb on its flex, and a few hooks on chains in the dark
    this.flex = new THREE.Group(); this.flex.position.set(-1.9, 4.2, -3.0); this.room.add(this.flex);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.6, 6).translate(0, -0.8, 0), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }));
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2b8, toneMapped: false }));
    glass.position.y = -1.66; this.flex.add(cord, glass); this.glass = glass;
    const steel = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.4, metalness: 0.9 });
    this.hooks = [];
    for (const [x, z, len] of [[-3.1, -5.5, 2.4], [-1.7, -7, 2.0], [2.2, -6.2, 2.6], [3.6, -4.6, 1.8], [0.8, -8.5, 2.2]]) {
      const g = new THREE.Group(); g.position.set(x, 4.6, z);
      for (let i = 0; i < len / 0.06; i++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 10), steel); link.position.y = -i * 0.06 - 0.03; link.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(link); }
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.013, 8, 20, Math.PI * 1.4), steel); hook.position.y = -len - 0.09; hook.rotation.z = Math.PI * 0.8; g.add(hook);
      this.room.add(g); this.hooks.push(g);
    }
    // dust in the light, and blood dripping from above
    const N = 260, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 8; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = -1 - Math.random() * 8; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xcab9a8, size: 0.012, transparent: true, opacity: 0.55, depthWrite: false }));
    this.room.add(this.dust);
    this.drips = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6).scale(1, 2.2, 1), new THREE.MeshStandardMaterial({ color: 0x5a0000, roughness: 0.15, metalness: 0.1 }));
      m.userData = { x: [-3.1, 2.2, 0.8, -1.7, 3.6, 2.2][i], z: [-5.5, -6.2, -8.5, -7, -4.6, -6.2][i], y: 2.5, v: 0, wait: Math.random() * 3 };
      this.room.add(m); return m;
    });
  }

  // Put the stage in front of wherever you're looking now (only turning, never tilting).
  _recentre() {
    this.camera.updateMatrixWorld(true);
    const p = new V3().setFromMatrixPosition(this.camera.matrixWorld), d = new V3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
    this.anchor.position.set(p.x, this.rig.position.y, p.z);
    this.anchor.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
    this.eye = p.y - this.rig.position.y;
  }
  _clear() {
    for (const o of this.stage ?? []) if (o.userData.keep) { o.removeFromParent(); o.userData.dispose?.(); }
    this.stage = (this.stage ?? []).filter(o => !o.userData.keep);
    for (const o of this.stage) { o.removeFromParent(); o.traverse?.(m => { m.geometry?.dispose(); if (m.material) { m.material.map?.dispose(); m.material.dispose(); } }); }
    this.stage = []; this.hits = []; this.hover = null; this.news = null; this.screen = (this.screen ?? 0) + 1;
  }
  _add(o) { this.anchor.add(o); this.stage.push(o); return o; }
  // a flat picture, w metres wide, at (x, y, z) in the stage
  _plate(tex, w, h, x, y, z, opts) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), unlit(tex, opts)); m.position.set(x, y, z); return this._add(m); }
  _button(label, w, x, y, z, act, disabled = false) {
    const tex = canvasTex(1024, 192, (c, g) => art.button(c, g, label, disabled ? 'disabled' : 'idle'));
    const m = this._plate(tex, w, w * 192 / 1024, x, y, z);
    m.userData = { label, act, disabled, tex, redraw: st => { art.button(tex.userData.canvas, tex.userData.canvas.getContext('2d'), label, disabled ? 'disabled' : st); tex.needsUpdate = true; } };
    if (!disabled) this.hits.push(m);
    return m;
  }

  // a small square key (arrows, letters)
  _key(label, w, x, y, z, act) {
    const tex = canvasTex(256, 192, (c, g) => art.button(c, g, label, 'idle'));
    const m = this._plate(tex, w, w * 0.75, x, y, z);
    m.userData = { label, act, redraw: st => { art.button(tex.userData.canvas, tex.userData.canvas.getContext('2d'), label, st); tex.needsUpdate = true; } };
    this.hits.push(m);
    return m;
  }
  // ---- 1: the intro
  async intro() {
    await logosReady;
    this.centred = false;
    this.active = true; this.mode = 'intro'; this._clear(); this._recentre(); this.room.visible = false;
    this.scene.fog.density = 0.02;
    const e = this.eye ?? 1.6;
    const ruff = canvasTex(2048, 1024, (c, g) => art.ruff(c, g));
    const presents = canvasTex(2048, 1024, (c, g) => art.presents(c, g));
    const back = canvasTex(2048, 1024, (c, g) => art.gore(c, g, 'back')), letters = canvasTex(2048, 1024, (c, g) => art.gore(c, g, 'letters')), drips = canvasTex(2048, 1024, (c, g) => art.gore(c, g, 'drips'));
    this.parts = {
      ruff: this._plate(ruff, 4.4, 2.2, 0, e, -5, { opacity: 0 }),
      claude: this._plate(presents, 3.0, 1.5, 0, e, -5, { opacity: 0 }),
      back: this._plate(back, 6.4, 3.2, 0, e + 0.1, -5.6, { opacity: 0 }),
      letters: this._plate(letters, 5.6, 2.8, 0, e + 0.1, -5, { opacity: 0 }),
      drips: this._plate(drips, 5.6, 2.8, 0, e + 0.1, -4.99, { opacity: 0 }),
      flash: this._plate(canvasTex(512, 256, (c, g) => { const gr = g.createRadialGradient(256, 128, 0, 256, 128, 256); gr.addColorStop(0, 'rgba(255,240,220,1)'); gr.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256); }), 9, 4.5, 0, e, -5.2, { opacity: 0, blending: THREE.AdditiveBlending }),
    };
    const music = await this.music.intro().catch(() => null);
    this.clock = music ? { audio: true, t0: music.t0, wall0: performance.now() / 1000 } : { audio: false, t0: performance.now() / 1000 };
    this.cues = music?.cues ?? [4.8, 9.6, 14.4]; this.menuAt = music?.menuAt ?? 19.2;
    this.fadeTo = 0; this.fadeNow = 0;
  }
  _introTime() {
    // [v70] the Quest app starts with no tap, so the sound can stay paused and its clock never moves:
    // if it hasn't moved after a second and a half of real time, run the intro on the real clock instead
    if (this.clock.audio && performance.now() / 1000 - this.clock.wall0 > 1.5 && this.music.now() - this.clock.t0 < 0.05) this.clock = { audio: false, t0: this.clock.wall0 + 0.12 };
    return this.clock.audio ? this.music.now() - this.clock.t0 : performance.now() / 1000 - this.clock.t0;
  }
  _updateIntro() {
    if (!this.parts || !this.clock) return;
    const t = this._introTime(), [c1, c2, c3] = this.cues, P = this.parts;
    if (!this.centred && t > 0.25) { this.centred = true; this._recentre(); }
    // each logo snaps in on its hit, holds, and goes
    const life = (t0, t1, out) => t < t0 ? 0 : t < t1 ? Math.min(1, (t - t0) / 0.06) : Math.max(0, 1 - (t - t1) / out);
    const r = life(c1, c1 + 3.4, 0.7), c = life(c2, c2 + 3.4, 0.7), g = life(c3, 999, 1);
    P.ruff.material.opacity = r; P.ruff.scale.setScalar(1 + Math.max(0, t - c1) * 0.012);
    P.claude.material.opacity = c; P.claude.scale.setScalar(1 + Math.max(0, t - c2) * 0.012);
    P.back.material.opacity = g * 0.9; P.letters.material.opacity = g; P.drips.material.opacity = g;
    const k = Math.max(0, t - c3);
    P.letters.scale.setScalar(1.06 - 0.06 * Math.min(1, k / 1.2)); P.back.scale.setScalar(1.12 - 0.08 * Math.min(1, k / 2));
    const drip = Math.min(1, k / 4.5);
    if (LOGO?.drawGoreLab && Math.abs(drip - (this.dripAt ?? -1)) > 0.02 && g > 0) { this.dripAt = drip; const tc = P.drips.material.map.userData.canvas; LOGO.drawGoreLab(tc, { layer: 'drips', drip }); P.drips.material.map.needsUpdate = true; }
    // a hot flash on every hit
    const fl = [c1, c2, c3].reduce((a, h) => Math.max(a, t >= h && t < h + 0.5 ? 1 - (t - h) / 0.5 : 0), 0);
    P.flash.material.opacity = fl * 0.55;
    this.redLight.intensity = g * (3 + Math.sin(t * 3) * 0.5); this.redLight.position.set(0, (this.eye ?? 1.6), -3.5).applyMatrix4(this.anchor.matrixWorld);
    if (t >= this.menuAt) this.menu(true);
  }
  skip() { if (this.mode === 'intro' && this.clock && this._introTime() > 0.6) { this.music.menuTheme(); this.menu(); } }

  // ---- 2: the main menu
  menu(fromIntro = false) {
    this.active = true; this.mode = 'menu'; this._clear(); this.parts = null;
    if (!fromIntro) this._recentre();
    this.room.visible = true; this.scene.fog.density = 0.075;
    const e = this.eye ?? 1.6, z = -2.3;
    const letters = canvasTex(2048, 1024, (c, g) => art.gore(c, g, 'all'));
    this.logo = this._plate(letters, 2.6, 1.3, 0, e + 0.86, z - 0.7);
    // the warning stays, small and red, under the logo
    const warn = canvasTex(1024, 160, (c, g) => { g.fillStyle = 'rgba(8,8,8,0.85)'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#b3120c'; g.fillRect(0, 0, 1024, 6); g.fillStyle = '#e8e2da'; g.font = FONT(34, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C O N T E N T   W A R N I N G', 512, 44); g.fillStyle = '#bdb6ad'; g.font = FONT(27, 500); g.fillText('Extreme graphic violence, dismemberment, blood and gore, and', 512, 92); g.fillText('realistic injury, including accidental self-injury. Mature audiences only.', 512, 128); });
    this._plate(warn, 1.0, 0.156, 0, e - 0.98, z + 0.2);
    // first time here: nothing but the tutorial (tutorial.js sets firstTime / onTutorial)
    if (this.firstTime?.() && this.onTutorial) {
      this._button('START TUTORIAL', 1.25, 0, e - 0.12, z, () => this.onTutorial());
      this.fadeTo = 0;
      return;
    }
    const items = [...(this.onStory ? [['STORY', () => this.onStory()]] : []), ['PLAY', () => this.maps()], ...(this.onBrawl ? [['STREET BRAWL', () => this.onBrawl()]] : []), ...(this.onJobs ? [['CONTRACTS', () => this.onJobs()]] : []), ...(this.onBosses ? [['BOSS FIGHTS', () => this.onBosses()]] : []), ['MULTIPLAYER', () => this.onMultiplayer?.()], ...(this.onTutorial ? [['TUTORIAL', () => this.onTutorial()]] : []), ['SHOP', () => this.onShop?.()], ['SETTINGS', () => this.onSettings?.()], ['HOW TO PLAY', () => this.onHelp?.()]];
    const many = items.length > 6, gap = items.length > 9 ? 0.103 : items.length > 8 ? 0.114 : items.length > 7 ? 0.128 : many ? 0.145 : items.length > 5 ? 0.17 : 0.2;   // (seven: a little smaller and closer, so the tagline and the warning stay clear)
    items.forEach(([label, act], i) => { const b = this._button(label, many ? 0.8 : 0.95, 0, e + 0.06 - i * gap, z, act); if (items.length > 9) b.scale.y = 0.86; });
    this.fadeTo = 0;
  }

  // ---- 3: the wall of maps
  maps() {
    this.mode = 'maps'; this._clear();
    const list = this.mapsList(), e = this.eye ?? 1.6, cols = 4, rows = 3, per = cols * rows, pages = Math.max(1, Math.ceil(list.length / per));
    this.page = Math.min(this.page, pages - 1);
    const W = 0.62, H = W * 0.75, gap = 0.08, R = 2.6;
    list.slice(this.page * per, this.page * per + per).forEach((m, i) => {
      const cx = i % cols, cy = Math.floor(i / cols);
      // the wall curves round you a little, so the far cards still face you
      const a = (cx - (cols - 1) / 2) * (W + gap) / R;
      const tex = canvasTex(768, 576, (c, g) => art.card(c, g, m.name, null, 'idle'));
      const card = this._plate(tex, W, H, Math.sin(a) * R, e + 0.5 - cy * (H + gap), -Math.cos(a) * R + 0.2);
      card.rotation.y = -a;
      const draw = st => { art.card(tex.userData.canvas, tex.userData.canvas.getContext('2d'), m.name, m.img ?? null, st); tex.needsUpdate = true; };
      card.userData = { label: m.name, act: () => this.load(m), redraw: draw };
      this.hits.push(card);
      if (m.thumb && !m.img) { const im = new Image(); im.onload = () => { m.img = im; draw(this.hover === card ? 'hover' : 'idle'); }; im.src = m.thumb; }
      else if (m.img) draw('idle');
    });
    const title = canvasTex(1024, 128, (c, g) => { g.fillStyle = '#e9e2d8'; g.font = FONT(84); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PICK A MAP', 512, 64); });
    this._plate(title, 1.2, 0.15, 0, e + 0.98, -2.45);
    this._button('BACK', 0.55, -0.62, e - 1.05, -2.2, () => this.menu());
    if (pages > 1) {
      this._button('◀', 0.3, 0.05, e - 1.05, -2.2, () => { this.page = (this.page + pages - 1) % pages; this.maps(); });
      this._button('▶', 0.3, 0.42, e - 1.05, -2.2, () => { this.page = (this.page + 1) % pages; this.maps(); });
    }
  }

  // ---- a map with its own warning asks first (the deer hunt): go in, go in without the skinning, or back
  warn(m, w) {
    this.mode = 'text'; this._clear(); this.room.visible = true; this.fadeTo = 0;
    const e = this.eye ?? 1.6, z = -2.2;
    const t = canvasTex(1536, 620, (c, g) => {
      g.fillStyle = 'rgba(10,9,10,0.92)'; g.fillRect(0, 0, 1536, 620); g.strokeStyle = '#b3120c'; g.lineWidth = 8; g.strokeRect(4, 4, 1528, 612);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ff3b2a'; g.font = FONT(96); g.fillText(w.title, 768, 110);
      g.fillStyle = '#ece6dd'; g.font = FONT(50, 600); w.lines.forEach((ln, k) => g.fillText(ln, 768, 250 + k * 78));
    });
    this._plate(t, 1.8, 0.727, 0, e + 0.2, z);
    w.options.forEach(([label, act], i) => this._button(label, 1.05, 0, e - 0.34 - i * 0.21, z + 0.05, () => { act(); m.warned = true; this.load(m); }));
    this._button('BACK', 0.55, 0, e - 0.34 - w.options.length * 0.21, z + 0.05, () => this.maps());
  }

  // ---- 4: loading, with tips, then into the game
  load(m) {
    const w = !m.warned && this.warningFor?.(m.key); if (w) { this.warn(m, w); return; }
    m.warned = false;   // (asked every time you go in)
    this.mode = 'loading'; this._clear(); this.room.visible = false; this.scene.fog.density = 0.02;
    const e = this.eye ?? 1.6;
    const pic = canvasTex(1024, 576, (c, g) => { g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, 1024, 576); if (m.img) { g.globalAlpha = 0.9; g.drawImage(m.img, 0, 0, 1024, 576); g.globalAlpha = 1; } const gr = g.createLinearGradient(0, 300, 0, 576); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.95)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 576); g.fillStyle = '#f3ede4'; g.font = FONT(96); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(m.name.toUpperCase(), 48, 520); });
    this._plate(pic, 2.4, 1.35, 0, e + 0.25, -2.6);
    this.tipTex = canvasTex(1536, 192, () => {}); this._plate(this.tipTex, 2.2, 0.275, 0, e - 0.72, -2.5);
    this.barTex = canvasTex(1024, 32, () => {}); this._plate(this.barTex, 2.2, 0.06, 0, e - 0.95, -2.5);
    this.tipAt = -1; this.loadT = 0; this.loadMap = m; this.built = false; this.loadMin = 3.2;
  }
  _drawTip() {
    const i = Math.floor(this.loadT / 4.5), c = this.tipTex.userData.canvas, g = c.getContext('2d');
    if (i !== this.tipAt) {
      this.tipAt = i; this.tipN = (this.tipN ?? Math.floor(Math.random() * TIPS.length)) + (i ? 1 : 0);
      g.clearRect(0, 0, c.width, c.height);
      if (LOGO?.drawTip) LOGO.drawTip(c, TIPS[this.tipN % TIPS.length]);
      else {
        g.fillStyle = '#ff3b2a'; g.font = FONT(44); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TIP', c.width / 2, 30);
        g.fillStyle = '#e8e2d9'; g.font = FONT(50, 700);
        const words = TIPS[this.tipN % TIPS.length].split(' '), lines = [''];
        for (const w of words) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (g.measureText(t).width > c.width - 80 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
        lines.slice(0, 2).forEach((ln, k) => g.fillText(ln, c.width / 2, lines.length > 1 ? 92 + k * 58 : 118));
      }
      this.tipTex.needsUpdate = true;
    }
    const b = this.barTex.userData.canvas, bg = b.getContext('2d'), k = Math.min(1, this.loadT / this.loadMin) * (this.built ? 1 : 0.85);
    bg.fillStyle = '#1a1a1c'; bg.fillRect(0, 0, 1024, 32); bg.fillStyle = '#a0110b'; bg.fillRect(0, 0, 1024 * k, 32); this.barTex.needsUpdate = true;
  }

  // ---- a list of rows (the same rows the in-game menu uses: { label(), act(dir), sel, locked() })
  list(title, rows, back = () => this.menu(), note = '', extra = null) {
    this.mode = 'list'; this._clear(); this.room.visible = true;
    const e = this.eye ?? 1.6, z = -2.2, live = rows.filter(Boolean), n = live.length;
    const step = Math.min(0.17, 1.9 / Math.max(1, n + 1)), w = 1.2, top = e + 0.08 + (n - 1) * step / 2;
    this._title(title, note, top + 0.28, z);
    live.forEach((r, i) => {
      const y = top - i * step, again = () => this.list(title, rows, back, note, extra);
      const b = this._button(r.label(), w, 0, y, z, () => { const id = this.screen; r.act(0); if (this.screen === id) again(); }, !!r.locked?.());
      b.scale.setScalar(step / 0.19 > 1 ? 1 : step / 0.19);
      if (r.sel) {
        this._key('◀', 0.13, -w / 2 - 0.1, y, z, () => { const id = this.screen; r.act(-1); if (this.screen === id) again(); });
        this._key('▶', 0.13, w / 2 + 0.1, y, z, () => { const id = this.screen; r.act(1); if (this.screen === id) again(); });
      }
    });
    this._button('BACK', 0.55, 0, top - n * step - 0.08, z, back);
    extra?.(this);
  }
  _title(text, note, y, z) {
    const t = canvasTex(1024, 192, (c, g) => { g.fillStyle = '#eee6dc'; g.font = FONT(96); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, note ? 66 : 96); if (note) { g.fillStyle = '#b9aea2'; g.font = FONT(40, 600); g.fillText(note, 512, 156); } });
    this._plate(t, 1.3, 0.244, 0, y, z - 0.05);
  }
  // something to look at beside a list (you, in the shop): turns slowly, lit from the front
  showPreview(obj) {
    const e = this.eye ?? 1.6, g = new THREE.Group();
    g.position.set(1.25, 0, -2.3); g.userData.keep = true; g.userData.spin = true;
    obj.position.y = Math.max(0, e - 1.62) * 0.5;
    const lamp = new THREE.PointLight(0xfff0e0, 6, 5, 1.5); lamp.position.set(0, 2.2, 1.4);
    const fill = new THREE.PointLight(0x9ab0ff, 1.5, 4, 1.5); fill.position.set(-1, 1.2, -1);
    g.add(obj, lamp, fill); g.userData.dispose = () => obj.userData.dispose?.(); g.userData.obj = obj;
    this.anchor.add(g); this.stage.push(g);
  }
  // ---- pages of text (how to play)
  text(pages, i = 0, back = () => this.menu()) {
    this.mode = 'text'; this._clear(); this.room.visible = true;
    const e = this.eye ?? 1.6, z = -2.2, [title, lines] = pages[i];
    const t = canvasTex(1536, 1024, (c, g) => {
      g.fillStyle = 'rgba(10,9,10,0.88)'; g.fillRect(0, 0, 1536, 1024); g.strokeStyle = '#7a1410'; g.lineWidth = 6; g.strokeRect(3, 3, 1530, 1018);
      g.fillStyle = '#ff3b2a'; g.font = FONT(84); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, 768, 90);
      g.fillStyle = '#ece6dd'; g.font = FONT(46, 600); const gap = Math.min(92, 820 / lines.length);
      lines.forEach((ln, k) => g.fillText(ln, 768, 200 + k * gap));
    });
    this._plate(t, 1.8, 1.2, 0, e + 0.12, z);
    this._button('◀', 0.24, -0.5, e - 0.62, z + 0.05, () => this.text(pages, (i + pages.length - 1) % pages.length, back));
    this._button((i + 1) + ' / ' + pages.length, 0.36, -0.12, e - 0.62, z + 0.05, () => {});
    this._button('▶', 0.24, 0.26, e - 0.62, z + 0.05, () => this.text(pages, (i + 1) % pages.length, back));
    this._button('BACK', 0.42, 0.7, e - 0.62, z + 0.05, back);
    if (this.onTutorial) this._button('PLAY THE TUTORIAL', 0.8, 0, e - 0.84, z + 0.05, () => this.onTutorial());
  }
  // ---- a keyboard you can point at (VR has no other way to type)
  keyboard(title, value, max, done, back = () => this.menu(), keys = 'QWERTYUIOP|ASDFGHJKL|ZXCVBNM') {
    this.mode = 'keys'; this._clear(); this.room.visible = true;
    const e = this.eye ?? 1.6, z = -2.0, rows = ('1234567890|' + keys).split('|');
    this.typing = { value, max, done, redraw: null };
    const shown = canvasTex(1024, 160, () => {});
    const draw = () => { const c = shown.userData.canvas, g = c.getContext('2d'); g.clearRect(0, 0, 1024, 160); g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#a0110b'; g.lineWidth = 6; g.strokeRect(3, 3, 1018, 154); g.fillStyle = '#f2ece4'; g.font = FONT(84); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.typing.value + (this.t % 1 < 0.5 ? '_' : ' '), 512, 84); shown.needsUpdate = true; };
    this.typing.redraw = draw; draw();
    this._title(title, '', e + 0.72, z);
    this._plate(shown, 1.2, 0.1875, 0, e + 0.42, z);
    const key = (k, x, y, w = 0.12) => {
      const tex = canvasTex(256, 192, (c, g) => art.button(c, g, k, 'idle'));
      const m = this._plate(tex, w, w * 0.75, x, y, z);
      m.userData = { label: k, act: () => this.type(k), redraw: st => { art.button(tex.userData.canvas, tex.userData.canvas.getContext('2d'), k, st); tex.needsUpdate = true; } };
      this.hits.push(m);
    };
    rows.forEach((r, j) => [...r].forEach((k, i) => key(k, (i - (r.length - 1) / 2) * 0.13, e + 0.22 - j * 0.105)));
    key('⌫', 0.7, e + 0.22 - 3 * 0.105, 0.16);
    this._button('DONE', 0.5, 0.3, e - 0.27, z, () => { const v = this.typing.value; this.typing = null; done(v); });
    this._button('BACK', 0.5, -0.3, e - 0.27, z, () => { this.typing = null; back(); });
  }
  type(k) {
    const T = this.typing;
    if (!T) return;
    if (k === '⌫' || k === 'Backspace') T.value = T.value.slice(0, -1);
    else if (k.length === 1 && T.value.length < T.max) T.value += k.toUpperCase();
    T.redraw();
  }
  // a line of news across the bottom (connecting, errors)
  say(text) {
    this.newsTex ??= canvasTex(1536, 96, () => {});
    const c = this.newsTex.userData.canvas, g = c.getContext('2d');
    g.clearRect(0, 0, 1536, 96); g.fillStyle = '#e8b04a'; g.font = FONT(52, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 768, 48); this.newsTex.needsUpdate = true;
    if (!this.news || !this.news.parent) this.news = this._plate(this.newsTex, 1.8, 0.1125, 0, (this.eye ?? 1.6) - 1.18, -2.1);
  }

  // ---- every frame. input: [{ o, d, down }] rays (world space), down = trigger/click went down this frame
  update(dt, input) {
    if (!this.active) return;
    input = (input || []).filter(Boolean);   // (a controller that isn't connected yet gives nothing)
    this.t += dt;
    this.fadeNow += (this.fadeTo - this.fadeNow) * Math.min(1, dt * 4);
    this.camera.getWorldPosition(this.fade.position);
    this.fade.material.opacity = this.fadeNow; this.fade.visible = this.fadeNow > 0.003;
    this.anchor.updateMatrixWorld(true);
    if (input.some(r => r.down)) { try { const a = window.__boot?.ac; if (a && a.state !== 'running') a.resume(); } catch { /* no sound yet */ } }   // [v70] a press is a tap: let the sound start
    if (this.mode === 'intro') { this._updateIntro(); if (input.some(r => r.down)) this.skip(); this._lasers(input, false); return; }
    // the room: the bulb swings, dust drifts, blood drips off the hooks
    if (this.room.visible) {
      const sw = Math.sin(this.t * 0.9) * 0.16 + Math.sin(this.t * 2.3) * 0.02;
      this.flex.rotation.set(sw * 0.4, 0, sw);
      this.glass.getWorldPosition(this.bulb.position);
      const flick = Math.random() < 0.012 ? 0.15 : 1;
      this.bulb.intensity = 9 * flick; this.glass.material.color.setScalar(flick);
      this.redLight.intensity = 2.2; this.redLight.position.set(0, 0.4, -1.5).applyMatrix4(this.anchor.matrixWorld);
      for (const hk of this.hooks) hk.rotation.z = Math.sin(this.t * 0.6 + hk.position.x) * 0.03;
      const p = this.dust.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.02; if (y > 4) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(this.t + i) * dt * 0.01); }
      p.needsUpdate = true;
      for (const d of this.drips) { const u = d.userData; if ((u.wait -= dt) > 0) { d.visible = false; continue; } d.visible = true; u.v += 9.8 * dt; u.y -= u.v * dt; if (u.y < 0) { u.y = 2.5; u.v = 0; u.wait = 1 + Math.random() * 3; } d.position.set(u.x, u.y, u.z); }
    }
    if (this.mode === 'loading') {
      this.loadT += dt; this._drawTip();
      if (!this.built && this.loadT > 0.4) { this.built = true; this.onPlay(this.loadMap.key); }
      if (this.built && this.loadT > this.loadMin) { this.fadeTo = 1; if (this.fadeNow > 0.97) { this.active = false; this.onEnter?.(); } }
      this._lasers(input, false);
      return;
    }
    for (const o of this.stage) if (o.userData.spin) { o.rotation.y += dt * 0.45; o.updateMatrixWorld(true); o.userData.obj.userData.tick?.(); }
    if (this.typing && Math.floor(this.t * 2) !== this.blink) { this.blink = Math.floor(this.t * 2); this.typing.redraw(); }
    this._lasers(input, true);
  }
  _lasers(input, interact) {
    let best = null;
    for (let i = input.length; i < this.lasers.length; i++) this.lasers[i].l.visible = this.lasers[i].dot.visible = false;
    input.forEach((r, i) => {
      const L = this.lasers[i];
      if (!r || !interact) { if (L) L.l.visible = L.dot.visible = false; return; }
      this.ray.set(r.o, r.d);
      const hit = this.ray.intersectObjects(this.hits, false)[0];
      if (L && r.vr) {
        L.l.visible = !!hit; L.l.position.copy(r.o); L.l.lookAt(tmp.copy(r.o).add(r.d)); L.l.scale.set(1, 1, hit ? hit.distance : 3);   // (the line only shows while it's on a button)
        L.dot.visible = !!hit; if (hit) L.dot.position.copy(hit.point);
      } else if (L) L.l.visible = L.dot.visible = false;
      if (hit) { best = hit.object; if (r.down) { this.sound?.hit?.(); this._press(hit.object); } }
    });
    if (best !== this.hover) {
      this.hover?.userData.redraw?.('idle');
      best?.userData.redraw?.('hover');
      if (best) this.sound?.tick?.();
      this.hover = best;
    }
  }
  _press(o) { o.userData.redraw?.('press'); setTimeout(() => o.userData.act?.(), 60); }
  close() { this.active = false; this._clear(); for (const L of this.lasers) L.l.visible = L.dot.visible = false; }
}
const tmp = new V3();
