// logos.js — Gore Lab VR boot-intro artwork and menu kit, drawn entirely in code.
//
// Exports (every function draws onto the canvas you pass and returns it; pass null to get a new canvas):
//   drawRuffDogs(canvas)                    2048x1024  studio ident (Björn badge + RUFF DOGS / STUDIOS)
//   drawClaude(canvas)                      2048x1024  "MADE WITH Claude" credit card
//   drawGoreLab(canvas, {layer, drip})      2048x1024  GORE LAB logo; layer 'back' | 'letters' | 'drips' | 'all'
//   drawButton(canvas, label, state)        1024x192   state 'idle' | 'hover' | 'press' | 'disabled'
//   drawPanel(canvas, title)                1600x1200  backing panel / frame
//   drawCard(canvas, title, image, state)   768x576    map card; image = any CanvasImageSource or null
//   drawTip(canvas, text)                   1600x224   loading-screen tip plate
//   drawText(ctx, text, x, y, cap, opts)    the custom stencil type used everywhere (A-Z 0-9 punctuation)
//   textWidth(text, cap, opts)
//
// The logos are designed on a 2048x1024 grid and scale uniformly (centred, "contain") to whatever canvas
// size you hand them. Buttons, panels, cards and tips lay themselves out for the canvas size given.
// A brand-new <canvas> (still at the browser default 300x150) is resized to the default size.
// Backgrounds are transparent. No fonts, images or third-party art: all lettering in the logos is
// vector paths (system fonts are used only for "Claude", "MADE WITH" and tip body text).

const SANS = "Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "'Tiempos Headline', Georgia, 'Noto Serif', 'Times New Roman', serif";

// ---------------------------------------------------------------- basics
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mk(w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}
function target(canvas, w, h) {
  if (!canvas) return mk(w, h);
  if (!canvas.width || !canvas.height || (canvas.width === 300 && canvas.height === 150)) { canvas.width = w; canvas.height = h; }
  return canvas;
}
function cx2d(c) { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.filter = 'none'; x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetX = 0; x.shadowOffsetY = 0; return x; }
// fit a design-space box (dw x dh) into canvas, returns {s, ox, oy}
function fit(canvas, dw, dh) { const s = Math.min(canvas.width / dw, canvas.height / dh); return { s, ox: (canvas.width - dw * s) / 2, oy: (canvas.height - dh * s) / 2 }; }
function tint(src, style) { const c = mk(src.width, src.height), x = cx2d(c); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = style; x.fillRect(0, 0, c.width, c.height); return c; }
// stamp a (tinted) mask at many offsets = morphological dilation by r px
function dilate(ctx, src, r, n = 24) {
  const rings = r > 6 ? [r, r * 0.7, r * 0.4] : [r, r * 0.5];
  for (const rr of rings) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ctx.drawImage(src, Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.drawImage(src, 0, 0);
}
// edge band of a mask facing direction (-dx,-dy): mask minus shifted mask
function edgeBand(mask, dx, dy, style) {
  const c = tint(mask, style), x = cx2d(c);
  x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, dx, dy); return c;
}
function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
function chamfer(x, y, w, h, tl, tr, br, bl) {
  const p = [];
  if (tl) p.push([x, y + tl], [x + tl, y]); else p.push([x, y]);
  if (tr) p.push([x + w - tr, y], [x + w, y + tr]); else p.push([x + w, y]);
  if (br) p.push([x + w, y + h - br], [x + w - br, y + h]); else p.push([x + w, y + h]);
  if (bl) p.push([x + bl, y + h], [x, y + h - bl]); else p.push([x, y + h]);
  return p;
}
function insetPoly(pts, d) { // inset a convex-ish CW polygon by d (offset edges, intersect neighbours)
  const n = pts.length, lines = [];
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n]; let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    lines.push([a[0] - nx * d * sg, a[1] - ny * d * sg, b[0] - a[0], b[1] - a[1]]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i + n - 1) % n], L2 = lines[i];
    const den = L1[2] * L2[3] - L1[3] * L2[2];
    if (Math.abs(den) < 1e-9) { out.push([L2[0], L2[1]]); continue; }
    const t = ((L2[0] - L1[0]) * L2[3] - (L2[1] - L1[1]) * L2[2]) / den;
    out.push([L1[0] + L1[2] * t, L1[1] + L1[3] * t]);
  }
  return out;
}

