# Report: Slow-motion moments and the crew-heist label (branch `sbs-r9-cine`)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | (a) "Add slow motion scenes like when a car is blown up and stuff like that." (b) "Make a different label for heist where you can call other people to do it with you." |
| 1.2 What was built | (a) Slow-motion moments for eight kinds of big event, with their own camera, picture look, sound and black bars, a cool-down, a setting (Off / Rare / Normal / Often) and an optional player-held "focus" slow motion. (b) The four-character bank jobs are now labelled **Crew heist** everywhere (sky blue, a three-people icon), apart from every other **Heist** (gold, a cash icon); the player calls the crew in by phone, each person answers yes (with a part and an arrival time) or no (with a reason); a job runs with 2, 3 or 4 people and the take is split by the number |
| 1.3 Where | Two new files: `web/src/game/slowmo.js`, `web/src/game/crewcall.js`; two new tests: `web/test/slowmo.mjs`, `web/test/crewcall.mjs`; small, commented hooks in 12 shared files (section 5.3); README sections "Slow-motion moments" and "Crew heists: the label and calling people in", three key-table rows |
| 1.4 Branch | `sbs-r9-cine`, made from `sbs-int-r8`; pushed; no pull request |
| 1.5 Overall | Working and tested by script: both new tests pass every check (8 of 8 and 6 of 6). Regression results are in section 8.0 |

## 2.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 2.1 | Purpose (a) | Make big moments feel cinematic: the world slows for two or three seconds and the camera shows the action, without ever getting in the way of play |
| 2.2 | Purpose (b) | Make the "call your crew" heists easy to tell apart from the other heists, and let the player choose who comes by phoning them |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | Eight triggers, the camera, look, sound, rules, setting, skip, focus mode | A replay or "highlight reel" (the brief said it is not needed) |
| 3.2 | Labels on the map, minimap, legend, mission list, marker prompt, notifications, phone Jobs app, planning board | New heist content, new characters, new voices (the answers use the existing speech voices) |
| 3.3 | Calling in the other three characters and the twelve hired hands; yes and no answers; ETA; 2/3/4-person jobs; split; saving | Changing how the AI crew fights (kept as it was, per the brief) |

## 4.0 Assumptions and constraints

| # | Kind | Detail |
| --- | --- | --- |
| 4.1 | Assumption | "Crew heist" = the four bank jobs of round 8 ("The Four"). "Heist" = everything else with a planning board: the story's heists and Cyrus Bellwether's seven jobs of round 7 (which use two characters plus hired hands). Round 7's own texts still call those "crew heists" in a few places inside their screens `(Needs Discussion: rename those texts too?)` |
| 4.2 | Assumption | "Hireable crew members" = the twelve hired hands already on the heist boards (Wren, Juno, Rook ...). On a crew heist a hand takes the place of a character who is not coming: same AI, with the hand's name, skill and look |
| 4.3 | Assumption | If the player never calls anyone, a crew heist runs with the usual four, exactly as before (keeps old saves and the round-8 test working) |
| 4.4 | Constraint | No graphics card in the build machine: frame rates measured here mean nothing; cost is measured as script time and objects added |
| 4.5 | Constraint | Other sessions own the renderer, streaming, levels of detail and vehicle crash code: nothing of theirs was changed; the picture look uses existing numbers of the frame pipeline (no new shader) |
| 4.6 | Constraint | Original content only: every answer line is new and written for this game |

## 5.0 What changed

### 5.1 Slow-motion moments

| # | Trigger | How it is noticed (plain language) | Length / speed |
| --- | --- | --- | --- |
| 5.1.1 | A car blown up | The car-fire code's "explode" step; only if the player caused it or is within 25 m | 2.6 s at 22 % |
| 5.1.2 | A blast that catches several things | Grenade, C-4, rocket, gas bottle or pump blast with 2 or more people, cars or police inside its radius | 2.4 s at 25 % |
| 5.1.3 | A big crash at speed | The player's car loses more than 50 km/h in under a third of a second, from above about 80 km/h | 2.0 s at 25 % |
| 5.1.4 | A jump (ramp, hump) | The player's car off the ground for half a second, fast and well above the road | 2.2 s at 25 % |
| 5.1.5 | The last enemy down | The crew heist's police and guards, or a mission's armed enemies (three or more), go to none | 1.8 s at 28 % |
| 5.1.6 | A long fall | The player on foot falling faster than 13 m/s (about an 8 m drop) | 1.6 s at 30 % |
| 5.1.7 | The vault door | Blown on a loud heist; opened on a loud crew heist | 2.6 s at 25 % |
| 5.1.8 | A road block | The player's car goes through a police road block at speed | 2.2 s at 25 % |

