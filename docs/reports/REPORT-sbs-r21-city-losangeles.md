# SBS - Sandbox Simulator: round 21, the city of Los Angeles

## 1.0 Purpose

Los Angeles is added as a city of its own: the real streets from Hollywood to Downtown at 1:1, the places people know, the look of the place, its own four playable characters and its own people of the street. This report says what was built, what was measured, what was tested, what shared files were touched, and what is still open.

## 2.0 Summary

| # | Item | Result |
|---|---|---|
| 2.1 | The map | Real Los Angeles from OpenStreetMap, a box of 11.1 km x 10.8 km (119 square km): La Brea Avenue to the Los Angeles River, the Convention Center to the Hollywood Sign. 40 districts, 99,000 buildings, 4,900 named places, 35 km of freeway. |
| 2.2 | Real ground heights | Yes. The hills rise: Mount Lee 256 m above the basin, Griffith Observatory 139 m, Dodger Stadium 49 m, Bunker Hill 28 m. Lakes and the river lie level with their banks (no pits). |
| 2.3 | Landmarks | 16 original models at their real positions, each with collision and night lighting (section 6.3). |
| 2.4 | Characters | Four new people with their own names, stories, bodies, hair, clothes, cars and skills (section 6.4). |
| 2.5 | People of the street | Their own mix by kind of district, clothes for the climate, 64 original lines, and 3 lines for each of the 12 radio hosts (section 6.5). |
| 2.6 | Tests | All city tests pass for Los Angeles. Miami and New York are unchanged. Results in section 8.0. |
| 2.7 | Size | Map data 1.53 MB (budget about 1.5 MB). Everything else about 0.08 MB (budget about 2 MB). |
| 2.8 | Speed and memory | World build 4.3 s (Miami 4.6 s); memory in play 595 MB (Miami 595 MB). |
| 2.9 | Open points | Nine, in section 11.0, each flagged (Needs Discussion). The main ones: the beach as a later second area, freeways on the ground, the area being larger than 70 square km. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|---|---|
| 3.1 | Hollywood, Downtown and everything between: Echo Park, Silver Lake, Los Feliz, Griffith Park, Koreatown, Hancock Park, the river | The beach: Santa Monica and Venice are 15 km further west (Needs Discussion, 11.1) |
| 3.2 | The sandbox, heists, side jobs, activities, races, street events, the phone, the map screen, GPS, radio, weather, flights | The Miami story ("Last Light"), which stays in Miami by the foundation's rule |
| 3.3 | Full, HD and the tests' lite build | Light and Mini editions (Miami only, by the foundation's rule) |

## 4.0 Assumptions

| # | Assumption |
|---|---|
| 4.1 | "About 70 square km" could not be met with every landmark asked for in one rectangle: the Sign, the Chinese Theatre, the river and the Financial District alone span 10.7 km x 10.0 km. The box chosen is the example given in the brief, moved 0.9 km east so that the river beside Downtown is inside. Of its 119 square km, 75 are flat city streets, 25 hill streets, 17 parks and bare hills, 2 water. (Needs Discussion, 11.2) |
| 4.2 | The foundation branch (sbs-r21-cities-core) stays the owner of every shared file. Where this city needed something shared, an optional setting was added whose default changes nothing (section 7.0). |
| 4.3 | Real names on signs and shops are fine, as in Miami. No logo, model or texture is copied from anywhere. |
| 4.4 | No airport lies inside the area. Flights leave from a heliport Downtown (built as a landmark on Bunker Hill), a second flight point in Hollywood placed by rule, and the police heliport the map itself has. |

## 5.0 Constraints

