# REPORT — SBS Round 15, Polish (branch `sbs-r15-polish`)

| Item | Value |
| --- | --- |
| Piece | Optimise every edition (Full, Light, Mini): smoother play, fewer stutters, cheaper pictures, a better option for weak laptops |
| Branch | `sbs-r15-polish` (based on `main`, commit `6dfcffc`) |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader", 1–10 frames a second), 4 processor threads, 15 GB memory |
| Time box | About 5 hours |
| Overall status | Done in part. Ten measured improvements delivered, plus the owner's six smoothness additions (5.5); all twelve required tests pass. The biggest single win is the end of the 50–85 ms frames when a blast, fire or bullet hits a parked or traffic car. Several items on the owner's list were already in the game (6.0). The biggest remaining cost on the Mini laptop is the graphics chip drawing the buildings (7.2) |

---

## 1.0 Purpose

| # | Goal set by the owner | In plain words |
| --- | --- | --- |
| 1.1 | Better look | Nicer picture where it costs (almost) nothing |
| 1.2 | Higher frame rate | Less work per picture ("frame") for the processor and for the graphics chip |
| 1.3 | Less lag, fewer stutters | No single frame that takes much longer than the others (a "long frame" or "hitch" is felt as a jolt) |
| 1.4 | Every edition | Full, Light and Mini |
| 1.5 | Keep every earlier decision | Minigun 50,000 rounds a minute with .50 BMG; 150 rockets and grenades; all Mini cuts; old saves load |

## 2.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 2.1 | Weather ground grid (wet roads, puddles, snow) scheduling | New game features |
| 2.2 | Lighting cost on the Mini edition | Rewriting the world's building system (already merged per material, section 6.0) |
| 2.3 | Stutters from crashes, explosions, bullets and fires hitting cars, the radio, far objects | Real-device testing (no graphics card here) |
| 2.4 | A cheaper upscaling choice for Light and Full | Changing default settings of Light and Full |
| 2.5 | Mini traffic smoothness | Memory work (round 12 and the Mini round covered it) |
| 2.6 | Measurement tools for this and later rounds (`web/test/r15probe.mjs`, `r15gpu.mjs`, `r15spikes.mjs`) | Committing built game files (`web/dist`) or the asset cache |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Frame rates measured here mean nothing on their own (software drawing). What can be compared: the game's own processor time per part of a frame (milliseconds, "ms"), long frames and what caused them, garbage (memory thrown away per frame, which later costs a "garbage collection" pause), draw calls, triangles and shader programs |
| 3.2 | With software drawing, the time a frame takes on the Mini edition is mostly the time the drawing itself takes, pixel by pixel. That makes it a rough stand-in for the cost on a weak graphics chip such as the owner's Intel UHD 605. For Light and Full at Medium and above, the same measurement was too noisy to use (single objects seemed to "cost" 50–90 ms) and is not quoted |
| 3.3 | The owner's "21 ms of draw for only ~70 draw calls" on the UHD 605 is read as the processor **waiting for the graphics chip** (the browser blocks when the chip falls behind), not as processor work. Here, the same 58 draw calls take 2.6 ms of processor time on Mini. So the cure is less work per pixel, not fewer draw calls `(Needs Discussion)`: a Performance report from the laptop after this round would confirm it |
| 3.4 | "Schedule the weather ground grid by game time" was asked for "e.g. the whole grid once every 0.04 game hours". The code already ran the weather ten times a second, not every frame; at 0.04 game hours the grid would have been worked through **more** often than before on the full map. 0.15 game hours (4.5 real seconds with the default 12-minute day) was chosen: half the work, spread evenly `(Needs Discussion)` if a faster response of puddles to rain is wanted |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card | Graphics cost could only be estimated (3.2) |
| 4.2 | One browser at a time, slow software drawing | Each test or measurement run takes 2–15 minutes; the twelve required tests take about an hour together |
| 4.3 | Shared, noisy machine | Differences under about 0.3 ms a frame are noise |
| 4.4 | Owner's decisions to keep | Checked by the tests in section 8.0 |

