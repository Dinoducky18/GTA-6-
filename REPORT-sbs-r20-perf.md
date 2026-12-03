# REPORT — SBS Round 20d, Performance (branch `sbs-r20-perf`)

| Item | Value |
| --- | --- |
| Piece | Smoother, more even frame rates in every edition (Full, Light, Mini, HD) and the desktop app |
| The three asks | 1. Stop drawing what is hidden behind buildings and hills (occlusion culling). 2. Automatic picture size that holds the frame rate (dynamic resolution). 3. An on-screen frame-time graph (F3) |
| Branch | `sbs-r20-perf`, made from `main` (commit `2b0757c`) |
| Test machine | No graphics card: Chromium draws in software ("SwiftShader"), 4 processor threads |
| Overall status | Done. All three items are in, each with a Settings entry. Nothing visible is culled at any of the 16 test views (checked pixel by pixel). No new shader is compiled in play. No per-frame allocations. All required tests pass; one older test (`pacing.test.mjs`) fails the same 3 checks with or without this round (section 7.3) |

---

## 1.0 Purpose

| # | Goal | In plain words |
| --- | --- | --- |
| 1.1 | Draw less | Things the player cannot see (behind a building, a house or a hill, or behind the camera) are not sent to the graphics chip |
| 1.2 | Hold the frame rate | When a heavy moment comes, the picture is drawn a little smaller for a while instead of the frame rate dropping; it comes back when there is room |
| 1.3 | See where time goes | A small graph shows every frame's length and what took the time, so a slow moment can be explained |
| 1.4 | No visible change | No popping, no flicker, no size changes that can be seen |

## 2.0 Scope

| # | In scope (this session) | Left to other sessions |
| --- | --- | --- |
| 2.1 | Culling: `world/visibility.js`, `render/instcull.js`, a small hook in `game/humans.js` (people) and `world/terrain.js` (one line) | Render look, props, foliage, sky, weather, fog (`sbs-r20-look`) |
| 2.2 | Picture-size control: new `core/dynres.js`; small hooks in `game/game.js`, `main.js`, `render/pipeline.js` | Streaming, vehicle physics worker, frame-loop stutter, memory, desktop background throttling (`sbs-r20-drive`) |
| 2.3 | Frame floor link: `core/floor.js` (3 lines), `core/autotune.js` (2 hooks) | AI (`sbs-r20-ai`) |
| 2.4 | Debug overlay: new `ui/framegraph.js`; F3 in `core/input.js` | Car models, people animation (`sbs-r20-models`) |
| 2.5 | Settings: two new entries in `core/settings.js` and `ui/ui.js` | — |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Times here are software drawing. They show *relative* cost, not what a real graphics card spends, and vary ±15 % run to run. Draw calls and triangles do not depend on the machine and are exact |
| 3.2 | The HD edition uses Full's code, so it gets everything Full gets (dynamic resolution treats HD like Ultra) |
| 3.3 | The desktop app loads the same edition files, so it gets the same changes with no app change |
| 3.4 | "The player's frame-rate cap" is the game's own target (Settings, Frame rate: Automatic, 60, 45, 30). With "Unlimited" the target is 60 |

## 4.0 Constraints and how they were met

| # | Constraint | How it was met |
| --- | --- | --- |
| 4.1 | No popping | Every "hidden" answer is proven for the worst case: walls and hills are shrunk by a safety margin, objects grown by it, and the answer only holds while the camera stays inside that margin. The people's culling is decided before the frame and checked again when the frame is drawn; if the camera turned or moved too far in between, nobody is left out that frame |
| 4.2 | No new shader programs in play | Nothing new is drawn; culling only removes draw calls. Programs counted before and after every test: equal (148 = 148, 163 = 163) |
| 4.3 | No per-frame allocations | Fixed arrays, allocated once. The graph's text is made twice a second only. Measured: the graph draws in 0.017 ms and under 16 bytes per frame (the 2D canvas's own bookkeeping; no JavaScript objects) |
| 4.4 | Small edits in shared files | `settings.js` +2 lines, `game.js` +8, `main.js` +2, `floor.js` +5, `humans.js` one block |
| 4.5 | One browser at a time; no pkill | All runs were made one after another with `timeout` |

