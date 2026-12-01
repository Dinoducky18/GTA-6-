# REPORT — SBS Round 19, Render (branch `sbs-r19-render`)

| Item | Value |
| --- | --- |
| Piece | Make the picture look better in Full and Light (and the desktop HD edition, which uses Full's code): sharpness, reflections, shadows and air, sky and night, colour, extras |
| Owner's request | "Add all of them, and add extra to make it look better" |
| Branch | `sbs-r19-render`, made from `main` (commit `18fcabe`) |
| Test machine | No graphics card: Chromium draws in software ("SwiftShader"), 4 processor threads, 15 GB memory |
| Time box | About 6 hours |
| Overall status | Done. Every item on the list is in, each with a Settings entry or following the quality level. Mini is unchanged. No shader is compiled in play. Real graphics-card timings could not be taken here (section 8) |

---

## 1.0 Purpose

| # | Goal | In plain words |
| --- | --- | --- |
| 1.1 | Sharper picture | Less blur and smearing, especially when moving; crisp roads at a slant |
| 1.2 | Real reflections | Cars, windows, puddles and the sea show the street and the lights round them |
| 1.3 | Better light and air | Soft shadow edges, small shadows where things touch, sunbeams and haze |
| 1.4 | Better sky and night | Neon and headlights that light their surroundings |
| 1.5 | Colour choice | Five colour looks to pick from |
| 1.6 | Keep it cheap at Low and Medium | New work mostly at High and Ultra; Low gets only near-free items |

## 2.0 Scope

| # | In scope | Out of scope (other sessions) |
| --- | --- | --- |
| 2.1 | The frame's passes (`web/src/render/`), the shared lighting chunk, the game's side of the renderer (`world/pbr/post.js`) | Textures, decals, dirt, car paint dirt, vegetation, people (`sbs-r19-surfaces`) |
| 2.2 | Settings (`core/settings.js`, `ui/ui.js`), supersampling (`main.js`) | Sound, voices, soft-body, first-drive stutter, texture glitches (`sbs-r18-fixes`) |
| 2.3 | The sea's blending (one setting, `world/water.js`), the mip bias in the shared surface sampling (`world/pbr/inject.js`, two lines) | HD edition assets, map, vehicles, activities (`sbs-hd-*`); asset loading; the world generator |
| 2.4 | Tests: `web/test/r19probe.mjs` (new), `gfx_look.mjs` (harbour view), `r15gpu.mjs` (`--only passes`) | Committing built game files or caches |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Times measured here are software drawing (SwiftShader). They show *relative* cost between passes on this machine, not what a real graphics card spends. They are noisy (±15 % run to run, more at High and Ultra) |
| 3.2 | The desktop HD edition (`window.__NH_EDITION === 'hd'`) uses Full's code; every gate in this round is "not Mini", so HD gets everything Full gets, with Ultra being Full's Ultra |
| 3.3 | "Light" uses the same code as Full with smaller assets, so it gets the same effects at the same levels |
| 3.4 | Players with strong PCs will choose Ultra, supersampling or Temporal HQ themselves; defaults by level are kept moderate |

## 4.0 Constraints

| # | Constraint | How it was met |
| --- | --- | --- |
| 4.1 | No shader compiled in play | Every new effect is a number or a switch (a "uniform"). The warm-up behind the loading screen draws every new pass once, also those the level does not use. Measured: programs before and after play are equal in every run (section 7) |
| 4.2 | No per-frame allocations | All new code reuses its vectors, arrays and targets. Targets are allocated only on a change of level or window size |
| 4.3 | Cheap at Low and Medium | Low: anisotropic 4x, specular anti-aliasing, 2 extra lights only. Medium: light shafts at a quarter of the screen, reflections only while the ground is wet, 4 extra lights |
| 4.4 | Mini stays as it is | The Mini edition's forced settings switch every new item off; the lighting chunk leaves the new code out of Mini's shaders entirely |
| 4.5 | One browser at a time in tests | All runs were made one after another |

---

## 5.0 What was added, with its setting and cost

Cost columns: "—" means off at that level. Per-pass times are in section 6.

### 5.1 Sharpness

| # | Feature | What it does (plain words) | Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.1.1 | Sharpness slider | The last pass sharpens edges (not noise) by a chosen amount; the middle is the level's own | Settings → Picture → **Sharpness** (0–200 %) | on | on | on | on |
| 5.1.2 | Temporal anti-aliasing tuning | Fast-moving pixels keep less of the old picture and are held tighter to the new one (no smear when turning); pixels whose old colour was far off (sparks, muzzle flashes, smoke, rain) take the new frame (no ghost trails) | Follows the level (wherever temporal upscaling runs) | — | on | on | on |
| 5.1.3 | 16x texture filtering | Roads and walls at a slant stay sharp | Settings → **Texture filtering** (By quality / 1x / 4x / 8x / 16x) | 4x | 8x | 16x | 16x |
| 5.1.4 | Temporal HQ upscaler ("FSR 2 style") | Sharper rebuild of the full-size picture (Lanczos lobe), "lock" on thin, still detail (wires, railings, window frames keep steady), what was hidden last frame starts fresh at once, a little more sharpening | Settings → **Upscaling** → *Temporal HQ (67 %)* or *Native (100 %)*, next to Quality / Balanced / Performance / Sharp | choice | choice | choice | choice |
| 5.1.5 | Supersampling | Draws more pixels than the screen has and scales down: cleanest edges | Settings → **Supersampling** (Off / 125 / 150 / 200 %) | choice | choice | choice | choice |
| 5.1.6 | Negative mip bias | While the scene is drawn smaller and rebuilt, the world's textures use a sharper detail level (bias = 0.8 × log2 of the share, at most −1.2) | Follows upscaling | — | on | on | on |

### 5.2 Reflections

| # | Feature | What it does | Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.2.1 | Screen-space reflections | Car paint, glass, wet ground and the sea reflect what is on screen. Traced at half size, steps grow with distance, rough surfaces get a blurred reflection, misses fall back to the probes | Settings → **Screen reflections** (By quality / On / Off) | — | only while wet, 10 steps | 16 steps | 24 steps |
| 5.2.2 | Local reflection probe | The street round you drawn into a small cube (64 px a face at High, 128 at Ultra), box-projected so reflections line up with the street; one face every 3rd (Ultra) / 4th (High) frame, renewed after 60 m or 20 s, two cubes so nothing half-drawn shows | Settings → **Local reflection probe** | — | — | on | on |
| 5.2.3 | Wet roads and puddles | Already in the game (rain darkens, smooths, puddles, mirror image of the street, ripples; dries over time with the weather's wetness). Now also screen reflections on wet surfaces at Medium, and the probe at High/Ultra where the road mirror does not reach | Existing **Wet-road reflections**, plus 5.2.1 | env | env + SSR when wet | mirror + SSR + probe | mirror + SSR + probe |
| 5.2.4 | Clear coat on car paint | Already in the game (a second lacquer layer with its own highlight and reflection, metallic flake). Now its reflection feeds the screen reflections and the probe | — | on | on | on | on |
| 5.2.5 | Glass with a room behind | Already in the game (interior mapping in the facades). Now the windows also reflect the street through 5.2.1 and 5.2.2 | — | on | on | on | on |
| 5.2.6 | Water reflecting buildings and boats | The sea marks itself for the screen reflections (its Fresnel worked out from the depth); what misses keeps the sky probe | Follows 5.2.1 | — | — | on | on |

### 5.3 Shadows and atmosphere

| # | Feature | What it does | Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.3.1 | Softer shadow edges (PCSS style) | A post's shadow is sharp at its foot and soft at its top; 6 search + 12 filter samples on the nearest shadow map | Settings → **Soft and contact shadows** | — | — | radius 6 texels | radius 7.6 texels |
| 5.3.2 | Contact shadows | A short march towards the sun in the depth: small shadows where wheels, kerbs, feet and sills meet things | Same setting | — | — | 8 samples | 10 samples |
| 5.3.3 | Ambient occlusion tuning | Corners and creases a little deeper; open surfaces unchanged; the existing depth-aware upsample keeps it from haloing | Follows ambient occlusion | — | — | on | on |
| 5.3.4 | Light shafts and sunlit haze | Sunbeams between towers and through the palms from any angle (a march through the sun's shadow map at a quarter of the screen), thicker near the ground, in mist and fog, at sunrise and sunset | Settings → **Light shafts and haze** | — | 8 steps | 12 steps | 16 steps |
| 5.3.5 | Bloom and lens tuning | Higher threshold by day (sunlit walls do not haze over), a little less spread at night (lamps and neon still glow) | Follows bloom | — | on | on | on |
| 5.3.6 | Depth of field in cutscenes | During a mission's talking scene the speaker is sharp, the background soft (16 samples, each counted by its own blur so the sharp front does not bleed). Photo mode already had its own | Follows the level | — | on | on | on |

### 5.4 Sky and night

| # | Feature | What it does | Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.4.1 | Physically based sky (Rayleigh and Mie) | Already in the game (`render/atmosphere.js`: blue overhead, red at long paths, the white glow round the sun, ozone at twilight; the sun's colour on surfaces comes from the same model) | — | on | on | on | on |
| 5.4.2 | Glowing windows by building and time | Already in the game (each window lit by its own chance against the hour's share, more in tall city blocks) | — | on | on | on | on |
| 5.4.3 | Neon signs that light their surroundings | Each sign's coloured light falls on the walls and pavement round it, slightly flickering | Settings → **Neon and headlight lighting** | 2 lights | 4 | 8 | 12 |
| 5.4.4 | Car headlights lighting the road | Traffic cars round you throw a spot light along the road (the player's car already had two) | Same, shares the budget | ✓ | ✓ | ✓ | ✓ |
| 5.4.5 | Fixed light budget | One list of up to 12 lights in every shader; the level only says how many are used: nothing recompiles | — | | | | |

### 5.5 Colour

| # | Look | What it does | Setting |
| --- | --- | --- | --- |
| 5.5.1 | Natural | The game's own picture (the table is not read) | Settings → Picture → **Colour** |
| 5.5.2 | Warm "Miami" | Golden highlights, a touch of teal in the shadows, a little more colour | same |
| 5.5.3 | Film | A film curve: lifted blacks, a soft shoulder, slightly less colour, warm middle tones | same |
| 5.5.4 | Vivid | More colour where there is little, a little more contrast | same |
| 5.5.5 | Noir | Black and white through a "red filter", deep blacks, cool paper tone | same |

Each look is a 32 × 32 × 32 colour table (128 KB) read once per pixel at the very end. Changing look takes a few milliseconds and compiles nothing.

### 5.6 Extras added (owner's "add extra")

| # | Extra | Why | Setting | Cost |
| --- | --- | --- | --- | --- |
| 5.6.1 | Specular anti-aliasing | Shiny, bumpy surfaces far away no longer sparkle and crawl (car paint, wet road, glass edges) | Follows the level (Low 60 %, Medium and up 100 %) | A few arithmetic steps per pixel |
| 5.6.2 | Better exposure adaptation | The eye adapts to brightness fast (about 0.3 s out of a tunnel) and to the dark slowly (about 1 s) | Follows exposure | None |
| 5.6.3 | Heat haze over hot roads | At a sunny, dry midday the air shimmers just under the horizon over the road | Follows the level (Medium and up) | Only on a band of the screen, only when hot |
| 5.6.4 | Sun through palms | Comes from the light shafts (5.3.4): palms and towers cast beams into the haze | 5.3.4 | — |

---

## 6.0 Cost per pass (software drawing, `web/test/r15gpu.mjs --only passes`)

View: eye height on a Downtown avenue (`--view -60,6,640,2.2,-0.05`), 14:30, 640 × 360, the lite build. "Frame" is the whole frame; each pass line is how much shorter the frame got with that pass switched off. Software numbers: compare rows, not absolute values; negative numbers are noise.

### 6.1 Whole frame, before and after (ms a frame, software drawing)

| Level | Before: frame | After: frame | Before: draw calls | After: draw calls | Programs before → after |
| --- | --- | --- | --- | --- | --- |
| Low | 338 | 281 | 257 | 144 | 131 → 133 |
| Medium | 727 | 662 | 306 | 309 | 149 → 152 |
| High | 905 | 904 | 371 | 373 | 151 → 154 |
| Ultra | 1168 | 1157 | 414 | 544 | 151 → 154 |

The whole frame is the same within the noise at every level. Ultra's extra draw calls are the local probe's cube face on the frames it draws one (every third frame). The program count is fixed at load (3 new full-screen programs: reflections, shafts, shafts blur); none is added in play.

### 6.2 Each pass switched off in turn (how much shorter the frame got, ms)

| Pass | Low before / after | Medium before / after | High before / after | Ultra before / after |
| --- | --- | --- | --- | --- |
| shadows | −3.7 / 13.8 | 51.8 / 58.6 | 165.5 / 234.3 | 349.4 / 323.7 |
| ambient occlusion (+ contact shadows after) | — | — | 20.1 / 228.6 | −115.2 / 148.0 |
| bloom | — | 35.7 / 133.9 | 119.5 / 212.7 | −39.0 / −19.8 |
| temporal upscaling | — | 94.8 / 187.9 | 189.8 / 311.6 | 183.9 / 235.2 |
| last pass (sharpen) | 23.3 / 6.8 | 23.8 / 134.3 | 69.0 / 260.4 | 94.8 / 223.7 |
| sea refraction | — | 91.1 / 125.1 | 104.6 / 263.3 | 20.9 / 173.9 |
| exposure | 18.4 / 31.8 | 40.6 / 100.4 | 69.3 / 295.8 | 156.5 / 114.1 |
| wet-road mirror | — | — | 123.7 / 276.5 | 140.3 / 104.3 |
| **screen reflections (new)** | — / — | — / 150.5 (*) | — / 227.0 | — / 181.2 |
| **light shafts and haze (new)** | — / — | — / 128.1 | — / 315.7 | — / 283.5 |
| **local probe (new)** | — / — | — / — | — / 298.7 | — / 295.5 |

(*) At Medium the reflections run only on wet ground; the view is dry, so this number is pure noise. It shows the size of the noise: on this machine one pass's "cost" swings by ±150 ms between measurements, and the rows add up to more than the frame. These figures are therefore not a cost; the whole-frame row in 6.1 is the reliable comparison.

### 6.3 The pipeline's own pass timings (`web/test/r19probe.mjs`, Ultra, 17:30, the same street)

| Pass | ms (time to issue the work, software) | What it draws |
| --- | --- | --- |
| scene | 9.1 | everything |
| local probe face | 68.7 | one cube face of the street (about 150–200 draw calls), every third frame |
| light shafts | 1.1 | a quarter-size full-screen pass, 16 steps, two blurs |
| screen reflections | 0.2 | a half-size full-screen pass, 24 steps |
| ambient occlusion + contact shadows | 1.2 | a third-size pass |
| temporal upscaling | 17.5 | full size |

Expected on a real graphics card (by pixel count, not measured): reflections and shafts are each smaller than one full-screen pass (half and a quarter of the screen); the probe face is like the wet-road mirror (a second, small drawing of the scene). (Needs Discussion: confirm on the owner's graphics card with the frame counter's graphics time.)


## 7.0 Tests (exit codes)

Command for each: `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`. Builds: Full, Light, Mini and the tests' lite build, all from this branch.

| # | Test | Build | Exit | Result |
| --- | --- | --- | --- | --- |
| 7.1 | `boot.mjs` | Full | 0 | passed: title screen in 55.5 s |
| 7.2 | `boot.mjs` | Light | 0 | passed: title screen in 48.2 s |
| 7.3 | `boot.mjs` | Mini | 0 | passed: title screen in 15.2 s |
| 7.4 | `reload.mjs` | lite | 0 | passed |
| 7.5 | `minigun.mjs` | lite | 0 | passed |
| 7.6 | `photomode.mjs` | lite | 0 | all passed (photo mode's own depth of field and looks unchanged) |
| 7.7 | `baked_light.mjs` | lite | 1 | **failed** (Downtown only, rerun with more time: 3 checks failed after, 1 failed on the before-build). The failing checks compare draw calls with the bake on and off; the light itself works ("the bake changes the picture" passes). The after run drew a different, larger part of the city (1,121 buildings against 276 before), so the two runs are not like-for-like: see 10.7 |
| 7.8 | `heists.mjs` | lite | 0 | 8 of 8 checks passed |
| 7.9 | `musiclink.mjs` | lite | 0 | all checks passed |
| 7.10 | `mini.mjs` | Mini | 0 | passed, no page errors |
| 7.11 | `r15gpu.mjs --only passes` (Low, Medium, High, Ultra) | lite, before and after | 0 (all 8) | section 6 |
| 7.12 | `gfx_look.mjs` 6 views, Medium and Ultra | Full, before and after | 0 (all 4) | programs at the start = programs at the end in every run (Full after: Medium 171 → 171, Ultra 174 → 174); no page errors |
| 7.13 | `r19probe.mjs` (new) Ultra, day; Ultra, night with Miami look + Temporal HQ + 150 % supersampling | lite | 0, 0 | every new pass ran where expected; 3 extra lights at night; canvas 960 × 540 at 150 %; no program added in play |

Note on exit codes: the batch script that ran 7.1 to 7.10 wrote "exit 0" for every test because of a mistake in the script (it read the exit code after another command). Each result above is taken from the test's own last line ("passed", "N FAILED"), not from that list.

## 8.0 Before/after pictures

Fixed views from `web/test/gfx_look.mjs` (Full edition, 960 × 540 window, software drawing, which draws the scene at about 40 % of the window: the pictures are soft for that reason, before and after alike): `street_noon` (day street), `street_dusk` (sunset), `street_night` (night street with shops and neon), `street_rain` (rain, wet road), `car` (a car close-up), `harbour` (new: over the bay looking back at Downtown).

| # | Where | Files |
| --- | --- | --- |
| 8.1 | All 24 pictures (6 views × Medium/Ultra × before/after) | scratchpad `shots/gfx_r19b_<level>_<view>.jpg` (before) and `gfx_r19a_<level>_<view>.jpg` (after) |
| 8.2 | Committed, small (480 × 270) | `web/test/shots/r19/before_ultra_street_rain.jpg`, `after_ultra_street_rain.jpg`, `before_ultra_car.jpg`, `after_ultra_car.jpg`, `before_ultra_harbour.jpg`, `after_ultra_harbour.jpg` |

| # | View | What changed (seen on these pictures) |
| --- | --- | --- |
| 8.3 | Rain, wet road (Ultra) | Shop fronts and their colours show in the wet road and on the glass; road sheen a little stronger near the kerb |
| 8.4 | Car close-up (Ultra) | Street and shop colours on the paint's clear coat; small contact shadow under the car; road at a slant sharper (16x filtering) |
| 8.5 | Harbour (Ultra) | The sea's near water picks up the shore and towers where they are on screen |
| 8.6 | Night street | Lamps, windows and neon as before; with the extra lights the pavement in front of lit signs and the road ahead of traffic is lit (turned down after a first test washed the pavement out) |
| 8.7 | Medium | Nearly identical to before when dry (by design: Medium's new work is the shafts and, only in rain, reflections) |

Light shafts were confirmed running with `r19probe.mjs` (day, Ultra) but do not show strongly in these views: the sun is behind the camera at noon and below the horizon in the "dusk" view. (Needs Discussion: a view facing a low sun through palms for the next round's picture set.)

## 9.0 What could not be verified

| # | Item | Why |
| --- | --- | --- |
| 9.1 | Real graphics-card cost of each new pass | No graphics card here; only software drawing |
| 9.2 | 200 % supersampling at 1080p | The software renderer runs out of memory at that size (as in round 8) |
| 9.3 | How the probe and screen reflections look on the real HD assets | The HD edition is on another branch |

## 10.0 Open Questions

| # | Question | |
| --- | --- | --- |
| 10.1 | Should Temporal HQ become the default upscaler at High and Ultra (it is a little sharper and steadier, costs about the same)? | (Needs Discussion) |
| 10.2 | The local probe redraws a cube face every 3rd/4th frame while moving (about the cost of the wet-road mirror, on those frames). Keep it at High, or Ultra only? | (Needs Discussion) |
| 10.3 | Contact shadows and soft shadows are only at High and Ultra. Offer them at Medium on Iris Xe class laptops? | (Needs Discussion) |
| 10.4 | Which colour look should be the default: Natural (unchanged) or Warm "Miami"? | (Needs Discussion) |
| 10.5 | The "reactive" anti-aliasing for particles is worked out from the colour (particles write no depth). A true per-particle mask would need every particle material changed (another session's materials) | (Needs Discussion) |
| 10.7 | `baked_light.mjs` compares draw calls with the bake on and off. It already failed once on the before-build (65 / 64 at night); after this round it fails 3 times by 2 to 5 draw calls, and the after run had streamed in four times as many buildings when it measured. Most likely the test measures before streaming has settled, and the slower software frames of the new passes change how far it has got; not proven. Re-run on a graphics card, or make the test wait for streaming to finish | (Needs Discussion) |
| 10.6 | The extra lights reach the materials that use the game's lighting chunk (buildings, roads, cars, props with it); a few plain three.js materials (some props, terrain kit pieces) do not get them | (Needs Discussion) |
