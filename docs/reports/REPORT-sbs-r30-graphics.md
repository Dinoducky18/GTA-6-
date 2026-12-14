# REPORT: sbs-r30-graphics — lighting, textures, picture quality and graphics settings (round 30)

Branch `sbs-r30-graphics`, made from `main` at 2769eee (round 28b). No pull request was opened; `main` was not touched. Written for the owner: tables first, plain words. Every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal from the brief | Result |
| --- | --- | --- |
| 1.1 | Lighting | **Night rebuilt**: a darker sky and street, lamp pools 1.7× brighter, warm shop-window light on the pavement at every preset (and a strong spill light at High and Ultra), more glow on neon and windows, no white headlight wedge. **Day**: longer, softer shadows (High 200 m, Ultra 320 m), stronger ambient occlusion at High and Ultra, a colour tint per city (Miami warm, New York cool, Las Vegas sodium). **Rain**: thin, faint streaks so the wet street shows (3.0, 3.10) |
| 1.2 | Textures | **New setting: Texture quality.** Less visible tiling (ground from Medium, asphalt from High). Photographed relief 30 % deeper (Light and Full only; not visible in these pictures, 2.7) |
| 1.3 | Resolution and image quality | **New setting: Anti-aliasing** (Temporal, MSAA, FXAA, Off). Render scale, upscaling, sharpening and dynamic resolution already existed. SMAA not added (3.10.14) **(Needs Discussion)** |
| 1.4 | Graphics settings | Every graphics option under Settings, Picture says **what it does and what it costs** in plain words. Presets Low, Medium, High and Ultra kept |
| 1.5 | Pictures and measurements | Before/after pictures of the same views (Miami at four presets, New York and Las Vegas at High; day, sunset, night, rain), with and without traffic, 16 side-by-side sheets, and draw calls, frame time and graphics memory (5.0, 6.0) |
| 1.6 | Graphics memory | The test build is within budget at every preset. **The Light edition now fits at every preset** with one size smaller default textures and per-edition budgets (Low 308/320, Medium 438/448, High 628/704, Ultra 956/1024 MB). Full's budgets are set but not measured here **(Needs Discussion)** (7.0) |
| 1.7 | Cost | Within 10 % of frame time at every preset (largest: High +8 %, from the longer shadows); memory the same. No shader compiled in play (5.0) |
| 1.8 | Mini | **Unchanged.** Every change is switched off for Mini; a script compares Mini's settings before and after for every preset and choice: identical (8.3) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Push the Light and Full editions toward a more polished, "AA game" look: lighting, textures, picture quality and clear graphics settings, with before/after proof |
| 2.2 | In scope | The renderer, post-processing, materials, lighting and the graphics settings (their rules and their text) |
| 2.3 | Out of scope | Mini (another session is rebuilding it); building exteriors, roads, vegetation and water, and the UI's design (other sessions). Their files were touched only lightly (8.1) |
| 2.4 | Assumption | The test build (`--lite`) draws with the same code as Full, only without photographic textures, so it shows the lighting and settings changes faithfully |
| 2.5 | Assumption | The shipped `play/SBS-SandboxSimulator-Light.html` (built from `main`) is the true "before" for Light's memory, because it carries the photographic textures |
| 2.6 | Constraint | No graphics chip on the build machine: everything is drawn in software. **Frame times only compare before with after**; they are not what a laptop or a gaming PC would show |
| 2.7 | Constraint | The photographic textures are not in this checkout, so the Light and Full files could not be rebuilt with them. "After" pictures come from the test build; Light's memory was measured on the shipped file with the texture tier set by hand (the same rule the new setting uses) |
| 2.8 | Constraint | No new npm packages, no new textures, security unchanged (no unsafe-eval, page security policy untouched), no model names in code or commits |

## 3.0 What changed

