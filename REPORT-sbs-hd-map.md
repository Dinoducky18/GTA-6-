# SBS - Sandbox Simulator — the HD map (branch `sbs-hd-map`)

A bigger map for the new desktop-only **HD edition**: about **89 km² of new land (+56 %)** south of the
Miami quarter — more of Miami, suburbs, farmland, a small town, a lake with cabins, an airport and a
marina — joined to the existing map by a bridge and a causeway. Full, Light, lite and Mini are unchanged.

---

## 1.0 Purpose

| # | Item | Detail |
|---|------|--------|
| 1.1 | Owner's request | Make the map bigger for the HD edition: about +50–80 % more land, continuing the existing geography with clean seams. |
| 1.2 | What it must contain | (a) a larger Miami with new, dense, varied districts; (b) more countryside: farmland, a small inland town, a lake with cabins, a motorway linking it all; (c) an airport with runways; (d) a harbour/marina with piers and slips. Original names only. |
| 1.3 | What must work there | Roads, junctions, traffic routes, GPS, the minimap and the full-screen map (M), streaming, level of detail and far culling, saving and loading; traffic, people, shops, parked cars, props, and marker points for new activities. |
| 1.4 | What must not change | The Full, Light and Mini maps. Old saved games must still load. |

## 2.0 Scope

