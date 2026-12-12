# Gore Lab tutorial: the voice-over script

Made from `src/tutorial.js` by `tutorial/make_script.py`. The words here are exactly the subtitles the game shows,
so if you change a line, change it in `src/tutorial.js` (the `LINES` table) and run the script again.

## Recording tips

- One file per line, named exactly as the **File** below plus `.mp3`, e.g. `t01_welcome.mp3`.
- Put them in `gore-lab/audio/tutorial/` (that folder is already there). Upload that folder with the rest of the game.
- MP3, mono is fine, 44.1 or 48 kHz, about 128 kbps. Leave roughly a quarter second of silence at the start and the end.
- Say the words as written. Small changes are OK, but then update the line in `src/tutorial.js` so the subtitle matches.
- Keep the same distance from the mic and the same loudness for every line; aim for peaks around -3 dB.
- Missing files are fine: the game shows the subtitle and waits as long as it takes to read it, so you can add lines one at a time.
- A line that waits for the player (it has a **Task**) is played once; the panel then shows the task, and a hint if they take a while.
- The **Task** and **Hints** are on-screen only. You do not record them.
- **(NEW)** marks a line added when the tutorial became seven rooms: it has never been recorded.

## The lines (56)

### 1. `t01_welcome`

**File:** `audio/tutorial/t01_welcome.mp3`  
**Say:** "Hi, this is the creator of gorelab, welcome! this tutorial will guide you to how to know every nook and cranny of this game. lets get started."  
**What's happening:** Atlas's opener. The player has just loaded into the intake room (room 1 of 7).

### 2. `t02_room`

**File:** `audio/tutorial/t02_room.mp3`  
**Say:** "This is the training room. Everything in here is fake. Mostly."  
**What's happening:** A beat of dark humour while they look around.

### 3. `t03_walk`

**File:** `audio/tutorial/t03_walk.mp3`  
**Say:** "First, your legs. Push the left stick to walk, and flick the right stick to turn. On a keyboard, it's W, A, S, D and the mouse."  
**What's happening:** Waits until they walk a couple of steps.  
**Task (on screen):** Walk a few steps.  
**Hints (on screen, if they get stuck):** headset: Left stick: walk. Right stick: turn. / keyboard: W A S D to walk. Click the game first, then the mouse looks around.

### 4. `t04_jump`

**File:** `audio/tutorial/t04_jump.mp3`  
**Say:** "A makes you jump. Space on a keyboard. You can climb up onto crates and tables."  
**What's happening:** Just information. There are crates in the intake room.

### 5. `s1_buzz`  (NEW)

**File:** `audio/tutorial/s1_buzz.mp3`  
**Say:** "Okay, you may continue."  
**What's happening:** Plays as the buzzer goes and the door to the range slides open. Then waits for them to walk through.

### 6. `t05b_range`  (NEW)

**File:** `audio/tutorial/t05b_range.mp3`  
**Say:** "This is the range. On the table, a pistol and a shotgun. That's all you get in here."  
**What's happening:** Replaces t05_table. They've just walked into the range; the table is beside them, three dummies down range.

### 7. `t06_grab`

**File:** `audio/tutorial/t06_grab.mp3`  
**Say:** "Reach out and squeeze the grip button to pick up a gun. Keyboard players, look at it and press E."  
**What's happening:** Waits until they're holding a gun.  
**Task (on screen):** Pick up a gun from the table.  
**Hints (on screen, if they get stuck):** headset: Grip button (middle finger) with your hand on the gun. / keyboard: Look straight at a gun on the table and press E (or right click).

### 8. `t07_pull`

**File:** `audio/tutorial/t07_pull.mp3`  
**Say:** "Tip: point at something out of reach and squeeze, and it flies to your hand."  
**What's happening:** Force-pull. Just information.

### 9. `t08_shoot`

**File:** `audio/tutorial/t08_shoot.mp3`  
**Say:** "Point it at a dummy and pull the trigger. Left click on a keyboard. Don't worry, they signed a waiver."  
**What's happening:** Waits until they hit a dummy.  
**Task (on screen):** Shoot a dummy.  
**Hints (on screen, if they get stuck):** headset: Index-finger trigger. Aim down the barrel at the dummies down range. / keyboard: Put the crosshair on a dummy and left click.

