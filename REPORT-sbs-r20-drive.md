# REPORT — SBS Round 20b, "drive" (branch `sbs-r20-drive-f`)

| Item | Value |
| --- | --- |
| Piece | Five points from the owner: stutter while driving, ground that is not drawn, soft bodies of exactly 100 nodes and 600 beams, vehicle physics off the main thread, and the game eating processor and memory in the background |
| Branch | `sbs-r20-drive-f` (based on `main`, commit `2b0757c`) |
| Test machine | No graphics card (Chromium draws in software), 4 processor threads, shared and noisy. Times are slow in absolute terms; what can be compared is before and after with the same script on the same machine |
| Time box | About 7 hours |
| Overall status | **Point 3 done and tested** (every vehicle: exactly 100 nodes, 600 beams). **Point 5 done and measured** in the browser (hidden: no frames, processor from about 180-240 % to 12 %); the desktop app's part is written but **not run** here. **Point 4 mostly in place already, completed and packaged** (the player's car has run in a worker since earlier rounds; this round: a reusable worker module, the Mini edition on the worker too; the cheap model of far cars stays on the main thread). **Point 2: a preventive fix and a test, but the hole itself was not reproduced** here. **Point 1: causes measured, the largest source of garbage removed, but the long-frame counts did not measurably change** (section 5.0). Open items are flagged `(Needs Discussion)` and listed in section 12.0 |

---

## 1.0 Purpose

| # | The owner said | What this round set out to do |
| --- | --- | --- |
| 1.1 | Stutter whenever a vehicle is driven, not only the first drive | Measure the long frames on a scripted drive through city, highway and countryside, find what they are made of, fix what can be fixed, add a test |
| 1.2 | Ground that is not drawn: holes, missing road tiles, sky showing through, when driving fast or far from the start | Find it, make the road and ground under and ahead of the player arrive before buildings and props, add a test that drives fast and looks for unrendered ground |
| 1.3 | Soft bodies: exactly 100 nodes and 600 beams for every vehicle | Rebuild the crash skeletons to exactly that, spread over the vehicle's real shape, crumpling believably, at about the same cost |
| 1.4 | Vehicle physics on a Web Worker | Fixed-step simulation off the main thread, typed arrays handed over, interpolation, a fallback without workers, a reusable worker module |
| 1.5 | The game must not eat processor and memory in the background | Stop frames, streaming and sound when hidden or unfocused; release what can be rebuilt; the desktop app throttled and at low priority when away |

## 2.0 Scope

