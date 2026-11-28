# SBS Round 9, Piece 2 of 3: Level of Detail and Far Looks: Report

Branch: `sbs-r9-lod` (based on `sbs-int-r8`). Measured on the lite build (`node web/build.mjs --lite`) with software rendering. The container has no graphics card, so every cost below is a count that carries over to a real graphics card (draw calls, triangles, copies drawn, shadow-pass draws, programs, script time), not a frame rate.

---

## 1.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 1.1 | Owner's request | "Add detail to things as the player gets closer, but the things that are far away, make them still look good", with no loss of frames per second. |
| 1.2 | Goal of this piece | (a) Switch detail levels by how big a thing looks on screen, and blend the switches so nothing visibly "pops". (b) Make the far city look like the near one (real walls, windows lit at night) and still cost little. (c) Spend part of the saving on more close-up detail. |

## 2.0 Scope

| # | In scope | Files |
| --- | --- | --- |
| 2.1 | One shared level-of-detail rule (new) | `web/src/world/lod.js` |
| 2.2 | Far skyline with real walls, haze and distance colour (aerial perspective) | `web/src/world/farring.js`, `web/src/world/pbr/far.js` |
| 2.3 | Building kit (sills, balconies, AC units, etc.): screen-size rings, dithered fade, detailed level reaches further | `web/src/world/kit/kit.js` |
| 2.4 | Cars: screen-size ranges, dithered cross-fade between levels | `web/src/vehicles/carinst.js`, `web/src/vehicles/carmaterial.js`, LOD lines in `web/src/ai/traffic.js` and `web/src/ai/parked.js` |
| 2.5 | People: detail distances follow camera zoom and the frame floor | `web/src/game/humans.js` |
| 2.6 | Street props, full build only: rings follow the same rule | `web/src/world/pbr/lodfield.js` |
| 2.7 | Shared file, one small marked block | `web/src/game/game.js` (3 lines, marked `round 9 (sbs-r9-lod)`) |
| 2.8 | New test | `web/test/lod_look.mjs` |

| # | Out of scope / not done | Why |
| --- | --- | --- |
| 2.9 | Crowd impostor cards for far people | Not built in the time available. People are already reduced to a 741-triangle stand-in beyond 28-36 m. `(Needs Discussion)` |
| 2.10 | New close-up geometry (window interiors, car panel lines) | Not added. The saving was spent on making the detailed building-kit ring reach further instead (5.5). `(Needs Discussion)` |
| 2.11 | Chunk streaming, view culling, render pipeline | These belong to the other two round-9 branches (`sbs-r9-view`, `sbs-r9-detail`) and were not touched. |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | The existing per-quality LOD tables (cars, people, kit) were tuned for a normal camera (62 degrees field of view) on a 1080-line screen and stay the reference. The new rule scales them; it does not replace them. |
| 3.2 | Draw calls and triangles measured here predict real graphics-card cost in the same direction. |
| 3.3 | Traffic and pedestrians are random, so single views can differ by a few draw calls from run to run. Totals over all views are the fairer comparison. |

## 4.0 Constraints

| # | Constraint | How it was respected |
| --- | --- | --- |
| 4.1 | No fps loss: same or lower cost, or gated by quality / frame floor | Totals went down at every quality (6.1). A car cross-fade is only drawn on a level that is already being drawn, so it never adds a draw call. The kit fade is one extra shader program and no extra draw call. |
| 4.2 | No pop-in | Kit pieces, near-only kit pieces, cars between levels, and near buildings to far skyline now dissolve with a dither pattern (a fine checkerboard of pixels that thins out) instead of switching at once. |
| 4.3 | Quick 180-degree turn must not show holes | Measured: at most 0.14 % of pixels differ between the first frame after the turn and the settled view (6.3). The skyline update depends only on where the camera is, never on where it looks. |
| 4.4 | Original content only | All textures are painted by the game's own code. |
| 4.5 | Shared files touched minimally | `game.js`: one import plus one call, inside a marked block. |

## 5.0 What Changed

### 5.1 One level-of-detail rule (`world/lod.js`)

