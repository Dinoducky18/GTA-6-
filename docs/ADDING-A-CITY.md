# Adding a city to SBS - Sandbox Simulator

The contract for a round that adds or polishes one city (New York, Atlanta, Los Angeles, Las Vegas, Houston; round 30: Chicago, San Francisco, New Orleans, Seattle, laid out by rule: section 3.8). It is written so that several rounds can work at the same time, each on its own city, without two of them ever editing the same file.

## 1.0 Purpose

| # | Item | What it means |
|---|------|---------------|
| 1.1 | One city, one map | A city is its own world. One city is loaded at a time; the player picks it on the title screen ("City") or flies to it (the phone's Flights app, a flight point on the map). Changing city saves the game and reloads the page in the new city. |
| 1.2 | Miami is untouched | Miami is the default and is not built from this registry. Its map file, saves, land and story are exactly as before. Nothing in a city round may change that. |
| 1.3 | A city is data plus a few hooks | A city round writes one description file, makes one map file with the shared converter, and may add landmark builders in its own folder. Everything else (traffic, people, police, shops, jobs, the phone, the map screen) comes from the shared rules. |

## 2.0 Scope: the files of a city round

`<id>` is one of `newyork`, `atlanta`, `losangeles`, `lasvegas`. All four are already registered, so no shared list has to be edited.

### 2.1 Files a city round owns (create or replace freely)

| # | File | What it is | State today |
|---|------|------------|-------------|
| 2.1.1 | `web/src/data/cities/<id>.js` | The description of the city: area, districts, belt, waters, biome, weather, colours, flight points, start point, landmark hooks, cast. Plain data, no imports (node.js reads it too). | New York filled in; the other four are place holders with `ready: false` |
| 2.1.2 | `web/models/cities/<id>.bin.gz` | The city's map data, written by the converter. Committed. About 2 MB (limit: about 3 MB). | New York: 1.82 MB |
| 2.1.3 | `web/src/world/cities/<id>/` (starts with `index.js`) | The city's own world code: landmark builders, and any other module only this city needs. | A stub with an empty `landmarks` table for every city |
| 2.1.4 | `web/test/shots/r21/<id>/` | Pictures from the city tests. | New York only |
| 2.1.5 | `REPORT-sbs-r21-city-<id>.md` (repository root) | The round's report. | - |
| 2.1.6 | `web/tools/city/cache/<id>/` | The downloaded OpenStreetMap tiles. Local only, never committed (it is in `.gitignore`). | - |

### 2.2 Files a city round must not touch

| # | File or folder | Why |
|---|----------------|-----|
| 2.2.1 | `web/models/miami/miami.bin.gz`, `web/tools/miami/*` | Miami's bytes stay identical. |
| 2.2.2 | `web/src/core/city.js`, `web/src/data/cities/index.js`, `web/src/world/cities/index.js`, `web/src/world/cities/biome.js` | The shared registry. Every city is already listed. |
| 2.2.3 | `web/src/world/plan.js`, `web/src/world/miami/*`, `web/src/world/region.js`, `web/src/world/lots.js`, `web/src/world/world.js` | The shared world. A change here changes every city and can change Miami. |
| 2.2.4 | `web/tools/city/*.mjs` | The shared fetcher and converter. |
| 2.2.5 | `web/src/game/cities.js`, `web/src/core/settings.js`, `web/build.mjs`, `web/src/index.html` | Travel, saves, the build. |
| 2.2.6 | Another city's files (2.1.1 to 2.1.5 with another id) | That city's round owns them. |
| 2.2.7 | `web/test/city_*.mjs`, `web/test/lib/city.mjs`, `web/test/cities.test.mjs` | The shared tests. They take the city from `NH_CITY`. |

### 2.3 When shared code really has to change

| # | Rule |
|---|------|
| 2.3.1 | First look for a field of the city's own module that already does it (section 4). |
| 2.3.2 | If there is none, add a new optional field read by the shared code, whose default leaves every other city and Miami exactly as they are. Keep the change to a few lines. |
| 2.3.3 | List every such change in the round's report under "Shared files changed", with the file, the lines and the reason, so the merges can be checked. |
| 2.3.4 | Never change the meaning of an existing field. |

## 3.0 Making the map

### 3.1 Steps

| # | Step | Command | Notes |
|---|------|---------|-------|
| 3.1.1 | Choose the area | edit `area` in `web/src/data/cities/<id>.js` | A lat/lon box of the size the owner gave the city. There is no fixed size: 20 to 120 square km has been built (section 3.4). Each side must stay under 16 km. |
| 3.1.2 | Fetch | `node web/tools/city/fetch.mjs --city <id>` | About 150 requests to the main OpenStreetMap API, one at a time with a pause of 2.5 s (never lower than 2 s), about 10 minutes. Tiles are cached; a second run fetches nothing. `--source overpass` uses an Overpass server in a few big tiles when one has room. The client names itself generically; no project or personal name. |
| 3.1.2a | Fetch the ground heights | `node web/tools/city/fetch.mjs --city <id> --dem` | A handful of height tiles (AWS Terrain Tiles, about 30 m a pixel). The converter writes them into the map file when they are there and the land is not flat. Skip for a flat city, or set `heights: false`. |
| 3.1.3 | List the districts | edit `districts` in the city's module | See 4.2. The converter needs them: each piece of land takes the name of the nearest district seed on that piece of land. |
| 3.1.4 | Convert | `node --max-old-space-size=10000 web/tools/city/convert.mjs --city <id> --png /tmp/<id>.png` | About 10 s. Writes `web/models/cities/<id>.bin.gz` and a picture of the result: look at it. |
| 3.1.5 | Mark it ready | `ready: true` in the city's module | The build embeds every file in `web/models/cities/`; a city is playable when its file is in the build and `ready` is true. |
| 3.1.6 | Build and try | `node web/build.mjs --lite`, then open `web/dist/SBS-SandboxSimulator-lite.html?city=<id>` | Or run the tests of section 6. |

### 3.2 What the converter does and does not do

| # | Subject | Behaviour |
|---|---------|-----------|
| 3.2.1 | Scale | 1 game metre = 1 real metre, x east, z south. The area's middle is the world's origin. |
| 3.2.2 | Sea and big rivers | From the map's coastline (New York's Hudson and East River are coastline). |
| 3.2.3 | Lakes, small rivers, docks | From closed water areas of the map, and from rivers and canals drawn as lines (a channel of the line's width: the map's `width`, else 24 m for a river and 10 m for a canal). A wide river whose banks run out of the box and do not close is therefore only a channel down its middle; if that matters for your city, say so early (Needs Discussion: following open banks would be a change to the shared converter). |
| 3.2.4 | Streets | Residential streets up to primary roads. Divided roads become one road. Junctions have at most four arms (north, east, south, west). |
| 3.2.5 | Bridges and tunnels | A bridge with more than 40 m of water under it is a river crossing: a deck on piers, as wide as its road, climbing to 14 m above the water, with the river open under it (boats pass). Small bridges over a canal are a road on an embankment. With `freeways: true` (round 22, section 3.5) a tunnel is a real tunnel, under land or under the water, and a bridge over another road is a deck over it. Without it, tunnels under land are left out and a tunnel under a river is driven as a bridge, as in round 21. |
| 3.2.6 | Expressways | Left out, except where one is a water crossing. `freeways: true` in the city's module keeps them, each on its own level (round 22, section 3.5): a freeway meets the streets only through its ramps. All four cities have it. |
| 3.2.7 | Buildings | Every footprint as one or more boxes, with the map's height or storeys; where the map has none, a guess from the district's `rise` (4.2). |
| 3.2.8 | Named places | Shops, restaurants, banks, hospitals, police stations, hotels, heliports and airports with their names. |
| 3.2.9 | Real ground heights | From the height tiles of 3.1.2a: a raster of 32 m, smoothed. The land rises to it away from the shore; streets, buildings and the belt follow. Without tiles the land is flat, 2 to 3 m above the water. Water above sea level (a reservoir in the hills) is not handled: it is drawn as a pit down to sea level (Needs Discussion for Los Angeles and Atlanta). Source: AWS Terrain Tiles (Mapzen terrain tiles, open elevation data such as SRTM and USGS 3DEP; free to use with attribution). |

