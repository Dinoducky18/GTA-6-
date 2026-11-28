# Report: Explosives and thrown weapons (branch `sbs-r6-explosives`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 What was asked | "Add C4, grenades, etc." — twelve explosives and launchers working with the existing shop, weapon wheel, HUD, blasts, police and save |
| 1.2 What was delivered | All twelve items, bought at Harbor Arms, each with its own key behaviour, sound and effect; every blast goes through the game's one existing blast function |
| 1.3 New files | `web/src/game/ordnance.js` (everything the items do), `web/test/explosives.mjs` (the test), `web/test/explosives_shots.mjs` (the pictures) |
| 1.4 Small hooks in existing files | gun catalogue, shop, weapon wheel, HUD line, keys, police and officer line of sight, helicopter distance from smoke, new-game reset (about 60 changed lines outside the new files) |
| 1.5 Keys changed | None. One key added: **I** (the remote). N still throws. Gamepad: d-pad down **held** is the remote (a tap still reloads) |
| 1.6 Old saves | Load as before. Hand grenades kept the old way are moved into the new pocket automatically |

## 2.0 The items

| # | Item (lettering in game) | Price | Most carried | Key | What it does |
| --- | --- | --- | --- | --- | --- |
| 2.1 | M67 grenade | $150 | 12 | Left mouse with it in hand, or **N** at any time | Hold to "cook": the 4-second fuse runs in the hand and beeps (faster in the last second); held too long it goes off in the hand. A dotted arc shows the throw. **V** switches overhand (far) / underhand (short lob). It bounces off walls, cars and people and rolls |
| 2.2 | Pipe bomb | $60 | 10 | Same | Lit when pressed; random short fuse (1.6–3.4 s); smaller blast plus flying bits of pipe |
| 2.3 | M18 smoke | $80 | 8 | Same | Thick drifting cloud for 25 s. Police, witnesses and the helicopter cannot see through it; police cars stop at its edge; the helicopter circles wider |
| 2.4 | M84 stun grenade | $120 | 8 | Same | White flash and bang. Looked at from near: the screen goes white for up to 5.5 s, sound muffled, ears ring. People who see it stagger, covering their eyes; officers stop shooting for 4–5 s |
| 2.5 | CS tear gas | $100 | 8 | Same | Cloud for 18 s: people cough, stagger and run out; officers stop at its edge; the player coughs, sees a yellow haze and loses a little health |
| 2.6 | C-4 | $500 | 10 | Left mouse / N places it on what is looked at (or throws it); **I** sets them all off | Sticks to ground, walls, cars (moves with the car) and people. Up to 5 out at once. Big blast; nearby cars become burning wrecks |
| 2.7 | Sticky bomb | $300 | 10 | Same; **Shift+I** sets off the next one in placing order | Smaller than C-4; up to 5 out |
| 2.8 | Proximity mine | $400 | 6 | Left mouse / N puts it down | Arms after 2 s with a beep and a blinking red light; a car or person within 2 m sets it off (the player only after leaving it and coming back). Up to 6 down |
| 2.9 | Satchel charge | $800 | 4 | Left mouse / N puts it down | 10-second timer with a beeping, blinking light (faster at the end); the biggest blast. Up to 3 down |
| 2.10 | Bazalt RPG-7 | $6,500; rockets $900 (10 carried) | — | Left mouse | One rocket with a smoke trail and back blast, kicks back; big blast on impact; destroys cars and the police helicopter |
| 2.11 | Homing launcher | $12,000; rockets $1,500 (8 carried) | — | Hold right mouse on a vehicle or the helicopter for 1 s (lock tone, HUD says "LOCKED"), then left mouse | The rocket steers to the target. The helicopter drops flares that pull the rocket away about half the time |
| 2.12 | Milkor M32 MGL | $7,500; 40 mm grenades $600 for six (36 carried) | — | Left mouse | Six grenades in an arc; each goes off where it lands |

