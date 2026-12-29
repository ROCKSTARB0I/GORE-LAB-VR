// [v72] STORY MODE: SUBJECT NINE. Eight chapters over the maps that are already here, played in order.
// A chapter is a list of steps; a step sets something up (enter), says when it's finished (done), and can point
// at where to go (mark). Lines are subtitles until there's a recording with the line's name in voice/.
import * as THREE from '../vendor/three.module.js';
import { SCRIPT } from './lines.js?v=66';

let C = null, J = null, radio = null, card = null, arrow = null, dark = null;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), t0 = V(), t1 = V(), t2 = V();
export const stats = { started: 0, done: 0, died: 0, err: 0 };
export const SAVE = { open: 0, cp: 0, done: false, tapes: [], end: { out: 0, chair: 0 } };
function load() { try { const o = JSON.parse(localStorage.getItem('goreLabStory') || 'null'); if (o) Object.assign(SAVE, o); } catch { /* fresh */ } }
function save() { try { localStorage.setItem('goreLabStory', JSON.stringify(SAVE)); } catch { /* private */ } }
export const on = () => !!J && !J.over;
export const now = () => J;
export const objective = () => on() ? J.obj : '';

// ------------------------------------------------------------ the words. name: [who, colour]
export const WHO = { voss: ['DR. VOSS', '#ff9a86'], marl: ['MARLOWE', '#9fd3ff'], dale: ['DALE', '#fff'], cut: ['CUTLER', '#fff'], ames: ['DR. AMES', '#fff'], lord: ['THE OLD MAN', '#fff'], you: ['YOU, ON TAPE', '#ffe08a'] };
export const LINES = {
  // 1. the lab
  voss_01: 'Subject Nine is awake. Start the clock.', voss_02: 'Good morning, Nine. There is a bat on the floor. You will want it.', voss_03: 'Send in the first one.',
  voss_04: 'Interesting. He did not even hesitate.', voss_05: 'Two this time.', voss_06: 'Clean him up and put him back under. Same again tomorrow.',
  marl_01: 'Nine. Don\'t look up at the glass. The name\'s Marlowe. I work the door here.', marl_02: 'Tomorrow never goes well for anybody. Get round behind that window. There\'s a file on the desk with your number on it.',
  marl_03: 'Collected behind Harlan Street, driver\'s name is Dale. That\'s how they got you. Now go, they\'re coming.', marl_04: 'Out through the mortuary. Everybody leaves that way. You\'ll be the first one walking.',
  // 2. the alley
  marl_05: 'That\'s a phone in your pocket. Keep it. Dale parks up here every night, looking for people nobody\'s going to miss.', marl_06: 'He knows who picks the names. He won\'t want to say. Ask him properly.',
  dale_01: 'You lost, pal? Got a warm van, if you\'re lost.', dale_02: 'Hang on. I know you. I dropped you off. Nobody comes back!', dale_03: 'Alright! Alright! It\'s Cutler! He sits in the bar and he picks them!', dale_04: 'I just drive. I just drive the van, man.',
  marl_07: 'Cutler. Of course it is. He drinks at the bar by the highway.',
  // 3. the bar
  marl_08: 'He\'ll be at a table with his back to the wall. Buys everybody drinks. Asks if they\'ve got family.',
  cut_01: 'Sit down, friend. You look like a man with nowhere to be.', cut_02: 'You got family? Anybody waiting up for you?', cut_03: 'No. No, it can\'t be you. They told me you were finished.', cut_04: 'You don\'t know, do you? Oh, that\'s funny. That\'s really funny. Boys!',
  marl_09: 'What did he mean, you don\'t know? Forget it. Check his pockets.', marl_10: 'Ames. Mercy General. He signs the death certificates before anybody\'s dead.',
  // 4. the hospital
  marl_11: 'Night shift. Ames will be up in theatre two. He works alone, for obvious reasons.',
  ames_01: 'You can\'t be in here, this is a sterile... oh. Oh God. It\'s you.', ames_02: 'I only sign the papers! Please! You told me to sign them!', ames_03: 'The book\'s in the mortuary! All of them, every name! Downstairs!', ames_04: 'You really don\'t remember. He actually did it.',
  marl_12: 'He\'s lying. Get the book.', marl_13: 'Nine names. The bodies go to a meat plant out on the ring road. And, Nine? Somebody called this in. Company.',
  // 5. the meat plant
  marl_14: 'This is where the other eight went. Look on the hooks.', marl_15: 'There\'s a man who works here nights. No name on the payroll. Just a knife allowance.', marl_16: 'You alive? Good. Take the last train. They\'ll be watching the roads.',
  // 6. the subway
  marl_17: 'Down to the platform. Keep your head low.', marl_18: 'They\'ve sent Recovery. That means Voss is scared.', marl_19: 'Something big is coming down those stairs. They built him in the lab. You... they built him.', marl_20: 'One stop left. The money. The old man on the hill pays for all of it.',
  // 7. the manor
  marl_21: 'He\'s in the ballroom, by the fire. Walk in like you belong. People like him never look at faces.', 
  lord_01: 'Ah. There you are. I did wonder when you would come back.', lord_02: 'You don\'t remember? You sat in that very chair and asked me for the money.', lord_03: 'Nine years ago. You had a drawing of a white room with a window. You were so excited, Doctor.', lord_04: 'You lost your nerve in the end. So Voss put you on your own floor. I thought that was rather neat.',
  marl_22: 'I was going to tell you. I wanted to see who you\'d be first.', marl_23: 'Voss is waiting at the lab. He\'s kept your chair warm.',
  // 8. home
  voss_07: 'Welcome home, Doctor. Do you like what I\'ve done with it?', voss_08: 'You built every test in this room. You always wanted to know how you would score.', voss_09: 'All of them. Send in all of them.', voss_10: 'Magnificent. Do you see? You were right all along. Look at you.',
  voss_11: 'Come up to the glass. Let us talk like colleagues.', voss_12: 'You can kill me and walk out, and be nobody. Or pick up the microphone. There is a new one on the table.', voss_13: 'I knew it. Good morning, Doctor.',
  marl_24: 'It\'s your call. It always was.', marl_25: 'It\'s done. Door\'s open. Go home, whoever you are.', marl_26: 'No. No, no. Not again. Not you.',
  you_10: 'Good morning, Ten. There is a bat on the floor. You will want it.',
  // the tapes
  you_01: 'Day one. The room is finished. White tile, one window. I asked for a drain in the floor and nobody asked me why.', you_02: 'Marlowe on the door asked me if they\'re volunteers. I said yes. He knows I\'m lying. He stayed anyway.', you_03: 'Cutler is very good. He only ever asks one question. Is anybody waiting up for you.',
  you_04: 'Four was a nurse. She talked to me through the glass the whole time. I turned the speaker off.', you_05: 'The man at the plant doesn\'t ask what they are. I think he knows. I think he likes it.', you_06: 'We put the armor on him today. Voss wanted it painted. I said leave it. Let them see it coming.',
  you_07: 'I can\'t sleep. I told Voss we\'re stopping. He looked at me the way I look at them.', you_08: 'If you\'re hearing this, he did it. You\'re Nine. I\'m sorry. You deserve it.',
};
const at = {}; SCRIPT.story = Object.entries(LINES).map((l, i) => { at[l[0]] = i; return l; });

