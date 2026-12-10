# SBS - Sandbox Simulator: round 26, Mini (2013 look, frame-rate floor, bigger map, more to do, one pack)

Branch `sbs-r26-mini`, started from main at round 25 (`56ca151`), with main at `785ef02` (round 26 cars, HD pack v2, first
stutter fixes) merged in. No pull request was opened and main was not touched. Written for the owner in plain language:
tables first, decimal numbering, every open item flagged `(Needs Discussion)`.

**The most important limit of this report:** every frame time here was measured on a test machine that has no graphics chip:
it draws in software ("SwiftShader") on four processor cores. Nothing was measured on the owner's school laptop (Dell Latitude
3120 / 3190: Celeron N4120 / N5100 class, Intel UHD 600 / Jasper Lake graphics, 4 GB, 1366 x 768). **Whether the Mini edition
holds 27 frames a second on that laptop is not proven here** (Needs Discussion: 11.1). On the test machine **no edition holds
27 frames a second, round 25's Mini included**; the numbers below compare before and after on the same machine.

## 1.0 Summary

| # | Asked for | Result |
|---|-----------|--------|
| 1.1 | A 2013-era look with no texture files | **Built.** New "Modern" look is Mini's default: sun shadows, bloom, the round 25 natural grade and tone mapping, a sky with clouds, haze, reflections of the sky on glass towers, water and car paint, lit windows, street lamps and headlights at night, rain, palms and trees, a far skyline, a day and night clock (Mini had a fixed midday). Surfaces are painted in the browser. Optional "detailed surfaces" (45 painted texture sets with relief and shine, kept in the browser's storage) switch on only where the first play session shows room for them. The old look stays as "Classic". Pictures: section 8 |
| 1.2 | How close to a 2013 game | **Honest answer:** the street views now read like a budget or handheld game of about 2010 to 2013: lit, shadowed, reflective, a real night. They do not reach a 2013 console game: buildings are boxes with painted windows, people and cars are simple, textures are soft. See 4.0 |
| 1.3 | At least 27 frames a second, 1 % lows too, on a low-end machine | **Not shown.** A frame guard now holds frames to 27 a second by lowering the picture first (down to half its size), then effects, trees, draw distance, shadows, then crowds. On the test machine it takes every step and still misses, as round 25's Mini also misses. If the first play session cannot hold 27 even then, the game picks the Classic look for the next start by itself. Measurements: section 6 |
| 1.4 | Bigger map | **0.79 km² to 8.1 km² of land** (about ten times): the whole original island with its eight districts (Downtown, docks, the Boardwalk beach, the Old Quarter, Sunset Hills, Rustbelt, the Airfield, Pine Ridge forest), sea all round |
| 1.5 | More to do | **31 to 100 things to do**, plus **24 collectibles** (there were none): 38 map activities of 16 kinds (races, time trials, air races and flight school at the Airfield, boat races, taxi, tow, ambulance, fire, refuse and bus jobs, bounties, road encounters), 6 races, 20 stunt jumps, 23 missions, 9 heist set-ups and 4 heists |
| 1.6 | Content pack rebuilt; Look pack folded in if better | **One pack now: `SBS-Pack.sbspack`, 21,487,950 bytes** (cap 22,000,000): the five other cities (4.42 MB), the realistic people (10.93 MB: their meshes are now compressed, 10.5 MB down to 6.7 MB) and 85 texture sets (6.07 MB). The game still reads the two older packs. Tested on Light and Mini |
| 1.7 | Light no slower, no bigger than about 23.3 MB | **23,313,564 bytes** (main: 23,270,769; +43 KB of code). Nothing Light draws or runs was changed (4.6) |
| 1.8 | Mini at most 22,000,000 bytes | **14,648,108 bytes** (round 25: 14,550,322) |
| 1.9 | Tests | Pass: boot, reload, heistgo (Mini; it failed in round 25), lookpack.mjs on Light and Mini, the pack test with the new one pack on Light and Mini, lookpack.test.mjs. Missions on Mini 5 of 6 (round 25: 1 of 6). Weather on Light did not finish in its time limit; gl_limits on Full could not check normal maps without the Full textures (limits themselves fine). Section 9.0 |
| 1.10 | Old Mini faults | Fixed: heists could not be finished in Mini (the "switch to the one going in" step waited for a character switch Mini forbade). Not looked at: the New York boat at the moorings, The Four (9.2) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | The owner sends Mini by e-mail and plays it on a school laptop. It "looks like a game from 1995"; it should look like 2013, hold 27 frames a second, have a bigger map and more to do |
| 2.2 | Scope | The Mini edition's look, map, activities and automatic settings; one pack for Light and Mini; tests and pictures. All Mini choices of this round are in one new file, `web/src/core/mini26.js`, read by `core/edition.js` (merge-friendly) |
| 2.3 | Out of scope | Car shapes (`web/src/vehicles`, session sbs-r26-cars), the HD pack (sbs-r26-hdpack), the people code: hair fitting and animation (`humans.js`, `hair.js`, `poses.js`, `figure.js`, session sbs-r26-people). None of those files was edited (Needs Discussion: 11.6) |
| 2.4 | Assumption | The test machine's software drawing stands in for a graphics chip only as a relative measure |
| 2.5 | Assumption | "Before" is round 25's Mini built from `56ca151`, measured on the same machine right before or after "after" |
| 2.6 | Constraint | Mini at most 22,000,000 bytes, no texture files in it; Light no slower or bigger; no new npm packages; no paid generation; original content only; security unchanged (no unsafe-eval, strict content security policy, the same narrow IPC); one browser at a time |

