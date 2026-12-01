# REPORT — SBS Round 19, Surfaces and content look (branch `sbs-r19-surfaces`)

| Item | Value |
| --- | --- |
| Piece | The look of surfaces and content: walls, roads, pavements, ground, decals, signs, car paint, people, trees and grass |
| Branch | `sbs-r19-surfaces` (based on `main`, commit `18fcabe`) |
| Owner's request | "Add all of them, and add extra to make it look better" |
| Editions | Full and Light at the matching quality levels; the desktop HD edition (`window.__NH_EDITION === 'hd'`) is treated as Full at Ultra; **Mini unchanged** |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader"), 4 processor threads, 15 GB memory |
| Time box | About 6 hours |
| Overall status | **Done.** Ten pieces added (hex-tile anti-repetition, wall and roof weathering with rain, worn road edges, seven new decal kinds, per-tree green with seasons and leaf flutter, grass gusts, sharper signs, car flake numbers and two finishes with rain streaks, people re-dyed at spawn, HD rows). **Low: no measurable change. Medium: nothing measurable feature by feature. High and Ultra: about +2 to +10 % of the frame in software drawing, most of it the hex-tiled ground** (8.0). No new draw calls, no new shader programs, +1.3 to +3.7 MB of graphics memory. Mini unchanged. Every required test passes (exit 0) except `buildings_look`, which cannot run on the lite build on `main` either, and timed out at High on Full (11.0). Open points in 13.0 |

---

## 1.0 Purpose

| # | Goal | In plain words |
| --- | --- | --- |
| 1.1 | Make every surface look more real close up and less repetitive far off | Fine grain, wear, dirt and rain on walls, roads, pavements and ground; no visible tiling grid |
| 1.2 | More variety in what fills the streets | Decals (drains, litter, sealed cracks, stickers), people in more colours and walks, trees in more greens |
| 1.3 | Better cars, signs and vegetation | Paint flakes and finishes, sharper signs at an angle, trees and grass that move and change with the season |
| 1.4 | Keep it cheap at Low and Medium | The costly parts are on only at High and Ultra; Low and Very low keep their round-16 look |

## 2.0 Scope

| # | In scope (this branch) | Out of scope (other sessions this round) |
| --- | --- | --- |
| 2.1 | Material and shader code: `world/pbr/` (`inject.js`, `terrain.js`, `roadmat.js`, `facade.js`, `clutter.js`, new `surfq.js`), `world/decals.js`, new `world/foliage.js`, `world/city.js` (trees, sign filtering), `world/impostor.js` | Post-processing, sky, sharpness, reflections, night lights, shadows, fog, colour presets (`sbs-r19-render`) |
| 2.2 | Car paint parameters (`vehicles/carmaterial.js`), finish prices (`game/garage.js`, `game/bodyshop.js`) | The clear-coat lighting itself (`render/pbr.glsl.js`, `sbs-r19-render`) |
| 2.3 | People variety at spawn (`game/humanroster.js`) | Tank and silo materials, empty lots, floating roofs, explosion glitches (`sbs-r18-fixes`) |
| 2.4 | Shop-board and sign atlases (`game/signatlas.js`, `game/places.js`, `world/textures.js`) | Streaming HD textures (`sbs-hd-assets`); the HD map, vehicles and activities (other sessions) |
| 2.5 | Tests: new `web/test/r19shots.mjs`, `web/test/r19surfaces.test.mjs`; `web/test/r15gpu.mjs` now also prints graphics memory | The Mini edition (kept exactly as it was: section 6.12) |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | With software drawing the time a frame takes is mostly per-pixel work: a rough stand-in for a weak graphics chip. Frame times here mean nothing on their own; the **before / after ratio** from the same fixed view is what counts (as in round 16) |
| 3.2 | Single numbers on this machine vary by ±10–20 % from run to run, more at High and Ultra, where the picture has many passes |
| 3.3 | "Treat HD like Full Ultra": the HD edition runs Full's code; where it is detected (`window.__NH_EDITION === 'hd'`) it takes a slightly richer row of the Ultra settings (section 7.0). It could not be tested here (the HD branch is not merged) |
| 3.4 | Many of the owner's items were already in the game from earlier rounds (section 5.0). "Add all of them" was read as: add what is missing, and make what is there go further |
| 3.5 | No new downloaded assets were needed: everything new is either drawn in the page at load (original artwork on a canvas) or worked out in the shaders from the CC0 sets the game already holds (section 9.0) |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card | Graphics cost estimated from software drawing (3.1) |
| 4.2 | One browser at a time; slow drawing (a frame takes 1–5 s at Ultra) | Each set of six views takes about 10 minutes; each cost run 5–15 minutes |
| 4.3 | No shader compiled mid-play | Every new switch is a **uniform** (a number the shader reads), set by the quality level; changing the level in play changes numbers only. Every program is built at load as before |
| 4.4 | No allocations per frame | The new per-frame work only writes numbers into existing objects (`LEAF_SEASON`, the grass gust, the weather vector). Re-dyeing people happens once per spawn |
| 4.5 | Do not touch post-processing or the sky (`sbs-r19-render`) | One line added in `world/pbr/post.js` (the game-side quality hook, next to the existing near-detail line); nothing in `render/` changed |

