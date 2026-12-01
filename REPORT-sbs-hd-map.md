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
| 5.2.13 | Tallow Lake | lake with cabins | woods | 6.94 | **The lake** (about 0.7 km², 7 m deep) with wooden cabins round it (porch, pickup, fire ring), jetties with rowing boats, boats to take |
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
| 6.2 | Traffic routes and GPS | The new roads are one network with the rest (every one of the 17 725 junctions is reached from Downtown Core). The GPS routes from Downtown Miami to Orange Hollow (12.9 km), Sawtooth Field (13.2 km) and Palmetto Beach (13.0 km) |
| 6.3 | Minimap and full-screen map | Both drawn from one picture of the whole world, which now covers the new land (2048 × 5042 pixels, was 2048 × 3717); the new markers are in the legend |
| 6.4 | Streaming, level of detail, far culling | The new land streams in chunks of 200 m like the rest, with the same budgets (2.5 ms of building a frame, the same full and silhouette radii); the far terrain, the water and the far culling are worked out over the whole world, which includes it |
| 6.5 | Saves | A save keeps the position; a save in Calle Verde loads there after a reload (8.1) |
| 6.6 | Route 3 and Route 27 | End where the new land begins (their lattice lines would otherwise have run on south through it, one across the runway) |

## 7.0 Memory and performance

Measured with `web/test/mem_hd.mjs` at **High**, the Full file (no photo textures on this machine), after
**3 minutes of driving** at 30 m/s along the GPS's route: with HD, Downtown Core → Midtown → Downtown Miami → Brickell → over the Banyan Bridge → Banyan → Calle Verde → Sawtooth Field → Orange Hollow → Tallow Lake → Coquina Grove → back; without HD the same old streets round and round.

MEMTABLE

| # | Where the extra memory goes in HD (worked out from the sizes of the arrays, not measured one by one) | Size |
|---|----------------------------------|------|
| 7.2.1 | The height map: 2 200 more rows of 3 401 points (4 m apart, 4 bytes each) | about +30 MB |
| 7.2.2 | The maps per 16 m cell (district, metres inland, swamp) and the lattice of streets (743 rows instead of 363) | about +4 MB |
| 7.2.3 | The picture of the whole map that the minimap and the M map are drawn from (2048 × 5042 instead of 2048 × 3717 pixels) | about +11 MB |
| 7.2.4 | The road network: +22 000 road pieces and +18 000 junctions and bends, with the traffic's own copy | several MB |
| 7.2.5 | Planning the land at start-up (node.js, same machine) | 3.4 s → 4.9 s |

## 8.0 Tests (exit codes)

TESTTABLE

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