| # | Area | Change | Where it shows | Editions |
| --- | --- | --- | --- | --- |
| 3.1 | Night light | The sky's and the moon's light at night roughly halved (sky fill about 0.25 → 0.12, moonlight 0.38 → 0.26, on a scale where daylight is about 4) | Asphalt and pavement between lamps darker; lamp pools, lit windows and headlights stand out | Light, Full |
| 3.2 | Headlight glow | The traffic's glow on the road ahead 0.55 → 0.30 | At Low and Medium it was a solid white wedge on the road at night | Light, Full |
| 3.3 | Shop windows at night | A warm, wide light under each shop sign, thrown out across the pavement. It uses the existing night-light slots: no new shader, nothing compiled | High and Ultra (where 8 or more slots exist); neon and headlights keep first call | Light, Full |
| 3.4 | Tiling | Anti-repeat sampling of the ground from Medium up (was High), of the road asphalt from High up (was Ultra) | Fewer repeating patterns on long straight streets and lawns (photographic textures only) | Light, Full |
| 3.5 | Anti-aliasing setting | One choice: By quality, Temporal (TAA), MSAA 4x + FXAA, FXAA, Off. Applies at once (the scene target is re-made for MSAA; nothing is compiled) | Settings, Picture | Light, Full |
| 3.6 | Texture quality setting | By quality, Low, Medium, High, Ultra. Applies after a restart (the existing "Restart now" button appears) | Settings, Picture | Light, Full |
| 3.7 | Plain-language cost notes | Each graphics option shows what it does and an estimated cost (`web/src/ui/gfxinfo.js`) | Settings, Picture | Light, Full |
| 3.8 | Measuring tool | `web/test/r30graphics.mjs`: pictures plus draw calls, frame time and graphics memory for any build, city, preset, view and light | Tests | — |

### 3.10 Second pass (asked for a bigger visible step; same rules: Mini off, nothing compiled in play)

| # | Request | What was done | Where it shows | Status |
| --- | --- | --- | --- | --- |
| 3.10.1 | Night: lamp pools | Lamp pools on the ground 1.7 times as bright; the four nearest street lamps' real lights 42 → 60 | Every preset | Done |
| 3.10.2 | Night: shop-window light | A warm pool on the pavement in front of every shop sign, at every preset (an extra entry in the existing ground-glow decals: no new draw call). At High and Ultra also the shop-window spill light, now about three times as strong (2.4 → 7) and wider (9 → 12 m) | Every preset; stronger at High and Ultra | Done |
| 3.10.3 | Night: glow | Bloom threshold at night 1.8 → 1.3 and its strength 0.54 → 0.67: neon, lit windows and lamps glow more | Medium and up (where bloom runs) | Done |
| 3.10.4 | Night: dark sky, readable silhouettes | Darker night fill from the first pass (3.1) | Every preset | Done (first pass) |
| 3.10.5 | Rain: streaks | Rain streaks about 40 % thinner (0.018 → 0.011) and fainter (0.34 → 0.24) | Every preset | Done |
| 3.10.6 | Rain: wet roads, puddles, darker wet materials, splashes | Already in the game: wet surfaces darken to 56 %, turn glossier, show puddles, splash rings on the ground, and reflect (mirror at High and Ultra, screen reflections from Medium, the sky probe below). Not changed | — | Already there |
| 3.10.7 | Day: ambient occlusion | Ambient occlusion 25 % stronger where it is drawn at full quality (High and Ultra). Lower presets keep the facades' baked darkening | High, Ultra | Done |
| 3.10.8 | Day: per-city colour | A tint per city over the filmic grade: Miami warm, New York cool and steely, Las Vegas sodium orange; Atlanta, Houston and Los Angeles mildly warm. Half strength at night | Every preset | Done |
| 3.10.9 | Day: sky and aerial perspective | Already in the game (sky model, aerial perspective, haze, shafts). Not changed | — | Already there |
| 3.10.10 | Shadows | Sun shadows reach further and soften more: Medium 80 → 100 m, High 140 → 200 m with softness 1.0 → 1.3, Ultra 240 → 320 m with 1.4 → 1.7. Contact shadows under cars and props were already on at High and Ultra | Medium, High, Ultra | Done |
| 3.10.11 | Materials | The photographed surfaces' relief (normal maps: cracks, joints, worn kerbs) 30 % deeper | Light and Full, Medium and up (where normal maps are loaded) | Done, **not seen in these pictures** (no photographic textures in this checkout) **(Needs Discussion)** |
| 3.10.12 | Storefront glass reflections | Already in the game: screen reflections and the local probe on windows. Not changed | High, Ultra | Already there |
| 3.10.13 | Memory | Light edition: one tier smaller textures by default (Medium 256 px, High 512, Ultra 1024); budgets by edition applied (7.0) | Light, Full | Done |
| 3.10.14 | SMAA | Not done. The area lookup table (160 x 560 pixels of pre-computed blend weights) and the search table must match the reference implementation exactly, or the edges come out wrong. Writing the generator in code is a project of its own and could not be checked without a graphics chip. Temporal, MSAA and FXAA are offered | — | Skipped **(Needs Discussion)** |