### 10. `t09_layers`

**File:** `audio/tutorial/t09_layers.mp3`  
**Say:** "Hit the same spot again and it goes deeper. Skin, then muscle, then bone."  
**What's happening:** How wounds work.

### 11. `t10_reload`

**File:** `audio/tutorial/t10_reload.mp3`  
**Say:** "Guns run dry. Pull the right stick down to reload. On a keyboard, press R."  
**What's happening:** Waits until they start a reload. Skipped if RELOADING is off.  
**Task (on screen):** Reload your gun.  
**Hints (on screen, if they get stuck):** headset: Holding a gun: pull the RIGHT stick down. (A full gun has nothing to reload: fire a few first.) / keyboard: Holding a gun: press R. (A full gun has nothing to reload: fire a few first.)

### 12. `t11_mag`

**File:** `audio/tutorial/t11_mag.mp3`  
**Say:** "In a headset, the empty magazine drops out and a fresh one shows up in your other hand. Push it up into the gun."  
**What's happening:** VR magazine reloads.

### 13. `t12b_reloadset`  (NEW)

**File:** `audio/tutorial/t12b_reloadset.mp3`  
**Say:** "Hate reloading? Go to SETTINGS and switch RELOADING off, and your ammo never runs out. Switch it back on whenever you want it real."  
**What's happening:** Replaces t12_infinite. The RELOADING setting (in SETTINGS on the main menu, and in the in-game menu).

### 14. `t13_holster`

**File:** `audio/tutorial/t13_holster.mp3`  
**Say:** "To put a gun away, let go of it at your hip, or over your right shoulder. Grip there to draw it again. B on a keyboard."  
**What's happening:** Waits until something is holstered.  
**Task (on screen):** Holster a weapon.  
**Hints (on screen, if they get stuck):** headset: Move the gun to your hip or over your right shoulder and let go of the grip. / keyboard: Holding a gun: press B. Press B again to draw it.

### 15. `t14_twohand`

**File:** `audio/tutorial/t14_twohand.mp3`  
**Say:** "Rifles and shotguns like two hands. Grab the front of the gun with your other hand to steady it."  
**What's happening:** Two-handed guns (the shotgun's on the table).

### 16. `t15_kill`

**File:** `audio/tutorial/t15_kill.mp3`  
**Say:** "Now, finish one off. Head, heart, wherever. Keep going until they stop moving."  
**What's happening:** Waits for a kill.  
**Task (on screen):** Kill a dummy.  
**Hints (on screen, if they get stuck):** headset: Keep shooting. Headshots end it quickest. / keyboard: Keep clicking. Headshots end it quickest.

### 17. `t16_kills`

**File:** `audio/tutorial/t16_kills.mp3`  
**Say:** "That's a kill. Kills are your money here, except you never spend them. The more you rack up, the more you unlock in the shop."  
**What's happening:** Kills, score and the shop currency.

### 18. `t17_score`

**File:** `audio/tutorial/t17_score.mp3`  
**Say:** "Survival mode counts the waves you last, and Street Brawl times your run. Beat your own best."  
**What's happening:** The other scores.

### 19. `t18_guns`

**File:** `audio/tutorial/t18_guns.mp3`  
**Say:** "Different guns, different mess. The pistol chips pieces off a head. The revolver and the shotgun take the whole thing."  
**What's happening:** Ways to kill: guns.

### 20. `s2_buzz`  (NEW)

**File:** `audio/tutorial/s2_buzz.mp3`  
**Say:** "Alright, that'll do. Go on through."  
**What's happening:** Plays as the buzzer goes and the door to the blades room slides open. Then waits for them to walk through.

### 21. `t19_blade`

**File:** `audio/tutorial/t19_blade.mp3`  
**Say:** "Guns are loud. Blades are personal. Grab the knife or the machete."  
**What's happening:** Waits until they hold a blade. The blades room's table has the knife, machete and katana.  
**Task (on screen):** Pick up a blade.  
**Hints (on screen, if they get stuck):** headset: The knife, machete and katana are on the table. / keyboard: Holster or drop the gun (B or E), then look at a blade and press E.

