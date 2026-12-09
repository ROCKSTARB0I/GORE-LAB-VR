// AMBIENT FOLLOWING: a live film score that follows what you do.
//
// The music is a library of orchestral cues (music/score/score.json), each one a
// whole piece with its own start and end, sorted by mood. A director reads the
// game every moment (who's hunting you, what you're doing to whom, how hurt you
// are, what's lying around you) and decides the mood. The cue playing finishes
// its phrase and hands over to another one of the same mood, never the same one
// twice running; when the mood changes it crossfades, covering the join with a
// riser, a fall or a swell the way an edited film score would. On top, stingers
// punctuate single moments (a kill, a head coming off, a bone going).
//
// Cues stream from <audio> elements (they're long; decoding them all would eat
// the headset's memory); stingers and transitions are short and are decoded.
import { music } from './audio.js?v=53';

const RANK = { explore: 0, unease: 1, grief: 1, horror: 2, tension: 2, menace: 3, combat: 3, triumph: 4 };
const XFADE = 2.6;          // seconds of overlap when one cue hands over to the next
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp01 = v => Math.max(0, Math.min(1, v));

// what each game moment sounds like, and how often it may sound
const STING = {
  kill:      { names: ['kill1', 'kill2', 'kill3'], cool: 1.4 },
  killbig:   { names: ['killbig'], cool: 2.5 },
  dismember: { names: ['dismember1', 'dismember2'], cool: 2.2 },
  decap:     { names: ['decap'], cool: 3 },
  gore:      { names: ['gore1', 'gore2'], cool: 5 },
  slit:      { names: ['slit'], cool: 5 },
  bone:      { names: ['bone'], cool: 1.6 },
  scream:    { names: ['scream'], cool: 9 },
  boss:      { names: ['boss'], cool: 20 },
  wavestart: { names: ['wavestart'], cool: 6 },
  wavedone:  { names: ['wavedone'], cool: 6 },
  death:     { names: ['death'], cool: 4 },
  heal:      { names: ['heal'], cool: 6 },
  discover:  { names: ['discover'], cool: 25 },
};
// how much each moment pushes the mood (fight = open violence, gore = slow, cruel work)
const PUSH = {
  kill: { fight: 0.34 }, killbig: { fight: 0.5 }, dismember: { fight: 0.15, gore: 0.22 }, decap: { fight: 0.2, gore: 0.3 },
  gore: { gore: 0.45 }, slit: { gore: 0.5 }, bone: { gore: 0.12, fight: 0.06 }, scream: { gore: 0.3 },
  hurt: { fight: 0.3 }, shot: { fight: 0.05 }, hit: { fight: 0.07 }, peel: { gore: 0.3 }, organ: { gore: 0.4 },
};

export class Score {
  constructor() {
    this.on = false; this.meta = null; this.metaP = null; this.ready = false;
    this.mood = null; this.want = 'explore'; this.wantT = 0; this.inMood = 0;
    this.cur = null; this.decks = []; this.next = null; this.gapT = 0;
    this.played = {};             // mood -> recent cue files, to avoid repeats
    this.bufs = new Map();        // stinger / transition buffers
    this.cool = {}; this.lastSting = -9;
    this.s = { fight: 0, gore: 0, threat: 0, menace: 0, hurt: 0, after: 0, unease: 0 };
    this.kills = [];              // times of recent kills, for streaks
    this.triumphT = 0; this.bossWas = false; this.waveInter = 0; this.t = 0; this.inGame = false;
    this.duck = null;
  }

  get ac() { return music.out().context; }

  load() {
    return this.metaP ??= fetch('music/score/score.json').then(r => r.ok ? r.json() : null).then(j => {
      this.meta = j; this.ready = !!j?.cues;
      // the most common stingers decode straight away; the rest the first time they're needed
      if (this.ready) for (const n of ['kill1', 'kill2', 'kill3', 'killbig', 'dismember1', 'bone', 'rise1', 'fall1', 'swell1']) this._buf(n);
      return j;
    }).catch(() => null);
  }