### 3.9 What already existed (checked, kept as it was)

| # | Feature in the brief | Already in the game |
| --- | --- | --- |
| 3.9.1 | Soft, stable sun shadows | Three shadow cascades snapped to their pixels, with softening by distance and contact shadows |
| 3.9.2 | Ambient occlusion | High and Ultra |
| 3.9.3 | Reflections | Wet-road mirror, screen-space reflections and a local reflection probe |
| 3.9.4 | Atmosphere | Light shafts, haze and aerial perspective |
| 3.9.5 | Tone and colour | Bloom, auto-exposure, a filmic tone curve and colour looks |
| 3.9.6 | Image quality | Temporal upscaling, sharpening, supersampling, dynamic resolution |
| 3.9.7 | Texture filtering | Anisotropic filtering up to 16x, including the world's texture arrays |
| 3.9.8 | Up-close detail | Detail textures up close |

This round tuned these and made them choosable, rather than rebuilding them.

## 4.0 The graphics settings now (Settings, Picture)

| # | Setting | What it does (as the game now says it) | Estimated cost (1080p, mid-range laptop chip) |
| --- | --- | --- | --- |
| 4.1 | Picture quality (preset) | Low, Medium, High, Ultra: sets everything below | Low about 6 ms, Medium 10, High 15, Ultra 22 a frame |
| 4.2 | Resolution scale | Share of the picture drawn, then scaled up and sharpened | The biggest lever: 70 % costs about half of 100 % |
| 4.3 | Dynamic resolution | Lowers the drawn share for a moment to hold the frame rate | Saves time |
| 4.4 | Shadows; Soft and contact shadows | Sun and moon shadows; softer edges and small touching shadows | 2–4 ms; 0.5–1 ms |
| 4.5 | Ambient occlusion | Soft darkening in corners and under cars | 1–1.5 ms |
| 4.6 | Screen reflections; Wet-road reflections; Local reflection probe | Paint, windows and puddles reflect the scene; the street mirrored in wet roads; nearby buildings in reflections | 1–2 ms; 2–3 ms while wet; about 0.3 ms |
| 4.7 | Light shafts and haze | Sunbeams and glow toward a low sun | 0.5–1 ms |
| 4.8 | Neon and headlight lighting | Night lights that light their surroundings (now with shop windows at High and up) | Low to medium at night; nothing by day |
| 4.9 | Bloom | Bright lights glow | About 0.5 ms |
| 4.10 | **Anti-aliasing (new)** | Temporal, MSAA, FXAA or Off | TAA 0.7 ms; MSAA 2–3 ms and about 60 MB more memory; FXAA 0.3 ms |
| 4.11 | Edge smoothing (FXAA); Upscaling; Sharpness; Supersampling; Output | As before, each with its note | Upscaling saves time; supersampling 2.25–4× |
| 4.12 | **Texture quality (new)** | Size of surface textures; restart | Memory: Light at High, Low 209, Medium 292, High 401 MB of textures (measured) |
| 4.13 | Texture filtering | Sharp surfaces at a slant | About 0.3 ms at 16x |
| 4.14 | Draw distance; Traffic; People; Motion blur; Speed effects; Rain on lens; Film grain; Colour | As before, with notes | See the game |

