// The tutorial: first-time players get it before anything else (the main menu shows only
// START TUTORIAL until it's done); after that it's under HOW TO PLAY and TUTORIAL. It runs in its
// own wing (maps/tutorial.js): seven rooms in a row, one lesson each, joined by locked doors.
// Each room's table has only that lesson's weapons, and its dummies wake when you get there.
// Do the room's lesson and the creator buzzes you through: the buzzer goes, the light over the
// door turns green, the door slides open, and once you're through it shuts behind you (the room
// you left is tidied away).
//
// Each step plays a recorded voice line (Atlas records them: audio/tutorial/<id>.mp3; until a
// file is there the subtitle just stays up for as long as it takes to read), shows the words and
// the objective on the screen on the room's wall, and, where it makes sense, waits until you've
// actually done the thing.
// Stuck? A hint comes up after a while, and you can skip a step (headset: push the right stick
// up and let go; keyboard: Enter): skipping the walk through a door takes you through it. Hold it
// for three seconds to end the tutorial.
//
// LINES is the script: the words here are the subtitles AND what Atlas reads out.
// tutorial/SCRIPT.md is made from it (tutorial/make_script.py): change the words here, then run that.
// A line's id is its recording: never give an id new words (make a new id instead).
// Never synthesised voices: no file, no sound.
import * as THREE from '../vendor/three.module.js';
import { audioCtx } from './audio.js?v=66';
import ROOM from './maps/tutorial.js?v=66';

// ------------------------------------------------------------------ the first-boot flag
// goreLabTutorial: 'pending' = first-time player (menu shows only START TUTORIAL), 'done' =
// finished it (or ended it), 'veteran' = had saves from before the tutorial existed.
// (Read here, while main.js loads, before it has saved anything this session.)
const KEY = 'goreLabTutorial';
let flag = null;
try {
  flag = localStorage.getItem(KEY);
  if (!flag) {
    const old = ['goreLabSettings', 'goreLabKills', 'goreLabShop', 'goreLabName', 'goreLabBest', 'goreLabBrawlBest'].some(k => localStorage.getItem(k) != null);
    flag = old ? 'veteran' : 'pending';
    localStorage.setItem(KEY, flag);
  }
  // the wing is never a map to come back to: if the game was shut mid-tutorial, start on the lab
  const st = JSON.parse(localStorage.getItem('goreLabSettings') || 'null');
  if (st?.map === 'tutorial') { st.map = 'lab'; localStorage.setItem('goreLabSettings', JSON.stringify(st)); }
} catch { flag = flag ?? 'done'; }   // (private mode: don't force it on anyone)
// ?firstboot in the address: behave like a first boot this session (nothing saved)
let forced = /[?&]firstboot\b/.test(location.search);
export const firstTime = () => forced || flag === 'pending';
function markDone() { flag = 'done'; forced = false; try { localStorage.setItem(KEY, 'done'); } catch { /* private mode */ } }

// ------------------------------------------------------------------ the script
// id: the voice file (audio/tutorial/<id>.mp3). text: said out loud and shown as the subtitle.
// note: what's going on (for the recording). task: what you have to do (on screen only).
// vr / desk: the hint if you're stuck, in the headset / on a keyboard (on screen only).
// wait: a check from CHECKS, the step waits until it passes.
// buzz: n = this line buzzes door n open (as it starts) and waits for you to walk through it;
// the rooms are counted by these (room 0 until the first buzz line, and so on).
// exit: the very last line opens the way out. silent: a text box, no voice. added: new in the
// rooms version (SCRIPT.md marks it, so Atlas knows to record it).
const THROUGH = { wait: 'through', task: "Go through the door.",
  vr: "Walk through the open door (its light is green). Or push the right stick up to be taken through.", desk: "Walk through the open door (its light is green). Or press Enter to be taken through." };