| # | Part | What it does |
| --- | --- | --- |
| 5.1.9 | Time | The game's clock is slowed, so physics, falling bodies (ragdolls), debris, sparks, AI and timers all slow together; the controls are still read every frame. It eases in (0.3 s) and out (0.45 s) |
| 5.1.10 | Camera | Circles the spot (or rides beside the moving car), turning the way that stays clear; checks a sight line from the action to the camera against the buildings and pulls in; never below the ground or inside a wall; slight zoom; blends in and out of the normal camera |
| 5.1.11 | Picture | Stronger vignette (dark corners), colour fringes, film grain, paler colours with warm highlights; a motion-blur trail (a faded copy of the last frames; off on "Very low" quality); black cinema bars; the on-screen display (HUD) dimmed |
| 5.1.12 | Sound | Everything muffled (a low-pass filter, down to 650 Hz), new short sounds played lower, a deep thump going in and a breath of air coming out |
| 5.1.13 | Rules | Cool-down: Normal 20 s, Rare 45 s, Often 12 s. Never in a menu, with the phone out or on a call, in a cut-scene or briefing, or at a race's last two gates. Only when the spot is within 45 m and on screen |
| 5.1.14 | Setting | Settings → Game → "Slow-motion moments": Off / Rare (only car blown up, last enemy, vault, road block, big blasts) / Normal (default) / Often |
| 5.1.15 | Focus (optional extra) | Hold the middle mouse button while aiming on foot: the world runs at 40 % while a meter lasts (5 s; refills in 15 s). A labelled "FOCUS" bar shows under the crosshair while aiming |

### 5.2 Crew heist label and calling people in

| # | Place | Crew heist | Heist |
| --- | --- | --- | --- |
| 5.2.1 | Map and minimap pin | Sky blue #00ABEB, three-people icon, label "Crew heist: ..." | Gold, cash icon, label "Heist: ..." |
| 5.2.2 | Map legend / category | "Crew heists" | "Heists" |
| 5.2.3 | Mission list (O) | Own tab "Crew heists"; a sky-blue "Crew heist" tag on each row | Gold "Heist" tag; "Heists" tab no longer shows crew heists |
| 5.2.4 | Marker in the world | Sky-blue ring and beam; prompt "E: Crew heist · ..." | Gold; prompt "E: Heist · ..." |
| 5.2.5 | Phone notification | Starts "Crew heist ·", ends "Call the crew in from the phone (Crew)" | Starts "Heist ·" |
| 5.2.6 | Phone Jobs app | "Crew heists" section at the top | "Heists" section below it |
| 5.2.7 | Planning board | A "CREW HEIST · Your crew: n of 4" box listing who is coming, their part, arrival time; "Each of n" share | Unchanged |

| # | Answer when called | When it happens |
| --- | --- | --- |
| 5.2.8 | Yes | Gets a part (a hand's own; a character's best free part by skill) and an arrival time (20 s to 2.5 min of game time, by distance); on arrival waits at the board and a message says so |
| 5.2.9 | No: busy | By hour of day: Mara 06-08, Dez 13-15, Lena 19-21, Tomas 01-03; each hand two hours of their own `(Needs Discussion: are these hours right?)` |
| 5.2.10 | No: hurt | Went down and out on the last crew heist: ten minutes of play |
| 5.2.11 | No: wanted | The character has police stars of their own |
| 5.2.12 | No: already in | Asked twice |
| 5.2.13 | No: full / part taken | Three already coming; or a hand whose part someone already has |

| # | Crew size | Who does what | Split |
| --- | --- | --- | --- |
| 5.2.14 | 2 (you + 1) | The one who came drives; you do inside, vault and crowd control | Take / 2 |
| 5.2.15 | 3 (you + 2) | An AI always drives; you take the part nobody has | Take / 3 |
| 5.2.16 | 4 | As called (if nobody was called as driver, an AI is moved to driving) | Take / 4 |
| 5.2.17 | Nobody called | The usual four, as before | Take / 4 |

Only people already at the board start the job; if nobody has arrived yet the board says "Wait for your crew". A hired hand leaves with their share. You cannot switch to a hired hand or to someone not on the job. The crew list is saved with the job's plan inside the existing missions save (no new save field) and is cleared once the job is done.

### 5.3 Files

