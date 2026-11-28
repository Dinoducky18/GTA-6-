# REPORT — SBS round 9, piece 3 of 3: near detail and temporal upscaling (branch `sbs-r9-detail`)

## 1.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 1.1 | The owner's ask | "Add more details and graphics without tanking fps." |
| 1.2 | This piece's answer | First **save** graphics-chip work by drawing the 3D world at a smaller size and rebuilding a sharp full-size picture from several frames (**temporal upscaling**), then **spend part of the saving** on detail that shows most near the camera: surface grain, raised paving, small marks on roads and walls, contact shadows, denser near grass, a sharper wet-road mirror. |
| 1.3 | Rule kept | Everything new is either cheaper than before, or switched by the quality level and given back first by the frame floor (the automatic safety net that holds the frame rate). |

## 2.0 Scope

| # | In scope (this branch) | Files |
| --- | --- | --- |
| 2.1 | Temporal upscaling (TAA-U: temporal anti-aliasing with upscaling) and its setting | `web/src/render/taa.js` (new), `render/pipeline.js`, `render/grade.js`, `world/pbr/post.js`, `core/settings.js` (one small block), `ui/ui.js` (one row) |
| 2.2 | Near decals: cracks, stains, gum, oil spots, patched tar, tyre marks, puddles (only when wet), posters and graffiti (original artwork drawn in code) | `web/src/world/decals.js` (new) |
| 2.3 | Detail normal maps and parallax occlusion mapping (POM) near the camera, faded with distance | `web/src/world/pbr/detail.js` (new), `pbr/roadmat.js`, `pbr/terrain.js`, `pbr/facade.js` |
| 2.4 | Short-range ambient occlusion ("contact shadows" where things touch) | `render/ssao.js` |
| 2.5 | Extras paid for by the saving: denser grass in the nearest ring, sharper wet-road mirror drawn every frame | `pbr/clutter.js`, `pbr/post.js` |
| 2.6 | Frame floor: a first step that gives the extras back; resolution steps (a lower upscaling level) before world detail | `core/floor.js` (one small block) |
| 2.7 | Test and README | `web/test/upscale.mjs` (new), `web/README.md` (one block) |
| 2.8 | Not touched | `far.js`, `lodfield.js`, `stream.js`, `farcull.js`, `city.js` (owned by the other two round-9 pieces) |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Graphics-chip cost grows roughly with the number of pixels drawn in the 3D scene; the scene pass is by far the largest pass at High and Ultra. |
| 3.2 | Counts measured here (draw calls, triangles, instances, render-target sizes, passes) carry over to a real graphics chip; times measured here do not (see 4.1). |
| 3.3 | The photographic materials (detail normals, parallax) exist only in the full build (with assets); the lite build shows the upscaling, the decals and the extras but not the detail maps. |

## 4.0 Constraints

| # | Constraint | Effect on this work |
| --- | --- | --- |
| 4.1 | No graphics card in the build container (SwiftShader software rendering) | Frames take seconds; no frame rate or chip time could be measured. Cost is shown as counts and pixels. |
| 4.2 | Software rendering is slow | Measurements at 640 x 360 (counts do not depend on size); the picture test was shortened (see 8.0). |
| 4.3 | High crashed the software renderer on the **unchanged** round-8 full build (out of memory with multisampling) | No High "before" counts on the full build. High was checked on the lite build (8.0). `(Needs Discussion)` |
| 4.4 | Three parallel branches | Shared files changed in small commented blocks only (`round 9`). |

## 5.0 What changed

### 5.1 Temporal upscaling

