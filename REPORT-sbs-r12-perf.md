# REPORT — SBS Round 12, Performance (branch `sbs-r12-perf`)

| Item | Value |
| --- | --- |
| Piece | Performance: background threads, automatic best settings, memory, the 150 km/h wobble |
| Branch | `sbs-r12-perf` (based on `sbs-int-r10`) |
| Test machine | No graphics card (software renderer "SwiftShader"), 4 processor threads, 15 GB memory, shared with other work |
| Overall status | Partly done. Delivered: Recommended button, no-Ultra ceiling, worker switch and report, glass fix, ground-grid fix and stability control. Small gains only: memory (−22 to −156 MB) and main-thread time. No new system moved to a worker. Still open: the muscle car and van at 150 km/h |

---

## 1.0 Purpose

| # | Goal set by the owner | In plain words |
| --- | --- | --- |
| 1.1 | Higher frame rate and a smooth game | Less work on the browser's main thread in each picture ("frame") |
| 1.2 | Background threads | Move heavy calculations to helpers that run beside the game (Web Workers), with a safe fallback |
| 1.3 | Automatic best settings | Pick the right quality on first start, adjust gently in play, add a **Recommended** button, never Ultra on weak machines, respect what the player set by hand |
| 1.4 | Memory | The full build used 5–7 GB at High and was killed for lack of memory: bring the peak down |
| 1.5 | Stability at top speed | Cars wobble or flip at 150 km/h when frames are long |