### 22. `t20_slash`

**File:** `audio/tutorial/t20_slash.mp3`  
**Say:** "Swing to slash. Thrust to stab, and the blade stays stuck in. Grip it again to yank it out."  
**What's happening:** Waits until they cut or stab a dummy.  
**Task (on screen):** Cut or stab a dummy.  
**Hints (on screen, if they get stuck):** headset: Walk up to a dummy and swing through it. / keyboard: Walk up close and click to swing.

### 23. `t21_throat`

**File:** `audio/tutorial/t21_throat.mp3`  
**Say:** "With the knife, lay the blade on someone's throat and draw it across. On a keyboard, aim at the neck up close and click."  
**What's happening:** Throat slitting (knife only).

### 24. `t22_guts`

**File:** `audio/tutorial/t22_guts.mp3`  
**Say:** "Slash the belly and the guts spill out. Reach into a hole, grip an organ, and pull. The trigger crushes it."  
**What's happening:** Guts and organs.

### 25. `t23_limb`

**File:** `audio/tutorial/t23_limb.mp3`  
**Say:** "Time to take something off. Grab the katana and swing hard through an arm, a leg, or a neck."  
**What's happening:** Waits until something is cut off. Skipped if limbs can't come off (GORE settings).  
**Task (on screen):** Cut something off a dummy.  
**Hints (on screen, if they get stuck):** headset: Swing the katana fast, right through a limb. / keyboard: Hold the katana, get close and click to swing through an arm or the neck.

### 26. `t24_anywhere`

**File:** `audio/tutorial/t24_anywhere.mp3`  
**Say:** "The katana cuts wherever you swing it, at any angle. And the pieces can be cut again."  
**What's happening:** Cut anywhere.

### 27. `s3_buzz`  (NEW)

**File:** `audio/tutorial/s3_buzz.mp3`  
**Say:** "Look at that mess. Okay, next room."  
**What's happening:** Plays as the buzzer goes and the door to the power tools room slides open. Then waits for them to walk through.

### 28. `s4_tools`  (NEW)

**File:** `audio/tutorial/s4_tools.mp3`  
**Say:** "Power tools. A chainsaw, a hand saw, a bat and a hammer. Pick your favourite."  
**What's happening:** They've just walked into the power tools room; the table's right beside the door.

### 29. `t25_chainsaw`

**File:** `audio/tutorial/t25_chainsaw.mp3`  
**Say:** "The chainsaw needs starting. Hold it, grab the cord with your other hand and yank. Then hold the trigger and lean in. On a keyboard, just click."  
**What's happening:** Chainsaw pull-start.

### 30. `t26_handsaw`

**File:** `audio/tutorial/t26_handsaw.mp3`  
**Say:** "The hand saw is slower. Lay it on a limb and saw back and forth. Slow is the point."  
**What's happening:** The hand saw (desktop: aim and hold the click).

### 31. `t27_bones`

**File:** `audio/tutorial/t27_bones.mp3`  
**Say:** "Bats and hammers break bones. Skulls dent, then they burst. And the hammer's claw goes in."  
**What's happening:** Blunt weapons. Waits until they break (or saw through) a bone.  
**Task (on screen):** Break a bone.  
**Hints (on screen, if they get stuck):** headset: Swing the bat or the hammer hard at an arm or a leg. / keyboard: Hold the bat or the hammer, get close and click at an arm or a leg.

### 32. `t28_wrench`

**File:** `audio/tutorial/t28_wrench.mp3`  
**Say:** "Grab an arm or a neck, squeeze the trigger, and wrench it. Snap. Do it again and it comes right off. On a keyboard, hold it with E, then click."  
**What's happening:** Breaking and ripping by hand.

### 33. `s4_buzz`  (NEW)

**File:** `audio/tutorial/s4_buzz.mp3`  
**Say:** "Good enough for me. Door's open."  
**What's happening:** Plays as the buzzer goes and the door to the blast bay slides open. Then waits for them to walk through.

### 34. `s5_blast`  (NEW)