## 5.0 What changed

### 5.1 Stutters (priority A)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.1.1 | **Weather ground grid by game time.** Before, every weather step (ten a second) worked through 1/24 of the ground grid at once, whatever the time that had passed: about 7,000 weather samples a second on the full map, in lumps. Now the grid is owed rows by the game time that passed (the whole grid once every 0.15 game hours) and the game works off one or two rows every frame; each row integrates the time since it was last brought up to date, so puddles and snow come out the same | `world/weather/sim.js`, `world/weather/weather.js` | About half the samples (≈3,300 a second), no lumps. The weather's own unit test passes unchanged |
| 5.1.2 | **At most one crash fold a frame.** A blast or a pile-up crashed several cars in the same physics step, and each "fold" (the bent metal) is a pass over every corner point of the car, its panels and glass. The first fold of a frame, and any fold of the player's car, happens at once; the others wait and run one per following frame | `vehicles/crumple.js` (`crumpleSoon`, `pumpCrumples`), `vehicles/car.js`, `game/game.js` | Worst "vehicle physics" frame: rockets 22 → 17 ms, four-star police 39 → 20 ms (7.3). One crash still costs its own fold |
| 5.1.3 | **No car body grown in the frame of a blast, a fire or a bullet.** When a blast, a fire or a bullet hit a parked or traffic car, that car became a full "physics" car, and if its detailed body was not ready it was built there and then. A parked car's body is often not ready: the store of ready bodies is limited and is used up by the traffic while the player stands still. Now the body is asked for from the background thread at once and the car is taken over when it arrives, normally a few frames later: a blasted car blows up a moment later, a scorched car catches fire a moment later, and a bullet hits the car as metal (sparks, a hole) until the next bullet takes it over | `game/ordnance.js` (`later`, `pumpWrecks`), `game/weapons.js`, `crime/fire.js` | Rocket on a parked car: **26–84 ms → 2–24 ms** for the blast's frame, and every car still blows up (6 of 6, within 1.5 s). Ten bullets into a parked car: worst hit **48–71 ms → 6–19 ms** (7.3). This is the most likely cause of the owner's "long frames from weapons (minigun)" |
| 5.1.4 | **Radio.** The radio built the same echo ("impulse response") again for every station and every band, and made the background loops for other cars' radios one straight after another, each in one 25–30 ms piece. Now the echo is made once and shared, and each loop is laid out eight steps at a time, at quiet moments of the processor | `audio/dsp.js` (`sharedImpulse`), `audio/radio.js`, `audio/songs.js` | Radio pieces in the profile of the first minutes: 27–31 ms → 16–24 ms (the station's band set-up is the rest) |
| 5.1.5 | **Taking a car.** When the player stands next to a parked or traffic car (the "F: take this car" hint), its full body is now asked for at once, so that breaking into it a moment later does not build the body in that frame | `game/game.js` | Prevents the same 50–85 ms frame when stealing a car |
| 5.1.6 | **Far objects.** Every 12 frames the game hides landmarks, markers and parked rentals beyond the draw distance. Each pass went over every part of every object that was already hidden. Now an object already hidden is re-checked one pass in eight | `world/farcull.js` | Up to 10 ms passes in the profile become rare |