// ------------------------------------------------------------ who's in it
const M = { female: false, speed: 1.05 };
const ORDERLY = { ...M, shirt: 0xdde4e2, pants: 0xdde4e2, hp: 65, dmg: 8 }, GUARD = { ...M, shirt: 0x17181c, pants: 0x101114, hp: 95, dmg: 10, scale: 1.05 }, THUG = { ...M, shirt: 0x4a3a30, pants: 0x23252c, hp: 80, dmg: 9 };
const GUN = { ...GUARD, type: 'gunman', gunner: true, hp: 75 }, HEAVY = { ...M, shirt: 0x1d1f24, pants: 0x101114, hp: 260, tough: 2.5, scale: 1.18, muscle: 1.3, speed: 0.95, dmg: 16, hair: null };
const DALE = { ...M, shirt: 0x7a4a2a, pants: 0x2f3b52, hair: 0x4a3018, hp: 110 }, CUTLER = { ...M, shirt: 0x5a1c24, pants: 0x15151a, hair: 0x1a1512, hp: 110 }, AMES = { ...M, shirt: 0xe9ecee, pants: 0x2a2e3a, hair: 0x9a948c, hp: 120 }, VOSS = { ...M, shirt: 0xf0f0ea, pants: 0x15151a, hair: 0xb9b6ae, hp: 100 };

// ------------------------------------------------------------ steps
const near = (x, z) => { const h = C.head(); return Math.hypot(h.x - x, h.z - z); };
const say = (...ids) => ({ enter() { talk(...ids); }, done: () => quiet() });
const go = (x, z, obj, o = {}) => ({ obj, ...o, enter() { if (o.say) talk(...o.say); this.p = spot(x, z); }, done() { return near(this.p.x, this.p.z) < (o.r ?? 1.9) && Math.abs(C.head().y - this.p.y - 1.4) < 1.6; }, mark() { return t2.set(this.p.x, this.p.y + 1.25, this.p.z); } });
const fight = (list, obj, o = {}) => ({ obj, ...o,
  enter() { this.L = list.map(([k, x, z, w]) => foe(k, x, z, w)).filter(Boolean); if (o.say) talk(...o.say); C.sfx.wave?.(); C.score('hurt', 0.4); },
  done() { return !this.L.some(up); }, mark() { return J.st > 4 ? nearest(this.L) : null; } });
// something to pick up: reach for it (in a headset), or walk up and look at it
const touch = (kind, x, z, obj, title, lines, o = {}) => ({ obj, ...o,
  enter() { if (o.say) talk(...o.say); const q = o.by?.(); const p = q ?? spot(x, z, o.high !== false); if (o.lift) p.y += o.lift; this.it = item(kind, p); },
  done() { if (!taken(this.it)) return false; drop(this.it); C.sfx.click?.(); C.pulse(0.5, 60); if (lines) paper(title, lines); if (o.then) talk(...o.then); return true; }, mark() { return t2.copy(this.it.m.position).setY(this.it.m.position.y + 0.28); } });
// walk up to somebody and they talk to you
const meet = (who, ids, obj, o = {}) => ({ obj, ...o, enter() { if (o.say) talk(...o.say); }, tick() { const d = J.who[who]; if (!this.on && d && up(d) && near(d.root.x, d.root.z) < (o.r ?? 2.6) && flat(d) && quiet()) { this.on = true; for (const i of ids) J.q.push([i, d]); } },
  done() { const d = J.who[who]; if (!d || !up(d) || hurt(d)) { J.q.length = 0; return true; } return this.on && quiet(); }, mark() { const d = J.who[who]; return this.on || !d ? null : over(d); } });