## 2.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 2.1 | Tuner (`core/autotune.js`, `core/device.js`), settings "This device" row | Lighting, police, crew AI, controller (other sessions) |
| 2.2 | Worker registry and switch (`core/threads.js`), existing workers | Rewriting the game's systems for workers this round (see 6.0) |
| 2.3 | Soft-body physics stepping and ground (`physics/*`) | The ordinary (non-soft) car model |
| 2.4 | Texture memory after upload (`assets/textures.js`, `assets/models.js`) | Graphics-chip memory budgets per level (unchanged) |
| 2.5 | New test `web/test/perf_threads.mjs`; small switches in `cars_ground.mjs` | Frame rates on real graphics cards (no card here) |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Frame rates measured here mean nothing (software drawing). Script time per frame (ms), memory (MB) and draw counts are what can be compared. |
| 3.2 | The machine was shared with other jobs: differences under about 0.5 ms a frame are noise. |
| 3.3 | "Gentle, smoothing off" (the owner's choice) means: the in-play tuner stays on **Gentle** (only what is proven to help, never below 70 % of the picture), and the tuner never adds a temporal smoothing/upscaling pass by itself. `(Needs Discussion)`: please confirm that "smoothing" was not meant as some other setting. |
| 3.4 | Memory is measured as the resident memory of every browser process together (Linux `/proc`), at 1280 × 720. On this machine the "graphics memory" is ordinary memory, so this is close to the worst case. |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card | Only processor time and memory could be measured |
| 4.2 | One browser at a time; slow software rendering | Each full test round takes 1–2 hours; few repeats were possible |
| 4.3 | Four other sessions edit shared files in parallel | Changes to `game.js` and `README.md` are two small commented blocks only |
| 4.4 | The 150 km/h test is noisy here | Long frames (up to ~1 s) come and go at random, so the same build gives different results from run to run (see 5.4) |

## 5.0 What changed

### 5.1 Background threads (Web Workers)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.1.1 | One list of all background threads and one switch to turn them off (`window.__NH_NOWORKERS`, for tests) | `core/threads.js` (new); hooked into the traffic, car-body and soft-body workers | `game.threads.report()` shows which helper runs where; the fallback (same code on the main thread) can be tested on purpose |
| 5.1.2 | Audit of main-thread time per system on five fixed scenes | `web/test/perf_threads.mjs` (new) | See 6.1. The heavy parts (traffic decisions, car bodies, soft-body physics) were already in workers; with them the crash scene's slowest 5 % of frames take 5.4 ms against 42.1 ms without |
| 5.1.3 | Glass: shards and cracked panes looked up their car in the whole vehicle list and recomputed its position for every piece, every frame | `game/glass.js` | Now once per car per frame: glass went from ~0.26 ms a frame to under 0.09 ms in the crash and shoot-out scenes |
| 5.1.4 | No new system moved to a worker this round | — | `(Needs Discussion)`: what is left on the main thread is small (People 0.2–0.6 ms, vehicle physics 0.5–0.7 ms in a crash) and tied to the world (collisions, ground height). The best next candidate is the GPS route search (pathfinding), which is pure calculation; about one more day of work |

### 5.2 Automatic best settings

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.2.1 | A **ceiling**: a measurement can raise the quality tier, but never above what the device is allowed. **Ultra** only with a strong graphics chip (named tier 4–5), 8+ processor threads and 8 GB+ memory, not a phone | `core/device.js` (`tierCeiling`), `core/autotune.js` | Before, a weak machine that measured fast for 2.5 s could be lifted two tiers (an Iris Xe laptop to Ultra). Now it stops at High. 7 new unit checks |
| 5.2.2 | **Recommended** button in Settings → This device | `core/autotune.js` | Applies the recommended settings at once from the measurement already made (no new measurement; "Detect my device" still re-measures). Clears the "changed by hand" marks for those settings only, sets the frame floor back to Gentle |
| 5.2.3 | First-start benchmark behind the title screen, gentle adjustment in play, respect for hand-made changes | (already present; checked) | Unchanged behaviour, now tested by `perf_threads.mjs tune`: a quality set by hand survives a new detection |

### 5.3 Memory

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.3.1 | The decoded pictures of the props' textures (image or canvas) are closed once they are on the graphics card | `assets/textures.js` (`releaseOnUpload`), `assets/models.js` | Small saving (see 6.2) |
| 5.3.2 | Unused normal and roughness maps at Low are closed at once instead of left for the garbage collector | `assets/models.js` | Lower peak during loading |
| 5.3.3 | Pixel data of small data textures (cut-out sheets, detail masks) dropped after upload | `assets/textures.js` | Small saving |
| 5.3.4 | Where the memory really goes was measured (6.2.2) | — | Shows what to do next (7.0) |

### 5.4 The 150 km/h wobble

| # | Finding | Fix | File(s) |
| --- | --- | --- | --- |
| 5.4.1 | The "flat" runway really has 10–20 cm bumps. The soft-body solver sees the ground as a 24 × 24 grid of heights round the car. At 150 km/h the grid points are ~1.9 m apart, and each new grid (several a second) sampled the bumps at **different points**, so the ground under the wheels jumped by up to 10 cm every ~0.3 s | The grid is now put on points fixed in the world, so one grid and the next sample the same spots | `physics/softbody.js` (`alignPatch`), `physics/softbody_worker.js` |
| 5.4.2 | With long frames a new grid arrived after the car had driven off the old one | The grid is asked for further ahead the longer the recent frames are | `physics/softbody_worker.js` |
| 5.4.3 | Even with short frames the car's yaw (turning) was not damped enough at speed: it swayed, slid and lost speed | **Stability control** above 90 km/h (full from 126 km/h): a small turning force keeps the car's turning rate to what the steering asks. Capped at a fifth of the tyres' grip; off in the air, on its side, or with the handbrake. Below 90 km/h nothing changes | `physics/softbody_vehicle.js` (`_stability`) |
| 5.4.4 | The physics step itself was already fixed (120 ticks a second, 16 sub-steps each, at most 24 ticks per frame) | No change needed | — |

## 6.0 Before / after measurements

### 6.1 Main-thread script time per frame (lite build, Low, nothing drawn, 10 s a scene)

| # | Scene | Before: mean / slowest 5 % (ms) | After: mean / slowest 5 % (ms) | After, workers switched off (ms) | Heaviest parts after |
| --- | --- | --- | --- | --- | --- |
| 6.1.1 | Downtown, driving | 2.66 / 4.8 | 3.17 / 5.9 | 4.34 / 7.1 | People 0.53, HUD 0.35, sound 0.34 |
| 6.1.2 | Miami (Brickell), driving | 2.13 / 4.4 | 2.35 / 4.6 | 4.45 / 8.2 | People 0.43, Traffic 0.29 |
| 6.1.3 | The Keys (Overseas Highway) | 2.43 / 4.2 | 2.10 / 3.1 | 1.86 / 2.8 | car bodies 0.40, Traffic 0.20 |
| 6.1.4 | A crash (6 cars thrown together) | 4.13 / 7.2 | 3.45 / 5.4 | 7.98 / **42.1** | vehicle physics 0.50, People 0.50, CarFx 0.46 |
| 6.1.5 | Shoot-out (4 stars, on foot downtown) | 4.82 / 7.7 | 3.86 / 6.3 | 3.92 / 6.5 | vehicle physics 0.69, People 0.58 |

| # | Reading the table |
| --- | --- |
| 6.1.6 | The crash and shoot-out scenes are 0.7–1.0 ms lighter, mostly the glass fix (5.1.3). The Downtown and Miami differences are within the noise of this shared machine (3.2) |
| 6.1.7 | The workers matter most in a crash: without them, traffic decisions (2.4 ms) and soft bodies (2.3 ms) come back to the main thread and the slowest frames reach 42 ms |
| 6.1.8 | At Low the whole game logic is 2–4 ms of a 16.7 ms frame (60 fps). On a real machine the drawing, not the game logic, decides the frame rate |

### 6.2 Peak memory (full build, 87 MB file, 1280 × 720, load + 10 s of driving)

| # | Level | Before: peak (MB) | After: peak (MB) | Change | JS memory before → after (MB) | Graphics memory ledger (MB) |
| --- | --- | --- | --- | --- | --- | --- |
| 6.2.1a | Low | 3,381 | 3,225 | −156 (−4.6 %) | 874 → 815 | 427 |
| 6.2.1b | High | 4,547 | 4,525 | −22 (−0.5 %) | 1,072 → 1,075 | 1,013 |
| 6.2.1c | Ultra | 5,846 | 5,742 | −104 (−1.8 %) | 1,233 → 1,235 | 1,481 |

| # | 6.2.2 Where the memory goes (Low, at the title screen) | MB |
| --- | --- | --- |
| 6.2.2a | Browser and software renderer's own (the rest of the 3.0 GB) | ~1,800 |
| 6.2.2b | JavaScript memory, of which: | ~730 |
| 6.2.2c | — ordinary objects (roads, colliders, buildings' data) | ~90 |
| 6.2.2d | — geometry of what is in the scene (kept also on the processor side) | ~125 |
| 6.2.2e | — other binary buffers outside the scene (car bodies kept ready, people pack, world caches) | ~500 |
| 6.2.2f | Graphics memory ledger (textures, buffers, render targets) | 427 |

The peak here (3.2–5.7 GB) is below the 5–7 GB seen before at High, but it is the same order. The changes made this round touch only a small part of it; 7.0 lists what would.

### 6.3 The 150 km/h test (`cars_ground straight`, muscle car, Low, soft bodies on)

| # | Run | Speed held (km/h): keys released / after one tap | Average body roll (deg): released / tap | Largest roll (deg): released / tap |
| --- | --- | --- | --- | --- |
| 6.3.1 | Before, run 1 | 84.7 / 24.5 (could not keep speed) | −2.10 / −1.98 | −13.4 / −6.1 |
| 6.3.2 | Before, run 2 (with a trace) | 143.5 / 135.1 | 3.07 / 0.58 | 22.1 / −10.6 |
| 6.3.3 | After the ground fix only | 68.5 / 101.3 | 0.42 / −1.24 | −6.7 / −9.0 |
| 6.3.4 | After ground fix + stability control | **148.1 / 147.2** | **−0.03** / −1.91 | −4.6 / −11.5 |

| # | Reading the table |
| --- | --- |
| 6.3.5 | With keys released the car now holds 148 km/h with no average roll, even through a 982 ms frame (the trace showed roll staying between −1 and +1 deg) |
| 6.3.6 | "After a tap" still fails the 0.5 deg limit: the tap leaves the car pointing slightly off the runway's line, it reaches the runway's edge (23 m to the side) within the 10 s and runs onto rough ground. That is the test's layout, not the wobble. `(Needs Discussion)`: a longer runway or a tap that is steered back would make this case meaningful |
| 6.3.7 | The test is noisy here: the same build gives different results, and one crash carries into the next runs (a wrecked car is no longer soft). A comparison of two models at 100 and 150 km/h, base build against this branch, gave mixed rows on both sides (details in 8.0). `(Needs Discussion)`: confirm on the owner's machine, where frames are steady |

## 7.0 Tests

| # | Test | Result | Notes |
| --- | --- | --- | --- |
| 7.1 | `device.test.mjs` (with 7 new ceiling checks) | Passed | 110 renderer strings and all tier rules |
| 7.2 | `softbody.test.mjs` (physics, plain node) | Passed (0 failed checks, 27 s) | Run after the physics changes |
| 7.3 | `perf_threads.mjs tune same` (new) | Passed (2 min) | Recommended, ceiling, hand-made settings kept; game the same with and without workers |
| 7.4 | `perf_threads.mjs cpu`, `mem` (new) | Ran (numbers in 6.1, 6.2) | |
| 7.5 | `reload` | Passed (5 min) | Two save-and-continue rounds |
| 7.6 | `heists` | Passed: 8 of 8 checks | |
| 7.7 | `crew4` | **Failed: 2 of 11** | The browser page was killed for lack of memory during the "quiet" heist, and every later check failed with it. **The unchanged base build fails the same way** (same crash, re-run for comparison), so this is the test machine's memory limit, not this branch. `(Needs Discussion)`: re-run on a machine with more memory |
| 7.8 | `stores` | Passed: all checks | No new shader programs |
| 7.9 | `keys` | Passed: all checks | |
| 7.10 | `miami --quality low --shots 0` | Passed (16 min) | |
| 7.11 | `upscale` | **Partly**: Low and High passed; Ultra was killed for lack of memory and the run hit the 30-minute limit | Ultra on the software renderer is known to need over 8 GB (README, round 8); the lite-build changes add no memory. `(Needs Discussion)`: the Ultra comparison on the base build was not finished in time |
| 7.12 | `cars_ground straight` (all six models) | **Failed** (as on the base build) | 50 km/h: all 12 cases pass. 100 km/h: 9 of 12 pass. 150 km/h: saloon, hatch, SUV and pickup keep their average roll under 0.5 deg (hatch, SUV and pickup hold 130–148 km/h; the saloon's keys-released case stopped at 1.3 km/h, though its roll stayed small); **the muscle car and the van still lose control at 150** (average roll 1.7–1.8 deg). The full six-model run of the base build could not finish in the time limit, so there is no row-by-row comparison |
| 7.13 | Full build boots and plays | Passed | 87 MB file loads in 35 s, plays at Low; peak 3.4 GB |

## 8.0 Open questions and next steps

| # | Item | Why it matters | Flag |
| --- | --- | --- | --- |
| 8.1 | What "smoothing off" meant (3.3) | To be sure the tuner does what the owner chose | `(Needs Discussion)` |
| 8.2 | Move the GPS route search to a worker next; then the people's walking (needs a copy of the ground and collision data in the worker) | The last work worth moving; each 0.3–0.6 ms | `(Needs Discussion)` |
| 8.3 | Memory, the big items: (a) drop the processor-side copy of static geometry once on the graphics card (~125 MB at Low); (b) a memory budget for the car bodies kept ready, by quality level (part of ~500 MB); (c) load the 85 surface texture sets as they are needed instead of all at start | The cuts made this round are small (−22 to −156 MB). These three are where the hundreds of MB are | `(Needs Discussion)`: each risks short pauses when something comes back; to be agreed |
| 8.4 | The 150 km/h "after a tap" case and the noise of the test (6.3.6, 6.3.7) | A fair pass/fail needs a longer straight and steady frames | `(Needs Discussion)` |
| 8.5 | Stability control changes the feel above 90 km/h (cars stay straighter, slides are caught a little) | A gameplay choice | `(Needs Discussion)`: keep, soften, or make it a setting |
| 8.7 | The muscle car and the van still lose control at 150 km/h in the six-model run (7.12) | The fixes helped the other four models; these two need tuning of their own (suspension or tyre grip at the rear) | `(Needs Discussion)` |
| 8.6 | A texture released after upload cannot be uploaded again (only after a lost graphics context, which the game does not handle anyway) | Low risk, noted for completeness | — |

A model comparison at 100 and 150 km/h (muscle and saloon, same order, base build vs this branch):

| Model, km/h, steering | Base: held km/h, avg roll | This branch: held km/h, avg roll |
| --- | --- | --- |
| muscle 100 released | 98.9, −0.23 | 98.9, −0.06 |
| muscle 100 tap | 98.0, 0.03 | 47.1, 0.77 |
| muscle 150 released | 0.3, −4.37 (wrecked) | 26.5, 0.62 (after the run before) |
| muscle 150 tap | 147.4, −0.06 | 46.9, −1.54 |
| saloon 100 released | 98.0, −0.04 | 97.9, 0.02 |
| saloon 100 tap | 98.2, −0.02 | 98.2, 0.05 |
| saloon 150 released | 145.6, −0.11 | 145.1, −0.14 |
| saloon 150 tap | 144.9, −0.49 (largest −13.0) | 143.8, −0.29 (largest −4.7) |

---

## 9.0 Follow-up: two editions and sharper main surfaces (owner's decisions)

### 9.1 What changed

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 9.1.1 | New **Light edition** for weaker computers: `node web/build.mjs --light` writes `SBS-SandboxSimulator-Light.html` | `web/build.mjs` | Built from the existing "small" asset profile (textures at half size or less, lighter models, all as WebP) and without the 13.9 MB people pack (the game's own figures are used). The build output names the file. The `--lite` build (no assets) stays as the build the tests use |
| 9.1.2 | The game knows which edition it is (`window.__NH_EDITION`: full, light or lite) | `web/build.mjs` | Used by the tuner note below |
| 9.1.3 | On a weak machine the full edition suggests the Light file, on the title screen and in Settings → This device: "This computer may run the Light edition better: SBS-SandboxSimulator-Light.html …" | `core/autotune.js` (`lightNote`) | Weak = the tier chosen (or its ceiling) is 1 or less, or the browser reports 4 GB of memory or less. The Light and lite files never show it. Checked by `perf_threads.mjs tune` |
| 9.1.4 | **Sharper main surfaces**, full edition only: roads, pavements, the main red brick, old asphalt, cobbles, grass and the three tinted facade sets (plaster, concrete, painted brick) are stored as UASTC instead of ETC1S | `web/tools/assets.config.mjs` (`full.uastc`), `web/tools/fetch_assets.mjs` | Less blocky up close where the graphics card takes BC7 or ASTC (most desktop cards). The other 76 sets stay ETC1S; the Light edition is not affected |

### 9.2 Sizes and peak memory of the two editions (1280 × 720, load + 10 s of driving; machine with no graphics card)

| # | Edition | File size | Peak at Low (MB) | Peak at High (MB) | Peak at Ultra (MB) | JS memory at High (MB) | Graphics ledger at High (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 9.2.1 | Full, before this round | 87.2 MB | 3,381 | 4,547 | 5,846 | 1,072 | 1,013 |
| 9.2.2 | Full, with UASTC (now) | **108.8 MB** | 3,287 | 4,530 | 5,659 | 1,073 | 1,014 |
| 9.2.3 | **Light** (new) | **25.3 MB** | 3,248 | **4,002** | **4,266** | 702 | 674 |
| 9.2.4 | (lite, the tests' build, no assets) | 17.7 MB | 3,223 | — | — | — | — |

| # | Reading the table |
| --- | --- |
| 9.2.5 | Light against full: −523 MB at High (−12 %) and −1,393 MB at Ultra (−25 %); it loads in 50–54 s against 55–65 s here |
| 9.2.6 | At Low both editions peak at ~3.2–3.3 GB, the same as the build with no assets at all (9.2.4). At Low the textures are already small; what remains is the game itself (world, cars, people) and the browser with its software renderer. So the Light edition does not lower memory at Low. `(Needs Discussion)`: lowering Low further needs the items in 8.3, not a lighter file |
| 9.2.7 | The full edition grew to 108.8 MB, slightly over the "about 100 MB" heading. `(Needs Discussion)`: if 100 MB is a hard limit, keeping UASTC only for the three 2048-pixel sets (asphalt, pavement, red brick: +11.5 MB of files) and returning the other six to ETC1S saves about 6 MB in the page (about 98 MB in all is not reached by that alone, about 103 MB); the people pack (13.9 MB) is the largest single item |

### 9.3 What UASTC added

| # | Item | Before (ETC1S) | After (UASTC) | Added |
| --- | --- | --- | --- | --- |
| 9.3.1 | The 9 sets' colour files | 3.2 MB | 19.4 MB | +16.2 MB (asphalt 0.70 → 4.50, pavement 0.74 → 4.81, red brick 0.73 → 4.34; old asphalt, cobbles, grass, painted brick about 0.2 → 1.0–1.3 each; plaster 0.05 → 0.45, concrete 0.16 → 0.60) |
| 9.3.2 | The full HTML file | 87.2 MB | 108.8 MB | +21.6 MB (the files are stored as text inside the page, a third larger) |
| 9.3.3 | Graphics memory (ledger) | 1,013 MB at High | 1,014 MB at High | none: both are transcoded to the same format on the card |
| 9.3.4 | Peak memory | 4,525 MB at High | 4,530 MB at High | none measurable (Low +62 MB, Ultra −83 MB: within the noise) |
| 9.3.5 | The look | — | — | Not judged here: this machine's software renderer has no BC7/ASTC, so it cannot show the gain. `(Needs Discussion)`: check up close on the owner's machine (a road and a plastered wall at 1–2 m) |

### 9.4 Tests of the follow-up

| # | Test | Full edition | Light edition |
| --- | --- | --- | --- |
| 9.4.1 | Boot and play (`perf_threads mem` at Low, High, Ultra) | Passed | Passed |
| 9.4.2 | `reload` (save, reload, continue, twice) | Passed | Passed |
| 9.4.3 | `stores` | Passed: all checks | Passed: all checks |
| 9.4.4 | `perf_threads tune` (Recommended, ceiling, the Light note) | Passed; the note is shown | Passed; no note |
