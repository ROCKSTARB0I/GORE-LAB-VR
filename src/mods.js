// [v66] MODS (Atlas: "MOD SUPPORT!!!, mods can be downloaded from the phone"). Mods come from mod.io (game 15067) or,
// for modders testing their own, from a zip picked on a flat screen (the mod kit's preview: modkit/README.md).
// Content only: a mod is a zip with a mod.json and the things it lists. Nothing in a mod runs as code.
//   maps   (map JSON built with the same map kit our own maps use: floors, walls, doors, windows, boxes, lamps, props)
//   props  (GLB models: they turn up in the spawn gun's MODS page and on the phone, and can be put in a mod's maps)
//   music  (mp3 / m4a / ogg / wav: they join the MUSIC list)
//   textures (png / jpg pictures for a mod's own maps' floors and walls)
// Installed mods live on this device (IndexedDB 'goreLabMods'), each one switched on or off.
// main.js gives this module a host ({ addMap, dropMap, addProp, dropProp, addTrack, dropTrack, changed }) through boot().
import * as THREE from '../vendor/three.module.js';
import { WORLD_TEXTURES, addWorldTexture } from './mapkit.js?v=66';
import { PROP_KINDS, propParts, addPropKind, dropPropKind } from './props.js?v=66';

// ---------------------------------------------------------------- mod.io
// The game's read-only API key: mod.io makes it to be built into the game (it can only read public mods).
export const MODIO = { game: 15067, api: 'https://g-15067.modapi.io/v1', key: 'f3bdd0444d2f81eaf058d23a17b03e2c', page: 'https://mod.io/g/gore-lab' };
// what this device can take: a headset's memory is the limit
export const LIMIT = { download: 80e6, unzipped: 120e6, files: 600, file: 40e6, glb: 24e6, tris: 60000, maps: 6, props: 40, music: 6, textures: 24, ops: 6000, img: 1024 };
// no kids in Gore Lab (Atlas's rule): a mod that says it has children in it isn't shown and won't install
const KIDS = /\b((school|play|little|street|ghetto)?kids?|kiddies|kiddos?|(grand|school|step|man|wo|small|little|young)?child(ren|ish-looking)?|toddlers?|bab(y|ies)|infants?|newborns?|minors?|under-?age(d)?|pre-?teens?|tweens?|teens?|teenagers?|teenaged?|adolescents?|loli(con)?|shota(con)?|school ?(girls?|boys?|kids?|uniform)|(little|young|baby|small) ?(girls?|boys?|ones?)|youngsters?|juveniles?|kindergarten(ers?)?|nursery|daycare|day-care|elementary|middle ?school(ers?)?|high ?school(ers?)?|cub scouts?|girl scouts?|boy scouts?|([1-9]|1[0-7]) ?-?((years?|yrs?) ?-?old|yo))\b/i;
export const kidFree = (...s) => !s.some(t => t && KIDS.test(String(t)));

const q = o => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
async function api(path, params = {}) {
  const r = await fetch(MODIO.api + path + '?' + q({ api_key: MODIO.key, ...params }));
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.error?.message || 'mod.io said ' + r.status);
  return j;
}
const pickLogo = l => l?.thumb_320x180 || l?.thumb_640x360 || l?.original || null;
function slim(m) {
  return {
    id: m.id, name: String(m.name ?? '').slice(0, 60), summary: String(m.summary ?? '').slice(0, 300), author: m.submitted_by?.username ?? '',
    logo: pickLogo(m.logo), images: (m.media?.images ?? []).slice(0, 6).map(i => i.thumb_320x180 || i.original).filter(Boolean),
    desc: String(m.description_plaintext ?? '').slice(0, 3000), tags: (m.tags ?? []).map(t => t.name),
    downloads: m.stats?.downloads_total ?? 0, rating: m.stats?.ratings_display_text ?? '', updated: m.date_updated ?? 0,
    file: m.modfile?.id ? { id: m.modfile.id, size: m.modfile.filesize ?? 0, url: m.modfile.download?.binary_url, version: m.modfile.version ?? '' } : null,
  };
}
// the list: sort 'popular' | 'new'; q (search words); tag (one of the game's tags)
export async function browse({ sort = 'popular', q: words = '', tag = '', offset = 0, limit = 20 } = {}) {
  const j = await api('/games/' + MODIO.game + '/mods', { _sort: sort === 'new' ? '-date_live' : '-popular', _q: words.trim() || null, tags: tag || null, _offset: offset, _limit: limit });
  const list = (j.data ?? []).map(slim).filter(m => kidFree(m.name, m.summary, m.desc, m.tags.join(' ')));
  return { list, total: j.result_total ?? list.length, offset };
}
export async function getMod(id) { return slim(await api('/games/' + MODIO.game + '/mods/' + id)); }
let TAGS = null;
export async function gameTags() { if (TAGS) return TAGS; try { const j = await api('/games/' + MODIO.game); TAGS = (j.tag_options ?? []).filter(t => !t.hidden).flatMap(t => t.tags); } catch { TAGS = []; } return TAGS; }

// a picture from the web for the phone (mod.io's thumbnails allow it)
const PICS = new Map();
export function picture(url) {
  if (!url) return null; let p = PICS.get(url);
  if (!p) { p = { img: null }; PICS.set(url, p); fetch(url).then(r => r.ok ? r.blob() : null).then(b => b && createImageBitmap(b)).then(i => { p.img = i; onChange(); }).catch(() => {}); if (PICS.size > 120) PICS.delete(PICS.keys().next().value); }
  return p.img;
}

