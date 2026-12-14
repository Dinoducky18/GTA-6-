# REPORT: sbs-r30-audio — sound toward AA quality (round 30)

Branch `sbs-r30-audio`, made from `main` at 2769eee (round 28b). No pull request was opened. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | Engines with their own character | **Already strong; one gap filled.** Nineteen engine voices already existed (V8 cross-plane and flat-plane, flat-6, inline-4, turbo inline-4, diesel, electric whine and more), driven by revs and load, with turbo spool and blow-off, gear-change cuts, pops on lift-off and an inside/outside mix. **New: the rev limiter** — flat out against the red line the engine now stutters about thirteen times a second, as a real limiter does (not on electric cars or jets) |
| 1.2 | Tyres by ground | **Improved.** The tyres now use the ground the car's physics already knows (road, dirt, grass, sand) instead of guessing from the distance to the nearest road. **New:** grass has its own soft swish (no gravel crackle), a slide on grass tears turf; a slide on a **wet** road hisses instead of singing; dirt and sand slides throw stones or sand; **scrub** — the low rasp of a tyre at the edge of grip, before it squeals |
| 1.3 | Crashes by energy and material | **Improved.** Street furniture now sounds like what it is made of: **metal** (lamp post: a clang that rings for about 1.5 s), **plastic** (bin, cone: a hollow bonk and bounces, no ring), **wood** (bench, café set: a crack and splinters), **glass** (bus shelter, phone box: frame clang and a shattering pane), **stone** (planter, bollard: a dead thud and grit). Car crashes now get **brighter as well as louder** with energy (a parking knock is a dull bump; a 90 km/h crash bites). The scrape along a wall is louder (it was barely above the tyres) |
| 1.4 | Shops | **New.** Inside a shop, petrol kiosk, mall, restaurant, bar, bank or clinic: the drinks fridges' hum (cycling slowly), the strip lights' faint buzz, a kitchen extractor fan and the odd plate or glass in a restaurant, and a **door chime** ("ding-dong") on the way in and out of shops, petrol stations, restaurants and clinics |
| 1.5 | World ambience, reverb zones | **Already in the game, checked, not changed:** city hum, distant sirens, birds by day, insects and frogs at night, waves, rain on the ground and on a car roof, wind by speed, reverb for open street / suburb / tall-building canyon / under a bridge / tunnel / parking garage / rooms by size, distance and buildings dulling far sounds. Footsteps by surface and the crowd's murmur also already existed |
| 1.6 | Mixer, voice cap, Mini | **Fixed a real Mini problem.** Mini forces the quality "very low", which the sound system did not know, so it silently used the **High** budget (28 voices, 4 of them with costly 3-D "HRTF" panning, 6 passing-car voices, 32 voices built). Mini now has its own budget: **10 voices, no HRTF, 40 short sounds at once, 2 passing-car voices**, and only those are built. Mini's sound is **not slower** (7.3) |
| 1.7 | A bug found and fixed on the way | The new grass sound's random "clumps" were first wired so that they leaked a low rumble (about −35 dBFS) even with the car standing still. The test caught it; fixed before commit (8.1) |
| 1.8 | Samples to listen to | **25 short WAV clips** in `web/test/shots/r30audio/` (5.0) |
| 1.9 | Tests | Round 30 sound test **passed** on Lite and on Mini; boot, firstdrive, r25crash and the older sound test **passed** (6.0) |
| 1.10 | Not done / limits | Nobody has listened yet: everything was measured, not heard (9.0) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Push the game's sound toward the quality of a big-studio game, and keep the Mini edition at least as fast as it is |
| 2.2 | In scope | The player's car (engine, tyres, scrapes), knocks and crashes, shop interiors, the voice budget of each edition, tests and listening samples |
| 2.3 | Out of scope | Music and radio, speech, guns, the Mini frame-rate tuning itself (another session) |
| 2.4 | Assumption | The existing sound system (about 9,000 lines, all made in code) is the base: it was audited against the owner's list and only the gaps were filled, rather than rewritten |
| 2.5 | Assumption | "Shop" means a building's ground-floor use as the interiors already name it: shop, petrol, mall, restaurant, bar, bank, clinic. Homes, offices and factories get no shop sound |
| 2.6 | Constraint | Every sound is made in code (noise, filters, oscillators). No sound files were downloaded or added to the game |
| 2.7 | Constraint | No new npm packages; security unchanged (no unsafe-eval, Content Security Policy untouched) |
| 2.8 | Constraint | No sound device on the build machine: sounds were rendered "offline" (computed into a file, as fast as possible) by the game's own audio graph and measured |
| 2.9 | Constraint | File sizes: Mini **14,842,117 → 14,858,167 bytes (+16 KB, +0.1 %)** |

## 3.0 What was built