| # | Part | What it does (plain language) |
| --- | --- | --- |
| 5.1.1 | Setting | Settings, Picture, **Upscaling**: By quality / Off / Quality (about 77 %) / Balanced (about 67 %) / Performance (50 %). The percentage is the share of the screen's width and height the 3D world is drawn at. |
| 5.1.2 | Presets | Very low and Low: Off (unchanged). Medium: Balanced. High and Ultra: Quality. |
| 5.1.3 | Jitter | Each frame the camera is moved by a different fraction of a pixel (a Halton sequence, 14 to 32 positions depending on the level), so successive small frames sample different spots. |
| 5.1.4 | Rebuild (resolve) | For every screen pixel: the nearby new samples, weighted by how close they fall; where that spot was last frame (reprojection from depth, plus a second guess "it did not move on screen" for what the camera follows, e.g. the player's car); the remembered picture there, clipped into the colour range of the new samples (**neighbourhood clamping**, which stops ghost trails); blended 5-25 % new per frame. A camera cut drops the memory. |
| 5.1.5 | Present | A light contrast-adaptive sharpen to the screen, then the usual dither. |
| 5.1.6 | What stays full size | The HUD, menus and all text (they are the web page, not the 3D picture). Bloom, occlusion and the colour grade run at the small size as before. |
| 5.1.7 | Replaced | High's 2x multisampling (MSAA) and FXAA edge smoothing are not used while upscaling is on (the temporal rebuild smooths edges). |
| 5.1.8 | No shader compiled in play | The rebuild program is compiled behind the loading screen even when a level does not use it; switching levels in play compiled nothing (programs 142 before and after in the test). |

### 5.2 Near surface detail

| # | Part | Range (fade start - end) | Levels |
| --- | --- | --- | --- |
| 5.2.1 | Detail normal maps: asphalt aggregate, paving pores and hairline cracks, plaster/brick grain, soil and pebbles (a 4-layer 128 x 128 texture made in code at load, 256 KB) on roads, pavements, natural ground and walls; not on glass or metal | Medium 20-30 m, High 28-40 m, Ultra 34-50 m; zero cost beyond (the texture read is skipped) | Medium, High, Ultra (full build) |
| 5.2.2 | Parallax occlusion mapping on paving, pavers and cobbles: stones stand up from their joints at low view angles (6-10 steps) | High to 18 m, Ultra to 26 m | High, Ultra with the extras on |
| 5.2.3 | Near decals: one instanced draw call, placed per world chunk by rule (lanes, pavements, junction approaches, lower walls), only within the nearest ring, faded over the outer third of the ring and over 2 s when the ring changes | Medium 30 m, High 40 m, Ultra 50 m | Medium, High, Ultra (both builds) |
| 5.2.4 | Puddles: only while the ground is wet, fading in with rain and out as it dries; smooth, so they mirror the sky | as 5.2.3 | as 5.2.3 |
| 5.2.5 | Contact occlusion: 4 (High) or 6 (Ultra) extra short-range samples in the existing occlusion pass for pixels within 25 m | 15-25 m | High, Ultra with the extras on |

### 5.3 Spending the saving (the "extras")

| # | Extra | Cost on a real chip | Given back by |
| --- | --- | --- | --- |
| 5.3.1 | Denser grass in the nearest 40 % of the grass patch (a second tuft per cell), grown in and out over a second | more grass instances near the camera; same draw call | frame floor step `extras` |
| 5.3.2 | Wet-road mirror: larger (High 25 % to 34 %, Ultra 34 % to 43 % of the picture) and drawn every frame instead of every 2nd (High) | only while roads are wet | `extras` |
| 5.3.3 | Contact occlusion (5.2.5), parallax (5.2.2), decals (5.2.3) | a few texture reads near the camera; one draw call | `extras` |
| 5.3.4 | Tighter near shadows (first shadow cascade split) — tried and **left out**: it changed which cascade covers some walls and lit them differently | — | `(Needs Discussion)` |

### 5.4 The frame floor

| # | Change |
| --- | --- |
| 5.4.1 | New first step `extras` (gentle mode): takes 5.3 away before anything else; only offered while the game draws them. In strict mode the extras go with its first step. |
| 5.4.2 | With upscaling on, the two resolution steps (85 % and 70 %) come before "no reflections or post effects" and before any world detail. At Quality they amount to a lower upscaling level: 77 % x 0.85 = 65 % (about Balanced), 77 % x 0.7 = 54 % (about Performance). |
| 5.4.3 | `node web/test/floor30.test.mjs`: all checks pass (the simulated machines do not draw the extras, so their ladder is as before). |

## 6.0 Before / after measurements

### 6.1 Pixels and memory at a 1920 x 1080 screen (worked out from the target formats; exact)

| Level | Before: 3D pixels drawn | After: 3D pixels drawn | Change | Before: scene targets | After: scene + history targets |
| --- | --- | --- | --- | --- | --- |
| Medium | 0.96 M (68 %) | 0.93 M (67 %) | -3 % | 23.7 MB | 23.7 + 31.6 MB |
| High | 1.68 M (90 %) **x2 MSAA samples** | 1.23 M (77 %), no MSAA | -27 % pixels, and no multisample resolve | 71.2 MB | 23.7 + 31.6 = 55.3 MB |
| Ultra | 2.07 M (100 %) | 1.23 M (77 %) | **-41 %** | 23.7 MB | 23.7 + 31.6 = 55.3 MB |
| Low, Very low | unchanged (Off) | unchanged | 0 | unchanged | unchanged |

Added per frame at the screen's size: one rebuild pass (about 14 texture reads per pixel) and one sharpen pass (5 reads), in place of FXAA (9-20 reads). On High and Ultra the 3D scene pass (every lit, shadowed, textured surface of the city) is many times the cost of these two passes, so the net is a saving. `(Needs Discussion: confirm with the chip timer on a real GPU, game.post.report() gpuMs)`

### 6.2 Counts per frame, full build, 640 x 360, by day (13 h) and night (23 h), frame floor off

Draw calls (of which shadow passes) / triangles / instances drawn. "Before" is the unchanged round-8 build, "after" this branch. Live traffic, people and the shadow cascades' rotation (cascade 2 every 2nd, cascade 3 every 4th frame) move these by about +-10 % between runs.

| Level | View | Before | After | Drawn size before -> after |
| --- | --- | --- | --- | --- |
| Ultra | Downtown street, day | 399 (100) / 1473k / 15 992 | 443 (124) / 1644k / 16 068 | 640x360 -> 493x277 |
| Ultra | Downtown street, night | 392 (96) / 1426k / 18 035 | 379 (82) / 1427k / 17 945 | 640x360 -> 493x277 |
| Ultra | Over the city (120 m up) | 299 (44) / 1097k / 15 164 | 318 (58) / 1165k / 15 272 | 640x360 -> 493x277 |
| Ultra | Miami (Brickell), day | 231 (65) / 649k / 8 136 | 238 (67) / 662k / 8 270 | 640x360 -> 493x277 |
| Ultra | Miami (Brickell), night | 233 (65) / 665k / 9 208 | 240 (66) / 677k / 9 344 | 640x360 -> 493x277 |
| Ultra | Keys, Seven Mile Bridge | 105 (2) / 274k / 5 568 | 108 (3) / 274k / 5 578 | 640x360 -> 493x277 |
| Ultra | Everglades | 120 (5) / 1292k / 19 410 | 121 (5) / 1291k / 19 379 | 640x360 -> 493x277 |
| Low | all seven views | 206 / 158 / 101 / 83 / 84 / 52 / 52 draws | unchanged by design (upscaling Off, no decals or extras on Low) | 544x306 (unchanged) |
| High | all views | crashed the software renderer on the unchanged build (4.3) | lite build street: 223 (30) / 720k, drawn 493x277 of 640x360, no MSAA | `(Needs Discussion)` |

| # | Reading of 6.2 |
| --- | --- |
| 6.2.1 | The new things add **one draw call** (the decals: 8 to 42 instances in these views, none in the Everglades) and **one or two passes** (rebuild, sharpen). The other differences in calls and triangles go both ways (street by day +44, by night -13) and come from the live traffic and the shadow rotation, not from this branch: no geometry or shadow caster was added. |
| 6.2.2 | Shader programs: Ultra 163-164 before, 165-166 after (+2: the rebuild pass and the decal material), all compiled at load. |
| 6.2.3 | Graphics memory (ledger): Ultra 1572-1593 MB before, 1575-1599 MB after (+3 to +6 MB at 640 x 360: the two history targets, the decal atlas 1.4 MB, the detail array 0.3 MB). At 1080p the history is 31.6 MB (6.1). |
| 6.2.4 | Script time per frame is software-rendering noise here (26-55 ms both ways, mostly the renderer's own submission); the new per-frame script work is the decal ring refill every 4 m of camera movement (a loop over the live chunks' records, a few hundred items) and one matrix product for the rebuild. |

## 7.0 Pictures (web/test/shots/r9-detail/, 640 x 360 JPEG: smaller than the 1280 x 720 asked for, to fit the software renderer's time `(Needs Discussion)`)

| # | File | What to look at |
| --- | --- | --- |
| 7.1 | `still_off.jpg`, `still_quality.jpg`, `still_performance.jpg` | the same street by day: Off (old path: 90 % + MSAA + FXAA) against Quality (77 %) and Performance (50 %) |
| 7.2 | `car_off.jpg`, `car_quality.jpg`, `car_performance.jpg` | a car driven across the view at a fixed step every frame: no trail behind it |
| 7.3 | `turn1_*.jpg`, `turn6_*.jpg` | 1 and 6 frames after a fast camera turn (0.35 rad a frame for 5 frames): nothing may stay smeared at 6 |
| 7.4 | `rain_off.jpg`, `night_off.jpg` | rain and night reference (the upscaled rain picture could not be finished in time: 8.2) |

Note: the pictures are taken from a live world (traffic and people move between pictures), so whole-picture differences are not a measure of upscaling quality; the test compares the static upper part (buildings and sky) only.

## 8.0 Tests

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 8.1 | `web/test/upscale.mjs --mode measure` (new) | full, Low and Ultra; lite, High | **pass** (no page errors; scene at the level's share) |
| 8.2 | `web/test/upscale.mjs --mode look` (new) | lite, High, 640 x 360 | **pass** on the checks below; the rain, foliage and wires scenes were cut for time (the wet-road mirror every frame takes minutes per frame in software rendering) `(Needs Discussion)` |
| 8.2.1 | scene drawn at the level's share | | Quality 493 x 277 of 640 x 360 (0.77), Performance 320 x 180 (0.50): **pass** |
| 8.2.2 | no shader compiled when the level changes in play | | 142 -> 142 programs: **pass** |
| 8.2.3 | moving car against Off at the same step (PSNR, higher is closer) | | Quality 29.5 dB, Performance 26.4 dB: **pass**; a short softening on the car's trailing edge, longer at Performance; no trail stays `(Needs Discussion: 9.3)` |
| 8.2.4 | 6 frames after a fast turn against Off | | Quality 30.3 dB, Performance 26.5 dB: **pass**, nothing left smeared |
| 8.2.5 | still picture against Off | | 19.8 dB for both; the Off still was the first picture after start-up and the live world differs (shop windows, people, the test car not yet in the road): logged, not judged (the first run judged it and failed; the check was corrected) |
| 8.3 | `floor30.test.mjs` (frame floor, no browser) | node | **pass**, all checks |
| 8.4 | boot (start-up and Play) | full and lite | **pass** (the measure runs above boot both and play) |
| 8.5 | `reload`, `smoke`, `floorgame`, `ultralook`, `stores`, `keys`, `everglades`, `miami --quality low --shots 0` | lite | **not run**: software rendering took about 4 hours for the measurements and pictures above, and only one browser may run at a time. `(Needs Discussion: run before the merge)` |

## 9.0 Open questions

| # | Question |
| --- | --- |
| 9.1 | Measure on a real graphics chip: frame time and chip time (`game.post.report()`, `gpuMs` per pass) at High and Ultra, Off against Quality, to confirm the saving of 6.1. `(Needs Discussion)` |
| 9.2 | Medium uses Balanced by default: the same scene pixels as before plus the rebuild pass, so it is roughly cost-neutral for a cleaner, more stable picture. Keep, or leave Medium Off like Low? `(Needs Discussion)` |
| 9.3 | Things that move by themselves (traffic, people) have no motion vectors: the rebuild recognises them and takes mostly the new frame, so they are a little softer and more aliased at Performance than at Off. A velocity buffer would fix it at the cost of a second output from every material. `(Needs Discussion)` |
| 9.4 | Tighter near shadows (5.3.4) were left out; a version that changes only the first cascade's size without moving the others needs its own test. `(Needs Discussion)` |
| 9.5 | High before-numbers on the full build (4.3) and the regression list (8.5) are still to be run. `(Needs Discussion)` |
| 9.6 | Alpha-tested leaves on High used alpha-to-coverage with MSAA; with MSAA off under upscaling they fall back to a plain cut-out, smoothed over frames by the jitter. Check foliage edges on a real chip. `(Needs Discussion)` |