// ---------------------------------------------------------------- the zip
async function inflate(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
const cleanPath = s => { const p = s.replace(/\\/g, '/').replace(/^\.?\//, '').split('/').filter(x => x && x !== '.'); if (p.includes('..')) return null; return p.join('/'); };
export async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), N = buf.byteLength;
  let e = -1; for (let i = N - 22; i >= Math.max(0, N - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('That isn\'t a zip file');
  const n = dv.getUint16(e + 10, true), cd = dv.getUint32(e + 16, true);
  if (cd === 0xffffffff || n === 0xffff) throw new Error('Zip64 files aren\'t supported: make a smaller zip');
  if (n > LIMIT.files) throw new Error('Too many files in the zip (' + n + ')');
  const out = {}, td = new TextDecoder(); let p = cd, total = 0;
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('The zip is damaged');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const raw = td.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (raw.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store)/.test(raw)) continue;
    if (flags & 1) throw new Error('The zip has a password: save it without one');
    const name = cleanPath(raw); if (!name) continue;
    if (usize > LIMIT.file) throw new Error(name + ' is too big');
    if ((total += usize) > LIMIT.unzipped) throw new Error('The mod is too big once unzipped');
    if (dv.getUint32(lho, true) !== 0x04034b50) throw new Error('The zip is damaged');
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), data = u8.subarray(start, start + csize);
    if (method === 0) out[name] = data.slice();
    else if (method === 8) out[name] = await inflate(data);
    else throw new Error(name + ' is packed a way the game can\'t read (use normal zip)');
  }
  // the mod's own folder: wherever its mod.json is (a zip of the folder, or of what's in it)
  const mj = Object.keys(out).filter(k => k.split('/').pop().toLowerCase() === 'mod.json').sort((a, b) => a.length - b.length)[0];
  if (!mj) throw new Error('No mod.json in the zip (see the mod kit)');
  const root = mj.slice(0, mj.length - 'mod.json'.length), files = {};
  for (const [k, v] of Object.entries(out)) if (k.startsWith(root)) files[k.slice(root.length)] = v;
  return files;
}

// ---------------------------------------------------------------- what's installed (on this device)
const DB = { p: null };
function db() { return DB.p ??= new Promise((ok, no) => { const r = indexedDB.open('goreLabMods', 1); r.onupgradeneeded = () => r.result.createObjectStore('mods', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function dbDo(mode, fn) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('mods', mode), s = t.objectStore('mods'), r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); }
export const MODS = { list: [], loaded: false, busy: null, progress: 0, err: '', live: new Map() };   // list: [{ id, name, ..., enabled }], live: id -> what it put in the game
let HOST = null; const listeners = new Set();
export const onChange = (f) => { if (typeof f === 'function') { listeners.add(f); return; } for (const l of listeners) try { l(); } catch (e) { console.error(e); } };

// main.js: the game's side (and loads what's switched on)
export async function boot(host) {
  HOST = host;
  try { const all = await dbDo('readonly', s => s.getAll()); MODS.list = (all ?? []).map(r => ({ ...r, files: undefined })).sort((a, b) => (a.name > b.name ? 1 : -1)); }
  catch (e) { console.warn('mods: no storage', e); MODS.list = []; }
  MODS.loaded = true;
  for (const m of MODS.list) if (m.enabled) await activate(m.id).catch(e => { m.err = e.message; console.warn('mod', m.name, e); });
  HOST?.changed?.(); onChange();
}
// download from mod.io and install. m: from browse/getMod
export async function install(m) {
  if (MODS.busy) throw new Error('Wait for the other download');
  if (!kidFree(m.name, m.summary, m.desc, (m.tags ?? []).join(' '))) throw new Error('This mod can\'t be installed');
  if (!m.file?.url) throw new Error('This mod has no file yet');
  if (m.file.size > LIMIT.download) throw new Error('Too big for this device (' + mb(m.file.size) + ')');
  MODS.busy = m.id; MODS.progress = 0; MODS.err = ''; onChange();
  try {
    const r = await fetch(m.file.url); if (!r.ok) throw new Error('Download failed (' + r.status + ')');
    const len = +r.headers.get('content-length') || m.file.size || 0, rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (got > LIMIT.download) throw new Error('Too big for this device'); MODS.progress = len ? Math.min(0.97, got / len) : 0.5; onChange(); }
    const buf = await new Blob(parts).arrayBuffer();
    let logo = null; try { if (m.logo) logo = await (await fetch(m.logo)).blob(); } catch { /* no picture */ }
    await store({ id: m.id, name: m.name, summary: m.summary, author: m.author, version: m.file.id, versionName: m.file.version, size: buf.byteLength, updated: m.updated, logo, local: false }, buf);
    MODS.progress = 1;
  } catch (e) { MODS.err = e.message; throw e; }
  finally { MODS.busy = null; onChange(); }
}
// a zip picked from this computer (a modder testing): id 'local-' + its name
export async function sideload(file) {
  MODS.busy = 'local'; MODS.err = ''; onChange();
  try {
    const buf = await file.arrayBuffer(), files = await unzip(buf), man = parseManifest(files);
    const id = 'local-' + (man.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'mod');
    if (MODS.live.has(id)) deactivate(id);
    await store({ id, name: man.name, summary: man.summary ?? 'Loaded from this computer', author: man.author ?? '', version: Date.now(), size: buf.byteLength, updated: Date.now() / 1000 | 0, logo: null, local: true }, buf, files);
    return id;
  } catch (e) { MODS.err = e.message; throw e; }
  finally { MODS.busy = null; onChange(); }
}
async function store(info, buf, files) {
  files ??= await unzip(buf);
  const man = parseManifest(files);
  if (!kidFree(man.name, man.summary, JSON.stringify(man), ...Object.entries(files).filter(([p]) => /\.(json|txt|md)$/i.test(p)).map(([, b]) => new TextDecoder().decode(b).slice(0, 400000)))) throw new Error('This mod can\'t be installed');
  const rec = { ...info, name: info.name || man.name, manifest: man, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new Blob([v])])), enabled: true, added: Date.now() };
  if (MODS.live.has(rec.id)) deactivate(rec.id);
  await dbDo('readwrite', s => s.put(rec));
  const i = MODS.list.findIndex(x => x.id === rec.id), slimRec = { ...rec, files: undefined };
  if (i >= 0) MODS.list[i] = slimRec; else MODS.list.push(slimRec);
  await activate(rec.id).catch(e => { slimRec.err = e.message; throw e; });
  HOST?.changed?.(); onChange();
}
export async function setEnabled(id, on) {
  const m = MODS.list.find(x => x.id === id); if (!m) return;
  m.enabled = !!on; m.err = '';
  try { const r = await dbDo('readonly', s => s.get(id)); if (r) { r.enabled = m.enabled; await dbDo('readwrite', s => s.put(r)); } } catch { /* kept for now */ }
  if (on) await activate(id).catch(e => { m.err = e.message; }); else deactivate(id);
  HOST?.changed?.(); onChange();
}
export async function remove(id) {
  deactivate(id); MODS.list = MODS.list.filter(x => x.id !== id);
  try { await dbDo('readwrite', s => s.delete(id)); } catch { /* fine */ }
  HOST?.changed?.(); onChange();
}
export const installed = id => MODS.list.find(x => x.id === id);
export const mb = n => (n / 1e6 < 0.1 ? '<0.1' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0)) + ' MB';

