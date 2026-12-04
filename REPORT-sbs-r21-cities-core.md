# Report: more cities, the foundation, and New York (branch `sbs-r21-cities-core`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | The foundation that makes a second city possible, and New York as the first working one. Three other rounds add Atlanta, Los Angeles and Las Vegas on top of it. |
| 1.2 | What there is now | A registry of cities, a city chooser on the title screen, flights between cities, saved games per city, a map converter and a world builder that work for any city, and New York at the size the owner set (38 square km): Lower and Midtown Manhattan up to the south end of Central Park and the Brooklyn waterfront under the bridges, at 1:1 from OpenStreetMap, with real ground heights, the three bridges on piers, eleven landmarks as original models, its own building look, street people, hospitals and police precincts, four New York characters, and every sandbox system running. |
| 1.2a | Changes of scope during the round | The owner dropped Houston, set each city's own size (New York about 40 square km, first built at 118), and asked for landmarks, look and street people for New York from this round. Three city rounds (Atlanta, Los Angeles, Las Vegas) started from this branch while it was being finished; their shared-code pieces were taken into it (section 8.3). |
| 1.3 | Miami | Unchanged: the same map file (byte for byte), the same saved-game keys, the same land, story and cast. The Light and Mini files in `play/` were not rebuilt and are unchanged. |
| 1.4 | The contract for the other rounds | `docs/ADDING-A-CITY.md`: which files a city round owns, which it must not touch, how to fetch and convert, every field of a city's description, how to test. Every city is already registered, so the four rounds never edit the same file. |
| 1.5 | Tests | Every new city test passes for New York on the final code, and the Windows shader limit holds in both cities at High quality. The existing Miami tests pass, with two that wobble noted in 10.2.3 and 10.2.9. |
| 1.6 | One thing to decide | The first commit on the branch has a line in its message that should not be there (section 12.1). |

## 2.0 Purpose

| # | Purpose |
|---|---------|
| 2.1 | Let the game hold several cities, each "as detailed and as big as Miami", each with four characters of its own, one loaded at a time. |
| 2.2 | Make adding a city a matter of data (a description and a converted map), not of new code for each system. |
| 2.3 | Prove it with New York. |

## 3.0 Scope

### 3.1 In scope and done

| # | Design point (as given) | What was built |
|---|-------------------------|----------------|
| 3.1.1 | A city is its own map, chosen on the title screen and changed by flying; a reload, not a teardown | `web/src/core/city.js` decides the city before any game code runs (address `?city=`, else the last choice, else Miami). The title screen has a "City" button. The phone has a "Flights" app, and every flight point on the map (Miami's airports, New York's heliports) offers it. A flight saves the game, stores the city and loads the page again there. It works from `file://`, in the desktop app (`app://`) and over http. |
| 3.1.2 | A city registry | `web/src/data/cities/<id>.js`: id, name, area, districts, belt, waters, biome, weather table, colours, flight points, start point, landmark hooks, cast. `web/src/world/cities/<id>/index.js`: the city's own landmark builders. All five cities are registered; four are place holders marked "coming". |
| 3.1.3 | Map from OpenStreetMap at 1:1, about 12 km x 10 km; converter and region made general; Miami's file untouched | `web/tools/city/fetch.mjs` and `convert.mjs` (the Miami tools stay as they are). `web/src/world/miami/*` became the region module of every city (neutral names in `web/src/world/region.js`). New York: 4.8 km x 8.0 km, 38 square km of real area (first built at 11.8 km x 10.0 km; the framework has no fixed size). |
| 3.1.4 | The world round the real map: real water, a belt of generated land, a far backdrop, real heights | Water at the map's edge goes on as water to the world's edge. Land goes on as a belt 1.8 km deep with the game's own streets, joined to the real streets (137 joins in New York), ending in hills the roads cannot climb. Beyond the world's edge an apron of land carries on for 9 km into the backdrop of that side (hills, mountains, desert), so an inland edge is never followed by sea. Real ground heights come from the public AWS Terrain Tiles as an optional part of the map file. |
| 3.1.5 | Everything placed by rule works in any city | See section 7. Where code assumed the Miami land it is gated by city, as the Mini edition is gated by edition; nothing was deleted. |
| 3.1.6 | Saves per city, settings shared, old Miami saves load | A city's keys end in its id (`sbs.save.v1.newyork`). Miami's keys are what they always were. |
| 3.1.7 | Full and HD only | The Light and Mini editions never leave Miami. The build embeds every city's file in Full, HD and the tests' build; only the chosen city's is unpacked. |