### 5.2 Graphics cost (priorities B and C)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.2.1 | **Cheaper lighting in Mini.** Most of the Mini picture (buildings, roads, terrain, cars, props) still used the full "physically based" lighting even with simple materials elsewhere. On Mini only, the shiny highlight now uses a simpler formula of the same width (Blinn-Phong instead of GGX), and the environment's reflection is read once instead of two or three times | `render/pbr.glsl.js` | Software-drawn Mini frame 82 → 71 ms at street level (7.2). The look is the same to the eye (section 7.5); glass and wet roads reflect the sky's average light instead of a sharp mirror image |
| 5.2.2 | **"Sharp, edge-adaptive (cheapest)" upscaling in every edition.** Mini's one-pass upscaler (draws a smaller picture, enlarges it with smooth edges and a gentle sharpen, no ghosting in motion) is now a choice under Settings → Upscaling in Light and Full too | `core/settings.js`, `ui/ui.js`, `world/pbr/post.js` | Draws at most 67 % of the screen (as Balanced) with no multisampling, so it is the cheapest choice at every level. For weak laptops at Low and Medium. Default settings are unchanged |
| 5.2.3 | **Lights that give nothing are not shaded (every edition).** The game keeps a fixed set of lights so that no shader is ever rebuilt in play: four street-lamp lights, the police light bar, the player's two headlights and two shadow helpers. By day, and away from a lamp at night, most give nothing, yet each still ran the whole lighting calculation for every lit pixel: seven times over by day. Now the calculation runs only where the light reaches the pixel with some colour | `render/pbr.glsl.js` | Mini at 1920 × 1080: 620 → 578 ms (−7 %) on its own. Night scenes look the same (7.5) |
| 5.2.4 | **Mini: texture filtering at most 2× (was 4–8×).** Each extra filtering tap at a grazing angle costs memory bandwidth a UHD 6xx chip does not have | `main.js` | About −3 % here; ground textures a little softer far away |
| 5.2.5 | Car bodies in a background thread for Light and Full | — | **Already in place** since round 12 (only Mini had been switched off and was switched back on in the Mini round). No change needed |

### 5.3 Smoothness (priority E)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.3.1 | **Mini traffic every frame.** To save processor time, Mini moved traffic and people every second frame: at its 30 frames a second, cars moved only 15 times a second and juddered. Traffic now moves every frame; people (who walk slowly) stay at every second frame | `game/game.js` | Smoother cars on Mini, for about 0.16 ms a frame more on this machine (7.1.3) |

### 5.4 Tools added (kept for later rounds)

| # | Tool | What it does |
| --- | --- | --- |
| 5.4.1 | `web/test/r15probe.mjs` | One fixed drive: processor time by part, garbage per frame, collections, scene size, draw calls |
| 5.4.2 | `web/test/r15gpu.mjs` | From a fixed view: frame time with each kind of object hidden in turn, and each picture pass off (where the drawing cost is) |
| 5.4.3 | `web/test/r15spikes.mjs` | On foot, minigun, rockets, grenades, four-star police: the heaviest frames of each phase and their causes |

### 5.5 Owner's additions during the round (smoothness)