export const LINES = [
  // ---------------------------------------------- room 1: INTAKE
  { id: 't01_welcome', text: "Hi, this is the creator of gorelab, welcome! this tutorial will guide you to how to know every nook and cranny of this game. lets get started.",
    note: "Atlas's opener. The player has just loaded into the intake room (room 1 of 7)." },
  { id: 't02_room', text: "This is the training room. Everything in here is fake. Mostly.",
    note: "A beat of dark humour while they look around." },
  { id: 't03_walk', text: "First, your legs. Push the left stick to walk, and flick the right stick to turn. On a keyboard, it's W, A, S, D and the mouse.",
    note: "Waits until they walk a couple of steps.", wait: 'walk', task: "Walk a few steps.",
    vr: "Left stick: walk. Right stick: turn.", desk: "W A S D to walk. Click the game first, then the mouse looks around." },
  { id: 't04_jump', text: "A makes you jump. Space on a keyboard. You can climb up onto crates and tables.",
    note: "Just information. There are crates in the intake room." },
  { id: 's1_buzz', added: true, text: "Okay, you may continue.",
    note: "Plays as the buzzer goes and the door to the range slides open. Then waits for them to walk through.", buzz: 0, ...THROUGH },
  // ---------------------------------------------- room 2: THE RANGE (pistol, shotgun)
  { id: 't05b_range', added: true, text: "This is the range. On the table, a pistol and a shotgun. That's all you get in here.",
    note: "Replaces t05_table. They've just walked into the range; the table is beside them, three dummies down range." },
  { id: 't06_grab', text: "Reach out and squeeze the grip button to pick up a gun. Keyboard players, look at it and press E.",
    note: "Waits until they're holding a gun.", wait: 'grabGun', task: "Pick up a gun from the table.",
    vr: "Grip button (middle finger) with your hand on the gun.", desk: "Look straight at a gun on the table and press E (or right click)." },
  { id: 't07_pull', text: "Tip: point at something out of reach and squeeze, and it flies to your hand.",
    note: "Force-pull. Just information." },
  { id: 't08_shoot', text: "Point it at a dummy and pull the trigger. Left click on a keyboard. Don't worry, they signed a waiver.",
    note: "Waits until they hit a dummy.", wait: 'shoot', need: 'dummy', task: "Shoot a dummy.",
    vr: "Index-finger trigger. Aim down the barrel at the dummies down range.", desk: "Put the crosshair on a dummy and left click." },
  { id: 't09_layers', text: "Hit the same spot again and it goes deeper. Skin, then muscle, then bone.",
    note: "How wounds work." },
  // (silent until Atlas re-records these two for the belt reload: the old recordings describe the old way)
  { id: 't10_reload', silent: true, text: "Guns run dry. Your ammo's on your belt. When the pistol's empty the magazine drops out on its own. Pull the right stick down to drop it early. On a keyboard, just press R.",
    note: "Waits until they start a reload. Skipped if RELOADING is off.", wait: 'reload', task: "Reload your gun.",
    vr: "Empty the gun (or pull the RIGHT stick down to drop the magazine). Then reach to your belt. (A full gun has nothing to reload: fire a few first.)", desk: "Holding a gun: press R. (A full gun has nothing to reload: fire a few first.)" },
  { id: 't11_mag', silent: true, text: "Reach down with your free hand, grab a fresh magazine off your belt, and push it up into the gun. Shotgun shells go in one at a time underneath, then pump it.",
    note: "VR belt reloads." },
  { id: 't12b_reloadset', added: true, text: "Hate reloading? Go to SETTINGS and switch RELOADING off, and your ammo never runs out. Switch it back on whenever you want it real.",
    note: "Replaces t12_infinite. The RELOADING setting (in SETTINGS on the main menu, and in the in-game menu)." },
  { id: 't13_holster', text: "To put a gun away, let go of it at your hip, or over your right shoulder. Grip there to draw it again. B on a keyboard.",
    note: "Waits until something is holstered.", wait: 'holster', task: "Holster a weapon.",
    vr: "Move the gun to your hip or over your right shoulder and let go of the grip.", desk: "Holding a gun: press B. Press B again to draw it." },
  { id: 't14_twohand', text: "Rifles and shotguns like two hands. Grab the front of the gun with your other hand to steady it.",
    note: "Two-handed guns (the shotgun's on the table)." },
  { id: 't15_kill', text: "Now, finish one off. Head, heart, wherever. Keep going until they stop moving.",
    note: "Waits for a kill.", wait: 'kill', need: 'dummy', task: "Kill a dummy.",
    vr: "Keep shooting. Headshots end it quickest.", desk: "Keep clicking. Headshots end it quickest." },
  { id: 't16_kills', text: "That's a kill. Kills are your money here, except you never spend them. The more you rack up, the more you unlock in the shop.",
    note: "Kills, score and the shop currency." },
  { id: 't17_score', text: "Survival mode counts the waves you last, and Street Brawl times your run. Beat your own best.",
    note: "The other scores." },
  { id: 't18_guns', text: "Different guns, different mess. The pistol chips pieces off a head. The revolver and the shotgun take the whole thing.",
    note: "Ways to kill: guns." },
  { id: 's2_buzz', added: true, text: "Alright, that'll do. Go on through.",
    note: "Plays as the buzzer goes and the door to the blades room slides open. Then waits for them to walk through.", buzz: 1, ...THROUGH },
  // ---------------------------------------------- room 3: BLADES (knife, machete, katana)
  { id: 't19_blade', text: "Guns are loud. Blades are personal. Grab the knife or the machete.",
    note: "Waits until they hold a blade. The blades room's table has the knife, machete and katana.", wait: 'blade', task: "Pick up a blade.",
    vr: "The knife, machete and katana are on the table.", desk: "Holster or drop the gun (B or E), then look at a blade and press E." },
  { id: 't20_slash', text: "Swing to slash. Thrust to stab, and the blade stays stuck in. Grip it again to yank it out.",
    note: "Waits until they cut or stab a dummy.", wait: 'slash', need: 'dummy', task: "Cut or stab a dummy.",
    vr: "Walk up to a dummy and swing through it.", desk: "Walk up close and click to swing." },
  { id: 't21_throat', text: "With the knife, lay the blade on someone's throat and draw it across. On a keyboard, aim at the neck up close and click.",
    note: "Throat slitting (knife only)." },
  { id: 't22_guts', text: "Slash the belly and the guts spill out. Reach into a hole, grip an organ, and pull. The trigger crushes it.",
    note: "Guts and organs." },
  { id: 't23_limb', text: "Time to take something off. Grab the katana and swing hard through an arm, a leg, or a neck.",
    note: "Waits until something is cut off. Skipped if limbs can't come off (GORE settings).", wait: 'limb', need: 'dummy', task: "Cut something off a dummy.",
    vr: "Swing the katana fast, right through a limb.", desk: "Hold the katana, get close and click to swing through an arm or the neck." },
  { id: 't24_anywhere', text: "The katana cuts wherever you swing it, at any angle. And the pieces can be cut again.",
    note: "Cut anywhere." },
  { id: 'x_skinning', silent: true, title: 'SKINNING',
    text: "With an empty hand, pinch the edge of a wound with just the trigger (keyboard: hold the left button) and pull away to peel the skin. Keep pulling and the strip comes away. Pinch a cut-off end and the whole sleeve of skin slides off.",
    note: "Text box only, no voice line: shown for reading time, no task." },
  { id: 's3_buzz', added: true, text: "Look at that mess. Okay, next room.",
    note: "Plays as the buzzer goes and the door to the power tools room slides open. Then waits for them to walk through.", buzz: 2, ...THROUGH },
  // ---------------------------------------------- room 4: POWER TOOLS (chainsaw, hand saw, bat, hammer)
  { id: 's4_tools', added: true, text: "Power tools. A chainsaw, a hand saw, a bat and a hammer. Pick your favourite.",
    note: "They've just walked into the power tools room; the table's right beside the door." },
  { id: 't25_chainsaw', text: "The chainsaw needs starting. Hold it, grab the cord with your other hand and yank. Then hold the trigger and lean in. On a keyboard, just click.",
    note: "Chainsaw pull-start." },
  { id: 't26_handsaw', text: "The hand saw is slower. Lay it on a limb and saw back and forth. Slow is the point.",
    note: "The hand saw (desktop: aim and hold the click)." },
  { id: 't27_bones', text: "Bats and hammers break bones. Skulls dent, then they burst. And the hammer's claw goes in.",
    note: "Blunt weapons. Waits until they break (or saw through) a bone.", wait: 'bones', need: 'dummy', task: "Break a bone.",
    vr: "Swing the bat or the hammer hard at an arm or a leg.", desk: "Hold the bat or the hammer, get close and click at an arm or a leg." },
  { id: 't28_wrench', text: "Grab an arm or a neck, squeeze the trigger, and wrench it. Snap. Do it again and it comes right off. On a keyboard, hold it with E, then click.",
    note: "Breaking and ripping by hand." },
  { id: 's4_buzz', added: true, text: "Good enough for me. Door's open.",
    note: "Plays as the buzzer goes and the door to the blast bay slides open. Then waits for them to walk through.", buzz: 3, ...THROUGH },
  // ---------------------------------------------- room 5: BLAST BAY (grenades, barrels, taser, flamethrower)
  { id: 's5_blast', added: true, text: "The blast bay. The walls can take it. You probably can't, so keep your distance.",
    note: "They've just walked into the blast bay: barrels and dummies at the far end, grenades, a taser and a flamethrower on the table." },
  { id: 't31b_pin', added: true, text: "Grenades won't go off until you pull the pin. Hold one, hook the ring with your other hand, and pull. P on a keyboard. Then throw it, fast.",
    note: "Replaces t31_boom (first half). Grenades on the table. Waits until they pull a grenade's pin.", wait: 'pin', task: "Pull a grenade's pin.",
    vr: "Hold a grenade in one hand, hook the ring with the other hand's grip and pull away.", desk: "Look at a grenade on the table, press E to pick it up, then press P." },
  { id: 't31c_boom', added: true, text: "Explosive barrels, grenades, mines and rockets all set each other off. Line them up and watch.",
    note: "Replaces t31_boom (second half). Waits until something blows up.", wait: 'boom', need: 'dummy', task: "Blow something up.",
    vr: "Throw the live grenade at the barrels, or shoot a barrel.", desk: "Let go of the live grenade (E) near the barrels, or shoot a barrel (your pistol: B draws it)." },
  { id: 't32_other', text: "Fire burns them down to the bone, the taser locks them up stiff, and anything on a shelf can go at someone's head.",
    note: "Ways to kill: the flamethrower and the taser on the table, the shelf of throwables." },
  { id: 's5_buzz', added: true, text: "Still got all your fingers? Good. On you go.",
    note: "Plays as the buzzer goes and the door to the control room slides open. Then waits for them to walk through.", buzz: 4, ...THROUGH },
  // ---------------------------------------------- room 6: CONTROL ROOM (the spawn gun)
  { id: 't33_spawngun', text: "Want more toys? Grab the spawn gun off the table. You can also get one from the menu.",
    note: "Waits until they hold the spawn gun (the control room's table has nothing else).", wait: 'spawnGun', task: "Pick up the spawn gun.",
    vr: "It's on the table, with a screen on top. Or menu: GET A SPAWN GUN.", desk: "Look at the spawn gun on the table (the one with a screen) and press E." },
  { id: 't34_spawn', text: "Push the stick up and down to pick something, left and right to change tabs, and pull the trigger to spawn it. Mouse wheel and Q on a keyboard.",
    note: "Waits until they spawn something.", wait: 'spawn', task: "Spawn something.",
    vr: "Stick on the spawn gun's hand: up/down picks, left/right changes tab. Trigger spawns at the blue dot.", desk: "Mouse wheel (or Z / X) picks, Q changes tab, click spawns at the blue dot." },
  { id: 't35_slowmo', text: "Some handy buttons. B is slow motion. T on a keyboard. Try it.",
    note: "Waits until slow motion is on.", wait: 'slowOn', task: "Turn slow motion on.",
    vr: "B on the right controller.", desk: "Press T." },
  { id: 't36_slowoff', text: "Beautiful, isn't it? Press it again to go back to normal speed.",
    note: "Waits until slow motion is off.", wait: 'slowOff', task: "Turn slow motion off.",
    vr: "B again.", desk: "T again." },
  { id: 't37_hostile', text: "X turns everyone hostile, so they come for you. H on a keyboard. Maybe not today.",
    note: "The hostile switch." },
  { id: 't38_clear', text: "And Y clears the whole room. Bodies, blood, the lot. C on a keyboard. Go on, clean up.",
    note: "Waits until the room is cleared.", wait: 'clear', need: 'dummy', task: "Clear the room.",
    vr: "Y on the left controller.", desk: "Press C." },
  { id: 't39_hurt', text: "Careful, you can get hurt too. Bones break, arms come off, and saws slip. It won't kill you. It'll just ruin your day.",
    note: "Player injuries." },
  { id: 't40_heal', text: "Grip a bleeding arm with your good hand to slow it down. Dislocated? Grab it and yank it back in.",
    note: "Fixing yourself up (desktop: J pops an arm back in; HEAL is in the GORE menu)." },
  { id: 's6_buzz', added: true, text: "You're a natural. Last room, keep moving.",
    note: "Plays as the buzzer goes and the door to the last room (out-processing) slides open. Then waits for them to walk through.", buzz: 5, ...THROUGH },
  // ---------------------------------------------- room 7: OUT-PROCESSING (the menu, the shop, the way out)
  { id: 't41_menu', text: "Now, the menu. Click either thumbstick, or press M on a keyboard.",
    note: "Waits until the menu is open.", wait: 'menuOpen', task: "Open the menu.",
    vr: "Press down on either thumbstick until it clicks.", desk: "Press M." },
  { id: 't42_shop', text: "Point at SHOP and pull the trigger. Or just click it.",
    note: "Waits until the shop page is open.", wait: 'shopOpen', task: "Open the SHOP.",
    vr: "Point at SHOP in the menu and pull the trigger.", desk: "Click SHOP in the menu." },
  { id: 't43_outfit', text: "Gloves, outfits, hair and accessories. The locked ones tell you how many kills they need. Hair's free, so try a new look.",
    note: "Waits until they change something in the shop. There's a mirror on the wall.", wait: 'shopChange', task: "Change something in the shop.",
    vr: "Point at the right half of a row to go forward, the left half to go back. Try HAIR.", desk: "Click the right half of a row to go forward, the left half to go back. Try HAIR." },
  { id: 't44_settings', text: "While you're in here, GORE sets how messy it gets, HEIGHT fixes how tall you are, and INSTRUCTIONS has every control in the game.",
    note: "The other menu rows." },
  { id: 't45_close', text: "Click the stick again to close the menu. M on a keyboard.",
    note: "Waits until the menu is closed.", wait: 'menuClose', task: "Close the menu.",
    vr: "Click either thumbstick.", desk: "Press M." },
  { id: 't46_maps', text: "From the main menu, PLAY takes you to every map. Downtown has shops and shopkeepers. Point a gun at them and watch their hands go up.",
    note: "Maps and the townsfolk." },
  { id: 't47_modes', text: "There's Survival, where zombies come in waves, and Street Brawl, five rounds of bare knuckles in the Backstreets.",
    note: "Game modes." },
  { id: 't48_multi', text: "And MULTIPLAYER. Host a game, give your friends the room code, and make a mess together.",
    note: "Multiplayer." },
  { id: 't49_end', text: "That's it. Every nook and cranny. Now go make a mess. Welcome to Gore Lab.",
    note: "The end: the exit door buzzes open, then it's back to the main menu, which now has everything.", exit: true },
];
// which room each line is in (counted by the buzz lines before it)
const ROOM_OF = []; { let r = 0; for (const L of LINES) { ROOM_OF.push(r); if (L.buzz != null) r = L.buzz + 1; } }