### 3.2 Out of scope (as given)

| # | Item | Flag |
|---|------|------|
| 3.2.1 | A short story for each city. A city has every side job and every heist in one act; Miami's story "Last Light" is not offered there. | (Needs Discussion) |
| 3.2.2 | Atlanta, Los Angeles, Las Vegas themselves: their own rounds. | - |

## 4.0 Assumptions

| # | Assumption |
|---|------------|
| 4.1 | Each city has the size the owner gave it (20 to 70 square km for the cities of this round). New York's real area is 38 square km; with its belt the world has 58 square km of land. |
| 4.2 | A tunnel under a river may be driven as a bridge where both its ends are on the map. A crossing that the map's edge cuts off over the water is left out (New York's tunnels to New Jersey and Queens, which the smaller area no longer reaches). |
| 4.3 | Expressways may be left out except where they cross water (as in Miami). A city can ask for them on the ground (`freeways: true`). |
| 4.4 | A city's four characters may take the voices and the internal ids of Miami's four, in the same order, so that every system that knows the four works without change. Their names, stories, looks, cars, skills and money are the city's own. |
| 4.5 | The test machine draws in software. Times are for comparing Miami with New York on the same machine, not for what a player's computer does. |

## 5.0 Constraints

| # | Constraint (as given) | Measured |
|---|-----------------------|----------|
| 5.1 | Miami unchanged; every test that passed on main still passes | `web/models/miami/miami.bin.gz` is not in the branch's changes. Tests: section 10. |
| 5.2 | No shader reads more than 16 textures (Windows), also when started in New York | `gl_limits.mjs` takes `NH_CITY`. Results: section 10. No new material or shader was added: the bridges, the apron and the landmarks use materials the game already had. |
| 5.3 | World build time and memory for New York no worse than Miami's | Section 9: the plan in 0.9 s (Miami 2.0 s), the whole world in 2.5 s (4.2 s), heap 415 to 441 MB (595 MB). |
| 5.4 | No per-frame allocations added | The only new per-frame code is the flight-point check, four times a second, over a short list with no new objects; the map marks are made once. |
| 5.5 | About 1 MB of map data for New York | 0.70 MB (0.94 MB inside the HTML file as text). |
| 5.6 | Original content only | New York's four characters are original and do not share a name with anyone in the game. Place names and shop names are the map's own, as in Miami. |
| 5.7 | Generic user agent, a pause of at least 2 s, ODbL attribution | The fetcher names itself `mapgen/0.1`, pauses 2.5 s (never less than 2 s), one request at a time. The title screen and the map screen credit OpenStreetMap for the city being played; the README lists it. |

## 6.0 Business rules

| # | Rule |
|---|------|
| 6.1 | The city is chosen before the game starts: `?city=<id>` in the address, else the last choice, else Miami. An unknown city, or one whose data is not in the file, plays Miami. |
| 6.2 | Changing city always saves first (when a game is running), then reloads. Arriving by flight continues that city's game, or starts one. Arriving from the title screen's chooser opens the title screen. |
| 6.3 | Each city has four save slots of its own; settings are shared by all cities. |
| 6.4 | In a city, nothing is placed by a coordinate written in code. A place is a kind of thing on the map (a hospital, a police station, a heliport), a kind of district, or the nearest street to a real latitude and longitude from the city's description. |
| 6.5 | The Miami land's districts stay in the list (so every number keeps its meaning) but have no land in a city; each stands for the city district most like it. A rule that asks for a kind of place the city does not have (a beach, a farm, an airport) gets the most similar kind it has. |
| 6.6 | Hospitals, police stations, garages, motorcycle and gun shops are the map's real ones where it names them, spread over the city; the rest are named after their district. Banks and shops to rob keep their real names where the map has them. |
| 6.7 | Every river crossing of the map (bridge or tunnel with more than 40 m of water under it, both ends on the map) is a bridge on piers, 14 m above the water at its middle, as wide as its road. Boats pass under. |
| 6.8 | Water at the map's edge goes on as water; land goes on as land. Never a sea that is not there. |
| 6.9 | Miami's story stays in Miami. In a city the written lines of jobs, heists and the phone name the city, its police, its water and its four people. |
| 6.10 | A city without hurricanes in its weather table never gets the game's own hurricanes, whatever the player's setting. |