  // turned on or off from Settings; while on, nothing else plays music but the TV
  async enable(on) {
    this.on = on;
    if (!on) { this.stop(1.5); return; }
    await this.load();
    if (!this.on || !this.ready) return;
    music.stopAll(1.2);
    this.mood = null; this.wantT = 99;
  }

  // a game moment: a stinger (if it's had time to rest) and a push to the mood
  event(kind, strength = 1) {
    if (!this.on) return;
    const p = PUSH[kind];
    if (p) for (const k in p) this.s[k] = clamp01(this.s[k] + p[k] * strength);
    if (kind === 'kill') {
      this.kills.push(this.t); this.kills = this.kills.filter(t => this.t - t < 9);
      if (this.kills.filter(t => this.t - t < 1.4).length >= 2) kind = 'killbig';   // two at once
      if (this.kills.length >= 5 && this.triumphT <= 0) this.triumphT = 0.01;       // a massacre in seconds
    }
    if (kind === 'bossdown') { this.triumphT = 0.01; kind = 'killbig'; }
    if (kind === 'wavedone' && this.triumphT <= 0 && Math.random() < 0.5) this.triumphT = 0.01;
    if (STING[kind] && this.inGame) this._sting(kind);
  }
  // something going on for a while (sawing, burning someone alive): amount per second
  feel(kind, dt) {
    if (!this.on) return;
    const k = { saw: 0.3, cut: 0.12, burn: 0.12, hold: 0.06, bleed: 0.05 }[kind] ?? 0;
    this.s.gore = clamp01(this.s.gore + k * dt);
  }

  // every frame from main.js. w = what the game looks like right now (see main.js)
  update(dt, w) {
    this.inGame = !!w?.inGame;
    if (!this.on || !this.ready) return;
    this.t += dt;
    const s = this.s;
    if (w && this.inGame) {
      // open violence fades in seconds; cruelty lingers
      s.fight *= Math.exp(-dt / 7); s.gore *= Math.exp(-dt / (s.fight > 0.4 ? 6 : 13));
      const ease = (k, v, tau) => { s[k] += (v - s[k]) * (1 - Math.exp(-dt / tau)); };
      ease('threat', clamp01(w.threat), 1.5);
      ease('menace', w.boss ? 1 : 0, 2);
      ease('hurt', w.dead ? 1 : clamp01((45 - w.hp) / 30), 1);
      // the quiet after: bodies all round, nothing left standing, nothing happening
      ease('after', w.corpses >= 3 && w.threat < 0.05 && s.fight < 0.15 ? clamp01(w.corpses / 6) : 0, 4);
      ease('unease', clamp01(w.corpses * 0.15 + w.living * 0.1 + w.dark * 0.35 + w.blood * 0.3 + (w.threat > 0 ? 0.3 : 0)), 3);
      if (w.boss && !this.bossWas) this.event('boss');
      if (!w.boss && this.bossWas && w.bossKilled) this.event('bossdown');
      this.bossWas = !!w.boss;
      if (w.sv && this.waveInter > 0 && w.svInter <= 0) this.event('wavestart');
      this.waveInter = w.sv ? w.svInter : 0;
      if (this.triumphT > 0) this.triumphT += dt;
    }
    // the mood the moment calls for
    let m;
    if (!this.inGame) m = null;
    else if (w.dead) m = 'grief';
    else if (this.triumphT > 0 && this.triumphT < 40) m = 'triumph';
    else if (s.menace > 0.5 && (s.fight > 0.2 || s.threat > 0.35)) m = 'menace';
    else if (s.fight > 0.5 || (s.threat > 0.55 && s.fight > 0.2)) m = 'combat';
    else if (s.gore > 0.42 && s.fight < 0.5) m = 'horror';
    else if (s.threat > 0.28 || s.fight > 0.22 || (w.sv && w.svInter > 0)) m = 'tension';
    else if (s.hurt > 0.5 || s.after > 0.5) m = 'grief';
    else if (s.unease > 0.45 || s.gore > 0.15) m = 'unease';
    else m = 'explore';
    if (this.triumphT >= 40) this.triumphT = 0;
    if (m === 'triumph' && !this.meta.cues.triumph?.length) m = 'combat';
    if (m === 'menace' && !this.meta.cues.menace?.length) m = 'combat';
    if (m !== this.want) { this.want = m; this.wantT = 0; } else this.wantT += dt;
    this.inMood += dt;
    if (m === null) { if (this.cur) this.stop(2); this.mood = null; return; }
    // go there: up quickly (a second's worth of being sure), down slowly (let the moment breathe)
    if (m !== this.mood) {
      const up = this.mood == null || RANK[m] > RANK[this.mood] || m === 'triumph' || m === 'grief' && w.dead;
      const sure = up ? (this.mood == null ? 0 : 0.8) : 7;
      const settled = this.inMood > (up ? 2 : 14) || this.mood == null || w.dead;
      if (this.wantT >= sure && settled) this._go(m, up);
    }
    // the cue running out: hand over to another of the same mood, or leave a silence
    const c = this.cur;
    if (c && !c.ending) {
      // the last note has sounded: the next cue comes in over this one's reverb tail
      const at = c.musicEnd ?? c.dur - XFADE, left = c.dur - c.el.currentTime;
      if (c.el.ended || (c.el.currentTime > 1 && c.el.currentTime >= at - 0.3)) {
        c.ending = true;
        this._fade(c, Math.max(1.5, left), true);   // its tail rings out on its own
        this.cur = null;
        const quiet = (this.mood === 'explore' || this.mood === 'unease' || this.mood === 'grief') && Math.random() < 0.35;
        if (quiet) this.gapT = 6 + Math.random() * 12;   // sometimes, like a film, a stretch with no music at all
        else this._play(this.mood, 1.2);
      }
    }
    if (!this.cur && this.mood && (this.gapT -= dt) <= 0) this._play(this.mood, 3);
  }