| # | In scope | Where |
|---|----------|-------|
| 2.1 | The switch: `isHD()` / `HD` | `web/src/core/edition.js` — true when `window.__NH_EDITION === 'hd'` (the HD build, made on branch `sbs-hd-assets`), or when the Full (or the tests' lite) file is opened with `?hd=1` in its address. |
| 2.2 | The new land's shape, districts, heights, highways, airport, links | `web/src/world/hd/hdplan.js` (new), wired into `web/src/world/plan.js` |
| 2.3 | What stands there beyond each district kind's own buildings | `web/src/world/hd/hdcontent.js` (new): cabins, helipad, lake jetties, one-off places, garages/hospitals/police/taxis/boats/aircraft spots |
| 2.4 | Two new looks for city blocks | `web/src/world/lots.js`: Calle Verde's low pastel blocks; Lumen Yards' painted warehouses ("murals") |
| 2.5 | A second airport field | `web/src/world/districts/meridian.js`: the airport builder now serves every airport in `AIRPORTS` |
| 2.6 | Things to do, stores, clothes shops, side jobs on the new land | `game/actsites.js`, `storesites.js`, `stylesites.js`, `sidesites.js`: a pass of their own for the new land, after the old map's |
| 2.7 | Markers and hooks for the new activities | `web/src/game/hdsites.js` (new), installed in `game.js` (does nothing outside HD) |
| 2.8 | Tests | `web/test/hdmap.mjs` (new), `web/test/mem_hd.mjs` (new) |

| # | Out of scope | Why |
|---|--------------|-----|
| 2.9 | Asset loading and materials | Branch `sbs-hd-assets` (not touched) |
| 2.10 | Vehicle physics (planes, helicopters, boats) | Branch `sbs-hd-vehicles` (not touched). The runway, helipad and slips are ready for them. |
| 2.11 | The new activities' game logic | Branch `sbs-hd-activities`: this branch gives it marker points and a hook (`game.hdSites.on(kind, fn)`), see 5.5 |
| 2.12 | Building the HD edition's own file | Branch `sbs-hd-assets`. Here HD is tested with `?hd=1`. |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | "+50–80 % more land" is measured the way the game measures its land at start-up (land above the sea, the swamp and the Miami quarter included): **158.6 km² before, 247.9 km² in HD (+89.3 km², +56 %)**. |
| 3.2 | The existing Miami quarter is real map data (OpenStreetMap) whose real Wynwood, Little Havana and Brickell are already in it. The "more Miami districts" are therefore new, invented districts *like* them, with original names, on new land next to the quarter. |
| 3.3 | The new land goes south of the Miami quarter: south is the only side with open sea (north is the Keys, east and west are the edges of the world), and growing the map southwards costs the least memory (the height map grows by whole rows; see 7.0). |
| 3.4 | The lite build (the tests' build, the same game as Full without the photo textures) may also be switched to HD with `?hd=1`, so the tests can run without the 620 MB asset pack. **(Needs Discussion)** if `?hd=1` should work on the Full file only. |
| 3.5 | Old saves are saves made without HD (Full / Light). A save made in HD and opened in an edition without the new land starts at the usual starting spot (the save's position is not on that map). |

## 4.0 Constraints

| # | Constraint | How it was handled |
|---|------------|--------------------|
| 4.1 | Full, Light and Mini must stay exactly as they were | Every addition is behind `HD`. A node.js check plans the whole map (districts, roads, buildings' places, things to do, ramps, postcards, packages, stores, shops, side jobs, property) on `main` and on this branch without HD and compares them: **identical** (8.3). |
| 4.2 | Old saves and progress keep working in HD | Saved progress is kept by id (things to do, postcards, packages, stores, properties). Every id and position of the old map is the same in HD (checked one by one, 8.2); the new land's things come after them with new ids. Roads keep their numbers too (the new land's are numbered after the Miami quarter's). |
| 4.3 | No graphics card here | Chromium draws with SwiftShader (software). Frame rates mean nothing here; memory of the game tab and script time per part are comparable. |
| 4.4 | One browser at a time; about 6 hours | All browser tests and measurements were run one after another. |
| 4.5 | Other sessions' areas | No edits to asset loading, materials, vehicle physics or activity logic. |

## 5.0 The new areas

### 5.1 Where it is

| # | Item | Detail |
|---|------|--------|
| 5.1.1 | Position | South of the Miami quarter, game coordinates x −6 500 … 4 300 (mainland), z 14 550 … 22 550; the barrier island x 5 050 … 6 000, z 14 500 … 18 800. The world now ends at z 23 000 (was 14 200). |
| 5.1.2 | Seam with Miami | A channel of about 500 m south of the quarter's south shore (The Roads, Brickell, Shenandoah). Nothing of the Miami quarter was changed except where the two links reach its streets. |
| 5.1.3 | Links | **Banyan Bridge** (621 m): from Brickell's south end to the Palmetto Parkway. **Sunrise Causeway** (2.76 km): from South Beach's south end to Palmetto Beach. Both four-lane avenues on embankments, built like the quarter's own causeways. |
| 5.1.4 | Inside | **Sunrise Motorway** east–west across the whole new land (and over Coquina Sound to the island on a causeway); **Palmetto Parkway** north–south from the Banyan Bridge to the south coast. 997 km of roads in 22 152 pieces. |

### 5.2 The districts (land measured at start-up)

| # | District | Like | Kind | Land (km²) | What is there |
|---|----------|------|------|-----------|---------------|
| 5.2.1 | Calle Verde | Little Havana | old town | 4.49 | One- to three-storey pastel blocks, a shop on almost every busy frontage, courtyards |
| 5.2.2 | Lumen Yards | Wynwood | brick blocks | 3.63 | Brick tenements, and about half the lots warehouses turned galleries with big painted wall panels (murals), parked vans |
| 5.2.3 | Banyan Financial District | Brickell | glass towers | 3.95 | Dense glass and office towers on podiums, plazas with palms |
| 5.2.4 | Coquina Grove | Coconut Grove | marina | 10.42 | Villas on finger islands, 331 canals, private docks; **the marina**: piers into the sound with boats in their slips |
| 5.2.5 | Grove Village | Coconut Grove | villas | 3.69 | Hillside villas, gardens, pools |
| 5.2.6 | Palmetto Beach | North Beach (Miami Beach) | Art Deco | 4.06 | Beachfront hotels, the ocean beach, a causeway from South Beach and one from the mainland |
| 5.2.7 | Brisa Park | suburb | suburb | 7.03 | Houses, cul-de-sacs, a mall, a fire station |
| 5.2.8 | Westwind | suburb | suburb | 3.64 | Houses, a church, a police station |
| 5.2.9 | Sawtooth Field | regional airport | airport | 11.53 | **The airport**: levelled field, a 1.8 km × 50 m runway with markings and lights, taxiway, apron, terminal, control tower, hangars, cargo sheds, airliners at the gates, a **helipad**, three light aircraft on the apron |
| 5.2.10 | Redbank Farms | farmland | farm | 12.19 | Fields, farmsteads, barns, silos, farm tracks |
| 5.2.11 | Orange Hollow | small inland town | town | 2.43 | Main street with a diner, a motel, a store, a church, a clinic, the sheriff |
| 5.2.12 | Sugarloaf Plains | farmland | farm | 6.23 | Fields and farms, the south coast |
| 5.2.13 | Tallow Lake | lake with cabins | woods | 6.94 | **The lake** (about 0.6 km², 7 m deep) with wooden cabins round it (porch, pickup, fire ring), jetties with rowing boats, boats to take |
| 5.2.14 | Hammock Woods | forest | forest | 4.05 | Forest on a low ridge, two campsites |
| 5.2.15 | Saltgrass Flats | farmland | farm | 5.02 | Fields in the south-west |
| | **Total** | | | **89.3** | +56 % on the 158.6 km² there was |

### 5.3 Life

| # | Item | Result (test `hdmap.mjs`) |
|---|------|---------------------------|
| 5.3.1 | Traffic and people | Run by the existing systems on the new streets (city, suburb and country densities). Seen near the player: Banyan 4 cars / 5 people, Calle Verde 3 / 5, Orange Hollow 1 / 2 (the test's settings; the counts are low here because the software renderer runs at 1–2 frames a second) |
| 5.3.2 | Stores of the existing chains | 26 on the new land: Target, Publix, Best Buy, Apple, CVS, Walgreens, 7-Eleven, McDonald's, Chick-fil-A, Taco Bell, Starbucks, Walmart, The Home Depot, Wawa, AutoZone (ids `hd_store_…`) |
| 5.3.3 | Clothes shops, barbers, tattoo parlours | 8 (ids `hd_…`) |
| 5.3.4 | The map's things to do | 373 places of 53 kinds (races, taxi ranks, bars, gyms, jobs, encounters, fishing, a flight school and an air race at Sawtooth Field...), 33 stunt ramps, 98 postcards, 98 hidden packages, 84 side jobs |
| 5.3.5 | Services | 2 garages, 2 gun shops, 3 taxi ranks, 2 hospitals, 3 police stations, a motorbike rental, 6 boats (marina, canals, lake), 3 aircraft |
| 5.3.6 | Parked cars and props | Made by the districts' own rules (kerbside cars, street furniture, lamps, trees, farm clutter) |

### 5.4 Markers and hooks for the new activities (`game/hdsites.js`)

| # | Marker (id) | Where | For |
|---|-------------|-------|-----|
| 5.4.1 | `hd:flight:0` | Sawtooth Field flight desk (with the runway's ends) | flying lessons, charter flights |
| 5.4.2 | `hd:heli:0` | Sawtooth Field helipad | helicopter tours |
| 5.4.3 | `hd:marina:0`, `hd:marina:1` | Coquina Grove yacht basin, boat slips | boat hire, charters |
| 5.4.4 | `hd:lake:0`, `hd:lake:1` | Tallow Lake jetty, cabins | fishing, canoe hire |
| 5.4.5 | `hd:farm:0`, `hd:farm:1` | Redbank Farms, Sugarloaf Plains farmyards | tractor jobs, crop dusting |
| 5.4.6 | `hd:beach:0` | Palmetto Beach | beach games |
| 5.4.7 | `hd:motorway:0` | Sunrise Motorway, west end | a time trial |
| 5.4.8 | `hd:gallery:0` | Lumen Yards | the mural tour |
| 5.4.9 | `hd:market:0` | Calle Verde | the street market |

How the other session uses it: `game.hdSites.on('heli', (site, game) => { … })`. Every marker is on both maps (legend "New areas (HD)"); once a kind has a hook, standing at its marker shows "E: <name>" and E runs the hook.

## 6.0 What else works there

| # | Item | How |
|---|------|-----|
| 6.1 | Roads and junctions | The game's lattice of streets extended south over the new land: square grids in the city, gently curving roads in the country; traffic lights by the same rules as elsewhere |
| 6.2 | Traffic routes and GPS | The new roads are one network with the rest (every one of the 17 533 junctions and bends is reached from Downtown Core). The GPS routes from Downtown Miami to Orange Hollow (12.9 km), Sawtooth Field (13.2 km) and Palmetto Beach (13.0 km) |
| 6.3 | Minimap and full-screen map | Both drawn from one picture of the whole world, which now covers the new land (2048 × 5042 pixels, was 2048 × 3717); the new markers are in the legend |
| 6.4 | Streaming, level of detail, far culling | The new land streams in chunks of 200 m like the rest, with the same budgets (2.5 ms of building a frame, the same full and silhouette radii); the far terrain, the water and the far culling are worked out over the whole world, which includes it |
| 6.5 | Saves | A save keeps the position; a save in Calle Verde loads there after a reload (8.1) |
| 6.6 | Route 3 and Route 27 | End where the new land begins (their lattice lines would otherwise have run on south through it, one across the runway) |

## 7.0 Memory and performance

Measured with `web/test/mem_hd.mjs` at **High**, the Full file (no photo textures on this machine), after
**3 minutes of driving** (game time) at 60 m/s along the GPS's route. Software drawing here runs at about one frame a
second at High, so three minutes cover about 7 km: with HD from Downtown Miami through Brickell and over the Banyan
Bridge into the new land; without HD round the Miami quarter (Downtown Miami, Little Havana, Brickell). The
streaming budgets are unchanged (2.5 ms of building per frame, the same full-detail and silhouette radii, chunks
dropped behind the car as before), so what the new land adds is mostly the bigger maps held for the whole world.

### 7.1 Measured

| # | Measure (High, Full file, after 3 minutes of driving) | Without HD | **HD** | Change |
|---|---|---|---|---|
| 7.1.0 | Route driven | 7.1 km round the Miami quarter | 7.2 km: the quarter, Brickell, over the Banyan Bridge into the Banyan Financial District (furthest south z 14 690) | |
| 7.1.1 | Game tab: Chrome's private footprint (its Task Manager's figure) | 1523 MB | 1647 MB | +124 MB (+8 %) |
| 7.1.2 | Game tab: resident memory (RSS) at the end | 1673 MB | 1797 MB | +124 MB (+7 %) |
| 7.1.3 | Game tab: highest resident memory during the drive | 1847 MB | 1949 MB | +102 MB (+6 %) |
| 7.1.4 | JavaScript heap, objects (CDP) | 96 MB | 140 MB | +44 MB (+46 %) |
| 7.1.5 | JavaScript heap with typed arrays (performance.memory) | 1037 MB | 1124 MB | +87 MB (+8 %) |
| 7.1.6 | Graphics memory the game counts (its ledger) | 535 MB | 542 MB | +7 MB (+1 %) |
| 7.1.7 | GPU process footprint (SwiftShader here) | 940 MB | 961 MB | +21 MB (+2 %) |
| 7.1.8 | Lattice chunks of 200 m held at most (the Miami quarter's own streets are not counted in this number, so without HD it is low) | 65 | 183 | (not comparable) |
| 7.1.9 | Time to the title screen | 41.6 s | 45.1 s | |
| 7.1.10 | Longest streaming step of a frame | 11.2 ms | 15.5 ms | |
| 7.1.11 | Traffic cars / people at the end | 14 / 34 | 27 / 70 | |

| # | Part of the frame (script time, ms per frame: average, worst frame) | Without HD | **HD** |
|---|---|---|---|
| 7.1.12 | draw | 30.97 (2629.7) | 24.15 (1923.5) |
| 7.1.13 | People | 1.40 (11.2) | 2.52 (25.6) |
| 7.1.14 | hud | 1.28 (12.1) | 1.78 (20.8) |
| 7.1.15 | Traffic | 0.73 (30.4) | 1.22 (29.6) |
| 7.1.16 | audio | 0.57 (13.2) | 0.98 (22.8) |
| 7.1.17 | weather | 0.93 (21.8) | 0.93 (20.3) |
| 7.1.18 | streaming | 0.44 (11.3) | 0.81 (15.5) |
| 7.1.19 | vehicle physics | 0.83 (135.2) | 0.75 (221.2) |
| 7.1.20 | traffic visuals | 0.41 (10.5) | 0.46 (7.7) |
| 7.1.21 | Activities | 0.36 (129.6) | 0.37 (123.3) |
| 7.1.22 | vehicle visuals | 0.42 (13.8) | 0.37 (9.5) |
| 7.1.23 | animals | 0.26 (9) | 0.37 (7.7) |
| 7.1.24 | buildings | 0.26 (17.3) | 0.28 (13.5) |
| 7.1.25 | instances | 0.27 (29.2) | 0.24 (37.3) |

Frames: 907 / 907; frame time p50 1528.2 / 1261 ms (software rendering: meaningless for a real graphics card)

How to read it: the game tab holds **about 125 MB more (+8 %)** with the HD map, almost all of it the maps that cover
the whole world (7.2), not the streaming: the graphics memory the game counts rises by only 7 MB. Script time per part
is within the run-to-run spread; "People", "Traffic" and "hud" are a little higher with HD because more cars and people
were near the car at the end of that run (27 cars / 70 people against 14 / 34). Frame times here are those of the
software renderer and say nothing about a real graphics card **(Needs Discussion: measure on the owner's desktop)**.

### 7.2 Where the extra memory goes


| # | Where the extra memory goes in HD (worked out from the sizes of the arrays, not measured one by one) | Size |
|---|----------------------------------|------|
| 7.2.1 | The height map: 2 200 more rows of 3 401 points (4 m apart, 4 bytes each) | about +30 MB |
| 7.2.2 | The maps per 16 m cell (district, metres inland, swamp) and the lattice of streets (743 rows instead of 363) | about +4 MB |
| 7.2.3 | The picture of the whole map that the minimap and the M map are drawn from (2048 × 5042 instead of 2048 × 3717 pixels) | about +11 MB |
| 7.2.4 | The road network: +22 000 road pieces and +17 500 junctions and bends, with the traffic's own copy | several MB |
| 7.2.5 | Planning the land at start-up (node.js, same machine) | 3.4 s → 4.9 s |

## 8.0 Tests (exit codes)

All browser tests: software rendering (SwiftShader), one browser at a time, `NH_HTML=<file> timeout 2400 node web/test/<t>.mjs`.
The Full, Light and Mini files were built from this branch (`node web/build.mjs`, `--light`, `--mini`; no asset packs on
this machine, so Full and Light carry no photo textures here).

| # | Test | File | Exit code | Result |
|---|------|------|-----------|--------|
| 8.1 | `hdmap.mjs --node 1` (new) | node.js | **0** | 15 districts, 89.3 km² (+56 %); every new district reached by road from Downtown Core (17 533 of 17 533 junctions); the bridge and the causeway; motorway, parkway, sound causeway; level airport field, no street across the runway; 331 canals; the lake is water; every district's chunk built (e.g. Calle Verde 129 buildings, 61 parked cars, 239 props; Tallow Lake's shore 7 cabins); 12 activity markers of 9 kinds |
| 8.2 | `hdmap.mjs --node 1`: old places in HD | node.js | **0** (same run) | Planned again in a child process without HD and compared one by one: districts 67, roads 41 764, places 110, things to do 679, ramps 67, postcards 210, packages 220, clothes shops 45, stores 59, side jobs 125, properties 58, every kind of spot: **all identical in HD**; the new land's come after them |
| 8.3 | Full map unchanged | node.js (digest of `main` against this branch without HD) | **0 differences** | The same digest as 8.2 for `main` and for this branch with HD off: identical in every list |
| 8.4 | `hdmap.mjs --parts world,gps,life,map,drive` (new) | lite, `?hd=1` | **0** | The game is HD with `?hd=1`; all 15 districts named where they are; GPS from Downtown Miami to Orange Hollow 12.9 km, Sawtooth Field 13.2 km, Palmetto Beach 13.0 km; traffic and people in Banyan, Calle Verde and Orange Hollow; 26 stores, 373 things to do on the new land; the map's picture covers it (2048 × 5042); M opens with the 12 new markers; a car on the Sunrise Motorway by its own physics (69 m in 5 s, on the road); no page errors. (Run before the test's chunk counter was corrected; the buildings are checked in 8.1.) |
| 8.5 | `hdmap.mjs --parts save` (new) | lite | **0** | A save made without HD (Foundry Row) loads in HD at the same place; a save made in Calle Verde loads there after a reload; that save opened without HD starts at the usual spot; no page errors. (A first run failed: the test opened its pages in separate browser profiles that did not share the saves; fixed in the test, not the game.) |
| 8.6 | `boot.mjs` | Full | **0** | edition full, title screen in 26.7 s |
| 8.7 | `boot.mjs` | Light | **0** | edition light, title screen in 27.1 s |
| 8.8 | `boot.mjs` | Mini | **0** | edition mini, title screen in 13.3 s |
| 8.9 | `reload.mjs` | lite | **0** | 2 rounds × 3 reloads, Continue, the money comes back |
| 8.10 | `map.mjs` | lite | **0** | 37 checks pass, no page or console errors |
| 8.11 | `stores.mjs` | lite | **0** | all checks pass, no shader compiled by the stores |
| 8.12 | `minigun.mjs` | lite | **0** | passed |
| 8.13 | `mem_hd.mjs --hd 0` / `--hd 1` (new) | Full, High | **0 / 0** | see 7.1 |
| 8.14 | `districts.mjs` | node.js | 1 | Fails on `main` too, the same way: node.js here cannot load the `three` package that `world/kit/pieces.js` imports (an environment issue, not this branch); everything before that point printed the same results |

## 9.0 Open Questions

| # | Question | Flag |
|---|----------|------|
| 9.1 | `?hd=1` also switches the tests' lite build to HD (so the tests run without the asset pack). Keep, or Full only? | (Needs Discussion) |
| 9.2 | The new land's county: the city districts count as Meridian County, the suburbs as Brightwater, the country as Cedar Fork (for traffic and people density and for the rules of things to do). Should the new land be a county of its own (a name on the HUD and the map)? | (Needs Discussion) |
| 9.3 | The new Miami districts are invented (the real Wynwood, Little Havana and Brickell are already in the real-map quarter). Are the names and the placement south of the quarter what the owner wants? | (Needs Discussion) |
| 9.4 | A save made in HD opened in Full or Light starts at the usual spot (its position is not on that map), but keeps everything else. Should the game say so on the title screen? | (Needs Discussion) |
| 9.5 | Sawtooth Field's terminal sign reads "TERMINAL" (a new name would need a new slot in the shared sign picture, which would change the other editions' picture). | (Needs Discussion) |
| 9.6 | The bridges are embankments, as the Miami quarter's causeways are: boats cannot pass under the Banyan Bridge, the Sunrise Causeway or the causeways over Coquina Sound. | (Needs Discussion) |
| 9.7 | Frame rate on a real desktop graphics card was not measured (software rendering here). | (Needs Discussion) |
| 9.8 | Merging with `sbs-hd-assets`: its HD build should set `window.__NH_EDITION = 'hd'`; `isHD()` then turns the map on with no address flag. If that branch adds its own `isHD()`, the two must be joined by hand. | (Needs Discussion) |