// make somebody talk: hurt them, or get hold of them and don't let go. If they die first, it's in their pocket
const squeeze = (who, ids, obj, title, lines, o = {}) => ({ obj, ...o, held: 0,
  tick(dt) { const d = J.who[who]; if (this.said || this.it) return; if (!lives(d)) { this.dead(d); return; } this.held = d.heldBy ? this.held + dt : 0; if (d.hp < d.maxHp * 0.62 || this.held > 1.6 || d.gaveUp || d.state !== 'stand' && hurt(d)) { this.said = true; J.q.length = 0; d.aggro = false; d.hold = true; d.gaveUp = true; for (const i of ids) J.q.push([i, d]); C.pulse(0.3, 40); } },
  dead(d) { const p = d && !d.gone ? d.p.chest.pos.clone() : this.last ?? C.head().clone(); this.it = item('phone', V(p.x, Math.max(C.ground(p.x, p.z) + 0.12, p.y + 0.12), p.z)); J.obj = 'He\'s dead. Go through his pockets'; C.note(J.obj, 5); },
  done() { if (this.said) { const d = J.who[who]; return quiet() || !lives(d) && !J.q.length; } if (this.it && taken(this.it)) { drop(this.it); C.sfx.click?.(); paper(title, lines); return true; } const d = J.who[who]; if (lives(d)) this.last = d.p.chest.pos.clone(); return false; },
  mark() { if (this.it) return t2.copy(this.it.m.position).setY(this.it.m.position.y + 0.3); const d = J.who[who]; return this.said || !d ? null : over(d); } });
const boss = (key, obj, o = {}) => ({ obj, ...o, cp: true, enter() { J.keep = true; try { this.ok = C.boss.start(key); } finally { J.keep = false; } if (o.say) talk(...o.say); }, done() { const b = C.boss.now(); if (!this.ok) return true; if (b) { this.d = b.d; if (b.over && !b.lost) this.end = true; } else if (this.d && !this.end && !this.d.alive) this.end = true; return !!this.end && J.st > 6 && (this.w = (this.w ?? 0) + 1) > 200; }, mark: () => null });
const give = k => act(() => { const f = C.ahead(0.9, 0.35); J.kit.push(C.makeTool(k in C.guns ? k : 'knife', f.x, f.y, f.z)); });
const act = f => ({ enter: f, done: () => true });
const cast = (who, look, x, z, face, o = {}) => act(() => { const p = spot(x, z), d = C.spawn(p.x, p.z, look); if (!d) return; d.hold = true; d.story = true; d.yaw = d.faceYaw = face ?? 0; if (o.hol) C.holster(d, o.hol); J.who[who] = d; });
const rile = (...w) => act(() => { for (const k of w) { const d = J.who[k]; if (d && up(d)) turn(d); } });

