# REPORT — SBS Round 16, Graphics load (branch `sbs-r16-gpuload`)

| Item | Value |
| --- | --- |
| Piece | Less work for the graphics chip in every edition (Full, Light, Mini), the plain look only where the owner allowed it |
| Branch | `sbs-r16-gpuload` (based on `main`, commit `d2cd9be`) |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader"), 4 processor threads, 15 GB memory |
| Time box | About 5 hours |
| Overall status | Done. All seven items are in. Measured on this machine: about **30 % less drawing work** on Mini and at Low / Very low in Light and Full (Full Low −34 %); Medium −9 %; High unchanged within the noise, with its look unchanged. All twelve required tests pass (exit 0). Open points in 10.0 |

---

## 1.0 Purpose

| # | Goal set by the owner | In plain words |
| --- | --- | --- |
| 1.1 | Lower the graphics load | Less work per pixel for the graphics chip (the owner's Intel UHD 605 laptop is limited by the chip, not the processor) |
| 1.2 | Plain look only at the bottom | The seven items change the look **only** in the Mini edition and at the Low and Very low quality levels of Light and Full. Medium and above keep their look |
| 1.3 | Keep every earlier decision | Minigun 50,000 rounds a minute with .50 BMG (passes at 5 and 50 frames a second); 150 rockets and grenades; all Mini cuts; old saves load |

## 2.0 Scope

| # | In scope (the owner's seven items) | Editions and levels |
| --- | --- | --- |
| 2.1 | Plain building walls (windows as a painted pattern, no glass reflection, no lit room, one light) | Mini; Low and Very low of Light and Full |
| 2.2 | Far buildings from pictures baked at load ("impostors") with a dither cross-fade | Full and Light, Medium and above |
| 2.3 | Simpler ground (fewer texture reads and layers, no detail noise) | Mini; Low and Very low |
| 2.4 | Baked shadows: no real-time shadow maps for the static world, deeper baked shade, soft patches under cars and people | Mini; Low and Very low |
| 2.5 | Less overdraw: big things that hide others first, nearest first, the sky last | All |
| 2.6 | Ambient occlusion and bloom at reduced size with an edge-aware enlargement | Full and Light, High and above |
| 2.7 | Fewer materials and textures (atlases) | All |
| 2.8 | Out of scope | People and car animation update rates (another session, branch `sbs-r16-animlod`); new features; committing built files |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | With software drawing, the time a frame takes is mostly the time spent drawing pixels: a rough stand-in for a weak graphics chip such as the UHD 605. Frame rates here mean nothing on their own; the **before / after ratio** from the same fixed view is what counts |
| 3.2 | Single numbers on this machine are noisy (±10–20 %, more for Light and Full where the picture has many passes); where it mattered a view was measured more than once (section 7) |
| 3.3 | "Low / Very low" includes the case where the automatic tuner picks those levels: the switch follows the level in play, with no restart and no shader compiled in play (both looks are compiled at load) |
| 3.4 | The Mini edition holds no photographic textures (its build embeds none), so its walls and ground use the painted look; the plain versions were made for both kinds |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card | Graphics cost is estimated (3.1) |
| 4.2 | One browser at a time, slow software drawing | Each measured view takes 2–10 minutes |
| 4.3 | The Full build's assets are converted here from the downloads (texture compression to KTX2 takes about a minute per texture on one processor thread) | The Full build was ready late in the round (about 80 minutes of conversion), so Full has fewer measured views (7.1.9) |
| 4.4 | Do not touch the people / vehicle animation loops (other session) | The only new per-frame system (the blob shadows, 5.4) only reads positions |

## 5.0 What changed

### 5.1 Plain building walls (item 1) — Mini; Low and Very low of Light and Full

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.1.1 | **Baked wall squares.** Behind the loading screen the full wall shader draws, once, a small square of every style's wall (two windows across, two storeys up, cut from the middle of a big blank wall so that it repeats without seams), each style's two wall finishes, two roofs and four shop fronts. They are read back into one texture array: 62 squares of 128 × 128 pixels, **5.3 MB** of graphics memory with its smaller copies; it adds one extra shader compile (thrown away after) and 62 small draws to loading | `world/facadeplain.js` (`bakeFacadeTiles`), `world/pbr/facade.js` and `world/buildings.js` (`opts.bake`), `world/city.js` | The source of the plain walls and of the far buildings (5.2) |
| 5.1.2 | **The plain wall shader.** One look into the squares per pixel; the street light baked in round 12 (`bakelight.js`); lit windows at night from a number per pane; **one light**: the sun (or the moon) as a plain matt term plus the sky and ground colours. No glass reflection, no room behind the glass, no shadow-map lookups. Glass shows the sky's colour, as paint would | `world/facadeplain.js` (`plainFacadeMaterial`) | Building cost on Mini about −70 % (section 7.2) |
| 5.1.3 | **Chosen at material creation, warmed up at load.** In Light and Full both wall materials are built and compiled at the start (a hidden copy is drawn in the warm-up frame); changing the level in play only swaps which one the buildings use. Nothing is compiled mid-play. Mini builds only the plain one | `world/city.js` (`setQuality`, `facade:warm`), `core/settings.js` (`q.plain`) | No stutter when the automatic tuner moves between Low and Medium |
| 5.1.4 | Open buildings (the interiors' cut shells) use whichever wall material is in use | `world/interiors/interiors.js` | The same look outside and in |
| 5.1.5 | Each building keeps its own colour from the palette (the squares are baked white for those styles and the colour is put back per building) | `world/facadeplain.js`, `world/pbr/facade.js` | Streets keep their variety |

### 5.2 Far buildings from the baked squares ("impostors", item 2) — Full and Light, Medium and above

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.2.1 | Beyond a switch distance the full wall shader stops working the wall out and reads the baked square instead (then lights it with the full lighting, so the glass still reflects the sky). Switch: 200 m at Medium, 280 m at High, 380 m at Ultra | `world/facadeplain.js` (`FAR_GLSL`, `IMPOSTOR`), `world/pbr/facade.js`, `world/city.js` (`impostorRange`) | Far walls cost one texture read instead of the windows, rooms and reflections worked out per pixel |
| 5.2.2 | **Dither cross-fade**: over 60 m past the switch a growing share of the pixels, by a fixed screen pattern, takes the baked square; no visible line | same | Smooth switch |
| 5.2.3 | The buildings are boxes already (12 triangles each), so their "cards" are their own faces: the same instanced mesh, no extra draw call, no extra geometry; the only memory cost is the 5.3 MB array of 5.1.1 (shared with the plain walls) | — | Memory cost: **5.3 MB** in all |

### 5.3 Simpler ground (item 3) — Mini; Low and Very low

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.3.1 | **With photographic textures (Light, Full):** the painted map, the three splat maps and the colour of the **two** strongest grounds at that place: 6 texture reads where the full ground makes up to a dozen layers of three reads each, plus noise and detail masks. No noise layers, no detail masks, no near detail, no normal maps | `world/pbr/terrain.js` (`opts.plain`), `world/pbr/hooks.js` | Fewer texture reads and layers |
| 5.3.2 | **Without (Mini):** the painted map only (none of the two detail reads), rock by slope, and the same one-light model as the plain walls | `world/terrain.js` (`plainTerrainMaterial`) | Ground cost on Mini about −45 % (7.2) |
| 5.3.3 | Both grounds are compiled at the start and swapped by level, as 5.1.3 | `world/city.js`, `world/terrain.js` (`setMaterial`) | Nothing compiled in play |
| 5.3.4 | Parallax (stones standing up from their joints) is on paving and cobbles of the roads and squares, not on the land; with the near detail it was already switched off at Low and Very low (`world/pbr/detail.js` `DETAIL_Q`); the plain ground now leaves both out of its shader altogether | `world/pbr/detail.js` (unchanged) | — |

### 5.4 Baked shadows at Low and Very low (item 4)

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.4.1 | At Low and Very low the static world (buildings, trees, props, the building kit) casts **no** real-time shadow, even if the player turns Shadows on (then only cars and people are in the shadow map) | `world/city.js` (`staticShadows`) | No shadow-map drawing of the world at the bottom levels |
| 5.4.2 | The baked shade of the buildings is **deeper** at those levels (street canyons, inside corners, the foot of walls: the baked occlusion raised to the power 1.45) | `world/bakelight.js` (`uBkK`) | Makes up for the missing shadows; a uniform, nothing compiled |
| 5.4.3 | **Soft patches under cars and people** ("blob shadows"): one soft oval under each car (its length and width, turned with it) and a small round one under each person within 70 m: one instanced mesh, one draw call, no lighting; softer by night. On only where no shadow map is drawn | `game/blobs.js` (new), `game/game.js` | Cars and people stand on the ground |

### 5.5 Less overdraw (item 5) — all editions

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.5.1 | **The sky is drawn last** of the opaque things, with the depth test (it was drawn first, so every pixel of the screen ran the sky shader before being covered) | `world/sky.js` | The sky is shaded only where nothing stands |
| 5.5.2 | **Big occluders first, then nearest first.** three.js sorted the opaque things by material first; most of the world is a few instanced meshes spanning the map, so the ground could be shaded first and then covered. Now: buildings, then their kit, then everything else nearest first, then the ground and roads, then the far silhouettes (which were drawn first of all before) | `render/drawsort.js` (new), `main.js`, `world/city.js`, `world/terrain.js`, `world/farring.js`, `world/kit/kit.js` | Hidden pixels are rejected by the depth test before their shader runs |
| 5.5.3 | **Depth pre-pass: not added.** It would draw every opaque thing twice (twice the vertex work and draw calls), and the buildings' and props' shaders discard pixels for their distance fade, which stops the early depth test helping on those anyway. With 5.5.2 most of its benefit is had without it | — | `(Needs Discussion)` if a real-device profile shows overdraw still high |

### 5.6 Reduced-size effects (item 6) — Full and Light, High and above

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.6.1 | Already in the game: ambient occlusion at **half** size with two edge-aware blur passes and a depth-aware enlargement; bloom from a half-size copy, down a chain of quarter, eighth ... sizes | `render/ssao.js`, `render/bloom.js`, `render/grade.js` | — |
| 5.6.2 | **New:** at High the ambient occlusion is worked out at a **third** of the size (2.25 × fewer pixels than half); Ultra keeps half. The enlargement step was already depth-aware and size-independent | `render/ssao.js` (`div`), `render/pipeline.js`, `core/settings.js` (`ssaoDiv`) | See 7.4 for the look |

### 5.7 Fewer materials and textures (item 7) — all editions

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.7.1 | **Shop boards in one atlas.** Every gun store, dealer and brand store board had its own 1024 × 128 texture and material (0.7 MB each with its smaller copies). Now up to 32 boards share one 1024 × 1024 atlas (5.3 MB in all) and **one** material; a board is written into its cell on the graphics card alone | `game/signatlas.js` (new), `game/places.js` | Fewer texture and material switches; less memory once there are more than 8 boards |
| 5.7.2 | Already merged before this round (checked): street props share one vertex-coloured material per kind; road decals, ground clutter, Miami name boards and neon are atlases; signs over buildings are one atlas (`makeSignAtlas`) | — | — |

## 6.0 What each edition and level gets

| # | Edition / level | Walls | Ground | Shadows of the world | Under cars and people | Far buildings | Overdraw order, sky last | AO size | Shop board atlas |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6.1 | Mini (always Very low) | **Plain** | **Plain** (painted map) | None (baked) | **Blobs** | (all plain) | Yes | — (off) | Yes |
| 6.2 | Light / Full, Very low and Low | **Plain** | **Plain** (two grounds) | None (baked, deeper) | Blobs (real shadows if Shadows is turned on) | (all plain) | Yes | — (off) | Yes |
| 6.3 | Light / Full, Medium | Full (unchanged) | Full (unchanged) | Real-time (unchanged) | Real shadows | **Baked squares past 200 m** | Yes | — (off) | Yes |
| 6.4 | Light / Full, High | Full (unchanged) | Full (unchanged) | Real-time (unchanged) | Real shadows | **Baked squares past 280 m** | Yes | **A third** (was half) | Yes |
| 6.5 | Light / Full, Ultra | Full (unchanged) | Full (unchanged) | Real-time (unchanged) | Real shadows | **Baked squares past 380 m** | Yes | Half (unchanged) | Yes |

## 7.0 Before / after measurements

Software-drawn frame time from a fixed view (`web/test/r15gpu.mjs`, 960 × 540, the level's own resolution scale, time of day 14:30, nothing moving). "Above Downtown": camera at 70 m over Downtown Core looking across the towers (`--view -150,70,850,2.55,-0.35`); "street": eye height on a Downtown avenue (`--view -60,6,640,2.2,-0.05`). Before = `main` (`d2cd9be`), after = this branch, built the same way, measured one after the other.

### 7.1 Whole frame

| # | Edition, level, view | Before (ms a frame) | After (ms a frame) | Change | Draw calls before → after | Shader programs before → after |
| --- | --- | --- | --- | --- | --- | --- |
| 7.1.1 | Mini, Very low, above Downtown | 582 | 401 / 415 (two runs) | **−30 %** | 115 → 115 | 112 → 113 |
| 7.1.2 | Mini, Very low, street | 449 | 315 | **−30 %** | 136 → 136 | 112 → 113 |
| 7.1.3 | Light, Very low, above Downtown | 1,266 | 858 | **−32 %** | 228 → 227 | 132 → 135 |
| 7.1.4 | Light, Low, above Downtown | 1,286 | 1,008 | **−22 %** | 288 → 288 | 134 → 137 |
| 7.1.5 | Light, Low, street | 925 | 645 | **−30 %** | 286 → 287 | 134 → 137 |
| 7.1.6 | Light, Medium, above Downtown | 2,264 | 2,067 | −9 % (look unchanged) | 346 → 345 | 156 → 159 |
| 7.1.7 | Light, High, above Downtown (three runs each) | 2,407 / 2,522 / 2,306 | 2,580 / 2,429 / 3,101 | **No measurable change** (within this machine's noise; median +7 %) `(Needs Discussion)` | 380–386 → 377–391 | 158 → 161 |
| 7.1.8 | Light, High, street | 1,878 | 1,908 | Same (+2 %, noise) | 388 → 385 | 157 → 160 |
| 7.1.9 | Full, Low, above Downtown | 1,538 | 1,021 | **−34 %** | 289 → 289 | 142 → 145 |
| 7.1.10 | Full, High, above Downtown (one run each) | 2,554 | 2,444 | −4 % (within noise; look unchanged) | 393 → 390 | 171 → 174 |

| # | Reading the table |
| --- | --- |
| 7.1.11 | The three new programs are compiled at load, never in play: the plain walls, the plain ground and the blob shadows (Light and Full keep both looks ready; Mini builds only the plain ones, so it gains one: the blobs) |
| 7.1.12 | At Medium and above the picture is made of many passes (shadows, reflections, ambient occlusion, bloom, smoothing) and on this machine a single frame of it varies by ±15 % from run to run; the gains there (far buildings, sky last, ordering, a third-size ambient occlusion) are each a few per cent at most and cannot be told apart from the noise here. On a real graphics chip early depth rejection (5.5) and the smaller ambient occlusion are cheaper than in software, so if anything they help more there; a Performance report from a real machine would settle it `(Needs Discussion)` |
| 7.1.13 | The first Mini "before" run (795 ms) was taken while the Full build's textures were being converted on the same processor and is left out |

### 7.2 Where the Mini picture's cost went (above Downtown; frame shorter by, when that kind of object is hidden)

| # | Kind | Before (ms) | After (ms) | Change |
| --- | --- | --- | --- | --- |
| 7.2.1 | Buildings (walls and roofs) | 375 | 116 | **−69 %** (plain walls, 5.1) |
| 7.2.2 | Ground (terrain) | 182 | 99 | **−46 %** (plain ground, 5.3) |
| 7.2.3 | Roads | 144 | 91 | −37 % (less covered-then-drawn ground and sky: 5.5) |
| 7.2.4 | Everything else | each under 135 | each under 105 | — |

These are differences of noisy totals (single runs; the before run had the texture conversion running beside it), so read them as shares, not exact numbers. The order is clear: the walls were the biggest cost on Mini and are now about a third of what they were.

### 7.3 Memory

| # | What | Graphics memory |
| --- | --- | --- |
| 7.3.1 | Baked wall squares (plain walls and far buildings; every edition) | **5.3 MB** (62 squares of 128 × 128 with their smaller copies) |
| 7.3.2 | Shop board atlas (every edition) | 5.3 MB in all, in place of 0.7 MB per board (break-even at 8 boards; the brand stores alone are more) |
| 7.3.3 | Ambient occlusion targets at High | unchanged (allocated at half size, used at a third) |
| 7.3.4 | Load time | One extra shader compiled and dropped for the bake, plus 62 small draws and read-backs. Not timed on its own; the boot times are in 8.0 (they were taken while other work shared the processor, so they are longer than round 15's) `(Needs Discussion)` |

### 7.4 Look (same fixed views, before and after)

| # | View | Result |
| --- | --- | --- |
| 7.4.1 | Light, High and Medium, above Downtown | The same to the eye: far towers now come from the baked squares and no switch line can be seen (picture `cmp_light_high_above.jpg`) |
| 7.4.2 | Light, Low, street and above | Walls flatter: windows and shop fronts as painted, glass shows the sky's colour without reflections; walls a little warmer in colour than the full shader's, which added a whitish sky sheen `(Needs Discussion)`. Ground very close to before (`cmp_light_low_street.jpg`) |
| 7.4.3 | Mini, above Downtown | Very close to before: the Mini already drew the walls with cheap lighting, so the plain walls lose little (`cmp_mini_above.jpg`) |
| 7.4.4 | Ambient occlusion at a third size (High) | No visible change at the measured views: the depth-aware enlargement keeps edges; very thin creases are a little softer |

### 7.5 Screenshots

| # | File | What |
| --- | --- | --- |
| 7.5.1 | `web/test/shots/r16/cmp_mini_above.jpg` | Mini above Downtown: before (top), after (bottom) |
| 7.5.2 | `web/test/shots/r16/cmp_light_low_street.jpg` | Light Low, street: before, after |
| 7.5.3 | `web/test/shots/r16/cmp_light_high_above.jpg` | Light High, above Downtown: before, after (look unchanged) |
| 7.5.4 | Every other view (Low, Very low, Medium, High; Mini street) | Kept out of the repository, in the session's scratch folder |
| 7.5.5 | Note | The three pictures were taken before the last colour tweaks (5.1.5 palette, slightly brighter painted glass) |

## 8.0 Tests

Run on the final code, one browser at a time: `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`.

| # | Test | Edition (file) | Exit code | Time | Note |
| --- | --- | --- | --- | --- | --- |
| 8.1 | `boot.mjs` | Full (109 MB) | 0 | 81 s | title screen reached |
| 8.2 | `boot.mjs` | Light (25.7 MB) | 0 | 80 s | title screen reached |
| 8.3 | `boot.mjs` | Mini (14.0 MB) | 0 | 24 s | title screen reached |
| 8.4 | `minigun.mjs` | lite | 0 | 378 s | 50,000 rpm, .50 BMG, at 5 and 50 frames a second |
| 8.5 | `reload.mjs` | lite | 0 | 420 s | save and continue |
| 8.6 | `heists.mjs` | lite | 0 | 325 s |  |
| 8.7 | `stores.mjs` | lite | 0 | 134 s |  |
| 8.8 | `crew_skills.mjs` | lite | 0 | 193 s |  |
| 8.9 | `map.mjs` | lite | 0 | 224 s |  |
| 8.10 | `achievements.mjs` | lite | 0 | 365 s |  |
| 8.11 | `mini.mjs` | Mini | 0 | 65 s |  |
| 8.12 | `reload.mjs` | Mini | 0 | 227 s |  |
| 8.13 | `stores.mjs` | Mini | not run | — | fails by design (brand stores do not fit the 1 km map) |

Old saves: nothing in the save format changed this round (the new choice `q.plain` is worked out from the quality level, not stored); `reload.mjs` passes on lite and Mini.

## 9.0 Honest expectations

| # | Edition | What to expect on a real machine |
| --- | --- | --- |
| 9.1 | Mini (UHD 605) | The biggest gain of the round: about 30 % less drawing work here, most of it from the walls (about two thirds cheaper) and the ground (about half). On the laptop that should show as more frames a second in the city, where the owner saw 15–23; a steady 30 is more within reach. The look is very close to before |
| 9.2 | Light / Full at Low and Very low | 20–30 % less drawing work here; plainer walls (painted windows, no reflections) and soft patches instead of shadows under cars and people |
| 9.3 | Light / Full at Medium and above | Look unchanged. Small gains (far buildings, sky last, drawing order, smaller ambient occlusion at High) that this machine cannot measure reliably (7.1.7, 7.1.10); expected to be a few per cent on a real graphics card |

## 10.0 Open questions

| # | Question | (Needs Discussion) |
| --- | --- | --- |
| 10.1 | At Medium and above no gain could be measured on this machine (7.1.7). A Performance report (pause menu) from a real machine at High, before and after, would settle whether the far buildings and drawing order help there | (Needs Discussion) |
| 10.2 | The plain walls are a little warmer in colour than the full ones and the glass shows the sky's colour without reflection (7.4.2). Acceptable for Low / Very low, or should the walls be cooled to match? | (Needs Discussion) |
| 10.3 | Far buildings switch to the baked squares at 200 / 280 / 380 m (Medium / High / Ultra). Nearer would save more, farther would show the full walls further. Keep these distances? | (Needs Discussion) |
| 10.4 | The baked squares are 128 × 128 pixels (5.3 MB). At Low a wall right next to the camera is a little soft; 256 × 256 would be sharper for 21 MB. Keep 128? | (Needs Discussion) |
| 10.5 | At Low and Very low, if the player turns Shadows on, only cars and people are drawn into the shadow map (the world's shade stays baked). Is that what is wanted, or should Shadows at Low bring back the world's real-time shadows? | (Needs Discussion) |
| 10.6 | A depth pre-pass was not added (5.5.3). Revisit only if a real-device profile shows overdraw is still a large share | (Needs Discussion) |
| 10.7 | The building kit (sills, cornices, roof plant) and the roads are now among the larger costs on Mini (7.2); a plain version of them could be a next step | (Needs Discussion) |