// ---------------------------------------------------------------- mod.json
const str = (v, n = 60, d = '') => typeof v === 'string' ? v.slice(0, n) : d;
const num = (v, a, b, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'x';
function parseManifest(files) {
  let j; try { j = JSON.parse(new TextDecoder().decode(files['mod.json'])); } catch (e) { throw new Error('mod.json isn\'t valid JSON: ' + e.message); }
  if (!j || typeof j !== 'object') throw new Error('mod.json is empty');
  const has = p => typeof p === 'string' && files[cleanPath(p) ?? ''];
  const man = { format: 1, name: str(j.name, 60, 'Unnamed mod'), summary: str(j.summary, 300), author: str(j.author, 40), logo: has(j.logo) ? cleanPath(j.logo) : null, maps: [], props: [], music: [], textures: {} };
  for (const m of [].concat(j.maps ?? []).slice(0, LIMIT.maps)) { const f = typeof m === 'string' ? m : m?.file; if (has(f)) man.maps.push({ file: cleanPath(f) }); else throw new Error('mod.json lists a map that isn\'t in the zip: ' + f); }
  for (const p of [].concat(j.props ?? []).slice(0, LIMIT.props)) {
    if (!has(p?.model)) throw new Error('mod.json lists a prop model that isn\'t in the zip: ' + p?.model);
    if (!/\.glb$/i.test(p.model)) throw new Error('Prop models must be .glb files: ' + p.model);
    man.props.push({ name: str(p.name, 40, p.model.split('/').pop().replace(/\.glb$/i, '')), model: cleanPath(p.model), size: p.size == null ? null : num(p.size, 0.03, 4, null), scale: num(p.scale, 0.001, 100, 1), mass: p.mass == null ? null : num(p.mass, 0.05, 300, null), sharp: !!p.sharp, spin: num(p.turn, -360, 360, 0) });
  }
  for (const t of [].concat(j.music ?? []).slice(0, LIMIT.music)) {
    if (!has(t?.file)) throw new Error('mod.json lists music that isn\'t in the zip: ' + t?.file);
    man.music.push({ name: str(t.name, 40, t.file.split('/').pop()), file: cleanPath(t.file), loop: t.loop !== false, gain: num(t.volume, 0.05, 2, 1) });
  }
  for (const [k, t] of Object.entries(j.textures ?? {}).slice(0, LIMIT.textures)) {
    const f = typeof t === 'string' ? t : t?.file; if (!has(f)) throw new Error('mod.json lists a texture that isn\'t in the zip: ' + f);
    man.textures[slug(k)] = { file: cleanPath(f), metres: num(t?.metres ?? t?.size, 0.1, 20, 2) };
  }
  if (!man.maps.length && !man.props.length && !man.music.length) throw new Error('mod.json has no maps, props or music in it');
  return man;
}

// ---------------------------------------------------------------- putting a mod in the game / taking it out
async function activate(id) {
  if (MODS.live.has(id)) return;
  const rec = await dbDo('readonly', s => s.get(id)); if (!rec) throw new Error('Not on this device any more');
  const man = rec.manifest, F = rec.files, tag = 'mod' + String(id).replace(/[^a-z0-9]/gi, '').slice(0, 24), live = { maps: [], props: [], tracks: [], kinds: {} };
  MODS.live.set(id, live);
  const pic = rec.logo ?? (man.logo ? F[man.logo] : null), slimRec = MODS.list.find(x => x.id === id);
  if (pic && slimRec && !slimRec.thumb) slimRec.thumb = URL.createObjectURL(pic);
  try {
    // textures first (maps use them by name)
    const tex = {};
    for (const [k, t] of Object.entries(man.textures)) {
      const bmp = await createImageBitmap(F[t.file]).catch(() => null); if (!bmp) continue;
      const px = 1 << Math.max(6, Math.min(10, Math.round(Math.log2(Math.max(bmp.width, bmp.height)))));
      const name = tag + '_' + k; addWorldTexture(name, t.metres, px, (g, w, h) => g.drawImage(bmp, 0, 0, w, h)); tex[k] = name;
    }
    for (const [i, p] of man.props.entries()) {
      const kind = tag + '_p' + i + '_' + slug(p.name), parts = await loadGLB(await F[p.model].arrayBuffer(), p);
      HOST?.addProp?.(kind, { name: p.name, cat: 'mod', loose: true, mass: p.mass ?? parts.mass, hit: p.sharp ? 'sharp' : 'blunt', mod: id }, parts);
      live.props.push(kind); live.kinds[slug(p.name)] = kind;
    }
    for (const [i, m] of man.maps.entries()) {
      let j; try { j = JSON.parse(await F[m.file].text()); } catch (e) { throw new Error(m.file + ' isn\'t valid JSON: ' + e.message); }
      // its still models (statues, cars, trees), read now so the map builds in one go
      const models = new Map();
      for (const o of Array.isArray(j?.build) ? j.build : []) {
        if (!Array.isArray(o) || o[0] !== 'model') continue; const opt = o.find(v => v && typeof v === 'object' && !Array.isArray(v)) ?? {}, mk = modelKey(o[1], o[6], opt.size);
        if (models.has(mk) || models.size >= 24) continue; const f = cleanPath(String(o[1]));
        if (!F[f] || !/\.glb$/i.test(f)) { models.set(mk, null); continue; }
        models.set(mk, await merged(await F[f].arrayBuffer(), { scale: num(o[6], 0.001, 100, 1), size: opt.size == null ? null : num(opt.size, 0.05, 60, null), max: 60 }).catch(e => { console.warn('mod model', f, e.message); return null; }));
      }
      const def = mapDef(j, { key: tag + '_m' + i, mod: id, modName: man.name, tex, kinds: live.kinds, models, thumb: slimRec?.thumb ?? null });
      HOST?.addMap?.(def); live.maps.push(def.key);
    }
    for (const t of man.music) { const tr = { name: t.name, mod: id, loop: t.loop, gain: t.gain, blob: F[t.file] }; HOST?.addTrack?.(tr); live.tracks.push(tr); }
  } catch (e) { deactivate(id); throw e; }
}
function deactivate(id) {
  const live = MODS.live.get(id); if (!live) return;
  for (const k of live.maps) HOST?.dropMap?.(k);
  for (const k of live.props) HOST?.dropProp?.(k);
  for (const t of live.tracks) HOST?.dropTrack?.(t);
  MODS.live.delete(id);
}
// every mod prop in the game now: [{ kind, name, mod }]
export function liveProps() { const out = []; for (const [id, l] of MODS.live) for (const k of l.props) out.push({ kind: k, name: PROP_KINDS[k]?.name ?? k, mod: id }); return out; }

// ---------------------------------------------------------------- GLB models (our own reader: meshes, colours, one picture)
const CT = { 5120: [1, 'getInt8', 127], 5121: [1, 'getUint8', 255], 5122: [2, 'getInt16', 32767], 5123: [2, 'getUint16', 65535], 5125: [4, 'getUint32', 0], 5126: [4, 'getFloat32', 0] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
export async function readGLB(buf) {
  if (buf.byteLength > LIMIT.glb) throw new Error('Model too big');
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('Not a GLB model (export as glTF binary, .glb)');
  let p = 12, J = null, bin = null;
  while (p + 8 <= buf.byteLength) { const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true); if (type === 0x4e4f534a) J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p + 8, len))); else if (type === 0x004e4942) bin = new Uint8Array(buf, p + 8, len); p += 8 + len; }
  if (!J) throw new Error('The model is damaged');
  const ext = J.extensionsRequired ?? []; if (ext.length) throw new Error('The model needs ' + ext.join(', ') + ': export it without compression');
  const bufs = (J.buffers ?? []).map((b, i) => { if (i === 0 && !b.uri) return bin; if (b.uri?.startsWith('data:')) { const s = atob(b.uri.split(',')[1]); return Uint8Array.from(s, c => c.charCodeAt(0)); } throw new Error('The model uses outside files: export as a single .glb'); });
  const view = i => { const v = J.bufferViews[i], b = bufs[v.buffer ?? 0]; return { b, off: b.byteOffset + (v.byteOffset ?? 0), len: v.byteLength, stride: v.byteStride ?? 0 }; };
  const acc = (i, asIndex) => {
    const a = J.accessors[i]; if (a.sparse) throw new Error('The model uses sparse data: export it plain');
    const n = NC[a.type], [bs, get, nm] = CT[a.componentType], cnt = a.count, out = asIndex ? new Uint32Array(cnt) : new Float32Array(cnt * n);
    if (a.bufferView == null) return out;
    const v = view(a.bufferView), d = new DataView(v.b.buffer), st = v.stride || n * bs, base = v.off + (a.byteOffset ?? 0), k = a.normalized && nm ? 1 / nm : 1;
    for (let e = 0; e < cnt; e++) for (let c = 0; c < n; c++) out[e * n + c] = d[get](base + e * st + c * bs, true) * k;
    return out;
  };
  const image = async i => { const im = J.images?.[i]; if (!im) return null; let blob; if (im.bufferView != null) { const v = view(im.bufferView); blob = new Blob([v.b.slice(v.off - v.b.byteOffset, v.off - v.b.byteOffset + v.len)], { type: im.mimeType ?? 'image/png' }); } else if (im.uri?.startsWith('data:')) blob = await (await fetch(im.uri)).blob(); else return null; return createImageBitmap(blob).catch(() => null); };
  // each primitive, in model space
  const prims = [], m4 = new THREE.Matrix4(), walk = (ni, parent) => {
    const nd = J.nodes[ni], m = new THREE.Matrix4();
    if (nd.matrix) m.fromArray(nd.matrix); else m.compose(new THREE.Vector3(...(nd.translation ?? [0, 0, 0])), new THREE.Quaternion(...(nd.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(nd.scale ?? [1, 1, 1])));
    const w = parent.clone().multiply(m);
    if (nd.mesh != null) for (const pr of J.meshes[nd.mesh].primitives) if ((pr.mode ?? 4) === 4 && pr.attributes.POSITION != null) prims.push({ pr, m: w });
    for (const c of nd.children ?? []) walk(c, w);
  };
  const sc = J.scenes?.[J.scene ?? 0]; for (const ni of sc?.nodes ?? (J.nodes ?? []).map((_, i) => i)) walk(ni, m4);
  return { J, prims, acc, image };
}
// one merged shape (position, normal, uv, color), centred, and its picture (several pictures go side by side in one)
async function merged(buf, o = {}) {
  const { J, prims, acc, image } = await readGLB(buf);
  let tris = 0; for (const { pr } of prims) tris += (pr.indices != null ? J.accessors[pr.indices].count : J.accessors[pr.attributes.POSITION].count) / 3;
  if (!prims.length) throw new Error('The model has no meshes');
  if (tris > LIMIT.tris) throw new Error('The model has too many triangles (' + (tris | 0) + ', most is ' + LIMIT.tris + ')');
  // the pictures used (base colour), in an atlas if more than one
  const texOf = pr => { const mt = J.materials?.[pr.material]; const t = mt?.pbrMetallicRoughness?.baseColorTexture; return t ? J.textures?.[t.index]?.source ?? null : null; };
  const srcs = [...new Set(prims.map(p => texOf(p.pr)).filter(s => s != null))], imgs = [];
  for (const s of srcs.slice(0, 16)) imgs.push(await image(s));
  const nCell = Math.ceil(Math.sqrt(Math.max(1, imgs.length))), cell = imgs.length > 1 ? Math.floor(LIMIT.img / nCell) : LIMIT.img;
  let map = null;
  if (imgs.some(Boolean)) {
    const c = document.createElement('canvas'), one = imgs.length === 1 ? imgs[0] : null, sz = one ? Math.min(LIMIT.img, 1 << Math.round(Math.log2(Math.max(one.width, one.height)))) : cell * nCell;
    c.width = c.height = sz; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, sz, sz);
    imgs.forEach((im, i) => { if (im) g.drawImage(im, (i % nCell) * (one ? sz : cell), Math.floor(i / nCell) * (one ? sz : cell), one ? sz : cell, one ? sz : cell); });
    map = new THREE.CanvasTexture(c); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; if (one) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  }
  const P = [], N = [], U = [], Cc = [], nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const { pr, m } of prims) {
    const pos = acc(pr.attributes.POSITION), nor = pr.attributes.NORMAL != null ? acc(pr.attributes.NORMAL) : null, uv = pr.attributes.TEXCOORD_0 != null ? acc(pr.attributes.TEXCOORD_0) : null;
    const colA = pr.attributes.COLOR_0 != null ? acc(pr.attributes.COLOR_0) : null, cn = colA ? NC[J.accessors[pr.attributes.COLOR_0].type] : 0;
    const mt = J.materials?.[pr.material], f = mt?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1], ti = srcs.indexOf(texOf(pr)), hasT = ti >= 0 && map;
    const idx = pr.indices != null ? acc(pr.indices, true) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    nm.getNormalMatrix(m); const flip = m.determinant() < 0;
    const cu = hasT && imgs.length > 1 ? (ti % nCell) / nCell : 0, cv = hasT && imgs.length > 1 ? Math.floor(ti / nCell) / nCell : 0, cs = hasT && imgs.length > 1 ? 1 / nCell : 1;
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const tri = flip ? [idx[t], idx[t + 2], idx[t + 1]] : [idx[t], idx[t + 1], idx[t + 2]];
      for (const i of tri) {
        v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(m); P.push(v.x, v.y, v.z);
        if (nor) { v.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); } else N.push(0, 0, 0);
        if (hasT && uv) { let a = uv[i * 2], b = uv[i * 2 + 1]; if (imgs.length > 1) { a = cu + (a - Math.floor(a)) * cs; b = cv + (b - Math.floor(b)) * cs; } U.push(a, b); }
        else U.push(hasT ? 0.5 : 0.999, hasT ? 0.5 : 0.999);   // (no picture on this part: a white corner)
        const k = colA ? [colA[i * cn], colA[i * cn + 1], colA[i * cn + 2]] : [1, 1, 1];
        Cc.push(f[0] * k[0], f[1] * k[1], f[2] * k[2]);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  if (!prims.every(p => p.pr.attributes.NORMAL != null)) geo.computeVertexNormals();
  // the size it should be: longest side o.size metres, or o.scale times what it was made at; turned o.spin degrees
  geo.computeBoundingBox(); const s0 = geo.boundingBox.getSize(new THREE.Vector3()), longest = Math.max(s0.x, s0.y, s0.z) || 1;
  let k = o.size ? o.size / longest : (o.scale ?? 1); k = Math.min(k, (o.max ?? 4) / longest); k = Math.max(k, 0.03 / longest);
  geo.scale(k, k, k); if (o.spin) geo.rotateY(o.spin * Math.PI / 180);
  geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-c.x, -c.y, -c.z); geo.computeBoundingBox(); geo.computeBoundingSphere();
  if (!map) { const cv = document.createElement('canvas'); cv.width = cv.height = 4; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); map = new THREE.CanvasTexture(cv); }
  return { geo, map, tris: tris | 0 };
}
async function loadGLB(buf, o) {
  const { geo, map, tris } = await merged(buf, o);
  const half = geo.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const mat = new THREE.MeshPhongMaterial({ map, vertexColors: true, shininess: 30, specular: 0x262626 }); mat.name = 'kit:modprop';
  const vol = 8 * half.x * half.y * half.z, mass = Math.min(120, Math.max(0.2, vol * 260));
  return { parts: [{ geo, mat }], half, levels: null, cols: null, light: null, tris, mass };
}