export const CH = [
  { map: 'lab', name: 'TEST FLOOR ONE', sub: 'You wake up on the floor. It isn\'t yours.', tape: ['you_01', 8.2, -3.4], at: [-3.5, 3.4, 0], wake: true, steps: () => [
    say('voss_01', 'voss_02'),
    { obj: 'Pick up the bat', enter() { const f = C.ahead(1.5, 0); this.t = C.makeTool('bat', f.x, 0.25, f.z); J.kit.push(this.t); }, done() { return !!this.t.held || J.st > 25; }, mark() { return t2.copy(this.t.a.pos).setY(this.t.a.pos.y + 0.4); } },
    fight([['orderly', 2, -5.3]], 'Survive', { say: ['voss_03'] }),
    say('voss_04', 'voss_05'),
    fight([['orderly', 2, -5.3], ['orderly', 1.4, 1.8]], 'Survive', { cp: true, at: [-3.5, 3.4, 0], arm: 'bat' }),
    say('voss_06', 'marl_01', 'marl_02'),
    touch('file', -5.6, -7.35, 'Get behind the window. Find your file', 'SUBJECT NINE', ['No family. No address. No name given.', 'Collected: behind Harlan Street.', 'Driver: Dale.', 'Previous subjects: 8. Survived: 0.'], { cp: true, at: [-3.5, 3.4, 0], arm: 'bat', then: ['marl_03'] }),
    fight([['guard', 2, -5.3], ['guard', 1, -2.5], ['orderly', 2, -4]], 'They know. Fight your way out', {}),
    go(8, 8.5, 'Get out through the mortuary', { say: ['marl_04'], r: 1.6 }),
  ] },
  { map: 'alley', name: 'THE DRIVER', sub: 'Behind Harlan Street, ten past two', tape: ['you_02', -17, 8], steps: () => [
    give('pipe'),
    cast('dale', DALE, 2, -17, -1.57), cast('m1', THUG, 4.2, -15.6, -1.9), cast('m2', { ...THUG, shirt: 0x2f3a2e }, 3.6, -18.4, -1.3),
    meet('dale', ['dale_01', 'dale_02'], 'Find Dale. He parks at the far end', { say: ['marl_05', 'marl_06'], r: 3.4 }),
    rile('dale', 'm1', 'm2'),
    squeeze('dale', ['dale_03', 'dale_04'], 'Make Dale talk. Hurt him or grab him', 'DALE\'S PHONE', ['CUTLER: got one for you', 'CUTLER: no family, drinks alone', 'CUTLER: usual table at the bar'], {}),
    { obj: 'Finish it', enter() { this.L = ['m1', 'm2'].map(k => J.who[k]).filter(Boolean); }, done() { return !this.L.some(up); }, mark() { return nearest(this.L); } },
    say('marl_07'),
  ] },
  { map: 'bar', name: 'LAST ORDERS', sub: 'He\'s bought drinks for eight people. All of them are dead', crowd: true, tape: ['you_03', -6, 1.5], steps: () => [
    give('switchblade'), cast('cut', CUTLER, 3.6, -3.2, 3.14), cast('b1', { ...GUARD, shirt: 0x2a2320 }, 4.9, -3.4, 3.14), cast('b2', { ...GUARD, shirt: 0x26282e }, 2.3, -3.6, 3.14),
    meet('cut', ['cut_01', 'cut_02', 'cut_03', 'cut_04'], 'Find Cutler. Hear him out', { say: ['marl_08'] }),
    rile('cut', 'b1', 'b2'),
    { obj: 'Kill Cutler and his boys', cp: true, at: [1.9, 4.5, 0], arm: 'pipe', again() { for (const [k, o, x] of [['cut', CUTLER, 3.6], ['b1', GUARD, 4.9], ['b2', GUARD, 2.3]]) { const p = spot(x, -3.3), d = C.spawn(p.x, p.z, o); J.who[k] = d; if (d) turn(d); } }, enter() { this.L = ['cut', 'b1', 'b2'].map(k => J.who[k]).filter(Boolean); C.sfx.wave?.(); }, done() { return !this.L.some(up); }, mark() { return J.st > 3 ? nearest(this.L) : null; } },
    touch('phone', 3.6, -3.2, 'Go through Cutler\'s pockets', 'CUTLER\'S PHONE', ['DR. AMES: certificate is ready', 'DR. AMES: I need a name for number nine', 'CUTLER: he doesn\'t need one', 'CUTLER: he gave it up himself'], { say: ['marl_09'], by: () => body('cut'), then: ['marl_10'] }),
    say(),
  ] },
  { map: 'hospital', name: 'VISITING HOURS', sub: 'Mercy General, the night shift', crowd: true, tape: ['you_04', 10, -12], steps: () => [
    give('switchblade'), cast('ames', AMES, -10.5, -13.5, 1.57),
    meet('ames', ['ames_01'], 'Find Dr. Ames in theatre two', { say: ['marl_11'] }),
    squeeze('ames', ['ames_02', 'ames_03', 'ames_04'], 'Make him talk. Hurt him or grab him', 'AMES\'S PHONE', ['VOSS: where is the ledger?', 'AMES: mortuary, like always', 'VOSS: burn it. He\'s awake.']),
    touch('book', -10, 12.5, 'Get the book from the mortuary, downstairs', 'THE LEDGER', ['1 to 8: released to the plant for disposal.', '9: do not release. Keep him on the floor.', 'Every page is signed by the same hand.', 'It looks a lot like yours.'], { cp: true, say: ['marl_12'], then: ['marl_13'] }),
    fight([['gun', 0, 16.2], ['guard', 7, 15], ['guard', 6.5, 16]], 'Recovery team. Kill them all', { cp: true, at: [-10, 12.5, -1.57], arm: 'compact' }),
  ] },
  { map: 'meatplant', name: 'COLD STORAGE', sub: 'The other eight came through here', tape: ['you_05', -8, -4], steps: () => [
    touch('tag', 2, -6, 'Look at what\'s on the hooks', 'EIGHT TOE TAGS', ['One. Two. Three. Four.', 'Five. Six. Seven. Eight.', 'The next hook along has a 9 painted on it.', 'It\'s empty.'], { say: ['marl_14'], then: ['marl_15'], high: false, lift: 1.3 }),
    say(),
    boss('butcher', 'Kill the Butcher'),
    say('marl_16'),
  ] },
  { map: 'subway', name: 'LAST TRAIN', sub: 'Everyone else has gone home', tape: ['you_06', 8, 8], steps: () => [
    give('service'),
    go(0, -6, 'Get down to the platform', { say: ['marl_17'] }),
    fight([['guard', -8, -8], ['gun', 10, -7], ['guard', 6, -7]], 'Recovery team. Kill them all', { say: ['marl_18'], cp: true, at: [0, -6, 0], arm: 'service' }),
    say('marl_19'),
    boss('juggernaut', 'Stop the Juggernaut'),
    say('marl_20'),
  ] },
  { map: 'manor', name: 'OLD MONEY', sub: 'The man who pays for all of it', crowd: true, tape: ['you_07', 11.2, -24.5], steps: () => [
    give('compact'),
    { obj: 'Find the old man. He\'ll be in the ballroom', enter() { talk('marl_21'); J.who.lord = C.dummies().find(d => d.mf?.kind === 'lord') ?? null; if (!J.who.lord) { const p = spot(12.6, -22.6); J.who.lord = C.spawn(p.x, p.z, { ...VOSS, shirt: 0x4a1420 }); J.who.lord.hold = true; } J.who.lord.story = true; }, done() { const d = J.who.lord; return !d || !up(d) || near(d.root.x, d.root.z) < 2.8 && flat(d) && quiet(); }, mark() { return J.who.lord ? over(J.who.lord) : null; } },
    meet('lord', ['lord_01', 'lord_02', 'lord_03', 'lord_04'], 'Hear him out', { r: 3.4 }),
    { obj: 'Kill the old man', enter() { this.d = J.who.lord; }, done() { return !this.d || !this.d.alive; }, mark() { return this.d ? over(this.d) : null; } },
    say('marl_22', 'marl_23'),
  ] },
  { map: 'lab', name: 'THE CHAIR', sub: 'Nine years ago you drew this room', tape: ['you_08', -5, 8.5], at: [-3.5, 3.4, 0], steps: () => [
    act(() => { const f = C.ahead(1.0, 0.4), g = C.ahead(1.0, -0.4); J.kit.push(C.makeTool('pumpgun' in C.guns ? 'pumpgun' : 'shotgun' in C.guns ? 'shotgun' : 'pistol', f.x, f.y, f.z), C.makeTool('machete', g.x, g.y, g.z)); }),
    say('voss_07', 'voss_08'),
    fight([['orderly', 2, -5.3], ['orderly', 1.4, 1.8], ['orderly', 5.4, -0.6]], 'Survive', {}),
    fight([['guard', 2, -5.3], ['guard', 1.4, 1.8], ['gun', 5.4, -0.6]], 'Survive', { cp: true, at: [-3.5, 3.4, 0], arm: 'shotgun' }),
    fight([['heavy', 2, -5.3], ['guard', 1.4, 1.8], ['orderly', 5.4, -0.6], ['orderly', 1, -2.5]], 'Survive all of them', { say: ['voss_09'], cp: true, at: [-3.5, 3.4, 0], arm: 'shotgun' }),
    say('voss_10', 'voss_11'),
    cast('voss', VOSS, -3.2, -8.3, 1.57),
    meet('voss', ['voss_12'], 'Go round behind the window', { cp: true, at: [-3.5, 3.4, 0], again() { const p = spot(-3.2, -8.3), d = J.who.voss = C.spawn(p.x, p.z, VOSS); if (d) { d.hold = d.story = true; d.yaw = d.faceYaw = 1.57; } }, arm: 'machete' }),
    { obj: 'Kill Voss, or pick up the microphone', enter() { talk('marl_24'); this.it = item('mic', spot(-5.6, -7.35, true)); }, done() { const d = J.who.voss; if (!d || !d.alive) { J.ending = 'out'; drop(this.it); return true; } if (taken(this.it)) { J.ending = 'chair'; drop(this.it); return true; } return false; }, mark() { return Math.sin(J.t * 1.6) > 0 && J.who.voss ? over(J.who.voss) : t2.copy(this.it.m.position).setY(this.it.m.position.y + 0.28); } },
    { enter() { if (J.ending === 'out') talk('marl_25'); else { const d = J.who.voss; if (d && up(d)) J.q.push(['voss_13', d]); const p = spot(-3.4, -2.4), n = C.spawn(p.x, p.z, { ...M, shirt: 0xb9c2c4, pants: 0xb9c2c4 }); if (n) { n.hold = true; n.story = true; } talk('you_10', 'marl_26'); } }, done: () => quiet() },
  ] },
];