// ---------------------------------------------------------------- procedural textures (cached)
const _tex = {};
function valueNoise(size, seed, periods, amps) {
  const R = rng(seed), lat = periods.map(([px, py]) => { const a = new Float32Array(px * py); for (let i = 0; i < a.length; i++) a[i] = R(); return a; });
  const out = new Float32Array(size * size);
  const sm = t => t * t * (3 - 2 * t);
  for (let o = 0; o < periods.length; o++) {
    const [px, py] = periods[o], L = lat[o], A = amps[o];
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * py, y0 = Math.floor(fy), ty = sm(fy - y0), y1 = (y0 + 1) % py;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * px, x0 = Math.floor(fx), tx = sm(fx - x0), x1 = (x0 + 1) % px;
        const a = L[y0 * px + x0], b = L[y0 * px + x1], c = L[y1 * px + x0], d = L[y1 * px + x1];
        out[y * size + x] += A * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
    }
  }
  return out;
}
function texCanvas(key, size, fn) {
  if (_tex[key]) return _tex[key];
  const c = mk(size, size), x = c.getContext('2d'), img = x.createImageData(size, size);
  fn(img.data, size); x.putImageData(img, 0, 0); return (_tex[key] = c);
}
function brushedTex() { // horizontal brushed-metal streaks, tileable, grey around 128
  return texCanvas('brushed', 512, (d, S) => {
    const n = valueNoise(S, 11, [[3, 160], [6, 320], [12, 96]], [0.5, 0.35, 0.25]);
    for (let i = 0; i < S * S; i++) { const v = 128 + (n[i] - 0.55) * 150; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  });
}
function grungeTex() { // blotchy grime, tileable
  return texCanvas('grunge', 512, (d, S) => {
    const n = valueNoise(S, 29, [[4, 4], [8, 8], [16, 16], [40, 40]], [0.5, 0.28, 0.15, 0.1]);
    for (let i = 0; i < S * S; i++) { const v = Math.max(0, Math.min(255, 128 + (n[i] - 0.52) * 330)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  });
}
// blend a tiling texture into a canvas *only where it already has pixels* (blend modes alone leak into transparency)
function overlayTex(ctx, tex, alpha, op = 'overlay', scale = 1) {
  const W = ctx.canvas.width, H = ctx.canvas.height, t = mk(W, H), x = cx2d(t);
  const p = x.createPattern(tex, 'repeat');
  if (scale !== 1 && p.setTransform) p.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]));
  x.fillStyle = p; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(ctx.canvas, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op; ctx.drawImage(t, 0, 0); ctx.restore();
}

// ---------------------------------------------------------------- the stencil type system
// Glyphs are polygons on a 100-unit cap height grid: o = solid shapes, x = cut-outs (holes, clipped to the
// glyph box), a = shapes re-added after the cuts. Weight presets keep counters open at any weight.
const WEIGHTS = {
  heavy: { V: 32, B: 22, C: 15, c: 6, K: 24 },
  bold: { V: 25, B: 19, C: 12, c: 5, K: 25 },
  medium: { V: 19, B: 15, C: 9, c: 4, K: 26 },
};
const _glyphs = {};
function glyphs(wt) {
  if (_glyphs[wt]) return _glyphs[wt];
  const { V, B, C, c, K } = WEIGHTS[wt] || WEIGHTS.bold, H = 100;
  const m1 = 50 - B / 2, m2 = 50 + B / 2;
  const W2 = 2 * V + K, W1 = V + K + 6, W3 = 2 * V + 2 * K + 12;
  const R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const CR = chamfer, g = {};
  const def = (ch, w, o, x = [], a = []) => { g[ch] = { w, o, x, a }; };
  let w;
  w = W2 + 6; def('A', w, [CR(0, 0, w, H, C * 1.9, C * 1.9, 0, 0)], [CR(V, B, w - 2 * V, 54 - B, c * 2, c * 2, 0, 0), R(V, 54 + B, w - 2 * V, 50)]);
  w = W2; def('B', w, [CR(0, 0, w, H, 0, C, C, 0)], [CR(V, B, w - 2 * V, m1 - B, 0, c, 0, 0), CR(V, m2, w - 2 * V, H - B - m2, 0, 0, c, 0), [[w + 1, 50 - 8], [w - 8, 50], [w + 1, 50 + 8]]]);
  w = W2; def('C', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, H - 2 * B, c, 0, 0, c), R(w - V - 1, 36, V + 2, 28)]);
  w = W2; def('D', w, [CR(0, 0, w, H, 0, C * 1.4, C * 1.4, 0)], [CR(V, B, w - 2 * V, H - 2 * B, 0, c * 1.5, c * 1.5, 0)]);
  w = W1; def('E', w, [CR(0, 0, w, H, 0, 0, 0, 0)], [R(V, B, w, m1 - B), R(V, m2, w, H - B - m2), R(w - 7, m1 - 1, 8, B + 2)]);
  w = W1; def('F', w, [R(0, 0, w, H)], [R(V, B, w, m1 - B), R(V, m2, w, 60), R(w - 7, m1 - 1, 8, B + 2)]);
  w = W2; def('G', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, H - 2 * B, c, 0, 0, c), R(w - V - 1, 30, V + 2, 20)], [R(w * 0.46, 50, w - V - w * 0.46 + 0.5, B)]);
  w = W2; def('H', w, [R(0, 0, w, H)], [R(V, -1, w - 2 * V, m1 + 1), R(V, m2, w - 2 * V, 60)]);
  w = V; def('I', w, [R(0, 0, V, H)]);
  w = W1; def('J', w, [CR(0, 0, w, H, 0, 0, C, C)], [R(-1, -1, w - V + 1, H - B + 1)], [CR(0, 62, V, 38, 0, 0, 0, C)]);
  w = W2 + 2; def('K', w, [R(0, 0, V, H), [[V - 1, 40], [w - V * 1.25, 0], [w, 0], [V - 1, 40 + V * 1.5]], [[V + 4, 52], [V + V * 0.9, 40], [w, H], [w - V * 1.25, H]]]);
  w = W1 - 2; def('L', w, [R(0, 0, V, H), R(0, H - B, w, B)]);
  w = W3; def('M', w, [R(0, 0, w, H)], [[[V, 30], [w / 2, 76], [w - V, 30], [w - V, H + 1], [V, H + 1]], [[V + 6, -1], [w / 2, 40], [w - V - 6, -1]]]);
  w = W2 + 2; def('N', w, [R(0, 0, w, H)], [[[V, 34], [w - V, H + 1], [V, H + 1]], [[V, -1], [w - V, -1], [w - V, 66]]]);
  w = W2; def('O', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, H - 2 * B, c, c, c, c)]);
  w = W2; def('P', w, [CR(0, 0, w, H, 0, C, 0, 0)], [CR(V, B, w - 2 * V, 46 - B, 0, c, 0, 0), R(V, 46 + B, w, 60), [[w + 1, 46 + B - C], [w + 1, 46 + B + 1], [w - C - 1, 46 + B + 1]]]);
  w = W2; def('Q', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, H - 2 * B, c, c, c, c), [[w * 0.62, H - B - 6], [w - V - 2, H - B - 6], [w + 1, H + 1], [w * 0.62, H + 1]]], [[[w * 0.42, 70], [w * 0.62, 62], [w + 0.5, H], [w * 0.7, H]]]);
  w = W2; def('R', w, [CR(0, 0, w, H, 0, C, 0, 0)], [CR(V, B, w - 2 * V, 46 - B, 0, c, 0, 0), [[V, 46 + B], [w - V - 1, 46 + B], [w - V - 4, H + 1], [V, H + 1]], [[w + 1, 40], [w - 9, 46 + B / 2], [w + 1, 46 + B + 4]]]);
  w = W2; def('S', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w, m1 - B, c, 0, 0, 0), CR(-1, m2, w - V + 1, H - B - m2, 0, 0, c, 0)]);
  w = W2; def('T', w, [R(0, 0, w, B + 2), R((w - V) / 2, 0, V, H)]);
  w = W2; def('U', w, [CR(0, 0, w, H, 0, 0, C, C)], [CR(V, -1, w - 2 * V, H - B + 1, 0, 0, c, c)]);
  w = W2 + 6; def('V', w, [[[0, 0], [V, 0], [V, 50], [w / 2, 74], [w - V, 50], [w - V, 0], [w, 0], [w, 60], [w / 2 + V * 0.45, H], [w / 2 - V * 0.45, H], [0, 60]]]);
  w = W3; def('W', w, [CR(0, 0, w, H, 0, 0, C, C)], [[[V, -1], [w - V, -1], [w - V, 72], [w / 2, 28], [V, 72]], [[V + 6, H + 1], [w / 2, 60], [w - V - 6, H + 1]]]);
  w = W2 + 6; def('X', w, [[[0, 0], [V * 1.2, 0], [w, H], [w - V * 1.2, H]], [[w - V * 1.2, 0], [w, 0], [V * 1.2, H], [0, H]]]);
  w = W2 + 4; def('Y', w, [[[0, 0], [V, 0], [V, 28], [w - V, 28], [w - V, 0], [w, 0], [w, 46], [w / 2 + V / 2, 62], [w / 2 + V / 2, H], [w / 2 - V / 2, H], [w / 2 - V / 2, 62], [0, 46]]]);
  w = W2; def('Z', w, [R(0, 0, w, H)], [[[-1, B], [w - V * 1.5, B], [-1, H - B - 4]], [[w + 1, B + 4], [w + 1, H - B], [V * 1.5, H - B]]]);
  // digits
  w = W2; def('0', w, g.O.o, g.O.x);
  w = V + 14; def('1', w, [R(14, 0, V, H), [[0, 14], [15, 0], [15, B + 8], [0, B + 16]]]);
  w = W2; def('2', w, [CR(0, 0, w, H, C, C, 0, 0)], [R(-1, B, w - V + 1, m1 - B), R(V, m2, w, H - B - m2)]);
  w = W2; def('3', w, [CR(0, 0, w, H, 0, C, C, 0)], [R(-1, B, w - V + 1, m1 - B), R(-1, m2, w - V + 1, H - B - m2), R(-1, m1 - 1, 10, B + 2)]);
  w = W2; def('4', w, [R(0, 0, w, H)], [R(V, -1, w - 2 * V, 57), R(-1, 56 + B, w - V + 1, 60)]);
  w = W2; def('5', w, [CR(0, 0, w, H, 0, 0, C, C)], [R(V, B, w, m1 - B), R(-1, m2, w - V + 1, H - B - m2)]);
  w = W2; def('6', w, [CR(0, 0, w, H, C, C, C, C)], [R(V, B, w, m1 - B), CR(V, m2, w - 2 * V, H - B - m2, c, c, c, c)]);
  w = W2 - 2; def('7', w, [CR(0, 0, w, H, 0, C, 0, 0)], [R(-1, B, w - V + 1, H)]);
  w = W2; def('8', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, m1 - B, c, c, c, c), CR(V, m2, w - 2 * V, H - B - m2, c, c, c, c), [[-1, 42], [7, 50], [-1, 58]], [[w + 1, 42], [w - 7, 50], [w + 1, 58]]]);
  w = W2; def('9', w, [CR(0, 0, w, H, C, C, C, C)], [CR(V, B, w - 2 * V, m1 - B, c, c, c, c), R(-1, m2, w - V + 1, H - B - m2)]);
  // punctuation
  def(' ', W2 * 0.42, []);
  def('.', V, [R(0, H - V, V, V)]);
  def(',', V, [[[0, H - V], [V, H - V], [V, H + 6], [V * 0.3, H + 18], [V * 0.3, H]].map(p => p), R(0, H - V, V, V)]);
  def(':', V, [R(0, 24, V, V), R(0, H - V, V, V)]);
  def(';', V, [R(0, 24, V, V), R(0, H - V, V, V), [[0, H - 2], [V, H - 2], [V * 0.3, H + 18]]]);
  def('-', W1 - 6, [R(0, 50 - B / 2, W1 - 6, B)]);
  def('–', W1 + 8, [R(0, 50 - B / 2, W1 + 8, B)]);
  def('—', W1 + 20, [R(0, 50 - B / 2, W1 + 20, B)]);
  def('·', V * 0.8, [R(0, 50 - V * 0.4, V * 0.8, V * 0.8)]);
  def('•', V, [CR(0, 50 - V / 2, V, V, 4, 4, 4, 4)]);
  def('!', V, [R(0, 0, V, 68), R(0, H - V, V, V)]);
  w = W2 - 4; def('?', w, [R(0, 0, w, B), R(0, 0, V, 34), R(w - V, 0, V, 58), R((w - V) / 2, 58 - B, w - (w - V) / 2, B), R((w - V) / 2, 58 - B, V, 74 - 58 + B), R((w - V) / 2, H - V, V, V)]);
  w = W1; def('/', w, [[[w - V * 1.15, 0], [w, 0], [V * 1.15, H], [0, H]]]);
  def("'", V * 0.8, [R(0, 0, V * 0.8, 32)]);
  def('"', V * 2.2, [R(0, 0, V * 0.8, 32), R(V * 1.4, 0, V * 0.8, 32)]);
  w = 56; def('+', w, [R((w - B) / 2, 24, B, 52), R(0, 50 - B / 2, w, B)]);
  def('=', 56, [R(0, 30, 56, B * 0.8), R(0, 70 - B * 0.8, 56, B * 0.8)]);
  w = 44; def('(', w, [CR(0, -4, w, H + 8, w * 0.8, 0, 0, w * 0.8)], [CR(V, B - 4, w, H - 2 * B + 8, c * 3, 0, 0, c * 3)]);
  w = 44; def(')', w, [CR(0, -4, w, H + 8, 0, w * 0.8, w * 0.8, 0)], [CR(-1, B - 4, w - V + 1, H - 2 * B + 8, 0, c * 3, c * 3, 0)]);
  w = 50; def('>', w, [[[0, 8], [V * 0.9, 8], [w, 50], [V * 0.9, 92], [0, 92], [w - V * 1.3, 50]]]);
  def('<', w, [[[w, 8], [w - V * 0.9, 8], [0, 50], [w - V * 0.9, 92], [w, 92], [V * 1.3, 50]]]);
  def('#', 70, [R(14, 0, B, H), R(70 - 14 - B, 0, B, H), R(0, 26, 70, B), R(0, 74 - B, 70, B)]);
  w = W2 + 6; def('%', w, [CR(0, 0, 30, 36, 6, 6, 6, 6), CR(w - 30, H - 36, 30, 36, 6, 6, 6, 6), [[w - V, 0], [w, 0], [V, H], [0, H]]], [R(9, 10, 12, 16), R(w - 21, H - 26, 12, 16)]);
  // keyboard / UI symbols
  def('◀', 70, [[[0, 50], [70, 8], [70, 92]]]);
  def('▶', 70, [[[0, 8], [70, 50], [0, 92]]]);
  def('▲', 84, [[[0, 88], [42, 14], [84, 88]]]);
  def('▼', 84, [[[0, 12], [84, 12], [42, 86]]]);
  w = 120; def('⌫', w, [[[0, 50], [34, 8], [w, 8], [w, 92], [34, 92]]],
    [[[52, 30], [60, 22], [100, 70], [92, 78]], [[92, 22], [100, 30], [60, 78], [52, 70]]].map(p => p.map(([x, y]) => [x - 2, y])));
  w = 84; def('⇧', w, [[[w / 2, 2], [w, 52], [w * 0.68, 52], [w * 0.68, 98], [w * 0.32, 98], [w * 0.32, 52], [0, 52]]]);
  w = 100; def('↵', w, [R(w - V, 0, V, 74), R(34, 74 - B, w - 34, B), [[0, 74 - B / 2], [40, 40], [40, 108 - B]]]);
  w = 130; def('␣', w, [R(0, 60, V * 0.8, 40), R(0, 100 - B, w, B), R(w - V * 0.8, 60, V * 0.8, 40)]);
  return (_glyphs[wt] = g);
}
let _measure = null;
function fbFont(cap) { return `700 ${cap * 1.4}px ${SANS}`; }
function layout(str, cap, o) {
  const wt = o.weight || 'bold', G = glyphs(wt), k = cap / 100, sx = (o.condense || 1) * k, tr = (o.track ?? 0.1) * cap;
  const s = String(str).toUpperCase(), items = []; let x = 0;
  for (const ch of s) {
    const g = G[ch];
    let w;
    if (g) w = g.w * sx;
    else { if (!_measure) _measure = cx2d(mk(4, 4)); _measure.font = fbFont(cap); w = _measure.measureText(ch).width; }
    items.push({ ch, g, x, w }); x += w + tr;
  }
  return { items, width: Math.max(0, x - tr), sx, k };
}
export function textWidth(str, cap, opts = {}) { return layout(str, cap, opts).width; }
// Draw text with the custom stencil face. NOTE: cut-outs erase what's beneath (destination-out), so draw onto
// an empty mask canvas; use textCanvas() to get a coloured, ready-to-composite canvas.
// opts: weight 'heavy'|'bold'|'medium', track (fraction of cap), condense (x scale), align 'left'|'center'|'right', fill
export function drawText(ctx, str, x, y, cap, opts = {}) {
  const L = layout(str, cap, opts), k = L.k, sx = L.sx;
  if (opts.align === 'center') x -= L.width / 2; else if (opts.align === 'right') x -= L.width;
  ctx.save(); ctx.fillStyle = opts.fill || '#fff';
  for (const it of L.items) {
    const gx = x + it.x;
    if (!it.g) { ctx.globalCompositeOperation = 'source-over'; ctx.font = fbFont(cap); ctx.textBaseline = 'alphabetic'; ctx.fillText(it.ch, gx, y + cap); continue; }
    const P = pts => pts.map(p => [gx + p[0] * sx, y + p[1] * k]);
    ctx.globalCompositeOperation = 'source-over';
    for (const p of it.g.o) { poly(ctx, P(p)); ctx.fill(); }
    if (it.g.x.length) {
      ctx.save(); ctx.beginPath(); ctx.rect(gx - 0.5, y - 30 * k, it.w + 1, cap + 60 * k); ctx.clip();
      ctx.globalCompositeOperation = 'destination-out';
      for (const p of it.g.x) { poly(ctx, P(p)); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of it.g.a) { poly(ctx, P(p)); ctx.fill(); }
  }
  ctx.restore();
  return L.width;
}
// returns {c, x, y, w} : a canvas containing the text (fill = colour/gradient), offset so that drawing c at (x,y) on
// your canvas puts the text's top-left cap corner where you asked. pad gives room for effects.
function textCanvas(str, cap, opts = {}, pad = 0) {
  const L = layout(str, cap, opts);
  const c = mk(L.width + pad * 2 + 2, cap * 1.3 + pad * 2), x = cx2d(c);
  drawText(x, str, pad + 1, pad, cap, { ...opts, align: 'left', fill: '#fff' });
  if (opts.fill && opts.fill !== '#fff') { x.globalCompositeOperation = 'source-in'; x.fillStyle = opts.fill; x.fillRect(0, 0, c.width, c.height); }
  return { c, w: L.width, pad: pad + 1, padY: pad };
}
function placeText(ctx, str, x, y, cap, opts = {}, fx = {}) {
  // convenience: draw coloured text (with optional shadow / glow) onto a normal canvas at (x,y) honouring align
  const T = textCanvas(str, cap, { ...opts, fill: '#fff' }, fx.pad ?? Math.ceil(cap * 0.3));
  let X = x; if (opts.align === 'center') X -= T.w / 2; else if (opts.align === 'right') X -= T.w;
  const dx = X - T.pad, dy = y - T.padY;
  if (fx.shadow) { ctx.save(); ctx.globalAlpha = fx.shadowAlpha ?? 0.8; ctx.drawImage(tint(T.c, fx.shadow), dx + (fx.sdx || 0), dy + (fx.sdy ?? cap * 0.05)); ctx.restore(); }
  if (fx.glow) { ctx.save(); ctx.shadowColor = fx.glow; ctx.shadowBlur = fx.glowBlur || cap * 0.4; ctx.drawImage(tint(T.c, opts.fill || '#fff'), dx, dy); ctx.restore(); }
  else ctx.drawImage(tint(T.c, opts.fill || '#fff'), dx, dy);
  return T.w;
}

// ---------------------------------------------------------------- blood helpers
const BLOOD = { dk: '#2a0000', base: '#6d0404', mid: '#930a0a', hi: '#c81c16', spec: 'rgba(255,190,180,0.55)' };
// render a white blood-shape mask as glossy wet blood (gradient body + rim light + dark under-edge)
function wetBlood(mask, s, lightY = 0) {
  const W = mask.width, H = mask.height, c = mk(W, H), x = cx2d(c);
  x.drawImage(mask, 0, 0);
  x.globalCompositeOperation = 'source-in';
  const g = x.createLinearGradient(0, lightY - 200 * s, 0, H);
  g.addColorStop(0, BLOOD.hi); g.addColorStop(0.25, BLOOD.mid); g.addColorStop(1, BLOOD.base);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'source-atop';
  x.drawImage(edgeBand(mask, -3 * s, -4 * s, 'rgba(25,0,0,0.85)'), 0, 0); // under-edge shade
  x.drawImage(edgeBand(mask, 2.5 * s, 3 * s, 'rgba(255,90,70,0.55)'), 0, 0); // rim light
  x.drawImage(edgeBand(mask, 5 * s, 7 * s, 'rgba(255,170,150,0.16)'), 0, 0);
  return c;
}
function dripPath(ctx, x, y0, w, len) {
  // a hanging drip: stream from (x,y0) narrowing slightly, ending in a teardrop bulb
  const r = w * 0.62, yb = y0 + Math.max(len, r * 1.2) - r, n = w * 0.36;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y0 - 2);
  ctx.bezierCurveTo(x - w / 2, y0 + (yb - y0) * 0.5, x - n, yb - r * 1.6, x - r * 0.92, yb - r * 0.1);
  ctx.arc(x, yb, r, Math.PI * 1.03, Math.PI * -0.03, true);
  ctx.bezierCurveTo(x + n, yb - r * 1.6, x + w / 2, y0 + (yb - y0) * 0.5, x + w / 2, y0 - 2);
  ctx.closePath();
}
function paintDrip(ctx, x, y0, w, len) {
  if (len <= 0) return;
  dripPath(ctx, x, y0, w, len);
  const g = ctx.createLinearGradient(x - w * 0.7, 0, x + w * 0.7, 0);
  g.addColorStop(0, BLOOD.dk); g.addColorStop(0.25, BLOOD.mid); g.addColorStop(0.38, BLOOD.hi); g.addColorStop(0.62, BLOOD.base); g.addColorStop(1, BLOOD.dk);
  ctx.fillStyle = g; ctx.fill();
  const r = w * 0.62, yb = y0 + Math.max(len, r * 1.2) - r;
  // specular streak + bulb glint
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = BLOOD.spec;
  ctx.beginPath(); ctx.ellipse(x - w * 0.17, y0 + (yb - y0) * 0.45, Math.max(1, w * 0.07), Math.max(1, (yb - y0) * 0.36), 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.ellipse(x - r * 0.35, yb - r * 0.3, r * 0.2, r * 0.28, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function splatter(ctx, R, cx, cy, spread, count, size, col, aspect = 1) {
  for (let i = 0; i < count; i++) {
    const a = R() * Math.PI * 2, d = spread * Math.pow(R(), 0.55), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * aspect;
    const sz = size * (0.15 + Math.pow(R(), 3) * 1.0) * (1 - 0.55 * d / spread);
    ctx.fillStyle = col(R());
    ctx.beginPath();
    if (R() < 0.35) { // streaked droplet pointing away from centre
      const len = sz * (2 + R() * 4); ctx.ellipse(px, py, len, sz * 0.55, Math.atan2(py - cy, px - cx), 0, Math.PI * 2);
    } else ctx.arc(px, py, sz, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- metal helpers
function bolt(ctx, x, y, r, tone = 1) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(x, y + r * 0.18, r * 1.18, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, `rgb(${150 * tone},${155 * tone},${160 * tone})`); g.addColorStop(0.5, `rgb(${70 * tone},${74 * tone},${79 * tone})`); g.addColorStop(1, `rgb(${30 * tone},${32 * tone},${35 * tone})`);
  ctx.fillStyle = g; ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x - r * 0.55, y - r * 0.12, r * 1.1, r * 0.24);
  ctx.restore();
}

// ================================================================= 1. RUFF DOGS STUDIOS
// Björn's head, front view, as a half-profile (x >= 0) mirrored; units: eye line at y=0, cheeks ±262.
const BJ = {
  head: [[0, -215], [60, -212], [108, -206], [200, -272], [330, -332], [522, -374], [502, -328], [432, -234], [352, -160], [286, -110], [270, -50], [266, 20], [250, 90], [218, 170], [172, 250], [128, 320], [92, 372], [52, 402], [0, 410]],
  earIn: [[146, -206], [258, -262], [380, -318], [482, -354], [432, -284], [362, -208], [302, -150], [222, -158]],
  earDeep: [[186, -206], [290, -258], [400, -316], [452, -342], [404, -284], [340, -212], [290, -170], [236, -170]],
  brow: [[48, -80], [90, -118], [150, -124], [166, -98], [136, -70], [78, -60]],
  cheek: [[178, 48], [262, -20], [266, 20], [250, 90], [218, 170], [172, 250], [128, 320], [96, 360], [78, 330], [86, 250], [106, 160], [136, 96]],
  muzzle: [[48, 110], [78, 140], [100, 200], [112, 280], [104, 340], [72, 368], [44, 360]],
  chin: [[0, 350], [66, 356], [92, 372], [52, 402], [0, 410]],
  bridge: [[0, -60], [30, -36], [44, 70], [56, 170], [66, 232], [0, 232]],
  nose: [[0, 222], [62, 226], [88, 256], [84, 300], [42, 322], [0, 312]],
};
const mirror = pts => pts.map(p => [-p[0], p[1]]);
function full(half) { // join half outline with its mirror into one closed shape (half runs top-centre -> bottom-centre)
  const m = mirror(half).reverse(); return half.concat(m.slice(1, -1));
}
function smoothPath(ctx, pts, closed = true, t = 0.5) { // Catmull-Rom through points
  const n = pts.length; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3, p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
function brassGrad(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#fff3c8'); g.addColorStop(0.3, '#eec46a'); g.addColorStop(0.5, '#a8701f'); g.addColorStop(0.56, '#c88b2c'); g.addColorStop(0.8, '#f0c870'); g.addColorStop(1, '#8a5716');
  return g;
}
export function drawRuffDogs(canvas) {
  canvas = target(canvas, 2048, 1024);
  const ctx = cx2d(canvas); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const { s, ox, oy } = fit(canvas, 2048, 1024);
  const W = canvas.width, H = canvas.height;
  const T = (x) => x.setTransform(s, 0, 0, s, ox, oy);

  // ---- emblem layer (own canvas so we can shadow/outline it as a whole)
  const E = mk(W, H), e = cx2d(E); T(e);
  const bx = 1024, by = 392, BR = 236;           // badge centre / radius
  const hs = 0.62, hx = 1024, hy = by - 62;        // head scale and eye-line position
  const HP = pts => pts.map(p => [hx + p[0] * hs, hy + p[1] * hs]);

  // badge: brass ring + oxblood enamel with a sunburst
  e.save();
  e.fillStyle = brassGrad(e, by - BR - 30, by + BR + 30); e.beginPath(); e.arc(bx, by, BR + 30, 0, Math.PI * 2); e.fill();
  e.fillStyle = '#3a2408'; e.beginPath(); e.arc(bx, by, BR + 2, 0, Math.PI * 2); e.fill();
  const en = e.createRadialGradient(bx, by - 80, 20, bx, by, BR);
  en.addColorStop(0, '#7a1416'); en.addColorStop(0.7, '#4a0b0d'); en.addColorStop(1, '#2a0507');
  e.fillStyle = en; e.beginPath(); e.arc(bx, by, BR - 6, 0, Math.PI * 2); e.fill();
  e.clip();
  e.globalAlpha = 0.18; e.fillStyle = '#000';
  for (let i = 0; i < 36; i += 2) { const a0 = i / 36 * Math.PI * 2, a1 = (i + 1) / 36 * Math.PI * 2; e.beginPath(); e.moveTo(bx, by); e.arc(bx, by, BR, a0, a1); e.closePath(); e.fill(); }
  e.restore();
  // inner fine brass ring
  e.strokeStyle = '#d9a441'; e.lineWidth = 5; e.beginPath(); e.arc(bx, by, BR - 22, 0, Math.PI * 2); e.stroke();
  // ring highlight / shade
  e.save(); e.lineWidth = 6;
  e.lineCap = 'round'; e.strokeStyle = 'rgba(255,250,228,0.55)'; e.beginPath(); e.arc(bx, by, BR + 24, Math.PI * 1.12, Math.PI * 1.6); e.stroke();
  e.restore();

  // neck / chest inside the badge
  e.save(); e.beginPath(); e.arc(bx, by, BR - 6, 0, Math.PI * 2); e.clip();
  e.fillStyle = '#121214';
  smoothPath(e, HP([[-210, 120], [210, 120], [300, 520], [-300, 520]])); e.fill();
  e.fillStyle = '#e2d2b4';
  smoothPath(e, HP([[-120, 300], [120, 300], [160, 440], [40, 560], [-40, 560], [-160, 440]])); e.fill();
  e.restore();

  // head regions
  const LINE = '#d9a441', LW = 6;
  const region = (pts, fill, smooth = true, stroke = true) => {
    for (const P of [pts, mirror(pts)]) {
      if (smooth) smoothPath(e, HP(P)); else poly(e, HP(P));
      e.fillStyle = fill; e.fill();
      if (stroke) { e.strokeStyle = LINE; e.lineWidth = LW; e.lineJoin = 'round'; e.stroke(); }
    }
  };
  // silhouette (black) with brass outline
  const head = full(BJ.head);
  e.save();
  poly(e, HP(head)); e.lineJoin = 'round';
  e.lineWidth = 22; e.strokeStyle = '#140b02'; e.stroke();
  e.lineWidth = 12; e.strokeStyle = brassGrad(e, hy - 520 * hs, hy + 380 * hs); e.stroke();
  const hg = e.createLinearGradient(0, hy - 500 * hs, 0, hy + 360 * hs);
  hg.addColorStop(0, '#26262a'); hg.addColorStop(0.5, '#141417'); hg.addColorStop(1, '#0c0c0e');
  e.fillStyle = hg; e.fill();
  e.restore();
  // ears inner
  region(BJ.earIn, '#9a6f45', false);
  region(BJ.earDeep, '#1f1813', true, false);
  // tan cheeks, cream muzzle, chin
  region(BJ.cheek, '#c58c4e', true);
  region(BJ.muzzle, '#8e8880', true); // grey-frosted muzzle (he's an old boy)
  e.save(); e.globalAlpha = 0.5; region(BJ.muzzle.map(([x, y]) => [x * 0.8 + 14, y * 0.9 + 34]), '#b9b1a4', true, false); e.restore();
  smoothPath(e, HP(full(BJ.chin))); e.fillStyle = '#eadcc0'; e.fill(); e.strokeStyle = LINE; e.lineWidth = LW; e.stroke();
  // black bridge down the nose
  poly(e, HP(full(BJ.bridge))); e.fillStyle = '#141416'; e.fill();
  // brows
  region(BJ.brow, '#c58c4e', true);
  // eyes
  for (const sx of [1, -1]) {
    const ex = hx + 128 * hs * sx, ey = hy + 6 * hs, ew = 50 * hs, eh = 30 * hs;
    e.save(); e.translate(ex, ey); e.rotate(-0.16 * sx);
    // dark lid
    e.fillStyle = '#050505'; e.beginPath(); e.ellipse(0, 0, ew + 9, eh + 8, 0, 0, Math.PI * 2); e.fill();
    e.beginPath(); e.moveTo(-ew - 4, 0); e.quadraticCurveTo(0, -eh * 2.1, ew + 4, -2); e.quadraticCurveTo(0, eh * 2.1, -ew - 4, 0); e.closePath();
    const ig = e.createRadialGradient(-sx * 4, -4, 2, 0, 0, ew);
    ig.addColorStop(0, '#ffc45a'); ig.addColorStop(0.55, '#e08a22'); ig.addColorStop(1, '#8a420c');
    e.fillStyle = ig; e.fill();
    e.strokeStyle = LINE; e.lineWidth = 4; e.stroke();
    e.fillStyle = '#060606'; e.beginPath(); e.arc(-sx * 3, -1, eh * 0.62, 0, Math.PI * 2); e.fill();
    e.fillStyle = '#fff'; e.beginPath(); e.arc(-sx * 3 - eh * 0.3, -eh * 0.32, eh * 0.2, 0, Math.PI * 2); e.fill();
    e.restore();
  }
  // nose
  smoothPath(e, HP(full(BJ.nose)), true, 0.6);
  const ng = e.createLinearGradient(0, hy + 222 * hs, 0, hy + 322 * hs);
  ng.addColorStop(0, '#3a3a3e'); ng.addColorStop(0.45, '#151517'); ng.addColorStop(1, '#050505');
  e.fillStyle = ng; e.fill(); e.strokeStyle = LINE; e.lineWidth = LW; e.stroke();
  e.fillStyle = '#000';
  for (const sx of [1, -1]) { e.beginPath(); e.ellipse(hx + sx * 40 * hs, hy + 292 * hs, 18 * hs, 10 * hs, sx * 0.5, 0, Math.PI * 2); e.fill(); }
  e.fillStyle = 'rgba(255,255,255,0.28)'; e.beginPath(); e.ellipse(hx - 12 * hs, hy + 240 * hs, 30 * hs, 8 * hs, -0.1, 0, Math.PI * 2); e.fill();
  // mouth line
  e.strokeStyle = '#1a1210'; e.lineWidth = 5; e.lineCap = 'round';
  e.beginPath(); e.moveTo(hx, hy + 314 * hs); e.lineTo(hx, hy + 344 * hs); e.quadraticCurveTo(hx + 30 * hs, hy + 362 * hs, hx + 60 * hs, hy + 350 * hs); e.moveTo(hx, hy + 344 * hs); e.quadraticCurveTo(hx - 30 * hs, hy + 362 * hs, hx - 60 * hs, hy + 350 * hs); e.stroke();

  // enamel gloss over whole emblem
  e.save(); e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'source-atop';
  const gl = e.createLinearGradient(0, oy + (by - 380) * s, 0, oy + (by + 120) * s);
  gl.addColorStop(0, 'rgba(255,255,255,0.10)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.03)'); gl.addColorStop(0.51, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
  e.fillStyle = gl; e.fillRect(0, 0, W, H);
  e.restore();

  // ---- wordmark
  const WM = mk(W, H), w = cx2d(WM); T(w);
  drawText(w, 'RUFF DOGS', 1024, 712, 150, { weight: 'bold', track: 0.12, align: 'center' });
  const wm = mk(W, H), wx = cx2d(wm); // render in pixel space
  // extrusion + outline
  const dark = tint(WM, '#1a0f04');
  for (let i = 1; i <= 7; i++) wx.drawImage(dark, 0, i * s);
  const outl = mk(W, H), ol = cx2d(outl); ol.drawImage(wm, 0, 0); ol.drawImage(WM, 0, 0);
  const olT = tint(outl, '#0e0802'); dilate(wx, olT, 7 * s);
  const face = tint(WM, '#fff'), fx = cx2d(face); fx.globalCompositeOperation = 'source-in'; fx.setTransform(s, 0, 0, s, ox, oy); fx.fillStyle = brassGrad(fx, 712, 862); fx.fillRect(0, 600, 2048, 300);
  fx.setTransform(1, 0, 0, 1, 0, 0); fx.globalCompositeOperation = 'source-atop';
  fx.drawImage(edgeBand(WM, 3 * s, 3 * s, 'rgba(255,252,235,0.9)'), 0, 0);
  fx.drawImage(edgeBand(WM, -3 * s, -3 * s, 'rgba(70,35,0,0.8)'), 0, 0);
  overlayTex(fx, brushedTex(), 0.35, 'overlay', s);
  wx.drawImage(face, 0, 0);
  // STUDIOS with rules
  T(wx);
  const sw = placeText(wx, 'STUDIOS', 1024, 900, 46, { weight: 'medium', track: 0.62, align: 'center', fill: '#e9c977' }, { shadow: '#000', sdy: 3 });
  for (const sx of [-1, 1]) {
    const x0 = 1024 + sx * (sw / 2 + 36), x1 = 1024 + sx * (sw / 2 + 250);
    const rg = wx.createLinearGradient(x0, 0, x1, 0); rg.addColorStop(0, '#e9c977'); rg.addColorStop(1, 'rgba(233,201,119,0)');
    wx.fillStyle = rg; wx.fillRect(Math.min(x0, x1), 919, Math.abs(x1 - x0), 6);
    wx.save(); wx.translate(x0 - sx * 4, 922); wx.rotate(Math.PI / 4); wx.fillStyle = '#e9c977'; wx.fillRect(-8, -8, 16, 16); wx.restore();
  }

  // ---- compose with soft drop shadows
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 30 * s; ctx.shadowOffsetY = 12 * s;
  ctx.drawImage(E, 0, 0); ctx.drawImage(wm, 0, 0); ctx.restore();
  ctx.drawImage(E, 0, 0); ctx.drawImage(wm, 0, 0);
  return canvas;
}

// ================================================================= 2. MADE WITH CLAUDE
function claudeSpark(ctx, cx, cy, R, color = '#D97757') {
  // radiating spark: 12 tapered, round-ended rays of uneven length meeting in a solid hub
  const lens = [1.0, 0.74, 0.92, 0.66, 0.95, 0.8, 0.7, 0.98, 0.76, 0.9, 0.64, 0.86];
  const jit = [0, 0.07, -0.05, 0.04, -0.03, 0.08, -0.06, 0.02, 0.05, -0.04, 0.07, -0.03];
  ctx.save(); ctx.fillStyle = color;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2 + jit[i], L = R * lens[i];
    const wb = R * 0.115, wt = R * 0.075, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
    const r0 = R * 0.08;
    ctx.beginPath();
    ctx.moveTo(cx + ca * r0 + nx * wb, cy + sa * r0 + ny * wb);
    ctx.lineTo(cx + ca * (L - wt) + nx * wt, cy + sa * (L - wt) + ny * wt);
    ctx.arc(cx + ca * (L - wt), cy + sa * (L - wt), wt, a + Math.PI / 2, a - Math.PI / 2, true);
    ctx.lineTo(cx + ca * r0 - nx * wb, cy + sa * r0 - ny * wb);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
export function drawClaude(canvas) {
  canvas = target(canvas, 2048, 1024);
  const ctx = cx2d(canvas); ctx.clearRect(0, 0, canvas.width, canvas.height);
  const { s, ox, oy } = fit(canvas, 2048, 1024); ctx.setTransform(s, 0, 0, s, ox, oy);
  const size = 280; // "Claude" font size
  ctx.font = `400 ${size}px ${SERIF}`;
  const tw = ctx.measureText('Claude').width;
  const R = 165, gap = 76, total = R * 2 + gap + tw, x0 = 1024 - total / 2;
  const base = 600; // baseline
  const capTop = base - size * 0.7;
  claudeSpark(ctx, x0 + R, base - size * 0.34, R);
  ctx.fillStyle = '#F0EEE6'; ctx.textBaseline = 'alphabetic'; ctx.fillText('Claude', x0 + R * 2 + gap, base);
  // MADE WITH, small caps over the word, letter-spaced
  ctx.font = `500 44px ${SANS}`; ctx.fillStyle = '#a7a397';
  const label = 'MADE WITH', sp = 14; let x = x0 + R * 2 + gap + 8;
  for (const ch of label) { ctx.fillText(ch, x, capTop - 56); x += ctx.measureText(ch).width + sp; }
  return canvas;
}

// ================================================================= 3. GORE LAB
const GL = { word: 'GORE LAB', cap: 352, cy: 452, weight: 'heavy', condense: 0.8, track: 0.075 };
const _gl = {};
function goreGeom(W, H) {
  const key = W + 'x' + H; if (_gl[key]) return _gl[key];
  const s = Math.min(W / 2048, H / 1024), ox = (W - 2048 * s) / 2, oy = (H - 1024 * s) / 2;
  const R = rng(1337);
  const cap = GL.cap, y0 = GL.cy - cap / 2;
  const opts = { weight: GL.weight, condense: GL.condense, track: GL.track };
  const Lw = layout(GL.word, cap, opts), x0 = 1024 - Lw.width / 2;
  // 1. raw letter mask with cleaver nicks
  const M0 = mk(W, H), m = cx2d(M0); m.setTransform(s, 0, 0, s, ox, oy);
  drawText(m, GL.word, x0, y0, cap, opts);
  const boxes = Lw.items.filter(it => it.ch !== ' ').map(it => ({ ch: it.ch, x0: x0 + it.x, x1: x0 + it.x + it.w, y0, y1: y0 + cap }));
  m.globalCompositeOperation = 'destination-out';
  for (const b of boxes) {
    const bw = b.x1 - b.x0;
    // V-nicks along the top edge and one side
    for (let i = 0; i < 2; i++) {
      const nx = b.x0 + bw * (0.2 + R() * 0.6), d = 14 + R() * 20, hw = 7 + R() * 9;
      poly(m, [[nx - hw, y0 - 2], [nx + hw * 0.4, y0 + d], [nx + hw, y0 - 2]]); m.fill();
    }
    const side = R() < 0.5, ny = y0 + cap * (0.55 + R() * 0.35), d = 12 + R() * 16, hh = 6 + R() * 8;
    if (side) poly(m, [[b.x1 + 2, ny - hh], [b.x1 - d, ny + hh * 0.3], [b.x1 + 2, ny + hh]]); else poly(m, [[b.x0 - 2, ny - hh], [b.x0 + d, ny], [b.x0 - 2, ny + hh]]);
    m.fill();
    // chipped corner
    const cxp = R() < 0.5 ? b.x0 : b.x1, sgn = cxp === b.x0 ? 1 : -1, cyp = y0 + cap;
    poly(m, [[cxp - sgn * 2, cyp - 10 - R() * 14], [cxp + sgn * (8 + R() * 10), cyp + 2], [cxp - sgn * 2, cyp + 2]]); m.fill();
  }
  // 2. the cleaver slash: cut the word along a rising line, slide the lower half along the cut
  const A = [x0 - 80, GL.cy + cap * 0.16], Bp = [x0 + Lw.width + 80, GL.cy - cap * 0.13];
  const dx = Bp[0] - A[0], dy = Bp[1] - A[1], dl = Math.hypot(dx, dy), ux = dx / dl, uy = dy / dl, nx = -uy, ny = ux; // n points "down" side
  const gap = 7, slip = 22;
  const M = mk(W, H), mm = cx2d(M);
  const half = (sign) => {
    const o = sign * gap / 2, far = 3000;
    const p = [[A[0] + nx * o - ux * far, A[1] + ny * o - uy * far], [A[0] + nx * o + ux * far, A[1] + ny * o + uy * far]];
    p.push([p[1][0] + nx * sign * far, p[1][1] + ny * sign * far], [p[0][0] + nx * sign * far, p[0][1] + ny * sign * far]);
    return p.map(([x, y]) => [ox + x * s, oy + y * s]);
  };
  mm.save(); poly(mm, half(-1)); mm.clip(); mm.drawImage(M0, 0, 0); mm.restore();
  const sdx = (ux * slip + nx * 3) * s, sdy = (uy * slip + ny * 3) * s;
  mm.save(); poly(mm, half(1)); mm.clip(); mm.drawImage(M0, sdx, sdy); mm.restore();
  // 3. silhouette = face + extrusion + outline (alpha used for blood clipping and drip anchors)
  const ext = 22, ol = 10;
  const S = mk(W, H), sc = cx2d(S); const Mw = tint(M, '#fff');
  for (let i = 1; i <= ext; i++) sc.drawImage(Mw, i * 0.3 * s, i * s);
  sc.drawImage(Mw, 0, 0);
  const S2 = mk(W, H), s2 = cx2d(S2); dilate(s2, tint(S, '#fff'), ol * s);
  // 4. blood plan
  const md = cx2d(M).getImageData(0, 0, W, H).data, sd = s2.getImageData(0, 0, W, H).data;
  const aM = (x, y) => { x = Math.round(ox + x * s); y = Math.round(oy + y * s); return (x < 0 || y < 0 || x >= W || y >= H) ? 0 : md[(y * W + x) * 4 + 3]; };
  const aS = (x, y) => { x = Math.round(ox + x * s); y = Math.round(oy + y * s); return (x < 0 || y < 0 || x >= W || y >= H) ? 0 : sd[(y * W + x) * 4 + 3]; };
  // per letter: coat depth (fraction of cap), coat coverage [from,to] of the letter width, long runs, short runs
  const plan = [
    { d: 0.15, cov: [-0.1, 1.1], long: 1, short: 3 },  // G
    { d: 0.09, cov: [0.25, 1.1], long: 0, short: 2 },  // O
    { d: 0.19, cov: [-0.1, 1.1], long: 1, short: 2 },  // R
    { d: 0.07, cov: [-0.1, 0.7], long: 0, short: 2 },  // E
    { d: 0.11, cov: [-0.1, 0.55], long: 1, short: 1 }, // L
    { d: 0.14, cov: [0.0, 1.1], long: 1, short: 2 },   // A
    { d: 0.17, cov: [-0.1, 1.1], long: 2, short: 2 },  // B
  ];
  const runs = [], sheets = [], drips = [];
  boxes.forEach((b, li) => {
    const P = plan[li % plan.length], bw = b.x1 - b.x0, depth = cap * P.d;
    const cx0 = b.x0 + bw * P.cov[0], cx1 = b.x0 + bw * P.cov[1];
    // candidate stem columns: solid from just under the coat to the bottom of the letter
    const cand = [];
    for (let x = Math.max(b.x0 + 10, cx0 + 14); x < Math.min(b.x1 - 10, cx1 - 14); x += 4) {
      let y = y0 + depth + 6, gapRun = 0;
      if (aM(x, y) < 200 || aM(x - 6, y) < 200 || aM(x + 6, y) < 200) continue;
      while (y < y0 + cap + 30) { if (aM(x, y) > 128 && aM(x - 5, y) > 128 && aM(x + 5, y) > 128) gapRun = 0; else if (++gapRun > 12) break; y += 2; }
      if (y - gapRun * 2 > y0 + cap - 6) cand.push(x);
    }
    const picked = [];
    for (let t = 0; t < 60 && picked.length < P.long && cand.length; t++) {
      const x = cand[Math.floor(R() * cand.length)];
      if (picked.every(p => Math.abs(p - x) > 50)) picked.push(x);
    }
    const lobes = [];
    for (const x of picked) {
      let y = y0 + cap - 20; while (aS(x, y) > 100 && y < y0 + cap + 120) y += 1;
      const w = 13 + R() * 9;
      lobes.push([x, w * 1.4, depth * 0.5]);
      runs.push({ x, y0: y0 + depth * 0.8, y1: y + 2, w, bulb: false, ph: R() * 6 });
      drips.push({ x, y0: y - 3, w: w * 0.92, len: 40 + Math.pow(R(), 1.5) * 190, delay: R() * 0.5, speed: 0.6 + R() * 0.6 });
    }
    // short runs that stall on the face, each ending in a bead
    for (let i = 0, tries = 0; i < P.short && tries < 30; tries++) {
      const x = cx0 + 16 + R() * (cx1 - cx0 - 32);
      if (x < b.x0 + 8 || x > b.x1 - 8) continue;
      const ye = y0 + depth * 0.85;
      if (aM(x, ye + 8) < 200 || picked.some(p => Math.abs(p - x) < 30) || lobes.some(l => Math.abs(l[0] - x) < 22)) continue;
      let y = ye, lim = ye + cap * (0.04 + Math.pow(R(), 1.6) * 0.3);
      while (y < lim && aM(x, y + 10) > 200 && aM(x - 4, y + 10) > 200 && aM(x + 4, y + 10) > 200) y += 2;
      const w = 7 + R() * 8;
      lobes.push([x, w * 1.5, depth * 0.35]);
      runs.push({ x, y0: ye, y1: Math.max(y, ye + 10), w, bulb: true, ph: R() * 6 });
      i++;
    }
    // coat edge: wavy, scalloped, swelling into each run, tapering off at the ends of its coverage
    const edge = [], ph = R() * 9;
    for (let x = cx0; x <= cx1 + 0.1; x += 6) {
      const env = Math.min(1, Math.max(0, (x - cx0) / 40), Math.max(0, (cx1 - x) / 40));
      let d = depth * (0.72 + 0.18 * Math.sin(x * 0.031 + ph) + 0.1 * Math.sin(x * 0.083 + ph * 2));
      for (const [lx, lw, ld] of lobes) d += ld * Math.exp(-Math.pow((x - lx) / lw, 2));
      edge.push([x, y0 - 30 + (d + 30) * Math.sqrt(env)]);
    }
    sheets.push(edge);
  });
  const geo = { s, ox, oy, M, S: S2, ext, ol, boxes, runs, sheets, drips, slash: { A, B: Bp, nx, ny, ux, uy }, x0, width: Lw.width, y0, cap, opts };
  return (_gl[key] = geo);
}
function goreBack(ctx, canvas, g) {
  const { s, ox, oy } = g; ctx.setTransform(s, 0, 0, s, ox, oy);
  const R = rng(4242), cx = 1024, cy = GL.cy;
  // low red haze so the logo glows out of black
  ctx.save();
  const hz = ctx.createRadialGradient(cx, cy, 40, cx, cy, 760); hz.addColorStop(0, 'rgba(120,8,6,0.32)'); hz.addColorStop(1, 'rgba(120,8,6,0)');
  ctx.setTransform(s, 0, 0, s * 0.55, ox, oy + cy * s * 0.45); ctx.fillStyle = hz; ctx.fillRect(cx - 800, cy - 800, 1600, 1600);
  ctx.restore();
  // big spray behind the logo
  ctx.save();
  splatter(ctx, R, cx, cy - 10, 860, 420, 26, v => `rgba(${70 + v * 60 | 0},${4 + v * 6 | 0},${4 + v * 6 | 0},${0.55 + v * 0.4})`, 0.5);
  // heavier core blobs
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, d = 120 + R() * 520, r = 18 + R() * 46;
    ctx.fillStyle = `rgba(${60 + R() * 40 | 0},3,3,0.85)`; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.42, r * 1.5, r, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // circular saw blade
  const bc = [cx, cy], RB = 430, body = 392, N = 44;
  const blade = mk(canvas.width, canvas.height), b = cx2d(blade); b.setTransform(s, 0, 0, s, ox, oy);
  b.beginPath();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, st = Math.PI * 2 / N;
    const P = (r, aa) => [bc[0] + Math.cos(aa) * r, bc[1] + Math.sin(aa) * r];
    const p1 = P(body, a), p2 = P(RB, a + st * 0.72), p3 = P(RB - 8, a + st * 0.86), p4 = P(body - 16, a + st);
    if (i === 0) b.moveTo(...p1); else b.lineTo(...p1);
    b.lineTo(...p2); b.lineTo(...p3); b.quadraticCurveTo(...P(body - 30, a + st * 0.93), ...p4);
  }
  b.closePath();
  const bg = b.createRadialGradient(cx - 120, cy - 160, 40, cx, cy, RB);
  bg.addColorStop(0, '#3a3e44'); bg.addColorStop(0.6, '#24272b'); bg.addColorStop(1, '#16181b');
  b.fillStyle = bg; b.fill();
  // lathe sheen (broad, soft so it doesn't shimmer)
  b.save(); b.clip();
  for (let r = 120; r < body; r += 34) { b.strokeStyle = `rgba(255,255,255,${0.025 + (r % 68 ? 0.015 : 0)})`; b.lineWidth = 10; b.beginPath(); b.arc(cx, cy, r, 0, Math.PI * 2); b.stroke(); }
  const sh = b.createLinearGradient(cx - RB, cy - RB, cx + RB, cy + RB);
  sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  b.fillStyle = sh; b.fillRect(cx - RB, cy - RB, RB * 2, RB * 2);
  // blood smear along the lower right of the blade
  b.globalAlpha = 0.85;
  for (let i = 0; i < 9; i++) {
    const r = body - 20 - i * 16 - R() * 10; b.strokeStyle = i % 2 ? '#5a0606' : '#7d0a0a'; b.lineWidth = 10 + R() * 18;
    const a0 = -0.15 + R() * 0.3, a1 = a0 + 0.6 + R() * 0.9;
    b.beginPath(); b.arc(cx, cy, r, a0, a1); b.stroke();
  }
  b.restore();
  // carbide tooth tips
  b.fillStyle = '#7c838b';
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, st = Math.PI * 2 / N, P = (r, aa) => [bc[0] + Math.cos(aa) * r, bc[1] + Math.sin(aa) * r];
    poly(b, [P(RB - 1, a + st * 0.72), P(RB - 8, a + st * 0.86), P(RB - 26, a + st * 0.8), P(RB - 22, a + st * 0.66)]); b.fill();
  }
  // expansion slots + arbor hole cut right through
  b.globalCompositeOperation = 'destination-out';
  b.beginPath(); b.arc(cx, cy, 30, 0, Math.PI * 2); b.fill();
  b.globalCompositeOperation = 'source-over';
  // hub plate
  const hg = b.createLinearGradient(cx - 90, cy - 90, cx + 90, cy + 90); hg.addColorStop(0, '#50565d'); hg.addColorStop(1, '#1d2024');
  b.fillStyle = hg; b.beginPath(); b.arc(cx, cy, 92, 0, Math.PI * 2); b.arc(cx, cy, 30, 0, Math.PI * 2, true); b.fill('evenodd');
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; bolt(b, cx + Math.cos(a) * 62, cy + Math.sin(a) * 62, 11, 0.9); }
  b.strokeStyle = 'rgba(255,255,255,0.12)'; b.lineWidth = 4; b.beginPath(); b.arc(cx, cy, RB - 2, Math.PI * 1.05, Math.PI * 1.55); b.stroke();
  overlayTex(b, grungeTex(), 0.4, 'multiply', s);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.92; ctx.drawImage(blade, 0, 0); ctx.restore();
}
function goreLetters(ctx, canvas, g) {
  const { s, ox, oy, M, S, ext, ol } = g, W = canvas.width, H = canvas.height;
  // outline + extrusion
  const L = mk(W, H), l = cx2d(L);
  const Mk = tint(M, '#000');
  const ex = mk(W, H), exc = cx2d(ex);
  for (let i = ext; i >= 1; i--) { const t = i / ext; exc.drawImage(tint(M, `rgb(${30 + 40 * (1 - t) | 0},${8 + 6 * (1 - t) | 0},${8 + 6 * (1 - t) | 0})`), i * 0.3 * s, i * s); if (i % 4) continue; }
  l.drawImage(tint(S, '#050404'), 0, 0);
  l.drawImage(ex, 0, 0);
  // face: battered steel
  const F = tint(M, '#fff'), f = cx2d(F);
  f.globalCompositeOperation = 'source-in'; f.setTransform(s, 0, 0, s, ox, oy);
  const y0 = g.y0, cap = g.cap;
  const fg = f.createLinearGradient(0, y0, 0, y0 + cap);
  fg.addColorStop(0, '#f2f3f2'); fg.addColorStop(0.3, '#c3c7ca'); fg.addColorStop(0.47, '#8a9096'); fg.addColorStop(0.5, '#565c63'); fg.addColorStop(0.62, '#7d848b'); fg.addColorStop(0.85, '#a7adb2'); fg.addColorStop(1, '#6a7076');
  f.fillStyle = fg; f.fillRect(0, 0, 2048, 1024);
  f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-atop';
  overlayTex(f, brushedTex(), 0.55, 'overlay', s * 1.2);
  // grime + rust blotches
  f.globalCompositeOperation = 'source-atop';
  overlayTex(f, grungeTex(), 0.55, 'multiply', 1.6 * s);
  f.globalCompositeOperation = 'source-atop';
  const R = rng(99); f.setTransform(s, 0, 0, s, ox, oy);
  for (let i = 0; i < 40; i++) {
    const x = g.x0 + R() * g.width, y = y0 + cap * (0.3 + R() * 0.75), r = 20 + R() * 60;
    const rg = f.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(${40 + R() * 40 | 0},${20 + R() * 10 | 0},10,${0.25 + R() * 0.3})`); rg.addColorStop(1, 'rgba(40,20,10,0)');
    f.fillStyle = rg; f.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // scratches (broad enough not to shimmer)
  f.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = g.x0 + R() * g.width, y = y0 + R() * cap, a = -0.5 + R() * 1.0 + (R() < 0.5 ? Math.PI / 2 : 0), len = 14 + R() * 60;
    f.strokeStyle = R() < 0.6 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'; f.lineWidth = 2 + R() * 1.5;
    f.beginPath(); f.moveTo(x, y); f.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); f.stroke();
  }
  f.setTransform(1, 0, 0, 1, 0, 0);
  // bevels: bright top-left lip, dark lower-right lip, soft inner chamfer
  f.drawImage(edgeBand(M, 4 * s, 5 * s, 'rgba(255,255,255,0.9)'), 0, 0);
  f.drawImage(edgeBand(M, 10 * s, 12 * s, 'rgba(255,255,255,0.18)'), 0, 0);
  f.drawImage(edgeBand(M, -4 * s, -5 * s, 'rgba(0,0,0,0.75)'), 0, 0);
  f.drawImage(edgeBand(M, -10 * s, -12 * s, 'rgba(0,0,0,0.22)'), 0, 0);
  l.drawImage(F, 0, 0);
  // the slash wound: wet red glow inside the cut
  const sl = g.slash, cut = mk(W, H), cc = cx2d(cut); cc.setTransform(s, 0, 0, s, ox, oy);
  cc.strokeStyle = '#4a0202'; cc.lineWidth = 11; cc.beginPath(); cc.moveTo(sl.A[0], sl.A[1]); cc.lineTo(sl.B[0], sl.B[1]); cc.stroke();
  cc.strokeStyle = '#b3120c'; cc.lineWidth = 3.5; cc.beginPath(); cc.moveTo(sl.A[0] - sl.nx * 2, sl.A[1] - sl.ny * 2); cc.lineTo(sl.B[0] - sl.nx * 2, sl.B[1] - sl.ny * 2); cc.stroke();
  cc.setTransform(1, 0, 0, 1, 0, 0); cc.globalCompositeOperation = 'destination-in'; cc.drawImage(S, 0, 0);
  l.drawImage(cut, 0, 0);
  // blood coat: sheet over the top edges + runs down the stems
  const BM = mk(W, H), bm = cx2d(BM); bm.setTransform(s, 0, 0, s, ox, oy); bm.fillStyle = '#fff';
  for (const e of g.sheets) {
    bm.beginPath(); bm.moveTo(e[0][0], y0 - 60);
    bm.lineTo(e[e.length - 1][0], y0 - 60);
    for (let i = e.length - 1; i > 0; i--) bm.quadraticCurveTo(e[i][0], e[i][1], (e[i][0] + e[i - 1][0]) / 2, (e[i][1] + e[i - 1][1]) / 2);
    bm.lineTo(e[0][0], e[0][1]);
    bm.closePath(); bm.fill();
  }
  for (const r of g.runs) {
    const w = r.w, n = 14, L = [], Rr = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = r.y0 + (r.y1 - r.y0) * t, wob = Math.sin(t * 5.2 + r.ph) * 2.2 * t + Math.sin(t * 13 + r.ph) * 0.8;
      const hw = (w / 2) * (1 - 0.22 * t) * (r.bulb ? 1 - 0.25 * t : 1);
      L.push([r.x + wob - hw, y]); Rr.push([r.x + wob + hw, y]);
    }
    bm.beginPath(); bm.moveTo(L[0][0], L[0][1] - 6);
    for (const p of L) bm.lineTo(p[0], p[1]);
    for (let i = Rr.length - 1; i >= 0; i--) bm.lineTo(Rr[i][0], Rr[i][1]);
    bm.lineTo(Rr[0][0], Rr[0][1] - 6); bm.closePath(); bm.fill();
    if (r.bulb) { const e = L[n], f = Rr[n]; bm.beginPath(); bm.ellipse((e[0] + f[0]) / 2, r.y1 + w * 0.15, w * 0.55, w * 0.68, 0, 0, Math.PI * 2); bm.fill(); }
  }
  // a few droplets spattered on the faces
  const R2 = rng(7);
  for (let i = 0; i < 60; i++) { const x = g.x0 + R2() * g.width, y = y0 + cap * (0.2 + R2() * 0.8), r = 2 + Math.pow(R2(), 3) * 9; bm.beginPath(); bm.arc(x, y, r, 0, Math.PI * 2); bm.fill(); }
  bm.setTransform(1, 0, 0, 1, 0, 0); bm.globalCompositeOperation = 'destination-in'; bm.drawImage(S, 0, 0);
  l.drawImage(wetBlood(BM, s, oy + y0 * s), 0, 0);
  // crisp final outline so the whole thing reads on any background
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 40 * s; ctx.shadowOffsetY = 16 * s;
  ctx.drawImage(L, 0, 0); ctx.restore();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L, 0, 0); ctx.restore();
  // tagline
  ctx.setTransform(s, 0, 0, s, ox, oy);
  const ty = 916, tc = 38;
  const tw = placeText(ctx, 'PHYSICS · GORE · SANDBOX', 1024, ty, tc, { weight: 'medium', track: 0.5, align: 'center', fill: '#d8d1c4' }, { shadow: '#000', sdy: 3, shadowAlpha: 1 });
  for (const sx of [-1, 1]) {
    const a = 1024 + sx * (tw / 2 + 34), b = 1024 + sx * (tw / 2 + 300);
    const rg = ctx.createLinearGradient(a, 0, b, 0); rg.addColorStop(0, '#b3140f'); rg.addColorStop(1, 'rgba(179,20,15,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(a, ty + tc / 2 - 4); ctx.lineTo(b, ty + tc / 2 - 1); ctx.lineTo(b, ty + tc / 2 + 1); ctx.lineTo(a, ty + tc / 2 + 4); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(a - sx * 2, ty + tc / 2); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#d01a12'; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
  }
}
function goreDrips(ctx, g, t) {
  const { s, ox, oy } = g; ctx.setTransform(s, 0, 0, s, ox, oy);
  for (const d of g.drips) {
    const p = Math.max(0, Math.min(1, (t - d.delay) / Math.max(0.05, (1 - d.delay) * d.speed)));
    const e = 1 - Math.pow(1 - p, 2.2); // eases out like a slowing drip
    if (e <= 0) continue;
    paintDrip(ctx, d.x, d.y0, d.w, d.len * e);
  }
}
export function drawGoreLab(canvas, opts = {}) {
  canvas = target(canvas, 2048, 1024);
  const layer = opts.layer || 'all', t = opts.drip ?? 1;
  const ctx = cx2d(canvas); if (opts.clear !== false) ctx.clearRect(0, 0, canvas.width, canvas.height);
  const g = goreGeom(canvas.width, canvas.height);
  if (layer === 'back' || layer === 'all') goreBack(ctx, canvas, g);
  if (layer === 'letters' || layer === 'all') { cx2d(canvas); goreLetters(ctx, canvas, g); }
  if (layer === 'drips' || layer === 'all') { cx2d(canvas); goreDrips(ctx, g, t); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}
// Geometry for animation: drips in canvas pixels {x, y, width, length, delay} (drawGoreLab handles 'drip' progress itself)
export function goreLabInfo(canvas) {
  const W = canvas ? canvas.width : 2048, H = canvas ? canvas.height : 1024, g = goreGeom(W, H);
  return {
    letters: { x: g.ox + g.x0 * g.s, y: g.oy + g.y0 * g.s, w: g.width * g.s, h: g.cap * g.s },
    drips: g.drips.map(d => ({ x: g.ox + d.x * g.s, y: g.oy + d.y0 * g.s, width: d.w * g.s, length: d.len * g.s, delay: d.delay })),
  };
}

// ================================================================= 4. MENU KIT
const UI = {
  bone: '#ddd6c8', boneDim: '#9d978c', red: '#c4140f', redHi: '#ff3b2a', redDk: '#5a0505',
  plate0: '#2d3137', plate1: '#1b1e22', plate2: '#101215', rim0: '#5d646c', rim1: '#202328',
};
function plateFill(ctx, y0, y1, tone = 1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, tone === 1 ? UI.plate0 : '#1d2024'); g.addColorStop(0.55, tone === 1 ? UI.plate1 : '#141619'); g.addColorStop(1, tone === 1 ? UI.plate2 : '#0c0d0f');
  return g;
}
function bloodFill(ctx, y0, y1, dark = false) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  if (dark) { g.addColorStop(0, '#4a0404'); g.addColorStop(1, '#250101'); }
  else { g.addColorStop(0, '#c0170f'); g.addColorStop(0.45, '#8c0a07'); g.addColorStop(1, '#4c0303'); }
  return g;
}
function texIn(ctx, shape, tex, alpha, op, scale) {
  ctx.save(); poly(ctx, shape); ctx.clip();
  const p = ctx.createPattern(tex, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]));
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op; ctx.fillStyle = p;
  const xs = shape.map(p => p[0]), ys = shape.map(p => p[1]);
  ctx.fillRect(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  ctx.restore();
}
function chevron(ctx, x, y, h, dir, color) { // solid arrowhead pointing dir (+1 right, -1 left)
  const w = h * 0.55, t = h * 0.32;
  poly(ctx, [[x - dir * w / 2, y - h / 2], [x - dir * w / 2 + dir * t, y - h / 2], [x + dir * w / 2, y], [x - dir * w / 2 + dir * t, y + h / 2], [x - dir * w / 2, y + h / 2], [x + dir * (w / 2 - t), y]]);
  ctx.fillStyle = color; ctx.fill();
}
function lockIcon(ctx, x, y, h, color) {
  ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = h * 0.14;
  ctx.beginPath(); ctx.arc(x, y - h * 0.12, h * 0.24, Math.PI, 0); ctx.lineTo(x + h * 0.24, y + h * 0.05); ctx.moveTo(x - h * 0.24, y + h * 0.05); ctx.lineTo(x - h * 0.24, y - h * 0.12); ctx.stroke();
  ctx.fillRect(x - h * 0.36, y, h * 0.72, h * 0.5);
  ctx.restore();
}
function fitCap(str, cap, maxW, opts) { const w = textWidth(str, cap, opts); return w > maxW && maxW > 0 ? Math.max(cap * 0.3, cap * maxW / w) : cap; }

export function drawButton(canvas, label = '', state = 'idle') {
  canvas = target(canvas, 1024, 192);
  const W = canvas.width, H = canvas.height, ctx = cx2d(canvas); ctx.clearRect(0, 0, W, H);
  const k = H / 192, hover = state === 'hover', press = state === 'press', dis = state === 'disabled', hot = hover || press;
  const compact = W / H < 3.2; // keyboard keys etc.: no accent tab, hash marks or chevrons
  const dy = press ? 4 * k : 0;
  const x0 = 16 * k, x1 = W - 16 * k, y0 = 14 * k + dy, y1 = H - 36 * k + dy;
  const cut = (compact ? 26 : 38) * k, sm = 9 * k;
  const shape = [[x0 + cut, y0], [x1 - sm, y0], [x1, y0 + sm], [x1, y1 - cut], [x1 - cut, y1], [x0 + sm, y1], [x0, y1 - sm], [x0, y0 + cut]];
  const inner = insetPoly(shape, 5 * k);
  // shadow / glow
  ctx.save();
  if (hover) { ctx.shadowColor = 'rgba(230,20,10,0.75)'; ctx.shadowBlur = 30 * k; }
  else if (!press) { ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 14 * k; ctx.shadowOffsetY = 6 * k; }
  poly(ctx, shape); ctx.fillStyle = '#000'; ctx.fill();
  ctx.restore();
  // rim
  const rim = ctx.createLinearGradient(0, y0, 0, y1);
  if (hot) { rim.addColorStop(0, press ? '#a3150f' : '#ff4a35'); rim.addColorStop(1, press ? '#3a0303' : '#7a0805'); }
  else if (dis) { rim.addColorStop(0, '#34383d'); rim.addColorStop(1, '#16181b'); }
  else { rim.addColorStop(0, UI.rim0); rim.addColorStop(1, UI.rim1); }
  poly(ctx, shape); ctx.fillStyle = rim; ctx.fill();
  // plate
  poly(ctx, inner); ctx.fillStyle = hot ? bloodFill(ctx, y0, y1, press) : plateFill(ctx, y0, y1, dis ? 0 : 1); ctx.fill();
  texIn(ctx, inner, brushedTex(), hot ? 0.22 : 0.3, 'overlay', k * 0.8);
  texIn(ctx, inner, grungeTex(), hot ? 0.35 : 0.25, 'multiply', k * 0.6);
  // top lip highlight + bottom shade
  ctx.save(); poly(ctx, inner); ctx.clip();
  const lip = ctx.createLinearGradient(0, y0, 0, y1);
  lip.addColorStop(0, hot ? 'rgba(255,200,190,0.35)' : 'rgba(255,255,255,0.16)'); lip.addColorStop(0.12, 'rgba(255,255,255,0)'); lip.addColorStop(0.8, 'rgba(0,0,0,0)'); lip.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = lip; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  if (press) { const ins = ctx.createLinearGradient(0, y0, 0, y0 + 30 * k); ins.addColorStop(0, 'rgba(0,0,0,0.6)'); ins.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = ins; ctx.fillRect(x0, y0, x1 - x0, 30 * k); }
  if (hover) { // glossy wet sheen band
    const gl = ctx.createLinearGradient(0, y0, 0, y1); gl.addColorStop(0.08, 'rgba(255,255,255,0)'); gl.addColorStop(0.18, 'rgba(255,220,210,0.22)'); gl.addColorStop(0.34, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  if (dis) { // faint hazard hatching
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 14 * k;
    for (let x = x0 - H; x < x1 + H; x += 40 * k) { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x + (y1 - y0), y0); ctx.stroke(); }
  }
  // decorative hash marks on the right
  ctx.fillStyle = hot ? 'rgba(0,0,0,0.3)' : dis ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
  if (!compact) for (let i = 0; i < 4; i++) { const hx = x1 - 150 * k + i * 22 * k; poly(ctx, [[hx, y1 - 20 * k], [hx + 10 * k, y1 - 20 * k], [hx + 34 * k, y0 + 20 * k], [hx + 24 * k, y0 + 20 * k]]); ctx.fill(); }
  ctx.restore();
  // left accent tab
  const ay0 = y0 + 26 * k, ay1 = y1 - 26 * k, ax = x0 + 26 * k;
  ctx.save();
  if (compact) { ctx.beginPath(); ctx.rect(0, 0, 0, 0); ctx.clip(); }
  if (hover) { ctx.shadowColor = 'rgba(255,80,60,0.9)'; ctx.shadowBlur = 16 * k; }
  poly(ctx, [[ax, ay0 + 6 * k], [ax + 6 * k, ay0], [ax + 12 * k, ay0], [ax + 12 * k, ay1], [ax, ay1]]);
  ctx.fillStyle = hover ? '#ffd7cf' : press ? '#ff6a55' : dis ? '#3a3e43' : UI.red; ctx.fill();
  ctx.restore();
  // label
  const cyL = (y0 + y1) / 2, avail = (x1 - x0) - (compact ? 60 : 240) * k;
  const cap = fitCap(label, (compact ? 72 : 60) * k, avail, { weight: 'bold', track: 0.16 });
  const col = hover ? '#ffffff' : press ? '#ffd9d2' : dis ? '#5c6066' : UI.bone;
  const tw = placeText(ctx, label, (x0 + x1) / 2, cyL - cap / 2, cap, { weight: 'bold', track: 0.16, align: 'center', fill: col },
    hover ? { glow: 'rgba(255,120,100,0.9)', glowBlur: 18 * k, shadow: '#2a0000', sdy: 4 * k, shadowAlpha: 0.9 } : { shadow: '#000', sdy: 4 * k, shadowAlpha: 0.85 });
  if (hot && !compact) {
    const ch = cap * 0.78, gx = tw / 2 + 48 * k;
    chevron(ctx, (x0 + x1) / 2 - gx, cyL, ch, 1, '#fff');
    chevron(ctx, (x0 + x1) / 2 + gx, cyL, ch, -1, '#fff');
  }
  if (dis && !compact) lockIcon(ctx, x1 - 60 * k, cyL - 10 * k, 40 * k, '#4c5056');
  // blood dripping from the bottom edge on hover
  if (hover) {
    const R = rng(hash(label) + 3);
    ctx.save(); ctx.beginPath(); ctx.rect(0, y1 - 4 * k, W, H); ctx.clip();
    for (let i = 0; i < 4; i++) {
      if (compact && i > 1) break;
      const x = compact ? x0 + cut + (0.15 + i * 0.5 + R() * 0.2) * (x1 - x0 - cut * 2) : x0 + cut + 40 * k + (i + R() * 0.8) / 4 * (x1 - x0 - cut * 2 - 80 * k), w = (13 + R() * 9) * k;
      paintDrip(ctx, x, y1 - 4 * k, w, (12 + R() * 22) * k);
    }
    ctx.restore();
  }
  return canvas;
}

export function drawPanel(canvas, title = '') {
  canvas = target(canvas, 1600, 1200);
  const W = canvas.width, H = canvas.height, ctx = cx2d(canvas); ctx.clearRect(0, 0, W, H);
  const k = Math.min(W / 1600, H / 1200);
  const m = 14 * k, cut = 54 * k;
  const outer = chamfer(m, m, W - 2 * m, H - 2 * m, cut, 14 * k, cut, 14 * k);
  const frame = insetPoly(outer, 22 * k);
  // drop shadow + rim
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 24 * k; ctx.shadowOffsetY = 8 * k; poly(ctx, outer); ctx.fillStyle = '#0b0c0e'; ctx.fill(); ctx.restore();
  const rg = ctx.createLinearGradient(0, m, 0, H - m); rg.addColorStop(0, '#5b626a'); rg.addColorStop(0.08, '#30353b'); rg.addColorStop(0.92, '#1c1f23'); rg.addColorStop(1, '#0e1012');
  poly(ctx, outer); ctx.fillStyle = rg; ctx.fill();
  texIn(ctx, outer, brushedTex(), 0.45, 'overlay', k);
  // rim bevel lines
  ctx.save(); poly(ctx, insetPoly(outer, 3 * k)); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2 * k; ctx.stroke(); ctx.restore();
  // inner recessed field
  poly(ctx, frame); ctx.fillStyle = '#000'; ctx.fill();
  const fi = insetPoly(frame, 4 * k);
  const fg = ctx.createLinearGradient(0, m, 0, H); fg.addColorStop(0, 'rgba(26,29,33,0.97)'); fg.addColorStop(1, 'rgba(12,13,15,0.97)');
  poly(ctx, fi); ctx.fillStyle = fg; ctx.fill();
  texIn(ctx, fi, grungeTex(), 0.35, 'multiply', k * 1.4);
  texIn(ctx, fi, brushedTex(), 0.12, 'overlay', k);
  // inner shadow along the top of the field
  ctx.save(); poly(ctx, fi); ctx.clip();
  const is = ctx.createLinearGradient(0, m + 22 * k, 0, m + 90 * k); is.addColorStop(0, 'rgba(0,0,0,0.65)'); is.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = is; ctx.fillRect(0, 0, W, m + 100 * k);
  // blood smear in the top-right corner of the field
  const R = rng(hash(title || 'panel'));
  ctx.globalAlpha = 0.55; splatter(ctx, R, W - 160 * k, 120 * k, 260 * k, 90, 14 * k, v => `rgba(${90 + v * 50 | 0},6,6,${0.4 + v * 0.5})`, 0.8);
  ctx.restore();
  // header
  let hy1 = m + 22 * k;
  if (title) {
    const hh = 172 * k; hy1 = m + 22 * k + hh;
    const hx0 = m + 22 * k, hx1 = W - m - 22 * k;
    ctx.save(); poly(ctx, fi); ctx.clip();
    const hg = ctx.createLinearGradient(0, m, 0, hy1); hg.addColorStop(0, 'rgba(48,52,58,0.9)'); hg.addColorStop(1, 'rgba(22,24,28,0.9)');
    ctx.fillStyle = hg; ctx.fillRect(hx0, m, hx1 - hx0, hy1 - m);
    texIn(ctx, [[hx0, m], [hx1, m], [hx1, hy1], [hx0, hy1]], brushedTex(), 0.4, 'overlay', k);
    ctx.restore();
    // red divider with saw-teeth hanging off it
    const dg = ctx.createLinearGradient(hx0, 0, hx1, 0); dg.addColorStop(0, '#d3170f'); dg.addColorStop(0.7, '#8a0b07'); dg.addColorStop(1, 'rgba(138,11,7,0.2)');
    ctx.fillStyle = dg; ctx.fillRect(hx0, hy1 - 3 * k, hx1 - hx0, 8 * k);
    ctx.fillStyle = '#8a0b07';
    for (let x = hx0 + 6 * k, i = 0; x < hx0 + 420 * k; x += 22 * k, i++) { poly(ctx, [[x, hy1 + 5 * k], [x + 16 * k, hy1 + 5 * k], [x + 4 * k, hy1 + 19 * k]]); ctx.fill(); }
    // accent block + title
    const tx = hx0 + 84 * k, cap = fitCap(title, 86 * k, hx1 - tx - 260 * k, { weight: 'bold', track: 0.14 });
    ctx.save(); ctx.shadowColor = 'rgba(255,40,30,0.6)'; ctx.shadowBlur = 14 * k;
    poly(ctx, [[hx0 + 30 * k, (m + 22 * k + hy1) / 2 - cap / 2 + 10 * k], [hx0 + 40 * k, (m + 22 * k + hy1) / 2 - cap / 2], [hx0 + 50 * k, (m + 22 * k + hy1) / 2 - cap / 2], [hx0 + 50 * k, (m + 22 * k + hy1) / 2 + cap / 2], [hx0 + 30 * k, (m + 22 * k + hy1) / 2 + cap / 2]]);
    ctx.fillStyle = '#e01a10'; ctx.fill(); ctx.restore();
    placeText(ctx, title, tx, (m + 22 * k + hy1) / 2 - cap / 2, cap, { weight: 'bold', track: 0.14, fill: UI.bone }, { shadow: '#000', sdy: 5 * k, shadowAlpha: 0.9 });
    // header hash marks
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < 6; i++) { const hx = hx1 - 210 * k + i * 26 * k; poly(ctx, [[hx, hy1 - 30 * k], [hx + 12 * k, hy1 - 30 * k], [hx + 44 * k, m + 52 * k], [hx + 32 * k, m + 52 * k]]); ctx.fill(); }
  }
  // corner brackets with bolts
  const br = 120 * k, bt = 26 * k;
  const corners = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    const diag = (sx === sy) ? cut : 14 * k;
    const p = [[cx + sx * diag, cy], [cx + sx * br, cy], [cx + sx * br, cy + sy * bt], [cx + sx * (diag + bt * 0.6), cy + sy * bt], [cx + sx * bt, cy + sy * (diag + bt * 0.6)], [cx + sx * bt, cy + sy * br], [cx, cy + sy * br], [cx, cy + sy * diag]];
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 10 * k; ctx.shadowOffsetY = 4 * k;
    const g = ctx.createLinearGradient(cx, cy, cx + sx * br, cy + sy * br); g.addColorStop(0, '#6d747c'); g.addColorStop(1, '#2a2e33');
    poly(ctx, p); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    texIn(ctx, p, brushedTex(), 0.4, 'overlay', k);
    poly(ctx, p); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2 * k; ctx.stroke();
    bolt(ctx, cx + sx * (br - 26 * k), cy + sy * bt * 0.5, 8 * k);
    bolt(ctx, cx + sx * bt * 0.5, cy + sy * (br - 26 * k), 8 * k);
  }
  return canvas;
}

export function drawCard(canvas, title = '', image = null, state = 'idle') {
  canvas = target(canvas, 768, 576);
  const W = canvas.width, H = canvas.height, ctx = cx2d(canvas); ctx.clearRect(0, 0, W, H);
  const k = Math.min(W / 768, H / 576), hover = state === 'hover', press = state === 'press', dis = state === 'disabled', hot = hover || press;
  const dy = press ? 4 * k : 0, m = 16 * k, cut = 36 * k;
  const outer = chamfer(m, m + dy, W - 2 * m, H - 2 * m, cut, 8 * k, cut, 8 * k);
  const inner = insetPoly(outer, 7 * k);
  ctx.save();
  if (hover) { ctx.shadowColor = 'rgba(230,20,10,0.75)'; ctx.shadowBlur = 30 * k; } else if (!press) { ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 18 * k; ctx.shadowOffsetY = 8 * k; }
  poly(ctx, outer); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  const rim = ctx.createLinearGradient(0, m, 0, H - m);
  if (hot) { rim.addColorStop(0, press ? '#a3150f' : '#ff4a35'); rim.addColorStop(1, press ? '#3a0303' : '#7a0805'); }
  else if (dis) { rim.addColorStop(0, '#34383d'); rim.addColorStop(1, '#16181b'); }
  else { rim.addColorStop(0, UI.rim0); rim.addColorStop(1, UI.rim1); }
  poly(ctx, outer); ctx.fillStyle = rim; ctx.fill();
  // picture
  const stripH = 112 * k, iy1 = H - m - stripH + dy;
  ctx.save(); poly(ctx, inner); ctx.clip();
  const ix0 = m, iy0 = m + dy, iw = W - 2 * m, ih = iy1 - iy0;
  if (image) {
    const nw = image.naturalWidth || image.videoWidth || image.width, nh = image.naturalHeight || image.videoHeight || image.height;
    const sc = Math.max(iw / nw, ih / nh);
    if (dis) ctx.filter = 'grayscale(1) brightness(0.45)';
    ctx.drawImage(image, ix0 + (iw - nw * sc) / 2, iy0 + (ih - nh * sc) / 2, nw * sc, nh * sc);
    ctx.filter = 'none';
  } else {
    const pg = ctx.createRadialGradient(W / 2, iy0 + ih * 0.45, 10 * k, W / 2, iy0 + ih / 2, W * 0.6); pg.addColorStop(0, '#2a2e33'); pg.addColorStop(1, '#0d0e10');
    ctx.fillStyle = pg; ctx.fillRect(ix0, iy0, iw, ih);
    ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 18 * k;
    for (let x = ix0 - ih; x < ix0 + iw; x += 52 * k) { ctx.beginPath(); ctx.moveTo(x, iy1); ctx.lineTo(x + ih, iy0); ctx.stroke(); }
    // reticle
    const rx = W / 2, ry = iy0 + ih / 2, rr = Math.min(iw, ih) * 0.2;
    ctx.strokeStyle = 'rgba(200,190,175,0.22)'; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(200,190,175,0.22)';
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.fillRect(rx + a * rr * 0.55 - (b ? 3 * k : 0) - (a < 0 ? rr * 0.75 : 0) * Math.abs(a), ry + b * rr * 0.55 - (a ? 3 * k : 0) - (b < 0 ? rr * 0.75 : 0) * Math.abs(b), a ? rr * 0.75 : 6 * k, b ? rr * 0.75 : 6 * k);
    ctx.fillStyle = '#b3140f'; ctx.beginPath(); ctx.arc(rx, ry, 9 * k, 0, Math.PI * 2); ctx.fill();
    placeText(ctx, 'NO PREVIEW', rx, ry + rr + 30 * k, 26 * k, { weight: 'medium', track: 0.4, align: 'center', fill: 'rgba(200,190,175,0.35)' });
  }
  // grade: vignette
  const vg = ctx.createLinearGradient(0, iy0, 0, iy1); vg.addColorStop(0, 'rgba(0,0,0,0.25)'); vg.addColorStop(0.3, 'rgba(0,0,0,0)'); vg.addColorStop(0.8, 'rgba(0,0,0,0.1)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg; ctx.fillRect(ix0, iy0, iw, ih);
  if (hover) { ctx.fillStyle = 'rgba(255,60,40,0.08)'; ctx.fillRect(ix0, iy0, iw, ih); }
  // name strip
  ctx.fillStyle = hot ? bloodFill(ctx, iy1, H - m + dy, press) : plateFill(ctx, iy1, H - m + dy, dis ? 0 : 1);
  ctx.fillRect(ix0, iy1, iw, stripH + 4 * k);
  const strip = [[ix0, iy1], [ix0 + iw, iy1], [ix0 + iw, iy1 + stripH], [ix0, iy1 + stripH]];
  texIn(ctx, strip, brushedTex(), hot ? 0.2 : 0.3, 'overlay', k * 0.8);
  ctx.fillStyle = hot ? '#ff5a45' : dis ? '#3a3e43' : '#b3140f'; ctx.fillRect(ix0, iy1, iw, 5 * k);
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(ix0, iy1 + 5 * k, iw, 2 * k);
  ctx.restore();
  const cap = fitCap(title, 46 * k, iw - 150 * k, { weight: 'bold', track: 0.14 });
  const ty = iy1 + (stripH - cap) / 2 + 3 * k;
  placeText(ctx, title, m + 44 * k, ty, cap, { weight: 'bold', track: 0.14, fill: hover ? '#fff' : press ? '#ffd9d2' : dis ? '#5c6066' : UI.bone }, hover ? { glow: 'rgba(255,120,100,0.8)', glowBlur: 14 * k, shadow: '#2a0000', sdy: 3 * k } : { shadow: '#000', sdy: 3 * k });
  // accent tab on the strip
  ctx.fillStyle = hover ? '#ffd7cf' : dis ? '#3a3e43' : UI.red; ctx.fillRect(m + 20 * k, ty, 9 * k, cap);
  if (hot) chevron(ctx, W - m - 44 * k, ty + cap / 2, cap * 0.8, 1, '#fff');
  if (dis) lockIcon(ctx, W - m - 50 * k, ty + cap * 0.4, 44 * k, '#5c6066');
  // corner brackets light up on hover
  if (hover) {
    ctx.save(); ctx.strokeStyle = '#ff4a35'; ctx.lineWidth = 6 * k; ctx.shadowColor = 'rgba(255,60,40,0.9)'; ctx.shadowBlur = 12 * k;
    const L = 60 * k, a = m + 14 * k, b = W - m - 14 * k, c = m + 14 * k + dy, d = iy1 - 14 * k;
    ctx.beginPath(); ctx.moveTo(b - L, c); ctx.lineTo(b, c); ctx.lineTo(b, c + L); ctx.moveTo(a, d - L); ctx.lineTo(a, d); ctx.lineTo(a + L, d); ctx.stroke();
    ctx.restore();
  }
  return canvas;
}

export function drawTip(canvas, text = '') {
  canvas = target(canvas, 1600, 224);
  const W = canvas.width, H = canvas.height, ctx = cx2d(canvas); ctx.clearRect(0, 0, W, H);
  const k = H / 224, m = 14 * k, cut = 30 * k;
  const shape = chamfer(m, m, W - 2 * m, H - 2 * m, cut, 8 * k, cut, 8 * k), inner = insetPoly(shape, 5 * k);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 14 * k; ctx.shadowOffsetY = 6 * k; poly(ctx, shape); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  const rim = ctx.createLinearGradient(0, m, 0, H - m); rim.addColorStop(0, UI.rim0); rim.addColorStop(1, UI.rim1);
  poly(ctx, shape); ctx.fillStyle = rim; ctx.fill();
  poly(ctx, inner); ctx.fillStyle = plateFill(ctx, m, H - m); ctx.fill();
  texIn(ctx, inner, brushedTex(), 0.3, 'overlay', k * 0.8); texIn(ctx, inner, grungeTex(), 0.25, 'multiply', k * 0.6);
  // TIP tag
  const tagW = 190 * k, tx0 = m + 5 * k, ty0 = m + 5 * k, ty1 = H - m - 5 * k;
  const tag = [[tx0 + cut - 4 * k, ty0], [tx0 + tagW, ty0], [tx0 + tagW - 22 * k, ty1], [tx0, ty1], [tx0, ty0 + cut - 4 * k]];
  poly(ctx, tag); ctx.fillStyle = bloodFill(ctx, ty0, ty1); ctx.fill();
  texIn(ctx, tag, brushedTex(), 0.2, 'overlay', k);
  placeText(ctx, 'TIP', tx0 + tagW / 2 - 10 * k, (ty0 + ty1) / 2 - 26 * k, 52 * k, { weight: 'bold', track: 0.16, align: 'center', fill: '#fff' }, { shadow: '#2a0000', sdy: 3 * k });
  // body text (system sans, wrapped, auto-shrunk)
  const bx = tx0 + tagW + 30 * k, bw = W - m - 40 * k - bx, bh = ty1 - ty0 - 30 * k;
  let size = 46 * k, lines;
  for (; size > 18 * k; size -= 2 * k) {
    ctx.font = `500 ${size}px ${SANS}`; lines = []; let cur = '';
    for (const word of String(text).split(/\s+/)) { const tst = cur ? cur + ' ' + word : word; if (ctx.measureText(tst).width > bw && cur) { lines.push(cur); cur = word; } else cur = tst; }
    if (cur) lines.push(cur);
    if (lines.length * size * 1.22 <= bh) break;
  }
  ctx.fillStyle = UI.bone; ctx.textBaseline = 'middle';
  const lh = size * 1.22, top = (ty0 + ty1) / 2 - (lines.length - 1) * lh / 2;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowOffsetY = 3 * k; ctx.shadowBlur = 2 * k;
  lines.forEach((ln, i) => ctx.fillText(ln, bx, top + i * lh)); ctx.restore();
  return canvas;
}