// ------------------------------------------------------------------ the game, as main.js hands it over
let C = null;
const V3 = THREE.Vector3;
const T = { running: false, pending: false, i: 0, t: 0, lineT: 0, lineLen: 3, lineDone: false, ok: false, okSeen: false, gap: 0, hint: false, why: '', need: '', base: {},
  hold: 0, src: null, sayId: 0, state: '', endT: 0, prevMap: 'lab', dirty: true, drawT: 0, room: 0 };
const SEG = ROOM.segments, DOORS = ROOM.doors;

// what you're holding, and what kind of thing it is
const held = () => C.hands().map(h => h.held?.type === 'tool' ? h.held.tool : null).filter(Boolean);
const isGun = t => !!t.def.muzzle && !t.def.spawner && !t.def.remote && !t.def.melee && !t.def.taser && !t.def.flame;
const isBlade = t => !!t.def.melee && !t.def.blunt;
const bodies = () => C.dummies.filter(d => !d.folk && !d.gone);
// how hurt / how cut up a body is, compared with when the step started
function hurtNow(d) { return { w: d.wounds?.length ?? 0, hp: d.hp ?? 0, alive: !!d.alive }; }
function cutNow(d) { return (d.bones?.filter(b => b.severed).length ?? 0) + (d.headGone ? 1 : 0) + (d.bone?.head?.severed ? 1 : 0) + (d.split ? 1 : 0) + (d.pieces?.length ?? 0) + (d.headPieces ? 1 : 0) + (d.headL ? 1 : 0); }
const brokeNow = d => (d.bones?.filter(b => b.broken).length ?? 0) + cutNow(d);
function seen(map, d, f) { if (!map.has(d)) map.set(d, f(d)); return map.get(d); }
function anyHurt() {
  const m = T.base.hurt;
  return bodies().some(d => { const b = seen(m, d, hurtNow), n = hurtNow(d); return n.w > b.w || n.hp < b.hp - 0.5 || (b.alive && !n.alive); });
}
const deadCount = () => C.dummies.filter(d => !d.folk && !d.alive).length;
const killsNow = () => Number.isFinite(C.S.kills) ? C.S.kills : 0;
const inRect = (r, x, z, pad = 0) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad;

