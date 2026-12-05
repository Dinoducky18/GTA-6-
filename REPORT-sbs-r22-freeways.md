# SBS - Sandbox Simulator, round 22a: freeways on their own level

Branch: `sbs-r22-freeways`. No pull request was opened.

## 1.0 Purpose

| # | Item | What it means |
|---|------|---------------|
| 1.1 | The problem | In the four real-map cities (New York, Atlanta, Los Angeles, Las Vegas) the freeways lay on the ground and met every street they crossed at a junction. New York's river tunnels were driven as bridges over the water. |
| 1.2 | What this round does | A freeway is now a road of its own: it passes over or under the streets with no junction and is reached only by its ramps. Decks stand on piers, cuttings are dug into the ground, tunnels are real tunnels. Cars, traffic, the route finder and the map treat a deck and the street under it as two roads at two heights. |
| 1.3 | Where it comes from | Only from the map's own data (OpenStreetMap): which road is a motorway, which piece is a bridge or a tunnel, and which level it is on. Nothing is placed by hand. |

## 2.0 Scope

### 2.1 Done

| # | Subject | Result |
|---|---------|--------|
| 2.1.1 | Grade separation (goal 1) | The converter keeps each direction of a freeway as its own one-way carriageway, with its ramps. Roads on two levels cross without a junction; at least 5.5 m lies between them in the map file. In the game: decks on piers, cuttings with retaining walls, embankments under low decks, crash barriers, lane markings, lamp posts, sign gantries by rule. |
| 2.1.2 | Interchanges (goal 2) | Ramps follow the map's real curves and climb or drop between levels. The Los Angeles Four Level Interchange and Atlanta's Connector split (and its junction with Interstate 20) are the map's own roads on every level. The scenery that stood for the Los Angeles stack's upper levels is no longer built. |
| 2.1.3 | Tunnels (goal 3) | Every `tunnel` road of the map is a tunnel: a floor in the ground, walls, a lit ceiling, a lid at ground level, a headwall at each mouth. New York's four river tunnels (Holland, Lincoln, Queens-Midtown, Brooklyn-Battery) run under the river bed and carry traffic. The same builder makes Atlanta's and Las Vegas's and Los Angeles's tunnels and underpasses. |
| 2.1.4 | All four cities converted again (goal 5) | With today's map data and the new converter. Every freeway lane of every city is checked in a test without a browser; each city's main freeway is driven end to end in both directions in the browser. |
| 2.1.5 | The guide | `docs/ADDING-A-CITY.md` has a new section 3.5 and updated rows. |

### 2.2 Not done, and why

| # | Subject | Why |
|---|---------|-----|
| 2.2.1 | Miami (goal 4) | Miami's map file was left alone, as the brief allows. Its converter needs its own downloaded map tiles, which are not in the repository; a fresh download is today's map, not the map of the day the file was made, so the file could not be made again byte for byte. `web/models/miami/miami.bin.gz` is unchanged (checked with git), and the invented Miami land is untouched. (Needs Discussion) |
| 2.2.2 | Full, Light and Mini builds | This machine has no asset pack, so the tests ran on the test build (`--lite`), which carries all four cities and Miami. Light and Mini do not carry the cities and no code they use changed behaviour (section 6.3). |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | The map's tags are right more often than not. Where a freeway and a street cross with nothing said about levels, the freeway passes over. |
| 3.2 | A street's bridge over a freeway that is drawn on the ground means the freeway is in a cutting there (true for Atlanta's Downtown Connector and the Hollywood and Harbor Freeways in Downtown Los Angeles; in Las Vegas the real Interstate 15 is on the ground and the streets rise over it, and the game shows a cutting instead). (Needs Discussion) |
| 3.3 | A carriageway has two lanes and its ramps one, whatever the map says, because the game's traffic uses two lanes each way on a highway. |
| 3.4 | Round 21's map files were made with the same map data as today's within a fraction of a percent (the counts of buildings and named places agree to within 20 in every city). |
| 3.5 | Las Vegas was flat in round 21 (its file had no ground heights); it is converted flat again. |

## 4.0 Constraints