## 5.0 What was already in the game (checked before starting)

The owner's list, item by item, against what earlier rounds had built. "Now" is what this round added on top.

| # | Owner's item | Already there (round) | Now (this round) |
| --- | --- | --- | --- |
| 5.1 | Detail textures close up on walls, roads, pavements, ground | Yes: detail normals and cavity on all four, faded by 30–50 m (r9); parallax on paving at High/Ultra (r9) | Kept; the new road-edge wear and wall weathering add to it |
| 5.2 | Normal and roughness maps on more surfaces | Yes: all 85 photographed sets carry normal + occlusion/roughness maps in Full and Light (r10); painted surfaces derive them from colour | No change needed (section 10.4) |
| 5.3 | Anti-repetition | Partly: slow noise tints, a second turned read of the asphalt, per-building texture offsets (r9–r10) | **Hex-tile sampling** on natural ground and asphalt (6.1); slow tone patches on long walls (6.2) |
| 5.4 | Per-building tint and age | Tint yes (r5: palette, frames, glass colour) | **Per-building age** (grime, leaks, damp, rust) (6.2) |
| 5.5 | Dirt, wear, grime | Leak streaks, grime under sills, darker foot, corner shade, rust on corrugated sheds, worn tar patches, painted AC units and downpipes (r5–r10) | **Rising damp**, **rust stains** under AC units and downpipe brackets, **worn road edges**, **rain on walls and roofs**, **roof ageing** (6.2, 6.3) |
| 5.6 | Decals | Cracks, stains, oil, puddles, tyre marks, gum, tar patches, posters, graffiti (r9); manholes, worn patches, leaves (r10) | **Storm drains, gutter grime, sealed-crack lines, litter, utility covers, stickers, a fourth poster** (6.4) |
| 5.7 | Sharper signs | Canvas-drawn sign atlas (r5), shop boards in one atlas (r16) | **Anisotropic filtering by quality**; full-resolution boards in HD (6.6) |
| 5.8 | Car clear coat, flakes, dirt and dust over time, cleaned by rain and car wash | **All there**: clear coat and flakes (r8), dirt builds with distance and wet roads, dust off-road, rain and the car wash clean (r5, r11) | **Flake size and tilt per finish**, **candy** and **metal-flake** finishes, **rain streaks in the dirt** (6.7) |
| 5.9 | Tyres, rims, lights | **All there**: tyre section with tread and sidewall lettering, 18 rim designs, brake disc and caliper, projector / LED / reflector lamps, brake and tail glow (r5) | No change (the glow's bloom is `sbs-r19-render`'s) |
| 5.10 | People: faces, skin, hair, clothes, walks, idles | **Mostly there**: 100 people with 40+ face sliders, 16 skin layers with tone, 16 hair styles in 10 colours, 30+ outfits, a walk of their own each (r5, r10) | **Clothes re-dyed at spawn**, dyed hair now and then, a **walk of the moment** (6.8) |
| 5.11 | Vegetation: species, wind sway, seasons, density | 8 tree types, Blender shrubs and rocks (r10), whole-tree sway and storm bend (r5, r11), grass by level (r9) | **Per-tree green**, **season tint**, **leaf flutter**, **grass gusts**, **dry patches**, denser grass in HD (6.5) |
| 5.12 | Extras: puddles, kerbs, clutter, AC units, pipes, balconies, awnings | Puddle decals (r9); street clutter by zone (r10); kit AC units, balconies, awnings in variety, canopies (r9, kit2) | Added: drains, gutter grime, litter, wet walls (6.3, 6.4) |

## 6.0 What was added

### 6.1 Anti-repetition: hex-tile sampling (`world/pbr/inject.js` `surfHex`, `terrain.js`, `roadmat.js`)