// the checks a step can wait on: begin() when it starts, skip() a reason it can't be done here, done() when it's done
const CHECKS = {
  walk: { begin() { T.base.pos = C.headPos().clone(); }, done: () => Math.hypot(C.headPos().x - T.base.pos.x, C.headPos().z - T.base.pos.z) > 1.2 },
  grabGun: { done: () => held().some(isGun) },
  shoot: { begin() { T.base.hurt = new Map(); for (const d of bodies()) seen(T.base.hurt, d, hurtNow); }, done: () => anyHurt() },
  reload: { skip: () => C.S.reload === false ? 'RELOADING is off in the menu: your ammo never runs out.' : '', done: () => held().some(t => t.rl?.st) },
  holster: { done: () => C.tools.some(t => t.holster) },
  kill: { begin() { T.base.kills = killsNow(); T.base.dead = deadCount(); }, done: () => killsNow() > T.base.kills || deadCount() > T.base.dead },
  blade: { done: () => held().some(isBlade) },
  slash: { begin() { CHECKS.shoot.begin(); }, done: () => held().some(t => t.def.melee) && anyHurt() },
  limb: { skip: () => C.Dummy.gore.sever ? '' : 'LIMBS & HEADS COME OFF is off in the GORE settings.',
    begin() { T.base.cut = new Map(); for (const d of bodies()) seen(T.base.cut, d, cutNow); }, done: () => bodies().some(d => cutNow(d) > seen(T.base.cut, d, cutNow)) },
  bones: { begin() { T.base.bk = new Map(); for (const d of bodies()) seen(T.base.bk, d, brokeNow); }, done: () => bodies().some(d => brokeNow(d) > seen(T.base.bk, d, brokeNow)) },
  // the pin's out (grenades: g.pinned goes false when it's pulled; before pins existed, a lit fuse counts)
  pin: { begin() { T.boomN = C.barrels.length + C.grenades.length; }, done: () => C.grenades.some(g => g.pinned === false || g.fuse >= 0) },
  // (counted from the pin step: a grenade thrown the moment its pin's out still counts)
  boom: { begin() { T.base.n = T.boomN ?? C.barrels.length + C.grenades.length; }, done: () => C.barrels.length + C.grenades.length < T.base.n },
  spawnGun: { done: () => held().some(t => t.def.spawner) },
  spawn: { begin() { T.base.n = C.dummies.length + C.tools.length + C.barrels.length; }, done: () => held().some(t => t.def.spawner && t.cool > 0) || C.dummies.length + C.tools.length + C.barrels.length > T.base.n },
  slowOn: { done: () => !!C.S.slowmo },
  slowOff: { done: () => !C.S.slowmo },
  clear: { done: () => !bodies().length },
  menuOpen: { done: () => C.paused },
  shopOpen: { done: () => C.paused && C.UI.shop },
  shopChange: { begin() { T.base.shop = JSON.stringify(C.SHOP); }, done: () => JSON.stringify(C.SHOP) !== T.base.shop },
  menuClose: { done: () => !C.paused },
  // through the door that's just been buzzed open: once you're well inside the next room it shuts behind you
  through: {
    begin() { T.base.door = LINES[T.i].buzz; openDoor(T.base.door); },
    done() {
      const d = doors[T.base.door], to = SEG[T.base.door + 1], h = C.headPos();
      if (d.state === 'open' && inRect(to.room, h.x, h.z, 0.45) && Math.abs((d.axis === 'z' ? h.x - d.x : h.z - d.z)) > 0.9) closeDoor(d.i);
      return d.state === 'closed' && inRect(to.room, h.x, h.z);
    },
  },
};

// ------------------------------------------------------------------ voice lines
// Recorded lines only, fetched when they're about to be needed. A missing file is fine.
const VOL = 2.0, bufs = new Map();   // (the recordings sit around -26 dBFS: +6 dB, and the limiter below keeps the peaks clean)
// the voice's own little chain: a gentle leveller, then a hard ceiling just under full scale
let vbus = null;
function voiceBus(ac) {
  if (vbus?.context === ac) return vbus.input;
  const lev = ac.createDynamicsCompressor(); lev.threshold.value = -20; lev.knee.value = 8; lev.ratio.value = 2.5; lev.attack.value = 0.005; lev.release.value = 0.15;
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
  lev.connect(lim).connect(ac.destination);
  vbus = { context: ac, input: lev };
  return lev;
}
function load(id) {
  if (!bufs.has(id)) bufs.set(id, fetch('audio/tutorial/' + id + '.mp3').then(r => r.ok ? r.arrayBuffer() : null)
    .then(b => b && audioCtx().decodeAudioData(b)).catch(() => null));
  return bufs.get(id);
}
// time to read a line with no recording yet
const readTime = s => Math.max(2.6, s.split(/\s+/).length * 0.36 + 1.0);
function say(line) {
  hush();
  const my = ++T.sayId;
  T.lineT = 0; T.lineDone = false; T.lineLen = readTime(line.text);
  if (line.silent) { T.lineLen += 2.5; return; }   // a text box: nothing to play, a little longer to read it
  load(line.id).then(buf => {
    if (my !== T.sayId || !T.running || !buf || T.lineT > 1.5) return;   // (too late: it's being read instead)
    const ac = audioCtx(), src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; g.gain.value = VOL; src.connect(g).connect(voiceBus(ac)); src.start();
    T.src = src; T.lineLen = T.lineT + buf.duration + 0.35;
  });
}
function hush() { try { T.src?.stop(); } catch { /* already stopped */ } T.src = null; T.sayId++; }

// ------------------------------------------------------------------ the doors
// Sliding steel doors on the face of the wall, on the side you come from. Closed, each one's a
// solid box in the world (you, the dummies and anything thrown stop at it); opening, it slides
// along the wall and the box goes. A lamp over it on both sides: red locked, green open.
const doors = [];
let doorTex = null;
function doorTexture() {
  if (doorTex) return doorTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#5c6670'; g.fillRect(0, 0, 256, 512);
  for (let y = 24; y < 420; y += 44) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(10, y, 236, 4); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(10, y + 4, 236, 3); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(6, 6, 244, 500);
  for (let x = -40; x < 300; x += 36) { g.fillStyle = '#f2c21a'; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 18, 512); g.lineTo(x + 58, 440); g.lineTo(x + 40, 440); g.fill(); }
  g.fillStyle = 'rgba(20,20,20,.9)'; for (let x = -22; x < 300; x += 36) { g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 18, 512); g.lineTo(x + 58, 440); g.lineTo(x + 40, 440); g.fill(); }
  g.fillStyle = '#1a1e24'; g.fillRect(48, 196, 160, 56); g.fillStyle = '#e8e4da'; g.font = '900 26px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('AUTHORISED', 128, 214); g.font = '700 18px Roboto, Arial, sans-serif'; g.fillText('STAFF ONLY', 128, 238);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 512, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  doorTex = new THREE.CanvasTexture(c); doorTex.colorSpace = THREE.SRGBColorSpace; doorTex.anisotropy = 4;
  return doorTex;
}
const RED = 0xff2a1a, GREEN = 0x30ff6a, DIM = 0x401010;
function buildDoors() {
  removeDoors();
  const panelMat = new THREE.MeshLambertMaterial({ map: doorTexture() }), lampGeo = new THREE.BoxGeometry(0.32, 0.1, 0.06);
  DOORS.forEach((d, i) => {
    const from = SEG[i].room, fc = [(from[0] + from[2]) / 2, (from[1] + from[3]) / 2];
    const side = Math.sign((d.axis === 'z' ? fc[0] - d.x : fc[1] - d.z) || 1);
    // it slides towards the middle of the room it's in (there's always wall that way)
    const dir = Math.sign((d.axis === 'z' ? fc[1] - d.z : fc[0] - d.x) || 1);
    const g = new THREE.Group(); g.name = 'tutorialDoor' + i;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.12, d.h + 0.06, 0.06), panelMat);
    if (d.axis === 'z') panel.rotation.y = Math.PI / 2;
    const off = side * 0.15, closed = d.axis === 'z' ? new V3(d.x + off, (d.h + 0.06) / 2, d.z) : new V3(d.x, (d.h + 0.06) / 2, d.z + off);
    panel.position.copy(closed); g.add(panel);
    const lampMat = new THREE.MeshBasicMaterial({ color: RED, toneMapped: false });
    for (const s of [1, -1]) {
      const lamp = new THREE.Mesh(lampGeo, lampMat); if (d.axis === 'z') lamp.rotation.y = Math.PI / 2;
      lamp.position.set(d.axis === 'z' ? d.x + s * 0.13 : d.x, d.h + 0.17, d.axis === 'z' ? d.z : d.z + s * 0.13); g.add(lamp);
    }
    const hw = d.w / 2 + 0.06, box = d.axis === 'z' ? { min: new V3(d.x - 0.2, 0, d.z - hw), max: new V3(d.x + 0.2, d.h, d.z + hw) } : { min: new V3(d.x - hw, 0, d.z - 0.2), max: new V3(d.x + hw, d.h, d.z + 0.2) };
    C.scene.add(g);
    const door = { i, ...d, g, panel, lampMat, box, closed, dir, state: 'closed', k: 0, blink: 0 };
    doors.push(door); blockDoor(door, true);
  });
}
function blockDoor(d, on) {
  const B = C.world.boxes, at = B.indexOf(d.box);
  if (on && at < 0) B.push(d.box); else if (!on && at >= 0) B.splice(at, 1);
  C.world._gridOf = null;
}
function removeDoors() {
  for (const d of doors) { blockDoor(d, false); d.g.removeFromParent(); d.panel.geometry.dispose(); d.lampMat.dispose(); }
  doors.length = 0;
}
function openDoor(i) {
  const d = doors[i]; if (!d || d.state === 'open' || d.state === 'opening') return;
  C.sfx?.buzzer?.(); d.state = 'opening'; d.blink = 1.15;
  setTimeout(() => { if (d.state === 'opening') C.sfx?.doorSlide?.(1.1); }, 350);
  if (i + 1 < SEG.length) wake(i + 1);
}
function closeDoor(i) {
  const d = doors[i]; if (!d || d.state === 'closed' || d.state === 'closing') return;
  d.state = 'closing'; C.sfx?.doorSlide?.(0.8, true);
}
const smooth = x => x * x * (3 - 2 * x);
function doorTick(dt) {
  for (const d of doors) {
    if (d.state === 'opening') {
      if ((d.blink -= dt) > 0) { d.lampMat.color.setHex(Math.sin(d.blink * 40) > 0 ? GREEN : DIM); continue; }   // (it buzzes, then it moves)
      d.lampMat.color.setHex(GREEN);
      d.k = Math.min(1, d.k + dt / 1.1);
      if (d.k > 0.55) blockDoor(d, false);
      if (d.k >= 1) d.state = 'open';
    } else if (d.state === 'closing') {
      d.k = Math.max(0, d.k - dt / 0.8);
      if (d.k < 0.5) blockDoor(d, true);
      if (d.k <= 0) { d.state = 'closed'; d.lampMat.color.setHex(RED); }
    } else continue;
    const s = smooth(d.k) * (d.w + 0.1) * d.dir;
    d.panel.position.copy(d.closed); if (d.axis === 'z') d.panel.position.z += s; else d.panel.position.x += s;
  }
  // only the doors you can see are drawn: this room's two, and the next room's way out (through the open door)
  for (const d of doors) d.g.visible = d.i >= T.room - 1 && d.i <= T.room + 1;
}