**File:** `audio/tutorial/s5_blast.mp3`  
**Say:** "The blast bay. The walls can take it. You probably can't, so keep your distance."  
**What's happening:** They've just walked into the blast bay: barrels and dummies at the far end, grenades, a taser and a flamethrower on the table.

### 35. `t31b_pin`  (NEW)

**File:** `audio/tutorial/t31b_pin.mp3`  
**Say:** "Grenades won't go off until you pull the pin. Hold one, hook the ring with your other hand, and pull. P on a keyboard. Then throw it, fast."  
**What's happening:** Replaces t31_boom (first half). Grenades on the table. Waits until they pull a grenade's pin.  
**Task (on screen):** Pull a grenade's pin.  
**Hints (on screen, if they get stuck):** headset: Hold a grenade in one hand, hook the ring with the other hand's grip and pull away. / keyboard: Look at a grenade on the table, press E to pick it up, then press P.

### 36. `t31c_boom`  (NEW)

**File:** `audio/tutorial/t31c_boom.mp3`  
**Say:** "Explosive barrels, grenades, mines and rockets all set each other off. Line them up and watch."  
**What's happening:** Replaces t31_boom (second half). Waits until something blows up.  
**Task (on screen):** Blow something up.  
**Hints (on screen, if they get stuck):** headset: Throw the live grenade at the barrels, or shoot a barrel. / keyboard: Let go of the live grenade (E) near the barrels, or shoot a barrel (your pistol: B draws it).

### 37. `t32_other`

**File:** `audio/tutorial/t32_other.mp3`  
**Say:** "Fire burns them down to the bone, the taser locks them up stiff, and anything on a shelf can go at someone's head."  
**What's happening:** Ways to kill: the flamethrower and the taser on the table, the shelf of throwables.

### 38. `s5_buzz`  (NEW)

**File:** `audio/tutorial/s5_buzz.mp3`  
**Say:** "Still got all your fingers? Good. On you go."  
**What's happening:** Plays as the buzzer goes and the door to the control room slides open. Then waits for them to walk through.

### 39. `t33_spawngun`

**File:** `audio/tutorial/t33_spawngun.mp3`  
**Say:** "Want more toys? Grab the spawn gun off the table. You can also get one from the menu."  
**What's happening:** Waits until they hold the spawn gun (the control room's table has nothing else).  
**Task (on screen):** Pick up the spawn gun.  
**Hints (on screen, if they get stuck):** headset: It's on the table, with a screen on top. Or menu: GET A SPAWN GUN. / keyboard: Look at the spawn gun on the table (the one with a screen) and press E.

### 40. `t34_spawn`

**File:** `audio/tutorial/t34_spawn.mp3`  
**Say:** "Push the stick up and down to pick something, left and right to change tabs, and pull the trigger to spawn it. Mouse wheel and Q on a keyboard."  
**What's happening:** Waits until they spawn something.  
**Task (on screen):** Spawn something.  
**Hints (on screen, if they get stuck):** headset: Stick on the spawn gun's hand: up/down picks, left/right changes tab. Trigger spawns at the blue dot. / keyboard: Mouse wheel (or Z / X) picks, Q changes tab, click spawns at the blue dot.

### 41. `t35_slowmo`

**File:** `audio/tutorial/t35_slowmo.mp3`  
**Say:** "Some handy buttons. B is slow motion. T on a keyboard. Try it."  
**What's happening:** Waits until slow motion is on.  
**Task (on screen):** Turn slow motion on.  
**Hints (on screen, if they get stuck):** headset: B on the right controller. / keyboard: Press T.

### 42. `t36_slowoff`

**File:** `audio/tutorial/t36_slowoff.mp3`  
**Say:** "Beautiful, isn't it? Press it again to go back to normal speed."  
**What's happening:** Waits until slow motion is off.  
**Task (on screen):** Turn slow motion off.  
**Hints (on screen, if they get stuck):** headset: B again. / keyboard: T again.

### 43. `t37_hostile`

**File:** `audio/tutorial/t37_hostile.mp3`  
**Say:** "X turns everyone hostile, so they come for you. H on a keyboard. Maybe not today."  
**What's happening:** The hostile switch.

### 44. `t38_clear`

