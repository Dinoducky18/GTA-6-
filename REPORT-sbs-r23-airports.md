# Report: round 23c, "airports and creeks" (branch `sbs-r23-airports`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | Real airports with runways in Atlanta and Los Angeles, built from the map's own data; planes landing and taking off on a schedule; fences and airport police; the flight point of each city moved to its airport, with a real take-off and landing in the flight scenes. Atlanta's creeks and the Chattahoochee as real water. |
| 1.2 | What there is now | Both airports at 1:1 with every runway of the map (5 at Atlanta, 4 at Los Angeles), taxiways, aprons, terminals and concourses, hangars, parking decks, control towers, runway lights and markings, 77 and 58 parked airliners, four airliners landing and taking off on a timetable, a people mover train, an original landmark in the middle of the Los Angeles terminals, a fence with gates, airport police, a small plane and a helicopter. 13 named creeks of Atlanta (49 km of water) in their channels with bridge walls and trees on the banks; the Chattahoochee as open, deep water with a speedboat and four bridges. |
| 1.3 | The one big choice | Both real airports lie 12 to 15 km outside the mapped city areas, further than a map can reach (16 km at most a side). They are "brought near": built at 1:1, with their real layout and orientation, in the game-made land just south of each city, as Atlanta's northern counties already are. Section 4.1. (Needs Discussion) |
| 1.4 | Map files | **Not reconverted.** No city's `.bin.gz` changed. The airports and creeks come from small data files of their own (section 9.1). |
| 1.5 | Miami | Unchanged: none of its files, land or saves; its tests as before (section 10). |
| 1.6 | Shared files changed | Eleven, each by a few lines (section 9.3). |
| 1.7 | Tests | Section 10. Three new tests (`airports.test.mjs`, `airports.mjs`, `creeks.mjs`). |
| 1.8 | To decide | Section 12, each flagged (Needs Discussion). |

## 2.0 Purpose

| # | Purpose |
|---|---------|
| 2.1 | Give Atlanta and Los Angeles airports a player recognises: the world's busiest field with its long parallel runways, and the four runways by the sea with a horseshoe of terminals. |
| 2.2 | Make flying feel like flying: the trip to another city starts with a take-off from a real runway and ends with a landing on one. |
| 2.3 | Make Atlanta feel green and wet: its creeks run as water through their valleys, and its river is a river a boat can use. |
| 2.4 | Leave a builder the Houston round (and any later city) can reuse with a data file and a few lines (docs/ADDING-A-CITY.md sections 3.6 and 3.7). |

## 3.0 Scope

### 3.1 In scope and done

| # | Goal (as given) | What was built | Where |
|---|-----------------|----------------|-------|
| 3.1.1 | Real airports from the map's data | A tool reads the map's aerodrome (fence, runways, taxiways, aprons, terminals, hangars, parking decks, tower, parking positions, people mover, roads) into a data file; the world lays it in | `web/tools/city/airport.mjs`, `web/src/data/cities/airports/`, `web/src/world/cities/airfield.js`, `web/src/world/cities/airport/` |
| 3.1.2 | Atlanta: several long parallel east-west runways, terminals and concourses, people mover, tower, cargo, parking decks, road loop | 5 runways (2.7 to 3.6 km), 49 terminal and concourse blocks, 8 parking decks, cargo sheds, 120 m tower, the elevated people mover to the rental cars with its train, the terminal roads with links to the streets | section 6 |
| 3.1.3 | Los Angeles: four parallel runways, horseshoe of terminals round a loop road, an original landmark in the middle, tower | 4 runways (2.7 to 3.4 km), 54 terminal blocks round the loop road, 24 parking decks, a tower by rule (the map has none), the landmark: two crossed white arches with a round glass restaurant hung under them, over a pool | section 6 |
| 3.1.4 | Markings, taxiways, apron, parked airliners, planes on a schedule, fences, airport police | All (section 6). The airliners are an original design in generic colours: no airline's name or livery | `runtime.js` |
| 3.1.5 | Drive on the airside, police respond; fly a small plane or a helicopter from it | Three seconds on a runway, taxiway or apron brings two stars; a small plane and a helicopter wait on the general aviation apron | `runtime.js` |
| 3.1.6 | The flight point moves to the airport; the departure scene a real take-off, the arrival a landing; skippable, under 8 s | The departures kerb of the biggest terminal is each city's first flight point; the departure (7 s) is a take-off roll past the camera, the arrival (6 s) a touchdown in front of it; both skip as before | `game/travel/scenes.js` |
| 3.1.7 | Atlanta's creeks as shallow water in their channels, banks, trees, small bridges | 13 named creeks, 49 km of water; 244 bridge walls at 150 road crossings; 3,700 trees on the banks | `web/src/world/cities/creeks.js`, `creekwater.js`, `creekbanks.js` |
| 3.1.8 | The Chattahoochee deep enough for a boat | At its real place, 2.4 to 4.4 km west of the city, in a deeper west belt: 4.5 m deep, about 120 m wide, a speedboat on it, four belt streets cross it on bridges boats pass under | same |
| 3.1.9 | Reusable, documented airport builder | docs/ADDING-A-CITY.md sections 3.6 (airport) and 3.7 (creeks) | docs |