---

## 5.0 What was changed

### 5.1 Occlusion culling (ask 1)

The game already had a basic version (round 9): a small 360° "depth picture" of the nearest big buildings, drawn on the processor, against which every object is tested before drawing. It only worked for tall downtown blocks. This round extends it.

| # | Change | What it does (plain words) | Where it helps |
| --- | --- | --- | --- |
| 5.1.1 | Safety margin follows the speed | The margin was a fixed 4 m. Now it is 2 m on foot and grows to 6 m in a fast car. On foot, smaller buildings count as walls and small objects are tested more tightly; at speed the picture is not redrawn more often than before | Suburbs (houses now hide what is behind them), all city streets on foot |
| 5.1.2 | Smaller buildings count | Buildings from 7 m wide and 5 m high are walls (were 12 m and 12 m) | Suburbs, small towns |
| 5.1.3 | Hills hide things (terrain horizon) | For 256 directions around the player, the ground is walked outwards to 1.2 km and the "skyline" of the hills is kept for 28 distances. Anything wholly below that skyline is not drawn. Built a quarter at a time over 4 frames (about 0.15–0.5 ms a frame while building), skipped on flat ground | Countryside, hills, quarry, Pine Ridge |
| 5.1.4 | People | The people's renderer drew everyone in every pass, even behind the camera. Now the camera's pass draws only people inside a widened view and not hidden by walls or hills; shadows still use everyone (a hidden person's shadow on a visible street stays) | Crowded streets (Full, Light, HD) |
| 5.1.5 | Larger single objects | Single objects 8 m to 400 m across (landmarks, building-kit pieces, bridges) are now tested too (only small ones were) | City, landmarks |
| 5.1.6 | Moving things | Cars and small objects get 1 m extra margin, because their position can be one frame old when tested | Traffic |
| 5.1.7 | Already in place, kept | Instanced batches (trees, lamps, props, buildings), parked and traffic cars | Everywhere |

Approach chosen: CPU occlusion with a coarse depth picture, as asked ("masked occlusion style"), not GPU occlusion queries. Reason: it works the same on every browser, needs no extra shader, and gives answers before the frame (no one-frame-late popping).

### 5.2 Dynamic resolution (ask 2)

| # | Item | Detail |
| --- | --- | --- |
| 5.2.1 | What moves | A factor on the drawn size of the 3D picture (the HUD and text stay sharp). The renderer already draws into part of full-size targets, so a change costs nothing: no memory is re-allocated and the canvas keeps its size (measured: 0 re-allocations) |
| 5.2.2 | When it looks | Every half second |
| 5.2.3 | What it measures | The graphics chip's own time per frame where the browser offers it; otherwise late frames that are not caused by the processor (fewer pixels would not help the processor) |
| 5.2.4 | Down: fast | When the chip is over 93 % of the frame budget, the size drops at once to where the chip should be at 82 % (worked out from the pixel count). A frame-rate drop is answered within half a second to a second |
| 5.2.5 | Up: slow | After 2 s with the chip under 72 %, one 2.5 % notch up, at most one notch per second, and only if the estimate says it still fits |
| 5.2.6 | Never swings | A step up that has to be taken back within 6 s sets a ceiling for a while and doubles the wait (up to 64 s). Between 72 % and 93 % nothing moves. Single long frames (a world chunk built, a garbage collection) are ignored |
| 5.2.7 | Invisible | With temporal upscaling on (Medium and up) the full-size history hides the change. Without it (Low) the final sharpen now follows the size smoothly instead of switching at 100 % |
| 5.2.8 | Limits per quality | Lowest factor: Very low 60 %, Low 62 %, Medium 66 %, High 72 %, Ultra and HD 78 %, Mini 80 % |
| 5.2.9 | Setting | Settings → **Dynamic resolution**: Automatic (default), On, Off. Automatic = on at Very low, Low, Medium and in Mini; at High, Ultra and HD it waits and starts only after the frame rate was missed for 2.5 s |
| 5.2.10 | With the frame floor | While it is on, the frame floor takes no resolution steps of its own and takes other detail away (shadows, effects) only once the picture is at its smallest; it gives detail back only when the picture is full size again; if the size has to drop right after the floor gave something back, the floor takes it back instead. The old "Automatic resolution" rule stands aside while this is on. The extra-sharp "boost" (drawing larger than the screen when there is lots of room) is given up first and only returns at full size |

### 5.3 Frame-time graph (ask 3)

| # | Item | Detail |
| --- | --- | --- |
| 5.3.1 | How to show it | **F3**, or Settings → Game → **Frame-time graph** (the same switch; remembered) |
| 5.3.2 | Bars | Last 240 frames. Green: on time; yellow: a little late; red: late (over the target plus half a screen refresh). Blue line: the target frame time |
| 5.3.3 | Figures | Average FPS, 1 % low, 0.1 % low (over the last 2048 frames), the target, graphics-chip time (where measured), the drawn share of the picture and the dynamic-resolution factor |
| 5.3.4 | Breakdown | Render, physics, AI, streaming, audio, GC/other (ms per frame, half-second average), from the game's existing timing hooks |
| 5.3.5 | Cost | Hidden: nothing (nothing is created until first shown). Shown: about 0.02 ms per frame, no allocations per frame. It places itself under the frame counter |

---

## 6.0 Numbers before and after

### 6.1 Occlusion, Medium quality, 12 fixed views (the fast test build, `--lite`; time frozen)

"No occlusion" = only the view's frustum. "Before" = the round 9 occlusion. "After" = this round. Frame = software frame time (noisy ±15 %).

| # | View | Draws: none / before / after | Triangles: none / before / after | Frame ms: none / before / after | Visible pixels lost |
| --- | --- | --- | --- | --- | --- |
| 6.1.1 | City street, forward | 214 / 206 / 202 | 516k / 361k / 356k | 199 / 168 / 165 | 0 |
| 6.1.2 | City street, back | 139 / 129 / **92** | 492k / 357k / **309k** | 189 / 153 / 164 | 0 |
| 6.1.3 | Over downtown (90 m), forward | 131 / 121 / **97** | 483k / 370k / **334k** | 187 / 162 / 142 | 0 |
| 6.1.4 | Over downtown, back | 125 / 124 / 111 | 476k / 435k / 381k | 208 / 186 / 197 | 0 |
| 6.1.5 | Miami (Ocean Drive), forward | 87 / 85 / 76 | 221k / 200k / 193k | 131 / 128 / 121 | 0 |
| 6.1.6 | Miami, back | 136 / 109 / **82** | 343k / 250k / 241k | 153 / 134 / 129 | 0 |
| 6.1.7 | Suburb, forward | 134 / 134 / **120** | 591k / 591k / **525k** | 171 / 181 / 157 | 0 |
| 6.1.8 | Suburb, back | 74 / 74 / 73 | 455k / 452k / 424k | 139 / 133 / 119 | 0 |
| 6.1.9 | Hills (Sunset Hills), forward | 169 / 169 / **152** | 507k / 507k / **452k** | 198 / 198 / 187 | 0 (5 = control noise) |
| 6.1.10 | Hills, back | 101 / 101 / 100 | 440k / 440k / 415k | 142 / 139 / 148 | 0 |
| 6.1.11 | Countryside (Blackpine), forward | 131 / 131 / 130 | 375k / 375k / 375k | 152 / 154 / 139 | 0 |
| 6.1.12 | Countryside, back | 67 / 67 / 65 | 213k / 213k / 209k | 150 / 153 / 158 | 0 |

### 6.2 Summary by area (before = round 9 occlusion, after = this round)

| # | Area (views) | Draw calls | Triangles | Frame time (software) |
| --- | --- | --- | --- | --- |
| 6.2.1 | City (6) | 774 → 660 (**−15 %**) | 1.97M → 1.81M (−8 %; −28 % against no occlusion) | 930 → 917 ms (−1 %) |
| 6.2.2 | Suburbs (2) | 208 → 193 (−7 %) | 1.04M → 0.95M (−9 %) | 314 → 275 ms (−12 %) |
| 6.2.3 | Countryside and hills (4) | 468 → 447 (−4 %) | 1.54M → 1.45M (−5 %) | 644 → 633 ms (−2 %) |
| 6.2.4 | All 12 views | 1450 → 1300 (**−10 %**) | 4.55M → 4.21M (−7.5 %) | 1888 → 1825 ms (−3 %) |

### 6.3 Full edition, High quality (with the people pack)

| # | View | Draws (no occl. → after) | Triangles | People drawn by the camera (all → after) |
| --- | --- | --- | --- | --- |
| 6.3.1 | City street, forward | 258 → 251 | 606k → 435k | 6 → 2 |
| 6.3.2 | City street, back | 184 → 112 | 632k → 423k | 6 → 1 |
| 6.3.3 | Miami, back | 147 → 92 | 347k → 272k | 3 → 0 |
| 6.3.4 | Suburb (earlier run) | 156 → 143 | 623k → 539k | 18 → 0 |

(Time is frozen in these tests, so few people have spawned; in play the saving on crowded streets is larger.)

### 6.4 The existing graphics probe (`r15gpu.mjs --quality high --only base`, default view)

| # | Build | Draw calls | Triangles | Programs | Frame (software) |
| --- | --- | --- | --- | --- | --- |
| 6.4.1 | Before (main) | 182 | 414k | 154 | 257 ms |
| 6.4.2 | After | **147 (−19 %)** | **370k (−11 %)** | 154 (same) | 267 ms (within noise) |

### 6.5 Dynamic resolution (browser test with a simulated graphics chip)

| # | Situation | Result |
| --- | --- | --- |
| 6.5.1 | Heavy scene (chip 50 ms against a 33 ms budget) | Down within 0.5–1 s to 66 % (Medium's floor); chip 25 ms: fits |
| 6.5.2 | After settling | 0 changes in the next 5 s |
| 6.5.3 | Scene gets light | No change in the first 1.5 s; back to 100 % in 30 s, one 2.5 % notch at a time |
| 6.5.4 | Memory / canvas | 0 re-allocations, canvas size unchanged |
| 6.5.5 | Frame floor | Knew it was on; took no resolution step |
| 6.5.6 | Off | No change under a heavy load |

### 6.6 Cost of the new work per frame (processor)

| # | Part | Cost |
| --- | --- | --- |
| 6.6.1 | Depth picture redraw (walls), when the eye moved 1.5–4.5 m | 0.4–1.8 ms in the browser (as before) |
| 6.6.2 | Terrain horizon, while building (4 frames) | about 0.15 ms a frame in Node, up to about 0.5 ms in the busy test browser; nothing on flat ground |
| 6.6.3 | Dynamic resolution | one ring write a frame; a sort of up to 256 numbers twice a second |
| 6.6.4 | Frame-time graph shown | 0.017 ms a frame |

---

## 7.0 Test results

### 7.1 New tests

| # | Test | What it checks | Result |
| --- | --- | --- | --- |
| 7.1.1 | `web/test/r20occ.mjs` (new) | At fixed views, the same frozen frame drawn without and with occlusion; fails if any visible pixel is lost (beyond the noise of two identical frames); prints draws, triangles, people, frame time | **Passed**: 12 views at Medium (lite build), 4 views at High (Full build) |
| 7.1.2 | `web/test/r20perf.mjs` (new) | Dynamic resolution in the browser (6.5) and the F3 graph: shown, figures fill, 0.017 ms, no allocation, hidden again and then not called | **Passed** (16 checks) |
| 7.1.3 | `web/test/dynres.test.mjs` (new, no browser) | The controller on a simulated machine: fast down, slow up in notches, no swinging at the limit (0 changes in 280 s), hitches ignored, busy processor ignored, no-timer mode, Ultra waits for a missed cap, Off, cap 30, and the link with the frame floor | **Passed** (28 checks) |
| 7.1.4 | `web/test/occlusion.test.mjs` (extended) | Every sphere called hidden is checked with rays from eyes anywhere in the margin: 2 new wall trials (2 m among small houses, 6 m) and 4 terrain trials on a hilly height map, plus "ground hidden / chunk not drawn / eye under ground hide nothing" | **Passed**: about 4.7 million rays, none visible |

### 7.2 Required existing tests

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 7.2.1 | `boot.mjs` | Full | Passed (title in 25.7 s) |
| 7.2.2 | `boot.mjs` | Light | Passed (27.9 s) |
| 7.2.3 | `boot.mjs` | Mini | Passed (11.4 s) |
| 7.2.4 | `mini.mjs` | Mini | Passed (all checks, no page errors) |
| 7.2.5 | `reload.mjs` | lite | Passed (2 rounds × 3 reloads) |
| 7.2.6 | `r15gpu.mjs --only base` | lite, before and after | Ran (6.4); same programs |
| 7.2.7 | `floor30.test.mjs`, `gputime.test.mjs`, `boost.test.mjs`, `device.test.mjs` | — | Passed |

### 7.3 A failure that is not from this round

| # | Test | Result | Note |
| --- | --- | --- | --- |
| 7.3.1 | `pacing.test.mjs` | 3 checks fail ("60 by hand: quality goes down until 60 holds", "settings remember", "goes back up a level at a time") | Fails identically on the unchanged code from `main` (checked by setting this round's changes aside and running it). (Needs Discussion) |

---

## 8.0 Honest expectations

| # | Point |
| --- | --- |
| 8.1 | Occlusion saves most in the dense city looking along streets and in Miami (up to 29 % fewer draw calls in a view than the round 9 occlusion, 34 % fewer than none), less in open country (the hills must be between you and what is behind). It costs processor time instead, kept small |
| 8.2 | Dynamic resolution helps when the graphics chip is the limit (the usual case on laptops). It cannot help when the processor is the limit; the frame floor still handles that |
| 8.3 | On browsers without a graphics timer (some Safari, some Firefox), dynamic resolution works from late frames only: it is more cautious going back up |
| 8.4 | Frame times here are software drawing; real graphics-card timings could not be taken in this container |

## 9.0 Open questions

| # | Question |
| --- | --- |
| 9.1 | High quality: dynamic resolution waits for a missed frame rate (like Ultra). The ask said "on at Low–Medium, off at Ultra"; High was not named. Should High be on from the start? (Needs Discussion) |
| 9.2 | There are now two related settings: the older "Automatic resolution" and the new "Dynamic resolution" (the new one replaces the old rule while it is on). Merge them into one in a later round? (Needs Discussion) |
| 9.3 | The desktop app was not run here (its test needs the Electron download and a virtual screen). It loads the same edition files, so it has the changes. A run on Windows is advised. (Needs Discussion) |
| 9.4 | The Mini and lite builds have no people pack: their simple block people are one batch of up to 3600 and are not culled per person. Worth doing for Mini? (Needs Discussion) |
| 9.5 | `pacing.test.mjs` fails 3 checks on `main` already (7.3.1); the owner of the frame pacing may want to look. (Needs Discussion) |
| 9.6 | The HD edition could not be built here (its asset pack is not in this container); it uses Full's code paths, all tested. (Needs Discussion) |

## 10.0 Files

| # | File | Change |
| --- | --- | --- |
| 10.1 | `web/src/world/visibility.js` | Margin by speed, smaller walls, terrain horizon (built in slices), `hiddenFrom()` |
| 10.2 | `web/src/render/instcull.js` | Larger single meshes, 1 m margin for moving things, camera-only counts and `camTest()` for the people |
| 10.3 | `web/src/game/humans.js` | People seen by the camera written first; `camApply()` |
| 10.4 | `web/src/world/pbr/post.js` | Connects the people's renderer to the culler (one line) |
| 10.5 | `web/src/world/terrain.js` | Exposes the height map's layout (one line) |
| 10.6 | `web/src/core/dynres.js` (new) | Dynamic resolution and its link to the game |
| 10.7 | `web/src/ui/framegraph.js` (new) | The frame-time graph |
| 10.8 | `web/src/core/floor.js`, `core/autotune.js`, `core/hitchcause.js` | Frame floor link (skips resolution steps, waits for dynamic resolution) |
| 10.9 | `web/src/game/game.js`, `main.js`, `render/pipeline.js` | Hooks: the controller each frame, its factor on the drawn size, the smooth sharpen |
| 10.10 | `web/src/core/settings.js`, `ui/ui.js`, `core/input.js`, `web/README.md` | Two settings, F3 |
| 10.11 | `web/test/r20occ.mjs`, `r20perf.mjs`, `dynres.test.mjs` (new), `occlusion.test.mjs` | Tests |
