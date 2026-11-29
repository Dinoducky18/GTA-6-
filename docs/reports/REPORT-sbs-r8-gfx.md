# REPORT: sbs-r8-gfx — the frame floor, and the picture at High and Ultra

Branch `sbs-r8-gfx`, made from `sbs-int-r7`. Files changed: `web/src/core/floor.js` (rewritten), `web/src/core/hitchcause.js` (new), `web/src/core/autotune.js`, `web/src/core/settings.js`, `web/src/game/game.js`, `web/src/ai/traffic.js` (a diagnostic note only), `web/src/assets/textures.js`, `web/src/assets/models.js`, `web/src/render/grade.js`, `web/src/world/sky.js`, tests `web/test/floor30.test.mjs`, `web/test/floorgame.mjs`, `web/test/ultralook.mjs` (new), and `web/README.md`. No building geometry and no map code was touched.

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | Why the owner's picture looked bad | The frame floor had taken all 18 of its steps (shadows off, picture at 40 % of the window, short draw distance, plain walls, no post effects, simple car body). Late frames were main-thread hitches; the graphics chip was idle (9.1 ms). The floor could not tell the two apart and never gave anything back. Reproduced here: the "owner" pictures below |
| 1.2 | Frame floor fixed | It now reads the graphics chip's measured time, keeps two ladders (graphics chip / main thread), treats single late frames as hitches (logged with their cause, never a reason to lower the picture), gives a step back if it did not help, and returns chip steps within seconds when the chip has room |
| 1.3 | Player's choice | Settings: **Frame floor** Off / Gentle (default) / Strict (the old behaviour) and **Floor target** 30 / 60. The frame counter shows which steps were taken on which side and the most common hitch cause |
| 1.4 | Never under 70 % at High and Ultra | Unless the chip's own time is over 85 % of the frame (applies to the floor and to automatic resolution) |
| 1.5 | Picture at High and Ultra | Ultra now draws at the window's full size (was 85 %); High at 90 % (was 75 %) with MSAA 2x and alpha-to-coverage on leaves and fences; texture filtering at the chip's maximum (up to 16x); a 4096 near shadow map at Ultra; more ambient-occlusion samples; a little more draw distance; lighter clear-day haze; a warmer, more saturated day grade |
| 1.6 | Low and Very low | Unchanged (budget test numbers identical within noise) |

## 2.0 The frame floor

### 2.1 What it does now (Gentle, the default)

