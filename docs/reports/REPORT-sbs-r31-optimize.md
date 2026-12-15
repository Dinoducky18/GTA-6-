# REPORT: sbs-r31-optimize (Round 31, the Optimization pack and smooth play)

Branch `sbs-r31-optimize`, from `main` fdbacf1. Pack kind `opt`, collector `web/tools/packs/opt.mjs`. `main` was not touched; no pull request.

## 1.0 Summary

| # | What the owner asked for | Result |
|---|---|---|
| 1.1 | Higher frame rate, fewer laggy moments (all editions) | Faster on every edition measured; the stutters cut the most: the worst frame of a city drive halved (115 to 55 ms), the first drive after Play 23 to 28 % quicker on lite and Light (3.1). Mini about 5 % less main-thread time and garbage. Mini's 30 fps rules untouched; `mini.mjs` passes |
| 1.2 | Smoothing while playing (sheds and restores load, spreads heavy work over frames) | Built INTO the existing frame floor / dynamic resolution / Mini guard, not as a fourth system: a **frame budget** that gives the world's building work less time on a heavy frame and more on a light one, and the readying of parked cars' parts kept off heavy frames (2.2) |
| 1.3 | A glitch watchdog: stuck in furniture, in a car door, under the map, car on its roof or wedged, controls that do nothing, traffic stuck together, a mission with no way forward | Built, in every edition, with a Settings switch ("Glitch watchdog", on by default) and a **"Get unstuck"** button in the pause menu. Every case is made on purpose in a test and fixed (3.3) |
| 1.4 | The Optimization pack: real data that makes the game faster | Two kinds of data for every city: the far skyline worked out ahead (start-up) and every chunk's baked building light (driving). Measured with and without (3.4). Honest size: **Full 23.8 MB, Light 22.5 MB, Mini 7.0 MB** (4.0) |
| 1.5 | Numbers against `main` | 3.0 (software drawing here: compare builds, not absolute frame rates) |

## 2.0 What was built

### 2.1 Frame-rate work (1.1)

| # | Change | File | Why |
|---|---|---|---|
| 2.1.1 | The parked cars' parts (wheels, suspension, welds) are readied only on a frame that has used under 6 ms so far, waiting at most 4 turns | `game/game.js` (READY_MS) | One step of it takes 13 to 25 ms on this machine; on top of a crowd's or a crash's frame it made the worst frames of a drive (115 ms on `main`) |
| 2.1.2 | No garbage made per frame by the shadow blobs (Mini's cheap shadows): no closure, no Map iterator, no temporary lists | `game/blobs.js` | About 4 KB of garbage every frame on Mini (V8's allocation profile) |
| 2.1.3 | The car-against-box collision test reuses one array | `world/collision.js` (obbVs) | 3.5 KB a frame while driving near walls |
| 2.1.4 | The activity markers' beam colour set without a Map iterator | `game/activities.js` | Garbage every frame |
| 2.1.5 | The frame-rate cap read once per frame (it made a small object twice a frame) | `game/game.js` | |

Profiled with `allocprof.mjs` on Mini (`main`: 128 KB allocated a frame; the largest makers, the car physics step and the weather simulation, had been tuned in earlier rounds and are left as they are **(Needs Discussion)**: a further round could go after them).

### 2.2 Smoothing while playing (1.2)

| # | Part | What it does |
|---|---|---|
| 2.2.1 | Already in the game, kept as is | The frame floor (`core/floor.js`), dynamic resolution (`core/dynres.js`), the Mini guard (`core/miniguard.js`) and autotune already shed and restore picture size, draw distance, shadows, effects, crowd and traffic counts and half-rate simulations as the frame rate needs. They were not duplicated |
| 2.2.2 | New: the frame budget (`core/spread.js`) | Each frame works out how much room is left before the frame-rate target (the cap, or 60 a second): the building of the city (streaming) gets less on a heavy frame (or waits for the next frame, at most 2 frames running), more on a light one (up to 1.5 times its usual 2.5 ms), and only the minimum for 2 frames after a hitch, so two long frames do not come in a row. Its base is still the floor's 'stream' step, so the floor keeps control. A machine that is late anyway keeps the usual amount (holding back there would only leave the city empty longer) |
| 2.2.3 | New: parked cars' parts off heavy frames | 2.1.1 |
| 2.2.4 | Shader compiles | Already done before play on `main` (0 new shader programs while driving in every test): nothing to add |