// ------------------------------------------------------------ small things steps use
const lives = d => !!d && d.alive && !d.gone && C.dummies().includes(d);
const up = d => !!d && d.alive && !d.gone && !d.gaveUp && C.dummies().includes(d);
const hurt = d => d.hp < d.maxHp * 0.97;
const flat = d => Math.abs(d.p.pelvis.pos.y - (C.head().y - 0.75)) < 1.6;
const over = d => d.p?.head ? t2.copy(d.p.head.pos).setY(d.p.head.pos.y + 0.38) : null;
function nearest(L) { let b = null, m = 1e9; for (const d of L) if (up(d)) { const q = near(d.root.x, d.root.z); if (q < m) { m = q; b = d; } } return b ? over(b) : null; }
function turn(d) { d.story = false; d.hold = false; d.goal = null; d.aggro = true; d.gaveUp = false; }
function foe(kind, x, z, w) {
  const p = spot(x, z), o = { orderly: ORDERLY, guard: GUARD, gun: GUN, heavy: HEAVY, thug: THUG }[kind]; const d = C.spawn(p.x, p.z, { ...o, scale: (o.scale ?? 1) * (0.97 + Math.random() * 0.06) });
  if (d) { d.aggro = true; J.foes.push(d); } return d;
}
// the closest place to stand that you can walk to from the chapter's start (or the top of whatever's there, for something left on a desk)
function spot(x, z, high = false) {
  if (high) return V(x, C.top(x, z), z);
  const s = J.from; for (let r = 0; r < 14; r++) for (let a = 0; a < (r ? 10 : 1); a++) { const X = x + Math.cos(a * 0.628) * r * 0.3, Z = z + Math.sin(a * 0.628) * r * 0.3; if (C.navFree(X, Z) && C.path(s[0], s[1], X, Z)) return V(X, C.ground(X, Z), Z); }
  return V(x, C.ground(x, z), z);
}
function body(k) { const d = J.who[k]; if (!d || d.gone || !C.dummies().includes(d)) return spot(3.6, -3.2); const p = d.p.chest.pos; return V(p.x, Math.max(C.ground(p.x, p.z) + 0.1, p.y + 0.14), p.z); }
const mats = {}, mat = (k, c, o = {}) => mats[k] ??= new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.16), ...o, ...(o.emissive != null ? { emissive: new THREE.Color(o.emissive) } : {}) });
function item(kind, p) {
  const g = new THREE.Group(), box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  if (kind === 'file') { box(0.23, 0.012, 0.31, mat('fold', 0xb89a5c), 0, 0.006); box(0.21, 0.006, 0.29, mat('page', 0xe9e4d6), 0.004, 0.015, 0.003); box(0.09, 0.013, 0.02, mat('fold', 0xb89a5c), 0.06, 0.006, -0.163); }
  else if (kind === 'book') { box(0.2, 0.035, 0.27, mat('page', 0xe9e4d6), 0.004, 0.022); for (const y of [0.002, 0.042]) box(0.21, 0.005, 0.28, mat('cover', 0x3a1512), 0, y); box(0.006, 0.043, 0.28, mat('cover', 0x3a1512), -0.105, 0.022); }
  else if (kind === 'phone') { box(0.072, 0.009, 0.148, mat('dark', 0x111215), 0, 0.005); const s = box(0.064, 0.001, 0.136, mat('scr', 0x20303c, { emissive: 0x5f8fae, emissiveIntensity: 0.9 }), 0, 0.0101); s.name = 'scr'; }
  else if (kind === 'tape') { box(0.1, 0.012, 0.064, mat('dark', 0x111215), 0, 0.006); box(0.086, 0.001, 0.036, mat('page', 0xe9e4d6), 0, 0.0126, -0.007); for (const x of [-0.021, 0.021]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 10), mat('dark', 0x111215)); c.position.set(x, 0.0133, -0.004); g.add(c); } }
  else if (kind === 'mic') { const c = (r, h, y, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m); q.position.y = y; g.add(q); return q; }; c(0.055, 0.018, 0.009, mat('dark', 0x111215)); c(0.006, 0.2, 0.11, mat('steel', 0x8d949b)); c(0.019, 0.055, 0.235, mat('steel', 0x8d949b)); const l = c(0.005, 0.004, 0.02, mat('red', 0x300000, { emissive: 0xff2010 })); l.position.x = 0.035; }
  else {   // eight toe tags on a wire ring, on a hook, on a chain up into the dark
    const st = mat('steel', 0x8d949b), c = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.6, 6), st); c.position.y = 0.98; g.add(c);
    const k = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14, 4.4), st); k.position.y = 0.14; k.rotation.z = 2.6; g.add(k); const w = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.003, 5, 18), st); w.position.y = 0.05; g.add(w);
    for (let i = 0; i < 8; i++) { const a = -1.25 + i * 0.357, t = box(0.05, 0.095, 0.002, mat('tag', 0xd8cfa8), Math.sin(a) * 0.075, 0.05 - Math.cos(a) * 0.075 - 0.03, (i % 3 - 1) * 0.012); t.rotation.set(0, (i % 3 - 1) * 0.3, a * 0.8); }
  }
  g.position.copy(p); g.rotation.y = Math.random() * 0.8 - 0.4; C.scene.add(g); const it = { m: g, t: 0, look: 0 }; J.items.push(it); return it;
}
function drop(it) { const i = J.items.indexOf(it); if (i >= 0) J.items.splice(i, 1); wipe(it.m); }
const wipe = g => { g.removeFromParent(); g.traverse(o => o.geometry?.dispose()); };
function taken(it) {
  const p = it.m.position, h = C.head(); if (C.map() === 'lab' && p.z < -7 && h.z > -7) return false;   // (not through the window)
  if (C.inVR()) { for (const k of C.hands()) if (k.pos && k.pos.distanceTo(p) < 0.19) return true; return Math.hypot(h.x - p.x, h.z - p.z) < 0.9 && h.y - p.y > 0.95 && p.y - C.ground(p.x, p.z) < 0.35 && C.hands().some(k => k.pos && Math.hypot(k.pos.x - p.x, k.pos.z - p.z) < 0.3 && k.pos.y - p.y < 0.6); }
  t0.subVectors(p, h); const L = t0.length(); return L < 2.3 && Math.hypot(t0.x, t0.z) < 1.5 && t0.normalize().dot(C.dir(t1)) > 0.86;
}