| # | Asked for | What was done | File(s) | Editions |
| --- | --- | --- | --- | --- |
| 5.5.1 | Dynamic resolution in heavy moments, restored smoothly | **Already in the game** (Automatic resolution: one step down after a slow 3-second spell, one small step up only after a long good spell, a ceiling when a rise does not hold) and works with every upscaler. **Added:** a heavy moment is answered after about one second (checked every half second; median under 55 % of the frame-rate goal) instead of at the end of the 3-second window. The way back up is unchanged, so the picture does not flicker between sizes | `game/game.js` | All (Mini keeps its fixed resolution, as decided) |
| 5.5.2 | Load ahead of the car | The camera's speed and direction (smoothed over about a second) give a point 2.5 seconds ahead, at most 260 m. Chunks near it are built first and to full detail as if the camera were already there, and kept while the point stays near. The far silhouette's reach is unchanged (its shared buffers are sized for it) | `world/stream.js` | Full, Light |
| 5.5.3 | Decode sounds and textures at loading, not on first use | **Mostly already in the game:** every texture and shader is uploaded behind the loading screen (one hidden frame with everything shown); all twelve room and street reverbs and the engine sounds are made during loading. **Added this round:** the car bodies a blast, fire, bullet or the player may need are asked for ahead (5.1.3, 5.1.5); the radio's background loops are made at quiet moments (5.1.4) | `render/pipeline.js`, `audio/spaces.js`, see 5.1 | All |
| 5.5.4 | Light motion blur, off at Low, on/off in Settings | **New:** Settings → Motion blur: By quality (Medium and up) / On / Off. Blur from the camera's own movement, half a frame's shutter: where each pixel's point was last frame (from the depth), four more taps towards it, never longer than 3.5 % of the screen. Not on what is within a few metres (the car the camera follows), none on a camera cut. No new shader programs (a switch inside the composite pass) | `render/grade.js`, `world/pbr/post.js`, `core/settings.js`, `ui/ui.js` | Full, Light (never in Mini) |
| 5.5.5 | Smoother camera, frame-rate independent, no lag when aiming | The car camera already eased exponentially by time. **Changed:** the two roll easings that were per frame (aircraft, bonnet view) are now by time; the swing behind a turning car is a little gentler (5 → 4 a second); the pull-back with speed now eases in and out instead of jumping (a crash or a boost moved the camera at once). Aiming on foot is unchanged: direct, no added lag | `game/camera.js` | All |
| 5.5.6 | "Smoothness first" preset | **New** button in Settings → Picture: 30 frames a second (paced on whole screen refreshes), Automatic resolution on, Sharp upscaling. Marked as chosen by hand, so the automatic tuner keeps them | `ui/ui.js` | All |
| 5.5.7 | Confirm motion interpolation | **In the game:** physics runs at 120 steps a second and cars are drawn between the last two steps (`syncVisual(alpha)`); the player, people and camera move by the real frame time every frame, so they need none. On Mini the traffic now moves every frame (5.3.1) | `game/game.js` | All |
| 5.5.8 | Confirm the 30/60/unlimited frame cap with even pacing | **In the game:** Settings → Frame rate: Automatic, 60, 45, 30, Unlimited, paced on whole screen refreshes (every frame on screen for the same time; 45 on a 60 Hz screen is the one uneven case and the settings say so) | `render/pacing.js` | All |

## 6.0 Items on the owner's list that were already in the game

| # | Item asked for | What is there now | Where |
| --- | --- | --- | --- |
| 6.1 | Spread chunk building over frames | Yes: 2.5 ms a frame budget, nearest and in-view first | `world/stream.js` |
| 6.2 | Warm up every shader at load (Full/Light too) | Yes, every edition: one hidden frame with every pass and every object shown, and empty instanced kinds drawn once | `render/pipeline.js` `warmUp`, `game/game.js` `warmShaders` |
| 6.3 | Merge static geometry per material; instancing for repeated props | Yes: buildings, roofs, props, signs, trees are instanced "fields" per kind across chunks (2,200 objects in the whole scene at High) | `world/city.js`, `world/nearfield.js` |
| 6.4 | Frustum and distance culling | Yes: per-instance culling per pass, and a software occlusion test against the nearest walls | `render/instcull.js`, `world/visibility.js` |
| 6.5 | Dither-fade level-of-detail changes | Yes, for cars (complementary dither masks) | `vehicles/carinst.js` |
| 6.6 | Far shadow cascades refreshed less often | Yes: cascades refreshed every 1, 2 and 4 frames | `render/csm.js`, `PASSES.shadowEvery` |
| 6.7 | Better anti-aliasing at High+ | Yes: multisampling ×2 plus temporal anti-aliasing / upscaling at Medium and above, edge smoothing at Low | `render/taa.js`, `render/grade.js` |
| 6.8 | Tone mapping, colour grade | Yes: ACES tone mapping, time-of-day and weather grade, dither against banding | `render/grade.js` |
| 6.9 | Ambient occlusion | Yes: screen-space at High+, baked occlusion on buildings at every level | `render/ssao.js`, `world/bakelight.js` |
| 6.10 | Interpolated car positions between physics steps | Yes (120 steps a second, drawn between them) | `game/game.js`, `vehicle.syncVisual` |
| 6.11 | Frame cap 30 / 60 / unlimited, steady pacing | Yes: Automatic, 60, 45, 30, Unlimited, paced on whole screen refreshes | `render/pacing.js`, Settings → Frame rate |
| 6.12 | Minigun stutter | Not reproduced: rapid fire is already batched (round 15 Mini work), no part over 12 ms while firing (7.3) | `game/weapons.js` |