| # | File | Change |
| --- | --- | --- |
| 5.3.1 | `web/src/game/slowmo.js` | New: the slow-motion moments |
| 5.3.2 | `web/src/game/crewcall.js` | New: labels, calling in, crew list, split |
| 5.3.3 | `web/src/game/game.js` | 2 imports, 2 install lines, 3 one-line hooks (time, camera, after drawing) |
| 5.3.4 | `crime/fire.js`, `game/destruction.js`, `heists/steps.js`, `crew4/steps.js` | One commented trigger call each (destruction: a 7-line block counting what a blast caught) |
| 5.3.5 | `world/pbr/post.js` | One line: the moment's picture look |
| 5.3.6 | `core/settings.js`, `ui/ui.js` | The setting and its menu row |
| 5.3.7 | `missions/missions.js`, `missions/screens.js` | Labels: map pins, legend, marker prompt, list tab and tags |
| 5.3.8 | `crew4/squad.js` | One line: leave out whoever is not on the job |
| 5.3.9 | `crew4/index.js`, `heists/index.js` | The notification prefix |
| 5.3.10 | `phone/contacts.js` | "Ask to join the crew heist" on a character's page |
| 5.3.11 | `web/test/phone.mjs` | Its list of phone apps now allows the new Crew app |

## 6.0 How to use it

| # | What | Keys / steps |
| --- | --- | --- |
| 6.1 | See a slow-motion moment | Just play: blow up a car, crash fast, take a jump, finish a fight. It happens by itself |
| 6.2 | End a moment early | Any key except the movement/steering keys (W A S D, arrows, Shift, Space, Ctrl), so steering in mid-air does not cancel it `(Needs Discussion: the brief said "any key")` |
| 6.3 | Change how often | Esc → Settings → Game → "Slow-motion moments" |
| 6.4 | Focus | Aim (right mouse), hold the middle mouse button |
| 6.5 | Call the crew | T (phone) → Crew → choose a character or a hired hand under "Call the others" / "Hired crew". Or T → Phone (Contacts) → a character → "Ask to join the crew heist" |
| 6.6 | See who is coming | Phone Crew app (list with part and countdown), or the planning board's "Your crew" box |
| 6.7 | Start | Go to the sky-blue marker, E, "Start the job" once at least one person is at the board |
| 6.8 | Back to the usual four | Phone Crew app → "Send everyone home" |

## 7.0 Pictures (`web/test/shots/r9-cine/`, 1280 x 720 JPEG, software rendering)

| # | File | What it shows |
| --- | --- | --- |
| 7.1 | `slowmo-jump.jpg` | A jump in slow motion: the camera beside the car in the air, black bars, paler colours |
| 7.2 | `slowmo-carblast.jpg` | Just after a car is blown up: debris in the air, bars, the HUD dimmed |
| 7.3 | `crew-phone.jpg` | The phone's Crew app: the job, who is coming with part and countdown, "Call the others" |
| 7.4 | `crew-map.jpg` | The pause map with the new "Crew heists" legend entry beside "Heists" |

## 8.0 Tests

### 8.1 New tests

| # | Test | Result | Key numbers |
| --- | --- | --- | --- |
| 8.1.1 | `slowmo.mjs` idle | Pass | Time scale 1; nothing added to the scene; 0.33 microseconds per frame of watching |
| 8.1.2 | `slowmo.mjs` triggers | Pass | All 8 triggers fired exactly once through the game's own code; deepest speed 22-30 %; time scale back to exactly 1 after each; a second one at once refused ("cooldown") |
| 8.1.3 | `slowmo.mjs` cooldown | Pass | Normal 19 s refused / 21 s allowed; Often 11/13; Rare 44/46 |
| 8.1.4 | `slowmo.mjs` setting | Pass | Off refuses all; Rare refuses crash and jump, allows car blast and vault; settings menu has the row |
| 8.1.5 | `slowmo.mjs` camera | Pass | 18 moments at 6 spots next to buildings, 11,799 camera frames: inside a wall 0; action hidden 15 frames (0.1 %) |
| 8.1.6 | `slowmo.mjs` skip | Pass | W kept the moment; E ended it in 9 frames; a jump of the player across the map ended it; refused with the phone out and in a menu |
| 8.1.7 | `slowmo.mjs` focus | Pass | 40 % speed; meter drains and refills; no flicker on an empty meter |
| 8.1.8 | `crewcall.mjs` labels | Pass | Map: crew #00abeb "crew" icon vs heist #ffc23a "cash"; legend, list tabs, marker prompts ("E: Crew heist · ..." / "E: Heist · ..."), marker colours, notifications, phone Jobs sections all differ |
| 8.1.9 | `crewcall.mjs` calls | Pass | Dez, Lena, Tomas all said yes with three different parts and ETAs; a 5th refused ("full"); all arrived; hired hacker joined as hacker |
| 8.1.10 | `crewcall.mjs` answers | Pass | Busy, wanted, hurt, already, part taken, hand busy: each refused with its own line |
| 8.1.11 | `crewcall.mjs` split | Pass | Corbel Savings played by script with 2, 3 (with hired hand Juno Szabo) and 4 people: $110,000 x 2, $73,333 x 3, $55,000 x 4; refused to start while nobody had arrived |
| 8.1.12 | `crewcall.mjs` save | Pass | Crew list (who, part, status, ETA) identical after save and load |