// ------------------------------------------------------------ talking. J.q: [id, somebody (or nobody: it's in your ear)]
function talk(...l) { for (const i of l) J.q.push([i, null]); }
const quiet = () => !J.q.length && J.sayT <= 0;
function speak(dt) {
  if (J.sayT > 0) { J.sayT -= dt; return; } if (!J.q.length) return;
  const [id, d] = J.q.shift(), text = LINES[id], secs = 1.5 + text.length * 0.056;
  if (d) { if (!d.alive || d.gone) return; d.line?.stop?.(); C.say(d, 'story', { i: at[id], now: true, far: 60, boss: true }); J.sayT = Math.max(0.6, d.line ? d.line.end - C.now() : secs) + 0.35; return; }
  const heard = C.has(id) ? C.line(id) : null; J.sayT = (heard ? heard.end - C.now() : secs) + 0.35; J.heard = heard;
  if (!heard) { plate(id, text); radio.t = secs + 0.2; } C.pulse(0.12, 25);
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), tex }; };
const sheet = (w, h, tex, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.renderOrder = order; m.visible = false; m.layers.set(C.eyes); return m; };
function wrap(g, text, w) { const out = ['']; for (const q of text.split(' ')) { const t = out[out.length - 1] ? out[out.length - 1] + ' ' + q : q; if (g.measureText(t).width > w && out[out.length - 1]) out.push(q); else out[out.length - 1] = t; } return out; }
function plate(id, text) {
  const [who, col] = WHO[id.split('_')[0]], { g, tex } = radio, W = 1024, H = 224; g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 40px Helvetica, Arial, sans-serif'; const L = wrap(g, text, 900).slice(0, 3), h = 62 + L.length * 48, y = H - h - 4;
  g.fillStyle = 'rgba(9,10,13,.78)'; g.beginPath(); g.roundRect(30, y, W - 60, h, 18); g.fill(); g.fillStyle = col; g.font = 'bold 27px Helvetica, Arial, sans-serif'; g.fillText(who, W / 2, y + 27); g.fillStyle = '#f4f5f6'; g.font = '600 40px Helvetica, Arial, sans-serif'; L.forEach((l, i) => g.fillText(l, W / 2, y + 74 + i * 48)); tex.needsUpdate = true;
}
// what's written on something you've picked up: it hangs in front of you till you walk off or it's had long enough
function paper(title, lines) {
  const { g, tex, m } = card, W = 768, H = 540; g.fillStyle = '#e6dfcd'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(120,95,50,.10)'; for (let i = 0; i < 260; i++) g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 22, 1.5);
  g.fillStyle = '#7a1512'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = 'bold 54px "Courier New", Courier, monospace'; g.fillText(title, 48, 72, W - 96); g.fillRect(48, 108, W - 96, 4); g.fillStyle = '#23201b'; g.font = 'bold 32px "Courier New", Courier, monospace'; let y = 160; for (const l of lines) { for (const q of wrap(g, l, W - 96)) { g.fillText(q, 48, y); y += 42; } y += 16; } tex.needsUpdate = true;
  const h = C.head(), d = C.dir(t1).setY(0).normalize(); m.position.set(h.x + d.x * 0.95, h.y + 0.09, h.z + d.z * 0.95); m.lookAt(h.x, h.y, h.z); m.visible = true; card.t = 13; card.at = h.clone();
}