  stop(fade = 1.5) {
    for (const d of this.decks) if (d.live) this._fade(d, fade, true);
    this.cur = null; this.mood = null;
  }

  // ---- internals
  _go(m, up) {
    const from = this.mood; this.mood = m; this.inMood = 0;
    const T = this.meta.transitions ?? {};
    const names = k => Object.keys(T).filter(n => n.startsWith(k));
    let tr = null, xf = 3;
    if (from == null) xf = 2.5;
    else if (up && (m === 'combat' || m === 'menace' || m === 'triumph')) { tr = pick(names('rise')); xf = 1.2; }
    else if (m === 'horror') { tr = pick(names('sting_to_horror')); xf = 2.6; }
    else if (!up && (from === 'combat' || from === 'menace' || from === 'triumph')) { tr = pick(names('fall')); xf = 4.5; }
    else if (Math.random() < 0.6) { tr = pick(names('swell')); xf = 3.2; }
    let delay = 0;
    if (tr) { const info = T[tr]; this._one(tr, 0.95); if (info?.hitAt && up) delay = Math.max(0, info.hitAt - 0.15); }
    // with a riser, the old cue gives way as it builds and the new one lands on its hit
    if (this.cur) { this._fade(this.cur, delay ? delay + 0.4 : xf, true); this.cur = null; }
    this.gapT = 0;
    this._play(m, delay ? 0.08 : xf, delay);
  }

  _choose(m) {
    const list = this.meta.cues[m] ?? [];
    if (!list.length) return null;
    const recent = this.played[m] ??= [];
    const fresh = list.filter(c => !recent.includes(c.file));
    const pool = fresh.length ? fresh : list.filter(c => c.file !== recent[recent.length - 1]);
    // lean towards cues whose intensity suits how hard things are going right now
    const level = m === 'combat' || m === 'menace' ? clamp01(this.s.fight * 0.7 + this.s.threat * 0.5) : m === 'horror' ? this.s.gore : m === 'grief' ? Math.max(this.s.hurt, this.s.after) : this.s.unease;
    let tot = 0; const w = pool.map(c => (tot += 1 / (0.25 + Math.abs((c.intensity ?? 0.5) - level))));
    const r = Math.random() * tot;
    const c = pool[Math.max(0, w.findIndex(v => v >= r))];
    recent.push(c.file); if (recent.length > Math.max(1, list.length - 2)) recent.shift();
    return c;
  }