| # | Constraint | Met |
|---|---|---|
| 5.1 | Miami's map file byte-identical | Yes: web/models/miami/miami.bin.gz is not touched (485,014 bytes, no change in the repository). |
| 5.2 | New York's output unchanged | Yes by construction: every converter change runs only when a city sets the new optional field, and New York sets none. Not re-run here (New York's tiles are not on this machine); the foundation round re-ran it after taking the changes in and reports the same bytes. |
| 5.3 | No shader reads more than 16 textures (Windows) | Yes: see 8.0. Landmarks use only the world's own boxes, cylinders and roofs, so no new material or shader exists. |
| 5.4 | Build time and memory no worse than Miami | Yes: see 9.0. |
| 5.5 | Full file growth: about 1.5 MB map data, about 2 MB the rest | Map data 1.53 MB; the rest 0.08 MB. |
| 5.6 | Original content only; no real person's name or likeness | Yes. |
| 5.7 | Fetching: a pause of at least 2 s, generic client name | Yes: 143 map tiles and 4 height tiles, one at a time, 2.5 s apart, client name "mapgen/0.1". The cache is not committed. |

## 6.0 What was built

### 6.1 The area and the edge

| # | Item | Value |
|---|---|---|
| 6.1.1 | Box | Longitude -118.346 to -118.226, latitude 34.041 to 34.138 |
| 6.1.2 | Size | 11.1 km x 10.8 km, 119 square km |
| 6.1.3 | Streets | 24,600 junctions and 27,600 roads from the map; with the belt 46,700 junctions and 52,400 roads, all one network |
| 6.1.4 | Freeways | Kept, on the ground: the 101, the 110, the 5, the 2 and their ramps, 35 km. They meet the streets they cross at junctions. (Needs Discussion, 11.3) |
| 6.1.5 | River crossings | 31 bridge pieces, 1.6 km of deck on piers (the foundation's bridges): 1st Street, 4th Street, Cesar E Chavez Avenue, Riverside Drive, Fletcher Drive, Hyperion Avenue, Glendale Boulevard and the freeways |
| 6.1.6 | Water | Los Angeles River, Silver Lake Reservoir, Echo Park Lake, MacArthur Park Lake, Hollywood Reservoir |
| 6.1.7 | North edge | The hills go on as "Cahuenga Pass" (dry woods) and rise into mountains (backdrop to about 950 m) |
| 6.1.8 | East, south, west edges | Plain low city fading into haze: East Los Angeles, South Los Angeles, Fairfax. No ocean. |

### 6.2 Districts (40)

| Kind | What stands and happens there | Districts | Square km |
|---|---|---|---|
| towers | Glass towers, banks, taxis | Financial District, Bunker Hill, South Park | 3.0 |
| midtown | Offices, lofts, nightlife | Koreatown, Mid-Wilshire, Civic Center, Historic Core | 10.7 |
| deco | Hotels, neon, picture palaces | Hollywood | 6.1 |
| old | Low old streets of shops | Echo Park, Thai Town, Melrose, Larchmont, Chinatown, Little Tokyo, Fashion District | 12.2 |
| blocks | Flats and single-storey shops | East Hollywood, Glassell Park, Glendale, Atwater Village, Westlake, Arlington Heights, Historic Filipinotown, Pico-Union, Lincoln Heights, Boyle Heights | 35.9 |
| villas | Houses with gardens, the hills | Silver Lake, Los Feliz, Hollywood Hills, Beachwood Canyon, Windsor Square, Harvard Heights, Hancock Park | 25.2 |
| industry | Workshops, sound stages, sheds | Elysian Valley (by the river), Studio District, Toy District | 6.5 |
| foundry | Painted warehouses | Arts District | 0.7 |
| civic | Parks, the stadium, the station | Griffith Park, Elysian Park, Mount Lee, El Pueblo | 17.0 |

### 6.3 Landmarks (16)

Each is an original model made in code from the game's own building pieces, stands at its real position, has collision, and is lit at night.

| # | Landmark | What it is in the game | Night lighting | Picture |
|---|---|---|---|---|
| 6.3.1 | Hollywood Sign | Nine white letters 14 m tall on Mount Lee, each on its own piece of slope on steel posts; the red mast on the summit | Flood lights at the foot of each letter; beacons on the mast | sign.jpg |
| 6.3.2 | Griffith Observatory | Long white building, the great dark dome and two end domes, entrance, round terrace over the basin, lawn with the monument, car park | Flood lights, lawn lamps, a beacon | observatory.jpg |
| 6.3.3 | The round-topped tower (U.S. Bank Tower) | 307 m: a pale shaft in three setbacks, round shoulders on four sides, a glass crown | Ring of crown lights, lit windows, flood lights | tower.jpg |
| 6.3.4 | Wilshire Grand Center | 335 m with its spire: a glass slab, a sloped sail top | Beacons on the spire, lit windows | sail.jpg |
| 6.3.5 | City Hall | The white tower: base, middle block, shaft, colonnade, stepped pyramid, beacon; 138 m | Flood lights at two levels, the beacon | cityhall.jpg |
| 6.3.6 | The concert hall of curved steel (Walt Disney Concert Hall) | A steel hall wrapped in 13 curved sails and petals of brushed steel on a garden terrace | Flood lights all round | concert.jpg |
| 6.3.7 | Capitol Records tower | Thirteen round floors under wide sun shades, a spire | A red light on the spire, flood lights | capitol.jpg |
| 6.3.8 | Hollywood Boulevard | Terrazzo stars in both pavements for 1.75 km, tall thin palms at the kerb | The street's own lamps | boulevard.jpg |
| 6.3.9 | Chinese Theatre | Forecourt of pale slabs with the darker print slabs, two red columns, the tall jade roof | Flood lights, column lamps | chinese.jpg |
| 6.3.10 | Egyptian Theatre | A long palm court leading to four fat columns | Flood lights, court lamps | egyptian.jpg |
| 6.3.11 | Pantages Theatre | Stepped Art Deco front, marquee, tall blade sign | Marquee lights, a light on the blade | pantages.jpg |
| 6.3.12 | Dodger Stadium | Four coloured decks round home plate, two outfield pavilions with folded roofs, scoreboards, six light towers, the field | The light towers and field floods | stadium.jpg |
| 6.3.13 | Union Station | White walls and red tile: waiting hall, ticket hall, clock tower, arcades, palm court, six platform roofs | Flood lights, platform lights, a beacon on the tower | union.jpg |
| 6.3.14 | The freeway stack (Four Level Interchange) | Over the freeways that cross here on the ground: four curved ramps on round columns and the straight top deck | Flood lights | stack.jpg |
| 6.3.15 | The river channel | Beside Downtown for 1.8 km: stepped concrete banks, a concrete floor, a thin stream down the middle | The bridges' own lamps | river.jpg |
| 6.3.16 | Downtown heliport | A marked pad on Bunker Hill with a ring of lamps and a windsock; the main flight point | Pad lamps | helipad.jpg |

### 6.4 The four characters

| # | Name | Age | Story | Look | Car | Best skill |
|---|---|---|---|---|---|---|
| 6.4.1 | Marisol "Sol" Quintero | 34 | Twelve years a stunt driver for the studios, written off with the car when a rig failed on a night shoot | Wiry, tanned, sun-streaked ponytail, a scar on the chin; cream tee, faded jeans, red canvas shoes | Matte orange muscle car | Driving 0.90 |
| 6.4.2 | Hector "Oso" Villalobos | 46 | Built lowriders in his uncle's yard off Whittier Boulevard until the block was sold | Very broad, shaved head, thick moustache going grey, inked forearms; black work shirt, pressed khakis | Candy-red saloon on gold rims | Strength 0.95 |
| 6.4.3 | Eunji "June" Bak | 51 | Shot air pistol for a national squad at nineteen; has run a karaoke bar on 6th Street for twenty years | Small, straight-backed, sharp black bob, reading glasses; wine blouse, black slacks | White SUV | Shooting 0.95 |
| 6.4.4 | Caleb "Cal" Ashworth | 27 | Came from Ohio to act; parks other people's supercars outside the clubs on Cahuenga | Tall, slim, fair, floppy sandy hair; white valet shirt, black trousers | Blue hatchback | Stealth 0.95 |

Homes and haunts are chosen by rule (a home in the hills or the flats, the taxi rank, the breakers, the gun shop, the hardware shop), never by a coordinate. The character wheel, switching, daily routines and phone lines work as for Miami's four: the foundation puts each in the place of the Miami character in the same position. Pictures: cast_1.jpg to cast_4.jpg.

### 6.5 The people of the street

| # | Subject | What was done |
|---|---|---|
| 6.5.1 | Who walks where | Shares of each kind of person by kind of district: fewer suits and more joggers, tourists and students than Miami; hikers in the hills; mechanics by the river; night people in Koreatown and Hollywood |
| 6.5.2 | Clothes | Sun-bleached tops (white, cream, washed colours, team blue, purple and gold), pale denim and khaki, short sleeves, shorts on one in three; black after dark in the night districts |
| 6.5.3 | Police | Named "LAPD" everywhere (map, radio, stations, texts); uniforms in near-black navy; patrol cars black with white doors |
| 6.5.4 | Taxis | Yellow |
| 6.5.5 | Lines | 64 original lines: greetings, the traffic (they name the freeways), the weather (heat, the hot wind, smoke, the one rain of the year), remarks about the place, drivers' complaints, two police shouts |
| 6.5.6 | Radio | 3 original lines about the city for each of the 12 hosts, in that host's voice |

### 6.6 The look of the place

| # | Item | How |
|---|---|---|
| 6.6.1 | Dry golden hills | The parks' hills, the woods and the belt are golden dry grass; lawns in town are pale; rock only on the highest ridges |
| 6.6.2 | Trees | Palms stay palms; pines become Italian cypress; wet-country trees become live oak; 2,700 low dry oaks scattered over the hills |
| 6.6.3 | Palms along the avenues | By the game's own rule, and at the kerb of Hollywood Boulevard |
| 6.6.4 | Stucco and Spanish tile | The map's houses take stucco walls and tile-coloured pitched roofs by the game's rule for old and villa districts; Union Station's red tile |
| 6.6.5 | Low wide streets of shops | The map's own single-storey shop footprints, with their real names over the doors |
| 6.6.6 | Billboards | 55, behind the pavement of the avenues in Hollywood, Koreatown, Mid-Wilshire and Downtown, facing the traffic |
| 6.6.7 | Murals | 140 painted walls on low warehouses and shops in the Arts District, Echo Park, Boyle Heights and the other old and industrial districts |
| 6.6.8 | Haze and mountains | The game's haze over the basin; mountains to the north as the belt's rim and backdrop |

### 6.7 Weather

| # | Item | Setting |
|---|---|---|
| 6.7.1 | Climate | Dry: mean 19 C, 5 C between summer and winter |
| 6.7.2 | Rain | Rare (the dry air of the climate table) |
| 6.7.3 | Hot winds, dust | By the simulation's own rule in dry air |
| 6.7.4 | Wildfire | Possible in the hills when it is hot and dry (the game's own wildfire, which needs dry ground with fuel) |
| 6.7.5 | Hurricanes, tornadoes, snow, blizzards | None (switched off for this city) |
| 6.7.6 | Earthquakes | Possible, as everywhere in the game |

## 7.0 Shared files changed

Each change is an optional setting; without it every other city and Miami behave exactly as before. All five were written in this round and have since been taken into the foundation branch (its commit "the city rounds' shared pieces taken into the foundation"). After the last merge this branch carries the foundation's own versions of those files: it now differs from the foundation only in Los Angeles's own files (section 13.0).

| # | File | Change | Lines | Why |
|---|---|---|---|---|
| 7.1 | web/tools/city/convert.mjs | New optional city field `heights: 'above-water'`: the height raster holds heights above the local water instead of above the sea | About 30, inside the heights block | The basin is 60 to 120 m above the sea and the game's water is one level; without this Silver Lake lay at the bottom of a 140 m pit |
| 7.2 | web/tools/city/convert.mjs | New optional city field `minBuilding` (square metres; default 12 as before) | 1 | Leaves out 15,000 back-yard sheds and garages; brings the map file from 1.69 to 1.53 MB |
| 7.3 | web/src/world/terrain.js | New optional `biome.groundColors` (a colour by kind of district), `biome.grounds` (by kind of ground, the foundation's name for it) and `biome.scree` (where high ground turns to rock) | 6 | Dry golden hills instead of green ones turning grey above 90 m |
| 7.4 | web/src/world/pbr/terrain.js | Reads `biome.scree` | 3 | The same, for the ground's material |
| 7.5 | web/src/game/humanroster.js | The table of who walks where is exported; an optional last touch on each look picked (`CITY_PEOPLE.vary`) | 4 | The city's own people |

Not shared changes, but worth knowing: the city's own folder (web/src/world/cities/losangeles/) sets, only when Los Angeles is played, the people's lines, the radio lines, the four characters' bodies and starting clothes, and leaves the map's plain building out where a landmark stands.

## 8.0 Test results

| # | Test | Build | Result |
|---|---|---|---|
| 8.1 | cities.test.mjs (the plan: land, one road network, districts, flight point, places) | node | Passed |
| 8.2 | city_boot.mjs | lite | Passed: title screen in 19.1 s, new game on the ground in Hollywood |
| 8.3 | city_tour.mjs (a 3.3 km drive) | lite | Passed: ground under the car all the way, 0 of 11,508 ground rays missed, 66 to 293 buildings near, traffic and people seen; script time per frame median 2.0 ms |
| 8.4 | city_places.mjs | lite | Passed: 11 hospitals, 10 police stations, 9 gun shops, 12 garages, 10 taxi ranks, bank, 14 stores, 4 safehouses, 3 flight points, all on land at a street and reachable; Flights app on the phone; the four present |
| 8.5 | city_travel.mjs | lite | Passed: Miami to Los Angeles and back twice, both saved games intact |
| 8.6 | gl_limits.mjs started in Los Angeles | Full, High | Passed (run twice, the second time on the final build): 173 shaders, the most textures read by one 13 (Windows allows 16); all link with three spare varying rows; by day, in rain, at night |
| 8.7 | boot.mjs | Full | Passed: title screen in 31.9 s |
| 8.8 | boot.mjs | Light | Passed: title screen in 25.9 s |
| 8.9 | boot.mjs | Mini | Passed |
| 8.10 | miami.mjs (node checks) | node | Passed: all checks |
| 8.11 | Pictures | Full, High | 46 pictures in web/test/shots/r21/losangeles/: the skyline by day, at dusk and at night, every landmark, eight street scenes, the map screen, the four characters, and the pictures of the tour and places tests (web/test/losangeles_shots.mjs makes them) |

Tests 8.1 to 8.7 were run again on the final build after the last change; the figures above are from that run.

After the last merge of the foundation branch (its commit 00dfa79) every edition was built again and tests 8.1 to 8.10 were run once more: all passed (title screen 19.2 s on the lite build in Los Angeles, 30.5 s Full, 25.4 s Light, 10.5 s Mini; tour median 2.1 ms a frame; shader limits at one place: 171 shaders, 13 textures at most).

The foundation's last commit (af3dfbe: New York's landmarks, the weather switches per city) was merged after that; the plan test, the boot test and the places test for Los Angeles and the Miami node checks were run once more on that build and passed.

## 9.0 Sizes and timings

| # | Measure | Los Angeles | Miami | Limit |
|---|---|---|---|---|
| 9.1 | Map data file | 1.53 MB (1,604,374 bytes) | 0.46 MB | about 1.5 MB |
| 9.2 | Code and data of the city | 0.08 MB (5 files) | - | about 2 MB |
| 9.3 | Time to the title screen (lite build, software drawing) | 19.7 s | 20.5 s | no worse |
| 9.4 | World build | 4.3 s | 4.6 s | no worse |
| 9.5 | Memory in play (script heap) | 595 MB | 595 MB | no worse |
| 9.6 | Map conversion | 10 s | - | - |
| 9.7 | Landmarks and dressing, built once at start | 0.2 s | - | - |

## 10.0 Business rules and error handling

### 10.1 Business rules

| # | Rule |
|---|---|
| 10.1.1 | Everything placed in Los Angeles is placed by rule (a kind of district, a kind of road, a wall, a slope) or by a real latitude and longitude. No game coordinate is written in code. |
| 10.1.2 | A landmark replaces the map's plain building on its site; the map's neighbours stay. |
| 10.1.3 | The city's people, lines, radio lines and the four's looks apply only when Los Angeles is the city played. |
| 10.1.4 | Heights in the game are heights above the local water, so the river and every lake are level with their banks and the flat basin is flat. |
| 10.1.5 | Map data is (c) OpenStreetMap contributors, Open Database Licence. No mapper name, id or date is written into any file. |

### 10.2 Error handling

| # | Situation | What happens |
|---|---|---|
| 10.2.1 | A landmark builder fails | A warning on the console; that landmark is left out; the city loads (the foundation's rule) |
| 10.2.2 | The city-wide dressing (billboards, murals, scrub) fails | A warning; the city loads, only plainer |
| 10.2.3 | A billboard, mural or column would stand on a road or in a building | It is not placed |
| 10.2.4 | The height tiles are missing when converting | The land is flat; the converter says so |
| 10.2.5 | The map data is not in the file | The page plays Miami (the foundation's rule) |

## 11.0 Open questions

| # | Question | Flag |
|---|---|---|
| 11.1 | The beach (Santa Monica, Venice) as a later second area, 15 km west of this one | (Needs Discussion) |
| 11.2 | The area is 119 square km, not 70: the landmarks asked for do not fit a smaller rectangle. Trim Glendale and Glassell Park in the north-east (about 12 square km) if a smaller map is wanted | (Needs Discussion) |
| 11.3 | Freeways lie on the ground and meet every street at a junction; the stack interchange's upper levels are scenery and cannot be driven. Elevated, grade-separated freeways need shared work | (Needs Discussion) |
| 11.4 | The river is drawn as water along its whole length; the concrete channel is built beside Downtown only (1.8 km). The soft-bottomed reach north of there is right as water | (Needs Discussion) |
| 11.5 | The map screen's credit line says "Miami map data" in every city (shared screen; reported to the foundation) | (Needs Discussion) |
| 11.6 | The Hollywood Sign is not lit in life; it is flood-lit here because the brief asks for night lighting | (Needs Discussion) |
| 11.7 | In the Full build the four characters' faces are the Miami four's face shapes with the new age, build, skin and hair; faces of their own need a sculpting pass | (Needs Discussion) |
| 11.8 | A merge of the foundation on this branch was first committed with conflict marks in three shared files (commit 7c104f9) and put right in the next commit (d0fab25); the branch should be merged at or after d0fab25, never at 7c104f9 | (Needs Discussion) |
| 11.9 | The first commit of this branch carries an automatic co-author line; it should be squashed away when the branch is merged | (Needs Discussion) |

## 12.0 Sources and licences

| # | Data | Source | Licence |
|---|---|---|---|
| 12.1 | Streets, buildings, water, parks, named places | OpenStreetMap, through its main API, 143 tiles | (c) OpenStreetMap contributors, Open Database Licence (ODbL) 1.0 |
| 12.2 | Ground heights | AWS Terrain Tiles (Mapzen terrain tiles; SRTM, USGS 3DEP and other open elevation data), 4 tiles at zoom 12 | Free to use with attribution |
| 12.3 | Landmark models, characters, lines, radio lines | Written for this game in this round | Original |
| 12.4 | Real names (places, shops, the police force) | As on the map | Names only; no logos |

## 13.0 Files of this round

| # | File | What it is |
|---|---|---|
| 13.1 | web/src/data/cities/losangeles.js | The city's description: area, districts, belt, waters, biome, weather, flights, landmarks, the four |
| 13.2 | web/models/cities/losangeles.bin.gz | The map data |
| 13.3 | web/src/world/cities/losangeles/landmarks.js | The 16 landmark builders |
| 13.4 | web/src/world/cities/losangeles/look.js | Billboards, murals, hill scrub |
| 13.5 | web/src/world/cities/losangeles/people.js | The street people, their lines, the radio lines, the four's bodies and clothes |
| 13.6 | web/src/world/cities/losangeles/index.js | Joins the three above |
| 13.7 | web/test/losangeles_shots.mjs | Makes the pictures |
| 13.8 | web/test/shots/r21/losangeles/ | The pictures |