Notes:
- 2.13 The launchers are handed out with the rest of the catalogue (the owner's earlier "whole arsenal" choice), with two rounds each; further rounds are bought. Thrown and placed items are bought one at a time. (Needs Discussion: should launchers be bought too?)
- 2.14 The HUD weapon panel shows the item name, the count carried and a line with the keys, the fuse counting down while cooking, charges placed, and the homing lock. The weapon wheel has two new sectors, "Launchers" and "Explosives" (no number key: the number keys 1–9, 0, - are unchanged).

## 3.0 How the police and people react

| # | Situation | Reaction |
| --- | --- | --- |
| 3.1 | An explosion the police hear about | Three stars, treated as an armed crime |
| 3.2 | A grenade lands or a charge is put down near people | They run from it |
| 3.3 | Five stars | Officers on foot now and then lob a grenade back (rarely: about a 3 % chance per second per officer in range, at most one at a time, then 20 s pause) |
| 3.4 | Smoke or gas between police and player | They cannot see the player; officers do not fire through it |
| 3.5 | Smoke ahead of police cars and vans | They stop at its edge; the helicopter circles at 70 m instead of 34 m |
| 3.6 | Stun grenade / tear gas | Stunned or coughing people; throwing them at people goes on the record as assault |

## 4.0 Tests (exit codes)

All browser tests ran with the lite build and software rendering (the only kind available here). "Main" = the untouched starting point, run the same way for comparison. `explosives.mjs`, `glass.mjs` (re-run) and `buildings.mjs` (re-run) ran on the final code. The others ran before the last two commits that change code, which only alter how a blast and a smoke cloud look inside `ordnance.js` (an extra fireball from the effects pool, clouds darker at night); they were not re-run after those.

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 4.1 | `explosives.mjs` (new) | 0 | 29 checks: every item bought; C-4 sticks to a car, rides with it, I sets it off, burning wreck, 3 stars; C-4 on a wall damages the building (19 wall sections, 18 panes); mine arms after 2 s and a passing car sets it off; N held cooks a grenade, HUD counts the fuse, arc shows, it goes off in the hand; N tapped throws one; smoke blocks a line of sight, lasts 25 s; five C-4 with one press; homing lock on a car and the rocket blows it up; one RPG-7 rocket downs the helicopter; stun grenade whites out the screen; no game errors |
| 4.2 | `heli.mjs` | 0 | |
| 4.3 | `minigun.mjs` | 0 | |
| 4.4 | `glass.mjs` | 0 | First run 1 (4 of 46 glass shards still moving after 3 s, a timing check); re-run 0; main 0 |
| 4.5 | `crimes.mjs` (NH_SMALL=1 NH_NOSHOTS=1, lite build) | 0 | |
| 4.6 | `buildings.mjs` | 0 | First run 1: its check read the old grenade counter; the check now counts grenades in the character's pocket |
| 4.7 | `wave3.mjs` | 0 | |
| 4.8 | `stutter.mjs` | 1 | Fails on "High, city": 615 KB allocated a frame vs a 600 KB budget. Main also fails (on "High, on foot", longest frame 55.7 ms), but its "High, city" was 496 KB. (Needs Discussion) — see 8.3 |
| 4.9 | `budget.mjs` | 1 | 7 views over the draw-call budget; **main: 8 views over** — the overage predates this work; the new objects draw nothing while idle |
| 4.10 | `reload.mjs` (lite build) | 0 | |
| 4.11 | `uicheck.mjs` | 0 | |
| 4.12 | `missions.mjs` | 0 | |
| 4.13 | `floorgame.mjs` | 0 | |
| 4.14 | `bprograms.mjs low` | 0 | No shader compiled during play at Low |
| 4.15 | `floor30.test.mjs` (node) | 0 | |
| 4.16 | `straight.test.mjs` (node) | 0 | |
| 4.17 | `explosives_shots.mjs` (new, pictures) | 0 | Low (all items, day and night), High (C-4, rocket, smoke, gas) |

## 5.0 Frame cost before / after

Measured as the game's own script time per frame (milliseconds of game code, not drawing), software rendering, busy city street, about 8 people and 30 cars near. "Before" = the second before the event; "during" = the seconds after.

| # | Scenario | Before: typical / slowest 1 % | During: typical / slowest 1 % | Comment |
| --- | --- | --- | --- | --- |
| 5.1 | Three smoke grenades in a crowd | 6.0 / 22.5 ms | 7.9 / 16.5 ms | No measurable extra cost |
| 5.2 | Five C-4 charges set off together | 7.4 / 11.7 ms | 11.5 / 17.6 ms | One charge per frame (decision 7.3); before that change the same test had one 61 ms frame |
| 5.3 | RPG-7 rocket into the helicopter | — | 4.8 / 41.5 ms | The slow frames are police car physics arriving at five stars, not the explosives code |
| 5.4 | Worst single blast | — | 68 ms | A C-4 against a 23-storey building: 61 ms of it is the existing building-damage code, 7 ms the car wrecks (Needs Discussion, 8.2) |
| 5.5 | Idle (nothing thrown) | — | about 0 ms | All new objects hidden; nothing allocated per frame |

The owner's laptop target (slowest 1 % of frames at 30 fps, Intel HD 620, quality Low) could not be measured here: there is no graphics card in this environment, so drawing is done in software at 1–3 frames a second. The script-time numbers above are the part that does not depend on the graphics card.

## 6.0 Pictures (described)

Pictures were taken with `explosives_shots.mjs` (time slowed to a crawl at the blast) and by `explosives.mjs`. They are working files of this session and are not committed. What they show:

| # | Picture | What is seen |
| --- | --- | --- |
| 6.1 | C-4 / rocket / grenade, near, day (Low and High) | A scorch mark on the road, dust and dark smoke, flying debris, burning car wrecks nearby, fires on the ground |
| 6.2 | Same, near, night | Same; the blast dust of the existing destruction effect shows as a pale glowing cloud at night (see 8.4) |
| 6.3 | Same, far (45 m) | The blast is small and faint at that distance; mostly a puff of dust (see 8.4) |
| 6.4 | Smoke, near, day | Thick grey cloud filling the street; the player half hidden |
| 6.5 | Smoke, near, night | A dark blue-grey haze (darkened at night after the first pictures showed it glowing) |
| 6.6 | Smoke / gas, far | A cloud across the road at the end of the street |
| 6.7 | Tear gas, near | A pale yellow-grey cloud |
| 6.8 | Stun grenade seen from near | The whole screen white |
| 6.9 | Homing launcher locked on | The launcher on the shoulder, a red ring on a car down the street, HUD "LOCKED on the Toyota Camry · fire" |
| 6.10 | RPG-7 aimed at the helicopter | The launcher in hand, the helicopter in the sights, HUD "Bazalt RPG-7 1 / 5" |
| 6.11 | Grenade being cooked | HUD "FUSE 0.4 s · let go to throw" |

## 7.0 Decisions made without asking

| # | Decision | Why |
| --- | --- | --- |
| 7.1 | The remote is the **I** key | It was free; no existing key was moved |
| 7.2 | Overhand / underhand is switched with **V** (the fire-mode key) | V does nothing for a grenade otherwise; the gamepad's fire-mode button works the same way |
| 7.3 | Five charges set off together go off one per frame | Keeps a five-charge blast from becoming one long frame on a slow laptop |
| 7.4 | Placed charges and mines are not saved | A loaded game starts with none in the world; the counts carried are saved |
| 7.5 | The homing launcher has no maker's name | No single real model matches what it does in the game |

## 8.0 Not verified / open items

| # | Item | Status |
| --- | --- | --- |
| 8.1 | Frame rate on the owner's laptop (30 fps floor at Low) | Not measurable here (software rendering). Script time is reported in 5.0. (Needs Discussion: a check on the real laptop) |
| 8.2 | A big blast against a tall building costs up to about 60 ms in the existing building-damage code in one frame | Not changed (another system). Options: smaller radius for buildings, or spreading building damage over frames. (Needs Discussion) |
| 8.3 | `stutter.mjs` "High, city" allocation 615 KB vs 600 KB budget (main: 496 KB) | The new code allocates nothing per frame while idle as far as I could find; a second run to separate noise from cause was not done. (Needs Discussion) |
| 8.4 | Blasts far away and at night | The fireball is small at 45 m, and the existing destruction dust glows at night. I added an own fireball and darker dust/smoke; it is better near, still weak far. (Needs Discussion) |
| 8.5 | Sound | Every sound is made by the existing sound system (distance, delay and echo between buildings already in it); I could not listen to it here. Not verified by ear |
| 8.6 | Gamepad | Code follows the existing pattern (d-pad down held = remote); no gamepad here to try it |
| 8.7 | Cops throwing grenades back, helicopter flares, tear gas stopping officers | Built; covered by code review and short runs, not by an automatic check |
| 8.8 | Full 46 MB build | Not built (needs the 620 MB asset pack); all tests used the lite build |
| 8.9 | A police report that arrives later through a witness | Gives two stars as before; only an explosion the police hear straight away is raised to three. (Needs Discussion) |