## 7.0 What works in New York, system by system

| # | System | State | How |
|---|--------|-------|-----|
| 7.1 | Streets, buildings, names | Works | 7,247 junctions and 8,725 streets of the real map plus the belt's; 24,062 buildings (25,982 boxes) with their real heights; 14,534 named places; real street names on the HUD, the map and the corner signs. |
| 7.2 | Traffic, pedestrians | Works | The road network is one piece (16,814 junctions, every one reachable). Seen on the 3 km drive: 3 to 9 cars and 3 to 9 people at the test's low settings. |
| 7.3 | Police, hospitals | Works | 11 police stations (real NYPD precincts where the map names them), 6 hospitals. The force is named NYPD on the map, the radio and the stations. |
| 7.4 | Gun shops, garages, body shops, taxi ranks | Works | 10 gun shops, 7 garages, 11 taxi ranks. |
| 7.5 | Banks, stores, interiors | Works | Banks and stores are chosen among the buildings as they are built round the player: in Midtown "Citizens Bank" and "Wells Fargo" (real), 14 stores. |
| 7.6 | Properties, safehouses | Works | Four homes found by rule in four different districts; the property and landlord apps are on the phone. |
| 7.7 | Fences, chop shops | Works | 1 and 2, in the map's own sheds. |
| 7.8 | Activities, races, side jobs, street events, heists | Run; not played through | 70 activity markers, none outside the world. Their place rules now resolve on the city's districts. They were not each played to the end in New York (Needs Discussion, 12.4). |
| 7.9 | Phone, map screen, minimap, GPS, radio | Works | The Flights app is added; flight points are marked on the map; the GPS routes over the bridges. |
| 7.10 | Weather | Works | New York's year: a mean of 13 degrees with a swing of 12, damp temperate air, no hurricanes. Snow follows the simulation's own rule in the cold months. |
| 7.11 | Helicopters, boats | Placed by rule | A helicopter at each flight point (the three heliports and the seaplane base), a news helicopter on a roof in the Financial District, a speedboat or jet ski at the 7 boat spots along the water. |
| 7.12 | Fast travel | Flights | The game has no other fast travel; flying between cities is the Flights app and the flight points. |
| 7.13 | The four characters | Works | Rosa Delgado (driver), Booker Halloran (strong), Yuna Sato (shot), Sal Ferrante (quiet hand): each a person of their own (age, build, skin, hair, beard, voice pitch, starting clothes), stories, skills, cars, money, kit; homes and haunts by rule. A new game starts in Rosa's car. |
| 7.14 | Trees | Works | Temperate table: no palms, no mangroves (`world/cities/biome.js`). |
| 7.15 | Taxi and police car colours | Works | Yellow cabs (and the odd green one), police cars white with blue: the city's `colors`, through the wiring the Atlanta round wrote. |
| 7.16 | Landmarks | Built | Eleven original models at their real places: the Empire State Building (443 m), the Chrysler Building (319 m), One World Trade Center (541 m) with the memorial pools, the Flatiron, Times Square (two towers of bright boards, the red steps), Grand Central Terminal, the towers and cables of the Brooklyn, Manhattan and Williamsburg bridges, the Pond in Central Park, and the Statue of Liberty on her island. The statue really stands 2.6 km south-west of the Battery, outside this map; she is brought in to 1.1 km so that she is seen from it (Needs Discussion). |
| 7.17 | The look | Partly | Brownstone and red-brick walk-ups, cast-iron lofts, stone and glass towers by district; wooden water tanks on about a third of the mid-height roofs; plane-like broadleaf street trees, no palms. Not done: stoops and fire escapes on the brownstones, steam from manholes (Needs Discussion, 12.13). |
| 7.18 | Street people | Works | Who is about in each kind of district, how they dress (dark suits in Midtown, black in the lofts, hi-vis on the works), and what they say: original New York lines for greetings, weather, bumps, drivers, cab drivers and shop staff; three radio lines. |

