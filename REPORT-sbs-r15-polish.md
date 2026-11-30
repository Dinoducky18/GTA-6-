# REPORT — SBS Round 15, Polish (branch `sbs-r15-polish`)

| Item | Value |
| --- | --- |
| Piece | Optimise every edition (Full, Light, Mini): smoother play, fewer stutters, cheaper pictures, a better option for weak laptops |
| Branch | `sbs-r15-polish` (based on `main`, commit `6dfcffc`) |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader", 1–10 frames a second), 4 processor threads, 15 GB memory |
| Time box | About 5 hours |
| Overall status | Done in part. Six measured improvements delivered and all twelve required tests pass. Several items on the owner's list turned out to be in the game already (section 6.0). The biggest remaining cost on the owner's Mini laptop is the graphics chip itself (section 9.0) |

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
| 2.3 | Stutters from crashes, explosions, the radio | Real-device testing (no graphics card here) |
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
| 5.1.2 | **At most one crash fold a frame.** A blast or a pile-up crashed several cars in the same physics step, and each "fold" (the bent metal) is a pass over every corner point of the car, its panels and glass. The first fold of a frame, and any fold of the player's car, happens at once; the others wait and run one per following frame | `vehicles/crumple.js` (`crumpleSoon`, `pumpCrumples`), `vehicles/car.js`, `game/game.js` | Worst "vehicle physics" frame: rockets 31 → ⟨R1⟩ ms, four-star police 32 → ⟨R2⟩ ms (section 7.3) |
| 5.1.3 | **Explosions no longer grow car bodies in the frame.** A blast turned nearby traffic into physics cars; when that car's detailed body had not been prepared yet, it was built there and then (a 147 ms frame in the profile). Now such a car is left as traffic this time and its body is asked for at once (the same rule the collision code already used) | `game/ordnance.js` | The 147 ms frame cannot happen from a blast. Cars within 120 m of the camera have their bodies ready anyway, so in practice nearly every car still blows up |
| 5.1.4 | **Radio.** The radio built the same echo ("impulse response") again for every station and every band, and made the background loops for other cars' radios one straight after another. Now the echo is made once and shared, and the loops are made one at a time when the processor has a quiet moment | `audio/dsp.js` (`sharedImpulse`), `audio/radio.js`, `audio/songs.js` | 20–60 ms bursts in the first minutes of play are gone from the profile |

### 5.2 Graphics cost (priorities B and C)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.2.1 | **Cheaper lighting in Mini.** Most of the Mini picture (buildings, roads, terrain, cars, props) still used the full "physically based" lighting even with simple materials elsewhere. On Mini only, the shiny highlight now uses a simpler formula of the same width (Blinn-Phong instead of GGX), and the environment's reflection is read once instead of two or three times | `render/pbr.glsl.js` | Software-drawn Mini frame ⟨G1⟩ (section 7.2). The look is the same to the eye (section 7.5); glass and wet roads reflect the sky's average light instead of a sharp mirror image |
| 5.2.2 | **"Sharp, edge-adaptive (cheapest)" upscaling in every edition.** Mini's one-pass upscaler (draws a smaller picture, enlarges it with smooth edges and a gentle sharpen, no ghosting in motion) is now a choice under Settings → Upscaling in Light and Full too | `core/settings.js`, `ui/ui.js` | For weak laptops at Low and Medium. Default settings are unchanged |
| 5.2.3 | Car bodies in a background thread for Light and Full | — | **Already in place** since round 12 (only Mini had been switched off and was switched back on in the Mini round). No change needed |

### 5.3 Smoothness (priority E)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.3.1 | **Mini traffic every frame.** To save processor time, Mini moved traffic and people every second frame: at its 30 frames a second, cars moved only 15 times a second and juddered. Traffic now moves every frame; people (who walk slowly) stay at every second frame | `game/game.js` | Smoother cars on Mini, for about ⟨T1⟩ ms a frame more on this machine |

### 5.4 Tools added (kept for later rounds)

| # | Tool | What it does |
| --- | --- | --- |
| 5.4.1 | `web/test/r15probe.mjs` | One fixed drive: processor time by part, garbage per frame, collections, scene size, draw calls |
| 5.4.2 | `web/test/r15gpu.mjs` | From a fixed view: frame time with each kind of object hidden in turn, and each picture pass off (where the drawing cost is) |
| 5.4.3 | `web/test/r15spikes.mjs` | On foot, minigun, rockets, grenades, four-star police: the heaviest frames of each phase and their causes |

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

⟨TABLE71⟩

### 7.2 Mini drawing cost (software-drawn frame time from a fixed view; a stand-in for the graphics chip)

⟨TABLE72⟩

### 7.3 Long frames of the noisy moments (lite build, Low, nothing drawn; `r15spikes.mjs`)

⟨TABLE73⟩

### 7.4 Garbage

⟨TABLE74⟩

### 7.5 Look (same fixed view, before and after)

⟨TABLE75⟩

## 8.0 Tests

⟨TABLE8⟩

## 9.0 Honest expectations

| # | Edition | What to expect on a real machine |
| --- | --- | --- |
| 9.1 | Mini (UHD 605, 4 GB) | Somewhat more frames a second from the cheaper lighting (the picture was the bottleneck: ⟨G2⟩ less drawing work here), noticeably smoother cars, and fewer jolts in crashes and explosions. It will **not** reach a steady 60; a steady 30 is the realistic aim. The owner's 15–23 fps should move up, by an amount only the laptop can tell |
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
| 10.6 | A traffic car within a blast whose body is not ready no longer explodes that moment (5.1.3). Acceptable? | (Needs Discussion) |