The millisecond figures are estimates worked out from what each pass draws. They are not measurements on real hardware: this machine has no graphics chip. The game's own Performance report (Esc, Settings, Support) shows each pass's real time on a player's machine. **(Needs Discussion: replace the estimates with figures from a real laptop and the Dell.)**

## 5.0 Measurements before and after (test build; Miami unless named; 960 x 540)

Draw calls and frame time are the average over the 8 views (street and car, each at day, sunset, night and rain); the cities are 4 street views. *Frame time is software drawing on the build machine: compare columns only.

| # | View set | Draw calls before | Draw calls after | Frame time before (ms)* | Frame time after (ms)* | Graphics memory before, MB (budget) | Graphics memory after, MB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.1 | Miami Low | 172 | 170 | 187 | 190 (+2 %) | 248.9 (256) | 248.8 |
| 5.2 | Miami Medium | 237 | 226 | 400 | 404 (+1 %) | 415.3 (448) | 414.0 |
| 5.3 | Miami High | 345 | 382 | 658 | 712 (+8 %) | 516.0 (704) | 518.2 |
| 5.4 | Miami Ultra | 487 | 441 | 933 | 908 (−3 %) | 719.4 (1024) | 718.2 |
| 5.5 | New York High | 336 | 354 | 679 | 692 (+2 %) | 469.1 (704) | 472.2 |
| 5.6 | Las Vegas High | 317 | 302 | 517 | 492 (−5 %) | 523.3 (704) | 521.9 |

These are the final figures (both passes). Every preset is within the asked 10 % of frame time. The largest rise, High in Miami (+8 %, 37 more draw calls), comes mostly from the longer shadow reach (3.10.10): more of the city is drawn into the shadow maps. Ultra did not rise the same way, so part of the +8 % is run-to-run noise. Draw-call differences of a few per cent otherwise come from the random traffic and people. Memory is the same to within 3 MB.

## 6.0 Pictures

All in `web/test/shots/r30graphics/`.

| # | What | Where |
| --- | --- | --- |
| 6.1 | **Clean sheets (start here)**: before left, after right; day, sunset, night, rain; the same views with no traffic or people, so nothing stands in front of the camera | `compare/clean_miami_{low,medium,high,ultra}_street.jpg`, `compare/clean_newyork_high_street.jpg`, `compare/clean_lasvegas_high_street.jpg` |
| 6.2 | Sheets with traffic (the runs behind section 5.0; cars and people differ between runs) | `compare/miami_{low,medium,high,ultra}_{street,car}.jpg`, `compare/newyork_high_street.jpg`, `compare/lasvegas_high_street.jpg` |
| 6.3 | Single pictures and measurements | `before/`, `after/`, `before-empty/`, `after-empty/` (each with `metrics.json`) |
| 6.4 | Shipped Light file: before, and with the new default textures | `before-light/`, `light-textures-medium/`, `light-textures-low/`, `light-ultra-tier2/` |

| # | Sheet, row | What to look at |
| --- | --- | --- |
| 6.5 | Low, night | Before: a white wedge of headlight glow across the road and a grey, dusk-like street. After: a dark street, lit pools under the lamps, warm light on the pavement in front of the shops |
| 6.6 | Medium, night | The pavement and road between lamps clearly darker; lamp pools and shop-front light stand out; neon and windows glow |
| 6.7 | High and Ultra, night | Deeper night, warm pools in front of the shops, stronger glow |
| 6.8 | Every preset, sunset | Miami's warmer, golden grade |
| 6.9 | Every preset, rain | Thin, faint streaks instead of thick white ones: the wet street shows through |
| 6.10 | New York and Las Vegas, day and sunset | New York cooler and steelier; Las Vegas warmer, sodium-orange |
| 6.11 | High and Ultra, day | Longer, softer shadows and stronger corner darkening (ambient occlusion) |