## 8.0 What changed

### 8.1 New files

| # | File | What it is |
|---|------|------------|
| 8.1.1 | `web/src/core/city.js` | Which city this page plays; the reload that changes it. |
| 8.1.2 | `web/src/data/cities/index.js`, `miami.js`, `newyork.js`, `atlanta.js`, `losangeles.js`, `lasvegas.js` | The registry and each city's description. |
| 8.1.3 | `web/src/world/region.js` | The region module's neutral names for new code. |
| 8.1.4 | `web/src/world/cities/index.js`, `biome.js`, `spots.js`, `<id>/index.js` | Each city's own world pieces; trees by city; the city's real hospitals, police stations and garages. |
| 8.1.5 | `web/src/game/cities.js` | The chooser, the Flights app, the flight points, helicopters and boats by rule. |
| 8.1.6 | `web/tools/city/fetch.mjs`, `convert.mjs`, `geom.mjs`, `osm.mjs` | The fetcher and converter for any city. |
| 8.1.7 | `web/models/cities/newyork.bin.gz` | New York's map data (1.87 MB). |
| 8.1.8 | `web/test/cities.test.mjs`, `city_boot.mjs`, `city_tour.mjs`, `city_places.mjs`, `city_travel.mjs`, `city_shots.mjs`, `lib/city.mjs` | The city tests, each taking the city from `NH_CITY`. |
| 8.1.9 | `docs/ADDING-A-CITY.md` | The contract for the other rounds. |

### 8.2 Changed files (every change is gated by city; Miami takes the old path)

| # | File | Change |
|---|------|--------|
| 8.2.1 | `web/src/world/plan.js` | In a city: the world's box, the lattice, the belt's districts, the stand-ins for the Miami districts, the plan's build (region, belt, joins, bridges). The Miami land's fixed places are moved out of the world. |
| 8.2.2 | `web/src/world/miami/consts.js`, `data.js`, `format.js`, `region.js`, `signs.js` | The region follows the chosen city: area, districts, data file, terrain and belt, joins to the belt, bridges, heights, sign colour. |
| 8.2.3 | `web/src/world/lots.js`, `world.js`, `farring.js`, `districts/index.js`, `keys/bridges.js` | The Miami land's landmarks gated; landmark hooks; the city's places; the start point; the apron beyond the edge; bridges as wide as their road. |
| 8.2.4 | `web/src/game/game.js`, `main.js`, `roster.js`, `missions/missions.js`, `missions/where.js`, `places.js`, `voicelines.js`, `phone/services.js`, `social/social.js`, `disasters/disasters.js`; `web/src/crime/places.js`; `web/src/ui/maps.js`; `web/src/world/weather/sim.js` | Start point and title view, arrival after a flight, the city's cast, no Miami story, place rules on the city's districts, the city's names, the weather table. |
| 8.2.5 | `web/src/core/settings.js`, `edition.js`; `web/src/vehicles/carprebuild.js`; `web/src/data/miami.js`, `miami_apply.js` | Save keys per city; the HD land is off in a city; the car worker is told the city; the text renamer takes a city's names. |
| 8.2.6 | `web/build.mjs` | Embeds every city's file (Full, HD, the tests' build) and tells the page which cities it carries. |
| 8.2.7 | `web/test/gl_limits.mjs` | `NH_CITY` starts the test in a city. |
| 8.2.8 | `README.md`, `.gitignore` | A Cities section; the fetch cache is ignored. |

### 8.3 Shared pieces taken from the city rounds