// ---------------------------------------------------------------- mod maps: JSON into a map kit build
const AMBS = ['wind', 'city', 'birds', 'crickets', 'basement', 'camp', 'club', 'forest', 'lab', 'warehouse'];
const LIGHT = {   // the look of the place: sky / hemisphere / sun for people and weapons; ambient and far sun for the bake
  day: { bg: 0x9cc8ea, hemi: [0xffffff, 0x8a8f98, 2.1], sun: [0xfff3d8, 1.8], amb: [0xb8c8e0, 0.46], ref: 1.0, far: [45, 120, 75, 0xfff0d8, 26000, 1000], fog: [0xa8c8e4, 40, 175] },
  dusk: { bg: 0x3a2a3a, hemi: [0xffc8a0, 0x302a34, 1.5], sun: [0xff9a60, 1.1], amb: [0x8a6a70, 0.3], ref: 0.7, far: [-120, 60, -80, 0xff9a60, 18000, 1000], fog: [0x4a3440, 30, 150] },
  night: { bg: 0x070914, hemi: [0x9fb0ff, 0x1c1e2c, 1.25], sun: [0xbfd0ff, 0.85], amb: [0x6a7aaa, 0.23], ref: 0.5, far: [-140, 220, -220, 0x8ea8dc, 52000, 1000], fog: [0x0b1022, 34, 165] },
  indoor: { bg: 0x20242b, hemi: [0xf0f4ff, 0x8a8f99, 2.05], sun: [0xffffff, 1.15], amb: [0x8c98b0, 0.15], ref: 0.62, far: null, fog: null },
  dark: { bg: 0x0a0a0c, hemi: [0xb0b8d0, 0x202024, 1.1], sun: [0xc8d0e0, 0.5], amb: [0x5a6478, 0.06], ref: 0.45, far: null, fog: null },
};
const hex = (v, d) => { if (typeof v === 'number' && Number.isFinite(v)) return v & 0xffffff; if (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v.trim())) return parseInt(v.trim().replace('#', ''), 16); return d; };
// things dropped about an area, each on whatever's under it (the floor, a slab, a table)
function scatterOn(k, x0, z0, x1, z1, kinds, count) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
  for (let i = 0, tries = 0; i < count && tries < count * 25; tries++) {
    const kind = kinds[(k.r() * kinds.length) | 0], hh = propParts(kind).half, ry = k.r() * Math.PI * 2, c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    const hx = hh.x * c + hh.z * s, hz = hh.x * s + hh.z * c; if (bx - ax < hx * 2 || bz - az < hz * 2) continue;
    const x = ax + hx + (bx - ax - hx * 2) * k.r(), z = az + hz + (bz - az - hz * 2) * k.r(), y = floorAt(k, x, z);
    if (!k.free(x, z, hx, hz, y, y + hh.y * 2, 0.03)) continue;
    k.place(kind, x, y, z, ry); i++;
  }
}
// what a light hangs from: the lowest thing overhead (a roof slab), else the ceiling, else (outdoors) a lamp-post height
function roofAt(k, x, z, d) { let y = Infinity; for (const b of k.boxes ?? []) if (b.min && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.min.y > 1.8 && b.min.y < y) y = b.min.y; return y < Infinity ? y : d; }
// where a prop sits: the highest surface under any roof there (so things in a roofed room land on its floor, not its roof)
const floorAt = (k, x, z) => k.top(x, z, roofAt(k, x, z, 40) - 0.01);
const modelKey = (f, sc, sz) => cleanPath(String(f)) + '|' + num(sc, 0.001, 100, 1) + '|' + (sz ?? '');
export function mapDef(j, ctx) {
  if (!j || typeof j !== 'object') throw new Error('A map file is empty');
  const size = num(j.size, 8, 80, 20), half = size / 2, outdoor = j.ceiling == null || j.ceiling === false, ceil = outdoor ? 12 : num(j.ceiling, 2.2, 14, 3), L = LIGHT[j.light] ?? LIGHT[outdoor ? 'day' : 'indoor'];
  const ops = Array.isArray(j.build) ? j.build.slice(0, LIMIT.ops) : [], R = half * 1.5;
  const X = v => num(v, -R, R, 0), Y = v => num(v, -2, 40, 0), H = v => num(v, 0.05, 40, ceil);
  const mat = (v, d) => { const s = slug(v ?? ''); if (ctx.tex[s]) return ctx.tex[s]; return WORLD_TEXTURES.includes(v) ? v : d; };
  const kind = v => { if (typeof v !== 'string') return null; if (ctx.kinds[slug(v)]) return ctx.kinds[slug(v)]; return PROP_KINDS[v] && PROP_KINDS[v].cat !== 'mod' ? v : null; };
  const deg = v => num(v, -3600, 3600, 0) * Math.PI / 180;
  const start = Array.isArray(j.start) ? [X(j.start[0]), X(j.start[1]), deg(j.start[2])] : [0, half * 0.5, 0];
  const spots = (Array.isArray(j.dummies) ? j.dummies : [[-1.5, -2], [0.5, -3], [2, -2]]).slice(0, 12).map(s => [X(s?.[0]), X(s?.[1])]);
  const models = [];
  const def = {
    key: ctx.key, name: str(j.name, 40, ctx.modName) + ' ★', short: str(j.short ?? j.name, 18, 'Mod map'), blurb: str(j.blurb, 200, 'A map from the mod ' + ctx.modName), mod: ctx.mod,
    half, ceil, seed: num(j.seed, 1, 1e9, 4242) | 0, bg: hex(j.sky, L.bg), hemi: L.hemi, sun: L.sun,
    fog: j.fog === false ? null : Array.isArray(j.fog) ? [hex(j.fog[0], L.bg), num(j.fog[1], 1, 500, 30), num(j.fog[2], 2, 1000, 160)] : L.fog,
    amb: AMBS.includes(j.ambience) ? j.ambience : outdoor ? 'wind' : null, verb: outdoor ? null : { secs: num(j.echo, 0.3, 4, 1.3), wet: 0.3, damp: 0.55 },
    playerStart: start, dummySpots: spots, survivalSpots: spots,
    peaceful: !!j.peaceful, thumb: ctx.thumb ?? null,
    warnings: [],
    build(k) {
      models.length = 0; k.amb = L.amb; k.itemRef = L.ref;
      for (const [x, z] of [...spots, [start[0], start[1]]]) k.reserve(x, z, 0.55);
      if (L.far) k.lamp(...L.far);
      if (j.ground !== false) k.floor(-half, -half, half, half, mat(j.ground, outdoor ? 'asphalt' : 'concrete'));
      if (!outdoor && j.roof !== false) k.ceiling(-half, -half, half, half, mat(j.roof, 'subfloor'));
      if (j.edges !== false) { const m = mat(j.edges, outdoor ? 'brick' : 'block'), eh = outdoor ? num(j.edgeHeight, 0.3, 12, 1.1) : ceil; k.wall(-half, -half, half, -half, eh, m); k.wall(-half, half, half, half, eh, m); k.wall(-half, -half, -half, half, eh, m); k.wall(half, -half, half, half, eh, m); }
      if (!outdoor && !ops.some(o => /^(lamp|bulb|shoplight)$/.test(o?.[0]))) for (let x = -half + 3; x < half; x += 6) for (let z = -half + 3; z < half; z += 6) k.bulb(x, z);
      for (const o of ops) {
        if (!Array.isArray(o) || typeof o[0] !== 'string') continue;
        const [op, ...a] = o, opt = a.find(v => v && typeof v === 'object' && !Array.isArray(v)) ?? {};
        try {
          if (op === 'floor') k.floor(X(a[0]), X(a[1]), X(a[2]), X(a[3]), mat(a[4], 'concrete'), { y: Y(opt.y ?? 0) });
          else if (op === 'ceiling') k.ceiling(X(a[0]), X(a[1]), X(a[2]), X(a[3]), mat(a[4], 'subfloor'), { y: opt.y != null ? Y(opt.y) : ceil });
          else if (op === 'wall') {
            const [x0, z0, x1, z1] = [X(a[0]), X(a[1]), X(a[2]), X(a[3])];
            if (Math.abs(x1 - x0) > 1e-3 && Math.abs(z1 - z0) > 1e-3) { def.warnings.push('wall not straight along x or z: skipped'); continue; }
            const doors = (Array.isArray(opt.doors) ? opt.doors : []).slice(0, 12).map(d => ({ at: num(d?.at, 0, 200, 1), w: num(d?.width ?? d?.w, 0.6, 4, 0.9), h: num(d?.height ?? d?.h, 1.6, 6, 2.05) }));
            const windows = (Array.isArray(opt.windows) ? opt.windows : []).slice(0, 12).map(w => ({ at: num(w?.at, 0, 200, 1), w: num(w?.width ?? w?.w, 0.3, 6, 1), y0: num(w?.bottom ?? w?.y0, 0, 6, 0.9), y1: num(w?.top ?? w?.y1, 0.2, 8, 2) }));
            k.wall(x0, z0, x1, z1, H(a[4]), mat(a[5], 'block'), { t: num(opt.thick, 0.05, 1, 0.2), matB: opt.inside ? mat(opt.inside, undefined) : undefined, doors, windows });
          }
          else if (op === 'box') k.box(X(a[0]), Y(a[1]), X(a[2]), X(a[3]), Y(a[4]), X(a[5]), mat(a[6], 'concrete'), { collide: opt.solid !== false });
          else if (op === 'lamp') k.lamp(X(a[0]), Y(a[1]), X(a[2]), hex(a[3], 0xffd8a0), num(a[4], 0.1, 30, 2), num(a[5], 1, 40, 8));
          else if (op === 'bulb') { const x = X(a[0]), z = X(a[1]), top = opt.top != null ? Y(opt.top) : roofAt(k, x, z, outdoor ? 3.2 : ceil); k.bulb(x, z, { top, y: opt.y != null ? Y(opt.y) : top - num(opt.drop, 0, 3, 0.16), col: hex(opt.color, 0xffcf8a), power: num(opt.power, 0.2, 20, 2.2), on: opt.on !== false }); }
          else if (op === 'shoplight') { const x = X(a[0]), z = X(a[1]), top = roofAt(k, x, z, outdoor ? 3.2 : ceil); k.shoplight(x, z, { top, y: opt.y != null ? Y(opt.y) : top - 0.3, along: opt.along === 'z' ? 'z' : 'x', col: hex(opt.color, 0xe8f0ff), on: opt.on !== false }); }
          else if (op === 'prop') { const kd = kind(a[0]); if (!kd) { def.warnings.push('no prop called ' + a[0]); continue; } const x = X(a[1]), z = X(a[2]); k.place(kd, x, opt.y != null ? Y(opt.y) : floorAt(k, x, z), z, deg(a[3])); }
          else if (op === 'scatter') { const kinds = (Array.isArray(a[4]) ? a[4] : []).map(kind).filter(Boolean); if (kinds.length) scatterOn(k, X(a[0]), X(a[1]), X(a[2]), X(a[3]), kinds, num(a[5], 1, 200, 10) | 0); }
          else if (op === 'decal') k.decal(String(a[0]), X(a[1]), Y(a[2]), X(a[3]), ['floor', 'ceil', '+x', '-x', '+z', '-z'].includes(a[4]) ? a[4] : 'floor', num(a[5], 0.05, 10, 0.6), num(a[6], 0.05, 10, num(a[5], 0.05, 10, 0.6)), deg(a[7]));
          else if (op === 'model') {
            const src = ctx.models?.get(modelKey(a[0], a[5], opt.size)); if (!src) { def.warnings.push('no model ' + a[0] + ' (it must be a .glb in the zip)'); continue; }
            const geo = src.geo.clone(); geo.rotateY(deg(a[4])); geo.computeBoundingBox(); const bb = geo.boundingBox, x = X(a[1]), y = Y(a[2]), z = X(a[3]);
            const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: src.map, vertexColors: true })); mesh.material.name = 'modmodel'; mesh.name = 'modmodel';
            mesh.position.set(x, y - bb.min.y, z); k.group.add(mesh); models.push(mesh);
            if (opt.solid !== false) k.solid(x + bb.min.x, y, z + bb.min.z, x + bb.max.x, y + bb.max.y - bb.min.y, z + bb.max.z);
          }
          else def.warnings.push('unknown step ' + op);
        } catch (e) { def.warnings.push(op + ': ' + e.message); }
      }
      def._kit = k; def._models = models;
      if (def.warnings.length) console.warn('mod map ' + def.name, def.warnings);
    },
    // after the bake: the models take the light where they stand
    attach() { const k = def._kit; for (const m of def._models ?? []) { m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(new THREE.Vector3()).add(m.position); k.lightAt(c.x, c.y, c.z, m.material.color); } },
  };
  return def;
}