### 3.2 Out of scope, or done differently

| # | Item | Flag |
|---|------|------|
| 3.2.1 | The airports at their true distance from the city (8 to 12 km of empty belt to drive through). Brought near instead (4.1). | (Needs Discussion) |
| 3.2.2 | Bridges over the creeks with the map's own deck code: the map files were not reconverted, so the crossings are the road on its own ground over a culvert with low concrete walls each side (no deck). | (Needs Discussion) |
| 3.2.3 | Atlanta's Plane Train runs underground in life and is not drawn; the visible people mover is the elevated line to the rental car centre, with its train. | - |
| 3.2.4 | Road traffic on the airport's roads: they are drawn and can be driven, but the city's cars do not drive on them (they are not part of the street network). | (Needs Discussion) |
| 3.2.5 | The Light and Mini editions (Miami only) were not rebuilt. | - |

## 4.0 Assumptions

| # | Assumption |
|---|------------|
| 4.1 | "Built from the map's own data" allows the airport to be moved as a whole (translated, never turned or scaled), because the real one is beyond what one map may cover. Its parts keep their real sizes and places relative to each other. |
| 4.2 | Both airports mostly fly westbound (into the prevailing wind), so the timetable lands and takes off towards the west. |
| 4.3 | A creek on the map flows in the direction its line is drawn (the map's convention), so its water may only fall along it. |
| 4.4 | The Los Angeles beach and pier work of `sbs-r23-west` lies west and north of this airport; this round only touched Los Angeles' south belt and its flight point. |
| 4.5 | The test machine draws in software; times are for comparison only. |

## 5.0 Constraints

| # | Constraint (as given) | How it is met |
|---|-----------------------|---------------|
| 5.1 | Every test that passes on main still passes | Section 10. |
| 5.2 | No shader reads more than 16 textures | No new shader. The airport ground uses vertex colours (no texture); the creek water uses one ripple texture plus the sky's reflection. `gl_limits.mjs` now also stands at the airport and by a creek (section 10). |
| 5.3 | Nothing in roads or buildings | `city_sweep.test.mjs` zero for every map (section 10); the new airport test also checks nothing stands on a runway or its strip. |
| 5.4 | Miami's land unchanged | `miami_land.test.mjs` (section 10). |
| 5.5 | No per-frame allocations | The flights, the train, the airside watch and the creek water reuse their objects; positions are set in place. |
| 5.6 | Original content only | The airliners, liveries (plain colours), the landmark and every line are new. Real place names (the airports, creeks, towns) are the map's. |
| 5.7 | Code in city folders and travel/, small hooks | New code in `web/src/world/cities/` (airport/, airfield.js, creeks.js, creekwater.js, creekbanks.js) and `game/travel/`; the shared hooks in section 9.3. |
| 5.8 | Map files may grow a few %; Full by about 3 MB | Map files unchanged; the Full file grows by 0.26 MB (27.67 MB to 27.93 MB). |

## 6.0 Business rules: the airports

### 6.1 Where an airport stands

| # | Rule | Atlanta | Los Angeles |
|---|------|---------|-------------|
| 6.1.1 | Real place | 12 km south of the area | 15 km south-west of the area |
| 6.1.2 | In the game | south belt, its fence 700 m south of the city's edge, under the city's middle | south belt, near its west end, its fence 600 m south of the city's edge |
| 6.1.3 | The belt side | 5.6 km deep (was 1.1 km), with East Point, Hapeville and College Park round the airport | 3.5 km deep (was 1.8 km), with Westchester, Inglewood and El Segundo |
| 6.1.4 | The ground | level at the mean height round the fence (71.5 m), sloping back over 160 m | level (7.3 m) |
| 6.1.5 | Nothing of the belt inside | no street within 30 m of the fence, no lot, no tree, no scattered stones | same |

### 6.2 What is built

| # | Part | Rule |
|---|------|------|
| 6.2.1 | Runways | Every runway of the map: asphalt with shoulders, edge lines, a dashed centre line, threshold bars, the runway's number and letter painted at each end (reading for a plane landing there), touchdown and aiming marks, edge lights every 60 m (lit at night), a windsock near each end. |
| 6.2.2 | Taxiways and aprons | Every taxiway of the map with its yellow centre line; every apron as concrete. |
| 6.2.3 | Buildings | The map's terminals and concourses (glass), hangars, big cargo sheds and parking decks, each footprint as one or a few boxes turned to it; anything that would stand within a runway's half width and 40 m is left out. |
| 6.2.4 | Control tower | The map's (Atlanta, 120 m); where the map has none, by rule between the terminals and the nearest runway (Los Angeles, 76 m). |
| 6.2.5 | Parked airliners | At the map's parking positions within 8 to 75 m of a terminal, 58 m apart, nose to the terminal, with a jet bridge; three sizes; solid. |
| 6.2.6 | Fence | Posts and chain-link round the aerodrome, solid, open at gates where the airport's roads cross it. |
| 6.2.7 | Roads | The airport's own roads (the terminal loop and its ramps), and paved links from where they leave the fence to the nearest street of the belt (four each). |
| 6.2.8 | Landmark | Los Angeles only (`hubLandmark`): in the middle of the ring of terminals, moved to the nearest spot 34 m clear of every building and road. |
| 6.2.9 | People mover | Where the map has it above ground: a guideway on piers 9 m up, and a three-car train running to and fro, waiting 8 s at each end. |

### 6.3 The timetable (on rails)

| # | Rule | Value |
|---|------|-------|
| 6.3.1 | A flight every | 22 to 36 s, landings and take-offs by turns |
| 6.3.2 | Aircraft | four, original design, generic colours |
| 6.3.3 | Which runway | sorted north to south: the first, third and fifth land, the second and fourth take off (Atlanta's own pattern: the outer runway of each pair lands) |
| 6.3.4 | A landing | from 5.2 km out on a 3-degree glide slope, a flare, touchdown 400 m past the threshold, rolls out, leaves at the far end |
| 6.3.5 | A take-off | holds 7 s on the threshold, rolls (2.5 m/s each second), lifts off at 1,650 m, climbs out and is gone at 900 m |
| 6.3.6 | Drawn | only when the camera is within 14 km of the airport |

### 6.4 The airside and the police

| # | Rule |
|---|------|
| 6.4.1 | Airside: inside the fence, more than 14 m from the airport's roads and 30 m from the parking decks. |
| 6.4.2 | After one second airside a warning; after three seconds two stars ("Airside without a pass at the airport"), once a visit. |
| 6.4.3 | Two airport police cars wait by the departures kerb and by each of the first two road gates. |
| 6.4.4 | A small plane and a helicopter wait on the general aviation apron (the apron farthest from the terminals, clear of everything). |

### 6.5 Flights to other cities

| # | Rule |
|---|------|
| 6.5.1 | The first flight point of the city is the departures kerb of its biggest terminal (Atlanta: in place of the old "Airport Connector" point at the south edge; Los Angeles: before the two heliports, which stay). |
| 6.5.2 | Departure scene (7 s): an airliner rolls down the runway nearest the kerb, lifts its nose as it passes the camera 38 m off the runway's edge, and climbs away. |
| 6.5.3 | Arrival scene (6 s): it comes over the threshold, touches down in front of the camera and rolls out; the character then stands at the kerb. |
| 6.5.4 | Both are skipped by Enter, Space, E, Esc, a click or a tap, as before. A heliport still gets the helicopter scene. |

## 7.0 Business rules: the creeks and the river

| # | Rule |
|---|------|
| 7.1 | Which waters: every named stream, river or canal of the map in and round Atlanta, 600 m or longer (13 creeks: Nancy, Proctor, Peachtree, North and South Fork Peachtree, Rottenwood, Tanyard, Intrenchment, Rock, Clear, Sugar, Cowboy, Mossman). |
| 7.2 | A creek's water stands 0.8 m under the lowest bank met so far along it (it only runs downhill) and comes down to the river near it; its channel is 1.1 m deeper, its banks slope over 9 m. |
| 7.3 | No water under a building of the map (it passes under, as in a culvert), on a road, in the map's culverts, or where the finished ground would not hold it (both banks over the water, the floor under it). |
| 7.4 | Where a road crosses a creek the road keeps its ground (the plan brings it back under the road) and has a low concrete wall with a coping on each side, clear of junctions. |
| 7.5 | No tree grows in the water; trees stand along the banks; a belt lot a creek runs through is left as a green strip. |
| 7.6 | The Chattahoochee: at its real place in a west belt deepened from 1.1 to 4.5 km; 4.5 m deep, about 120 m wide, in a valley 450 m wide; the game's own water (so boats float and run on it); counted as water by the plan (no street or lot in it); a speedboat waits on it; the belt's main streets cross it on four bridges 6.5 m over the water. |
| 7.7 | Atlanta's northern counties (Cumberland, Marietta, Woodstock ...) stand exactly where they stood: their places on the north side are measured over the wider side and were recomputed. |

## 8.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 8.1 | A city without `airport` or `creeks` | Nothing changes for it: every hook returns at once. Miami, New York and Las Vegas are untouched. |
| 8.2 | The airport's data file is missing | No field: the city plays as before. |
| 8.3 | The airport or the creeks fail to start in the page | A warning in the console; the game goes on without them (each install is wrapped). |
| 8.4 | A parking position of the map stands in a building or on a runway | It is not used. |
| 8.5 | A creek's level would leave its water above its banks | That stretch is not drawn. |
| 8.6 | A player on the airside during a mission that allows it | No police (`allowAirside` on the mission). |

## 9.0 What changed

### 9.1 New files

| # | File | What it is |
|---|------|------------|
| 9.1.1 | `web/tools/city/airport.mjs` | Reads an airport's map tiles into its data file. |
| 9.1.2 | `web/tools/city/creeks.mjs` | Reads a city's named waterways into its creeks file. |
| 9.1.3 | `web/src/data/cities/airports/atlanta.js`, `losangeles.js` | The airports' data (84 and 67 KB). Map data (c) OpenStreetMap contributors, ODbL. |
| 9.1.4 | `web/src/data/cities/creeks/atlanta.js` | Atlanta's creeks and river (25 KB). Same licence. |
| 9.1.5 | `web/src/world/cities/airfield.js` | Where an airport stands; the few questions the shared code asks (on the field? its level). |
| 9.1.6 | `web/src/world/cities/airport/layout.js`, `build.js`, `runtime.js` | The airport: its layout by rule, the static buildings and solid parts, the running part. |
| 9.1.7 | `web/src/world/cities/creeks.js`, `creekbanks.js`, `creekwater.js` | The creeks and the river: channels and levels, walls and trees, the water. |
| 9.1.8 | `web/test/airports.test.mjs`, `airports.mjs`, `creeks.mjs` | The new tests. |
| 9.1.9 | `web/test/shots/r23/airports/` | Pictures. |

### 9.2 City files changed

| # | File | Change |
|---|------|--------|
| 9.2.1 | `web/src/data/cities/atlanta.js` | `biome.beach: 0.9`; south belt 5.6 km deep with its towns and the airport; west belt 4.5 km deep; the north side's places recomputed for the wider side; `airport`, `creeks`, two landmark hooks; flight point; the river named in `waters`. |
| 9.2.2 | `web/src/data/cities/losangeles.js` | South belt 3.5 km deep with its towns and the airport; `airport`; a landmark hook; the airport as first flight point. |
| 9.2.3 | `web/src/world/cities/atlanta/index.js` | `airport` and `creeks` builders; no tree inside a landmark's building. |
| 9.2.4 | `web/src/world/cities/losangeles/index.js` | `airport` builder. |

### 9.3 Shared files changed (for the merges)

| # | File | Lines | Why |
|---|------|-------|-----|
| 9.3.1 | `web/tools/city/fetch.mjs` | +5 | `--box w,s,e,n --name <folder>`: fetch another box than the area (an airport, a river), cached apart. |
| 9.3.2 | `web/src/world/plan.js` | +21 | Imports; no lattice street in an airport field; the field kept clear of scattered stones and trees, and no tree in a creek's water (`inNoTrees`); a lattice point over a river is a bridge's deck, and a main line crosses a river on a bridge (`cityBridge`, a few lines in `tryEdge`, two where edges are copied); the ground brought back under roads over creeks (`fillCreekRoads`, one line after `carveRoads`). Each only acts in a city with an airport or creeks. |
| 9.3.3 | `web/src/world/miami/region.js` | +8 | `applyCity`: the creeks' levels prepared; the field made level and the channels cut, one line each in the height loop; a river counted as water. Only in a city with them. |
| 9.3.4 | `web/src/world/districts/index.js` | +6 | `claim`: no lot on an airport field; a lot a creek runs through is a green strip. |
| 9.3.5 | `web/src/world/districts/suburban.js` | 1 line | A pond's little jetty on a slope stands on the ground at its own place (it floated 0.6 m in Atlanta's regenerated belt; the same everywhere on flat ground). |
| 9.3.6 | `web/src/game/travel/index.js` | +6 | Installs the airport and the creeks. |
| 9.3.7 | `web/src/game/travel/scenes.js` | +34 | The runway take-off and landing. |
| 9.3.8 | `web/test/gl_limits.mjs` | +3 | Also stands at the airport and by a creek, so their materials are compiled and counted. |
| 9.3.9 | `web/src/world/terrain.js`, `web/src/world/pbr/terrain.js` | +3 each | An optional `biome.beach` (how high over the water a shore's sand reaches; default 3.6 m, as before): Atlanta says 0.9 m, so its riverbank and creek valleys are grass, not sand. Every other city and Miami unchanged. |
| 9.3.10 | `web/src/game/citygames/sightlines.js` | +3 | The album's lines for the three new sights (the two airports, Peachtree Creek). |

## 10.0 Test results

Built files: `node web/build.mjs --lite` for the browser tests, and the Full file for the shader limits. One browser at a time.

### 10.1 New tests

| # | Test | City | Result | What it showed |
|---|------|------|--------|----------------|
| 10.1.1 | `airports.test.mjs` (node) | Atlanta | Passed | 5 runways, level within 0.00 m; no street inside the fence; nothing on a runway or its strip; 77 stands, 8 parking decks, 120 m tower, kerb on an airport road, links to the belt's streets |
| 10.1.2 | `airports.test.mjs` (node) | Los Angeles | Passed | 4 runways, level; nothing on a runway; 58 stands, 24 parking decks, 76 m tower |
| 10.1.3 | `airports.mjs` (browser) | Atlanta | Passed | First flight point is the kerb with its runway; 3 landings and 3 take-offs in 6 minutes, never on the ground off a runway; departure scene 6.9 s and arrival 5.2 s, the airliner on the runway in every sample, Enter skips; on a runway two stars, at the kerb none; small plane and helicopter on the apron |
| 10.1.4 | `airports.mjs` (browser) | Los Angeles | Passed | Same; 3 landings and 4 take-offs; departure 7.0 s, arrival 5.2 s; the landmark is there |
| 10.1.5 | `creeks.mjs` (browser) | Atlanta | Passed | 13 creeks, 49 km of water; every water point over its channel's floor and under both banks; none on a road; 150 road crossings with no dip; 244 bridge walls; the river is open water, 4.5 m deep, the speedboat runs at 20.8 m/s and floats |

### 10.2 Tests that pass on main

| # | Test | Result here |
|---|------|-------------|
| 10.2.1 | `freeways.test.mjs` (all four cities) | Passed |
| 10.2.2 | `cities.test.mjs` (all four cities) | Passed (Atlanta's river named and water at its four points) |
| 10.2.3 | `city_sweep.test.mjs` (New York, Atlanta, Los Angeles, Las Vegas, Miami) | Passed: nothing wrong on any map |
| 10.2.4 | `miami_land.test.mjs` | Passed (the same hash as main) |
| 10.2.5 | `city_boot.mjs` Atlanta / Los Angeles | Passed / Passed (Atlanta: height map 74 MB, 595 MB of heap) |
| 10.2.6 | `city_tour.mjs` Atlanta / Los Angeles | Passed / Passed (3 km, never thrown out of the car) |
| 10.2.7 | `city_places.mjs` Atlanta / Los Angeles | Passed / Passed |
| 10.2.8 | `city_travel.mjs` Atlanta / Los Angeles | Passed / Passed |
| 10.2.9 | `city_story.mjs` Atlanta / Los Angeles | 5 of 5 / 5 of 5 |
| 10.2.10 | `travel22.mjs` Atlanta / Los Angeles | Passed / Passed (the arrival puts the character at the airport's kerb) |
| 10.2.11 | `citygames.mjs` Atlanta | 2 of 2 (after the album lines of the new sights were added) |
| 10.2.12 | `boot.mjs` (Miami) | Passed |
| 10.2.13 | `plane.mjs`, `heli_fly.mjs` (Miami's airport and airfield) | All checks passed |

### 10.3 Tests that fail here and on main alike

| # | Test | What it says | On main |
|---|------|--------------|---------|
| 10.3.1 | `citygames.mjs` Los Angeles | Two sights not reachable: a roof in a district (`roof:d45`) and the third bridge (`bridge:e2`). The new airport's sight is fine. | The same two, word for word (run on main's lite file) |
| 10.3.2 | `gl_limits.mjs` (Atlanta, Los Angeles, Miami; lite and Full) | "the normal maps were not read: the game did not start at the quality asked for": the normal-map textures are not on this machine. Every count is inside the limits: at most 8 textures in one pixel shader (Windows allows 16), all 156 to 160 programs link with 3 more varyings, uniforms far under. On the Full file in Atlanta the test also stood at the airport and by a creek. | The same message on main's lite file in Miami, with the same counts (most 8 textures) |


## 11.0 Costs

| # | Measure | Main | This round |
|---|---------|------|------------|
| 11.1 | Full file | 27.67 MB | 27.93 MB |
| 11.2 | Atlanta's world | 9.7 x 19.5 km, 190 km2 of land | 13.1 x 23.8 km, 310 km2 of land |
| 11.3 | Atlanta's height map | 47 MB | 74 MB (Miami: 80 MB) |
| 11.4 | Atlanta's plan (node, this machine, other tests running) | 6.6 s | 9 to 10 s |
| 11.5 | Los Angeles' world | 15.4 x 15.4 km | 15.4 x 16.9 km |
| 11.6 | Los Angeles' plan | 5.5 s | 7 to 7.7 s |
| 11.7 | Airport drawing | - | ATL: 10,300 ground triangles in one draw, 77 airliners in 8 instanced draws, fence in 2 draws |

## 12.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 12.1 | The airports are brought near (1:1, real layout, 600 to 700 m outside each city) rather than at their true distance. Is that the right trade? Putting them at their real place would need a second map patch and 8 to 12 km of belt to drive through. | (Needs Discussion) |
| 12.2 | Atlanta's world grew to hold the airport and the river (height map 74 MB, near Miami's 80 MB; the plan about 40 % slower than before). The owner's budget (no worse than Miami) holds for memory; build time is close. | (Needs Discussion) |
| 12.3 | The river's shores: the sand now reaches only 0.9 m over the water in Atlanta (`biome.beach`), so the creek valleys are grass, but along the river a narrow strip of sand and a line of surf remain at the water's edge (the water is drawn as the sea is). A muddy riverbank would need the water's and the ground's shaders to know about rivers. | (Needs Discussion) |
| 12.4 | The creek crossings are walls on a road over a culvert, not decks (the map files were not reconverted). | (Needs Discussion) |
| 12.5 | Creek water is drawn at its own level and cannot be swum or sailed in; only the river is the game's water. | (Needs Discussion) |
| 12.6 | The city's own cars do not use the airport's roads; the timetable's aircraft are on rails and do not taxi to the gates. | (Needs Discussion) |
| 12.7 | The airside watch gives two stars at once; should a first offence be one star and a warning? | (Needs Discussion) |
| 12.8 | `sbs-r23-houston` needs an airport: docs/ADDING-A-CITY.md 3.6 lists the steps (fetch, tool, one line in `airfield.js`, the city's `airport` field and hook). An airport inside a city's own area (its map's buildings and streets inside the fence) is not handled yet. | (Needs Discussion) |
| 12.9 | Both the Atlanta and the Los Angeles city modules are edited here and by other rounds (`sbs-r23-west` touches Los Angeles); the edits here are in the belt's south side, the flight points, the landmark list and two new fields, so merges should be small. | (Needs Discussion) |

## 13.0 Licence

Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL): the airports' and creeks' data files are made from it. The fetches named themselves generically ("mapgen/0.1") and sent no personal details.