| # | Constraint | Limit | Measured |
|---|-----------|-------|----------|
| 4.1 | Map file size per city | up to +20 % | +0.9 % to +2.5 % (section 8.1) |
| 4.2 | World build time and memory per city | no worse by more than 15 % | section 8.2 |
| 4.3 | Shader texture limit | 16 in the pixel stage | no shader or material was added; `gl_limits.mjs` in section 9.0 |
| 4.4 | Per-frame allocations | none added | none added: the height lookups, the deck lookup and the per-frame deck update make no objects |
| 4.5 | Miami | unchanged | map file identical; every change in shared code is switched on only in a city of the registry |

## 5.0 Business rules

### 5.1 In the converter (`web/tools/city/convert.mjs`)

| # | Rule |
|---|------|
| 5.1.1 | A motorway and its ramps are freeway pieces: one way, never joined with the other direction into one road. |
| 5.1.2 | Two roads that cross without sharing a point get no junction if either is a freeway piece or the map has them on different levels. Two plain streets on one level get a junction, as before. |
| 5.1.3 | The upper road is the one with the higher level (a bridge counts as level 1, a tunnel as -1). A freeway with nothing said passes over. A piece next to a bridge of its own road counts as the bridge. |
| 5.1.4 | A bridge is lifted 6.2 m a level only if a road passes under it. A tunnel goes down 6.2 m a level if a road passes over it or it lies under water. A street's bridge over a freeway on the ground stays put and the freeway goes down under it. |
| 5.1.5 | The lift runs out smoothly along the roads. At every crossing at least 5.5 m is kept; no piece is made steeper than about 12 %. |
| 5.1.6 | A ramp that ends at a street junction takes a free side; at a full junction it joins the street 26 m along. Freeway pieces that nothing leads into, or that lead nowhere, are taken out. A freeway that ends inside the area is joined to the nearest street. |
| 5.1.7 | Where the area's edge cuts a freeway, the carriageway that leaves is joined to the one that comes in by a turn-round. |
| 5.1.8 | A ramp's last piece lying across the street it joins, or a ramp beside the carriageway it has just left, is one place, not a crossing on two levels. |
| 5.1.9 | A bridge's approach that the area's edge cuts off before it comes down (the Brooklyn and Manhattan Bridges in Brooklyn) is brought down to the nearest main road, so both shores stay joined. |

### 5.2 In the game

| # | Rule |
|---|------|
| 5.2.1 | A carried piece has a deck; the ground under it is left alone (only taken down to just under a deck that lies at ground level). |
| 5.2.2 | A cutting or a tunnel is dug after everything else, narrow and steep-sided. No water stands in one, even below the water's level. |
| 5.2.3 | A tunnel is a cutting with a lid at the level of the ground above; what stands on the lid stands on ground. A tunnel that passes over a deeper road has a floor of its own. Tubes side by side are one wide tunnel. |
| 5.2.4 | A tunnel cut off under the water is carried on under the belt's water: to a portal on the belt's land within 3 km ahead, else joined to the nearest other cut-off tunnel. |
| 5.2.5 | The ground under a car is the highest surface not more than 1.2 m above it: decks one over another and the street beneath are each ground for what is on them. |
| 5.2.6 | Looking for "the nearest road" finds streets only (places, people and parked cars belong on streets). Traffic and the route finder ask for every road, or for the road at the car's own height. |
| 5.2.7 | No barrier, wall, pier or post is built where another road's lanes run at that height (a ramp's mouth, a side street, a road under a deck). |
| 5.2.8 | The decks, walls and tubes are built in pieces of 450 m as the player comes near and dropped far away, so the build time does not grow with the freeways' length. |
| 5.2.9 | Traffic that reaches the end of a carriageway cut off by the map's edge (with no turn-round) leaves the map there instead of turning back the wrong way. |