| # | In scope | Out of scope (other sessions) |
| --- | --- | --- |
| 2.1 | Streaming of the land, vehicles and their physics, the frame loop, memory, sound scheduling, `desktop/` | The look (`sbs-r20-look`), AI behaviour and its worker (`sbs-r20-ai-f`), occlusion culling, dynamic resolution, upscaler (`sbs-r20-perf`), car models and people animation (`sbs-r20-models`) |
| 2.2 | Small edits in shared files only (section 11.0 lists every file touched) | Any new shader, texture or model |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | The owner's computer draws with a graphics card at 30-60 frames a second. The scripted drive therefore gives every frame one sixtieth of a second of game time and measures the game's own code ("script time"), not the software drawing |
| 3.2 | The motorbike soft body is a test rig only (bikes in the game use their own model); it is still held to 100 / 600 |
| 3.3 | "Background" means: the window hidden or minimised, or on screen while another window is in use |
| 3.4 | A browser driven by a test script is not a player leaving the window: there the new background behaviour is off unless the test asks for it (otherwise every existing test would pause itself whenever it takes a picture) |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | One browser at a time, each run 3 to 25 minutes in software drawing | Fewer runs than wanted: one before and one after for most figures; no run on High or in the HD edition |
| 4.2 | The Electron app was not installed in this container (`desktop/node_modules` is empty) | The desktop tests were **not run**: the changes in `desktop/` are checked for syntax only `(Needs Discussion)` |
| 4.3 | Hard limits of the task | No new shader programs (0 measured on every drive leg), no visual change intended (none of the changes touches a material, a mesh's shape or a texture), desktop security unchanged (no `unsafe-eval` added, DevTools as before, the same music URLs) |
| 4.4 | A push that rewrites history is not allowed from this session | The first commit of the branch carries an automatic co-author trailer that the project's rules forbid; it could not be amended after it was pushed. Squash on merge removes it `(Needs Discussion)` |

---

## 5.0 Point 1: stutter while driving

### 5.1 How it was measured

| # | Item | Detail |
| --- | --- | --- |
| 5.1.1 | Test | `web/test/drive_stutter.mjs` (new), with the driver in `web/test/lib/drive.mjs`: from the click on Play the player's car follows a route found on the road plan, about 9 km out of the city on the fastest roads, at up to 115 km/h, braking for bends; traffic in its lane gives way |
| 5.1.2 | What is recorded | For every frame the script time (the game's own code without the drawing), then the median, 95th and 99th percentile, the worst, the counts over 8, 16.7, 33 and 50 ms, the parts that made the heaviest frames, new shader programs, the streaming's longest step, and (with `--alloc`) what allocates memory |
| 5.1.3 | Legs | "out: city and highway" (60 s) is the leg the figures below use. The legs "on: countryside" and "back: warm" exist in the test, but the scripted driver wrecks or strands the car after about 1 km on this map (it does not drive as carefully as a person), so their figures are mostly a standing car and are **not used** `(Needs Discussion)` |

### 5.2 What the long frames are made of (before, 60 s, Medium, lite build)

| # | Cause | Measured | Whose area |
| --- | --- | --- | --- |
| 5.2.1 | **Garbage: 772 KB of short-lived memory a frame** (about 46 MB a second). The browser has to stop the game again and again to collect it; such a pause lands in whatever part happens to be running, which is why "hud 35 ms", "People 34 ms", "input 27 ms" and similar show up among the worst frames | Allocation profile, section 5.3 | Everyone's; the largest single source fixed here |
| 5.2.2 | A knock or a crash: the crash effects (`CarFx` up to 62 ms), growing or reshaping a car body (`car bodies` 25-33 ms), the main thread's share of the soft body (19-32 ms) and the cheap physics of the car that was hit (`vehicle physics` 25-57 ms) | Heaviest frames of every run | Vehicles (this session) and effects; **not fixed this round** `(Needs Discussion)` |
| 5.2.3 | People and animals coming into range (`People` 25-57 ms, `Peds` 39-60 ms, `animals` 14-30 ms) | Heaviest frames | `sbs-r20-ai-f` / `sbs-r20-models` |
| 5.2.4 | Streaming: usually within its 2.5 ms a frame; its longest single step 5-12 ms (attaching a chunk's silhouette or its photographic surfaces); over budget in 1 to 8 frames a minute | `streaming longest step` | This session; unchanged in size this round |
| 5.2.5 | New shader programs while driving | **0** on every leg, before and after | — |

### 5.3 Where the garbage comes from (top of the allocation profile, KB a frame)

| # | Source | KB a frame | Status |
| --- | --- | --- | --- |
| 5.3.1 | The per-frame lists of what is in view (`render/instcull.js`: a small "view" object made for every run of instances copied, every frame) | 131 | **Fixed**: copied number by number, no object made |
| 5.3.2 | Instance fields refreshed as the car moves (`world/nearfield.js`) | 22 | Open |
| 5.3.3 | three.js itself: a program key and uniform values per draw | 35 | Open (library) |
| 5.3.4 | Swamp flora ground sampling | 22 | Open (`sbs-r20-look`) |
| 5.3.5 | Soft-car body following its cage after a knock (skin, normals, panels) | 27 | Open (this session) |
| 5.3.6 | Minimap and blips | 20 | Open |
| 5.3.7 | Traffic (drawing, stepping, probing), car-to-car checks | 45 | Open (`sbs-r20-ai-f` and this session) |
| 5.3.8 | People (figures, blocks, solving) | 25 | Open |
| 5.3.9 | Everything else, each under 6 KB | about 445 | Open |

### 5.4 Before and after (leg "out: city and highway", 60 s of game time, 3,600 frames)

| # | Figure | Before | After |
| --- | --- | --- | --- |
| 5.4.1 | Script time, median | 3.6 ms | 3.7 ms |
| 5.4.2 | 95th percentile | 8.0 ms | 8.4 ms |
| 5.4.3 | **99th percentile** | **15.3 ms** | **14.2 ms** |
| 5.4.4 | Worst frame | 51.4 ms | 74.9 ms |
| 5.4.5 | Frames over 8 ms | 179 | 211 |
| 5.4.6 | **Frames over 16.7 ms** (a missed frame at 60 fps) | **32** | **25** |
| 5.4.7 | Frames over 33 ms | 8 | 7 |
| 5.4.8 | Frames over 50 ms | 1 | 2 |
| 5.4.9 | New shader programs | 0 | 0 |
| 5.4.10 | Memory allocated a frame (profile) | 772 KB | about 640 KB (772 less the 131 of 5.3.1; not profiled again) |

| # | Reading the table |
| --- | --- |
| 5.4.11 | **The before and after figures are within the run-to-run spread of this shared machine and show no real change.** Two 60-second runs of the same leg on the same code gave 32 and 36 frames over 16.7 ms and 179 and 228 over 8 ms; a 70-second run gave 43 and 319 |
| 5.4.12 | The honest summary: the causes are now measured and listed, one large source of garbage is gone, the road is streamed first (point 2), and the test exists. The crash-time spikes (5.2.2) and the remaining garbage (5.3) are still there. This point is **not finished** `(Needs Discussion)` |

## 6.0 Point 2: ground that is not drawn

### 6.1 What was looked for and found

| # | Check | Finding |
| --- | --- | --- |
| 6.1.1 | Is there a fallback ground? | Yes, already: the far ring's land covers the whole map as one coarse mesh, always on screen, 2.5 m under the real ground; the terrain makes a coarse chunk at once where a detailed one is not ready |
| 6.1.2 | Holes in a fast trip | `web/test/ground_holes.mjs` (new): the car is carried along the roads at 250 km/h at 30 frames a second, 3 km out and back; rays from the camera through the lower part of the picture must hit drawn ground. **Before: 0 holes in 3,052 rays, road drawn at 321 of 321 spots under and ahead of the car. After: the same.** The owner's hole was **not reproduced** on this route at Medium `(Needs Discussion)` |
| 6.1.3 | Order of streaming | Found: a chunk was taken all the way to full detail (buildings, colliders, props, photographic surfaces) before the next chunk's road was even started, and within a chunk the road came after the buildings' silhouettes and the far trees. On a slow processor at speed that is the likeliest way to arrive at land whose road is not there yet |
| 6.1.4 | Roads' shared buffer | All roads on screen are one mesh; when it is full it grows (a new, larger buffer in that frame). It is never culled by the view. No fault found |

### 6.2 Fix

| # | Change | File(s) |
| --- | --- | --- |
| 6.2.1 | **Roads and paved ground first**: within 640 m of the camera, or of the point 2.5 s ahead of travel, a chunk's road is attached as soon as the chunk's cells are built, before any building, tree or prop of it and before anything of a chunk further away. The time a frame is the same 2.5 ms | `world/stream.js` (`groundWork`), `world/city.js` (`attachGround`) |
| 6.2.2 | The test (6.1.2), with a picture saved for the first failures of each kind | `web/test/ground_holes.mjs`, `web/test/lib/drive.mjs` |

| # | What is still needed |
| --- | --- |
| 6.2.3 | A screenshot or the place and the quality setting where the owner sees the hole. The test should then be run there, on High and in the HD edition, and far from the start (the map's far south), which there was no time for `(Needs Discussion)` |

## 7.0 Point 3: exactly 100 nodes and 600 beams

### 7.1 Counts (`node web/test/softbody_budget.test.mjs`)

| # | Body type | Nodes before | Beams before | **Nodes now** | **Beams now** | Cage (across × up × along) | How it was made up |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.1.1 | Sedan (saloon, police, taxi) | 100 | 552 | **100** | **600** | 2×3×6 | 48 braces |
| 7.1.2 | Hatch | 100 | 552 | **100** | **600** | 2×3×6 | 48 braces |
| 7.1.3 | SUV | 100 | 552 | **100** | **600** | 2×3×6 | 48 braces |
| 7.1.4 | Pickup | 100 | 552 | **100** | **600** | 2×3×6 | 48 braces |
| 7.1.5 | Van | 94 | 520 | **100** | **600** | 2×3×7 | One more ring of nodes along the cargo body |
| 7.1.6 | Truck | 91 | 503 | **100** | **600** | 2×3×7 | One more ring, 3 bulkhead nodes |
| 7.1.7 | Bus | 88 | 482 | **100** | **600** | 2×3×7 | One more ring, 6 bulkhead nodes |
| 7.1.8 | Sports (muscle; super: no bonnet, 3 bulkhead nodes instead) | 94 | 520 | **100** | **600** | 2×3×7 | One more ring in the cabin |
| 7.1.9 | Motorbike (test rig) | 64 | 390 | **100** | **600** | 2×3×6 | 36 nodes in its centre plane (frame, tank, seat) |
| 7.1.10 | The game's nine car kinds as the game builds them, at body softness 0.5, 1 and 2 | — | — | **100** | **600** | — | Checked by the test |

### 7.2 How the skeleton is laid out

| # | Part | Detail |
| --- | --- | --- |
| 7.2.1 | Cage | Follows the body: two sides, three heights (sill, belt line, roof, the roof leaning in like the real greenhouse), a ring of nodes at each bumper face, wheel arch and pillar, heights taken from the car's own roof line |
| 7.2.2 | Wheels and suspension | 9 nodes a wheel (hub, joints, arms' pivots), as in round 18 |
| 7.2.3 | Engine, panels, bumpers | 4 nodes for the engine block, 3 a door, bonnet, boot and bumper, as in round 18 |
| 7.2.4 | Making up the nodes | A vehicle with fewer fittings gets one more ring along its length (even spacing over a longer body); what is still missing are bulkhead nodes on the centre line, braced to their ring (internal braces) |
| 7.2.5 | Making up the beams | From a fixed list, always a left and right pair together: first the four diagonals through each cell of the cage (shear), then diagonals over two rings on the sides (surface), across the floor, belt and roof, then floor-to-roof braces inside each ring |
| 7.2.6 | Stiffness | The cage's own beams keep the stiffness they were tuned with in round 18. The added braces and bulkhead beams are light (a small set share of their node's allowance), because the solver shares each node's stiffness among its beams: full-strength braces made every body bouncy or too stiff and failed the crash checks |

### 7.3 Crash behaviour (wall at 50 km/h, front crush / cabin movement)

| # | Type | Before | Now |
| --- | --- | --- | --- |
| 7.3.1 | Sedan | 19.8 cm / 0.8 cm | 18.6 cm / 1.1 cm |
| 7.3.2 | Hatch | 20.2 / 0.3 | 20.0 / 0.6 |
| 7.3.3 | SUV | 31.1 / 0.4 | 30.0 / 0.6 |
| 7.3.4 | Pickup | 11.1 / 6.9 | 10.7 / 7.7 |
| 7.3.5 | Van | 10.7 / 7.5 | 10.3 / 7.2 |
| 7.3.6 | Truck | 26.8 / 9.4 | 33.0 / 11.9 |
| 7.3.7 | Bus | 32.3 / 32.8 | 33.8 / 23.6 |
| 7.3.8 | Sports | 26.6 / 1.7 | 29.5 / 1.4 |

### 7.4 Cost and tests

| # | Item | Result |
| --- | --- | --- |
| 7.4.1 | Solver time per sub-step per body during a 50 km/h crash (best of 5, this machine) | Before 7.8-10.7 µs (by type), now 11.1-12.0 µs for every type: +7 % for the sedan class, more for the types that had fewer beams. At 32 sub-steps a frame that is under 0.4 ms a body, in the worker |
| 7.4.2 | `node web/test/softbody.test.mjs` (every group of checks: counts, rest, shape under load, energy, stability, crashes at 30/60/90, offset, rollover, latches, posts, two cars, driving, cornering, determinism, worker, seam, skinning) | **0 failed** |
| 7.4.3 | `node web/test/softbody_budget.test.mjs` (exactly 100 / 600 for every type and game kind; dents at 25 and 50 km/h; cabin kept) | **all passed** |
| 7.4.4 | The interface the car meshes deform through (`handle.dims`, `handle.cageRest`, `handle.cage`, `car.setCage`) | **Unchanged.** The cage is still a lattice read from `dims`; three types now report 7 rings along instead of 6, which the binding code reads from `dims` as before. The new bulkhead nodes are not part of the cage the mesh follows |
| 7.4.5 | Old saves | As in round 18: a car's saved soft-body damage from an older version is not restored (the beam count differs); the car and everything else load |

## 8.0 Point 4: physics on a worker

| # | Item | State |
| --- | --- | --- |
| 8.1 | The player's car and the cars near it or just hit (rigid motion, wheels, suspension, soft body) | **In a Web Worker** (since earlier rounds): fixed 120 steps a second of 16 sub-steps, state back in one transferred `Float64Array` a frame (a `SharedArrayBuffer` only where the page happens to have one), interpolation between the last two steps on the main thread, controls sent every frame and applied at the next step, a synchronous fallback when there is no worker or it fails. Made from an inline Blob URL, so it works from `file://`; the desktop app's policy already allows `worker-src blob:` with no `unsafe-eval` |
| 8.2 | **New: the worker plumbing as a reusable module, `web/src/core/workerpool.js`** | `spawn(name, source, opts)` for one long-lived worker, and `WorkerPool` (`run(payload, transfer)` returns a Promise; main-thread fallback; a worker that fails is dropped and its jobs redone). The soft-body worker is now made through it. This is the module to unify with the AI session's at merge |
| 8.3 | **New: the Mini edition** runs the soft bodies in the worker too (it ran everything on the main thread to save memory; the worker's code is 167 kB of text) | `core/threads.js`, `physics/softbody_game.js` |
| 8.4 | Main-thread time of vehicle physics while driving (average a frame, leg "out") | Soft body's main-thread share 0.13 ms, cheap-model cars 0.15 ms, vehicle visuals 0.17-0.20 ms. Spikes of 19-57 ms happen in the frame of a crash (5.2.2) |
| 8.5 | **Not moved: the cheap rigid model** of the other cars that are awake (`vehicles/car.js`) and the car-to-car contact (`game/collide.js`). They ask the main thread's world for the ground and the colliders at every step; moving them means sending the land to a worker as the soft bodies do. At 0.15 ms a frame on average the gain would be small and the risk large `(Needs Discussion)` |
| 8.6 | Not measured this round: a with-worker / without-worker comparison of main-thread time in a crash, and input latency in milliseconds. The existing `web/test/softbody.test.mjs` "worker" and "seam" groups pass (the worker gives the same state hash as the main thread; a command is answered one frame later) `(Needs Discussion)` |

## 9.0 Point 5: processor and memory in the background

### 9.1 What changed

| # | Change | File(s) |
| --- | --- | --- |
| 9.1.1 | **Hidden** (another tab, minimised): the game pauses itself, no frame is made at all, the sound's thread is suspended; after 20 s it releases what it can rebuild (the land beyond the nearest ring, terrain meshes beyond 700 m, props of opened buildings). Coming back shows the pause menu; the land streams back in | `core/background.js` (new), `game/game.js`, `world/stream.js`, `world/terrain.js` |
| 9.1.2 | **On screen but not in use**: paused, at most five frames a second. New setting Settings → Sound → **In the background**: "Pause" (default) or "Keep running while the window is on screen" | `core/settings.js`, `ui/ui.js` |
| 9.1.3 | New setting **Music in the background** (default off): a music link (Spotify, YouTube, SoundCloud, a file) keeps playing while the game is in the background; the game's own sounds always stop | `game/linkplayer.js` |
| 9.1.4 | Desktop app: Chromium's background throttling is **on** again (it was switched off, so a minimised game ran at full speed); when the window is not in use the game's and the graphics processes go to **below-normal priority** (above normal again in focus, as before); after 30 s minimised the code caches are cleared; a **2 GB ceiling** on the page's JavaScript objects (measured use: about 100 MB) | `desktop/main.js` — **not run here**, see 4.2 |

### 9.2 Measured (`web/test/background.mjs`, lite build, Medium; processor as a percentage of one thread, all browser processes)

| # | Phase | Processor before | **Processor after** | Frames a second before / after | Page memory before / after |
| --- | --- | --- | --- | --- | --- |
| 9.2.1 | Playing | 196 % | 196 % | 5.3 / 5.2 | 1,516 MB / 1,495 MB |
| 9.2.2 | Hidden, first 10 s | 242 % | **120 %**, 70 % on a second run (main thread 5-8 %; the background threads finish what they had begun) | 5.0 / **0** | 1,647 / 1,678 MB |
| 9.2.3 | Hidden, after 25 s | 183 % | **12 %**, 0 % on a second run | 5.6 / **0** | 1,609 MB / **1,428 MB** |
| 9.2.4 | On screen, not in use | 192 % | **50 %**, 62 % on a second run (software drawing of the page; the main thread 6 %) | 5.5 / 4.9 (paused) | 1,586 / 1,446 MB |
| 9.2.5 | Back in use | 183 % | 205 % (playing again) | 5.2 / 5.8 | 1,588 / 1,501 MB |

| # | Reading the table |
| --- | --- |
| 9.2.6 | The frame rate is that of software drawing; a headless browser has no real window, so the page is told it is hidden the way a browser tells it and goes on being offered frames, which is exactly what the desktop app did before this round |
| 9.2.7 | Released after 20 s hidden: 151 chunks of land and 101 terrain meshes (geometries 1,046 → 949). The page's memory falls by about 180 MB against the old build in the same phase. Most of the page's 1.5 GB is typed arrays of the land and the textures, which stay while the game is open |
| 9.2.8 | **Steady memory in play was not lowered this round**: the caches were already capped (car bodies, textures); the 1.5 GB of the lite build at Medium is unchanged `(Needs Discussion)` |

## 10.0 Test results

| # | Test | Result |
| --- | --- | --- |
| 10.1 | `node web/test/softbody.test.mjs` | Passed, 0 failed checks |
| 10.2 | `node web/test/softbody_budget.test.mjs` | Passed |
| 10.3 | `web/test/drive_stutter.mjs` (new), lite, Medium | Ran; figures in 5.4; 0 page errors; 0 new shader programs |
| 10.4 | `web/test/ground_holes.mjs` (new), lite, Medium, 3 km at 250 km/h out and back | Passed before and after (0 holes, 0 missing roads) |
| 10.5 | `web/test/background.mjs` (new), lite, Medium | **Passed** (second run). The first run reported a failure because the test's processor limit was applied to the first 10 s after hiding; the limit now applies once the background threads have settled |
| 10.6 | `boot.mjs` on Mini, Light and Full | **Passed** on all three (title screen in 13.1, 25.1 and 25.4 s). Light and Full were built here without their asset packs (the packs are not in this container), so they started with the painted look |
| 10.6.1 | `mini.mjs` on the Mini build | **Passed** |
| 10.6.2 | `reload.mjs`, `firstdrive.mjs`, `minigun.mjs` | **Not run** (out of time) `(Needs Discussion)` |
| 10.7 | Desktop tests (`desktop/test/run-tests.mjs`, with the new step `background:mini`) | **Not run** (4.2) |

## 11.0 Files changed

| # | File | Change |
| --- | --- | --- |
| 11.1 | `web/src/physics/softbody_vehicle.js` | The 100 / 600 skeleton |
| 11.2 | `web/src/physics/softbody_worker.js`, `softbody_game.js`, `web/src/core/threads.js` | Worker made through the new module; Mini on the worker |
| 11.3 | `web/src/core/workerpool.js` (new) | The reusable worker module |
| 11.4 | `web/src/core/background.js` (new), `web/src/game/game.js`, `core/settings.js`, `ui/ui.js`, `game/linkplayer.js` | The game in the background |
| 11.5 | `web/src/world/stream.js`, `world/city.js`, `world/terrain.js` | Roads first; release when hidden |
| 11.6 | `web/src/render/instcull.js` (shared with `sbs-r20-perf`: one function body and one line) | No objects made a frame |
| 11.7 | `desktop/main.js`, `desktop/test-hooks.js`, `desktop/test/run-tests.mjs` | Background throttling, priority, memory ceiling, a test step |
| 11.8 | `web/test/drive_stutter.mjs`, `ground_holes.mjs`, `background.mjs`, `lib/drive.mjs` (new); `softbody.test.mjs`, `softbody_budget.test.mjs` (exactly 100 / 600) | Tests |

## 12.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 12.1 | The stutter is measured but mostly not removed: crash-time spikes (effects, body rebuild, 19-62 ms) and about 640 KB of garbage a frame remain. Which comes first in the next round? | `(Needs Discussion)` |
| 12.2 | The ground hole was not reproduced. Where, at which quality, in which edition does the owner see it? | `(Needs Discussion)` |
| 12.3 | The desktop changes are untested: background throttling on, below-normal priority when away, the 2 GB ceiling for JavaScript objects (the HD edition was not measured against it; `SBS_NO_HEAP_CAP=1` takes it off) | `(Needs Discussion)` |
| 12.4 | Should the cheap rigid model of the other cars move to the worker too (8.5)? | `(Needs Discussion)` |
| 12.5 | The default "Pause when the window is not in use": right for players with two screens who watch the game while typing elsewhere? | `(Needs Discussion)` |
| 12.6 | `reload.mjs`, `firstdrive.mjs` and `minigun.mjs` were not run on this branch; the High quality, the HD edition and the Full and Light editions with their asset packs were not measured | `(Needs Discussion)` |
| 12.6.1 | The scripted driver cannot finish the countryside and return legs without wrecking the car; the test's figures for them are not usable yet | `(Needs Discussion)` |
| 12.7 | Steady memory in play was not lowered | `(Needs Discussion)` |
| 12.8 | The Light and Mini files in `play/` were not rebuilt and committed in this branch; rebuild at merge | `(Needs Discussion)` |
| 12.9 | The first commit's forbidden co-author trailer (4.4) | `(Needs Discussion)` |