## 7.0 Before / after measurements

### 7.1 Processor time per frame, nothing drawn (25 s of the self-driving car)

| # | Edition (level) | Before: script ms a frame (sum of parts) | After | Before: garbage KB a frame / collections | After | Reading |
| --- | --- | --- | --- | --- | --- | --- |
| 7.1.1 | lite, the test build (High) | 2.73 | 2.85 | 508 / 5 in 1,490 frames | 446 / 7 in 1,466 frames | Same within noise (4.3) |
| 7.1.2 | Light (Low) | 1.97 | 1.86 | 362 / 1 in 1,494 frames | 332 / 5 in 1,486 frames | Same within noise |
| 7.1.3 | Mini (its forced Very low) | 0.86 | 1.02 | 178 / 0 in 751 frames | 199 / 1 in 751 frames | +0.16 ms: the traffic now moves every frame (5.3.1), as expected |

| # | Reading the table |
| --- | --- |
| 7.1.4 | The game's ordinary per-frame work was already small (1–3 ms on this machine, several times that on a laptop processor). This round did not try to shave the average; it went after the **long frames** (7.3) and the **drawing** (7.2), which is where the owner's stutters and low frame rate come from |
| 7.1.5 | Garbage collections are rare (one every 5–25 seconds) and short, so they were not a priority. The biggest garbage makers are the lite/Mini block figures' maths (three.js vectors, about 70 KB a frame); recorded for a later round |

### 7.2 Mini drawing cost (software-drawn frame time from a fixed view; a stand-in for the graphics chip)

| # | View and size | Before (ms a frame) | After (ms a frame) | Change |
| --- | --- | --- | --- | --- |
| 7.2.1 | Street level, 640 × 360 (first check, after 5.2.1 only) | 82 | 71 | −13 % |
| 7.2.2 | Above Downtown, 640 × 360 (two runs each) | 133 / 135 | 120 / 122 | −10 % |
| 7.2.3 | Above Downtown, 1920 × 1080, Mini's own 50 % resolution (two runs each) | 624 / 616 | 556 / 564 | −10 % |

| # | Where the Mini picture's cost is now (1920 × 1080; frame shorter by, when that kind is hidden) | ms of 567 |
| --- | --- | --- |
| 7.2.4 | Buildings (one instanced mesh with the façade shader) | 225 |
| 7.2.5 | Terrain | 123 |
| 7.2.6 | Sky, water and other custom shaders | 61 |
| 7.2.7 | Roads | 48 |
| 7.2.8 | Far ring, signs, trees, the rest | under 30 each |

| # | Reading the table |
| --- | --- |
| 7.2.9 | Three changes add up to the 10 %: cheaper lighting (5.2.1), lights that give nothing no longer shaded (5.2.3), at most 2× texture filtering (5.2.4) |
| 7.2.10 | On a real graphics chip the share saved by 5.2.3 should be larger than here: by day it removes seven full lighting calculations from every lit pixel, and a branch on a value that is the same for the whole picture is nearly free on a graphics chip |
| 7.2.11 | The building façade is now the single biggest cost on Mini. Its own shader (windows, glass, lit rooms) was not simplified this round `(Needs Discussion)`: a Mini-only plain façade would save most of the 40 %, but the buildings would look flatter |

### 7.3 Long frames of the noisy moments (lite build, Low, nothing drawn; `r15spikes.mjs`)