### 3.5 Freeways, levels and tunnels (round 22, `freeways: true`)

What the converter does with the map's own tags (`highway=motorway`, `motorway_link`, `bridge`, `tunnel`, `layer`), and what the game builds from it. Nothing is placed by hand.

| # | Subject | Rule |
|---|---------|------|
| 3.5.1 | A freeway is its own road | Each carriageway of a motorway is kept as a one-way road of its own (the two directions are not joined into one road as a divided street is). Ramps (`motorway_link`) are one-way roads too. They join the street network only where the map's own ways share a point. |
| 3.5.2 | No junction between levels | Two roads that cross on the map without sharing a point get no junction if either is a freeway piece or the map has them on different levels (`bridge`, `tunnel`, `layer`). Two plain streets on one level still get a junction, as before. |
| 3.5.3 | Who is above | The road with the higher `layer` (a bridge counts as 1, a tunnel as -1 when no layer is given). A freeway with nothing said passes over. |
| 3.5.4 | Lift | Every road point gets a lift: metres above the ground (deck, embankment) or below it (cutting, tunnel). A bridge that a road passes under is lifted 6.2 m a layer; a tunnel that a road passes over, or that lies under water, goes down 6.2 m a layer. A street's bridge over a freeway on the ground stays where it is and the freeway goes down under it in a cutting (Atlanta's Downtown Connector, the Hollywood Freeway through Downtown Los Angeles). From there the lift runs out smoothly along the roads; at every crossing at least 5.5 m is kept between the two roads; no piece is made steeper than about 12 %. |
| 3.5.5 | Ramps always join | A ramp that ends at a street junction takes a free side of it; at a junction with all four sides taken it joins the street 26 m along instead. A ramp or a piece of freeway that leads nowhere (cut off by the area's edge, or its street was left out) is taken out. |
| 3.5.6 | The area's edge | Where the area's edge cuts a freeway, the carriageway that leaves is joined to the one that comes in by a turn-round, so no one-way road ends in a dead end. A carriageway end at the edge may also carry on as a street of the belt. |
| 3.5.7 | Tunnels cut off under water | A tunnel that stops under the water (at the area's edge, or where the map's way ends at a border in mid-river) is carried on by the game under the belt's water: to a portal on the belt's land within 3 km ahead, else it is joined to the nearest other cut-off tunnel (New York: the Holland and Lincoln Tunnels are joined under the Hudson; the Queens-Midtown and Brooklyn-Battery Tunnels come up in the belt). (Needs Discussion) |
| 3.5.8 | In the map file | Road pieces carry two more flags (a freeway piece; a carried piece) and a new section `RLFT` holds the lifts. A file without them is read as before. |

| # | In the game | What is built |
|---|-------------|---------------|
| 3.5.9 | A deck | Under every carried piece: a slab that follows the road, crash barriers, piers where nothing passes below (a solid wall while the deck is still close to the ground). The ground under it is left alone, so the street below is a road of its own. |
| 3.5.10 | A cutting | The ground is dug down to the road, narrow and steep-sided, with retaining walls; streets cross it on decks. No water stands in it even below the water's level. |
| 3.5.11 | A tunnel | A cutting with a lid at the level of the ground above (the river's bed under water): walls, ceiling, a strip of light, a headwall over each mouth. What stands on the lid stands on ground. |
| 3.5.12 | The road itself | A freeway piece has its own surface: asphalt, a white line along each edge, a broken line between the two lanes of a carriageway. Lamp posts along carriageways, a sign gantry by rule about every fourteenth piece. |
| 3.5.13 | Two roads at two heights | `world.groundAt(x, z, y)` gives the highest ground not more than 1.2 m above `y` (decks one above another, a tunnel's floor under its lid). `plan.nearestRoad` returns streets only unless asked otherwise (`ANY_ROAD`); `plan.nearestRoadAt(x, z, y)` returns the road at a height. Traffic, the route finder and car placement use them. The map screen draws tunnels as a broken line and carried roads last, with a dark edge. |
| 3.5.14 | Cost | The decks, walls and tubes are built in pieces of 450 m as the player comes near and dropped far away, so the world's build time does not grow with the length of the freeways. |

### 3.6 An airport (round 23, `airport`)

The airport is built from the map's own runways, taxiways, aprons, terminals, hangars, parking decks, control tower and parking positions. The same builder serves every city (Atlanta and Los Angeles use it; a new city adds its own data file and two lines).

| # | Step | Command or file | Notes |
|---|------|-----------------|-------|
| 3.6.1 | Fetch the airport's box | `node web/tools/city/fetch.mjs --city <id> --box w,s,e,n --name airport` | A lat/lon box round the whole aerodrome (its fence, runways and parking decks). Main OpenStreetMap API, about 30 to 50 requests. Cached in `web/tools/city/cache/<id>/airport/`, never committed. |
| 3.6.2 | Make its data | `node web/tools/city/airport.mjs --city <id>` | Writes `web/src/data/cities/airports/<id>.js` (60 to 90 KB): the fence, runways (ends, width, name), taxiways, aprons, terminals / hangars / parking decks / big sheds as boxes, the tower, the parking positions, the people mover, the airport's named roads. It prints what it found: look at it (four or five runways for a big airport). |
| 3.6.3 | List the data file | `web/src/world/cities/airfield.js` `AIRPORT_DATA` | One import line and one entry (the only shared line a new airport needs). |
| 3.6.4 | Place it | `airport: { data: '<id>', name, sign, at: { lat, lon }, district, hubLandmark }` in the city's module | `at` is where the data's reference point (the middle of the fence's box) stands in the game: the real place when the airport lies inside the area, else a place in the belt ("brought near", at 1:1 and with its real orientation). Give that belt side the depth it needs (`belt.<side>.depth`) and a part of kind `airport` named `district`, with the airport towns round it as other parts. `hubLandmark: true` puts an original landmark in the middle of a ring of terminals. |
| 3.6.5 | The builder hook | a landmark hook `{ id: '<id>_airport', name, lat, lon, build: 'airport', onRoad: true }` in the module (its lat/lon: the landside, outside the fence) and `airport: buildAirport` in the city's `web/src/world/cities/<id>/index.js` (import it from `../airport/build.js`) | The hook's spot is where the sight card of the airport stands. |
| 3.6.6 | The flight point | the first entry of `flights`: `{ name: <the airport's name>, lat, lon }` near the field | At start the running airport moves it to the departures kerb of the biggest terminal and gives it its nearest runway: the flight scenes take off from and land on that runway. |
| 3.6.7 | Test | `node web/test/airports.test.mjs --city <id>`, `NH_CITY=<id> node web/test/airports.mjs` | Add the city to the list at the top of `airports.test.mjs`. |

| # | Rule (what the shared code does) |
|---|------|
| 3.6.8 | The field is the aerodrome's fence (and the parking decks beside it). No lattice street is laid within 30 m of it, no lot is built in it, no tree grows in it; the ground is made level at the mean height round the fence and slopes back to the natural ground over 160 m outside it. (world/plan.js, world/miami/region.js, world/districts/index.js: a line each.) |
| 3.6.9 | Nothing of the map stands on a runway or its strip: any building box of the airport's data within its half width and 40 m of a runway is left out; the stands are chosen 8 to 75 m from a terminal, clear of the runways, 58 m apart. |
| 3.6.10 | The static part (`world/cities/airport/build.js`, shared primitives, no new material): terminals and concourses, hangars, cargo sheds, parking decks, the control tower (by rule between the terminals and the nearest runway when the map has none), runway edge lights, windsocks, parked police cars, and the solid parts of the fence (open at the gates where the airport's roads cross it) and of the parked airliners. |
| 3.6.11 | The running part (`world/cities/airport/runtime.js`, installed by `game/travel/index.js`): runways, taxiways, aprons and roads as one mesh coloured on its vertices (no texture), with the markings painted on (threshold bars, number and letter, centre line, touchdown and aiming marks, taxiway centre lines); the fence's wire; the parked airliners (instanced); four airliners landing and taking off every 22 to 36 s on rails (the outer runways of each pair land, the inner take off, westbound); the people mover where it runs above ground; the landmark (`hubLandmark`); airside watch: three seconds on a runway, taxiway or apron without a pass brings two stars; a small plane and a helicopter on the general aviation apron. |
| 3.6.12 | Cost | ATL: about 10 300 ground triangles, 77 airliners in 8 instanced draws, 7 700 fence posts in one draw; drawn only within 14 km of the camera. |

### 3.7 Creeks and rivers as water (round 23, `creeks`)

| # | Step | Command or file | Notes |
|---|------|-----------------|-------|
| 3.7.1 | Fetch | the city's own cache (3.1.2), and a box for a river beyond the area: `node web/tools/city/fetch.mjs --city <id> --box w,s,e,n --name river` | |
| 3.7.2 | Make the lines | `node web/tools/city/creeks.mjs --city <id> --extra river` | Writes `web/src/data/cities/creeks/<id>.js`: every named waterway (stream, river, canal) joined by name, simplified to 4 m, with the culverts the map has. Lines shorter than 600 m (`--min`) are left out. |
| 3.7.3 | List and switch on | `CREEK_DATA` in `web/src/world/cities/creeks.js` (one import, one entry); `creeks: { data: '<id>' }` in the city's module | A river beyond the area needs its belt side deep enough to hold it (Atlanta: `belt.w.depth: 4500`); the belt's parts are placed by fractions of the side, so recompute `at` when a side's depth changes. Name the river in `waters` with points on it. |
| 3.7.4 | The banks | a landmark hook `{ id, name, lat, lon, build: 'creeks', onRoad: true }` and `creeks: buildCreeks` (from `../creekbanks.js`) in the city's index | Bridge walls and bank trees. |
| 3.7.5 | Test | `NH_CITY=<id> node web/test/creeks.mjs` | |

| # | Rule |
|---|------|
| 3.7.6 | A river (`waterway=river`): cut to 4.5 m below the game's water level, 110 m wide at least, with a valley sloping back over 450 m and a low bank at the water's edge; the game's own water fills it, so boats float and run on it. The plan counts it as water. A main street of the belt (every 720 m) crosses it on a bridge 6.5 m over the water (the deck builder of the map's river bridges) where the water is at most four lattice steps wide. A line stopping inside the world carries on straight to its edge. |
| 3.7.7 | A creek: its water stands 0.8 m under the lowest ground met so far along its line (it only runs downhill), and comes down to a river within 260 m of it; its channel is cut 1.1 m under that, banks over 9 m. Never under a building of the map (it goes under, as in a culvert); the plan brings the ground back under every road that crosses it; no water is drawn on a road, under a building, in a culvert, or anywhere the finished ground does not hold it (floor under the water, a bank over it on both sides). |
| 3.7.8 | No tree grows in a creek's water, and a lot a creek runs through is left as a green strip. |
| 3.7.9 | The water (`world/cities/creekwater.js`): one opaque material (colour, the sea's ripple map sliding downstream, the sky's reflection), in pieces of 600 m drawn within 2.6 km of the camera. |

### 3.8 An original city laid out by rule (round 30, `synth.mjs`)

Chicago, San Francisco, New Orleans and Seattle are not made from OpenStreetMap: each is an original, stylised layout drawn by rule, so it reads as the city without being a copy of its map. The output goes through the same converter, so the game cannot tell the difference.

| # | Step | Command or file | Notes |
|---|------|-----------------|-------|
| 3.8.1 | Write the city's module | `web/src/data/cities/<id>.js` | As 4.1; positions in metres of the area through a small helper at the top (`at(x, z)`: x east from the west edge, z south from the north edge), so districts, landmarks and flight points are written in the same frame as the design. |
| 3.8.2 | Write the design | `web/tools/city/designs/<id>.mjs` | The shore (`S.coast`, land on the right of the walk), islands, rivers and lakes, hills (`S.heights`), parks and other land (`S.zone`), streets (`S.road`, `S.grid` with `inside`/`exclude`, `S.clipRoad`), the lots of each kind of district (`S.build`, rules in `designs/common.mjs`), named places (`S.poi`), trees. Every choice comes from a seeded hash: the same design always makes the same file. |
| 3.8.3 | Make the map data | `node web/tools/city/synth.mjs --city <id>` | Writes `web/tools/city/cache/<id>/synth.osm` (and `dem/` height tiles when the design has hills); about 2 s. |
| 3.8.4 | Convert | `node --max-old-space-size=10000 web/tools/city/convert.mjs --city <id> --png <file>` | Exactly as 3.1.4. Look at the picture. |

| # | Rule (what the generator does) |
|---|------|
| 3.8.5 | Streets cross where they meet (a node at every crossing; an end within 6 m of another street joins it). Where a street crosses water it becomes a bridge when the design allows and the water is at most `span` metres across; otherwise it stops at each shore. |
| 3.8.6 | Lots are laid along both sides of every street with the district's frontage, depth, set-back and gap; dense districts (`infill`) also fill the inside of their blocks. Nothing is placed on a street, in the water, in a park, cemetery or wood, or on a landmark's `clear` plot. |
| 3.8.7 | Traffic lights where two main streets of different names cross. |
| 3.8.8 | The licence of 3.3 does not apply to these four maps: nothing in them comes from OpenStreetMap. |

### 3.3 Licence

| # | Rule |
|---|------|
| 3.3.1 | Map data is (c) OpenStreetMap contributors, Open Database Licence (ODbL). The title screen says so for the city being played; the round's report must say it too. |
| 3.3.2 | Never write mapper names, changeset ids or timestamps into any file. The converter does not. |

### 3.4 How big a city may be, and what it costs

| # | Real area | Example | Map data | Plan of the land | Whole world build | Height map |
|---|-----------|---------|----------|------------------|-------------------|-----------|
| 3.4.1 | about 20 km2 | Las Vegas | about 0.3 to 0.5 MB | well under 1 s | about 2 s | under 20 MB |
| 3.4.2 | 38 km2 (4.8 x 8.0 km) | New York as shipped | 0.70 MB | 0.9 s | 2.5 s | 24 MB |
| 3.4.3 | about 70 km2 | Los Angeles | about 1 to 1.4 MB | about 1.5 s | about 3.5 s | about 40 MB |
| 3.4.4 | 118 km2 (11.8 x 10.0 km) | New York as first built | 1.87 MB | 2.3 s | 4.3 s | 56 MB |
| 3.4.5 | Miami, for comparison | - | 0.46 MB | 2.0 s | 4.2 s | 80 MB |

Rows 3.4.2, 3.4.4 and 3.4.5 are measured on the test machine (software drawing); 3.4.1 and 3.4.3 are read off between them. Data size follows the number of buildings (New York: about 28 KB a thousand buildings), time and memory follow the world's area (the real area plus the belt on every side with land).

| # | Limit | Value | Why |
|---|-------|-------|-----|
| 3.4.6 | Longest side of the real area | 16 km | positions in the file are quarter metres in 16 bits |
| 3.4.7 | Smallest area the plan test accepts | `minArea` in the city's module, default 15 km2 | a typing slip in `area` should fail |
| 3.4.8 | Budget the owner set | build time and memory no worse than Miami's | holds up to about 110 km2 with a 1.8 km belt |

## 4.0 The city's module: every field

`web/src/data/cities/newyork.js` is the worked example.

### 4.1 Top level

| # | Field | Required | Meaning | Read by |
|---|-------|----------|---------|---------|
| 4.1.1 | `id`, `name`, `state` | yes | The id (the file's name), the name shown, the state. | everywhere |
| 4.1.2 | `ready` | yes | `true` once the map file exists and the city can be played. | chooser, flights |
| 4.1.3 | `blurb` | yes | One line for the chooser. | title screen |
| 4.1.4 | `area` | yes | `{ w, e, s, n }` in degrees. | converter, world |
| 4.1.5 | `districts` | yes | The neighbourhoods (4.2). | converter, world |
| 4.1.6 | `belt` | yes | What the game makes round the real area (4.3). | world |
| 4.1.7 | `waters` | yes if there is water | `[{ name, lat, lon }]`: a spot in the water is named after the nearest. Give a long river several points. | world |
| 4.1.8 | `start` | recommended | `{ lat, lon }`: a new game starts on the street nearest to it, and the title screen circles it. Default: the first district. | world, game |
| 4.1.9 | `biome` | yes | `{ trees, ground, beyond }` (4.4). | world |
| 4.1.10 | `weather` | yes | `{ climate, snow, hurricanes, ... }` (4.5). | weather |
| 4.1.11 | `colors` | yes | `{ sign, taxi, police: [body, stripe] }`: street-name signs, taxis, police cars. | `sign` is used; `taxi` and `police` are recorded but the cars keep the game's liveries for now (Needs Discussion) |
| 4.1.12 | `police` | yes | The force's name ("NYPD"). | map screen, police radio, station names, texts |
| 4.1.13 | `flights` | yes | `[{ name, lat, lon }]`: where flights leave from. At least one. The map's own heliports and airports are added to it. | travel |
| 4.1.14 | `landmarks` | optional | Landmark hooks (4.6). | world |
| 4.1.15 | `cast` | yes | The four people of the city (4.7). | roster, texts |
| 4.1.17 | `heights` | optional | `false`: leave the real ground heights out even when the tiles are there. | converter |
| 4.1.16 | `freeways` | optional | `true`: keep expressways and tunnels, each on its own level (3.2.6, 3.5). | converter |
| 4.1.18 | `airport` | optional | The city's airport (3.6). | world, travel |
| 4.1.19 | `creeks` | optional | `{ data }`: the creeks and rivers as water (3.7). | world |
| 4.1.20 | `names` | optional | (round 23) `[[text, the city's text], ...]`: the city's own words for what the shared job texts say of Miami's invented places ("on the beachfront", "Palm Isles marina"). `{District}` in the city's text is the city district that stands for that Miami district, the one the missions' where-rules choose. | `world/plan.js` (with the other name pairs, data/miami.js) |

### 4.2 `districts`

| # | Field | Meaning |
|---|-------|---------|
| 4.2.1 | `name` | The real neighbourhood's name. Unique. |
| 4.2.2 | `lat`, `lon` | Where the name stands. It must be on land, on the piece of land the district belongs to (a seed on the wrong side of a river names the wrong bank). |
| 4.2.3 | `more` | Optional `[[lat, lon], ...]`: more seed points for a long or oddly shaped district. |
| 4.2.4 | `kind` | One of the game's district kinds. It decides the buildings' look, the ground, traffic lights, what there is to do. Use: `towers` (glass towers, the centre), `midtown` (mixed offices and lofts), `blocks` (city blocks of flats), `old` (old low streets with shops), `villas` (houses with gardens), `deco` (beachfront hotels), `marina` (waterfront homes), `civic` (parks, stadiums, museums), `port`, `industry`, `foundry`. |
| 4.2.5 | `color` | The district's colour on the map screen. |
| 4.2.6 | `landmark` | A few words: what the district is known for. |
| 4.2.7 | `rise` | Optional: `high`, `mid`, `low`, `flat`, `house`. How tall the buildings without a height on the map are guessed. Default from `kind`. |
| 4.2.8 | `dense` | Optional `true`/`false`: side streets are city streets with pavements (not residential roads). Default from `kind`. |

| # | Limit | Value |
|---|-------|-------|
| 4.2.9 | Districts per city | At most about 60 (district ids are one byte and the list is shared with the game's own). 20 to 40 reads well. |
| 4.2.10 | Kinds a city lacks | Nothing to do: a rule that asks for a kind the city does not have (`beach`, `farm`, `airport` ...) is given the most similar kind it has (`KIND_LIKE` in `world/plan.js`). Having a few different kinds makes jobs and activities more varied. |

### 4.3 `belt`

The real area is a rectangle; the world goes on for `depth` metres round it.

| # | Field | Meaning |
|---|-------|---------|
| 4.3.1 | `depth` | Metres of belt on every side. 1500 to 2000. |
| 4.3.2 | `n`, `e`, `s`, `w` | The district the belt is on that side: `{ name, kind, color }`. The game lays its own streets there (`suburb`, `blocks`, `farm`, `woods`, `forest`, `village` ...), joined to the real streets that reach the area's edge, so roads continue and loop back. Leave a side out when that edge is all water. |
| 4.3.3 | `rim` | What ends the belt and what is seen beyond it: `hills`, `mountains`, `desert`, `forest`, `plain`, `sea`. The outer part of the belt rises into it and roads stop there; beyond the world's edge an apron of land carries on for `reach` metres (default 9000) and rises into the backdrop (mountains: up to about 950 m, 8 km out). One side can have its own: `n: { name, kind, color, rim: 'mountains' }` (the San Gabriel Mountains north of Los Angeles). |
| 4.3.4 | Water at the edge | Automatic: where the area's edge is water (a river, the sea), the water goes on to the world's edge. Never a sea that is not there: an inland edge is always land. |

### 4.4 `biome`

| # | Field | Values | Effect |
|---|-------|--------|--------|
| 4.4.1 | `trees` | `tropical` (as Miami), `temperate` (no palms), `desert`, `dry` | Every tree the rules plant is swapped by this table (`world/cities/biome.js`). |
| 4.4.2 | `treeMap` | optional `{ PALM: 'BROAD', ... }` | The city's own table instead. Tree names: BROAD, PINE, PALM, CYPRESS, CACTUS, MANGROVE, BALDCYPRESS, SABAL, LIVEOAK. |
| 4.4.3 | `ground`, `beyond` | text | Recorded for the report; the ground's colours follow the district kinds and the backdrop follows `belt.rim` (4.3.3). |

### 4.5 `weather`

| # | Field | Meaning |
|---|-------|---------|
| 4.5.1 | `climate` | `tropical`, `temperate`, `desert`, `humid`. |
| 4.5.2 | `tmeanYear`, `tswing` | Mean temperature of the year and how far summer and winter are from it, in degrees C. |
| 4.5.3 | `snow`, `hurricanes` | `true`/`false`. No hurricanes in Las Vegas; snow possible in New York. |

The year's temperatures follow `tmeanYear` and `tswing`, the air's dampness follows `climate`, and `hurricanes: false` stops the game's own hurricanes whatever the player's setting. Snow falls by the simulation's own rule when it is cold and wet enough, so a city with a cold winter gets it; `snow` is recorded for the report.

### 4.6 `landmarks`

| # | Part | Where | Meaning |
|---|------|-------|---------|
| 4.6.1 | The hook | `landmarks: [{ id, name, lat, lon, build, yaw }]` in the city's module | `build` names a builder; `id` is how the game finds it later (`content.landmarks[id]`). |
| 4.6.2 | The builder | `export default { landmarks: { <build>(ctx) { ... } } }` in `web/src/world/cities/<id>/index.js` | Called once while the static content is made. `ctx = { G, x, z, y, yaw, def }`: `G` is the world's set of primitives (`G.box`, `G.plain`, `G.cyl`, `G.gable`, `G.tree`, `G.prop`, `G.ground`, `G.sign`, `G.mark`: see how `world/lots.js` and `world/districts/*.js` use them), `x, z, y` the place in the game. |
| 4.6.3 | Rules | - | Build with the shared primitives so it is drawn in the same instanced batches (no new materials or shaders: the 16-texture limit of Windows stays safe). A builder that throws is skipped with a warning; the city still loads. Real landmarks are fine; nothing from another game. |

### 4.6a More landmark options, and the city's own hooks (from the city rounds)

| # | Field or hook | Where | Meaning |
|---|---------------|-------|---------|
| 4.6a.1 | `clear: true` or `clear: <metres>` on a landmark hook | city module | The map's own buildings there are left out: by the converter (the building the hook stands in, or every building whose middle is within that distance) and again when chunks are built. Convert again after changing it. |
| 4.6a.2 | `flat: <radius>`, `flatEdge`, `dig` on a landmark hook | city module | The ground is made level within the radius (sloping back over `flatEdge` metres, default 60); `dig` sinks a basin that deep inside it (a lake's bed). |
| 4.6a.3 | Landmark ids | - | A city's landmarks are stored as `content.cityLandmarks[id]`, and as `content.landmarks['city_' + id]` for rules that ask for a landmark. They never collide with Miami's own names (tower, clock, wheel ...). |
| 4.6a.4 | `style(kind, dkind, dname, h, area, r, FAC)` | `web/src/world/cities/<id>/index.js` | The facade of a building of the map; return `undefined` for the shared rule. |
| 4.6a.5 | `chunk({ G, M, ch, offRoad, hsh })` | same | Called after each chunk of the map is built: the city's own trees, roof furniture, street furniture. |
| 4.6a.5a | `noTree(plan, x, z, y, s)` | `web/src/world/cities/<id>/index.js` | (round 23) Asked of every tree the shared rules plant in the city (`world/lots.js` tree()); `true` leaves it out. New York's keeps trees out from under decks and away from a deck's edge at its height. |
| 4.6a.5b | Building-kit pieces of the city's own | `world/kit/names.js` `addPiece(name)` and `KIT_EXTRA`, `world/kit/rules.js` `KIT_CITY.after` | (round 23) A piece made in code (`KIT_EXTRA.set(name, [L0, L1])`, each `{ n, pos, nrm, col, mat }` as `pieces.js` reads a model), and a rule called for every building after the shared ones, `after(b, front, style, out, put, opts)`: `put` places a piece on a face and turns it with the building. Kit records the city pushes into `G.C.kit` from its `chunk()` hook stand on their own (`on: false`). One mesh, near the camera only, inside the kit's triangle budget. New York's street fabric (`newyork/fabric.js`) is the worked example. |
| 4.6a.6 | `web/src/world/cities/<id>/runtime.js` exporting `default { install(game) }` | listed in `web/src/world/cities/runtime.js` (one import line and one entry: the only shared file a city edits) | The city's own running pieces that need three.js or the game (meshes, moving parts, walk-in venues such as Las Vegas's casino floors). What `install` returns is added to the game's systems. `index.js` must stay loadable in node.js for the tests, so nothing there may import three.js. |

### 4.6b The city's people, lines, radio and colours (shapes as wired)

| # | Field | Shape | Read by |
|---|-------|-------|---------|
| 4.6b.1 | `people.where` | `{ <district kind>: <class of place> }` | `game/people.js` |
| 4.6b.2 | `people.places` | `{ <class>: { <job>: weight } }` (jobs: office, street, student, tourist, shop, nightlife, chef, pensioner, jogger, builder, mechanic, biker, farmer) | `game/humanroster.js` pickLook |
| 4.6b.3 | `people.dress` | `[{ jobs: [...], where: [...], p: 0..1, shirt: [hex ...], pants: [hex ...] }]` | pickLook, at spawn only |
| 4.6b.4 | `CITY_PEOPLE.vary` (exported by `game/humanroster.js`) | a function `(look, entry, role, where, rnd)` a city's own code may set; runs after `dress` | pickLook |
| 4.6b.5 | `lines` | `{ 'ped.greet': [...], 'ped.weather': [...], 'ped.bumped', 'ped.speeding', 'driver.honk', 'driver.cutoff', 'driver.crash', 'taxi.chat', 'shop.thanks' ... }`; an entry is a string or `{ t, p, d, w, h }` (kind of person, of district, weather, part of the day) | `game/dialogue.js`, added to the table |
| 4.6b.6 | `radio` | `{ <station id or name>: [lines], all: [lines] }` | `audio/radio.js`. Miami's own "Live from Miami" lines are said in Miami only. |
| 4.6b.7 | `colors.sign` | hex string | street-name signs |
| 4.6b.8 | `colors.taxis` | `[hex, ...]`: the colours taxis are painted (repeat one to make it commoner) | `vehicles/carinst.js` |
| 4.6b.9 | `colors.police` | `[body, stripe, stripe2]` (three entries are needed for it to take effect) | `vehicles/carbody.js`, `carfit.js` |
| 4.6b.10 | `weather` switches | `tornado`, `flood`, `snow` (no blizzards when false), `wildfire`, `hurricanes`: `false` rules that kind out; `rain: 0..1` sets how damp the air is (0 a desert, 1 wet) in place of `climate` | `game/disasters`, `world/weather/sim.js`. `hotWind`, `dust`, `cloudburst`, `quake` are read since round 22 (4.6b.10a). |
| 4.6b.10a | `weather` events (round 22) | `dust: true` (dust storms), `cloudburst: true` (cloudbursts with a flash flood in the lowest street near the player), `hotWind: true` (a hot dry gale that lights a hill fire where `wildfire` is not `false`), `snow: true` (winter snowstorms), `tornado: true` (a tornado watch some hours before a tornado), `quake: true` (earthquakes likelier; `false` rules them out). Each comes by itself only in its season and weather, and is forecast two to five game hours ahead | `game/disasters/disasters.js` `natural()`, `game/disasters/events.js` |
| 4.6b.10b | `weather.seasons` (round 22) | optional `{ leaf: 0..1, snow: <cm lying in deep winter>, light: true/false }` in place of what the `climate` gives (temperate: leaf 1, snow 9; humid: leaf 1, snow 4.5; dry and desert: light only; tropical: nothing) | `world/season.js` |
| 4.6b.10c | `night` (round 22) | `{ glows: [{ at: <landmark id>, off: [right, up, front], w, h, color, k, mode: 'halo' / 'wash' / 'beam', until: <hour> }], screens: [{ at, off, reach, colors: [...], pace }], windows: { tall: [evening, late, small hours], low: [...], nightlife } }`: lit landmarks seen from far, coloured changing light on the street, the share of lit windows. A light of the world may also carry `screen: { col, w, h, rot, off }` (a board that glows and lights the street in front of it) | `render/citynight.js` |
| 4.6b.11 | `biome.groundColors`, `biome.grounds`, `biome.scree`, `biome.beach` (round 23: metres over the water the shore's sand reaches, default 3.6) | `{ <district kind or ground type>: [r, g, b] }`; `[from, to]` metres where high ground turns to rock | `world/terrain.js`, `world/pbr/terrain.js` |
| 4.6b.12 | `belt.<side>.depth`, `belt.<side>.parts`, `belt.roll` | a side's own depth; several named districts on a side, each `{ name, kind, color, landmark, at: [along, out], county, countyName }`; how much the belt's land rolls | `world/plan.js`, `world/miami/region.js` |
| 4.6b.12a | `belt.w.coast` (round 23) | `{ out, from, to, beach, top, keep }`: a coast the map does not reach, on the belt's west side: the land ends `out` metres beyond the map's edge in a sandy beach `beach` metres deep rising to `top` m, the sea beyond to the world's edge, along the side from `from` to `to` (0 the map's north edge, 1 its south edge), bending out to sea past both ends; `keep` metres of shore are left to the city's own builder (no belt street or lot). The region gives `coastE(x, z)`, `coastLine(z)` and `coastSpan`. Los Angeles is the worked example. | `world/miami/region.js` applyCity |
| 4.6b.12b | A landmark builder that returns `{ x, z }` (round 23) | The landmark is recorded there (`content.cityLandmarks[id]`) instead of at the hook's point: for a place laid by rule away from its hook (Las Vegas's Fremont Street) | `world/lots.js` |
| 4.6b.12c | `content.citySights` (round 23) | `[{ key, x, z, name, text }]` pushed by a city's builders: collectable sights that are not landmark hooks (a pier's end, a big wheel, a canopy) | `game/citygames/sights.js` |
| 4.6b.12d | A street-life site with `offStreet: true` (round 23) | A city's own site for a scene of street life on a pedestrian place with no pavement (Fremont Street): whoever leaves its scene stays standing and goes when the player is far | `game/streetlife.js` |
| 4.6b.13 | `heights` | `'above-water'` (heights above the local water, for an inland city: lakes and rivers lie at level 0, hills keep their rise), `{ base: 'min' or metres }`, or `false` | converter |

No real person's name or likeness anywhere in people, lines or cast.

### 4.7 `cast`

Four people, the same shape as `CAST` in `web/src/game/roster.js`: `{ id, name, short, story, face, look: {...}, own: { name }, skills: { driving, shooting, stealth, strength }, money, car: { kind, paint, ... }, kit: [[gunId, boxes], ...], home: <number>, haunt: 'taxi' | 'chop' | 'gunshop' | 'hardware', doing }`.

| # | Rule |
|---|------|
| 4.7.1 | Homes and haunts are by rule (`home` is an index into the homes the game finds; `haunt` a kind of place). Never a coordinate. |
| 4.7.2 | Ids must be unique across all cities and must not be `mara`, `dez`, `lena` or `tomas` (Miami's). Prefix them with the city: `ny_...`. |
| 4.7.3 | Original characters only. |
| 4.7.4 | The Miami story ("Last Light") stays in Miami. A city offers the sandbox, heists, side jobs and activities with its four. |

| # | How the game uses it |
|---|------|
| 4.7.5 | The order matters: 1 the driver, 2 the strong one, 3 the shot, 4 the quiet hand. The first and third are women, the second and fourth men (each takes the voice and the place of the Miami character in that position; inside the game the id stays that character's, the city's own id is kept as `cityId`). |
| 4.7.5a | `person` on a cast entry makes the character a person of their own: `{ height, body: { age 0..1, muscle, weight, race: [european, asian, african] }, tone: [r, g, b], hairStyle ('short', 'long', 'ponytail', 'bob', 'fringe', 'bald'), hairColor, browColor, brow, beard ('none', 'moustache', 'shortbeard'), stubble, scar, tattoo, voice (pitch, 1 = the place's own), wear: { top, legs, shoes, hat, glasses } }` (clothing ids of `game/styledata.js`). `game/citycast.js` applies it before any figure is made. A cast entry without `person` is left alone, so a city that makes its four over in its own folder keeps working. New York's four are the worked example. |
| 4.7.5b | A new game's first car is `cast[0].car`. |
| 4.7.6 | In every written line (jobs, heists, phone) the Miami names are replaced by the city's: the city, its police, its first water, the state, each of the four by position, and every Miami district by the city district that stands for it. |

## 5.0 Business rules (what the shared code guarantees)

| # | Rule |
|---|------|
| 5.1 | The choice of city is made before any game code runs: `?city=<id>` in the address, else what was chosen last (`localStorage` `sbs.city`), else Miami. A city whose data is not in the file, or an unknown id, falls back to Miami. |
| 5.2 | Light and Mini editions are Miami only. The cities are in Full, HD and the tests' lite build. |
| 5.3 | Saves: Miami's keys are unchanged (`sbs.save.v1`, `.slot1` ...). A city's are `sbs.save.v1.<id>` and `sbs.save.v1.<id>.slot1` ... Settings are shared. |
| 5.4 | District ids: the game's own districts keep ids 0 to 43 (they are marked `off` in a city and each points at the city district most like it), the city's districts start at 44 in the order of its module, the belt's follow. |
| 5.5 | In a city, `plan.miami` is the city's region and `d.miami`, `e.miami`, `n.miami` mean "built from the map data". New code should import the neutral names from `web/src/world/region.js` (`REGION`, `toGame`, `toLatLon`, `inRegion`, `REGION_DISTRICTS`, `CITY`, `CITYMAP`, `CITY_DEF`). |
| 5.6 | Code that only makes sense on the Miami land is gated with `CITYMAP` (from `core/city.js`), the way the Mini edition is gated with `MINI`. Nothing is deleted. |
| 5.6a | The Miami story ("Last Light" and the chapters after it) is not offered in a city. A city has one act with every side job and every heist; a job that waited for a story mission waits for nothing. |
| 5.6b | Hospitals, police stations, garages, motorcycle and gun shops are the map's real ones where it names them (spread out, each at the kerb of its nearest street), the rest are put by the game's rules and named after their district. Banks and shops to rob keep their real names where the map has them. |
| 5.7 | Anything placed in a city is placed by rule (a kind of district, a kind of place, the nearest street), never by a coordinate written in code. Real places come from lat/lon through `toGame`. |

## 6.0 Testing a city

Build first: `node web/build.mjs --lite`. One browser test at a time. Never `pkill`; use `timeout`.

| # | Test | Command (`NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=<id> timeout 2400 node ...`) | Passes when |
|---|------|------|-------------|
| 6.1 | Boot | `web/test/city_boot.mjs` | Title screen in the city, a new game starts on the ground, no page error. Picture `boot.jpg`. |
| 6.2 | Tour | `web/test/city_tour.mjs` | A 3 km drive: ground under the car all the way, no holes, buildings, traffic and people seen. Frame times printed. Pictures `tour_<n>.jpg`. |
| 6.3 | Travel | `web/test/city_travel.mjs` | Miami to the city and back, both saved games intact. |
| 6.4 | Places | `web/test/city_places.mjs` | Hospital, police, gun shop, garage, bank, store and a safehouse found and reachable. |
| 6.5 | Plan | `node web/test/cities.test.mjs [--city <id>]` (node only, a few seconds: run it after every change of the city's module) | The plan of each ready city: land, roads connected, districts named, a flight point, places of each kind. |
| 6.6 | Windows shader limit | `NH_HTML=... NH_CITY=<id> node web/test/gl_limits.mjs` | No shader reads more than 16 textures. |
| 6.6a | Pictures | `web/test/city_shots.mjs` | No pass or fail: the centre from the air, the longest bridge, the belt, the rim on each side, the water, the tallest building. Look at them. |
| 6.6b | Freeways (node) | `node web/test/freeways.test.mjs [--city <id>]` | Roads that cross without a junction are on two levels; a carriageway meets streets only through ramps; every ramp joins and no freeway piece is a dead end; decks, cuttings and tunnels are where their roads are. |
| 6.6c | Freeway drive | `web/test/freeway_drive.mjs` | The main freeway end to end in both directions and the street under it: ground under the car, the right road at each height, traffic on both. Pictures in `web/test/shots/r22/freeways/`. |
| 6.6d | Freeway pictures | `web/test/freeway_shots.mjs` | No pass or fail: the busiest interchange, a deck, a cutting, a tunnel. Look at them. |
| 6.7 | Miami is unchanged | `node web/test/miami.mjs --node 1`, `web/test/boot.mjs` | As on main. |

## 7.0 Assumptions

| # | Assumption |
|---|------------|
| 7.1 | A city round does not need to change shared code. If it does, 2.3 applies. |
| 7.2 | The OpenStreetMap API is reachable from the round's machine; if not, the cached tiles of another machine can be copied into `web/tools/city/cache/<id>/`. |
| 7.3 | The city rounds start from the foundation branch `sbs-r21-cities-core` (or from main once it is merged there). |

## 8.0 Constraints

| # | Constraint |
|---|------------|
| 8.1 | The Full file may grow by about 3 MB per city. |
| 8.2 | World build time and memory of a city: no worse than Miami's by more than about 30 %. |
| 8.3 | No per-frame allocations. No new shader that reads more than 16 textures. |
| 8.4 | Original content only; real place names and real brands as the map has them are fine. |
| 8.5 | No AI assistant or model name in commits, code comments or reports. |
| 8.6a | One name to an `export const` line. The bundler reads only the first name of `export const A = 1, B = 2;` (B is then undefined in the game, though node.js runs it fine). Found in round 23. |
| 8.6 | Never import the same name twice in one file. The game's bundler puts every module in one scope: a doubled import stops the game at start ("Identifier has already been declared"). `export ... from` is not understood either: import, then export. |
| 8.7 | `web/test/shots/` is ignored by git. Pictures that should be in the repository need `git add -f`. |

## 9.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 9.1 | `?city=` names a city that is unknown, not ready or not in the file | The page plays Miami. |
| 9.2 | The city's data cannot be unpacked | The start-up error screen says the city's map data is not in the file. |
| 9.3 | A district seed stands in the water or off the map | The converter prints "district seeds not on land (left out)". Move the seed. |
| 9.4 | A landmark builder throws | A warning in the console; the landmark is left out; the city loads. |
| 9.5 | A fetch is refused or times out | The fetcher retries with longer pauses, then stops with the tile's address; run it again later (cached tiles are kept). |
| 9.6 | A flight is asked for to a city that is not ready | Shown as "coming"; nothing happens. |
| 9.7 | Saving fails before a flight (storage full or blocked) | The flight still goes; the city left keeps its last good save. |

## 10.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 10.1 | Expressways as elevated roads: done in round 22 (section 3.5). Open: where the map leaves too little road between a junction and a crossing for a road to climb a level, the two roads come closer than 4.5 m (a few places a city, listed by `freeways.test.mjs`). | (Needs Discussion) |
| 10.1a | A freeway's carriageway has two lanes whatever the map says; sign gantries carry no text. | (Needs Discussion) |
| 10.2 | Rivers mapped as open riverbanks (3.2.3). | (Needs Discussion) |
| 10.3 | A short story per city. Out of scope of round 21. | (Needs Discussion) |
| 10.4 | Airports: done in round 23 (3.6) for an airport brought near into the belt. An airport inside the area itself (the map's own buildings and streets inside its fence) is not handled yet: the converter would have to leave them out. | (Needs Discussion) |
| 10.5 | A creek's water is drawn at its own level and is not swum or sailed in; only a river is the game's water. | (Needs Discussion) |
