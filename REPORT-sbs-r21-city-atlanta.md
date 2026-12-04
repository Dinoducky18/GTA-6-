# REPORT: Round 21, city: Atlanta (branch `sbs-r21-city-atlanta`)

Written for the owner in plain language. Tables first. Items that need a decision are marked `(Needs Discussion)`.

## 1.0 Purpose

| # | Item | What it means |
|---|------|---------------|
| 1.1 | Add Atlanta as a city of its own | A world of its own beside Miami and New York: picked on the title screen ("City") or reached by a flight. It has its own map, landmarks, look, people and four playable characters. |
| 1.2 | Two parts, as asked | (a) The real city at 1:1 from OpenStreetMap, Downtown to Buckhead. (b) Cobb County, Cherokee County with Woodstock, and Gwinnett County as the city's northern outer belt, brought near. |
| 1.3 | Nothing else changes | Miami and New York play exactly as before. Miami's map file is byte-identical. |

## 2.0 Scope

### 2.1 Files this round owns (created or filled in)

| # | File | What it is |
|---|------|------------|
| 2.1.1 | `web/src/data/cities/atlanta.js` | The description of Atlanta: area, 39 districts, the belt with the three counties, landmarks, biome, weather, colours, flight points, the four characters, the people of the street, their lines, the radio hosts' lines. Plain data. |
| 2.1.2 | `web/models/cities/atlanta.bin.gz` | The map data made by the shared converter (0.81 MB). |
| 2.1.3 | `web/src/world/cities/atlanta/index.js` | The city's hooks: building styles, tree canopy. |
| 2.1.4 | `web/src/world/cities/atlanta/landmarks.js` | The builders of the 15 places in the real city. |
| 2.1.5 | `web/src/world/cities/atlanta/counties.js` | The builders of the county places (Marietta Square, the ballpark, Woodstock's depot and rail line, Lake Allatoona, the Gwinnett mall sign and water tower, county-line signs). |
| 2.1.6 | `web/src/world/cities/atlanta/kit.js` | Small tools the builders share (round towers, domes, lettering, lamps, water). |
| 2.1.7 | `web/test/atlanta_shots.mjs` | A new test file of this city only: takes the pictures of section 13.0. |
| 2.1.8 | `web/test/shots/r21/atlanta/` | The pictures. |
| 2.1.9 | `REPORT-sbs-r21-city-atlanta.md` | This report. |

### 2.2 Shared files changed (contract 2.3: small, general, optional, default unchanged)

Every change below is a new optional field or hook. With the field absent (Miami, or a city that does not set it) the code runs exactly as before. They were written in this round because the foundation did not have them yet; the foundation session has since taken them into its own branch under the same names and they are now part of the contract (`docs/ADDING-A-CITY.md` 4.6a and 4.6b), so after the last merge this branch differs from the foundation only in Atlanta's own files. They are listed here so the merge can be checked.

| # | File | Change (lines added / removed) | New optional field or hook | Why Atlanta needs it |
|---|------|------|------|------|
| 2.2.1 | `web/src/world/plan.js` | +21 / -5 | `belt.<side>.depth` (a side's own depth) and `belt.<side>.parts: [{ name, kind, color, landmark, at: [along, out], county }]` (several named districts on one side; a spot takes the nearest). Exports `BELT_PARTS`. | The three counties are a deep north side with ten named districts; the other sides are a shallow wooded belt. The foundation had one district and one depth per side. |
| 2.2.2 | `web/src/world/miami/region.js` | +33 / -6 | Reads the above; `belt.roll` (how much the belt's land rolls); landmarks with `flat: <radius>` (the ground is made level there), `flatEdge`, `dig` (a lake's bed). | Rolling hills in the belt. Atlanta's real ground slopes: a stadium 240 m wide would stand half buried, and a lake needs a level bed. |
| 2.2.3 | `web/src/world/miami/build.js` | +25 / -3 | City hooks `style(...)` (what a building of the map looks like) and `chunk(...)` (the city's own trees per piece of map); landmarks with `clear: <metres>` (the map's own buildings there are left out). | Brick warehouses and bungalows instead of Miami's stucco; the tree canopy; a landmark must not stand inside the plain box the map gives for the same building. |
| 2.2.4 | `web/tools/city/convert.mjs` | +5 / 0 | `heights: { base: 'min' }` (heights are taken above the area's lowest ground) and `inlandWater: false` (ponds and reservoirs are not cut down to sea level). | Atlanta stands 235 to 328 m above the sea. Without this the land would be 300 m up and every pond a 250 m pit. New York's output is unchanged (it sets neither field). |
| 2.2.5 | `web/src/world/terrain.js` | +4 / 0 | `biome.groundColors`, `biome.grounds` (ground colours by kind of district and by kind of made ground). | Red clay where the ground is bare. |
| 2.2.6 | `web/src/game/dialogue.js` | +3 / 0 | `lines: { 'ped.greet': [...], ... }` appended to the game's line table. | The city's own street lines. There was no hook. |
| 2.2.7 | `web/src/audio/radio.js` | +7 / 0 | `radio: { <station>: [...], all: [...] }` appended to each host's lines. | Lines about Atlanta for each radio host. There was no hook. |
| 2.2.8 | `web/src/game/humanroster.js`, `web/src/game/people.js` | +24 / -3 | `people: { where, places, dress }`: the class of place of each kind of district, who walks there, what they wear. | The city's own mix of people and clothes by district. There was no hook. |
| 2.2.10 | (none: the foundation's `game/citycast.js`) | 0 | `cast[].person` (skin, age, build, hair, voice, starting clothes) | This round found that a city's four were drawn with the Miami four's faces, builds and clothes and wrote a make-over; the foundation published its own at the same time and Atlanta now uses the foundation's. |
| 2.2.9 | `web/src/vehicles/carinst.js`, `carbody.js`, `carfit.js` | +15 / -1 | `colors.taxis: [...]` (taxi paints, used in turn) and a third colour in `colors.police` (body + two side stripes). | Taxis white or yellow; police cars white with a blue and a red stripe. The foundation recorded the colours but did not apply them. New York (two police colours, no `taxis`) keeps the game's liveries. |

### 2.3 Not in scope

| # | Item | Note |
|---|------|------|
| 2.3.1 | A story for Atlanta | The foundation's rule: the Miami story stays in Miami; a city offers the sandbox, heists, side jobs and activities. |
| 2.3.2 | The other cities | Not touched. |
| 2.3.3 | Light and Mini editions | Miami only, by the foundation's rule. |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | "As detailed as Miami" means: the same converter and the same shared rules, with the city's own landmarks, look and people on top. |
| 3.2 | The three counties are generated places carrying real names (section 7.3), as the brief asked. They are **not surveyed maps**: their streets, houses, shops and hills are made by the game's own suburban, small-town and woodland rules. Only the names (Cobb County, Marietta, Cumberland, Cherokee County, Woodstock, Lake Allatoona, Gwinnett County, Duluth, Norcross, Lawrenceville and the freeway numbers on the signs) are real. |
| 3.3 | Real names on signs are fine, as in Miami. The stadium is signed "Atlanta Stadium" (no sponsor's name); the wheel "The Big Wheel". Team names on signs and shirts are made up. |
| 3.4 | The tests run on a software renderer; frame rates in the pictures (2 to 10 a second) say nothing about a real graphics card. |

## 4.0 Constraints

| # | Constraint | Result |
|---|------------|--------|
| 4.1 | Miami and New York unchanged | Miami's map file byte-identical; New York's map file untouched; both pass their tests (10.0). |
| 4.2 | No shader reads more than 16 textures (Windows) | No new material or shader was added: every landmark is made of the game's shared building blocks. 159 shaders compiled in Atlanta on the Full build, the largest reads 13 textures (10.0, item 10.6). |
| 4.3 | World build time and memory no worse than Miami's by more than about 20 % | Build time +8 %, script memory -17 % (9.2). |
| 4.4 | Full file: about 1.5 MB for map data, about 2 MB for the rest | Map data +1.14 MB in the file, everything else +0.08 MB (9.1). |
| 4.5 | Original content only | Every model is built in code from boxes, drums and gables. No model, texture or logo is copied. |
| 4.6 | Fetch politely | One request at a time, 2.5 s pause, generic client name, tiles cached locally and never committed. |

## 5.0 Business Rules

| # | Rule |
|---|------|
| 5.1 | Scale: 1 game metre = 1 real metre inside the real area. The counties are not to scale (3.2). |
| 5.2 | Ground level: the lowest real ground of the area (Peachtree Creek, 235 m above the sea) is the game's zero. The hills stand above it at their true height (up to 93 m). |
| 5.3 | Every landmark stands at its real latitude and longitude; the map's own building at that spot is left out and the ground under it is made level. |
| 5.4 | County places are put by rule, never by a coordinate: the rules choose the lot (the green in the middle of the village, the stadium of the ballpark district, the mall of the suburb), the builders add to it. Only the lake has a fixed spot (the largest road-free place of its district). |
| 5.5 | Districts take one of the game's existing kinds, so every rule-placed system (traffic, shops, jobs, heists, properties) treats the place like the kind it is (7.2). |
| 5.6 | The four characters' homes and haunts are by rule (an index into the homes the game finds; a kind of place). |
| 5.7 | Flights: the real airport lies about 12 km south of the area, off the map. Atlanta has a **flight point by rule**, "Airport Connector (to Atlanta International)", on the freeway at the area's south edge, and a helistop Downtown. A strip of map 12 km long to reach a real runway was not built: it would be 1 km wide and 12 km long of mostly freeway, and the foundation does not build runways by rule yet. |
| 5.8 | Weather: `humid` climate with damp air (`rain: 0.64`), mean 17 C, summer and winter 10 C either side. Switches: hurricanes off, wildfires off, blizzards off (`snow: false`), tornadoes and floods on. Thunderstorms come from the game's own weather simulation, which makes more of them in damp air; a tornado needs a thunderstorm. Snow or ice falls only when it is cold and wet enough, which is rare here. |
| 5.9 | Police are named "Atlanta Police Department" on the map, the radio and the stations. |

## 6.0 Error Handling

| # | Situation | What happens |
|---|-----------|--------------|
| 6.1 | A landmark builder fails | A warning in the console; that landmark is left out; the city still loads (the foundation's rule). |
| 6.2 | The rules gave no lot for a county place (no stadium, no green, no mall) | The builder falls back to the district's middle; the mall sign looks for the mall in any of Gwinnett's three districts. |
| 6.3 | No room for Woodstock's rail line (fewer than four free lots in the row) | The builder stops with a clear message; the town is built without the line. |
| 6.4 | A coastal one-off place of the Miami rules (a lighthouse, a boat house) lands in a county suburb | It is turned into a park. |
| 6.5 | The map has no water in the area | The city's `waters` list is empty; lakes are drawn by the city's own builders (7.4). |
| 6.6 | A city without the new optional fields | Every shared change of 2.2 does nothing. |

## 7.0 What was built

### 7.1 Area

| # | Part | Size | How |
|---|------|------|-----|
| 7.1.1 | The real city | 6.8 km x 13.3 km = 90 square km. Longitude -84.418 to -84.345, latitude 33.730 to 33.850. | OpenStreetMap at 1:1: 19,287 road pieces, 44,217 buildings (48,377 boxes), 3,314 named places, 1,653 mapped trees, real ground heights. |
| 7.1.2 | The counties (north belt) | 4.2 km deep x 9.0 km wide = about 38 square km | Generated (3.2), ten named districts. |
| 7.1.3 | The wooded belt (east, south, west) | 1.1 km deep, about 40 square km | Generated woodland with a few rural and dirt roads that carry on from the city's streets and loop back; it ends in hills. |
| 7.1.4 | The whole world | 9.7 km x 19.5 km; 190 square km of land (90 real city, 38 counties, the rest wooded belt and rim) | Miami's world is larger (its height map is 80 MB, Atlanta's 45 MB). |

`(Needs Discussion)` The brief asked for about 60 square km of real city and about 100 in all. The real area is 90 square km: every neighbourhood the owner named must be in, Grant Park to Buckhead is 13 km north to south, and the map is a rectangle, so the only way to 60 would be a strip 4.6 km wide that loses the rail yards, the Westside warehouses, Little Five Points and Virginia-Highland. With the counties (38) and the thin wooded belt that ends the world on the other three sides, the land is 190 square km in all. Build time and memory stay inside the owner's budget (9.2). If the owner wants it smaller, the east and west edges can each come in by about 700 m in one line (to about 70 square km) at the cost of those neighbourhoods.

### 7.2 Districts of the real city (39)

| Kind (what the rules build and do there) | Districts |
|---|---|
| `towers` (glass towers, the centre) | Downtown, Midtown, Buckhead |
| `midtown` (offices, lofts, nightlife) | Old Fourth Ward, Atlantic Station, Lindbergh, Buckhead Village |
| `old` (old brick streets with shops and bars) | South Downtown, Sweet Auburn, Cabbagetown, Little Five Points, Poncey-Highland |
| `foundry` (brick warehouses, lofts by the rail lines) | Castleberry Hill, West Midtown |
| `industry` (rail yards, sheds) | Howell Yards, Armour Yard |
| `civic` (parks, campuses, stadiums) | Centennial Park, Piedmont Park, Georgia Tech, University Center |
| `blocks` (city blocks, small houses) | Vine City, Mechanicsville, Summerhill, Home Park, Piedmont Heights |
| `villas` (houses with gardens, bungalows) | Grant Park, Ormewood Park, Reynoldstown, Inman Park, Virginia-Highland, Ansley Park, Morningside, Brookwood, Collier Hills, Peachtree Hills, Peachtree Battle, Garden Hills, Peachtree Park, Tuxedo Park |

All ten places the owner listed are in: Downtown, Midtown, Buckhead, Georgia Tech, Atlantic Station, Centennial Park, Old Fourth Ward, Inman Park, Piedmont Park, Grant Park.

### 7.3 The counties (generated, real names)

| # | County | District (kind) | What the rules build | What this round adds |
|---|--------|-----------------|----------------------|----------------------|
| 7.3.1 | Cobb | Cumberland (`civic`) | Avenues and a stadium | The stadium named "The Ballpark at Cumberland", four light masts, name boards, "COBB COUNTY" and "I-75 NORTH" signs |
| 7.3.2 | Cobb | Marietta (`village`) | A village with a green, a church, a school, a fire station | Marietta Square: a bandstand and a fountain on the green, the courthouse with its columns and clock tower on one side, "The Strand" theatre front on the other |
| 7.3.3 | Cobb | Kennesaw Woods, Sope Creek Woods (`woods`) | Wooded hills, dirt roads, a sawmill, campsites | - |
| 7.3.4 | Cherokee | Woodstock (`town`) | A small town: main street, diner, store, motel, church, school | A rail line across the town with crossbucks at every street, the old depot with its platform, a freight train standing on the line |
| 7.3.5 | Cherokee | Lake Allatoona (`forest`) | Forest, a ranger station, campsites | The lake (about 300 m across) in a level hollow among pines, a dock, a boat ramp, a bait shop, a boat |
| 7.3.6 | Gwinnett | Duluth (`suburb`) | Wide suburbs, schools, parks, a big mall, a police station | The mall's pylon sign "Gwinnett Place", the county water tower, "GWINNETT COUNTY" signs |
| 7.3.7 | Gwinnett | Norcross, Lawrenceville (`suburb`) | Suburbs, strip centres, an office park, fire stations | "I-85 NORTH" sign |
| 7.3.8 | Gwinnett | Chattahoochee Woods (`woods`) | Wooded hills between Cobb and Gwinnett | - |

How they are reached: the map's freeways are kept (I-75/I-85 the Downtown Connector, I-20, GA 400, the Buford-Spring Connector). Where a freeway or street reaches the area's edge it carries on as a road of the belt. `(Needs Discussion)` The real I-75 and I-85 leave the real area on its west and east sides, not the north, so the drive to Cobb or Gwinnett goes a short way through the wooded belt first; green signs name the freeway and the county. I-575 exists only as a sign: it is a road of the belt.

### 7.4 Landmarks in the real city (15)

Each is an original model in code, at its real position, with collision, lamps or beacons, and lit windows at night.

| # | Landmark | What is modelled | Picture |
|---|----------|------------------|---------|
| 7.4.1 | Bank of America Plaza | 312 m: stepped-corner shaft, open gilded pyramid, spire, beacon | `plaza.jpg`, `plaza_night.jpg` |
| 7.4.2 | Westin Peachtree Plaza | 220 m round glass tower (12 sides), lift tube, revolving restaurant, crown | `westin.jpg`, `westin_night.jpg` |
| 7.4.3 | Georgia State Capitol | Wings, portico of six columns with pediment, drum with a ring of columns, gold dome, lantern, statue | `capitol.jpg`, `capitol_night.jpg` |
| 7.4.4 | The stadium with the pinwheel roof ("Atlanta Stadium") | Eight-sided glass bowl, angled steel fins, eight overlapping roof petals round the opening, ring of screens | `stadium.jpg`, `stadium_night.jpg` |
| 7.4.5 | Centennial Olympic Park | Five interlocked stone rings with water and jets, six light towers, flags | `fountain.jpg` |
| 7.4.6 | The big wheel | The game's own turning wheel, 58 m, with a ticket hall | `wheel.jpg`, `wheel_night.jpg` |
| 7.4.7 | Fox Theatre | Cream walls with tan bands, onion domes, minarets, marquee, upright "FOX" sign | `fox.jpg`, `fox_night.jpg` |
| 7.4.8 | Georgia Aquarium | Glass ship's hull with a bow, blue roof, wave of white roofs | `aquarium.jpg` |
| 7.4.9 | Ponce City Market | The brick warehouse (190 m front, four wings), tower, roof sign in letters a floor tall, roof tanks | `pcm.jpg`, `pcm_night.jpg` |
| 7.4.10 | Piedmont Park and Lake Clara Meer | The lake in its hollow, gazebo, dock, lamps, oaks | `piedmont_lake.jpg` |
| 7.4.11 | The BeltLine Eastside Trail | 3.3 km of concrete path on the old rail line from Irwin Street to Piedmont Park, lamps, benches, painted walls, green signs | `beltline.jpg` |
| 7.4.12 | The Downtown Connector | The map's own freeway through the centre, with green sign gantries and names | `connector.jpg` |
| 7.4.13 | A MARTA rail station (King Memorial) | Viaduct on piers, two platforms under a canopy, a three-car train, station hall, stair tower | `marta.jpg`, `marta_night.jpg` |
| 7.4.14 | Historic Fourth Ward Park pond | A pond on the BeltLine | (in `beltline.jpg`) |
| 7.4.15 | Waterworks reservoir | The reservoir with its brick pump house | - |

### 7.5 The look of the place

| # | Subject | What was done |
|---|---------|---------------|
| 7.5.1 | Trees | No palms. Oaks, pines and broadleaf trees: on every piece of the map a tree stands in up to one free 14 m cell in two in the house districts, fewer in the centre; parks and woods are thick. |
| 7.5.2 | Ground | Red clay under the yards, the rail land, dirt roads and paths; deep green under the trees. |
| 7.5.3 | Buildings | Brick warehouses and lofts in the foundry and rail districts, weatherboard and brick bungalows in the house districts, brick storefronts on the old streets, glass and bronze towers along Peachtree Street. |
| 7.5.4 | Hills | Real ground heights: Downtown stands on its ridge about 85 m above Peachtree Creek. The belt rolls and ends in wooded hills. |
| 7.5.5 | Freeways | Wide highways on the ground that meet streets at junctions. `(Needs Discussion)` Real cuttings and overpasses need grade separation in the foundation (its open question 10.1). |

### 7.6 The four characters

| # | Name | Role | Age, look | Story | Car | Haunt |
|---|------|------|-----------|-------|-----|-------|
| 7.6.1 | Delphine "Dee" Whitlow | The driver | 31, wiry, deep brown skin, long braids, red tee, black jeans | Drove picture cars for the film sets south of town until a stunt went wrong on a closed stretch of the Connector and the studio needed someone to blame. | Gold muscle car | The taxi rank |
| 7.6.2 | Otis Greer | The strong one | 52, big, shaved head, grey beard, hi-vis ramp jacket | Twenty-two years throwing bags at the airport; the contract changed hands and his badge stopped opening the gate. | Dark green pickup | The breakers' yard |
| 7.6.3 | June Ashby | The shot | 38, compact, fair and freckled, copper ponytail, olive field shirt and cap | South Georgia farm girl, two tours as an Army marksman, now runs a smoked-peach barbecue truck on the BeltLine; the permit office keeps finding new fees. | Orange-red van | The gun shop |
| 7.6.4 | Xavier "Zay" Tolliver | The quiet hand | 24, slim, short curls, gold wire glasses, charcoal jumper, red canvas shoes | Makes beats in a Westside studio and wires the sound for half the clubs in Buckhead: he knows which doors have a sensor. | Purple hatchback | The hardware shop |

The character wheel, switching, daily routines and phone lines work as for Miami's four (pictures `characters_wheel.jpg`, `character_1.jpg` to `character_4.jpg`). None is Miami's or New York's; none is a real person.

### 7.7 The people of the street

| # | Subject | What was done |
|---|---------|---------------|
| 7.7.1 | Who walks where | Eight classes of place, each with its own shares: office workers and students in the towers' streets; bar-goers, students and shop staff on the old streets; runners and older people in the house districts; builders and mechanics by the yards; students, runners and visitors in the parks and campuses; families and commuters in the county suburbs; hikers and farm people in the woods. |
| 7.7.2 | What they wear | Six rules by job and place: dark suits and pale shirts in the financial streets; hi-vis orange and lime over work canvas by the yards; the shirts of four made-up local teams (Atlanta Firebirds, Peachtree Rails, Georgia Kudzu, Five Points United) on one person in five; college colours on students; bright running tops; light cotton and seersucker colours for the heat. |
| 7.7.3 | What they say | 68 original lines: greetings ("Hey, how y'all doing?"), the traffic ("This ain't the Connector!"), the weather ("It's not the heat, it's the humidity. It's also the heat."), the place (the BeltLine, the gold dome, every street being Peachtree), drivers, taxi chat, shop staff. Each is said only where and when it fits (kind of person, kind of district, weather, hour). |
| 7.7.4 | Radio | Three lines about Atlanta for each of the 12 radio hosts (36 lines). |
| 7.7.5 | Cars | Taxis white or yellow in turn; police cars white with a blue and a red side stripe (pictures `taxi.jpg`, `police_car.jpg`). |

No real person's name or likeness is used.

## 8.0 Notes for the foundation session

| # | Finding | Flag |
|---|---------|------|
| 8.1 | `web/src/world/region.js` could not be bundled (`export { ... } from`). Reported; fixed by the foundation in its last update. Atlanta imports from `world/miami/consts.js`, which works either way. | Closed |
| 8.2 | The map screen's footer says "Miami map data (c) OpenStreetMap contributors" in every city, and the land beyond the world's edge is drawn sea-blue on the map screen. | (Needs Discussion) |
| 8.3 | Miami's one-off coastal places (lighthouse, boat house) still fire in a city. | Worked round in 6.4 |
| 8.4 | The optional fields of 2.2 are free for the other cities to use. | - |

## 9.0 Sizes and timings

### 9.1 Sizes

| # | Item | Foundation (commit `61bd40f`) | With Atlanta | Growth |
|---|------|--------------------|--------------|--------|
| 9.1.1 | Full file (this machine has no downloaded asset pack, so both figures are without it) | 24,284,425 bytes | 25,507,239 bytes | +1.22 MB |
| 9.1.2 | of which map data (`atlanta.bin.gz`, 853,808 bytes, stored as text) | - | 1,138,411 bytes | +1.14 MB (limit about 1.5) |
| 9.1.3 | of which everything else (the city's data, builders and hooks: 84 KB of source) | - | about 84,000 bytes | +0.08 MB (limit about 2) |
| 9.1.4 | Light and Mini files | Miami only | no city data in them | none from this round |

### 9.2 Timings and memory (lite build, software renderer, same machine, measured one after the other)

| # | Measure | Miami | Atlanta | Difference |
|---|---------|-------|---------|------------|
| 9.2.1 | World build, total | 5.06 s | 5.46 s | +8 % |
| 9.2.2 | of which the plan | 2.58 s | 2.75 s | +7 % |
| 9.2.3 | Script memory in play | 561 MB | 468 MB | -17 % |
| 9.2.4 | Graphics memory | 227 MB | 212 MB | - |
| 9.2.5 | Height map | 80 MB | 45 MB | - |
| 9.2.6 | Junctions / roads | 35,911 / 41,764 | 27,910 / 31,342 | - |
| 9.2.7 | Fetch of the map | - | 104 tiles of the area (plus 13 more fetched while a wider area was tried, unused), about 6 minutes | - |
| 9.2.8 | Convert | - | 5.2 s | - |

## 10.0 Test results

All run on this round's last state (after the last merge of the foundation, commit `61bd40f`), one browser at a time, on a software renderer.

| # | Test | Command (short) | Result | Figures |
|---|------|-----------------|--------|---------|
| 10.1 | Plan of every ready city | `node web/test/cities.test.mjs` | Passed (New York and Atlanta) | Atlanta: plan in 3.4 s; 39 districts and 13 belt districts all with land and streets; one road network of 27,910 junctions and 31,342 roads; 137 streets carry on into the belt; 6 hospitals, 10 police stations, 10 gun shops, 13 garages, 12 taxi ranks |
| 10.2 | Boot in Atlanta | `NH_CITY=atlanta city_boot.mjs` | Passed | Title screen in 22.0 s, a new game starts on Peachtree Street, Downtown, no page error |
| 10.3 | Places in Atlanta | `NH_CITY=atlanta city_places.mjs` | Passed | Hospital, police, gun shop, garage, taxi rank, bank, store, safehouse and flight point all found on land at a street and reachable, with real names from the map (Hughes Spalding Hospital, Pep Boys, 7-Eleven, Georgia's Own ...) |
| 10.4 | Tour in Atlanta | `NH_CITY=atlanta city_tour.mjs` | Passed | 3,253 m driven Downtown to Midtown; the car never more than 0.81 m off the ground; 0 of 11,396 ground rays found a hole; 21 to 73 buildings within 250 m; traffic and people all the way |
| 10.5 | Travel | `NH_CITY=atlanta city_travel.mjs` | Passed | Miami to Atlanta and back twice; both saved games intact (`sbs.save.v1`, `sbs.save.v1.atlanta`) |
| 10.6 | Windows shader limits, started in Atlanta | `NH_CITY=atlanta gl_limits.mjs` on the Full build | Passed | 159 shaders; the most textures one reads: 13 (limit 16); every shader links with 3 spare rows. Run on a Full build with the `small` asset pack (`node web/build.mjs --size small`): this machine has no downloaded asset pack, and without one the test cannot start the game at High quality and says so (first try: 150 shaders, at most 8 textures, and that complaint). |
| 10.7 | Boot, Full | `boot.mjs` on `SBS-SandboxSimulator.html` | Passed | Title screen in 24.4 s |
| 10.8 | Boot, Light | `boot.mjs` on `...-Light.html` | Passed | Miami only, as designed |
| 10.9 | Boot, Mini | `boot.mjs` on `...-Mini.html` | Passed | Miami only, as designed |
| 10.10 | Miami unchanged (node) | `node web/test/miami.mjs --node 1` | Passed | Miami's map file is byte-identical to the foundation's |
| 10.11 | Miami unchanged (browser, the long drive) | `node web/test/miami.mjs` | Passed | - |
| 10.12 | New York still boots | `NH_CITY=newyork city_boot.mjs` | Passed | Title screen in 21.1 s |
| 10.13 | Dialogue table | `node web/test/dialogue.mjs` | Passed | 71 checks |
| 10.14 | Pictures | `NH_CITY=atlanta atlanta_shots.mjs` | Taken (no pass or fail) | Section 13.0 |

Not run: the HD edition's tests (the HD asset pack is not on this machine; this round changed nothing of it).

## 11.0 Sources and licences

| # | Data | Source | Licence | Where it is used |
|---|------|--------|---------|------------------|
| 11.1 | Streets, buildings, land use, named places of the real city | OpenStreetMap, fetched through the main OpenStreetMap API (104 tiles of the area, one request at a time, 2.5 s pause, generic client name) | (c) OpenStreetMap contributors, Open Database Licence (ODbL) 1.0. The title screen says so for the city being played. No mapper names, change-set numbers or times are written to any file. | `web/models/cities/atlanta.bin.gz` |
| 11.2 | Ground heights | AWS Terrain Tiles (Mapzen terrain tiles; built from open elevation data such as SRTM and USGS 3DEP), 4 tiles at zoom 12 | Free to use with attribution (see the tiles' attribution page) | The height section of the same file |
| 11.3 | Landmark shapes, heights and positions | General knowledge of the buildings; positions as latitude and longitude | Facts, not copyrightable; every model is original | `web/src/world/cities/atlanta/` |
| 11.4 | Names on signs | Real place names and road numbers; team names made up | Names of places; no logo is drawn | Signs and lettering |
| 11.5 | Characters, lines, radio lines | Written for this game | Original | `web/src/data/cities/atlanta.js` |

The downloaded tiles are kept only in `web/tools/city/cache/atlanta/` (ignored by git, not committed).

## 12.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 12.1 | Real area 90 square km against the brief's 60, land 190 against 100 (7.1). | (Needs Discussion) |
| 12.2 | Freeways are ground-level highways; cuttings and overpasses need the foundation (7.5.5). The real freeways leave the area west and east, so the counties are reached through a short stretch of belt road (7.3). | (Needs Discussion) |
| 12.3 | The airport is a flight point by rule, not a place with a runway (5.7). | (Needs Discussion) |
| 12.4 | Creeks: Peachtree Creek and the other creeks are a few metres wide and drawn as lines on the map; they are not water in the game. The lakes people know are drawn by the city's builders as still water you cannot sail or swim in deep. | (Needs Discussion) |
| 12.5 | Team shirts are colours only: the game cannot print a word on a street person's shirt. The team names appear on the stadium and ballpark signs. | (Needs Discussion) |
| 12.6 | How often thunderstorms and tornadoes come is the shared simulation's (damp air makes more); a city can switch a kind of disaster off but cannot set a rate. | (Needs Discussion) |
| 12.7 | Police cars: the body colour and two side stripes are the city's; lettering on the doors is not drawn. | (Needs Discussion) |
| 12.8 | Pictures: `web/test/shots/` is ignored by git by the project's rule; this round's pictures were added with `git add -f` (smaller copies, 1280 x 720) so that the owner can see them. They can be dropped from the repository without harm. | (Needs Discussion) |

## 13.0 Pictures (`web/test/shots/r21/atlanta/`)

| # | Subject | Files |
|---|---------|-------|
| 13.1 | Skyline | `skyline_day.jpg`, `skyline_dusk.jpg`, `skyline_night.jpg`, `skyline_midtown.jpg` |
| 13.2 | Landmarks | see 7.4 |
| 13.3 | Street scenes | `street_peachtree.jpg`, `street_inman_park.jpg`, `street_west_midtown.jpg` |
| 13.4 | Counties | `cobb_marietta_square.jpg`, `cobb_ballpark.jpg`, `cherokee_woodstock.jpg`, `cherokee_lake_allatoona.jpg`, `gwinnett_mall.jpg`, `gwinnett_suburbs.jpg` |
| 13.5 | Map screen | `map_screen.jpg` |
| 13.6 | Characters | `characters_wheel.jpg`, `character_1.jpg` to `character_4.jpg` |
| 13.7 | Cars | `taxi.jpg`, `police_car.jpg` |
| 13.8 | From the shared tests | `boot.jpg`, `tour_1.jpg` to `tour_4.jpg` |
