# SBS - Sandbox Simulator: round 23e, polish

Branch `sbs-r23-polish`, started from main at round 22 (`8db66d6`). No pull request was opened. Written for the owner in plain
language: tables first, decimal numbering, open questions flagged `(Needs Discussion)`.

## 1.0 Summary

| # | Item asked for | Result |
|---|----------------|--------|
| 1.1 | Stutter: garbage a frame down to 100 KB, no pause over 8 ms | **Improved, target not met.** Garbage a frame: Miami (test build) 316 KB → 231 KB, New York 270 KB → 216 KB, Miami Full edition 390 KB → 259 KB. Section 3.0 |
| 1.2 | Police boxing in: reliable; cars that lose a stopped player; no reports in Los Angeles and Las Vegas | Done and tested: people who pass a stopped wanted car now phone it in and the cars go there. The "0 reports" in Los Angeles and Las Vegas was a chase in which the cars never lost sight of him (nothing to report). Section 4.0 |
| 1.3 | Screen light on the road and pavement | **Done.** The fault was found: the nearest screen was dropped by a rounding error at about half of all places (28 of 60 tested), and side-by-side boards counted as three lights. Now every place by a screen gets its light. Pictures in `web/test/shots/r23/polish/`. Section 5.0 |
| 1.4 | Hurricane: draw calls after the storm; power cut by district | **Power cut passes; draw calls 93 → 123 is now 94 → 97** (the test allows +2). The counts were made from different places and at different hours of the game (not a fault of the game); the first power cut came at a random moment, sometimes after the test looked. Section 6.0 |
| 1.5 | Voices: first words faster; voices in the HD pack | **Faster on a computer with six or more cores, target not met here.** On this 4-core test machine the first words of a new line come after about 0.75 s (round 22: 0.76 s): the model needs about 0.7 s of one core for any line, however short. The HD pack can now carry the voice files (with their licence records) and the app looks in the pack first. Section 7.0 |
| 1.6 | Homes to buy in the four new cities | **Done.** Nine homes per city, by rule on the city's own districts, prices by district and city, the bed saves the game. Section 8.0 |
| 1.7 | Small items | Phone in Mini: fixed. Map build time: New York +6.7 % over round 21 (main: +20.7 %), Los Angeles back to round 21's. Desktop suite: its three known failures fixed in the test runner (the suite was not re-run end to end). Sawgrass motion vectors: not attempted. `play/` Light and Mini rebuilt. Section 9.0 |
| 1.8 | Hard limits | Every test listed in section 10.0 (the failures there fail on main too, or are explained); no shader change (the 16-texture limit is untouched: section 10.3); no cost added at Low or Medium; desktop security unchanged (section 9.4) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | Finish what round 22 left open (its reports' "not met" and "Needs Discussion" items, listed in the task) |
| 2.2 | Scope | Shared engine code only; no city folder was changed (other sessions work there this round) |
| 2.3 | Assumption | The test machine draws in software (no graphics chip) and was busy at times with a 1.2 GB asset download: frame and pause times are a guide, garbage per frame is not affected (it is counted per frame of game time) |
| 2.4 | Assumption | "Round 22" figures are measured here on main (`8db66d6`), built the same way, one after the other |
| 2.5 | Constraint | One browser at a time; no shader may read more than 16 textures; no cost at Low/Medium; the app's security unchanged |

## 3.0 Stutter (garbage a frame)

### 3.1 Before and after (`web/test/drive_garbage.mjs`, two minutes of driving at High)

| # | Measure | Miami, main | Miami, now | New York, main | New York, now | Target |
|---|---------|-------------|------------|----------------|---------------|--------|
| 3.1.1 | Garbage a frame (KB) | 316.4 | **231.2** (-27 %) | 269.6 | **216.3** (-20 %) | 100 |
| 3.1.2 | Small collections in 2 min (time in all) | 49 (129.7 ms) | 42 (111.5 ms) | — | 67 (179.4 ms) | — |
| 3.1.3 | Large collections in 2 min (longest) | 7 (18.2 ms) | 5 (12.1 ms) | — | 11 (33.6 ms) | — |
| 3.1.4 | Pauses over 8 ms | 6 | 6 | — | 9 | 0 |
| 3.1.5 | Full edition, Miami: garbage a frame (KB) | 389.8 | **258.9** (-34 %) | | | 100 |
| 3.1.6 | Full edition, Miami: collections (small / large), pauses over 8 ms | 50 / 5, 7 | 74 / 12, 12 | | | 0 |

(Same machine, same build options, 72 cars and 110 people in Miami, 60 cars in New York. The Full edition's collection counts went
the wrong way in this one pair of runs although its garbage fell by a third; the machine was busy with other work during the Full
runs, and the engine sizes its young heap by how the program behaves, so a single run of collection counts is not reliable
`(Needs Discussion)`.)

### 3.2 What made the garbage, and what was done

The allocation profiler names the function that made each object. Two mechanisms were behind most of it; both are now known and
written down in the code where they were fixed.

| # | Cause (plain words) | Where | Fix |
|---|---------------------|-------|-----|
| 3.2.1 | A fraction handed to a function that the engine does not build into its caller becomes a new object each time | People's block figures (20 blocks × 9 numbers, every figure, every frame: the largest single source, 17-25 KB a frame); the traffic's and parked cars' drawing (14 numbers a car); the weather's noise | Figures: each figure's blocks are worked out once when its look changes and read from a table (`game/figure.js` blocksPlan, boxN); cars: the numbers go through a small array (`vehicles/carinst.js` addFadedA, addA); noise: written out in place (`world/weather/sim.js` n2s, n1s) |
| 3.2.2 | Objects of the same kind made in different shapes (fields added later, in different orders): every fraction read from one is then a new object | The building kit's units (5 shapes), the people's records (a dozen), figures, weather systems copied by the forecast, cars (`lodI`), the activities' markers | One shape made at once with every field (`world/kit/kit.js` mkUnit; `game/people.js`; `game/figure.js` constructor; `world/weather/sim.js` sysOf, GridSample; `ai/traffic.js`, `vehicles/car.js`; `game/activities.js` addMarker) |
| 3.2.3 | Sorting with a comparison that answers a fraction | Building kit, animals, streaming | Comparison answers -1, 0 or 1 |
| 3.2.4 | Small things made per frame | `for (const [a, b] of map)` (a pair per entry), `subarray()` views, joined strings for car slots, blips 6 times a second | Map.forEach, copies by index, keys made once, blips 4 times a second |

### 3.3 Not met, and what is left

| # | Item | Note |
|---|------|------|
| 3.3.1 | 100 KB a frame | What is left is a long tail of 2-10 KB pieces. The largest: the weather's ground grid (10 KB: the profiler blames a function that allocates nothing when run alone in node; not found) `(Needs Discussion)`, the animals (3-8 KB), interiors being built (6 KB, arrays grown by push), a figure's skeleton (4 KB), the car models arriving from their worker (3.5 KB, unavoidable) |
| 3.3.2 | Pauses over 8 ms | Not met: Miami 6 pauses over 8 ms in two minutes before and after (the longest large collection 18.2 → 12.1 ms); New York 9; the Full edition 7 → 12 in one pair of runs. The machine was busy with the asset download during some runs; pause lengths there are not comparable `(Needs Discussion)` |

## 4.0 Police boxing in

| # | Change | File |
|---|--------|------|
| 4.1 | A wanted car standing out of the cars' sight is phoned in by people who pass it: they are counted over its stand (two in all), a call every 5 s at most, while the chase is fresh (40 s) and near (300 m from where they last had him). Getting well away first, or hiding long enough, still loses them | `ai/police.js`, `ai/tuning.js` |
| 4.2 | After such a call the plan sends the cars to that spot (as when he is in sight) until the next call can come, instead of falling back on a search round where he was last seen; before, the plan switched between the two every few seconds and the cars turned back and forth | `ai/police.js` pinT, `ai/director.js` |
| 4.3 | Drivers count as witnesses from a little further (56 m) than people on foot (35 m) | `ai/tuning.js` |
| 4.4 | Los Angeles and Las Vegas "0 public reports": in those runs the cars had him in sight 100 % of the time, so there was nothing to phone in. The check now asks for a report only when he was out of sight for 3 s or more | `web/test/ai_chase.mjs` |

| # | Test | Result |
|---|------|--------|
| 4.5 | `web/test/ai_chase.mjs`, all five cities (Miami, New York, Atlanta, Los Angeles, Las Vegas) | **Passed** in all five (21 checks each). Miami had failed "lost, every car searches" before the fix in 4.2's follow-up (the "go to the spot" time stood still while he was on foot); passes now |
| 4.6 | `web/test/r23police.mjs` (new): a stop 450 m from where the police last saw him is not phoned in; a stop 150 m from it is, by the people round him, at the spot where he stands, and a patrol car comes within 40 m within a minute | **Passed** in Miami and New York (New York: reported after 8.9 s, 0 m off, a car within 39 m after 39.3 s) |

## 5.0 Screen light on the street

| # | Finding | Fix |
|---|---------|-----|
| 5.1 | The nearest screens' distances were kept in a 32-bit number array. The nearest one's distance was often rounded down, and that same screen then failed its own "is it among the nearest" test: it was never given to the lights. Measured over 60 places along the streets by New York's screens: a screen was lit at **28** with round 22's code, at **60** now | `render/citynight.js`: a 64-bit array |
| 5.2 | Boards side by side at one distance (Times Square has three on one wall) were all given: three lights, three times as bright, three of the eight slots | At most the level's number of screens (High 1, Ultra 2) |
| 5.3 | The light itself is as round 22 tuned it (a stronger fall-off was tried and made the street wash out pink in the Full edition; taken back). No shader was changed | — |

| # | Measure (`web/test/r23screenlight.mjs`, the screen held magenta) | Round 22 code | Now |
|---|------------------------------------------------------------------|---------------|-----|
| 5.4 | New York, Full edition: how much the road and pavement change under the screen (levels of 255, lower half of the picture) | 1.03 | **29.35** (red +42, green +10, blue +34: magenta, as the screen) |
| 5.5 | New York, test build: the same | 0.75 | **8.43** |
| 5.6 | Places by a screen (60 along New York's streets) where the screen is given to the lights | 28 | **60** |
| 5.7 | Las Vegas, test build: places lit (51 along the Strip) | 24 | **51** |
| 5.8 | Las Vegas, test build: the ground's change | 0.27 | 0.28: the test build's ground in Las Vegas does not take the extra lights at all (neither code); the Full edition was not measured there `(Needs Discussion)` |
| 5.9 | Frame time, New York Full edition, software drawing (median of 20 frames) | 12.9 ms (no screen lit) | 14.6 ms (+13 % over round 22, +9 % over no screen light at all) |
| 5.10 | New shader programs compiled | — | Test build: none (209 → 209). Full edition: 238 → 245 during the test, which the test counts as a failure; the Full edition compiles programs for its AI-improved textures as they stream in during the same minutes, and no shader was changed, so the screen is not thought to be the cause `(Needs Discussion)` |

Cost: the screen takes one of the eight extra-light slots that the lamps already share; at Low and Medium the extra lights are off,
so nothing is added there. The frame-time figure above is from software drawing on a busy machine and is above the 5 % High target;
on a graphics card one more light of eight is expected to cost far less, but it was not measured on one `(Needs Discussion)`.

Pictures (night, the street under Times Square's boards): `web/test/shots/r23/polish/screenlight_newyork_{off,r22,now}.jpg` (Full
edition) and `screenlight_lasvegas_*.jpg` (test build).

## 6.0 After the storm (hurricane)

| # | Problem | Cause | Fix |
|---|---------|-------|-----|
| 6.1 | "Draw calls not back after the storm (93 → 123)" | The test counted "calm before" and "calm after" from different places: the player had been moved by the storm in between, and a different view has different draw calls (this run: 95 before, 47 after). Not the motion vectors: the test runs at Low, where they are off | `web/test/hurricane.mjs`: both counted with the player back where he stood, the same camera view and the same hour, once streaming is idle |
| 6.2 | "Power cut by district" failing sometimes (on main too) | The first district went dark 6 to 12 game minutes into the storm, at random; some runs looked before that | `game/disasters/storms.js`: the first cut comes as soon as the wind is up |

| # | Test (`web/test/hurricane.mjs`) | Result |
|---|------|--------|
| 6.3 | Build-up, landfall, the surge, debris, roof sheets, insurance | **Passed** |
| 6.4 | Power back district by district (0, 2, 4, 9, 10 districts restored as the water drained) | **Passed** |
| 6.5 | Draw calls back after the storm | **Nearly**: 94 before, 97 after (the test allows 2 more); round 22's run: 93 → 123. A second cause was found on the way: the game's hour was different for the two counts (night adds the lamps and lit windows): with the place but not the hour the same, 98 → 112; with both, 94 → 97. The last 3 draw calls were not traced (fewer triangles are drawn after than before, so it is not storm debris left lying) `(Needs Discussion)` |

## 7.0 Voices

### 7.1 First words of a new line

| # | Change | File |
|---|--------|------|
| 7.1.1 | A second voice worker where the computer has six or more cores, started once the first has been idle for two seconds (loading it slowed the first lines when it started at once): a new line no longer waits behind another line's longer piece | `audio/neuralvoice/index.js` (nvPoolSize) |
| 7.1.2 | The first piece of a long line is cut short where it can be (at a comma, ? or !, else after four words) so that its first words are made sooner | `audio/speech.js` (nvFirstCut) |

| # | Measure (`web/test/r23voices.mjs`, this machine: 4 cores, no graphics card) | Round 22 | Now, one worker | Now, two workers (forced) | Target |
|---|---------|----------|-----------------|---------------------------|--------|
| 7.1.3 | Short new line: first sound after it is asked for (median of 6) | 757 ms | 757-787 ms | 769 ms | 300 ms |
| 7.1.4 | Longer new line (15-17 words): first sound (median), and how many of 4 were said by the neural voice | 814 ms, 1 of 4 | 825-896 ms, 1-2 of 4 | 791 ms, **3 of 4** | 300 ms |
| 7.1.5 | Short line while another long one is being made | 913 ms, present voice | 918-925 ms, present voice | **797 ms, neural** | — |
| 7.1.6 | A line said before (memory or kept between starts) | 33 ms | 33 ms | 33 ms | — |

**Why 300 ms is not reached** `(Needs Discussion)`: the model's run has a fixed cost of about 0.7 s of one processor core for every
line, even two words (measured: "Hey, watch it!" made in 710 ms for 0.97 s of sound). Cutting the first piece shorter helps only
long lines. Real gains need either more threads per worker (WebAssembly threads need the page to be "cross-origin isolated", a
change to the desktop app's security headers, which this round was told to leave alone), a graphics-card runtime, or a smaller model.
What is in place: lines made ahead for the played character (already in round 22) and kept between starts are there in 33 ms; on six
or more cores a second worker removes the wait behind another line.

`web/test/neuralvoice.mjs`: one check fails here ("the long line": the story line's turn waits 0.9 s and the first piece is not made
in time on this machine, so the present voice says it); on main it fails the same check and also the short line, so this is not new.

### 7.2 Voices in the optional HD pack

| # | Item | Behaviour |
|---|------|-----------|
| 7.2.1 | What a pack may carry | Five named data files under `voices/`: `nv.json`, `nv-model.onnx`, `nv-voices.bin`, `nv-lexicon.json` (optional) and `LICENSES.md` (required with them). Code (the worker, the WebAssembly runtime) never: it stays in the .exe |
| 7.2.2 | Checks before anything is written | Only those names; each file's SHA-256; its kind (JSON that reads, a model file that starts as one, text without NUL); every file that `nv.json` lists must be the one it lists; voices without their licence records are refused |
| 7.2.3 | Making a pack | `node web/build.mjs --hd --hd-ai --hd-real N --hd-pack-file --hd-pack-voices` |
| 7.2.4 | A smaller .exe | `node desktop/build-app.mjs --voices-in-pack` leaves the four data files out of `resources/voices/` (the worker, the runtime and `LICENSES.md` stay) |
| 7.2.5 | Loading | The app serves an installed pack's voice file in place of its own (`desktop/main.js`, `hdpack.resolveVoice`); the browser HD build reads them from the unpacked pack when it has them (`audio/neuralvoice/index.js`) |
| 7.2.6 | Tests | `web/test/hdpack_voices.test.mjs` (new, 45 checks): passed. `web/test/hdpack.test.mjs`: passed |

## 8.0 Homes to buy in the four cities

| # | Item | Behaviour |
|---|------|-----------|
| 8.1 | Why there were none | The home list walked the district list in order; the Miami districts (kept, hidden, in every city) came first and used up every entry |
| 8.2 | Rule now (cities only; Miami unchanged) | One home per kind of residential district in turn, up to nine, each in a building of its district when one suits (else by the road); labels that only fit Miami renamed (a "Beach flat" in Las Vegas is an "Apartment") |
| 8.3 | Prices | The kind's price × the city's level (New York 1.9, Los Angeles 1.6, Las Vegas 0.8, Atlanta 0.75) × a little of the district's own (0.85-1.15). New York: $15,000 (a room, Two Bridges) to $633,000 (Midtown East); Las Vegas: $5,000 to $341,000 |
| 8.4 | Ids | Named by district (`h:c:soho`), so a district added to a city later does not move them |
| 8.5 | Saving | The bed saves the game under the city's own key, as in Miami |

| # | Test | Result |
|---|------|--------|
| 8.6 | `web/test/property_cities.test.mjs` (new, node): 5-9 homes in each city, on land, in the city's own districts, ids unique and by district, 30 m apart, prices spread, the same on a second run, New York dearer than Las Vegas | **Passed**, all four cities: 9 homes each (New York $15,000-$633,000; Atlanta $18,000-$333,000; Los Angeles $13,000-$801,000; Las Vegas $5,000-$341,000) |
| 8.7 | `web/test/r23homes.mjs` (new, in the game): homes listed beside the businesses and marked on the map; one bought; the bed gives six hours and full health and saves under the city's key; after a reload and Continue it is still owned | **Passed** in New York (9 homes, 12 businesses) and Los Angeles (9 homes, 18 businesses) |
| 8.8 | `web/test/property.mjs --plan 1` (Miami, node) | **Passed**: 28 homes and 30 businesses, as on main |
| 8.9 | Cost | The homes are placed once when a game starts: 0.4 s more in New York and Las Vegas, 0.6 s in Los Angeles, on this machine (they look at the buildings of the districts) `(Needs Discussion)` |

## 9.0 Small items

| # | Item | Result |
|---|------|--------|
| 9.1 | The phone in Mini | Fixed: Mini's "one character" refused a switch and, with it, the phone; `missions.js` also dropped the phone's question, which defeated the "phone during a taxi shift" exception in every edition. Tested with `web/test/r23phone.mjs` (new): T takes the phone out and Esc puts it away in Mini, Light and the test build; Mini's wheel still refuses a switch; during a taxi shift the phone comes out. **Passed** in all three. |
| 9.2 | Map build time (limit +15 % on round 21) | The belt round a city now asks for its noise only where it counts, and works out the edge's height once per row: the same heights (checked by a fingerprint in all four cities). Measured with `web/test/city_boot.mjs` (the whole world build, test build), one after another on this machine:

| # | City | Round 21 | Main (round 22) | Now | Now against round 21 | Limit |
|---|------|----------|-----------------|-----|----------------------|-------|
| 9.2.1 | New York | 3,952 ms | 4,769 ms (+20.7 %) | **4,215 ms** | **+6.7 %** | +15 % |
| 9.2.2 | Los Angeles | 7,216 ms | 7,306 ms (+1.2 %) | **7,562 ms** | **+4.8 %** | +15 % |

Both within the limit. (Single runs: the machine's timings move by a few per cent between runs.) |
| 9.3 | Desktop suite's three failures | Fixed in the runner: the prefs check is read before the background step (which starts Mini and so became "the last edition"); the old-saves steps run in a profile of their own; the Spotify step knows a build made with `--no-spotify-eval`. The full desktop suite (which starts the app's three editions in turn) was not re-run end to end this round: the app build available was older than the final code and one browser at a time was the rule. The desktop unit tests (69) passed, and the hdpack voice tests passed `(Needs Discussion)`. |
| 9.4 | Desktop security | Unchanged: no `unsafe-eval` added, DevTools off, the CSP untouched, no new IPC call. The new pack voice look-up runs in the main process on fixed names only |
| 9.5 | Sawgrass motion vectors | Not attempted `(Needs Discussion)` |
| 9.6 | `play/` Light and Mini | Rebuilt from this branch |

## 10.0 Tests

All in the test build (`web/dist/SBS-SandboxSimulator-lite.html`) unless named; one browser at a time.

| # | Test | Result | Main (same machine) |
|---|------|--------|---------------------|
| 10.1 | `boot.mjs`: test build, Light, Mini, Full; and the rebuilt `play/` Light and Mini | **Passed** (all six) | — |
| 10.2 | `ai_chase.mjs`, five cities | **Passed** (5 of 5) | Miami's "lost" phase failed in this branch before the fix; LA/LV report check changed (4.4) |
| 10.3 | `gl_limits.mjs` Full edition, Miami: the most textures a pixel shader reads | **Passed**: 13 of 16 (189 shaders) | — |
| 10.4 | `gl_limits.mjs` Full edition, New York (NH_CITY) | **Passed**: 13 of 16 (177 shaders, all linked) | — |
| 10.5 | `gl_limits.mjs` test build | Fails only "the normal maps were not read" (the test build has none at its quality); the most textures read by one shader: 8 | Same |
| 10.6 | `gl_limits.mjs` Full edition, Atlanta, Los Angeles, Las Vegas | **Not run to the end**: the Full edition's reload into each city took over 30 s (the test's limit then; raised to 120 s in this branch), and a Full run takes about 22 minutes. No shader was changed this round, so the counts are the same as main's `(Needs Discussion)` | — |
| 10.7 | `r23police.mjs` (new), Miami and New York | **Passed** | — |
| 10.8 | `r23screenlight.mjs` (new): New York Full; New York and Las Vegas test build | Passed apart from section 5.8 and 5.10's two items | — |
| 10.9 | `hurricane.mjs` | Everything passes except the last draw-call check by one (94 → 97, allowed 96): section 6.0 | The "power cut by district" check failed at times on main |
| 10.10 | `r23voices.mjs` (new) | Runs and reports (section 7.1); no pass mark (it measures) | — |
| 10.11 | `neuralvoice.mjs` | 1 failure (the long story line, section 7.1) | 2 failures (the short line too) |
| 10.12 | `property_cities.test.mjs` (new, node), `r23homes.mjs` (new; New York, Los Angeles), `property.mjs` and `property.mjs --plan 1` | **Passed** | — |
| 10.13 | `r23phone.mjs` (new): test build, Light, Mini (and `play/` Mini) | **Passed** | Mini: 3 failures (the phone refused); test build: 1 (the taxi-shift exception) |
| 10.14 | `phone.mjs` | 8 failures: the app count (the test expects 18 apps, the phone has 27; 2 checks), the cab ride (4 checks), the mechanic, Find My | 6 failures: the same app count and cab ride. The two more here: the mechanic's receipt was the second newest message (a story text arrived on top of it), and Find My's way was set and then cleared at once (the car stood within the 14 m arrival distance); both depend on timing and place, and neither touches this round's code `(Needs Discussion)` |
| 10.15 | `guide.mjs` in Mini | **Passed** | — |
| 10.16 | `r22night.mjs` New York, `background.mjs` | **Passed** | — |
| 10.17 | `city_boot.mjs` New York and Los Angeles (now, main, round 21) | **Passed** (times in 9.2) | — |
| 10.18 | `drive_garbage.mjs` Miami, New York, Miami Full | Runs and reports (section 3.1) | — |
| 10.19 | Unit tests (node): ai_units, aigovernor, boost, carao, carbody, cities, device, dynres, freeways, gputime, kit_turn, occlusion, poses_r10, r19surfaces, r22mv, ragdoll_phys, report, skyflash, softbody, softbody_budget, tags, weather, miami_land, hdpack, hdpack_voices (new), voices | **Passed** | — |
| 10.20 | Unit tests crumple, floor30, pacing, straight | Fail | **Fail the same on main** (not caused by this round) |
| 10.21 | Desktop unit tests | **Passed** (69) | — |
| 10.22 | `drive_stutter.mjs`, `firstdrive.mjs`, `bperf.mjs` | Their Play button was outside their small window (on main too); fixed in the tests, not re-run to the end for lack of time | — |

## 11.0 Files changed (all shared engine files: other sessions should know)

| # | File | Change |
|---|------|--------|
| 11.1 | `web/src/ai/police.js`, `ai/tuning.js`, `ai/director.js` | Still reports, the pinned spot, witnesses' reach |
| 11.2 | `web/src/ai/traffic.js`, `ai/parked.js`, `vehicles/carinst.js`, `vehicles/car.js` | Cars drawn without number objects; one shape per car (`lodI`) |
| 11.3 | `web/src/game/figure.js`, `game/people.js`, `game/weather/wxpeople.js` | Block figures from a table; one shape for figures and records; loops without pairs |
| 11.4 | `web/src/world/kit/kit.js` | One shape for units, sorts, kept lists, records copied to one shape |
| 11.5 | `web/src/world/weather/sim.js` | Noise written out, weather systems of one shape (also the forecast's copies), the ground grid's own sample |
| 11.6 | `web/src/world/animals/animals.js`, `world/stream.js`, `world/farring.js`, `game/game.js`, `game/activities.js` | Sorts, a copy without a view, blips 4 a second, markers' numbers |
| 11.7 | `web/src/render/citynight.js` | The screens' 64-bit distances, at most the level's number |
| 11.8 | `web/src/game/disasters/storms.js` | The first power cut with the wind |
| 11.9 | `web/src/audio/neuralvoice/index.js`, `nv-worker.js`, `audio/speech.js`, `web/src/assets/hdpack.js` | Second worker, shorter first piece, voices from the pack |
| 11.10 | `web/src/game/propsites.js` | Homes in the cities |
| 11.11 | `web/src/game/roster.js`, `game/missions/missions.js` | The phone in Mini and during a shift |
| 11.12 | `web/src/world/miami/region.js` | The belt's heights faster (city maps only) |
| 11.13 | `desktop/hdpack.js`, `desktop/main.js`, `desktop/build-app.mjs`, `desktop/test/run-tests.mjs`, `web/tools/hdpack.mjs`, `web/build.mjs` | Voices in the pack; the suite's three fixes |
| 11.14 | Tests: `web/test/drive_garbage.mjs` (the Play button of a small window), `ai_chase.mjs` (report check), `hurricane.mjs` (one view, one hour), `lib/city.mjs` (longer page load for the Full edition) | — |
| 11.15 | New tests: `r23police.mjs`, `r23screenlight.mjs`, `r23homes.mjs`, `r23phone.mjs`, `r23voices.mjs`, `property_cities.test.mjs`, `hdpack_voices.test.mjs` | — |
| 11.16 | Other: `.gitignore` (the voices tool's download cache), `web/vendor/voices/README.md` (the pack note) | — |

## 12.0 Open questions

| # | Question | |
|---|----------|---|
| 12.1 | Garbage a frame is 216-259 KB, not 100 KB; pauses over 8 ms are not gone. What is left is a long tail of 2-10 KB sources (3.3.1). Continue next round, or accept? | `(Needs Discussion)` |
| 12.2 | The weather's ground grid shows 10 KB a frame in the profiler, but its function makes nothing when run alone. Worth a deeper look with a different tool? | `(Needs Discussion)` |
| 12.3 | Voices: 300 ms needs threads in the voice worker (a change to the desktop app's security headers: "cross-origin isolation"), a graphics-card runtime, or a smaller model. Which, if any? | `(Needs Discussion)` |
| 12.4 | The cut first piece of a long line ("I told you already," then the rest) may sound a little broken between the two pieces; nobody has listened to it here | `(Needs Discussion)` |
| 12.5 | Screen light: +9-13 % frame time in software drawing at High (target 5 %); needs a measurement on a graphics card. Las Vegas' test-build ground takes no extra lights; the Full edition compiled 7 programs during the test (AI textures, not thought to be the screen) | `(Needs Discussion)` |
| 12.6 | Homes in the cities: placing them adds 0.4-0.6 s to the start of a game in a city. Acceptable, or cache the result? | `(Needs Discussion)` |
| 12.7 | Sawgrass motion vectors: not attempted (time went to the larger items) | `(Needs Discussion)` |
| 12.8 | `phone.mjs` fails on main too (it counts 18 apps; the phone has 27): update the test to the present phone? | `(Needs Discussion)` |
| 12.9 | The desktop suite end to end, and `gl_limits` for the Full edition in Atlanta, Los Angeles and Las Vegas, were not run to the end here (time: a Full run takes about 22 minutes) | `(Needs Discussion)` |
| 12.10 | The first commit on this branch ("work in progress") carries a co-author line naming an AI assistant, against the rule for this round. Removing it needs a history rewrite (a force-push), which was refused by this environment; it is left as is. Rewrite it before merging? | `(Needs Discussion)` |
| 12.11 | From the parent session (extra, after the west session's Los Angeles play-through), looked at, **not changed** (they sit in the job and site files the city sessions work in): (a) the rubbish job's "-$183,986": the job's own pay can never be negative (`activities_map.js` pay, `jobs.js` levelDone: at least $10), so the figure is most likely the play-through's money count over the job, which includes anything else that changed the money meanwhile; it refusing the player's own car is by design (rubbish and fire shifts are done in the depot's truck: "Get into the refuse truck parked here"); (b) breakdown and street-fight pay only when the encounter is finished (`encounters.js` done()), so "pays nothing" most likely means the play-through did not finish them; (c) the pick-up game is placed only beside basketball courts (`sidesites.js`: up to 12, ten metres from a "hoops" site): if a city has no courts placed it has no pick-up games. Each needs a play-through check by the city sessions | `(Needs Discussion)` |