// ------------------------------------------------------------------ the rooms
// wake(n): room n's table gets its kit, and its dummies and barrels appear.
// tidy(n): everything that isn't in room n (and isn't on you) goes.
function wake(n) {
  const s = SEG[n]; if (!s || s.woken) return; s.woken = true;
  if (s.table) {
    const [tx, tz] = s.table, kit = s.items.filter(k => k !== 'grenade'), nades = s.items.length - kit.length;
    const slots = kit.length <= 2 ? (nades ? [[-0.55, 0], [0.2, 0]] : [[-0.5, 0], [0.5, 0]]).slice(0, kit.length) : [[-0.5, -0.17], [0.5, -0.17], [-0.5, 0.17], [0.5, 0.17]];
    kit.forEach((k, j) => { const [dx, dz] = slots[j]; C.makeTool(k, tx + dx, 0.97, tz + dz); });
    for (let j = 0; j < nades; j++) C.spawnGrenade(tx + 0.78, 0.97, tz - 0.2 + j * 0.2);
  }
  for (const [x, z] of s.barrels ?? []) C.spawnBarrel(x, z);
  for (const [x, z] of s.dummies ?? []) { const d = C.spawnDummy(x, z); if (d) d.tutRoom = n; }   // (tagged: they wander, even through an open door)
  if (n === SEG.length - 1 && C.mirror) C.mirror.mesh.visible = true;   // the wardrobe mirror (only drawn in the last room)
}
function tidy(n) {
  const r = SEG[n].room, inside = p => p && inRect(r, p.x, p.z, 0.12);   // (a wall's 0.2 thick: something blown against the far side isn't in here)
  for (const d of [...C.dummies]) if (!d.folk && (d.tutRoom != null ? d.tutRoom !== n : !inside(d.p?.pelvis?.pos))) C.removeDummy(d);
  for (const b of [...C.barrels]) if (!inside(b.a?.pos)) C.removeBarrel(b);
  for (const g of [...C.grenades]) if (!inside(g.p?.pos)) C.removeGrenade(g);
  for (const t of [...C.tools]) if (!t.held && !t.holster && !t.support && !inside(t.a?.pos)) C.removeTool(t);
}
function spotFree(x, z) { return !C.dummies.some(d => d.p?.pelvis && Math.hypot(d.p.pelvis.pos.x - x, d.p.pelvis.pos.z - z) < 0.7); }
function addDummy() {
  const spots = SEG[T.room].dummies; if (!spots?.length) return;
  const sp = spots.find(([x, z]) => spotFree(x, z)) ?? spots[Math.floor(Math.random() * spots.length)];
  const d = C.spawnDummy(sp[0], sp[1]); if (d) d.tutRoom = T.room; C.sfx?.spawn?.();
}
// [v67] never stuck: if a lesson still needs something to work on and it's all used up (every dummy
// dead, the grenades thrown, the barrels blown), a fresh one comes in. Checked every 2 s.
function refill() {
  const line = LINES[T.i], s = SEG[T.room]; if (!line || !s) return;
  const wantsBody = (line.need === 'dummy' || line.need === 'wound') && line.wait !== 'clear';
  const mine = d => !d.folk && !d.gone && (d.tutRoom == null || d.tutRoom === T.room);
  if (wantsBody && !C.dummies.some(d => mine(d) && d.alive)) {
    // (the dead ones in the way go first, so the room doesn't fill up with bodies)
    const dead = C.dummies.filter(d => mine(d) && !d.alive);
    if (dead.length >= 4) C.removeDummy(dead[0]);
    addDummy(); T.need = 'A fresh dummy has been sent in.'; T.dirty = true; T.needT = 4;
  }
  // the room's own kit back on its table, if it's gone (thrown away, lost, used up)
  if (s.table) {
    const [tx, tz] = s.table, kit = s.items.filter(k => k !== 'grenade'), nades = s.items.length - kit.length;
    kit.forEach((k, j) => { if (!C.tools.some(t => t.kind === k)) C.makeTool(k, tx - 0.5 + j * 0.33, 0.97, tz); });
    const boomStep = line.wait === 'pin' || line.wait === 'boom';
    if (nades && boomStep && !C.grenades.length && !(line.wait === 'boom' && C.barrels.length)) {
      for (let j = 0; j < nades; j++) C.spawnGrenade(tx + 0.78, 0.97, tz - 0.2 + j * 0.2);
      if (line.wait === 'boom' && !C.barrels.length) for (const [x, z] of s.barrels ?? []) C.spawnBarrel(x, z);
      if (line.wait === 'boom') T.base.n = C.barrels.length + C.grenades.length;   // (counted from here, or the new ones would never count down)
      T.boomN = C.barrels.length + C.grenades.length;
      C.sfx?.spawn?.();
    }
  }
}
function needs(what) {
  T.need = '';
  if (what === 'dummy' || what === 'wound') { if (!bodies().some(d => d.alive)) addDummy(); }
  if (what === 'wound' && !bodies().some(d => d.wounds?.length)) T.need = 'Shoot or cut a dummy first, to give yourself a wound to work with.';
}
// stuck at a door (or skipped it): take them through
function takeThrough(i) {
  openDoor(i);
  const d = doors[i]; d.blink = 0; d.k = 1; d.state = 'open'; blockDoor(d, false); doorTick(0);
  const [x, z] = SEG[i + 1].entry, h = C.headPos();
  C.rig.position.x += x - h.x; C.rig.position.z += z - h.z;
}