  _deck() {
    let d = this.decks.find(d => !d.live);
    if (!d) {
      const el = new Audio(); el.preload = 'auto'; el.crossOrigin = 'anonymous';
      const ac = this.ac, g = ac.createGain(); g.gain.value = 0;
      ac.createMediaElementSource(el).connect(g).connect(music.out());
      d = { el, g, live: false };
      this.decks.push(d);
    }
    return d;
  }

  _play(m, fade = 2.5, delay = 0) {
    const cue = this._choose(m);
    if (!cue) return;
    const d = this._deck(), ac = this.ac, t = ac.currentTime + delay;
    d.live = true; d.ending = false; d.dur = cue.dur ?? 60; d.musicEnd = cue.musicEnd; d.mood = m;
    clearTimeout(d.stopT);
    if (!d.el.src.endsWith('/' + cue.file)) d.el.src = 'music/score/' + cue.file;
    d.el.currentTime = 0;
    const gain = cue.gain ?? 1;
    d.g.gain.cancelScheduledValues(ac.currentTime); d.g.gain.setValueAtTime(0, ac.currentTime);
    d.g.gain.setValueAtTime(0.0001, t); d.g.gain.linearRampToValueAtTime(gain, t + Math.max(0.05, fade));
    const go = () => { if (d.live) d.el.play().catch(() => { d.live = false; if (this.cur === d) this.cur = null; this.gapT = 2; }); };
    if (delay > 0) d.startT = setTimeout(go, delay * 1000); else go();
    this.cur = d;
  }

  _fade(d, secs, stop) {
    const ac = this.ac, g = d.g.gain, t = ac.currentTime;
    clearTimeout(d.startT);
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + secs);
    d.ending = true;
    if (stop) { clearTimeout(d.stopT); d.stopT = setTimeout(() => { d.el.pause(); d.live = false; }, secs * 1000 + 100); }
  }

  _buf(name) {
    const info = this.meta?.stingers?.[name] ?? this.meta?.transitions?.[name];
    if (!info) return Promise.resolve(null);
    if (!this.bufs.has(name)) this.bufs.set(name, fetch('music/score/' + info.file).then(r => r.arrayBuffer()).then(b => this.ac.decodeAudioData(b)).catch(() => null));
    return this.bufs.get(name);
  }

  // a one-shot straight away (if it's decoded; if not, it decodes for next time)
  _one(name, gain = 1) {
    const p = this.bufs.get(name);
    if (!p) { this._buf(name); return false; }
    p.then(buf => {
      if (!buf || !this.on) return;
      const ac = this.ac, src = ac.createBufferSource(), g = ac.createGain();
      const info = this.meta.stingers?.[name] ?? this.meta.transitions?.[name];
      src.buffer = buf; g.gain.value = gain * (info?.gain ?? 1);
      src.connect(g).connect(music.out()); src.start();
    });
    return true;
  }

  _sting(kind) {
    const S = STING[kind], now = this.t;
    if ((this.cool[kind] ?? -99) > now - S.cool) return;
    if (now - this.lastSting < 0.7 && kind !== 'killbig' && kind !== 'decap' && kind !== 'death' && kind !== 'boss') return;   // don't pile them up
    const name = pick(S.names);
    if (!this._one(name)) return;
    this.cool[kind] = now; this.lastSting = now;
    // the score dips a little under the hit, the way a mixer would ride it
    if (this.cur) {
      const g = this.cur.g.gain, t = this.ac.currentTime, v = g.value;
      if (!this.cur.ending && v > 0.05) { g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.linearRampToValueAtTime(v * 0.62, t + 0.06); g.linearRampToValueAtTime(v, t + 1.8); }
    }
  }
}
export const score = new Score();