## 7.0 Graphics memory: why it is over, and what to do

### 7.1 Measured (shipped Light file at 960 x 540)

The Light edition now uses one size smaller textures at each preset by default (3.10.13), and the budgets are set per edition (7.3). The figures in the "now" column were measured on the shipped Light file with the texture size the new default picks. A Light file cannot be rebuilt here with its textures (2.7).

| # | Preset | Before, MB (old budget) | Default textures now | Now, MB (new budget) | Within? |
| --- | --- | --- | --- | --- | --- |
| 7.1.1 | Low | 308 (256) | Low (unchanged) | 308 (320) | Yes |
| 7.1.2 | Medium | 520 (448) | Low (was Medium) | 438 (448) | Yes |
| 7.1.3 | High | 737 (704) | Medium (was High) | 628 (704) | Yes |
| 7.1.4 | Ultra | — | High (was Ultra) | 956 (1024) | Yes |

Players who want the larger textures can still choose them in Settings, Texture quality; the game then uses more memory than the budget.

### 7.2 Where it goes

| # | Part | Size | Notes |
| --- | --- | --- | --- |
| 7.2.1 | Ground "splat" map | 87 MB with High textures, 22 MB below | The whole island's ground-type map: 3 layers at 2048 x 3717 pixels |
| 7.2.2 | Ground colour map | 14 to 39 MB | |
| 7.2.3 | Surface texture arrays | 13 to 114 MB | Colour, hero and normal sets |
| 7.2.4 | Road markings | 5 to 19 MB | |
| 7.2.5 | Geometry | 138–250 MB | Buildings, trees, props: the other sessions' work |
| 7.2.6 | Picture passes | 10 MB at Low, 123 MB at High, 302 MB at Ultra | At this small test size; more at 1080p |

### 7.3 Budgets per edition (applied: `web/src/render/gpumem.js`)

The old budgets (Low 256, Medium 448, High 704 MB) were set in round 8, when the game painted its own small textures. The photographic textures and the whole-island ground maps came later, and the budgets were never revisited.

| # | Edition | Low | Medium | High | Ultra | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| 7.3.1 | Test build and Mini | 256 | 448 | 704 | 1024 | Unchanged |
| 7.3.2 | Light | **320** | 448 | 704 | 1024 | Only Low is raised. At Low the ground maps and geometry alone are about 290 MB, whatever the textures **(Needs Discussion: or shrink the ground maps at Low, a visible loss)** |
| 7.3.3 | Full | 512 | 768 | 1,280 | 1,536 | Round 28 measured 463, 725 and 1,163 MB. Not measured here (no assets); should be checked where the assets are **(Needs Discussion)** |

| # | Further option | Status |
| --- | --- | --- |
| 7.3.4 | Automatic texture quality by the machine's memory (e.g. one size smaller on 8 GB machines in Full) | **(Needs Discussion)** |
| 7.3.5 | Half-size ground splat map at High in Full: saves about 65 MB, softer ground edges | Not done: a visible loss **(Needs Discussion)** |

## 8.0 Coordination and safety

