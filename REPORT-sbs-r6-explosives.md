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

## 4.0 Tests (exit codes on the final commit)

FILL

## 5.0 Frame cost

FILL

## 6.0 Pictures

FILL

## 7.0 Decisions made without asking

| # | Decision | Why |
| --- | --- | --- |
| 7.1 | The remote is the **I** key | It was free; no existing key was moved |
| 7.2 | Overhand / underhand is switched with **V** (the fire-mode key) | V does nothing for a grenade otherwise; the gamepad's fire-mode button works the same way |
| 7.3 | Five charges set off together go off one per frame | Keeps a five-charge blast from becoming one long frame on a slow laptop |
| 7.4 | Placed charges and mines are not saved | A loaded game starts with none in the world; the counts carried are saved |
| 7.5 | The homing launcher has no maker's name | No single real model matches what it does in the game |

## 8.0 Not verified / open items

FILL