| Situation | What the floor does |
| --- | --- |
| Late frames, chip time under 60 % of the frame | Only main-thread steps (particles, soft body on the player's car only, hair, fewer people and cars, half streaming budget, rain, interiors, half-rate simulations). Never resolution, shadows or post effects |
| Late frames, chip time over 85 % of the frame | Chip steps (85 % picture, post effects, trees, 70 % picture, draw distance, shadows; under 70 % only now) |
| Both slow | The larger side first, the other once it has nothing left |
| A few late frames among good ones (hitches) | Nothing is taken. Each one is logged with its cause: "world chunk built", "car physics", "traffic (…)", "shader compiled", "autosave", or "outside the game's code (garbage collection, browser or driver)" |
| A step that did not make frames better | Given back after 3.5 s, not tried again for 3 minutes; the floor tries the other side |
| Chip has room again | One chip step back 4 s after the last late frame, if the chip's time after it is estimated to fit 70 % of the frame. A failure within 8 s undoes it and that step waits 15, 30, 60 … s |
| No chip timer in the browser | Careful fallback: chip steps only down to 70 % at High and Ultra; the old 60 s wait before a step comes back |
| Off | Nothing is ever taken; the slow tuner does not lower the quality level either |
| Strict | Exactly the floor of rounds 5 to 7 (19 steps now: its last step was split into "half rate" and "picture 40 %") |

The player's car keeps its detailed (soft) body in Gentle: "no soft bodies" is not on the Gentle ladder. Old saves load: a saved level of the old ladder is not restored in Gentle (it is what made the picture poor) and is restored in Strict; damaged values load as nothing (tested).

### 2.2 Simulated machine (`floor30.test.mjs`), key results

| Case | Strict (old floor) | Gentle (new) | Check |
| --- | --- | --- | --- |
| The owner's case: chip idle, main-thread hitch about every 0.9 s | all 19 steps, picture 40 % | **0 steps, picture 100 %**, 131 hitches logged as "world chunk built" | pass |
| Chip-bound machine | — | 6 chip steps, 0 main-thread steps, picture 70 % | pass |
| Main-thread-bound machine | — | 9 main-thread steps, 0 chip steps, picture 100 % | pass |
| Chip gets room back | — | all 7 chip steps back within 35 s (first after 2.4 s) | pass |
| A step that cannot help | — | given back (no help), picture 100 % | pass |
| Off on a slow machine | — | 0 steps | pass |
| Target 60 on a mid machine | — | 6 steps (target 30: 2), 1 % low 60 | pass |
| No chip timer, any speed at High | — | never under 70 % | pass |
| Devices 0.25x to 1.5x the owner's laptop | 1 % low 30 | 1 % low 30 without the model's hitches (raw 20 where hitches remain) | pass |

The last row is the honest trade-off: Gentle holds the frame's own work at 30 and does **not** hide hitches by lowering the picture, so where hitches remain the raw 1 % low can be lower than Strict's. Hitches are now logged with their cause to be cut at the source (section 4.0). (Needs Discussion: whether the owner prefers this, or Strict, as the default.)

### 2.3 In the game (`floorgame.mjs`, software rendering, fake chip time)

| Check | Result |
| --- | --- |
| Every strict level applied and removed, no shader compiled, player's settings untouched | pass (step cost 1.9 to 9.5 ms in its frame) |
| Tuner on, slow software drawing: picture lowered, told once | pass (3 steps after 89 to 100 s) |
| Fake chip idle (4 ms): resolution never lowered, no chip step | pass |
| Fake chip busy (it follows the picture size, as a chip would): resolution lowered | pass in the final run (85 %, post effects and trees taken within 14 s); failed in two earlier runs, which found the bug in 6.4 |
| Frame floor Off gives everything back | pass |

## 3.0 The picture at High and Ultra

### 3.1 Changes (Low and Very low unchanged)

| Item | High before → after | Ultra before → after |
| --- | --- | --- |
| Scene drawn at (share of window; pixel cap) | 75 %; 1.25 Mpx → 90 %; 1.8 Mpx | 85 %; 1.6 Mpx → 100 %; 2.4 Mpx |
| Edge smoothing | FXAA → MSAA 2x + FXAA, alpha-to-coverage on leaves/fences | FXAA (unchanged; see 6.0) |
| Texture filtering (anisotropic) | 4x → chip maximum (up to 16x) | 8x → up to 16x |
| Shadow maps (near/mid/far; reach) | 2048/1024/1024; 130 m → 2048/2048/1024; 140 m | 2048/2048/1024; 200 m → 4096/2048/2048; 240 m |
| Ambient occlusion samples | 6 → 8 | 8 → 12 |
| Draw distance; near trees; street furniture | 1150; 120; 160 m → 1300; 145; 185 m | 1500; 160; 200 m → 1650; 190; 230 m |
| Clear-day haze | full → 18 % lighter (any weather restores it) | same |
| Day colour grade | saturation 1.10, contrast 0.09 → 1.16, 0.12 | same |

Already present and kept: cascaded soft shadows (3x3 tent filter), SSAO, bloom, ACES tone mapping, wet-road reflections at High/Ultra, the largest packed textures at Ultra (2048 for the most-seen surfaces, 1024 the rest: the full build's "standard" asset profile).

### 3.2 Pictures (`ultralook.mjs`, 1280 x 720, floor off; files in `web/test/shots/ultra_<tag>_<level>_<size>_<scene>.jpg`, not committed)

| Picture | What it shows |
| --- | --- |
| owner, Ultra, Coral Gables street (old build, floor at 18 steps) | What the owner saw: drawn at 435 x 245 and scaled up, blocky edges, no shadows, flat walls, smeared shop fronts and windows, a blurry car. 253 draw calls, 607k triangles |
| owner, Ultra, beach front | Same blockiness; palms as a few flat cards; stair-stepped kerbs and sign |
| before, High, Coral Gables (old build, floor off) | Much better already: drawn at 960 x 540, shadows and SSAO on; edges still soft and slightly jagged on road lines |
| after, High, Coral Gables | Drawn at 1152 x 648 with MSAA: cleaner road lines, car outline and lamp posts; colours a little richer; same draw calls (463 v 471) and triangles (1.06M v 1.07M) |
| before, Ultra, Coral Gables | Drawn at 1088 x 612; good but slightly soft |
| after, Ultra, Coral Gables | Drawn at the full 1280 x 720: sharper windows, awnings and car; sunlit facades warm instead of grey; café furniture and people visible inside the shop front; 518 draws, 1.66M triangles (v 569 / 1.53M before, traffic differs) |
| before / after, High, night street | Almost identical; after slightly crisper; lamps, lit windows and headlights glow (bloom) in both |
| before / after, High, "highway" | The scene's camera found a wide arterial road (the nearest highway edge to its point), not a motorway; after slightly crisper building edges, otherwise the same |
| after, High, beach | The camera ends up facing the open sand and sea at an empty crossing: not a useful view (Needs Discussion: a better beach camera position) |
| after, Ultra, beach front (Art Deco quarter) | Full 1280 x 720: pastel hotels sharp, a building's shadow across the road, the sea at the end of the street; one pink pillar texture still low-resolution; 87 draws, 644k triangles (before: 93 / 883k, traffic differs) |
| after, Ultra, "highway" (wide arterial road) | Sharp building edges and road markings; 132 draws, 670k triangles (before: 213 / 853k) |
| after, Ultra, night street | Sharper lit windows, glowing street lamps and tail lights than before; 557 draws, 1.60M triangles (before: 417 / 1.25M: more traffic in view and the longer draw distance) |
| 1920 x 1080 (both levels) | Could not be taken: the software renderer ran out of memory (8 GB per page) at 1080p (see 6.0) |

Look against a modern open-world game: the buildings remain simple boxes with painted windows (another session replaces the geometry); lighting, filtering, edges and colour are now in the right range for High/Ultra; the remaining gap is geometry and texture detail, not the renderer settings.

### 3.3 Costs per quality (`budget.mjs`, lite build, software renderer; mean / worst draw calls and triangles of the street and chase views)

| Quality | Before: street | After: street | Before: chase | After: chase | Budget |
| --- | --- | --- | --- | --- | --- |
| Very low | 96 / 108; 198k | 95 / 110; 200k | 98 / 126; 220k | 102 / 131; 222k | 100; 250k |
| Low | 145 / 168; 329k | 146 / 164; 329k | 141 / 184; 352k | 140 / 179; 344k | 120; 400k |
| Medium | 167 / 180; 387k | 164 / 187; 385k | 153 / 195; 410k | 160 / 201; 418k | 150; 600k |
| High | 206 / 241; 507k | 209 / 241; 506k | 175 / 243; 507k | 180 / 243; 497k | 200; 1000k |
| Ultra | 226 / 284; 619k | 237 / 290; 653k | 200 / 257; 648k | 200 / 261; 643k | 250; 1500k |

Shader programs: 161 in every picture run, before and after; none compiled in play (bprograms low: +0 at every stop; high: +0 until it timed out, as it also does on the old build). GPU time: not measurable here (software renderer, no timer). Pixel cost model: High draws 1.44x the pixels of before at the same window size, Ultra 1.38x; on a real chip this is the main new cost, and the Gentle floor takes it back first (its first step is 85 %) if the chip cannot afford it.

## 4.0 What the late frames are (`stutter.mjs`, High, lite build, nothing drawn)

| Leg | Median frame | 1 % low | Longest script frame and its cause |
| --- | --- | --- | --- |
| City | 16.7 ms | 44 fps | 117 ms: Traffic 113 ms (once) |
| Suburb | 16.7 ms | 47 fps | 19 ms: Roster 15 ms |
| Country | 16.7 ms | 50 fps | 19 ms: animals 9.5 ms, audio 6.5 ms |
| On foot | 16.7 ms | 51 fps | 14 ms: buildings 4.8, audio 4.6 |
| Garbage collection (all legs) | — | — | major collections 21x, longest 25 ms; minor 136x, longest 16 ms |

| # | Cause | Action taken |
| --- | --- | --- |
| 4.1 | Traffic 113 ms single frame (most likely a traffic car woken into a physics car whose body was not ready) | Traffic now names its slow sub-part in the frame's hitch note; the floor logs it as e.g. "traffic (driving (a car woken into physics))". Not fixed at its source (Needs Discussion) |
| 4.2 | Car physics 20 ms, Roster 15 ms, weather 12 ms, animals 9 ms | Logged; not changed (other areas' code) (Needs Discussion) |
| 4.3 | Collections up to 25 ms | Logged as "outside the game's code"; not changed |
| 4.4 | stutter.mjs budget failures (frames over 8 ms a minute, longest frame) | Could not be compared with the integration build (its run broke with a test-side error); the long frames above are in code this branch does not touch apart from the diagnostic note |

The decisive fix for the owner is that these hitches no longer cost the picture.

## 5.0 Tests (exit codes)

| Test | Exit | Notes |
| --- | --- | --- |
| `floor30.test.mjs` (node) | 0 | all checks pass, including the new owner, chip-bound, main-thread-bound, give-back, Off, target 60 and no-help cases |
| `gputime.test.mjs`, `boost.test.mjs`, `device.test.mjs` (node) | 0, 0, 0 | |
| `pacing.test.mjs` (node) | 1 | the same 3 checks fail on `sbs-int-r7` without this branch: pre-existing |
| `floorgame.mjs` | 0 | final run; two earlier runs exited 1 and led to the fix in 6.4 |
| `stutter.mjs --quality high --only drive` | 1 | budget failures; the integration build's run broke mid-way, so not comparable |
| `budget.mjs` | 1 | 10 views over budget; the integration build: the same 10 views (pre-existing) |
| `bprograms.mjs low` | 0 | 0 programs compiled in play |
| `bprograms.mjs high` | 3 | timed out under software rendering, 0 programs until then; the integration build times out the same way |
| `uicheck.mjs` | 0 | |
| `reload.mjs` | 0 | |
| `wave3.mjs` | 0 | 26 of 26 |
| `ultralook.mjs` (new) | 0 / 1 | High 720p: 0; Ultra 720p one scene per launch: 0, 0, 0, 0; Ultra 720p four scenes in one launch and every 1080p run: 1 (the page ran out of memory in the software renderer) |

## 6.0 Problems met and decisions taken

| # | Item | Decision |
| --- | --- | --- |
| 6.1 | MSAA at Ultra (even 2x) took the software renderer past 8 GB and crashed the page; High with MSAA 2x is fine | Ultra keeps FXAA at full native resolution, no MSAA. (Needs Discussion: try MSAA 4x at Ultra on a real graphics card) |
| 6.2 | Larger roughness maps and 1024 facade canvases at Ultra, and a larger Ultra draw distance (1800 m) | Reverted to keep memory as before; Ultra draw distance 1650 m |
| 6.3 | 1920 x 1080 pictures crash the software renderer (memory) | Not taken; judged at 1280 x 720 |
| 6.4 | A floor bug found by the browser test: after a step the floor read stale chip/main-thread samples | Fixed (reads the newest samples), plus proof on 3 results for very slow devices and a switch of side when a side's steps proved useless |
| 6.5 | Device detection classifies the software renderer as the weakest device (half resolution) | The picture test pins resolution and draw distance |
| 6.6 | One process clean-up used `pkill` during the work (against the project's rule); all later clean-ups used process ids | Noted |

## 7.0 Final runs

| Run | Result |
| --- | --- |
| `floor30.test.mjs` on the final code | exit 0, all checks pass |
| `floorgame.mjs` on the final lite build | exit 0, all checks pass |
| `ultralook.mjs` Ultra 1280 x 720, beach / highway / night, one launch each, final full build | exit 0 each |

## 8.0 What could not be verified

| Item | Why |
| --- | --- |
| Real GPU time of the new High/Ultra presets, and of each floor step | No graphics chip here (software renderer, no timer). The floor's chip-side logic is tested with the simulated machine and a fake chip time in the browser |
| The owner's HD 620 at Low/Very low | Low and Very low are unchanged; not measured on the device |
| MSAA 4x at Ultra | Crashed the software renderer; not enabled |
| 1080p look | Software renderer memory |
| Whether hitches feel better on the owner's machine | The floor no longer lowers the picture for them, but the hitches themselves (traffic, physics, collections) are still there and need work at their source (Needs Discussion) |

## 9.0 Open items

| # | Item |
| --- | --- |
| 9.1 | Gentle or Strict as the default for players on weak laptops (Gentle keeps the picture and shows hitches; Strict hides some of them by lowering the picture) (Needs Discussion) |
| 9.2 | Cut the 113 ms traffic wake-up hitch at its source (prebuild the physics body earlier, or wake the car a frame later) (Needs Discussion) |
| 9.3 | MSAA at Ultra on a real chip (Needs Discussion) |
| 9.4 | A better beach camera in `ultralook.mjs` and a true motorway view (Needs Discussion) |
| 9.5 | The frame counter does not update when a frame takes over 2 s (existing behaviour, only seen in software rendering) |