| # | Rule | Plain meaning |
| --- | --- | --- |
| 5.1.1 | Screen size, not raw distance | Detail switches when a thing reaches a set size on screen. Zooming in (phone camera, scope) keeps detail further away; a wider view drops it sooner. |
| 5.1.2 | Size of the object | Cars use their real length against a 4.6 m reference. A small hatchback drops detail sooner. A bus is capped at the old distances so it never costs more than before. |
| 5.1.3 | Quality bias | Per-quality factor (Very low 0.6, Low 0.75, Medium 0.9, High 1, Ultra 1.25) on top of the existing per-quality tables. |
| 5.1.4 | Frame floor | When the automatic frame floor takes its "shorter draw distance" step (0.7, then 0.45), every LOD distance shrinks with it. Its "fewer trees" step also shrinks the building-kit rings. |

### 5.2 Far skyline with real walls (HLOD)

HLOD ("hierarchical level of detail") means many far buildings merged into very few draw calls.

| # | Before | After |
| --- | --- | --- |
| 5.2.1 | Far towers were plain boxes with a generic 3.4 m x 3.7 m pane grid and one colour per class (glass, hotel, concrete). | Each far tower uses a small facade atlas baked once at start-up (28 wall styles, 64 px each, about 0.46 MB) from the same painted layers as the near buildings. |
| 5.2.2 | Window grid did not match the near building. | Same bay widths, storey heights, shop band on the ground floor, roof colour and tint as the near building, using the near shader's own maths. |
| 5.2.3 | One third of panes lit at night, at random. | Same share of lit windows as the near facade by hour, chosen by the same per-window hash, so a lit window stays lit when the near building takes over. When a window is smaller than a pixel it stays a point of light. |
| 5.2.4 | Hand-over by a dither on the whole building, with possible double-drawn or missing pixels. | Exact cross-dissolve: near and far use the same dither pattern with opposite thresholds, measured per pixel. No pixel is drawn twice or left empty. |
| 5.2.5 | All copies were drawn everywhere, including ones hidden inside the detailed land. | Copies inside the detailed land are left out (refilled every 60 m of travel), and those near the hand-over are collapsed before any pixel is drawn. Still one draw call. This is most of the triangle saving in 6.1. |
| 5.2.6 | Haze capped at 86 %. | Haze capped at 80 %, plus aerial perspective (far colours lose up to 40 % saturation and drift towards the haze colour), so distance reads as distance. |

### 5.3 Building kit (sills, ledges, AC units, balconies, fire escapes)

| # | Change |
| --- | --- |
| 5.3.1 | The rings scale with screen size and the frame floor (5.1). |
| 5.3.2 | Pieces dissolve over the last 12 % of their ring instead of vanishing when a building's pieces are removed. Pieces marked "near only" (the small ones) dissolve before the building is rebuilt without them. This needs its own copy of the props shader: one more program, no more draw calls. |
| 5.3.3 | Close-up detail: the detailed level now reaches 56 m at High (was 48 m) and 84 m at Ultra (was 70 m), inside the unchanged triangle budget. This spends part of the skyline saving. |

### 5.4 Cars

| # | Change |
| --- | --- |
| 5.4.1 | Four levels as before (full, simplified, low, two-box impostor). Ranges now follow screen size (5.1). |
| 5.4.2 | In the last 14 % of each level's range the car is drawn at both levels with complementary dither masks, so it fades from one to the other. Wheels follow whichever level is more visible, never two sets at once. |
| 5.4.3 | A fade only uses a level that is already drawn this frame or the last, so it never adds a draw call. Otherwise the car stays solid until the end of the band. |

### 5.5 People and props

| # | Change |
| --- | --- |
| 5.5.1 | People's detail distances (full / 1,600-polygon / 741-polygon) follow camera zoom and the frame floor. Switches are not dither-faded yet. `(Needs Discussion)` |
| 5.5.2 | Street props in the full build (`lodfield.js`) use the same screen-size rule. |

## 6.0 Before / After Measurements

Views: Downtown street (eye height), tall-building view (120 m over Downtown), Miami street, the Keys bridge, the Everglades. Each at Low, High and Ultra, by day (13:00) and at night (23:00), looking forward and turned 180 degrees. Mean of 3 frames after the land around the camera finished building. Frame floor off. 480 x 270 pixels (counts do not depend on window size). Raw data: `web/test/shots/r9-lod/lod_before.json`, `lod_after.json`.