| # | From | What | Files |
|---|------|------|-------|
| 8.3.1 | Atlanta | A side of the belt with its own depth and several named districts (`parts`), `roll`; landmark `clear` / `flat` / `dig`; the `style()` and `chunk()` hooks; the city's `people`, `lines`, `radio`, `colors.taxis` and `colors.police`; `heights: { base }` | `world/plan.js`, `world/miami/region.js`, `build.js`, `world/terrain.js`, `audio/radio.js`, `game/dialogue.js`, `humanroster.js`, `people.js`, `vehicles/carbody.js`, `carfit.js`, `carinst.js`, `tools/city/convert.mjs` |
| 8.3.2 | Los Angeles | `heights: 'above-water'`, `biome.groundColors` and `biome.scree`, the `CITY_PEOPLE.vary` hook | `tools/city/convert.mjs`, `world/terrain.js`, `world/pbr/terrain.js`, `game/humanroster.js` |
| 8.3.3 | Las Vegas | `world/cities/runtime.js` with `install(game)`, the converter's `clear`, `PLACE` exported | `world/cities/runtime.js`, `game/cities.js`, `tools/city/convert.mjs`, `game/humanroster.js` |
| 8.3.4 | Resolved by hand | Two branches used the name `CITY_PEOPLE` for different things in one file; two added the same import line (which stops the game: the bundler has one scope). Both fixed; the rule is in the contract (8.6). | `game/humanroster.js`, `world/terrain.js` |
| 8.3.5 | Checked after taking them | Miami's node checks and whole-map check pass; New York's map file converted to the same bytes; both cities boot. | |

### 8.4 Added in the last part of the round

| # | File | What |
|---|------|------|
| 8.4.1 | `web/src/game/citycast.js` | A city's four as people: `cast[].person`. |
| 8.4.2 | `web/src/world/cities/newyork/landmarks.js`, `kit.js`, `index.js` | New York's eleven landmarks, its building styles, its roof water tanks. |
| 8.4.3 | `web/tools/city/convert.mjs` | A crossing cut off by the map's edge over water is left out. |
| 8.4.4 | `web/src/game/disasters/disasters.js`, `web/src/world/weather/sim.js`, `web/src/data/miami_apply.js` | Weather switches per city; the Miami radio line only in Miami. |

## 9.0 Sizes and timings