| # | Part | File | What it does |
| --- | --- | --- | --- |
| 3.1 | Rev limiter | `web/src/audio/vehicle.js` | At 97.5 % of the red line with the throttle above 80 %, the engine's load is cut for 38 % of each 1/13 s. Counted (`limits`) for the test |
| 3.2 | Ground table | `web/src/audio/vehicle.js` (`SURF_SOUND`) | For road, dirt, grass, sand: how loud the crackle of stones is and how bright, and how loud and where the slide's rush sits |
| 3.3 | Grass, slide rush, scrub | `web/src/audio/vehicle.js` | Three new long-running noise channels (no new sounds are created while driving) |
| 3.4 | Materials of street furniture | `web/src/audio/materials.js` (new), `web/src/game/game.js` | The 28 prop types mapped to metal, plastic, wood, glass or stone; the knock passes it on |
| 3.5 | Knock and crash sounds | `web/src/audio/oneshots.js` | Five material voices for knocks; a crash's crumple rises in pitch with energy; snapping trim and clips grow with the square of the energy |
| 3.6 | Shop sound | `web/src/audio/stores.js` (new), `web/src/audio/audio.js`, `web/src/world/interiors/interiors.js` | The interiors now tell the sound what the room is and which building; nothing is built until the first shop is entered (about 20 sound nodes) |
| 3.7 | Mini voice budget | `web/src/audio/spatial.js`, `web/src/audio/ambience.js` | Tiers `verylow` (12 voices) and `mini` (10); Mini always uses `mini` and builds only those |
| 3.8 | Test scenes | `web/src/audio/r30_scenes.js` (new), `web/src/ui/soundtest.js` | 25 scripted scenes for the sound test |
| 3.9 | The test | `web/test/r30audio.mjs` (new) | Renders the scenes, measures them, saves the clips and `report.md` |

## 4.0 Shop profiles

| # | Room use | Fridges | Strip lights | Kitchen | Door chime |
| --- | --- | --- | --- | --- | --- |
| 4.1 | shop | full | full | — | yes |
| 4.2 | petrol | full | full | — | yes |
| 4.3 | mall | low | full | — | no |
| 4.4 | restaurant | some | some | full, with plates and glasses | yes |
| 4.5 | bar | some | low | some | no |
| 4.6 | bank | — | most | — | no |
| 4.7 | clinic | low | full | — | yes |

Which rooms chime is a guess at what feels right **(Needs Discussion)**.

## 5.0 The listening samples (`web/test/shots/r30audio/`)

Mono, 22 kHz, made by the game's own sound code. Best with headphones.

| # | Files | What to listen for |
| --- | --- | --- |
| 5.1 | `drive_v8`, `drive_boxer6`, `drive_i4`, `drive_i4sport`, `drive_diesel4`, `drive_electric` | Idle, three gears flat out (the short cut at each change), one second on the limiter (stutter), lift off (V8 crackle, turbo blow-off "pssh"), coasting down. The electric car has no limiter |
| 5.2 | `view_out`, `view_in` | The same turbo four from behind the car and from the driver's seat |
| 5.3 | `slide_dry`, `slide_wet`, `slide_dirt`, `slide_grass`, `slide_sand` | The same slide on five grounds |
| 5.4 | `scrub` | At the edge of grip (a rasp) then a full squeal |
| 5.5 | `scrape` | Dragging along a wall |
| 5.6 | `knock_metal`, `knock_plastic`, `knock_wood`, `knock_glass`, `knock_stone` | Knocking over a lamp post, a bin, a bench, a bus shelter, a planter |
| 5.7 | `crash_6`, `crash_14`, `crash_26` | The same crash at 22, 50 and 94 km/h |
| 5.8 | `store_shop`, `store_restaurant` | From the street into the shop (chime), inside, out again (chime) |

## 6.0 Tests

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 6.1 | `web/test/r30audio.mjs` (round 30, 70 measurements) | Lite | **Passed** |
| 6.2 | `web/test/r30audio.mjs` | Mini | **Passed** (budget: tier mini, 10 voices built, 40 short sounds, 2 car voices) |
| 6.3 | `web/test/boot.mjs` | Lite | **Passed** (title screen in 22.3 s) |
| 6.4 | `web/test/firstdrive.mjs` | Lite | **Passed** (the sound's share of the slowest frames is no worse than in main's recorded run) |
| 6.5 | `web/test/r25crash.mjs` | Lite | **Passed** (crash frames 3.2 / 0.7 / 1.0 ms) |
| 6.6 | `web/test/audio.mjs` (the older sound test, 159 measurements) | Lite | **Passed**: nothing that was there got worse |

## 7.0 Key measurements (full table: `web/test/shots/r30audio/report.md`)

### 7.1 Engines and tyres