**File:** `audio/tutorial/t38_clear.mp3`  
**Say:** "And Y clears the whole room. Bodies, blood, the lot. C on a keyboard. Go on, clean up."  
**What's happening:** Waits until the room is cleared.  
**Task (on screen):** Clear the room.  
**Hints (on screen, if they get stuck):** headset: Y on the left controller. / keyboard: Press C.

### 45. `t39_hurt`

**File:** `audio/tutorial/t39_hurt.mp3`  
**Say:** "Careful, you can get hurt too. Bones break, arms come off, and saws slip. It won't kill you. It'll just ruin your day."  
**What's happening:** Player injuries.

### 46. `t40_heal`

**File:** `audio/tutorial/t40_heal.mp3`  
**Say:** "Grip a bleeding arm with your good hand to slow it down. Dislocated? Grab it and yank it back in."  
**What's happening:** Fixing yourself up (desktop: J pops an arm back in; HEAL is in the GORE menu).

### 47. `s6_buzz`  (NEW)

**File:** `audio/tutorial/s6_buzz.mp3`  
**Say:** "You're a natural. Last room, keep moving."  
**What's happening:** Plays as the buzzer goes and the door to the last room (out-processing) slides open. Then waits for them to walk through.

### 48. `t41_menu`

**File:** `audio/tutorial/t41_menu.mp3`  
**Say:** "Now, the menu. Click either thumbstick, or press M on a keyboard."  
**What's happening:** Waits until the menu is open.  
**Task (on screen):** Open the menu.  
**Hints (on screen, if they get stuck):** headset: Press down on either thumbstick until it clicks. / keyboard: Press M.

### 49. `t42_shop`

**File:** `audio/tutorial/t42_shop.mp3`  
**Say:** "Point at SHOP and pull the trigger. Or just click it."  
**What's happening:** Waits until the shop page is open.  
**Task (on screen):** Open the SHOP.  
**Hints (on screen, if they get stuck):** headset: Point at SHOP in the menu and pull the trigger. / keyboard: Click SHOP in the menu.

### 50. `t43_outfit`

**File:** `audio/tutorial/t43_outfit.mp3`  
**Say:** "Gloves, outfits, hair and accessories. The locked ones tell you how many kills they need. Hair's free, so try a new look."  
**What's happening:** Waits until they change something in the shop. There's a mirror on the wall.  
**Task (on screen):** Change something in the shop.  
**Hints (on screen, if they get stuck):** headset: Point at the right half of a row to go forward, the left half to go back. Try HAIR. / keyboard: Click the right half of a row to go forward, the left half to go back. Try HAIR.

### 51. `t44_settings`

**File:** `audio/tutorial/t44_settings.mp3`  
**Say:** "While you're in here, GORE sets how messy it gets, HEIGHT fixes how tall you are, and INSTRUCTIONS has every control in the game."  
**What's happening:** The other menu rows.

### 52. `t45_close`

**File:** `audio/tutorial/t45_close.mp3`  
**Say:** "Click the stick again to close the menu. M on a keyboard."  
**What's happening:** Waits until the menu is closed.  
**Task (on screen):** Close the menu.  
**Hints (on screen, if they get stuck):** headset: Click either thumbstick. / keyboard: Press M.

### 53. `t46_maps`

**File:** `audio/tutorial/t46_maps.mp3`  
**Say:** "From the main menu, PLAY takes you to every map. Downtown has shops and shopkeepers. Point a gun at them and watch their hands go up."  
**What's happening:** Maps and the townsfolk.

### 54. `t47_modes`

**File:** `audio/tutorial/t47_modes.mp3`  
**Say:** "There's Survival, where zombies come in waves, and Street Brawl, five rounds of bare knuckles in the Backstreets."  
**What's happening:** Game modes.

### 55. `t48_multi`

**File:** `audio/tutorial/t48_multi.mp3`  
**Say:** "And MULTIPLAYER. Host a game, give your friends the room code, and make a mess together."  
**What's happening:** Multiplayer.

### 56. `t49_end`

**File:** `audio/tutorial/t49_end.mp3`  
**Say:** "That's it. Every nook and cranny. Now go make a mess. Welcome to Gore Lab."  
**What's happening:** The end: the exit door buzzes open, then it's back to the main menu, which now has everything.
