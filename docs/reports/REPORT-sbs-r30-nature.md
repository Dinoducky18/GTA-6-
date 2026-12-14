# SBS - Sandbox Simulator: Round 30, nature (roads, pavements, plants, water and small life at street level)

Branch `sbs-r30-nature`, built on main. Written for the owner: plain words, tables first. Every open item carries **(Needs Discussion)**.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Roads | The asphalt now looks used: lane paint worn through in places and dulled, darker polished wheel tracks in every lane with an oily strip down the middle, cut-and-patched rectangles (some fresh and black, some old and grey), fine crack networks in some stretches, oil stains. In the rain, puddles gather in the gutters and the patches as well as the dips, and rings from the raindrops spread on them. |
| 1.2 | Pavements and kerbs | Mottled slabs with soft stains, chewing gum, fallen leaves (fewer in Las Vegas and Los Angeles); grime along the foot of the kerb and chipped paint on its face. |
| 1.3 | Plants | New ground cover near the camera: weeds in the gutter and in the joint at the back of the pavement, tufts at the foot of walls, grass and flowering clumps round the trees and on park ground, low shrub beds along residential front yards, grass on country verges. Las Vegas gets dry grass, agave-like rosettes and round desert scrub instead; Los Angeles paler grass and some rosettes. Everything sways in the wind by its size. The trees already had palms, live oaks, pines, cypress and cactus per city (round 21); this round makes a big tree sway slower and further and a young one quicker and less. |
| 1.4 | Water | Rings round boats (a bow wave of foam when they move) and round the piles of the pier; a second, thin line of foam where the waves run up the sand; the wet sand just above the sea is darker with a sheen; the sea's colour follows the hour (paler and greener in the low sun, deep navy at night, greyer under cloud). The existing shore foam and depth colour are kept. |
| 1.5a | More detail (the owner's "jam-packed" request, added during the round) | Lane arrows before junctions (a left-turn arrow in an avenue's inner lane), bicycle symbols along some streets, BUS ONLY on some avenues, a diamond on some highways, fallen-leaf clusters under street and park trees, street-name signs on posts at most junctions (the same names the satnav uses), speed-limit signs (mph from the road's limit) at the start of many blocks, now and then a line of roadwork cones at the kerb, and more weeds (gutters, pavement backs and slab joints) and leaves on the pavements. New file `world/streetdetail.js`; five more draw calls at most. The sign posts and cones are props the car can knock down, through the game's own prop-break path (the same as benches, bins and lamps): a cone (3 kg) flies off at any speed with almost no loss to the car; a post (60 kg) stops a car below about 6 m/s head-on and falls over as a loose pole above it, its signs going with it. The loose copies are the game's usual debris (at most 40 at a time, cleared after 90 s or 400 m, when the post or cone stands again). See 8.9. |
| 1.5 | Small life | Sheets of paper on the pavements that lift and tumble in gusts and settle again; flags (an original design) on poles at some city corners, hanging in calm air and streaming out in a wind; the park fountain in Miami now has a jet and falling water. Pigeons and gulls that take off when you come near were already in the game (`world/animals/`) and are unchanged. |
| 1.6 | Mini | Untouched by design: its ground, trees, terrain and water shaders are the same text as before and none of the new plants, litter, flags or fountain are made. Its frame time is in 6.3. |
| 1.7 | Speed (this test machine, software drawing) | Light: median the same (250 → 250 ms), 90 % frame +3.7 %. Full without the pack: median +7 % (233 → 250 ms, one step of the 16.7 ms frame clock), 90 % frame +3.7 %. Mini: the same (33.3 / 50 / 66.7 ms before and after). See 6.0. |
| 1.8 | Pictures | `web/test/shots/r30nature/` (before/after sheets `sheet_<edition>_<city>.jpg`). |
| 1.9 | Honest verdict | The roads and pavements gain the most: they no longer look freshly laid. The ground cover helps the streets and wall feet, but on open lawns, drawn by software at this size, the clumps read as small green blobs rather than grass; it should be judged on a real graphics card **(Needs Discussion, 9.1)**. The water changes are subtle in still pictures (they move). |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | Push the ground-level outdoors towards a modern ("AA") look: roads, pavements, terrain, plants, water and small moving life. |
| 2.2 | Keep Light within about 10 % of its speed and leave Mini exactly as it looks and runs now (another session is tuning it for a steady 30 fps at 720p). |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | The ground shader of roads, pavements and kerbs (`world/roads.js`) | Building exteriors, facades, lots (another session: `buildings.js`, facades, `lots.js`) |
| 3.2 | Ground cover, shrubs, desert plants, litter, flags, fountain (`world/nature.js`, new) | The core renderer and lighting pipeline (a later round) |
| 3.3 | Tree sway by size (`world/city.js`, the leaf shader) | The photographic (pack) road material: it has its own zone-based wear and was not changed |
| 3.4 | Wet sand (`world/terrain.js`), water rings, swash foam, colour by the hour (`world/water.js`) | New downloaded assets: everything is drawn in code |
| 3.5 | Before/after pictures and frame times (`web/test/r30nature.mjs`, new) | Real laptops (see 4.3) |

## 4.0 Assumptions and constraints

### 4.1 Assumptions

| # | Assumption |
|---|------------|
| 4.1.1 | A road's class tells its width, lanes and lane width (`world/plan.js` ROAD), so the wheel tracks can be placed per lane in the shader without new data. Residential streets share the "lane" texture with narrow lanes; their tracks are placed for a 7 m road (close enough to both). |
| 4.1.2 | Sea level is 0 m for the wet-sand band. Lakes at other levels do not get it. |
| 4.1.3 | Low plants (tufts, shrub beds) may be walked and driven through, as grass is; they have no collision. |

### 4.2 Constraints kept

| # | Constraint | How |
|---|------------|-----|
| 4.2.1 | No new npm packages, no downloaded assets | None; the plant atlas, the flag and the litter are drawn on a canvas at load |
| 4.2.2 | Security unchanged | No eval, no network, no new script sources |
| 4.2.3 | Mini unchanged | Every change is behind `MINI` (the shader text Mini compiles is the same as before); `Nature` is not created in Mini |
| 4.2.4 | Shared files touched lightly | `game/game.js` one line (hands the vehicle list to the water for the boats' rings); `world/world.js` one line (the pier's piles); `world/city.js` creates `Nature`, passes the rain and time to the ground, and the leaf sway line |
| 4.2.5 | No model names in commits, code or docs | Kept |

### 4.3 How the measuring was done

| # | Item |
|---|------|
| 4.3.1 | This machine has no graphics card: Chromium draws in software. Frames are 10 to 20 times longer than on a laptop and are counted in steps of 16.7 ms. Only before/after differences mean anything, and single runs swing by about one step. |
| 4.3.2 | `web/test/r30nature.mjs` stands at five views (road from the kerb, pavement at a building's foot, the nearest clump of trees, the nearest shore, the block from 40 m up) by day, at night and in rain, in a 640 × 360 window; 40 frames at each, 600 in all; median, 90 % and worst frame-to-frame time, plus draw calls and triangles per view. The settings tuner is held so both runs draw at the same quality (High). |
| 4.3.3 | "Before" is main's own build of each edition, "after" this branch's; same machine, one after the other. |
| 4.3.4 | Traffic and people are not the same from run to run, so draw calls and triangles per view swing by tens even where nothing of this round is drawn. The cost of this round's own meshes is given separately in 6.2. |
| 4.3.5 | The photographic pack cannot be downloaded here, so "Full" is Full without its pack (it then draws the painted ground, like Light). |

## 5.0 What was changed

| # | Part | File | What it does |
|---|------|------|--------------|
| 5.1 | Road and pavement wear | `web/src/world/roads.js` (`WEAR_GLSL`, `RIPPLE_GLSL`) | Per pixel, from the world position and the road's own texture coordinates: mottle, worn paint, wheel tracks, patches, cracks, oil, stains, gum, leaves, kerb grime. Reads only the road texture and the detail noise the material already had. Fine marks fade out from 30 to 70 m so nothing shimmers far off. |
| 5.2 | Rain rings and gutters | same | Puddles prefer the gutters and patches; in rain, rings spread on them (weaker on all wet ground), within 30 m. Wet wheel tracks are a little shinier. |
| 5.3 | Ground cover, shrubs, desert plants | `web/src/world/nature.js` (new) | Placed per chunk by rule (gutters, pavement backs, wall feet, round trees, park and lawn ground, open land, verges), never on a road, in a building or on a drive. Four instanced meshes (tufts, flowering tufts, shrubs, rosettes), refilled when the camera moves 4 m, only within the ring (Low 45 m … Ultra 85 m for tufts; 70 … 135 m for shrubs). Plants shrink away over the last fifth of the ring, so none pop. Not where the photographic build already grows its own grass. |
| 5.4 | Wind | same, `world/city.js` | Plants lean and sway by height and wind; tree sway frequency and size now follow the tree's size. |
| 5.5 | Litter | same | 26 sheets near the camera, moved on the processor: still in calm air, skittering and lifting in gusts over about 4 m/s. |
| 5.6 | Flags | same | One flagpole at about one in fourteen city junctions (at a corner, on the pavement), the flag waving in the vertex shader with the wind. |
| 5.7 | Fountain | same | Miami's park fountain: 900 drops in one draw, their arcs worked out in the vertex shader. |
| 5.8 | Water | `web/src/world/water.js` | Up to eight ring sources per frame (boats within 250 m, the four nearest pier piles); swash foam line; sea colour by sun height, night and cloud. |
| 5.9 | Wet sand | `web/src/world/terrain.js` | A darker, shinier band from the sea up to about 0.7 m. |
| 5.10 | Tests | `web/test/r30nature.mjs`, `web/test/r30probe.mjs` (new) | The pictures and timings here; a one-minute start-up check that prints any start-up error. |

## 6.0 Speed, draw calls, memory

### 6.1 Frame time per edition (Miami; median / 90 % / worst, ms; 600 frames; software drawing)

| Edition | Before (main) | After (this branch) | Change of median | Draw calls, average of the 15 views, before → after | Triangles, average, before → after |
|---|---|---|---|---|---|
| Light | 250 / 450 / 583 | 250 / 467 / 650 | 0 % | 265 → 261 | 812,829 → 757,329 |
| Full (no pack) | 233 / 450 / 617 | 250 / 467 / 633 | +7 % (one step) | 247 → 268 | 715,404 → 767,278 |

("After" is the final code, with the denser street detail of 1.5a. The run before that addition gave Light 250 / 467 / 633 and Full 250 / 467 / 650: the addition did not move the figures.)

| # | Reading |
|---|---------|
| 6.1.1 | Light: no change to the median; the 90 % frame one step slower (+3.7 %), the worst frame +8.6 %. Within the target of about 10 %. An earlier "after" run of the same code gave 250 / 467 / 617 ms with 250 draw calls on average: the draw-call count moves by ±15 from run to run with the traffic. |
| 6.1.2 | Full: the median one 16.7 ms step slower (+7 %), the 90 % frame +3.7 %, the worst frame +5 %. Within 10 %, but it may be real: the new meshes add up to 8 draw calls in view (6.2), and two "after" runs both gave 250 ms. **(Needs Discussion, 9.2)** |
| 6.1.3 | Per-view figures: `web/test/shots/r30nature/perf_<edition>_miami_<before|after>.json` (Mini also `_repeat`). |

### 6.2 What this round itself adds

| # | Item | Amount |
|---|------|--------|
| 6.2.1 | Draw calls in the camera's view | up to 13: the street detail's markings, sign posts, name blades, speed panels and cones (5), and up to 8 of nature: tufts, flowering tufts, shrubs, rosettes, litter, poles, flags, fountain (each only when something of it is in the ring); the poles also cast a shadow (one more per shadow cascade) |
| 6.2.2 | Drawn at High, Miami start | about 720 tufts, 90 flowering tufts, 30 shrubs, 2 flags, 17 markings, 6 sign posts with 12 name blades, 3 cones. Las Vegas: 440 tufts, 110 scrub, 130 rosettes, 11 speed signs. (Caps: 3,600 tufts, 700 flowers, 700 shrubs, 500 rosettes, 48 flags, 700 markings, 300 posts, 400 blades, 200 panels, 240 cones.) |
| 6.2.3 | Triangles | a tuft or flower 6, a shrub 10, a rosette 39, a flag 96: about 10,000 at the Miami start |
| 6.2.4 | Memory | plant records about 2.2 MB for the 60,000 plants of the live chunks (9 numbers each); instance buffers about 0.4 MB; the plant atlas 1024 × 256 with mipmaps about 1.4 MB; the flag 0.2 MB |
| 6.2.5 | Shader work | the ground shader does about 12 more texture reads per pixel of road or pavement (cheap ones, on a 256 px noise texture); the water up to eight ring terms within 260 m |
| 6.2.6 | Processor | a refill of the instance lists every 4 m of camera movement; 26 litter sheets a frame |

### 6.3 Mini

| # | Run | Before (main) median / 90 % / worst, ms | After | Draw calls before → after |
|---|-----|---|---|---|
| 6.3.1 | First run (road, pavement, wide; day; 120 frames) | 33.4 / 50.1 / 83.3 | 49.9 / 50.1 / 83.3 | 91 → 93 |
| 6.3.2 | Repeat (the same views, day and night; 240 frames) | 33.3 / 50 / 66.7 | 33.3 / 50 / 66.7 | 77 → 79 |

| # | Reading |
|---|---------|
| 6.3.3 | Mini is capped at 30 frames a second, so on this machine its frames are 33 or 50 ms. In the first run one view (the pavement) flipped from mostly 33 to mostly 50 ms and took the overall median with it; the repeat of both builds is identical. This build changes nothing that Mini draws (the same shader text, none of the new objects made), so the first run's difference is the frame clock, not the change. The two extra draw calls are traffic and people, which differ from run to run. |
| 6.3.4 | Whether Mini still holds its 30 fps on the target laptop is for the Mini session's real-laptop check. **(Needs Discussion)** |

## 7.0 Pictures

All in `web/test/shots/r30nature/`. Names: `<edition>_<city>_<view>_<day|night|rain>_<before|after>.jpg`. One sheet per edition and city puts before and after side by side.

| # | Sheet | What to look at |
|---|-------|-----------------|
| 7.1 | `sheet_light_miami.jpg` (15 pairs: 5 views × day, night, rain) | Road: the right-hand lane line worn through in places; wheel tracks show darker on the wet road; a sheet of litter on the pavement. Pavement: mottled slabs, gum, a few leaves, weeds and a flowering clump at the shop's foot. Trees: tufts and clumps round the park's trees. Shore: a longer, thinner swash line on the sand. |
| 7.2 | `sheet_full_miami.jpg` | As Light (Full without the pack draws the same ground). |
| 7.3 | `sheet_full_lasvegas.jpg` (day, night) | Dry grass, rosettes and desert scrub at the kerb, the wall feet and round the palms and cactus; worn paint; few leaves on the pavements. |
| 7.4 | `sheet_full_losangeles.jpg` (day, night) | Pale grass clumps round the palms, a patched rectangle in the road, worn lane lines. |
| 7.5 | `sheet_mini_miami.jpg` (day) | Mini: before and after are the same picture apart from moving traffic and people. |
| 7.6 | Note | The "wide" view (40 m up) lands inside a tower in Miami, in both before and after: a fault of the test's camera rule, not of the game. **(Needs Discussion, 9.8)** |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | boot: Light, Mini, Full | passed (title screen in 23.3 s, 18.5 s, 23.2 s); again on the final build: Light 23.0 s, Full 22.8 s |
| 8.2 | firstdrive, 40 s (Light) | first drive: median 9 ms, 8 frames over 50 ms, 2 over 100 ms, 0 new shader programs; warm drive: median 6 ms, none over 50 ms, worst 30 ms, 0 new shader programs. (Written to a scratch file; the committed `firstdrive.json` was left as it was.) |
| 8.3 | r25crash (Light) | ran: first crash 2.9 ms, then 0.5 and 0.6 ms |
| 8.4 | weather (Light) | all checks passed on the first build (rain: road wetness 0 → 1, puddles 1, tyre grip 1 → 0.78). On the final build one run reported "12 problem(s)" (the lines naming them were not kept); a second run of the same file passed every check. Intermittent, cause not known. **(Needs Discussion, 9.9)** |
| 8.5 | gl_limits (Light, Mini) | Reports FAILED for one reason only: "the normal maps were not read: the game did not start at the quality asked for" (the photographic pack is not here). **Main's own Light build fails the same way** (run here too). The Windows limits hold: 162 shaders (main 157), at most 8 textures in one (Windows allows 16), 166 uniform vectors at most (1,024), and with 3 extra varying rows each, 0 of 162 failed to link. |
| 8.6 | `r30nature.mjs`, all runs | no page errors and no shader errors in any edition or city |
| 8.7 | `r30probe.mjs` (start-up check) | Light, Full, Mini and Full in Las Vegas reach the title screen. It caught two mistakes of this round before the long runs: a shader edit that was not valid JavaScript, and a water-shader text match that failed in Light because the Light build takes out indentation. Both fixed. |
| 8.9 | `r30collide.mjs` (new), Light | passed. The posts and cones placed nearest the start have breakable colliders with a prop record. Then, with a fresh post or cone made the same way in a clear lane: a post hit at 4 m/s stops the car (its centre 4.0 m short) and stays up; a post hit at 14 m/s falls over as a loose pole and the car goes on (13.0 → 12.4 m/s); a cone hit at 9 m/s is knocked flying (8.3 → 8.1 m/s, 2 % lost). Boot (Light, Full) passed again after this change. |

## 9.0 Open questions

| # | Question |
|---|----------|
| 9.1 | The ground cover on open lawns looks like small green blobs in the software-drawn pictures here. On a graphics card with full texture filtering and anti-aliasing it should read as grass; if not, fewer and larger clumps, or keep them to wall feet, gutters and tree pits only. Please look on a real machine. **(Needs Discussion)** |
| 9.2 | Full without the pack measured one frame step slower in the median. Noise or real? A run on a real laptop would settle it. **(Needs Discussion)** |
| 9.3 | Hedges with collision (a real hedge you cannot drive through) belong with the plots in `lots.js`, which another session owns. This round only adds low shrub beds you can walk through. Should hedges be added there next round? **(Needs Discussion)** |
| 9.4 | Flagpoles have no collision: a player can walk through the thin pole. The street-detail posts and cones now use `city.colliders` directly (8.9), so the flagpoles could do the same in a later change. **(Needs Discussion)** |
| 9.5 | The photographic (pack) road material keeps its own wear and did not get this round's patches, tracks and rain rings; it could not be seen here (the pack cannot be downloaded). Should the two be brought together? **(Needs Discussion)** |
| 9.6 | The flag is an original design (a navy field, a yellow sun, two light-blue waves). Should cities fly a flag of their own, or should some corners fly a national flag? **(Needs Discussion)** |
| 9.7 | Litter is moved by the wind only; passing cars do not yet blow it about. **(Needs Discussion)** |
| 9.8 | The test's "wide" view in Miami lands inside a tower; its camera rule should look for open sky first. **(Needs Discussion)** |
| 9.9 | The weather test failed once with 12 problems on the final build and passed on the next run of the same file. If it fails again, its problem lines should be kept and looked at. **(Needs Discussion)** |
| 9.10 | Planters and more trees, which the owner's request also names, are placed with the plots in `lots.js` (the buildings session). Should that session take them on? **(Needs Discussion)** |