| # | Phase (`r15spikes.mjs`) | Before: parts over 12 ms in one frame (worst) | After (final build) |
| --- | --- | --- | --- |
| 7.3.1 | On foot | none | none |
| 7.3.2 | Minigun held 5 s (no cars hit) | none | none |
| 7.3.3 | Three rockets | vehicle physics ×2 (22 ms), Ordnance ×1 (60 ms), police 13, jobs 14 | vehicle physics ×1 (17 ms), car bodies 13, Ordnance ×1 (49 ms) |
| 7.3.4 | Three grenades | none | none |
| 7.3.5 | Four stars of police arriving | vehicle physics ×3 (**39 ms**) | vehicle physics ×2 (**20 ms**) |

| # | Direct tests of what used to stall (`r15probe`-style scripts, lite, nothing drawn) | Before | After |
| --- | --- | --- | --- |
| 7.3.6 | A rocket on each of six parked cars: the blast's frame | 26 – 84 ms (all six built their body in that frame) | 2 – 24 ms; all six still blow up, within 1.5 s |
| 7.3.7 | Ten bullets into each of six parked cars: the worst single hit | 48 – 71 ms (four of six) | 6 – 19 ms |
| 7.3.8 | An explosion's sound on its own | 1 – 2 ms (one 22 ms outlier, not reproduced) | unchanged |

| # | Reading the tables |
| --- | --- |
| 7.3.9 | Which cars a rocket hits differs from run to run, so the rocket phase is noisy; the direct tests 7.3.6 and 7.3.7 are the fair comparison |
| 7.3.10 | What remains of a rocket's frame (34 ms of "blast" in 7.3.3) is the destruction itself where it hits people and cars at once (knock-downs, dents, the first fold). It was not taken further this round `(Needs Discussion)` |

### 7.4 Garbage

| # | Garbage source (lite, High) | KB a frame |
| --- | --- | --- |
| 7.4.1 | Block figures' drawing (`Figure.blocks`, lite and Mini only) | 44 |
| 7.4.2 | Figures' skeleton (`Figure.solve`) | 33 |
| 7.4.3 | Weather ground grid | 36 → about 20 (5.1.1) |
| 7.4.4 | Everything else, each | under 15 |

### 7.5 Look (same fixed view, before and after)