| # | Measured | Value | Meaning |
| --- | --- | --- | --- |
| 7.1.1 | Limiter cuts in one second on the red line | 13 for every engine, 0 for electric | The stutter is there; electric has none |
| 7.1.2 | Level unsteadiness on the limiter against the pull | 2.1–3.1 dB against 0.8–1.3 dB | Clearly audible stutter |
| 7.1.3 | Blow-off on the turbo four's lift / pops V8 against diesel | 4 / 5 against 0 | As intended |
| 7.1.4 | Two most alike engines in the pull | V8 / inline-4: 2.3 dB apart on average | Every engine type has its own spectrum |
| 7.1.5 | Slide louder than rolling: dry, wet, dirt, grass, sand | +16.4, +7.0, +4.4, +5.2, +4.8 dB | Every slide is heard (wet, dirt and sand were 1–2 dB before this round's changes, sand even −0.5) |
| 7.1.6 | Squeal tone: dry against wet road | 17.0 against 6.7 dB above its neighbours | A wet road hisses rather than sings |
| 7.1.7 | Low share: grass against dirt | +12.1 against −2.6 dB | Grass is dull, dirt crackles |
| 7.1.8 | Scrub above rolling | +6.1 dB, and the squeal 11.8 dB above the scrub | The edge of grip is heard before the squeal |

### 7.2 Knocks and crashes

| # | Measured | Value | Meaning |
| --- | --- | --- | --- |
| 7.2.1 | Still ringing 0.8–1.6 s after the hit: metal / glass / plastic / wood / stone | +24.1 / +27.7 / +2.1 / +2.1 / +2.1 dB above the quiet before | Metal rings on, the rest stop |
| 7.2.2 | Brightness of the hit: glass / stone | −8.9 / −24.5 dB | Glass bright, concrete dull |
| 7.2.3 | Crash level at 6 / 14 / 26 m/s | −40.6 / −30.9 / −23.3 dBFS | Louder with energy |
| 7.2.4 | Crash brightness at 6 / 14 / 26 m/s | −33.9 / −30.2 / −14.7 dB | Brighter with energy (before the change: −21 / −27 / −24, i.e. not) |

### 7.3 Cost

| # | Measured | Value | Meaning |
| --- | --- | --- | --- |
| 7.3.1 | Main-thread sound update per frame (driving, shop, grass slide) | median under 0.01 ms, 99 % under 0.4 ms | Unchanged order of cost |
| 7.3.2 | Mini, offline render time of heavy traffic (140 cars), main → this branch | 2.23 s → 2.10 s | Not slower (a little faster: fewer voices) |
| 7.3.3 | Mini, the city at noon | 1.68 s → 1.63 s | Not slower |
| 7.3.4 | Mini, one engine | 1.15 s → 1.17 s | Same, within the noise |

## 8.0 Problems found and fixed

| # | Problem | Fix |
| --- | --- | --- |
| 8.1 | The grass channel's random wobble was added onto its volume, so a "silent" channel was not silent (−35 dBFS rumble while standing still) | The wobble now sits on its own node after the volume |
| 8.2 | Mini's quality "very low" fell back to the High voice budget | Own `verylow` and `mini` tiers (3.7) |
| 8.3 | Slides on wet, dirt and sand were hardly louder than rolling | The slide rush channel (3.3) |
| 8.4 | A light knock was as bright as a medium crash | Crumple pitch and trim snaps grow with energy (3.5) |

## 9.0 Open questions

| # | Question | Status |
| --- | --- | --- |
| 9.1 | Nobody has listened: are the new sounds pleasant, and are their levels right in a real drive? | Please listen to the clips (5.0) **(Needs Discussion)** |
| 9.2 | The limiter needs the engine to reach 97.5 % of its red line with the throttle down. Cars with an automatic gearbox may change up before that, so it may be heard mainly in top gear or with a manual gearbox | Not checked in a real drive **(Needs Discussion)** |
| 9.3 | Which shops chime (4.0) | **(Needs Discussion)** |
| 9.4 | People in the street still step on "asphalt" sounds wherever they walk (only the player's feet follow the ground). Changing it costs a ground lookup per person | Left as it was **(Needs Discussion)** |
| 9.5 | Crashes between the player's car and a wall or another car use "car" or "wall"; guard rails and poles hit at speed are still "car" metal (the knock-over sound in 1.3 is separate) | Left as it was **(Needs Discussion)** |
| 9.6 | The WAV clips add about 5 MB to the repository (test folder only, not the game) | Kept so the owner can listen **(Needs Discussion)** |

## 10.0 How to run the test

| # | Step | Command |
| --- | --- | --- |
| 10.1 | Build | `node web/build.mjs --lite` (and `--mini`) |
| 10.2 | Run | `NH_HTML=web/dist/SBS-SandboxSimulator-lite.html timeout 900 node web/test/r30audio.mjs` |
| 10.3 | Mini | `NH_HTML=web/dist/SBS-SandboxSimulator-Mini.html timeout 900 node web/test/r30audio.mjs` (writes `report-mini.md`) |