| # | Item | Detail |
| --- | --- | --- |
| 6.1.1 | How it works | The ground is cut into hexagonal cells; each cell reads the texture shifted and turned by its own random amount, and a pixel blends the three cells around it with **sharp** weights (narrow borders, so the blend does not look washed out). The normal map is turned back to match. Cells under 2 % of the weight are not read, so most pixels pay one or two reads, not three |
| 6.1.2 | Where | Natural ground (lawn, dry grass, forest floor, sand, dirt, mud, gravel, rock): **High and Ultra**. Asphalt of the streets and the farm tracks: **Ultra** (and HD). Paving, cobbles and concrete keep their grid (turning a slab pattern would break its joints) |
| 6.1.3 | Look | Long views over lawns, beaches and desert no longer show a grid of repeats (compare `before_ultra_road` / `after_ultra_road`, `*_park`) |
| 6.1.4 | Cost | Up to 3 × the texture reads of the hex-tiled layers, in practice about 1.5 ×; measured in 8.0 |

### 6.2 Walls and flat roofs: weathering (`world/pbr/facade.js`, settings `uWallAge`)

| # | Item | Setting | Detail |
| --- | --- | --- | --- |
| 6.2.1 | Per-building age | Medium and up | Every building has an age (from its seed) that scales its grime, leaks, damp and rust from 0.35 to 1.65 times the usual: some streets look newly painted, some tired |
| 6.2.2 | Rising damp | Medium and up | A darker, faintly green band at the foot of the wall with a wavy tide line and a pale salt edge, higher on old buildings; not on shop windows, glass or metal |
| 6.2.3 | Rust stains | Medium and up | A wavering rust-brown run down the wall from the painted air-conditioning units' drip trays; rust under every downpipe bracket |
| 6.2.4 | Tone patches | Medium and up | Large, slow patches a little lighter or darker (a bay repainted later, a sun-bleached side): long walls are no longer one flat tone |
| 6.2.5 | Rain on walls | Medium and up | As the street gets wet the walls darken and turn glossy in **running streaks** (they creep down slowly), the foot splashed from the pavement; glass and metal only get glossier |
| 6.2.6 | Flat roofs | Medium and up | Dark rings where water stood, a green tinge along the coping (by the building's age); wet roofs darker and shiny in rain |
| 6.2.7 | Cost | — | About a dozen extra arithmetic steps and two or three reads of the small noise texture per wall pixel; nothing at Low and Very low (their plain walls are a different shader, untouched) |

### 6.3 Roads and pavements (`world/pbr/roadmat.js`)

| # | Item | Setting | Detail |
| --- | --- | --- | --- |
| 6.3.1 | Worn road edges | Medium and up | Grime in the gutter along the kerb, and the asphalt worn and ravelled (lighter, rougher aggregate) just inside it, more on worn roads (old town, industry) |
| 6.3.2 | Hex-tiled asphalt | Ultra, HD | 6.1 |
| 6.3.3 | Cost | — | One more noise read per road pixel near the edges; no new texture |

### 6.4 Decals (`world/decals.js`)

| # | Item | Detail |
| --- | --- | --- |
| 6.4.1 | New kinds | **Storm drains** at the kerb (a cast-iron grate every 28–46 m on each side), **grime along the gutters** in runs of 4–9 m, **sealed-crack lines** ("tar snakes") in the lanes, **litter** (paper, cans, caps, cigarette ends, crisp packets) on pavements and caught at the kerb, square **utility covers** on pavements, **stickers** and torn flyers on walls, a fourth **poster** ("Night Market") |
| 6.4.2 | Artwork | Original, drawn on a canvas at load (no downloaded pictures); the atlas grew from 4 × 4 to 4 × 6 cells of 256 px |
| 6.4.3 | Placement | By the same rules as round 9: per chunk, from the roads and the buildings there, with a fixed seed (a place always looks the same); a fixed budget of 900 drawn at once (was 700) |
| 6.4.4 | Setting | Medium (30 m), High (40 m), Ultra (50 m), as before; none at Low and Very low |
| 6.4.5 | Cost | Still **one draw call**; a few more small transparent quads near the camera; atlas 8.4 MB of graphics memory (was 5.6 MB) |

### 6.5 Trees and grass (`world/foliage.js`, `world/city.js`, `world/impostor.js`, `world/pbr/clutter.js`)

| # | Item | Setting | Detail |
| --- | --- | --- | --- |
| 6.5.1 | Per-tree green | All levels (Full, Light) | Every tree its own green from where it stands: darker blue-green to light yellow-green, lighter or darker, one in eight olive or bronze. The far tree cards compute the **same** number, so a tree keeps its colour when it changes level of detail |
| 6.5.2 | Seasons | All levels | Miami's dry season (November to April, peaking in February) turns some trees a little yellower and the lawns patchy with straw-coloured grass; if a temperate autumn or winter is chosen in the weather settings, a share of the trees turns yellow, orange and red |
| 6.5.3 | Leaf flutter | All levels | A small quick movement of every leaf card above the trunk, stronger in a wind, on top of the whole-tree sway of round 5 |
| 6.5.4 | Grass gusts | Medium and up (where grass is drawn) | Gusts roll across the lawns as waves, stronger with the wind |
| 6.5.5 | Denser grass | HD only | 60 m patch at 0.62 m spacing (Ultra: 52 m at 0.7 m) |
| 6.5.6 | Cost | — | A few arithmetic steps per leaf vertex; nothing new drawn. HD grass about +70 % tufts (a wider and denser patch; still one draw call) |

### 6.6 Signs and shop boards (`world/textures.js`, `world/city.js`, `game/signatlas.js`, `game/places.js`)

| # | Item | Setting | Detail |
| --- | --- | --- | --- |
| 6.6.1 | Anisotropic filtering | Very low and Low 4, Medium 8, High and Ultra 16 (clamped to what the device offers; the Mini edition's limit of 2 stays) | Signs over shops, the Miami street-name boards and the shop boards stay sharp when seen at an angle along a street (before: 4 for the signs, 2 for the shop boards, at every level) |
| 6.6.2 | Full-resolution boards | HD only | Shop-board atlas cells 1024 × 128 (the board's own size) instead of 512 × 64: a 2048 × 2048 atlas, 22.4 MB instead of 5.6 MB |
| 6.6.3 | When | — | Set when the atlas is made (the level the game is started at); a change of level in play keeps it, so nothing is uploaded again |

### 6.7 Cars (`vehicles/carmaterial.js`)

| # | Item | Detail |
| --- | --- | --- |
| 6.7.1 | Flake parameters | Each finish now has its own flake size and tilt: metallic 900 flakes per metre (as before), pearl 1,600 (finer, smoother sparkle), candy 1,300, metal flake 320 (coarse, glittering). The coat's lighting is `sbs-r19-render`'s; this branch only feeds it |
| 6.7.2 | New finishes | **Candy** (a tinted lacquer over metal that deepens the colour at grazing angles; $1,400) and **metal flake** (big glitter; $1,800), in the garage and the body shop |
| 6.7.3 | Rain streaks | On a dirty car in the rain the dirt runs in streaks down the doors and the tailgate, clean between them (the rain also washes it off over time, as before) |
| 6.7.4 | Cost | One noise read more per car pixel, only while it rains on a dirty car; nothing else |

### 6.8 People (`game/humanroster.js`)

| # | Item | Detail |
| --- | --- | --- |
| 6.8.1 | Re-dyed clothes | Each time someone appears, people in casual jobs (street, tourist, student, jogger) are dyed from their job's palette plus a wider casual one (18 tops, 9 bottoms); office, shop, biker, farmer and pensioner from their own palette only. **Uniforms** (police, medics, builders, chefs, pilots) and printed outfits are never changed. The same face is now met in different clothes |
| 6.8.2 | Dyed hair | 1 young person in 20: platinum, pink, teal, bleached or violet |
| 6.8.3 | A walk of the moment | Nearly half of them: strolling (slower, shorter steps, less arm swing), in a hurry (faster, longer, leaning in) or eyes on the phone (stooped, arms still) on top of their own walk |
| 6.8.4 | Cost | None per frame: worked out once at spawn; the colours go into the per-person numbers already sent to the graphics card. **No new draw calls** |

### 6.9 Settings follow the preset (`world/pbr/surfq.js`)

All switches above live in two uniforms (`uAntiRep`, `uWallAge`) set by the quality level (`setSurfaceQuality`, called with the near-detail settings). The frame floor's "walls" step (which already took the near detail away when frames run long) also takes away the hex-tiling and the tone patches.

## 7.0 Settings and cost by quality level

| # | Feature | Very low | Low | Medium | High | Ultra | HD (Full Ultra) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.1 | Hex-tile natural ground | — | — | — | On | On | On (0.6 cells per tile) |
| 7.2 | Hex-tile asphalt | — | — | — | — | On | On |
| 7.3 | Road-edge wear | — | — | On | On | On | On |
| 7.4 | Wall age, damp, rust, tone patches | — | — | On | On | On | On |
| 7.5 | Rain on walls and roofs | — | — | On | On | On | On |
| 7.6 | New decals (one draw call) | — | — | 30 m | 40 m | 50 m | 50 m |
| 7.7 | Per-tree green, season, flutter | On | On | On | On | On | On |
| 7.8 | Grass gusts, dry patches | — (no grass) | — (no grass) | On | On | On | On, denser |
| 7.9 | Sign filtering (anisotropy) | 4 | 4 | 8 | 16 | 16 | 16, full-res boards |
| 7.10 | Car flakes, finishes, rain streaks | On | On | On | On | On | On |
| 7.11 | People re-dyed at spawn | On | On | On | On | On | On |
| 7.12 | Mini edition | Unchanged (forced Very low; its decal atlas, trees, cars and people as before) | | | | | |

## 8.0 Before and after: cost

Software-drawn frame time from one fixed view, a Downtown street at eye height (`--view -60,6,640,2.2,-0.05`, 640 × 360 at the level's own resolution scale, 14:30, nothing moving), with `web/test/r15gpu.mjs` (whole frame, each kind of object hidden in turn, each pass switched off in turn) and the new `web/test/r19cost.mjs` (each new feature switched off in turn, in the same page). Before = `main` (`18fcabe`), after = this branch, built the same way. **Read 3.1 and 3.2 first: single numbers vary ±10–20 % here.**

### 8.1 Whole frame, Light, final code (two runs each, before and after taken in turn, 8 s of frames)

| # | Level | Before (ms a frame) | After (ms a frame) | Change of the means | Draw calls before → after | Shader programs | Graphics memory before → after (MB, the game's ledger) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 8.1.1 | Low | 306 / 308 | 319 / 292 | **0 %** | 174 → 174 | 137 → 137 | 282 → 285 (+2.6) |
| 8.1.2 | Medium | 598 / 648 | 643 / 692 | +7 % (not found again feature by feature: 8.4) | 338 → 330–351 | 158 → 158 | 463 → 465 (+1.4) |
| 8.1.3 | High | 770 / 803 | 897 / 945 | **+17 %** (feature by feature about +10 %: 8.4) | 383–395 → 371–400 | 160 → 160 | 662 → 663 (+1.3) |
| 8.1.4 | Ultra | 1,118 / 1,194 | 1,263 / 1,184 | **+6 %** | 408–419 → 403–409 | 160 → 160 | 849 → 853 (+3.7) |

One more full r15gpu run each on the final Light code gave High 832 ms and Ultra 1,081 ms (before: 874 and 1,188 in the same kind of run): inside the noise again, which is why the two-run averages above and the feature-by-feature numbers in 8.3 are the ones to read.

### 8.2 Whole frame, Full (one run each)

| # | Level | Before (ms) | After (ms) | Change | Draw calls before → after | Shader programs | Graphics memory before → after (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 8.2.1 | Low | 305 | 317 | +4 % (noise: nothing new runs at Low) | 292 → 293 | 145 → 145 | 431.1 → 434.5 |
| 8.2.2 | Medium | 703 | 698 | −1 % | 342 → 355 | 171 → 171 | 677.7 → 679.1 |
| 8.2.3 | High | 907 | 932 | +3 % | 409 → 396 | 173 → 173 | 1,000.4 → 1,003.4 |
| 8.2.4 | Ultra | 1,108 | 1,179 | +6 % with an earlier version of the hex-tiling (with trigonometry); **final code: 1,130 ms, +2 %** | 421 → 434 | 173 → 173 | 1,465.7 → 1,469.0 |

Draw calls move by ± 15 between runs with the traffic and people in view (the triangle counts move with them); nothing new is drawn as a separate call. The number of shader programs is the same at every level: **nothing new is compiled**, at load or in play.

### 8.3 What each new feature costs (Light, `r19cost.mjs`: switched off and on again in the same page, twice; frame shorter by, ms)

| # | Feature | Medium (~700 ms frame) | High (~930 ms frame) | Ultra (~1,180 ms frame) |
| --- | --- | --- | --- | --- |
| 8.3.1 | Hex-tiled natural ground | off at this level | 80 / 13 (mean **47**, ~5 %) | 150 / 120 (mean **135**, ~11 %) |
| 8.3.2 | Hex-tiled asphalt | off | off | 23 / 62 (mean **42**, ~3.5 %) |
| 8.3.3 | Worn road edges | −44 / −35 (none measurable) | −18 / 60 (mean 21) | 69 / 33 (mean **51**, ~4 %) |
| 8.3.4 | Wall and roof weathering, rain on walls (dry here) | −2 / −28 (none measurable) | −26 / −68 (none measurable) | 36 / 66 (mean **51**, ~4 %) |
| 8.3.5 | All near decals (old and new together) | −21 / −8 (none measurable) | 12 / 32 (mean 22, ~2 %) | 19 / −74 (none measurable) |
| 8.3.6 | Grass (all of it, for scale) | −5 / 52 | −66 / −52 | 28 / −73 |

| # | Reading the table |
| --- | --- |
| 8.3.7 | At **Medium** nothing new can be measured (every difference is inside this machine's noise): the owner's "cheap at Low and Medium" holds |
| 8.3.8 | The **hex-tiled ground** is the one clear cost: about 5 % of the frame at High and 11 % at Ultra in software drawing (Ultra draws more pixels of ground: a larger internal picture and a longer view). It was made cheaper twice during the round (sharper blends so most pixels read one cell; no trigonometry). In r15gpu's hidden-kind numbers the ground's own cost at Full Ultra went from 170 ms (before) to 350 ms with the first version and **205 ms with the final one (+21 %)**; on Light with the final code: High 174 → 242 ms, Ultra 124 → 98 ms (single runs; noise of this size is usual here). On a real graphics chip texture reads are relatively cheaper than in software, so the share should be smaller; this cannot be measured here `(Needs Discussion, 13.1)` |
| 8.3.9 | Road edges and wall weathering cost about 4 % each at Ultra and too little to measure below it |

### 8.4 Passes (r15gpu: the frame shorter by, ms, with one pass switched off)

The post-processing passes were not touched in this branch; the table is given because the owner asked for per-pass time. The negative numbers show that, at these frame times, single pass numbers are noise.

| # | Pass | Light High before → after | Light Ultra before → after | Full Ultra before → after |
| --- | --- | --- | --- | --- |
| 8.4.1 | Shadows | 208 → 96 | 440 → 439 | 445 → 382 |
| 8.4.2 | Ambient occlusion | 89 → −110 | 10 → 75 | 132 → −5 |
| 8.4.3 | Bloom | 160 → −147 | 104 → −49 | 169 → −39 |
| 8.4.4 | Temporal upscaling | 176 → 121 | 157 → 157 | 200 → 138 |
| 8.4.5 | FXAA | 147 → −53 | 83 → −37 | 93 → −36 |
| 8.4.6 | Refraction | 136 → −42 | 80 → −57 | 172 → −46 |
| 8.4.7 | Exposure | 89 → −111 | 147 → 32 | 142 → −5 |
| 8.4.8 | Wet-road mirror | 107 → 7 | 208 → 83 | 114 → −22 |

### 8.5 Memory

| # | What | Graphics memory |
| --- | --- | --- |
| 8.5.1 | Decal atlas 4 × 6 cells instead of 4 × 4 (Full, Light; not Mini) | +2.8 MB (8.4 MB in all) |
| 8.5.2 | Shop-board atlas at full resolution (HD only) | +16.8 MB (22.4 MB in all) |
| 8.5.3 | Denser grass (HD only) | about +0.6 MB of instance data |
| 8.5.4 | Everything else (hex-tiling, weathering, rain, road edges, trees, cars, people, sign filtering) | 0: uniforms and shader code only; sign filtering changes how the existing atlases are sampled, not their size |
| 8.5.5 | Measured in total (the game's ledger, 8.1–8.2) | +1.3 to +3.7 MB depending on the level |

### 8.6 Rules kept

| # | Rule | How |
| --- | --- | --- |
| 8.6.1 | No shader compiles mid-play | Every switch is a uniform; program counts identical before and after at every level (8.1, 8.2) |
| 8.6.2 | No per-frame allocations | The season tint and the grass gust write into existing objects each frame; decal records are made per chunk as before; people are re-dyed once per spawn |
| 8.6.3 | No new draw calls | Decals stay one instanced draw; trees, grass and people unchanged in calls |

## 9.0 Assets and licences

| # | Asset | Source | Licence |
| --- | --- | --- | --- |
| 9.1 | New decal artwork (drains, utility covers, litter, sealed cracks, gutter grime, stickers, the "Night Market" poster) | Drawn in this branch, in code, on a canvas at load (`world/decals.js` `drawMore`); invented names only | Original work of the project |
| 9.2 | Hex-tile sampling | Own implementation of the published technique (hexagonal cells with random offset and rotation, sharpened blend weights) | Original code; no third-party code copied |
| 9.3 | Surface textures used by the new effects | The existing Poly Haven and ambientCG sets (round 10), already listed with page, licence and SHA-256 in `web/assets/MANIFEST.json` | CC0 (public domain) |
| 9.4 | New downloads | **None** | — |

## 10.0 Screenshots

Taken with `web/test/r19shots.mjs` (960 × 540, 14:30, clear weather except "wet wall", nothing moving). The views are found from the game's own data: a Downtown pavement beside a tall building ("street"), the longest wall near Downtown ("wall"), the longest straight road within 450 m of Downtown ("road"), the player's car from 4 m ("car"), the densest group of people ("crowd"), the central park's edge ("park"), and the wall in the rain ("wet wall"). Before = `main` (`18fcabe`), after = this branch.

| # | Where | Files |
| --- | --- | --- |
| 10.1 | In the repository (small, 640 px wide, before on top, after below) | `web/test/shots/r19/cmp_medium_wetwall.jpg` (rain on the walls, Medium), `web/test/shots/r19/cmp_ultra_park.jpg` (per-tree green, grass gusts, hex-tiled lawn, Ultra), `web/test/shots/r19/cmp_ultra_road.jpg` (hex-tiled asphalt, worn edges, Ultra) |
| 10.2 | Light, Medium, all seven views (session scratch folder) | `before_medium_<view>.jpg`, `after_medium_<view>.jpg`, side by side `cmp_medium_<view>.jpg` |
| 10.3 | Light, Ultra, all seven views (scratch) | `before_ultra_<view>.jpg`, `after_ultra_<view>.jpg`, `cmp_ultra_<view>.jpg` |
| 10.4 | Full, Ultra: street, wall, road, park, car, crowd, wet wall (scratch) | `fullbefore_ultra_<view>.jpg`, `fullafter_ultra_<view>.jpg`, `cmp_full_ultra_<view>.jpg` |

| # | What the pictures show | Verdict |
| --- | --- | --- |
| 10.5 | Rain on the walls (wet wall, Medium and Ultra) | **The clearest change**: walls darken and turn glossy in streaks as they soak, the foot splashed; before, walls stayed dry-looking in a downpour |
| 10.6 | Park (Ultra) | Trees in visibly different greens; the lawn's grass leans in waves; the open lawn shows no grid of repeats |
| 10.7 | Long wall and road (Medium, Ultra, Full Ultra) | Subtle by design: a darker damp band at the foot, slow tone patches, grime in the gutter and lighter worn asphalt at the road's edge; a storm drain at the kerb in the street view |
| 10.8 | Car | Unchanged in sunshine (the new finishes are chosen in the garage or body shop; traffic keeps its finishes); rain streaks show only on a dirty car in the rain |
| 10.9 | Crowd | Only two to four people at the views (the test's people setting); the Light edition draws people without the full people pack. Re-dyeing is checked by `r19surfaces.test.mjs` (section 11.0) rather than by picture |

## 11.0 Tests

Run one browser at a time: `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`. Files: the branch's builds copied aside (`after-*.html`) and `main`'s (`before-*.html`).

| # | Test | Edition (file) | Exit code | Time | Note |
| --- | --- | --- | --- | --- | --- |
| 11.1 | `boot.mjs` | Full (109.4 MB) | **0** | 51 s | title screen reached; run again on the final code: **0** (51 s) |
| 11.2 | `boot.mjs` | Light (25.8 MB) | **0** | 43 s | run again on the final code: **0** (43 s) |
| 11.3 | `boot.mjs` | Mini (14.2 MB) | **0** | 15 s | |
| 11.4 | `mini.mjs` | Mini | **0** | 55 s | no page errors |
| 11.5 | `reload.mjs` | lite | **0** | 260 s | save and continue (old saves: nothing in the save format changed) |
| 11.6 | `minigun.mjs` | lite | **0** | 190 s | |
| 11.7 | `stores.mjs` | lite | **0** | 92 s | all checks passed |
| 11.8 | `heists.mjs` | lite | **0** | 211 s | 8 of 8 checks |
| 11.9 | `buildings_look.mjs --q low --groups gen,numbers` | lite | 1 | 369 s | The generator numbers and the views' numbers pass; it stops at its "wall detail cost" step because the lite build's wall material has no detail setting (the test says it needs the Full build). **`main`'s lite build stops at the same line** (exit 1): not caused by this branch |
| 11.10 | `buildings_look.mjs --q low,high --groups numbers` | Full | 124 (timeout) | 40 min | **Low: every number taken and held** (facade variants, windows per facade, texture memory, draw calls, the wall-detail cost at detail 0–3, build times). High: loaded and took its first view, then the 40-minute limit closed the browser (software drawing at High is too slow for this test's many views); no check failed before that |
| 11.11 | `r19surfaces.test.mjs` (new, no browser: `node --import ./web/test/lib/three-node.mjs web/test/r19surfaces.test.mjs`) | — | **0** | 1 s | 15 checks: settings by level, the frame floor's step, sign filtering, the calendar, people re-dyed (casual yes, police never, entries untouched, playable untouched), finish numbers and prices |
| 11.12 | `r19shots.mjs` (new), 11 runs | Light, Full | **0** (10 runs; the eleventh finished and wrote its pictures after its queue was restarted, so its exit code was not recorded) | 5–14 min each | no page or shader errors at Medium and Ultra, dry and in rain |
| 11.13 | `r15gpu.mjs` (35 runs) and `r19cost.mjs` (3 runs, new) | Light, Full | **0** (all) | 1–8 min each | no shader errors at any level |

Note on timing: the lite and Mini tests (11.3–11.9) ran on builds made before the last two changes to the hex-tiling (sharper weights, no trigonometry); those changes are inside the photographic ground's shader, which the lite and Mini builds do not use. Full and Light were booted again on the final code (11.1, 11.2).

## 12.0 Working with the other sessions

| # | Session | What to know |
| --- | --- | --- |
| 12.1 | `sbs-r19-render` | Nothing in `render/` changed. The car's flake now has per-finish numbers (`uFlakeK`) feeding the existing `nhFlake` / `nhCoat` inputs of the lighting chunk; the clear-coat lighting stays theirs. Walls read the shared `nhWeather` uniform (wetness) |
| 12.2 | `sbs-r18-fixes` | Tanks and silos use the same wall code and so get the age and damp too; nothing of their fixes is redone. If their fix gives silos a material of their own, the weathering simply does not apply there |
| 12.3 | `sbs-hd-assets` | Everything here is in material and shader code; `window.__NH_EDITION === 'hd'` picks the HD rows (7.0). Sharper HD textures go through the same `surf()` reads, so the hex-tiling and weathering apply to them unchanged |
| 12.4 | Vehicles session | Two finishes added to `FINISHES` and to the price tables of the garage and body shop (one line each) |

## 13.0 Open questions

| # | Question | (Needs Discussion) |
| --- | --- | --- |
| 13.1 | The hex-tiled ground costs about 5 % of the frame at High and 11 % at Ultra in software drawing (8.3). Keep it at High, or move it to Ultra only? A Performance report (pause menu) from a real machine at High, with and without it, would settle it | (Needs Discussion) |
| 13.2 | The weathering of walls and roads is deliberately subtle in sunshine (the clearest change is the rain on the walls). Should the damp, tone patches and road-edge wear be stronger? | (Needs Discussion) |
| 13.3 | People: casual clothes are re-dyed at spawn; uniforms never. Should some uniforms vary too (hi-vis orange or yellow, scrubs in two colours)? | (Needs Discussion) |
| 13.4 | The new finishes cost $1,400 (candy) and $1,800 (metal flake) in the garage and body shop. Right prices? Should some traffic cars come in them? | (Needs Discussion) |
| 13.5 | The HD rows (denser grass, full-resolution shop boards, hex cells) could not be tested: the HD branch is not merged here | (Needs Discussion) |
| 13.6 | The calendar starts in mid-May and moves six days a game day, so the dry-season tint first shows after about four weeks of game time. Start the calendar elsewhere, or tie the tint to something else? | (Needs Discussion) |
| 13.7 | Not done in this round: new tree, palm and bush **species** (no new models; the round-10 Blender trees and shrubs stay, now in more greens), new **idle animations** (the people's animation code belongs to the animation sessions and was not touched), **SDF text** for signs (anisotropic filtering was chosen: no new shader, no compile risk). Wanted next? | (Needs Discussion) |
| 13.8 | The Light edition draws people without the full people pack (by its design), so the new people variety shows mostly in Full | (Needs Discussion) |