## 6.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 6.1 | The levels cannot all be satisfied at a crossing (too little road between a junction and a crossing for a road to climb a level) | The converter keeps the 5.5 m and lets a short piece be steeper; the game then limits the slope of decks to 15 % and may give up some of the clearance. The node test lists every crossing with less than 4.5 m ("tight crossings") and fails above 1 % of crossings. |
| 6.2 | A map file made before this round (no freeway flags, no lift section) | Read as before: roads on the ground. |
| 6.3 | A city without `freeways: true` | Converted and played as in round 21. |
| 6.4 | A tunnel cut off under the water with no land ahead and no other tunnel to join | Stays a dead end; the node test fails on it. (None in the four cities.) |
| 6.5 | A ramp that cannot be joined to any street | Taken out by the converter, with the count printed. |
| 6.6 | A freeway point where more than four pieces meet | Divided into two points 8 m apart by the converter (the game's junctions take four roads). |

## 7.0 What changed

### 7.1 Files (every one, against main)

| # | File | Shared? | Change |
|---|------|---------|--------|
| 7.1.1 | `web/tools/city/convert.mjs` | shared (converter) | Levels, freeway pieces, ramps, turn-rounds, the lift solver, two more flags and the `RLFT` section in the map file. |
| 7.1.2 | `web/models/cities/*.bin.gz` (4 files) | cities' map files | Converted again. |
| 7.1.3 | `web/src/world/miami/format.js` | shared (region) | Reads the `RLFT` section. |
| 7.1.4 | `web/src/world/miami/region.js` | shared (region) | Heights from lifts, freeway pieces and their points, tunnels carried on under the belt (`cityTubes`), clearance and slope on hilly ground. |
| 7.1.5 | `web/src/world/plan.js` | shared (plan) | Deck lookup by height, tunnel lids, cuttings dug last, `nearestRoad` streets-only by default in a city, `nearestRoadAt`, `ANY_ROAD`, `lowAt`. |
| 7.1.6 | `web/src/world/roads.js` | shared (road builder) | A freeway piece's own surface and markings. |
| 7.1.7 | `web/src/world/keys/bridges.js`, new `citydecks.js`, new `deckplan.js` | shared (bridge builder) | The Keys' bridge builder made general for a city. The Keys' own bridges are built by the old code path, unchanged. |
| 7.1.8 | `web/src/world/world.js` | shared | `groundAt` passes the height to the deck lookup; no water in cuttings and tunnels. 9 lines. |
| 7.1.9 | `web/src/world/water.js` | shared | The water's map of the ground ignores cuttings. 5 lines. |
| 7.1.10 | `web/src/world/lots.js` | shared | No street furniture on freeway pieces and tunnels: their strips count as taken, and lamp posts, trees, parked cars and small props that still fall on one are left out. In a city of the registry only. |
| 7.1.11 | `web/src/ai/traffic.js`, `web/src/ai/peds.js` | shared (traffic) | Traffic spawns on every road and rejoins the road at its own height; leaves the map at a cut-off carriageway end; people are put on their own street's pavement under a deck. 14 lines. |
| 7.1.12 | `web/src/game/nav.js`, `web/src/game/crew4/driver.js` | shared (navigation) | A route starts on the road at the player's height; the arrows on the road keep to the route's level. |
| 7.1.13 | `web/src/game/game.js` | shared | A car is put on the street it was asked for, not on a deck over it; the tunnel under a river is dry for the player in it. 8 lines. |
| 7.1.14 | `web/src/ui/maps.js` | shared | The map draws tunnels as a broken line and carried roads last with a dark edge. |
| 7.1.15 | `web/src/data/cities/newyork.js` | city data | `freeways: true` (2 lines). |
| 7.1.16 | `web/src/data/cities/losangeles.js` | city data | The `la_stack` scenery hook removed (its builder stays in the city's folder, unused). |
| 7.1.17 | `web/test/lib/drive.mjs`, `web/test/city_tour.mjs` | shared tests | The scripted drives keep to the route's own level (6 lines). |
| 7.1.18 | `web/test/freeways.test.mjs`, `freeway_drive.mjs`, `freeway_shots.mjs` | new tests | Section 9.0. |
| 7.1.19 | `docs/ADDING-A-CITY.md`, `.gitignore` | docs | Section 3.5; the downloaded map tiles are ignored by git (the guide said they were; they were not). |

### 7.2 What each city has now

| # | City | Carriageway | Ramps | Carried on decks | In cuttings | In tunnels | Crossings on two levels (with a freeway) | Least room between two roads | Ramp ends at streets |
|---|------|-------------|-------|------------------|-------------|------------|------------------------------------------|------------------------------|----------------------|
| 7.2.1 | New York | 32.9 km | 14.9 km | 50.5 km (freeway 25.7 km) | 6.2 km | 22.6 km | 305 (220) | 5.0 m | 89 |
| 7.2.2 | Atlanta | 66.8 km | 70.1 km | 87.8 km (freeway 68.8 km) | 36.9 km | 1.8 km | 434 (413) | 5.0 m | 140 |
| 7.2.3 | Los Angeles | 71.3 km | 66.7 km | 111.0 km (freeway 88.0 km) | 33.0 km | 3.1 km | 457 (419) | 2.3 m (two tight crossings, 10.3) | 171 |
| 7.2.4 | Las Vegas | 16.1 km | 16.7 km | 27.0 km (freeway 15.0 km) | 13.0 km | 4.9 km | 130 (84) | 5.0 m | 54 |

In every city each freeway piece can be reached from a street and leads back to one (checked by `freeways.test.mjs`). Lengths count each direction of travel on its own.

### 7.3 New York's tunnels

| # | Tunnel | In the map | Carried on by the game | 
|---|--------|-----------|------------------------|
| 7.3.1 | Queens-Midtown | Portal in Murray Hill, tubes to mid East River | 1.35 km under the river to a portal on the belt's land to the east |
| 7.3.2 | Brooklyn-Battery | Portal at the Battery, tubes to the area's south edge | 1.54 km to a portal on the belt's land (South Brooklyn) |
| 7.3.3 | Lincoln and Holland | Portals in Midtown and at Canal Street, tubes to the state line in mid Hudson | Joined to each other by 5.3 km of tube under the Hudson: in at the Holland Tunnel, out at the Lincoln Tunnel, and the other way. New Jersey is not on the map. (Needs Discussion) |

## 8.0 Sizes and timings

### 8.1 Map files

| # | City | Round 21 (bytes) | Now (bytes) | Growth | Limit |
|---|------|------------------|-------------|--------|-------|
| 8.1.1 | New York | 735,775 | 747,575 | +1.6 % | +20 % |
| 8.1.2 | Atlanta | 853,808 | 868,863 | +1.8 % | +20 % |
| 8.1.3 | Los Angeles | 1,604,374 | 1,619,210 | +0.9 % | +20 % |
| 8.1.4 | Las Vegas | 157,524 | 161,406 | +2.5 % | +20 % |
| 8.1.5 | Miami | unchanged | unchanged | 0 | untouched |

### 8.2 Build time and memory

TBD-TIME-TABLE

## 9.0 Test results

TBD-TEST-TABLE

## 10.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 10.1 | The Holland and Lincoln Tunnels are joined under the Hudson because New Jersey is not on the map. A west belt (a strip of New Jersey shore) would give each its own far portal. | (Needs Discussion) |
| 10.2 | Las Vegas: Interstate 15 is shown in a cutting where streets bridge it (assumption 3.2). A per-city switch could raise the streets instead. | (Needs Discussion) |
| 10.3 | Tight crossings: Los Angeles has two (the Hollywood Freeway and Benda Street at the map's north-west corner, 2.3 and 3.2 m). A car on the lower road there can catch the upper deck. | (Needs Discussion) |
| 10.4 | Where a ramp's strip lies over its carriageway's before it leaves it, the two can differ in height by up to about a metre for a few metres (under 1 % of all freeway lane points; counts in section 9.0). | (Needs Discussion) |
| 10.5 | A carriageway has two lanes whatever the map says; sign gantries are green boards without text; lamps are lit boxes, not light sources; a tunnel's inside is not darker than the street by day. | (Needs Discussion) |
| 10.6 | Atlanta's Connector sign gantries of round 21 (the city's own landmark hook) stand on the natural ground: right in the cuttings, under the deck where the Connector is carried. That code belongs to the city's folder and was not changed. | (Needs Discussion) |
| 10.7 | Police route planning picks the junction nearest the player in plan view; with the player on a deck it can pick the street below. Chases still work (patrol cars steer at the player when they see the car) but can take a street route under a freeway. | (Needs Discussion) |
| 10.8 | Streets carried on a deck (over a cutting, a viaduct) get no lamp posts, trees or parked cars from the street furniture rules, and people do not start their walks there. | (Needs Discussion) |
| 10.9 | Miami's quarter (I-95, the causeways' ramps) needs its original map tiles to be converted again byte for byte (2.2.1). | (Needs Discussion) |
| 10.10 | A freeway's end at the map's edge does not yet carry on into the belt as a highway (it turns round). Las Vegas keeps its three belt links of round 21. | (Needs Discussion) |
| 10.11 | The Keys' bridge builder on main gives a parapet's collision box the picture's turning angle, which is mirrored for a bridge that runs at a slant. The city builder of this round uses the right angle; the Keys' own code path was left exactly as it is, so that Miami does not change. | (Needs Discussion) |

Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL). Ground heights: AWS Terrain Tiles.