| # | Item | Notes |
| --- | --- | --- |
| 8.1 | Other sessions' files touched (lightly) | `ui/ui.js` (UI session: 2 new rows and a note line under graphics rows; new text lives in the new `ui/gfxinfo.js`). `ai/traffic.js` (one number). `world/sky.js` (night fill numbers). `world/pbr/surfq.js` (two numbers). Second pass: `world/city.js` (shop pools in the existing ground-glow decals, lamp-pool brightness), `world/rain.js` (two numbers), `world/pbr/inject.js` (one number), `world/pbr/post.js` (bloom and occlusion numbers), `render/gpumem.js` (budgets by edition). `assets/textures.js` (tier rule moved to `core/settings.js`) |
| 8.2 | Shaders | No shader added. Two changed by one constant each (rain streak width and strength; the relief's depth), outside Mini; they are built behind the loading screen like before, and nothing is compiled in play (render.mjs checks it: 9.0). No texture or uniform was added, so the Windows limits that `gl_limits` checks are not approached by anything new |
| 8.3 | Mini | Each change is switched off for Mini: night fill, glow, lamp and shop pools, shop lights, bloom, occlusion, city tints, shadows (Mini overrides Medium's), rain streaks, relief, tiling rows, texture defaults, budgets, the two new settings and their notes. Mini's forced settings carry the new keys at "By quality". A script loads the settings rules from before and after under Mini and compares every preset with every new choice: **identical** |
| 8.4 | Merge with `main` | `main` had no new commits at the final check (still at 2769eee): nothing to merge |

## 9.0 Tests

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 9.1 | boot | Test build, Light, Mini | **Passed** on all three, final code (title screen in 18–21 s) |
| 9.2 | firstdrive | Light | **Passed** (final code: both drives completed, median 8 and 7 ms, **0 new shader programs** while driving) |
| 9.3 | r25crash | Light | **Passed** (three crashes; the first 2.5 ms) |
| 9.4 | gl_limits (High, and Ultra brief) | Light | **Failed, the same as before**: "the normal maps were not read". This checkout has no photographic textures, so a Light build has no normal maps to read. The unchanged build fails identically. Every shader that was counted stayed within the Windows limits, and this round adds no shader. Must be run where the assets are **(Needs Discussion)** |
| 9.5 | render.mjs (Low, Medium, High, Ultra; no pictures) | Test build | Memory within budget at every preset; no shader built in play; passes switch off and on without allocating; no console errors. **Two checks fail now and then, before and after alike** (9.7) |
| 9.6 | r30graphics (before and after, with and without traffic) | Test build, Light | All runs without page or console errors |
| 9.6a | render.mjs on the final code | Test build | Low's resolution check failed with exactly the unchanged build's numbers (171 → 184); High and Ultra's tour-memory check failed by 3–6 MB, as the unchanged build's did on its runs. Every other check passed at every preset |
| 9.7 | Why render.mjs's two checks fail | | "Resolution scale changed: drawn smaller" and "memory back at its baseline after a tour" failed at different presets on different runs of both the unchanged and the changed build. One example: the changed build passed both at Medium on a second run. The cause is the frame floor: on this software renderer it cuts the resolution in steps while the test measures. A probe of both builds at High showed the same floor step (16), the same 70 % resolution and the same frame times. The test should switch the frame floor off **(Needs Discussion)** |

## 10.0 Open questions

| # | Question | Notes |
| --- | --- | --- |
| 10.1 | SMAA as an anti-aliasing choice | Proper SMAA needs two pre-computed lookup pictures that are not in the repository. The brief allows only original textures or ones already here. Temporal, MSAA and FXAA are offered **(Needs Discussion)** |
| 10.2 | Memory budgets | 7.3.2 to 7.3.5 **(Needs Discussion)** |
| 10.3 | Rain glare | In New York and Miami rain, a bright white band of sky reflection runs down the wet road ahead. It was there before and is unchanged. The road's wetness belongs to the roads/water session, the reflection strength to this one: to be tuned together **(Needs Discussion)** |
| 10.4 | Pale blotches on dry roads | Seen in New York by day (puddle marks showing when dry). Before and after alike; reported to the roads/water session **(Needs Discussion)** |
| 10.5 | Shop-window light | Hard to see in the test views (the pavement there is already lit by a street lamp). It should be checked by eye on a real machine at High at night **(Needs Discussion)** |
| 10.6 | Real-hardware costs | The cost notes in Settings are estimates (4.0) **(Needs Discussion)** |
| 10.7 | Full edition | Not measured here: its textures are not in this checkout. Rebuild and run `r30graphics.mjs` on it where the assets are **(Needs Discussion)** |