// ------------------------------------------------------------------ the wall screens
// Every room has a monitor on its wall (maps/tutorial.js builds them, with a standby picture on
// the glass). The room you're in shows the lesson live: the room number, the OBJECTIVE (ticked
// DONE when you've done it), and the SUBTITLE, the line being spoken (a text-box step, like
// skinning, shows its whole text). While a door's open the next room's screen shows it too.
// One canvas, redrawn only when something on it changes (T.dirty), never every frame.
const SW = 1536, SH = 864, SCREENS = ROOM.screens ?? [];
const NORMAL = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] };
let scr = null;
function makeScreen() {
  const canvas = document.createElement('canvas'); canvas.width = SW; canvas.height = SH;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;   // (three caps it at what the GPU can do)
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const w = SCREENS[0]?.w ?? 2, h = SCREENS[0]?.h ?? 1.125, geo = new THREE.PlaneGeometry(w, h), barGeo = new THREE.PlaneGeometry(1, 0.014);
  const barMat = new THREE.MeshBasicMaterial({ color: 0xe8b04a, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  // two faces share the picture: this room's, and the next room's while its door is open
  const faces = [0, 1].map(k => {
    const m = new THREE.Mesh(geo, mat); m.name = 'tutorialScreen' + k; m.at = -1;
    const bar = new THREE.Mesh(barGeo, barMat); bar.position.set(0, -h / 2 + 0.016, 0.001); bar.visible = false; m.add(bar); m.bar = bar;
    return m;
  });
  scr = { canvas, g: canvas.getContext('2d'), tex, mat, geo, barGeo, barMat, faces, w, h, vr: null };
}
// put face k on room n's screen (or take it down: n = -1)
function mount(k, n) {
  const m = scr.faces[k], s = SCREENS[n];
  if (!s) { m.at = -1; m.removeFromParent(); return; }
  if (m.at === n && m.parent === C.scene) return;
  const [nx, nz] = NORMAL[s.face], d = s.out + 0.006;   // (a hair in front of the standby picture)
  m.position.set(s.x + nx * d, s.y, s.z + nz * d); m.rotation.set(0, Math.atan2(nx, nz), 0);
  m.at = n; C.scene.add(m);
}
function unmountAll() { if (scr) for (const m of scr.faces) { m.at = -1; m.removeFromParent(); } }
// every frame: which screens are live, and the skip bar (a mesh, so holding the button doesn't redraw the picture)
function screenTick() {
  if (!scr || !T.running) return;   // (finished this tick: cleanup() has taken them down)
  const line = LINES[T.i], d = T.state === 'run' && line?.buzz != null && !T.ok ? doors[line.buzz] : null;
  mount(0, T.room);
  mount(1, d && d.state !== 'closed' ? line.buzz + 1 : -1);
  const k = T.hold > 0 ? Math.min(1, T.hold / END_HOLD) : 0;
  for (const m of scr.faces) {
    m.bar.visible = k > 0;
    if (k > 0) { m.bar.scale.x = Math.max(0.001, scr.w * k); m.bar.position.x = -scr.w / 2 + scr.w * k / 2; }
  }
  scr.barMat.color.setHex(T.hold >= 1.2 ? 0xff3b2a : 0xe8b04a);
  if (scr.vr !== C.inVR) { scr.vr = C.inVR; T.dirty = true; }   // (the hints and the skip button differ)
}

const FONT = (px, w = 700) => `${w} ${px}px Roboto, "Helvetica Neue", Helvetica, Arial, sans-serif`;
function wrap(g, s, maxW) {
  const out = [''];
  for (const w of s.split(' ')) { const t = out[out.length - 1] ? out[out.length - 1] + ' ' + w : w; if (g.measureText(t).width > maxW && out[out.length - 1]) out.push(w); else out[out.length - 1] = t; }
  return out;
}
// the biggest size (big down to small) that fits in maxW x maxH
function fit(g, s, maxW, maxH, big, small, weight, lh = 1.24, maxLines = 99) {
  let px = big, lines = [];
  for (; px >= small; px -= 2) { g.font = FONT(px, weight); lines = wrap(g, s, maxW); if (lines.length <= maxLines && lines.length * px * lh <= maxH) break; }
  if (px < small) { px = small; g.font = FONT(px, weight); lines = wrap(g, s, maxW).slice(0, maxLines); }
  return { px, lines, h: lines.length * px * lh };
}
function spaced(g, s, x, y, gap) {   // letter-spaced capitals (labels)
  if ('letterSpacing' in g) { g.letterSpacing = gap + 'px'; g.fillText(s, x, y); g.letterSpacing = '0px'; return; }
  g.fillText(s.split('').join(' '), x, y);
}
// what the OBJECTIVE box says for step i: its task; a step with nothing to do shows the room's
// last task (done), or that it's time to listen; a text box shows its title
function objective(i) {
  const L = LINES[i];
  if (L.silent) return { kind: 'read', text: L.title ?? 'READ THIS' };
  if (L.wait) return { kind: 'task', text: L.task, done: T.ok, skipped: !!T.why };
  if (L.exit) return { kind: 'task', text: 'All done. The exit\'s open.', done: true };
  for (let j = i - 1; j >= 0 && ROOM_OF[j] === ROOM_OF[i]; j--) if (LINES[j].wait && LINES[j].wait !== 'through') return { kind: 'task', text: LINES[j].task, done: true };
  return { kind: 'listen', text: 'Listen to the briefing.' };
}
function icon(g, kind, x, y, s) {   // drawn, not typed (no font needed): tick, play, speaker, "i"
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'done') {
    g.fillStyle = '#2fb35a'; g.beginPath(); g.roundRect(0, 0, s, s, 12); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(s * 0.24, s * 0.53); g.lineTo(s * 0.43, s * 0.72); g.lineTo(s * 0.78, s * 0.3); g.stroke();
  } else if (kind === 'task') {
    g.strokeStyle = '#ffcf6a'; g.lineWidth = 5; g.beginPath(); g.roundRect(3, 3, s - 6, s - 6, 12); g.stroke();
    g.fillStyle = '#ffcf6a'; g.beginPath(); g.moveTo(s * 0.38, s * 0.27); g.lineTo(s * 0.74, s * 0.5); g.lineTo(s * 0.38, s * 0.73); g.closePath(); g.fill();
  } else if (kind === 'skipped') {
    g.strokeStyle = '#8f8880'; g.lineWidth = 5; g.beginPath(); g.roundRect(3, 3, s - 6, s - 6, 12); g.stroke();
    g.lineWidth = s * 0.1; g.beginPath(); g.moveTo(s * 0.28, s * 0.5); g.lineTo(s * 0.72, s * 0.5); g.stroke();
  } else if (kind === 'listen') {
    g.fillStyle = '#c9c1b6'; g.beginPath(); g.moveTo(s * 0.16, s * 0.38); g.lineTo(s * 0.34, s * 0.38); g.lineTo(s * 0.56, s * 0.18); g.lineTo(s * 0.56, s * 0.82); g.lineTo(s * 0.34, s * 0.62); g.lineTo(s * 0.16, s * 0.62); g.closePath(); g.fill();
    g.strokeStyle = '#c9c1b6'; g.lineWidth = s * 0.07;
    for (const r of [0.16, 0.3]) { g.beginPath(); g.arc(s * 0.56, s * 0.5, s * r, -0.8, 0.8); g.stroke(); }
  } else {
    g.fillStyle = '#5aa0ff'; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s / 2, s * 0.28, s * 0.07, 0, Math.PI * 2); g.fill(); g.fillRect(s * 0.44, s * 0.42, s * 0.12, s * 0.36);
  }
  g.restore();
}
function draw() {
  if (!scr) return;
  const g = scr.g, line = LINES[T.i], vr = C.inVR, done = T.state === 'complete', M = 48;
  const room = done ? SEG.length - 1 : T.room;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  // the panel: near-black glass, a touch of blue at the top
  const bg = g.createLinearGradient(0, 0, 0, SH); bg.addColorStop(0, '#121821'); bg.addColorStop(0.5, '#0c1016'); bg.addColorStop(1, '#07090c');
  g.fillStyle = bg; g.fillRect(0, 0, SW, SH);
  // the header: whose wing this is, and which room you're in
  g.fillStyle = '#b3120c'; g.fillRect(0, 0, 16, 104); g.fillRect(0, 104, SW, 5);
  g.font = FONT(44, 900); g.fillStyle = '#ff3b2a'; spaced(g, 'GORE LAB', M, 54, 6);
  const gw = g.measureText('GORE LAB').width + 8 * 6;
  g.font = FONT(30, 700); g.fillStyle = '#8f8880'; spaced(g, 'ORIENTATION WING', M + gw + 30, 56, 3);
  g.textAlign = 'right'; g.font = FONT(54, 900); g.fillStyle = '#f2ece4';
  const rs = 'ROOM ' + (room + 1) + ' / ' + SEG.length; g.fillText(rs, SW - M, 54);
  const rw = g.measureText(rs).width; g.font = FONT(32, 700); g.fillStyle = '#c9c1b6'; g.fillText(SEG[room].name, SW - M - rw - 30, 56);
  g.textAlign = 'left';
  if (done) {
    g.textAlign = 'center'; g.font = FONT(108, 900); g.fillStyle = '#f2ece4'; g.fillText(T.early ? 'TUTORIAL ENDED' : 'TUTORIAL COMPLETE', SW / 2, 400);
    g.font = FONT(50, 600); g.fillStyle = '#bdb6ad'; g.fillText(T.early ? 'Play it again any time from HOW TO PLAY.' : 'Back to the main menu...', SW / 2, 510);
    icon(g, 'done', SW / 2 - 60, 190, 120);
    sheen(g); scr.tex.needsUpdate = true; return;
  }
  // OBJECTIVE: the job, ticked off when it's done
  const ob = objective(T.i), state = ob.kind === 'task' ? (ob.skipped ? 'skipped' : ob.done ? 'done' : 'task') : ob.kind;
  let y = 160;
  g.font = FONT(30, 800); g.fillStyle = state === 'done' ? '#8dffaa' : state === 'task' ? '#ffcf6a' : '#a9a29a';
  spaced(g, ob.kind === 'read' ? 'READ' : ob.kind === 'listen' ? 'NOW' : 'OBJECTIVE', M, y, 5);
  if (ob.kind === 'task') {   // the state, on the right
    const tag = state === 'done' ? 'DONE' : state === 'skipped' ? 'SKIPPED' : 'TO DO';
    g.font = FONT(30, 900); const tw = g.measureText(tag).width + 6 * tag.length + 40;
    g.fillStyle = state === 'done' ? '#1f7a3a' : state === 'skipped' ? '#3a3a3e' : '#7a1610';
    g.beginPath(); g.roundRect(SW - M - tw, y - 24, tw, 48, 24); g.fill();
    g.fillStyle = '#fff'; spaced(g, tag, SW - M - tw + 20, y + 1, 6);
  }
  y += 34;
  const IC = 96, tx = M + 28 + IC + 34, tf = fit(g, ob.text, SW - M - 28 - tx, 2 * 74 * 1.18, 72, 48, 800, 1.18, 2);
  const boxH = Math.max(IC + 40, tf.h + 44);
  g.fillStyle = state === 'done' ? 'rgba(40,140,70,0.30)' : state === 'task' ? 'rgba(150,22,14,0.34)' : 'rgba(255,255,255,0.06)';
  g.beginPath(); g.roundRect(M, y, SW - 2 * M, boxH, 18); g.fill();
  g.strokeStyle = state === 'done' ? 'rgba(110,230,140,0.55)' : state === 'task' ? 'rgba(255,90,60,0.5)' : 'rgba(255,255,255,0.12)'; g.lineWidth = 3; g.stroke();
  icon(g, state, M + 28, y + (boxH - IC) / 2, IC);
  g.font = FONT(tf.px, 800); g.fillStyle = state === 'done' ? '#c8ffd6' : state === 'skipped' ? '#bdb6ad' : '#fff6ea';
  tf.lines.forEach((s, k) => g.fillText(s, tx, y + boxH / 2 + (k - (tf.lines.length - 1) / 2) * tf.px * 1.18));
  y += boxH + 14;
  // under it: why it's skipped, what's needed first, or (stuck for a while) a hint
  const note = T.why || T.need || (T.hint && !T.ok && ob.kind === 'task' && line.wait ? (vr ? line.vr : line.desk) : '');
  if (note) {
    const nf = fit(g, note, SW - 2 * M - 20, 2 * 44 * 1.22, 44, 32, 700, 1.22, 2);
    g.font = FONT(nf.px, 700); g.fillStyle = '#e8b04a';
    nf.lines.forEach((s, k) => g.fillText(s, M + 10, y + nf.px * 0.62 + k * nf.px * 1.22));
    y += nf.h + 8;
  }
  // SUBTITLE: the line being said (a text box: all of it)
  y += 16;
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(M, y, SW - 2 * M, 2);
  y += 34;
  g.font = FONT(28, 800); g.fillStyle = line.silent ? '#7fb4ff' : '#a9a29a';
  spaced(g, line.silent ? 'INFO' : 'THE CREATOR', M, y, 5);
  y += 30;
  const foot = SH - 64, sf = fit(g, line.silent ? line.text : '“' + line.text + '”', SW - 2 * M, foot - y - 10, 66, 32, 600, 1.24);
  g.font = FONT(sf.px, 600); g.fillStyle = '#f2ece4';
  sf.lines.forEach((s, k) => g.fillText(s, M, y + sf.px * 0.66 + k * sf.px * 1.24));
  // the footer: where you are in it, and how to skip
  g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, SH - 58, SW, 58);
  g.font = FONT(30, 700); g.fillStyle = '#8f8880'; g.fillText('STEP ' + (T.i + 1) + ' / ' + LINES.length, M, SH - 29);
  g.textAlign = 'right'; g.fillStyle = T.hold > 0 ? (T.hold >= 1.2 ? '#ff6a5a' : '#e8b04a') : '#8f8880';
  g.fillText(T.hold > 0 ? (T.hold >= 1.2 ? 'KEEP HOLDING TO END THE TUTORIAL' : 'LET GO TO SKIP') : 'SKIP: ' + (vr ? 'RIGHT STICK UP' : 'ENTER') + '   ·   HOLD 3 S: END TUTORIAL', SW - M, SH - 29);
  g.textAlign = 'left';
  sheen(g); scr.tex.needsUpdate = true;
}
// a faint reflection across the glass, and darker corners
function sheen(g) {
  const s = g.createLinearGradient(0, 0, SW * 0.6, SH); s.addColorStop(0, 'rgba(255,255,255,0.05)'); s.addColorStop(0.35, 'rgba(255,255,255,0.015)'); s.addColorStop(0.36, 'rgba(255,255,255,0)');
  g.fillStyle = s; g.fillRect(0, 0, SW, SH);
  const v = g.createRadialGradient(SW / 2, SH / 2, SH * 0.45, SW / 2, SH / 2, SW * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = v; g.fillRect(0, 0, SW, SH);
}

// ------------------------------------------------------------------ running it
const HINT_AFTER = 15, END_HOLD = 3;
let enterKey = false;
function enter(i) {
  T.i = i; T.t = 0; T.gap = 0; T.hint = false; T.ok = false; T.okSeen = false; T.why = ''; T.base = {};
  const line = LINES[i], chk = line.wait && CHECKS[line.wait];
  if (chk) {
    T.why = chk.skip?.() || '';
    if (T.why) T.ok = true;
    else { if (line.need) needs(line.need); chk.begin?.(); }
  }
  if (line.exit) openDoor(DOORS.length - 1);
  say(line);
  for (const k of [i + 1, i + 2]) if (LINES[k] && !LINES[k].silent) load(LINES[k].id);
  T.dirty = true;
}
function next() { if (T.i + 1 >= LINES.length) finish(); else enter(T.i + 1); }
function start() {
  T.pending = false; T.running = true; T.state = 'run'; T.hold = 0; enterKey = false; T.room = 0; T.boomN = null;
  if (!scr) makeScreen();
  try { C.life?.clear?.(); } catch { /* no birds indoors */ }
  C.S.hostile = false;
  for (const s of SEG) s.woken = false;
  if (C.mirror) C.mirror.mesh.visible = false;
  buildDoors();
  wake(0);
  enter(0);
  screenTick();
}
function cleanup() {
  hush(); T.running = false; T.state = '';
  unmountAll();
  removeDoors();
  if (C.mirror) C.mirror.mesh.visible = true;
  if (C.S.slowmo) C.slowmo(false);
  C.S.hostile = false;
  // what's saved is the map you came from, never the training wing
  if (C.S.map === 'tutorial') { const cur = C.S.map; C.S.map = MAPS_OK(T.prevMap); C.saveSettings(); C.S.map = cur; }
}
const MAPS_OK = k => k && k !== 'tutorial' && C.MAPS[k] ? k : 'lab';
function stop() { cleanup(); }
function finish(early = false) {
  T.early = early;
  markDone();
  hush(); T.state = 'complete'; T.endT = 0; T.dirty = true;
  C.banner?.(early ? 'TUTORIAL ENDED' : 'TUTORIAL COMPLETE', 'Welcome to Gore Lab', 3);
  C.sfx?.spawn?.();
}
function skipStep() {
  if (T.state !== 'run') return;
  const line = LINES[T.i];
  if (line.buzz != null && !T.ok) { takeThrough(line.buzz); return; }   // (the check sees you through, shuts the door and moves on)
  hush(); next();
}
function input(dt) {
  let down = false;
  if (C.inVR) {
    const h = C.vrHands.find(o => o.src?.handedness === 'right'), gp = h?.src?.gamepad;
    if (gp && !h.held?.tool?.def.spawner) {
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0, ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
      down = ay < -0.7 && Math.abs(ax) < 0.5;
    }
  } else down = enterKey;
  if (down) {
    const was = T.hold; T.hold += dt;
    if (was === 0 || (was < 1.2) !== (T.hold < 1.2)) T.dirty = true;   // (the words change; the bar under them is a mesh)
    if (T.hold >= END_HOLD && T.state === 'run') { T.hold = 0; finish(true); }
  } else if (T.hold > 0) {
    const h = T.hold; T.hold = 0; T.dirty = true;
    if (h >= (C.inVR ? 0.15 : 0) && h < END_HOLD) skipStep();
  }
}

// ------------------------------------------------------------------ hooks for main.js
// ctx: everything the lesson needs to watch the game (see main.js, where it's called)
export function init(ctx) {
  C = ctx;
  C.MAPS.tutorial = { ...ROOM, kit: true, wallH: ROOM.ceil ?? C.WALL_H };   // (not in the map list: only the tutorial goes there)
  C.BARE?.add('tutorial');   // (no shared weapons table, no test dummies: each room lays out its own)
  C.front.firstTime = firstTime;
  C.front.onTutorial = () => {
    if (C.net?.on) { C.front.say('Leave the multiplayer room first to play the tutorial.'); return; }
    T.pending = true; if (C.S.map !== 'tutorial') T.prevMap = MAPS_OK(C.S.map);
    C.front.load({ key: 'tutorial', name: 'Tutorial' });
  };
  // back to the main menu mid-lesson (QUIT TO MAIN MENU): the game stops ticking while the
  // menu's up, so tidy up here (the flag stays as it was: a first-timer still gets START TUTORIAL)
  const menu = C.front.menu.bind(C.front);
  C.front.menu = (...a) => { if (T.running) stop(); T.pending = false; return menu(...a); };
  addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && T.running && !C.front.active) { e.preventDefault(); if (!e.repeat) enterKey = true; } });
  addEventListener('keyup', e => { if (e.code === 'Enter' || e.code === 'NumpadEnter') enterKey = false; });
}
// every frame the game runs (paused or not)
export function tick(dt) {
  if (!C) return;
  if (T.pending && C.started && !C.front.active && C.S.map === 'tutorial') start();
  if (!T.running) return;
  if (C.front.active || C.S.map !== 'tutorial') { stop(); return; }   // quit to the menu, or went to another map
  doorTick(dt);
  if (T.state === 'complete') {
    if ((T.endT += dt) > 3.2) { cleanup(); C.quitToMenu(); }
  } else {
    input(dt);
    if (T.state === 'run') {
      const line = LINES[T.i], chk = line.wait && CHECKS[line.wait];
      T.t += dt; T.lineT += dt;
      if (!T.lineDone && T.lineT >= T.lineLen) T.lineDone = true;
      if (chk && !T.ok) { try { T.ok = !!chk.done(); } catch (e) { console.warn('tutorial check', line.wait, e); T.ok = true; } }
      if (T.ok && !T.okSeen && line.wait) {
        T.okSeen = true; T.dirty = true; if (!T.why) C.sfx?.tick?.();
        if (line.buzz != null) { T.room = line.buzz + 1; tidy(T.room); C.S.hostile = false; }   // through, and the door's shut behind you
      }
      if (chk && !T.ok && T.lineDone && !T.hint && T.lineT - T.lineLen > HINT_AFTER) { T.hint = true; T.dirty = true; }
      if (line.need === 'wound' && T.need && bodies().some(d => d.wounds?.length)) { T.need = ''; T.dirty = true; }
      if (!T.ok && (T.refillT = (T.refillT ?? 0) + dt) > 2) { T.refillT = 0; try { refill(); } catch (e) { console.warn('tutorial refill', e); } }   // [v67]
      if (T.needT > 0 && (T.needT -= dt) <= 0 && T.need === 'A fresh dummy has been sent in.') { T.need = ''; T.dirty = true; }
      // (a door you've just been through moves on as soon as it's shut: the next room's talking)
      if ((T.lineDone || (line.buzz != null && T.ok)) && (T.ok || !chk) && (T.gap += dt) > (chk ? 0.9 : 0.5)) next();
    }
  }
  screenTick();
  if (T.dirty && (T.drawT -= dt) <= 0) { T.dirty = false; T.drawT = 0.08; draw(); }
}
// for tests and the console
export const state = T;
export const api = { skip: skipStep, finish, get step() { return LINES[T.i]?.id; }, get running() { return T.running; }, CHECKS, doors, get room() { return T.room; }, takeThrough,
  reset() { flag = 'pending'; try { localStorage.setItem(KEY, 'pending'); } catch { /* private */ } } };