### 2.3 The glitch watchdog (1.3): `game/watchdog.js`

Looks 4 times a second (cost measured in the game: 0.006 to 0.015 ms a frame on average). Every fix is gentle (moved to the nearest free spot, or a state reset), written in a log with the time and place, shown as a short message, and noted in the performance report.

| # | Stuck situation | How it is seen | The fix |
|---|---|---|---|
| 2.3.1 | Stuck on a seat (can't get up from a sofa or chair) | Seated, a step or key held 2.5 s without getting up | Stood up, then moved clear of the furniture |
| 2.3.2 | Inside furniture or a wall | Inside a solid thing for 1 s | Moved to the nearest free spot (rings round the player, same floor height, never onto a roof or into water) |
| 2.3.3 | Boxed in between objects | Walking held 3 s, not moving, and every direction blocked (walking into a wall is NOT counted) | Same as 2.3.2 |
| 2.3.4 | Stuck in a car door animation | One step for 6 s (skipped), or the whole thing for 16 s (called off) | The player is free again |
| 2.3.5 | Fallen under the map | More than 3 m under the land (bridges above and tunnels are not counted), or a position that is not a number | Put on the ground there, or on the nearest road |
| 2.3.6 | Car on its roof or side | Within 60 m, upside or on its side, nearly still, 2.5 s | Set back on its wheels, same heading |
| 2.3.7 | Car wedged | Throttle AND reverse both tried, moved under 1 m; or the car's middle inside a solid thing | Lifted out to a free spot nearby (pushing into a wall in one gear, or holding the brake at a light, is left alone) |
| 2.3.8 | Controls do nothing | A shop action stopped halfway for 12 s; the "hands busy" flag on with nothing busy; walking speed set to nothing; paused with no pause screen, or a window state with no window, for 3 s | Action called off / flag cleared / back in play |
| 2.3.9 | Traffic cars stuck in each other | Two standing traffic cars closer than 1.6 m for 6 s | One backs away; after 3 tries it is taken away |
| 2.3.10 | A mission with no way forward | The step's place could not be found for 60 s | The mission ends as failed, so its screen offers Retry or Quit **(Needs Discussion)**: skip the step instead? |
| 2.3.11 | Settings, Gameplay: "Glitch watchdog" | On by default; Off stops the automatic fixes | |
| 2.3.12 | Pause menu: "Get unstuck" | Works even with the watchdog off: stands up, ends a stuck action or door animation, moves the player to the nearest free spot (or the car to the nearest road) | |

A mission whose car is lost already fails by its own rule (`missions/steps.js`), so the watchdog does not touch it.

### 2.4 The Optimization pack (1.4)

| # | File in the pack | What it saves | How the game uses it |
|---|---|---|---|
| 2.4.1 | `sky/<city>.bin` | At start-up, the far skyline builds every chunk of every towered district to find the tall buildings (`world/farring.js`) | Reads the list instead; the landmarks' own towers are still added live |
| 2.4.2 | `bake/<city>.bin` | While driving, every chunk's building light is worked out when it comes on screen (`world/bakelight.js`) | Copies the same numbers from the pack |
| 2.4.3 | Safety | Each file carries the map's fingerprint and each chunk the fingerprint of its buildings and lamps | Data of another map, an older game, or a chunk that differs is ignored and the game computes it as before (tested: 0 wrong values, refusals work) |
| 2.4.4 | Per edition | The Full .exe (HD map), Light and Mini (the island) build different maps, so each has its own files | Light and Mini put Miami first; other cities only help there with the Content pack's city **(Needs Discussion)** |

Pieces: `world/optdata.js` (the format, no browser), `assets/optpack.js` (reads the pack at start-up, before the land is built), `assets/packs.js` (**a stand-in** with exactly the shared API `packFile`/`hasPack`, returning nothing; the packs branch's real module replaces it), `web/tools/packs/opt.mjs` (the collector) and `opt_city.mjs` (one city's data; cached in the git-ignored `web/tools/.cache/opt/`).

## 3.0 Tests and numbers against `main`

This machine draws in software (no graphics chip), so frame rates are low and noisy: what is compared is the game's own main-thread time and its stutters, build against build, same test, same machine.

### 3.1 Frame rate per edition (before = `main` fdbacf1, after = this branch)

Main-thread time per frame (the game's own work, ms; lower is better). "1 % low" here is the average of the slowest 1 % of frames' time (lower is better). Where a test was run more than once on a build, every run is given.

| # | Edition | Test | Measure | `main` | This branch | Change |
|---|---|---|---|---|---|---|
| 3.1.1 | Mini | `r29mini.mjs` (Mini's own F9 benchmark course: city drive, crash, walk; 2131 frames) | main thread, mean | 4.02, 4.09 | 3.76, 3.90, 3.93 | **-5 %** |
| 3.1.2 | Mini | same | main thread, median | 3.8, 3.8 | 3.5, 3.6, 3.7 | -5 % |
| 3.1.3 | Mini | same | main thread, slowest 1 % (p99) | 7.1, 8.0 | 6.4, 7.6, 7.7 | -4 % |
| 3.1.4 | Mini | same | garbage made, KB a frame | 229, 236 | 228, 211, 221 | -5 % |
| 3.1.5 | Mini | same | frames over 37 ms of main thread (late at 27 fps) | 0, 1 | 0, 0, 1 | same |
| 3.1.6 | Mini | `drive_stutter.mjs` low, city leg | script avg / 1 % low | 1.55 / 7.5; 1.20 / 6.8 | 1.54 / 7.5 | same (within noise) |
| 3.1.7 | Mini | same, countryside / warm legs | script avg | 1.29, 1.25; 1.12, 1.08 | 1.27, 1.15 | same |
| 3.1.8 | Mini | same, all legs | worst frame | 14.2; (not over 16.7) | 14.0 (not over 16.7) | same |
| 3.1.9 | lite (= the Full .exe's code, the tests' build) | `firstdrive.mjs` 40 s, first drive after Play | avg / 1 % low / frames over 50 ms | 12.6 / 91.6 / 6 | 9.3 / 73.6 / 4 and 10.1 / 69.0 / 4 | **-23 % avg, -22 % 1 % low** |
| 3.1.10 | lite | same, warm drive | avg / 1 % low | 8.5 / 18.3 | 7.2 / 14.8 and 7.6 / 18.2 | -13 % avg |
| 3.1.11 | lite | `drive_stutter.mjs` medium, city leg (50 s) | script avg / 1 % low / 0.1 % low / worst | 4.29 / 23.3 / 65.5 / **115** | 3.95 / 23.4 / 42.3 / **55** | worst frame halved, 0.1 % low -35 % |
| 3.1.12 | lite | same, countryside | avg / 1 % low / worst | 3.52 / 15.2 / 39.7 | 2.83 / 12.1 / 28.5 | -20 % avg, -21 % 1 % low |
| 3.1.13 | lite | same, warm way back | avg / 1 % low / worst | 3.50 / 14.2 / 34.7 | 2.64 / 7.8 / 22.5 | -25 % avg, **-45 % 1 % low** |
| 3.1.14 | Light | `firstdrive.mjs` 40 s, first drive | avg / 1 % low / frames over 50 ms | 12.4 / 88.3 / 10 | 8.9 / 69.7 / 5 | **-28 % avg, -21 % 1 % low, half the long frames** |
| 3.1.15 | Light | same, warm drive | avg / 1 % low | 7.5 / 18.7 | 7.0 / 15.0 | -6 % avg, -20 % 1 % low |
| 3.1.16 | Full (HD, .exe) | not built here (its assets are not on this machine, as on `main`) | | | | the same game code as lite: 3.1.9 to 3.1.13 **(Needs Discussion)**: a check on the asset machine |

The lite and Light numbers of 3.1.9 to 3.1.15 are from the build before the last change of 2.2.2 (a small extra of building work on light frames, since switched off); 3.1.11 to 3.1.13 and 3.1.6 to 3.1.8 are from the final build.

### 3.2 What the numbers mean

| # | Point |
|---|---|
| 3.2.1 | The clearest gains are in the stutters: the worst frames of a drive (a parked car's wheel readied on top of a crowd or a crash) are about halved, and the warm drive's slowest 1 % of frames nearly halved, on the editions with parked cars to ready (lite, Light, Full) |
| 3.2.2 | Mini was already light on the main thread (under 4 ms a frame here): about 5 % less, and about 5 % less garbage. Its drive (`drive_stutter`) is unchanged within the run-to-run noise (two `main` runs differ by 20 %) |
| 3.2.3 | A first version of the frame budget also gave the building work MORE time on light frames; on Mini that raised the city leg's slowest 1 % (still well inside the frame's budget). It was switched off (`SPREAD.BOOST` = 1): the budget now only takes work away from heavy frames. Rule 7 (Mini +3 % at most): Mini is cheaper, not dearer |
| 3.2.4 | Mini still holds its 30 fps rules: its frame guard (`miniguard.js`), dynamic resolution and frame floor are unchanged (`floor30.test`, `dynres.test` pass), `mini.mjs` passes, the F9 benchmark course runs the same |

### 3.3 The watchdog

| # | Test | Result |
|---|---|---|
| 3.3.1 | `watchdog.test.mjs` (node: real collision grid, fake game, every case incl. traffic and missions; plus "walking into a wall is NOT stuck", "brake held at a light is NOT wedged", "seated is NOT stuck") | all checks pass |
| 3.3.2 | `r31watchdog.mjs` (in the game, each situation made on purpose) | all checks pass (8 situations + the button, the setting, the cost: 0.006 to 0.015 ms a frame); 3 runs, the last on the final build. Falling under the map was put right by the game's own rules (player.js, car.js) before the watchdog had to: it is there for when they do not |

### 3.4 The Optimization pack, with and without (`r31optpack.mjs`, same build started twice)

| # | Edition | Skyline at start-up without / with | Building light while playing (20-30 s drive) without / with | Chunks from the pack | Refused |
|---|---|---|---|---|---|
| 3.4.1 | lite (the tests' build, Miami) | 307.6 ms / 36.4 ms | 88.7 ms / 0.7 ms | 95 (22 not in the pack: chunks with no buildings when it was made, 0.7 ms in all) | 0 |
| 3.4.2 | Mini | 29.7 ms / 0.5 ms | 19 ms / 0.7 ms | 13 | 0 |
| 3.4.3 | Full (HD map, node measure, all 10 cities) | Miami 589 ms, Houston 813 ms, Los Angeles 459 ms ... saved at each start | about 0.35 to 0.95 ms a chunk saved while driving (worst chunk 16 ms) | | |

`optpack.test.mjs` (node): the data read back is exactly what the game computes (4961 skyline buildings, 5469 buildings' light, 0 differences); another map and a changed chunk are refused.

These are real but modest gains (a fraction of a second at start-up on Full, a fraction of a millisecond per chunk while driving): the pack is "nice to have", not where most of the speed comes from. Most of the gain in 3.1 is code, which ships in the game itself.

### 3.5 The rule set's test list

| # | Test | Edition | Result | On `main` |
|---|---|---|---|---|
| 3.5.1 | build `--lite`, `--mini`, `--light` | | built | built |
| 3.5.2 | `boot.mjs` | Mini | pass (title in 10.9 s) | pass |
| 3.5.3 | `boot.mjs` | Light | pass (title in 22.8 s) | pass |
| 3.5.4 | `firstdrive.mjs` | lite, Light | pass (0 new shader programs) | pass |
| 3.5.5 | `mini.mjs` | Mini | **passed** (twice, the last on the final build) | not run on `main` this round (the round 30 report lists 8 known failures then) |
| 3.5.6 | `r30stuckpad.mjs` | lite | the pad checks pass every run; its "the game ran" check (at least 5 frames in the first 4 s after Play) failed 2 of 5 runs here **and reads 3 to 6 frames on `main` too** (`main`: 27, 29, 6; this branch 6, 4, 15, 4). A separate count of the first 4 s, 3 runs each: this branch 6, 21, 18 frames; `main` 22, 3, 4. Start-up noise of software drawing, not this branch **(Needs Discussion)**: a longer window in that test |
| 3.5.7 | `watchdog.test.mjs`, `spread.test.mjs`, `optpack.test.mjs` (node) | | all pass | new |
| 3.5.8 | `r31watchdog.mjs`, `r31optpack.mjs` (browser) | lite, Mini | all pass | new |
| 3.5.9 | `floor30.test.mjs`, `dynres.test.mjs` (the governors the budget sits under) | node | both pass | |

## 4.0 Sizes per edition

| # | Edition | Game file (this branch / `main`) | Optimization pack (honest size) | Cap | What is in it |
|---|---|---|---|---|---|
| 4.1 | Full (.exe, HD map) | the game code grows about 40 KB (no new assets) | **23.77 MB**, 13 files | 395 MB | skyline of 3 cities whose tall buildings come from chunks (Miami, Houston, Los Angeles) + baked light of all 10 cities |
| 4.2 | Light | 17.49 MB / 17.46 MB | **22.51 MB**, 13 files | 23 MB | the same for the Light map (Miami first) |
| 4.3 | Mini | 15.63 MB / 15.60 MB | **7.02 MB**, 7 files | 8 MB | Miami (the island) first, then what fits of the other cities |

The Full pack is far under its 395 MB: there is no more real data of this kind (every city is in). What could fill it with a real gain, each needing its own round **(Needs Discussion)**:
- 4.4 Every chunk's finished content (buildings, trees, props, ~0.7 ms a chunk to generate while driving): a much bigger format, and the game's generator would have to read it;
- 4.5 Pre-drawn far-tree pictures (the impostor atlas made at each start) and the far facade atlas;
- 4.6 Baked ground lighting / ambient occlusion of the terrain and roads (the game has none to bake today).

## 5.0 Open items (Needs Discussion)

| # | Item |
|---|---|
| 5.1 | `assets/packs.js` here is a stand-in; the packs branch's module replaces it on merge. Its test hook (`globalThis.__NH_PACKS`) should stay so `r31optpack.mjs` can measure with and without |
| 5.2 | Pack sizes per edition as proposed by the rules (395 / 23 / 8 MB) are used; Light and Mini carry other cities' data that helps only with the Content pack's city |
| 5.3 | Watchdog: a mission whose next place is never found is ended as failed (Retry / Quit); skipping the step might be friendlier but could break a mission's story |
| 5.4 | Watchdog: a tiny closed room (a 1.2 m stall) where the player walks into the closed door for 3 s counts as boxed in and moves him out |
| 5.5 | The car physics step and the weather simulation are still the largest makers of garbage on Mini (2.1); worth a round of their own |
| 5.6 | One step of readying a parked car's wheel can still take up to 25 ms on this machine (now kept off heavy frames, not made shorter) |
| 5.7 | Numbers are from software drawing; the owner's Chromebook (F9 benchmark) is the real judge of Mini |