// ------------------------------------------------------------ starting, dying, going on
export function init(ctx) { C = ctx; load(); }
function build() {
  radio = { ...canvas(1024, 224), t: 0 }; radio.m = sheet(1.15, 0.2516, radio.tex, 996); C.camera.add(radio.m);
  card = { ...canvas(768, 540), t: 0 }; card.m = sheet(0.6, 0.422, card.tex, 994); C.scene.add(card.m);
  arrow = { ...canvas(128, 160), key: '' }; arrow.m = sheet(0.2, 0.25, arrow.tex, 992); C.scene.add(arrow.m);
  dark = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthTest: false, depthWrite: false, fog: false })); dark.position.z = -0.35; dark.renderOrder = 990; dark.visible = false; dark.layers.set(C.eyes); C.camera.add(dark);
}
export const has = i => !!CH[i] && !!C.maps()[CH[i].map];
export function start(i, cp = 0) {
  const c = CH[i]; if (!has(i)) return false; if (C.online()) { C.banner('NOT ONLINE', 'The story is for one player', 2.5); return false; }
  clear(true); if (C.map() !== c.map) C.setMap(c.map); C.empty(); C.bare(); C.fresh(); if (c.crowd) C.crowd(); if (!radio) build();
  const S = c.steps(); if (!S[cp]?.cp) cp = 0; const a = (cp && S[cp].at) || c.at || null; if (a) C.place(a[0], a[1], a[2]); else C.toStart();
  const h = C.head(); J = { i, c, S, n: -1, cp, t: 0, st: 0, q: [], sayT: 0, obj: '', who: {}, foes: [], items: [], kit: [], from: [h.x, h.z], over: false, fade: 1, keep: false, nag: 0 }; stats.started++;
  if (cp && S[cp].arm) { const f = C.ahead(0.7, 0.3); J.kit.push(C.makeTool(S[cp].arm in C.guns ? S[cp].arm : 'pistol', f.x, f.y, f.z)); }
  if (!SAVE.tapes.includes(i)) { const s = spot(c.tape[1], c.tape[2]); J.tape = item('tape', s.setY(s.y + 0.02)); J.tape.free = true; }
  if (!cp) C.banner(c.name, c.sub, 5); step(cp, true); return true;
}
function step(n, first = false) {
  J.n = n; J.st = 0; J.nag = 0; const s = J.S[n]; if (!s) { finish(); return; }
  if (s.cp) { J.cp = n; if (J.i === SAVE.open) { SAVE.cp = n; save(); } } if (first && n) s.again?.();
  J.obj = s.obj ?? ''; s.enter?.(); if (!J) return; if (s.obj) { if (!first || n) C.note(s.obj, 6); C.pulse(0.2, 30); }
}
export function clear(quietly = false) {
  if (!J || J.keep) return false; const k = J; J = null; k.heard?.stop?.(); for (const it of k.items) wipe(it.m); for (const t of k.kit) if (t && !t.held && !t.holster && C.tools().includes(t)) C.removeTool(t);
  if (radio) { radio.t = card.t = 0; radio.m.visible = card.m.visible = arrow.m.visible = dark.visible = false; } if (!quietly && !k.over) C.note('Story stopped. STORY on the main menu carries on', 4); return true;
}
export function hide() { if (radio) radio.m.visible = card.m.visible = arrow.m.visible = false; }
export function died() { if (!on()) return false; stats.died++; J.dead = true; J.q.length = 0; radio.t = 0; J.heard?.stop?.(); C.banner('SUBJECT NINE DIED', 'Starting again from the last checkpoint', 3.2); return true; }
export function retry() { if (!J?.dead) return false; const { i, cp } = J; J.keep = false; return start(i, cp); }
function finish() {
  if (J.over) return; J.over = true; J.endT = 3.6; J.obj = ''; stats.done++; const last = J.i === CH.length - 1; C.reward(25);
  if (J.i === SAVE.open) { SAVE.cp = 0; if (last) SAVE.done = true; else SAVE.open++; } if (last) SAVE.end[J.ending ?? 'out']++; save();
  if (last) { J.endT = 1e9; C.banner(J.ending === 'chair' ? 'BACK TO WORK' : 'SUBJECT NINE', J.ending === 'chair' ? 'The end. There was another way out' : 'The end. There was another way to go', 8); setTimeout(() => C.note(SAVE.tapes.length + ' of 8 tapes found', 6), 8500); } else C.banner('CHAPTER ' + (J.i + 1) + ' DONE', 'Next: ' + CH[J.i + 1].name, 4);
}
export function tick(dt, real) {
  if (!J) return; J.t += dt; J.st += dt;
  // your eyes opening, or closing at the end of a chapter
  if (J.over) J.fade = J.endT < 1.2 ? Math.min(1, J.fade + real * 1.2) : J.fade; else J.fade = Math.max(0, J.fade - real * (J.c.wake && !J.cp ? 0.32 : 0.8));
  dark.visible = J.fade > 0.004; dark.material.opacity = J.c.wake && !J.cp && !J.over ? Math.min(1, J.fade * 1.15 + (J.fade > 0.25 && J.fade < 0.7 ? 0.35 * Math.max(0, Math.sin(J.fade * 24)) : 0)) : J.fade;
  if (radio.t > 0) radio.t -= dt; radio.m.visible = radio.t > 0; if (radio.m.visible) { radio.m.position.set(0, C.inVR() ? -0.36 : -0.55, -1.45); radio.m.material.opacity = Math.min(1, radio.t * 4); }
  if (card.t > 0) { card.t -= dt; card.m.visible = true; card.m.material.opacity = Math.min(1, card.t * 2); if (C.head().distanceTo(card.at) > 1.5) card.t = Math.min(card.t, 0.4); if (card.t <= 0) card.m.visible = false; }
  if (J.over) { arrow.m.visible = false; if ((J.endT -= dt) <= 0) { const n = J.i + 1; J.endT = 1e9; C.next(n); } return; }
  if (J.dead || C.dead()) { arrow.m.visible = false; return; }
  speak(dt);
  if (J.tape && taken(J.tape)) { drop(J.tape); J.tape = null; SAVE.tapes.push(J.i); save(); C.reward(10); C.sfx.click?.(); C.note('Tape ' + SAVE.tapes.length + ' of 8', 3); J.q.push([J.c.tape[0], null]); }
  // whoever's got something to say looks at you; whoever's after you opens the doors in the way
  if ((J.slow = (J.slow ?? 0) - dt) <= 0) {
    J.slow = 0.4; const h = C.head();
    for (const d of Object.values(J.who)) if (d && lives(d) && d.story && d.state === 'stand' && !d.mf && near(d.root.x, d.root.z) < 7 && flat(d)) d.faceYaw = Math.atan2(h.x - d.root.x, h.z - d.root.z);
    for (const d of C.dummies()) if (d.alive && d.aggro && d.steer && d.state === 'stand') { const p = d.p.pelvis.pos; for (const o of C.doors.near(p.x, p.z) ?? []) if (Math.abs(o.a) < 0.1 && !o.held && Math.abs(o.y + 1 - p.y) < 1.2) { if (Math.hypot(p.x - o.x, p.z - o.z) < o.w + 0.35) C.doors.toggle(o, p); } }
  }
  const s = J.S[J.n]; s.tick?.(dt); if (!J) return; const p = s.mark?.() ?? null; point(p);
  if (s.obj && J.obj && (J.nag += dt) > 40) { J.nag = 0; C.note(J.obj, 5); }
  if (s.done()) { if (J) step(J.n + 1); }
}
// the arrow over where you're going, and how far off it is
function point(p) {
  const h = C.head(); const L = p ? h.distanceTo(p) : 0; arrow.m.visible = !!p && L > 1.1; if (!arrow.m.visible) return;
  const key = L > 4 ? Math.round(L) + ' m' : ''; if (key !== arrow.key) { arrow.key = key; const { g } = arrow; g.clearRect(0, 0, 128, 160); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(10,10,12,.85)'; g.fillStyle = '#e8792b'; g.beginPath(); g.moveTo(34, 78); g.lineTo(94, 78); g.lineTo(64, 122); g.closePath(); g.stroke(); g.fill(); g.font = 'bold 36px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeText(key, 64, 48); g.fillText(key, 64, 48); arrow.tex.needsUpdate = true; }
  arrow.m.position.copy(p); arrow.m.position.y += 0.05 + Math.sin(J.t * 3) * 0.02; arrow.m.quaternion.copy(C.quat()); arrow.m.scale.setScalar(Math.max(0.7, L * 0.34)); arrow.m.material.opacity = Math.min(0.95, (L - 1.1) * 2);
}

// ------------------------------------------------------------ the main menu's page
export function rows(go) {
  const L = []; if (SAVE.open || SAVE.cp) { if (!SAVE.done) L.push({ label: () => 'CARRY ON:  ' + (SAVE.open + 1) + '. ' + CH[SAVE.open].name, act: () => go(SAVE.open, SAVE.cp) }); }
  CH.forEach((c, i) => L.push({ label: () => i <= SAVE.open ? (i + 1) + '.  ' + c.name + (SAVE.tapes.includes(i) ? '   · TAPE' : '') : (i + 1) + '.  LOCKED', locked: () => i > SAVE.open, act: () => { if (i <= SAVE.open) go(i, 0); } })); return L;
}
export const noteLine = () => SAVE.done ? SAVE.tapes.length + ' of 8 tapes found' + (SAVE.end.out && SAVE.end.chair ? ' · both endings seen' : ' · one ending left') : 'You wake up on the floor. It isn\'t yours.';