// ---------------------------------------------------------------- the mod kit's checker (modkit/check.html): everything the game would do, without the game
// Returns what's in the zip, each map's problems and a plan of it, and each model's size; throws what the game would refuse.
export async function check(file) {
  const files = await unzip(await file.arrayBuffer()), man = parseManifest(files), size = Object.values(files).reduce((a, b) => a + b.length, 0);
  const kids = kidFree(man.name, man.summary, JSON.stringify(man), ...Object.entries(files).filter(([p]) => /\.(json|txt|md)$/i.test(p)).map(([, b]) => new TextDecoder().decode(b).slice(0, 400000)));
  if (!kids) throw new Error('This mod would be refused: no children, or anyone who looks like a child, in Gore Lab mods');
  const props = [], kinds = {};
  for (const [i, p] of man.props.entries()) {
    try { const m = await merged(files[p.model].slice().buffer, { size: p.size, scale: p.scale }); const s = new THREE.Vector3(); m.geo.computeBoundingBox(); m.geo.boundingBox.getSize(s); props.push({ name: p.name, tris: m.geo.attributes.position.count / 3, size: [s.x, s.y, s.z].map(v => +v.toFixed(2)), picture: (m.map?.image?.width ?? 0) > 8 }); kinds[slug(p.name)] = 'modprop' + i; }
    catch (e) { props.push({ name: p.name, err: e.message }); }
  }
  const maps = [];
  for (const mm of man.maps) {
    let j; try { j = JSON.parse(new TextDecoder().decode(files[mm.file])); } catch (e) { maps.push({ file: mm.file, err: 'not valid JSON: ' + e.message }); continue; }
    const plan = [], tex = Object.fromEntries(Object.keys(man.textures).map(n => [slug(n), 'modtex_' + slug(n)]));
    // a stand-in for the map kit that only remembers where things went
    const k = { group: new THREE.Group(), boxes: [], items: [], taken: [], r: Math.random, top: () => 0, free: () => true, reserve() {}, lamp: (x, y, z) => plan.push(['light', x, z]), bulb: (x, z) => plan.push(['light', x, z]), shoplight: (x, z) => plan.push(['light', x, z]),
      floor: (x0, z0, x1, z1, m) => plan.push(['floor', x0, z0, x1, z1, m]), ceiling() {}, wall: (x0, z0, x1, z1, h, m, o) => plan.push(['wall', x0, z0, x1, z1, o?.doors?.length ?? 0, o?.windows?.length ?? 0]),
      box: (x0, y0, z0, x1, y1, z1, m) => plan.push([Math.min(y0, y1) > 1.8 ? 'roof' : 'box', x0, z0, x1, z1]), solid: (x0, y0, z0, x1, y1, z1) => plan.push(['model', x0, z0, x1, z1]), decal() {}, place: (kind, x, y, z) => plan.push(['prop', x, z, kind]) };
    const models = new Map(); for (const o of Array.isArray(j?.build) ? j.build : []) if (Array.isArray(o) && o[0] === 'model') { const f = cleanPath(String(o[1])); if (files[f]) try { const opt = o.find(v => v && typeof v === 'object' && !Array.isArray(v)) ?? {}; models.set(modelKey(o[1], o[6], opt.size), await merged(files[f].slice().buffer, { scale: num(o[6], 0.001, 100, 1), size: opt.size == null ? null : num(opt.size, 0.05, 60, null), max: 60 })); } catch { /* reported below */ } }
    try {
      // mod props aren't in the game here, so the checker stands in a box the size of each
      const names = Object.keys(kinds); for (const s of names) addPropKind('modcheck_' + s, { name: s, cat: 'mod', loose: true, mass: 1, hit: 'blunt' }, { parts: [], half: new THREE.Vector3(0.2, 0.2, 0.2) });
      const def = mapDef(j, { key: 'check', mod: 'check', modName: man.name, tex, kinds: Object.fromEntries(names.map(s => [s, 'modcheck_' + s])), models });
      try { def.build(new Proxy(k, { get: (t, p) => p in t ? t[p] : () => {} })); } finally { for (const s of names) dropPropKind('modcheck_' + s); }
      maps.push({ file: mm.file, name: def.name.replace(/ ★$/, ''), size: def.half * 2, outdoor: def.ceil === 12, light: j.light ?? (def.ceil === 12 ? 'day' : 'indoor'), start: def.playerStart, dummies: def.dummySpots, warnings: def.warnings, plan });
    } catch (e) { maps.push({ file: mm.file, err: e.message }); }
  }
  return { manifest: man, bytes: size, files: Object.keys(files).length, props, maps, music: man.music, textures: Object.keys(man.textures) };
}
