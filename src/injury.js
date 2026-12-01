// What happens to the player's own arms and legs. Every hit, squeeze or blast
// puts pressure on one of them, and the pressure drains away again. Enough of it
// at once and an arm comes out of its socket, then the bone breaks; a broken
// arm that's put under much more comes off. None of this ever kills: the game only takes health, and stops at 1.
export const LIMBS = ['la', 'ra', 'll', 'rl'];   // left / right, arm / leg
export const POP = 62, BREAK = 100, OFF = 115, SHEAR = 190, MEND = 45, DRAIN = 9, REST = 0.8, BLEED = 25;
const PULLS = new Set(['wrench', 'blunt', 'blast']);   // what can put a shoulder out (cuts and bullets can't)
export const isArm = limb => limb[1] === 'a';

export class Injuries {
  constructor() { this.limb = Object.create(null); this.heal(); }
  heal() { for (const k of LIMBS) this.limb[k] = { strain: 0, broken: 0, out: 0, off: false, rest: 0, bleed: 0, gone: 0, slip: 0 }; }
  // force: about 100 breaks something. kind: 'blunt', 'cut', 'blast', 'shot', 'wrench'.
  // Returns 'out' (dislocated), 'break', 'off' or null.
  press(limb, force, kind, canComeOff = true) {
    if (!LIMBS.includes(limb)) return null;
    const k = this.limb[limb];
    if (k.off || k.rest > 0 || !Number.isFinite(force) || force <= 0) return null;
    k.strain = Math.min(260, k.strain + Math.min(200, force));
    if (isArm(limb) && canComeOff && (k.broken > 0 ? k.strain >= OFF : (kind === 'cut' || kind === 'blast') && k.strain >= SHEAR)) {
      k.off = true; k.broken = k.out = 0; k.strain = 0; k.bleed = BLEED; k.gone = 0;
      return 'off';
    }
    if (k.broken > 0) { k.broken = MEND; return null; }   // hurt it again and it takes longer to mend
    if (k.strain < BREAK) {
      if (!isArm(limb) || k.out > 0 || k.strain < POP || !PULLS.has(kind)) return null;
      k.out = MEND; k.strain = 40; k.rest = REST;          // there's still more it can take
      return 'out';
    }
    k.broken = MEND; k.strain = 0; k.rest = REST;          // (one blow can't do both)
    return 'break';
  }
  // back in its socket
  popIn(limb) { const k = this.limb[limb]; if (!LIMBS.includes(limb) || k.off || k.out <= 0) return false; k.out = 0; k.strain = 0; k.rest = REST; return true; }
  // can't be used at all
  useless(limb) { const k = this.limb[limb]; return k.off || k.out > 0; }
  // Returns the limbs that have just mended, and an arm that's grown back so nobody is stuck without either.
  update(dt) {
    const done = [];
    for (const id of LIMBS) {
      const k = this.limb[id];
      k.strain = Math.max(0, k.strain - DRAIN * dt); k.rest = Math.max(0, k.rest - dt); k.bleed = Math.max(0, k.bleed - dt);
      if (k.off) k.gone += dt;
      if (k.broken > 0 && (k.broken = Math.max(0, k.broken - dt)) === 0) done.push(id);
      if (k.out > 0 && (k.out = Math.max(0, k.out - dt)) === 0) done.push(id);   // it works its own way back in, in the end
    }
    const { la, ra } = this.limb;
    if (la.off && ra.off && Math.min(la.gone, ra.gone) > 20) { const id = la.gone >= ra.gone ? 'la' : 'ra'; this.attach(id, 0); done.push(id); }
    return done;
  }
  // put an arm back on; it's broken for a while
  attach(limb, broken = 20) { const k = this.limb[limb]; k.off = false; k.out = 0; k.strain = 0; k.bleed = 0; k.gone = 0; k.broken = broken; k.rest = REST; }
  // how fast you can move
  get pace() { const n = (this.limb.ll.broken > 0) + (this.limb.rl.broken > 0); return n === 2 ? 0.35 : n ? 0.58 : 1; }
  // for the other players: two bits each, 1 = broken, 2 = gone, 3 = out of its socket
  get code() { return LIMBS.reduce((c, id, i) => c | (this.limb[id].off ? 2 : this.limb[id].out > 0 ? 3 : this.limb[id].broken > 0 ? 1 : 0) << i * 2, 0); }
  static read(code) {
    const out = {}, c = Number.isInteger(code) ? code & 255 : 0;
    LIMBS.forEach((id, i) => { const v = c >> i * 2 & 3; out[id] = { broken: v === 1, off: v === 2 && isArm(id), out: v === 3 && isArm(id) }; });
    return out;
  }
}

// Messages from other players aren't trusted: anything that doesn't look right is dropped.
export function readHit(m) {
  const num = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : 0);
  const k = Array.isArray(m.k) && m.k.length === 3 ? m.k.map(x => num(x, -15, 15)) : null;
  return {
    n: num(m.n, 0, 200), k, by: typeof m.by === 'string' ? m.by.slice(0, 16) : 'Someone',
    limb: LIMBS.includes(m.l) ? m.l : null, force: num(m.f, 0, 200),
    kind: ['blunt', 'cut', 'blast', 'shot', 'wrench'].includes(m.c) ? m.c : 'blunt',
  };
}