## 3.0 What was built

### 3.1 The Modern look (Mini's default)

| # | Part | What it does | Where |
|---|------|--------------|-------|
| 3.1.1 | Pipeline | Mini draws with the game's own lit pipeline (the "Medium" level with Mini's trims) instead of round 15's simple "Potato" materials | `core/settings.js` (MINI_FORCED_MODERN), `core/edition.js` (POTATO only with Classic) |
| 3.1.2 | Kept per millisecond | One sun shadow cascade (512 px, 45 m, redrawn every second frame; the static world's shadows are baked), bloom (3 levels), exposure, tone mapping and the round 25 natural grade, golden hour, the sky with clouds, a 64 px reflection probe (glass, water, car paint), 4 street lamps lighting the road at night, neon and headlights, gentle waves on the water | as above, `world/pbr/post.js`, `world/water.js` |
| 3.1.3 | Left out | Temporal upscaling, motion blur, screen-space reflections, light shafts, ambient occlusion pass, heat haze, refraction, FXAA (measured +20 % frame time on the test machine) | `core/settings.js` |
| 3.1.4 | Buildings | The game's painted window facades (cleaner from afar than the photographic facade over painted textures, and cheaper); instanced things now cast sun shadows | `world/city.js`, `render/instcull.js` |
| 3.1.5 | Drawn size | 85 % of the window, at most 640,000 pixels (about 1066 x 600 on the 1366 x 768 laptop) | `core/settings.js` |
| 3.1.6 | Detailed surfaces (optional) | 45 texture sets painted in the browser by rule: asphalt with stones, patches and cracks, pavement slabs, cobbles, pavers, five bricks, plaster, stucco, concrete with form lines, cladding, corrugated iron, metal plate, containers, rust, planks, siding, roof tiles, gravel roofing, grass, dry grass, forest floor, leaves, sand with ripples, gravel, dirt, desert, rock, bark, nine floors. Each has colour, relief (normal) and shine (roughness) maps, the Light edition's sizes and layout. Painted in 2.8 s on the test machine, kept in IndexedDB (2.5 MB), read back in well under a second at later starts | `assets/proctex.js`, `world/pbr/pbr.js` |
| 3.1.7 | Why optional | They cost about 60 % more drawing time on the test machine (12.8 against 20.5 frames a second at the same view). They are switched on for the next start only if the first play session shows the room (the slowest 1 % of frames under 22 ms at the full picture); Settings, "Surface detail" sets them by hand | `core/miniguard.js` |
| 3.1.8 | Classic look | Rounds 15 to 25's look, kept for the weakest machines: Settings, Picture, "Mini look" (applies from the next start) | `core/mini26.js` |

### 3.2 The frame guard (27 a second)

| # | Step | What happens | Where |
|---|------|--------------|-------|
| 3.2.1 | Late | A frame over 37 ms (under 27 a second) counts as late (was the target plus half a refresh, 41.7 ms) | `core/floor.js`, `core/dynres.js` (lateCap) |
| 3.2.2 | First: picture size | Dynamic resolution lowers the drawn picture at once, to half of it at the lowest, and brings it back slowly | `core/dynres.js` (level mini26) |
| 3.2.3 | Then: the floor's steps | Effects and reflections, trees and props, draw distance, sun shadows, plainer walls, the picture to 45 % and 40 %; when the processor is the cause: fewer particles, crowds and cars, slower world building, half-rate simulations | `core/floor.js` (gentle) |
| 3.2.4 | First start on software drawing | Starts at 60 % of the picture | `core/miniguard.js` |
| 3.2.5 | The first start's automatic pick | If every step is taken and the slowest 1 % is still under 27 a second for 30 s, a player who never chose a look gets Classic from the next start (remembered, told on screen). A player who chose Modern by hand is only advised. The pick runs once, then is remembered | `core/miniguard.js` |

### 3.3 The bigger map

| # | Item | Before | After |
|---|------|--------|-------|
| 3.3.1 | Land | 1 km x 1 km of Downtown, 0.79 km² | The whole old island, 8.1 km² (3.8 x 2.7 km) |
| 3.3.2 | Districts | 1 (Downtown) | 8: Downtown Core, Harborside, The Boardwalk, Old Quarter, Sunset Hills, Rustbelt, The Airfield, Pine Ridge |
| 3.3.3 | How | Built by the game's own rules (the island the Full edition had before the Miami map data); no file added; streaming as in every edition | `core/mini26.js` (MINI26_ISLE, MINI26_WORLD), `world/plan.js` |
| 3.3.4 | Places in missions | Every kind of place was looked for in Downtown | Each kind goes to the island district most like it (docks to Harborside, farms and forests to Pine Ridge, suburbs and golf to Sunset Hills...) | `core/mini26.js` (MINI26_DISTRICT_MAP) |

### 3.4 More to do

| # | Kind | Before | After |
|---|------|--------|-------|
| 3.4.1 | Map activities | 2 (a street race, a taxi rank) | 38 of 16 kinds: flight school 2, air races 2, boat races 2, street race 1, time trials 3, taxi 1, tow 2, ambulance 3, fire 3, refuse 2, bus 2, bounties 3, lifts 3, chases 2, breakdowns 4, drunk drivers 3 |
| 3.4.2 | Races (round 7 circuits) | 3 | 6 |
| 3.4.3 | Stunt jumps | 3 | 20 |
| 3.4.4 | Missions | 13 | 23 (added: Push to Start, Gulls' Run, The Lighthouse Parcel, Stormchaser, Mall Rats, Harvest Moon, Quarry Rules, Sawdust, Blackpine Pursuit, Route 27 Express) |
| 3.4.5 | Heists and set-ups | 3 heists, 7 set-ups | 4 heists (added: The Route 40 Haul), 9 set-ups |
| 3.4.6 | **Total** | **31** | **100** |
| 3.4.7 | Collectibles | 0 | 24 (11 postcards, 13 hidden packages) |
| 3.4.8 | Systems back in Mini | - | Service jobs and road encounters (what the job markers start), skills that grow with use, slow-motion moments |

### 3.5 One pack for Light and Mini

| # | Item | Value |
|---|------|-------|
| 3.5.1 | File | `web/dist/SBS-Pack.sbspack` (`node web/build.mjs --pack`), 21,487,950 bytes |
| 3.5.2 | Choice, in order | 1. the five cities' map data (the bigger map again); 2. the people, only if at least 5.5 MB stays for the look; 3. the look parts that change the picture most per byte (Light's texture sets, trees, car shading, extra surfaces, detail, props, sharper pictures) in the rest |
| 3.5.3 | People smaller | Their meshes are gzipped in the pack (10.5 to 6.7 MB) and unpacked by the browser's own decompressor at the start |
| 3.5.4 | Old packs | Still accepted; the one pack is stored once and both halves point at it, each removable on its own |
| 3.5.5 | Format | The round 24 format with a third kind, "pack", checked half by half with the same rules | `assets/lookpack_format.js`, `assets/lookpack.js`, `tools/lookpack.mjs` |
| 3.5.6 | Mini on the school laptop | Mini needs no pack at all: it looks its best without one (the owner's rule). The pack adds the cities and, on request, the people (off by default in Mini) |

## 4.0 How close to a 2013 game (honest)

| # | Feature of a 2013 game | Mini now | Gap |
|---|------------------------|----------|-----|
| 4.1 | Real-time sun shadows | Yes, near the camera (45 m) | Small map and soft beyond that |
| 4.2 | Bloom, tone mapping, colour grade | Yes | - |
| 4.3 | Reflections on glass, cars, water | Sky reflections (a probe) | No reflections of the street itself |
| 4.4 | Night lighting | Lit windows, 4 lamps, headlights, neon | Fewer lights than a 2013 city |
| 4.5 | Detailed textures with relief | Only with "detailed surfaces", where there is room | Painted, soft; no photographs |
| 4.6 | Buildings | Boxes with painted windows and shop fronts | No modelled detail |
| 4.7 | People and cars | Simple figures (the realistic people only with the pack) | Far from 2013 characters |
| 4.8 | Overall | Like a budget or handheld game of about 2010 to 2013 in the street; the wide views are better than that | Not a 2013 console game (Needs Discussion: 11.2) |

## 5.0 Business rules

| # | Rule |
|---|------|
| 5.1 | Mini looks its best with no pack: everything it draws is made in the browser |
| 5.2 | The picture gives way before the frame rate: size first, then effects, then the world, then crowds |
| 5.3 | The first start's pick is made once and remembered; a choice the player made by hand is never changed by it |
| 5.4 | The detailed surfaces are only switched on where they were measured to fit |
| 5.5 | Light and the other editions draw exactly as before (every change is gated by the Mini edition, or by POTATO, which only Mini Classic sets) |
| 5.6 | A pack never makes Mini or Light carry what does not fit in 22,000,000 bytes |

## 6.0 Measurements

### 6.1 The reference ("low-end stand-in")

| # | Item | Value |
|---|------|-------|
| 6.1.1 | Drawing | SwiftShader (software, no graphics chip), four processor cores |
| 6.1.2 | Processor | Chrome's own throttling at 2x (stands in for a Celeron's slower cores) |
| 6.1.3 | Window | 640 x 360 (Mini's default draws 85 % of it) |
| 6.1.4 | Drive | 60 s of the player's car following a road route, after 15 s of warm-up, real time (not stepped); every drawn frame timed by the clock |
| 6.1.5 | Why not 4x | At 4x, round 25's Mini drew 11.5 frames a second; nothing could be compared (Needs Discussion: 11.1) |
| 6.1.6 | Against the Dell | Estimate only: software drawing is about a third of a UHD 600's speed at shading and far slower at geometry, so this stand-in is probably harsher than the laptop. Not proven |

### 6.2 Frame rate: average, 1 % low, 0.1 % low

Milliseconds per frame (frames a second in brackets); lower milliseconds are better. 27 a second is 37 ms.

| Setup | Build | Average | 1 % low | 0.1 % low | Worst frame | Frames under 27/s |
|-------|-------|---------|---------|-----------|-------------|-------------------|
| Reference (2x CPU, 640 x 360) | Round 25 Mini | 49.9 (20.0) | 129.7 (7.7) | 275 (3.6) | 275 | 90.9 % |
| Reference (2x CPU, 640 x 360) | Round 26 Mini, Modern | 118.8 (8.4) | 295.0 (3.4) | 436.7 (2.3) | 437 | 100 % |
| No throttle, 640 x 360 (40 s) | Round 25 Mini | 41.1 (24.3) | 113.2 (8.8) | 288.0 (3.5) | 288 | 61 % |
| No throttle, 640 x 360 (40 s) | Round 26 Mini, Modern | 50.0 (20.0) | 131.3 (7.6) | 461.2 (2.2) | 461 | 99 % |
| No throttle, 1366 x 768 (the Dell's screen) | Round 25 Mini | 92.0 (10.9) | 197.2 (5.1) | 311.0 (3.2) | 311 | 100 % |
| No throttle, 1366 x 768 | Round 26 Mini, Modern | 97.3 (10.3) | 212.4 (4.7) | 468.7 (2.1) | 469 | 100 % |

What it means: with the slower processor, the Modern look runs at less than half of round 25's rate on this machine. Its script time doubled (23.3 against 11.8 ms a frame) with the bigger island and the systems that came back. On the Dell's screen without throttling both run at about 10 frames a second, limited by the software drawing. On machines like this, the first play session's pick (3.2.5) sends the player to the Classic look. Whether the Dell's real graphics chip holds Modern at 27 is open (11.1).

### 6.3 firstdrive (the game's own work per frame, stepped; 480 x 270)

| Phase | Build | Average | 1 % low | 0.1 % low | Frames over 50 ms |
|-------|-------|---------|---------|-----------|-------------------|
| First drive | Round 25 Mini | 4.67 | 33.85 | 135.7 | 2 (worst 136) |
| First drive | Round 26 Mini | 5.74 | 53.25 | 215.1 | 3 (worst 215, 128, 78) |
| Warm drive | Round 25 Mini | 3.82 | 14.04 | 43.5 | 0 |
| Warm drive | Round 26 Mini | 4.00 | 9.10 | 10.0 | 0 |

No new shader was compiled in play in either build. The three long frames right after Play are not explained by any part the game times (Needs Discussion: 11.4).

### 6.4 drive_stutter (out of the city, the countryside, back)

| Leg | Script: avg / 1 % / 0.1 % (ms) | Script and drawing (drawn frames): avg / 1 % / 0.1 % (ms) |
|-----|------------|------------|
| Out: city and highway | 2.02 / 10.47 / 25.13 | 8.14 / 24.4 / 42.1 |
| On: countryside | 1.87 / 9.09 / 26.98 | 7.19 / 15.79 / 21.0 |
| Back: warm | 1.80 / 6.48 / 8.40 | 6.87 / 39.13 / 89.2 |

Round 25's Mini could not run this test: its 1 km map has no countryside to drive to.

### 6.5 Script spikes seen (stutter on a slow processor)

| # | Part | Worst seen (test machine, no throttle) | On a Celeron (about 3x slower) |
|---|------|--------|--------|
| 6.5.1 | World streaming | 9.2 ms | about 28 ms (Needs Discussion: 11.4) |
| 6.5.2 | "Roster" (the four characters), once | 13.6 ms | about 40 ms |
| 6.5.3 | Phone, once | 10.6 ms | about 32 ms |

### 6.6 Start and memory

| # | Item | Round 25 Mini | Round 26 Mini |
|---|------|---------------|---------------|
| 6.6.1 | Page opened to the title screen (test machine) | 13.3 s | 22.7 s (boot test: 23.3 s) (Needs Discussion: 11.3) |
| 6.6.2 | Painting the detailed surfaces (first time) | - | 2.8 s (later starts: read from storage) |
| 6.6.3 | Script memory while driving | 304 MB | 410 MB (graphics memory not measured) |
| 6.6.4 | Draw calls / triangles while driving (reference) | 74 / 128,762 | 68 / 196,946 |

## 7.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 7.1 | The browser refuses IndexedDB (private window, school policy) | The detailed surfaces are painted at every start (2.8 s); nothing else changes |
| 7.2 | Painting fails | The plain painted look is used; Settings says why (window.__NH_PROCTEX.problem) |
| 7.3 | Every guard step taken and still slow | First start: Classic from the next start, said on screen; otherwise advice on screen once |
| 7.4 | A pack file that is damaged, too big or of an unknown kind | Refused with the reason in plain words; the installed pack stays |
| 7.5 | The people in the pack cannot be unpacked | The game starts without them and says why |
| 7.6 | A mission place the island cannot give | The mission is not offered in Mini (Night Drop was taken out for this reason) |

## 8.0 Pictures

`web/test/shots/r26mini/`: street and wide views, day, dusk, night and rain, before (`*_before.jpg`) and after (`*_after.jpg`),
1280 x 720, and two side-by-side sheets (`sheet_street_before_after.jpg`, `sheet_wide_before_after.jpg`; left before, right after).
Round 25's Mini has a fixed midday, so its dusk and night pictures are midday. Dusk is taken at 18:24. The frame guard is held at full picture while the
pictures are taken (what a machine that holds the rate sees). The detailed surfaces are not in these pictures (off by default).

## 9.0 Test results

### 9.1 Tests

| # | Test | Edition | Result |
|---|------|---------|--------|
| 9.1.1 | boot.mjs | Mini | **Pass** (title screen in 23.3 s) |
| 9.1.2 | reload.mjs | Mini | **Pass** |
| 9.1.3 | missions.mjs | Mini | **5 of 6** (round 25: 1 of 6). Still failing: "story" (it reads Acts 5 and 6, which Mini leaves out) |
| 9.1.4 | heistgo.mjs | Mini | **Pass** (round 25: fail) |
| 9.1.5 | lookpack.mjs | Light, Mini | **Pass**, both |
| 9.1.6 | contentpack.mjs with the new one pack | Light, Mini | **Pass**, both (install, restart, the five cities offered, a flight to New York and back, people on and off, a damaged pack refused, remove) |
| 9.1.7 | lookpack.test.mjs | (node) | **Pass** |
| 9.1.8 | weather.mjs | Mini | Cannot run: it needs the disasters system, which Mini leaves out by design. Light: see 9.1.10 |
| 9.1.9 | missions / heistgo | Light | Not run this round (Needs Discussion: 11.5) |
| 9.1.10 | weather.mjs | Light | **Did not finish**: the weather state, rain (road wetness, puddles, grip) and snow parts ran, then the test's own 12-minute limit stopped it on this slow machine. Light's code was not changed by this round, but that is not proven by a pass (Needs Discussion: 11.5) |
| 9.1.11 | gl_limits.mjs | Full (built without the downloaded Full textures) | **Fail as a test, limits fine**: 171 shaders, at most 8 textures in one (Windows allows 16), every program linked; it stops because the Full textures are not downloaded on this machine, so the normal maps it checks were never read (Needs Discussion: 11.5) |
| 9.1.12 | r26fps.mjs, r26count.mjs, r26shots.mjs (new) | Mini | Measurements only (sections 6, 3.3, 3.4, 8) |

### 9.2 Old Mini faults

| # | Fault | Status |
|---|-------|--------|
| 9.2.1 | Missions and heists fail in Miami | **Fixed** for heists: a mission's own "switch" step may now switch characters in Mini (`game/roster.js`, `game/missions/steps.js`) |
| 9.2.2 | No boat at the moorings in New York | Not looked at (Needs Discussion: 11.5) |
| 9.2.3 | The Four missing | By design in Mini ("four" is one of the systems Mini leaves out); not changed (Needs Discussion: 11.5) |

## 10.0 Files

| # | File | What |
|---|------|------|
| 10.1 | `web/src/core/mini26.js` (new) | All Mini choices of this round: looks, map, districts, kinds, systems, missions |
| 10.2 | `web/src/core/miniguard.js` (new) | The frame guard, the first start's pick, the two Settings rows |
| 10.3 | `web/src/assets/proctex.js` (new) | The painted texture sets and their cache |
| 10.4 | `web/src/core/edition.js`, `settings.js`, `autotune.js`, `floor.js`, `dynres.js` | Mini's settings, the 27 a second late limit |
| 10.5 | `web/src/world/plan.js`, `city.js`, `lots.js`, `water.js`, `pbr/pbr.js`, `pbr/post.js`, `render/instcull.js` | Map size, look |
| 10.6 | `web/src/game/game.js`, `activities_map.js`, `roster.js`, `missions/steps.js` | Clock, guard, collectibles, heists |
| 10.7 | `web/src/assets/lookpack.js`, `lookpack_format.js`, `web/tools/lookpack.mjs`, `web/build.mjs` | The one pack |
| 10.8 | `web/test/r26fps.mjs`, `r26count.mjs`, `r26shots.mjs`, `web/test/r26perf/` | New tests and their results |

## 11.0 Open questions

| # | Question |
|---|----------|
| 11.1 | (Needs Discussion) Does Modern Mini hold 27 frames a second on the Dell Latitude 3120 / 3190? It needs one run on the laptop: start Mini, play two minutes, then Settings shows what the guard took. If the guard ends on Classic there, the laptop gets round 25's look with the bigger map and more to do |
| 11.2 | (Needs Discussion) Is "a budget game of about 2010 to 2013" close enough? Going further needs modelled building detail and better characters, which cost frame rate on that laptop |
| 11.3 | (Needs Discussion) The first start takes about 23 s on the test machine (target about 20 s): the bigger island is planned and built at the start. Building the far districts after the title screen would cut it |
| 11.4 | (Needs Discussion) Stutter: the long frames right after Play (215 ms) and the streaming and one-off spikes of 6.5 are not fixed |
| 11.5 | (Needs Discussion) Not done this round: missions and heistgo on Light, the New York boat, The Four in Mini |
| 11.6 | (Needs Discussion) Hair fitting and human-like animation were asked in the resume message but belong to the people session (sbs-r26-people); this branch did not touch the people code |
| 11.7 | (Needs Discussion) The one pack holds the people only because their meshes are compressed; a Light player who prefers more texture detail to the people could use a pack built with `--no-people` (17 MB of look) |

## 12.0 Release build note (parent session)

| # | Item | Detail |
|---|---|---|
| 12.1 | Built from | main 785ef02 plus this branch, in the full build tree (with every asset) |
| 12.2 | Sizes | Mini 14,648,108 B; Light 23,314,181 B; SBS-Pack.sbspack 21,504,157 B |
| 12.3 | Pack contents | In the full build tree the people part is 12.5 MB (round-25 people), which leaves less than LOOK_MIN for the look, so `planOnePack` leaves the people out and the pack carries the five cities (4.42 MB) and 85 look sets (17.0 MB). People HD skins are off at Low in any case **(Needs Discussion: people or more look in the pack)** |
| 12.4 | Checks | boot passed on the Mini and Light built here. The Look and Content packs in `play/` are replaced by the one pack; the game still reads the older two |