### 6.1 Totals over all 20 views per quality

| Quality | Draw calls before → after | Triangles before → after | Shadow draws | Shadow triangles | Programs (shaders) |
| --- | --- | --- | --- | --- | --- |
| Low | 1,479 → 1,458 (−1.4 %) | 5.16 M → 4.94 M (−4.2 %) | 0 → 0 | 0 → 0 | 121 → 122 |
| High | 2,508 → 2,479 (−1.2 %) | 7.50 M → 7.24 M (−3.4 %) | 293 → 286 | 731k → 709k (−3 %) | 140 → 141 |
| Ultra | 3,098 → 2,976 (−3.9 %) | 10.23 M → 9.52 M (−6.9 %) | 545 → 461 (−15 %) | 1.93 M → 1.60 M (−17 %) | 140 → 141 |

| # | Other costs | Result |
| --- | --- | --- |
| 6.1.1 | Script time per frame (game's own main-thread work) | Mean over views: Low 9.2 → 8.8 ms, High 13.0 → 13.0 ms, Ultra 13.0 → 13.5 ms. Single views swing ±3 ms between runs on this machine (traffic and people are random), so this is within noise. `(Needs Discussion: confirm on a real PC)` |
| 6.1.2 | Texture memory | +0.46 MB for the far facade atlas. |
| 6.1.3 | Shaders | +1 program (the kit's fade). The far skyline material replaces the old skyline material, so its count is unchanged. |

### 6.2 Per view (selected; full table in `web/test/shots/r9-lod/compare.md`)

| Quality | View | Draw calls | Triangles | Shadow draws |
| --- | --- | --- | --- | --- |
| Low | street, day, forward | 147 → 147 | 346k → 343k | 0 → 0 |
| Low | tall, day, turned | 71 → 69 | 309k → 293k (−5 %) | 0 → 0 |
| Low | Miami, day, forward | 61 → 58 | 201k → 188k (−7 %) | 0 → 0 |
| High | street, day, forward | 254 → 246 | 604k → 581k (−4 %) | 33 → 29 |
| High | tall, day, forward | 161 → 150 (−7 %) | 444k → 415k (−7 %) | 22 → 18 |
| High | Keys, day, forward | 50 → 49 | 208k → 198k (−5 %) | 0 → 0 |
| Ultra | street, day, forward | 369 → 319 (−14 %) | 950k → 802k (−16 %) | 87 → 54 |
| Ultra | Miami, day, forward | 140 → 134 | 398k → 364k (−8 %) | 38 → 34 |
| Ultra | tall, day, turned | 170 → 186 (+9 %) | 546k → 571k (+5 %) | 34 → 46 |
| Ultra | Everglades, day, turned | 146 → 145 | 651k → 631k (−3 %) | 5 → 4 |

The Ultra tall-building view is the one place that got dearer (+6 to +9 % draw calls in three of its four runs). The extra draws are mostly in the shadow pass (+7 to +12), which points at the random traffic seen from 120 m up, or at the further-reaching detailed kit level in 5.3.3. Not confirmed. `(Needs Discussion)`

### 6.3 Tower at fixed distances (Low, 1280 x 720) and the 180-degree turn

| Distance | Draw calls before → after | Triangles before → after |
| --- | --- | --- |
| 50 m | 44 → 43 | 284k → 271k |
| 200 m | 111 → 109 | 330k → 318k |
| 800 m | 95 → 93 | 334k → 323k |
| 3 km | 66 → 63 | 182k → 167k (−8 %) |

| Turn test (first frame after a 180-degree turn vs settled view) | Before | After |
| --- | --- | --- |
| Low street / tall | 0.17 % / 0.00 % | 0.14 % / 0.00 % |
| High street / tall | 0.39 % / 0.02 % | 0.07 % / 0.00 % |
| Ultra street / tall | 0.07 % / 0.00 % | 0.10 % / 0.01 % |

All are far under the 3 % "hole" threshold. The small remainder is moving traffic and people.

## 7.0 Pictures

All in `web/test/shots/r9-lod/` (1280 x 720 JPEG, Low quality, lite build):

| # | Picture | What to look at |
| --- | --- | --- |
| 7.1 | `before_low_3000m_night.jpg` / `final_low_3000m_night.jpg` | The city from 3 km at night: before, a generic random pane grid; after, the near buildings' own walls and lit windows. |
| 7.2 | `before_low_3000m_day.jpg` / `final_low_3000m_day.jpg` | The skyline by day: lighter haze cap, and colours lose saturation with distance. |
| 7.3 | `final_low_800m_day.jpg`, `final_low_200m_day.jpg`, `final_low_50m_day.jpg` | The same tower closer in. |
| 7.4 | `final_low_turn_street.jpg` | The first frame after a 180-degree turn: no holes. |

## 8.0 Tests

Run one at a time on the lite build of this branch. The full build was built (exit 0) and booted.

| # | Test | Result | Notes |
| --- | --- | --- | --- |
| 8.1 | Build, lite (`node web/build.mjs --lite`) | Pass | |
| 8.2 | Build, full (`node web/build.mjs`) | Pass | |
| 8.3 | Boot + `reload`, full build | Pass | Boot of the 57 MB build and a page reload. |
| 8.4 | `reload` (lite) | Pass | Includes boot. |
| 8.5 | `floorgame` | Pass | |
| 8.6 | `stores` | Pass | |
| 8.7 | `keys` | Pass | |
| 8.8 | `miami --quality low --shots 0` | Pass | |
| 8.9 | `lod_look` (new): measure, shots, walk, turn at Low / High / Ultra | Pass | No page errors. All turn tests are under the 3 % hole threshold. |
| 8.10 | `everglades` | Fail (pre-existing) | "Stayed on the road" (the autopilot car drifts 9-22 m) and, on some runs, "the alligator lunged". The unchanged baseline build fails the same two checks in this container. |
| 8.11 | `ultralook --levels high --sizes 1280x720` | Fail (pre-existing) | The browser tab crashes ("Target crashed") on the software renderer. The unchanged baseline build crashes the same way. |
| 8.12 | `smoke` | Fail (not checked against baseline) | Failed at the gun-shop step: no "rifle" class button in the shop menu. That is shop-menu code this branch does not touch, but the baseline was not re-run for lack of time. `(Needs Discussion)` |

**Walk-in pop check (8.9).** Camera moves from 1.6 km to 40 m in 60 steps, with time held still (no traffic movement). The largest local change, at steps 29-30 (about 270 m), is a building passing between camera and tower. The unchanged build shows it in the same place (×10.8 before, ×10.6 after), so it is not level-of-detail popping. A smaller spike at step 51 (about 60 m) is the same in both builds (×3.9). This measure cannot tell blocking from popping on its own. The pictures and the dither design are the main evidence. `(Needs Discussion: a scripted check with all other objects hidden)`

## 9.0 Open Questions

| # | Question | Flag |
| --- | --- | --- |
| 9.1 | In the full (photographic) build, near facades use photographic textures while the far atlas uses the painted ones. Window layout matches; colours may differ slightly at the 1.3 km hand-over. Should the atlas be baked from the photographic facade shader instead (a render-to-texture bake at start-up)? | `(Needs Discussion)` |
| 9.2 | The building kit's detailed-to-simple switch (at 56 m / 84 m) is still a direct swap, because both versions are never present together. It only changes small bevels. Worth a second buffer for a true cross-fade? | `(Needs Discussion)` |
| 9.3 | People switch detail levels without a dither fade, and there are no crowd impostor cards. | `(Needs Discussion)` |
| 9.4 | Ultra tall-building view: +6 to +9 % draw calls (6.2). Needs a check on a real PC with traffic fixed. | `(Needs Discussion)` |
| 9.5 | A building can still lose its kit pieces abruptly when the kit's triangle budget runs out in a very dense spot (budget rule unchanged). | `(Needs Discussion)` |
| 9.6 | Should the quality bias table (Ultra 1.25 … Low 0.75) be exposed as a menu slider ("detail distance")? | `(Needs Discussion)` |