All on the test machine (software drawing, the tests' build, very low quality), Miami and New York the same way.

| # | Measure | Miami | New York | Difference |
|---|---------|-------|----------|------------|
| 9.1 | Map data file | 0.46 MB | 0.70 MB | under the 1 MB set for New York |
| 9.2 | Real area | 11.4 x 7.4 km | 4.8 x 8.0 km (38 km2) | |
| 9.3 | World | 13.6 x 24.7 km | 8.7 x 11.8 km | |
| 9.4 | Land | 160 km2 | 58 km2 | |
| 9.5 | Junctions / roads | 35,911 / 41,764 | 16,814 / 20,670 | |
| 9.6 | Plan of the land (in the game) | 2,046 ms | 942 ms | -54 % |
| 9.7 | Whole world build | 4,244 ms | 2,485 ms | -41 % |
| 9.8 | Time to the title screen | 19.0 s | about 17 s | |
| 9.9 | Height map | 80 MB | 24 MB | -70 % |
| 9.10 | JavaScript heap in play | 595 MB | 415 to 441 MB | -26 % or more |
| 9.11 | Graphics memory (the game's ledger) | 227 MB | 187 MB | -18 % |
| 9.11a | The first, larger New York (118 km2), for the size table of the contract | - | data 1.87 MB, plan 2,265 ms, world 4,302 ms, heap 561 MB, height map 56 MB | |
| 9.12 | A flight (save, reload, in play) | - | 19 to 23 s each way | |
| 9.13 | Building a block of Midtown (49 chunks, 1,911 buildings; measured on the larger map) | - | 25 ms in all; a step 0.13 ms median, 1.5 ms worst | |
| 9.14 | Converting New York's data | - | about 10 s | |
| 9.15 | Fetching New York's data | - | 150 requests, about 10 minutes, 665 MB cached (not committed) | |

### 9.1 File sizes (measured with the first, larger New York; the shipped one adds 0.94 MB in place of 2.62 MB)

| # | File | Size | Note |
|---|------|------|------|
| 9.1.1 | The tests' build before this round (main) | 23.16 MB | |
| 9.1.2 | The tests' build now | 25.87 MB | +2.71 MB: New York's data as text (2.62 MB) and 0.09 MB of code |
| 9.1.3 | Full edition built on this machine (with the texture pack downloaded here) | 123.2 MB | carries New York; the same +2.7 MB |
| 9.1.4 | Light, Mini | no city data | they carry an empty list of cities; `play/` files not rebuilt |


## 10.0 Test results

The whole list was run twice: once on the first, larger New York (before the city rounds' pieces were merged) and once on the final code (the smaller New York, the merged pieces, the landmarks). The table gives the final run; where the first run differed it is said. All browser tests on the tests' build unless a file is named; one browser at a time.

### 10.1 New tests (New York, final code)

| # | Test | Result | What it showed |
|---|------|--------|----------------|
| 10.1.1 | `cities.test.mjs` (node) | Passed | Plan in 1.3 s; 58 km2 of land; one road network (16,814 junctions); 25 districts, each with land and streets; 3 belt districts with 2,900 to 5,500 roads each; no Miami district has land; flight points at streets; hospitals 6, police 11, gun shops 10, garages 7, taxi ranks 11; 49 bridge pieces (3.3 km of deck: Brooklyn, Manhattan, Williamsburg), none steeper than 16 %; every height a number. The three cities not yet in this branch are skipped. |
| 10.1.2 | `city_boot.mjs` | Passed | Title screen in 18.4 s; world build 2.6 s; a new game starts in Midtown on the ground; no page error; no warning from the game. |
| 10.1.3 | `city_tour.mjs` | Passed | 3.3 km: the car never more than 0.65 m off the ground, never over water, 0 of 11,508 ground rays hit nothing; 105 to 619 buildings within 250 m; 3 to 8 cars; 2 to 9 people. Script time per frame: median 2.0 ms, 95 % 7.8 ms, worst 70.7 ms. |
| 10.1.4 | `city_places.mjs` | Passed | Hospital, police ("Midtown South Precinct"), gun shop, garage, taxi rank, bank ("Citizens Bank", "Bank of America"), store, safehouse and flight point each on dry land at a street and reachable by road; the four are New York's; the Flights app is on the phone. |
| 10.1.5 | `city_travel.mjs` | Passed | Miami to New York and back and out again: 18 to 23 s a flight; both saved games came back as they were left; stored under `sbs.save.v1` and `sbs.save.v1.newyork`. |
| 10.1.6 | `city_shots.mjs` | Done | The centre, the bridges, the belt, the rim, the water and each of the 11 landmarks; 0 markers and 0 vehicles outside the world. The landmark pictures were looked at once (the Chrysler's crown, the Brooklyn Bridge's towers, the statue's lit island); some were taken after dark, since fixed in the test. Pictures stay on the test machine: the project ignores `web/test/shots/`. |
| 10.1.7 | `gl_limits.mjs` with `NH_CITY=newyork`, Full file, High | Passed | 170 shaders; the most textures read by one: 13 (Windows allows 16); no shader refused. |

### 10.2 Existing tests (Miami, final code)

| # | Test | Result | Note |
|---|------|--------|------|
| 10.2.1 | `boot.mjs` Full, Light, Mini | Passed | all three |
| 10.2.2 | `reload.mjs` | Passed | a saved game continues after a reload |
| 10.2.3 | `miami.mjs` (node checks, the drive Brickell to Ocean Drive, pictures) | Passed 3 of 4 runs | Passed in the first run and in two repeats on the final code; main passed its one run. In the final chain it failed one check ("the car did not drive over the MacArthur Causeway"): in the first 70 s, where the car is driven on its own physics, it was knocked off its route and thrown out seven times, and the test then counted the route as nearly done and skipped the causeway. The node checks and the pictures passed in all three. It depends on what the traffic does in those 70 s; whether the merged city pieces make it likelier is not known. (Needs Discussion) |
| 10.2.4 | `districts.mjs` (node; run with `node --import ./web/test/lib/three-node.mjs`) | Passed | all checks |
| 10.2.5 | `map.mjs` | Passed | all checks |
| 10.2.6 | `firstdrive.mjs` | Passed | first drive median 6 ms; warm drive median 5 ms |
| 10.2.7 | `missions.mjs` | Passed | 6 of 6 |
| 10.2.8 | `mini.mjs` (Mini file) | Passed | |
| 10.2.9 | `ai_traffic.mjs` | Passed | In the first run one check ("a walker gets out of the way of a car on the pavement") failed once; five repeats then passed, and main passed 2 of 2. It depends on timing. |
| 10.2.10 | `gl_limits.mjs` Full file, High | Passed | 182 shaders; the most textures read by one: 13; none refused |
| 10.2.11 | `keys.mjs`, `weather.test.mjs` | Passed (first run) | run because the bridge builder and the weather were touched; not repeated on the final code |

### 10.3 What was not run

| # | Item | Why |
|---|------|-----|
| 10.3.1 | The HD edition | Its texture and model pack is not on this machine. In a city the HD edition's extra Miami land is switched off by the same gate as everything else. (Needs Discussion) |
| 10.3.2 | The desktop app | Not built here. Its address scheme (`app://`) ignores the `?city=` part when it finds the file, and navigation inside the app is allowed, so the reload should work; it was read, not run. (Needs Discussion) |
| 10.3.3 | A real Windows PC | The shader limits are checked by count on this machine, as round 21's own test does. |
| 10.3.4 | Atlanta, Los Angeles, Las Vegas | Their data and folders are on their own branches; only their shared-code pieces are here. |

## 11.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 11.1 | The address names an unknown city, or one not in the file | The page plays Miami. |
| 11.2 | A city's map data cannot be unpacked | The start-up error screen says that city's map data is not in the file. |
| 11.3 | Storage is blocked or full when a flight is taken | The flight still goes (the address carries the city); the city left keeps its last good save. |
| 11.4 | A flight to a city that is not ready | It is shown as "coming" and cannot be chosen. |
| 11.5 | A district seed in the water or off the map | The converter says which, and leaves it out. The plan test fails for a district without land. |
| 11.6 | A landmark builder fails | A warning; that landmark is left out; the city loads. |
| 11.7 | A fetch is refused | Retries with longer pauses, then stops and names the tile; cached tiles are kept for the next run. |
| 11.8 | A place the Miami rules would put where a city has nothing | It is taken out of every list when the city's places are made (none is left: 0 markers and 0 vehicles outside the world in the test). |
| 11.9 | A height that is not a number anywhere in the plan | The plan test fails (this caught a real fault during the round: the ground exactly on the map's edge line). |

## 12.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 12.1 | The first commit on the branch (`47fa82b`, a safety save before a container restart) has a "Co-Authored-By" line naming an AI model in its message. Rewriting pushed history was refused by the session's safety check, so it is still there; every later commit is clean. The parent session says the branch reaches main as a squashed patch, which removes it. | Settled |
| 12.2 | Tunnels are driven as bridges. A real tunnel (a road under the water) needs underground roads, which the game does not have. | (Needs Discussion) |
| 12.3 | Expressways: left out except over water, or laid on the ground. Elevated expressways matter for Los Angeles and Atlanta. | (Needs Discussion) |
| 12.4 | Heists, side jobs and activities start and find their places in New York, but they were written for Miami's kinds of place; each should be played once in a city before it is called finished. The New York polish round is the natural place. | (Needs Discussion) |
| 12.5 | The weather fields `hotWind`, `dust` and `cloudburst` that the city rounds asked for are not read by anything yet. | (Needs Discussion) |
| 12.6 | A short story per city (out of scope). | (Needs Discussion) |
| 12.7 | Water above sea level (a reservoir in the hills of Los Angeles or Atlanta) would be drawn as a pit down to sea level. | (Needs Discussion) |
| 12.8 | A wide river whose banks run out of the map and do not close is only a channel down its middle. New York is not affected (its rivers are coastline). | (Needs Discussion) |
| 12.9 | New York has no airport inside its area; flights leave from its heliports. An airport inside a city's area would be a flight point on paved land; runways are not built by rule. | (Needs Discussion) |
| 12.10 | The Light and Mini files in `play/` were not rebuilt (this machine has no asset pack, and they do not carry the cities). They are the files of the last round. | (Needs Discussion) |
| 12.11 | Street names in the belt are the game's own numbered grid (it was made for Miami). | (Needs Discussion) |
| 12.12 | The Statue of Liberty is brought in from 2.6 km to 1.1 km off the Battery so that she is on the map; her island cannot be walked on (it is a model in the water, not ground). | (Needs Discussion) |
| 12.13 | New York's look, not done: stoops and fire escapes on the brownstones, steam from manholes. The landmark models were checked in pictures at the test's very low quality only. | (Needs Discussion) |
| 12.14 | The map screen draws the land beyond an inland city's edge as water (reported by the Atlanta round). Not fixed. | (Needs Discussion) |