### 8.2 Regression (lite build unless noted)

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 8.2.1 | `explosives.mjs` | 0 | |
| 8.2.2 | `heists.mjs` (NH_NOSHOTS=1) | 0 | |
| 8.2.3 | `crew4.mjs` (NH_NOSHOTS=1) | 0 | 11 of 11 this run (the known random failures did not show) |
| 8.2.4 | `missions.mjs` | 0 | |
| 8.2.5 | `stores.mjs` | 0 | |
| 8.2.6 | `uicheck.mjs` | 0 | |
| 8.2.6a | `slowmo.mjs`, `crewcall.mjs` (final code) | 0 / 0 | 8 of 8 and 6 of 6 |
| 8.2.7 | `phone.mjs` | 1 | First run: two failures caused by this work (the new Crew app was not in the test's list of apps; the new Contacts row pushed "Set the waypoint" down one place). Both fixed. The 3 failures left (the taxi ride: "cab not driving", "no prompt", "fare") also fail on the unmodified `sbs-int-r8` build, which fails a 4th (Find My) too: not from this work `(Needs Discussion: pre-existing taxi-ride failures)` |
| 8.2.8 | `reload.mjs` | 0 | Lite build, and again on the full build (section 8.2.11) |
| 8.2.9 | `crimes.mjs` (NH_SMALL=1 NH_NOSHOTS=1) | 0 | First run 1, caused by this work: a slow-motion moment from the test's car fire was still running when the test moved the player into a shop, and the moment's camera spoiled the aim at the shop keeper. Fixed: a moment now ends at once when the player jumps more than 25 m in a frame (a character switch, a door, a mission skip); new check in `slowmo.mjs`. Re-run: 0 |
| 8.2.10 | `smoke.mjs` | 1 | 26 failed items; every one of them also fails on the unmodified `sbs-int-r8` build (which fails 30). None new `(Needs Discussion: pre-existing smoke failures: quality auto-step, launcher damage in the catalogue, bullet marks, the gun shop key)` |
| 8.2.11 | Full build (`node web/build.mjs`) and boot | 0 / 0 | Built (14.6 MB in this checkout) and `reload.mjs` passed on it: boots, saves, continues twice |

## 9.0 Frame cost

| # | Measure | Result |
| --- | --- | --- |
| 9.1 | No moment on | Nothing added to the scene or the page; the watcher is a handful of number comparisons (0.33 microseconds measured); no draw calls, no passes, no shaders added |
| 9.2 | During a moment | A few ray casts a frame for the camera; one half-size copy of the frame for the motion-blur trail (skipped on Very low); picture look uses existing frame-pipeline numbers (no new shader); one audio filter while it lasts |
| 9.3 | On a real graphics card | Not measured here (no GPU in the build machine) `(Needs Discussion: check the trail copy on the HD 620 laptop)` |

## 10.0 Open questions

| # | Item | Detail |
| --- | --- | --- |
| 10.1 | Skip keys `(Needs Discussion)` | Steering keys do not end a moment (so a jump can be steered). The brief said "any key" |
| 10.2 | Motion blur `(Needs Discussion)` | Done as a fading trail of earlier frames over the picture (the renderer, owned by another session, has no per-pixel motion data). Off on Very low |
| 10.3 | Pitch of sounds `(Needs Discussion)` | Only new short sounds are lowered; engine, music and voices already playing are muffled, not lowered (the browser cannot lower the pitch of everything at once) |
| 10.4 | Round-7 wording `(Needs Discussion)` | Cyrus Bellwether's jobs are now labelled "Heist" on the map and lists, but some of their own screen texts still say "crew heist" |
| 10.5 | Hired hand voice `(Needs Discussion)` | A hand standing in for a character uses that character's call-outs during the job (name, skill and look are the hand's) |
| 10.6 | Busy hours `(Needs Discussion)` | The hours each person is busy were chosen for this; the owner may want others |
| 10.7 | Played by script | Both features were tested by script, not by hand; how often moments feel right in real play should be tried by the owner |
| 10.8 | GPU cost | Not measurable in this container (10.2, 9.3) |