| # | View | Result |
| --- | --- | --- |
| 7.5.1 | Light, High, above Downtown at 14:30 | Before and after look the same |
| 7.5.2 | Light, High, street level at 22:00 (street lamps on) | Before and after look the same: lamps that are on still light the street |
| 7.5.3 | Mini, above Downtown at 13:00 | The same to the eye; glass shows the sky's average light instead of a sharp reflection |
| 7.5.4 | Screenshots | Kept out of the repository (they are in the session's scratch folder), as asked |

## 8.0 Tests

| # | Test | Edition | Run 1 (after the first changes) | Run 2 (final code) | Run 3 (final code + last small changes) |
| --- | --- | --- | --- | --- | --- |
| 8.1 | `boot.mjs` (title screen reached) | Full (109 MB) | exit 0 (38 s) | exit 0 (37 s) | exit 0 (33 s) |
| 8.2 | `boot.mjs` | Light (25.7 MB) | exit 0 (33 s) | exit 0 (29 s) | exit 0 (31 s) |
| 8.3 | `boot.mjs` | Mini (14.0 MB) | exit 0 (10 s) | exit 0 (11 s) | exit 0 (11 s) |
| 8.4 | `minigun.mjs` (50,000 rpm at 5 and 50 fps) | lite | exit 0: 50,005 rpm at 5.0 and at 50.0 fps | exit 0 | exit 0 |
| 8.5 | `reload.mjs` (save and continue, twice) | lite | exit 0 | exit 0 | exit 0 |
| 8.6 | `heists.mjs` | lite | exit 0 | exit 0 | — |
| 8.7 | `stores.mjs` | lite | exit 0 | exit 0 | exit 0 |
| 8.8 | `crew_skills.mjs` | lite | exit 0 | exit 0 | — |
| 8.9 | `map.mjs` | lite | exit 0 | exit 0 | — |
| 8.10 | `achievements.mjs` | lite | exit 0 | exit 0 | — |
| 8.11 | `mini.mjs` | Mini | exit 0 | exit 0 | exit 0 |
| 8.12 | `reload.mjs` | Mini | exit 0 | exit 0 | — |
| 8.13 | `weather.test.mjs` (plain node, the weather simulation) | — | 0 failures | — | — |
| 8.14 | `stores.mjs` on Mini | Mini | not run: fails by design (brand clothes shops do not fit in the 1 km map) | | |

| 8.15 | **Run 4, after the owner's additions (5.5): all twelve tests above again** | Full, Light, Mini, lite | boot Full/Light/Mini exit 0 (37 / 34 / 12 s); minigun, reload, heists, stores, crew_skills, map, achievements on lite exit 0; mini and reload on Mini exit 0 | | |

Old saves: `reload.mjs` passes on lite and Mini; nothing in the save format changed this round (the new setting `motionBlur` takes its default when an old save lacks it).

## 9.0 Honest expectations

| # | Edition | What to expect on a real machine |
| --- | --- | --- |
| 9.1 | Mini (UHD 605, 4 GB) | Somewhat more frames a second from the cheaper lighting and the unshaded lights (the picture was the bottleneck: about 10 % less drawing work here, likely more on the real chip, 7.2.10), noticeably smoother cars, and fewer jolts in crashes and explosions. It will **not** reach a steady 60; a steady 30 is the realistic aim. The owner's 15–23 fps should move up, by an amount only the laptop can tell |
| 9.2 | Light | Fewer jolts in explosions, crashes and pile-ups, and in the first minutes (radio). The new "Sharp" upscaling is the choice to try on a weak laptop at Low/Medium |
| 9.3 | Full | As Light. The frame rate on a good graphics card is decided by the picture passes, which were already tuned; no large gain is expected there |

## 10.0 Open questions

| # | Question | (Needs Discussion) |
| --- | --- | --- |
| 10.1 | Please send a Performance report (pause menu) from the UHD 605 laptop after this round: it will show whether "draw" is still ~21 ms (graphics chip bound, 3.3) | (Needs Discussion) |
| 10.2 | Weather ground grid every 0.15 game hours (3.4): fine, or should puddles follow rain faster? | (Needs Discussion) |
| 10.3 | Should Very low in Light/Full use the cheaper Mini lighting too? It needs a restart of the game to switch (the shaders are built at start), so it was not done | (Needs Discussion) |
| 10.4 | Should "Sharp" upscaling become the default at Low in Light/Full? | (Needs Discussion) |
| 10.5 | The "charvoice" and "activities" long frames in the owner's report were not reproduced here (both are cheap on this machine). A Performance report with them in the long-frame list would say which part | (Needs Discussion) |
| 10.6 | A car whose body was not ready now blows up or catches fire a few frames after the blast, and the first bullet into it hits it as metal (5.1.3). Acceptable, or should the hit car always react in the same frame, at the cost of the long frame? | (Needs Discussion) |
| 10.7 | A Mini-only plain building façade would save most of the remaining 40 % of Mini's drawing (7.2.11), with flatter-looking buildings. Wanted? | (Needs Discussion) |
| 10.8 | Motion blur is on by default at Medium and above in Full and Light (5.5.4). Keep it on by default, or off until chosen? It was checked for correctness only, not for comfort on a real screen | (Needs Discussion) |
| 10.9 | Loading ahead of travel builds full detail up to 260 m ahead at speed (5.5.2): a little more memory while driving fast. Watch the Performance report's memory line on the owner's laptop | (Needs Discussion) |
