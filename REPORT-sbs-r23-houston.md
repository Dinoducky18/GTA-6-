# Report: round 23d, Houston (branch `sbs-r23-houston`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | Add Houston as a fifth added city (the sixth in all), with the same depth as the others: a real street map with raised freeways, its landmarks, four playable characters, street people, a five-mission story, 40 sights, activities, a flight point, weather, night lighting, saves. |
| 1.2 | What there is now | Houston is in the city chooser and the Flights app with its own saved games. A map of 89 square km made from OpenStreetMap with 95 km of freeway carriageway and 81 km of ramps on their own levels; Buffalo, White Oak and Brays Bayous as water; 25 landmarks built from the game's own parts; four new characters with their own faces; a story called "High Water" (five missions, two endings); 40 sights; three activities; hot, thundery weather with flash floods in the underpasses and hurricanes. |
| 1.3 | The other cities and Miami | Unchanged. Every shared file that was touched has a new optional setting or one more row for Houston; with it absent everything behaves as before (section 9.2). |
| 1.4 | Tests | See section 11. |
| 1.5 | To decide | Section 13, each flagged (Needs Discussion). The first is the map's size: 89 square km instead of about 60. |

## 2.0 Purpose

| # | Purpose |
|---|---------|
| 2.1 | Give the player a sixth city to live in: Houston, with its bayous, freeway loops, towers and hot, stormy weather. |
| 2.2 | Make it as deep as the four cities added before it: its own people, story, sights, activities, night and weather. |
| 2.3 | Do it without changing what the other cities and Miami are. |

## 3.0 Scope

### 3.1 Done

| # | Item | Where |
|---|------|-------|
| 3.1.1 | The city's description: area, 31 districts, the belt round it, the bayous, weather, night lights, colours, flight points, landmarks, street people, what they say, radio lines, the four characters | `web/src/data/cities/houston.js` |
| 3.1.2 | The map, made with the shared fetcher (a generic client name, no personal details) and converter | `web/models/cities/houston.bin.gz` (1.02 MB) |
| 3.1.3 | The landmarks, the look of the buildings, the trees | `web/src/world/cities/houston/` |
| 3.1.4 | The story | `web/src/game/story/city/houston.js` |
| 3.1.5 | The activities | `web/src/game/citygames/houston/` |
| 3.1.6 | Small hooks in shared files | section 9.2 |
| 3.1.7 | Pictures from the tests | `web/test/shots/r23/houston/` |

### 3.2 Not done

| # | Item | Why |
|---|------|-----|
| 3.2.1 | A real airport | The airports session (sbs-r23-airports) is making a reusable airport builder. Until it lands, Houston's flight point is a point by rule where the Gulf Freeway leaves the map, "Gulf Freeway (to Hobby Field)", plus a Downtown helipad and the map's own heliport. (Needs Discussion) |
| 3.2.2 | The downtown tunnel system as a place to walk | It was optional. The story's fourth mission uses it in words only. (Needs Discussion) |
| 3.2.3 | A boat race on the bayou | The bayous are narrow and crossed by low bridges, so boats cannot get through. A running race along the bayou trail was made instead. (Needs Discussion) |

## 4.0 Assumptions

| # | Assumption |
|---|------------|
| 4.1 | Real place names, street names and ordinary brands from the map are fine. Landmark buildings get descriptive or invented names ("Pentad Tower", "The Old Dome") and no company logos. |
| 4.2 | Places too far from the centre for a 1:1 map may stand in the belt round it, brought nearer, as Atlanta's counties do. |
| 4.3 | The Full build that players get carries every city's map file; Light and Mini stay Miami only. |

## 5.0 Constraints and how each was met

| # | Constraint | How it was met |
|---|------------|----------------|
| 5.1 | Every test that passes on main still passes | Section 11. |
| 5.2 | Other cities unchanged | Every shared change is a new optional setting or a new row; the sweep and plan tests of all five added cities pass. |
| 5.3 | No shader reads more than 16 textures | No new shader or material: every landmark is built from the shared parts. Section 11. |
| 5.4 | Nothing in roads or buildings | The sweep is at zero for Houston (and for every other map). |
| 5.5 | No per-frame allocations | The activities reuse their objects; the lines on screen are rebuilt only when they change. |
| 5.6 | Original content only | Every name, character and plot line was written for this round. No real person's name or likeness. |
| 5.7 | Map file within the size of the others | 1.02 MB (Los Angeles 1.62 MB, Atlanta 0.87 MB, New York 0.75 MB, Las Vegas 0.16 MB). |
| 5.8 | Full file may grow by about 5 MB | Section 10. |
| 5.9 | No assistant name in commits, code comments or reports | Kept, with one exception from the first commit (section 13). |

## 6.0 The map

### 6.1 Size (Needs Discussion)

| # | Item | Value |
|---|------|-------|
| 6.1.1 | Asked for | about 60 square km |
| 6.1.2 | Chosen | 89 square km: 8.7 km east to west, 10.3 km north to south |
| 6.1.3 | Why | The brief names the Medical Center (south) and the Heights (north): those two alone are 10 km apart. Montrose (west) to the East End (east) is 8.7 km. No smaller box holds every named area. |
| 6.1.4 | Too far to fit 1:1 | The Galleria (4.5 km west of the box), the Ship Channel's turning basin (4 km east) and the stadium park with the dome (2 km south). These stand in the belt round the map, brought nearer, on land the game lays out itself and carrying their real names (Uptown, Ship Channel, Dome Park), as Atlanta's counties do. |
| 6.1.5 | Cost | Plan in 3.9 s and content in 4.1 s on the test machine; memory 561 MB heap, height map 49 MB. In line with New York as first built (118 square km). |

### 6.2 What is in it

| # | Part | Detail |
|---|------|--------|
| 6.2.1 | Districts | 31: Downtown, Theater District, Market Square, Discovery Green, EaDo, Second Ward, East End, Eastwood, Bayou Wharves, Third Ward, University, MacGregor, Riverside Terrace, Midtown, Fourth Ward, Montrose, Museum District, Hermann Park, Rice, Medical Center, Buffalo Bayou Park, Rice Military, Washington Avenue, Sixth Ward, First Ward, The Heights, Woodland Heights, Near Northside, Hardy Yards, Fifth Ward, Lyons Avenue |
| 6.2.2 | The belt | North: Independence Heights. East: Magnolia Park, Denver Harbor, Pecan Park, Harrisburg, Ship Channel. South: Braeswood, Dome Park, South Union. West: Memorial Park, River Oaks, Uptown, Bellaire. The plain fades into haze all round. |
| 6.2.3 | Water | Buffalo Bayou (with its park and trail), White Oak Bayou, Brays Bayou; the bayou carries on east into the belt as the Ship Channel. |
| 6.2.4 | Freeways | 94.7 km of carriageway and 80.8 km of ramps on their own levels; 789 crossings on two levels; 133.6 km carried on decks, 27 km in cuttings, 1.2 km of tunnel. |
| 6.2.5 | Buildings | about 64,000 from the map |
| 6.2.6 | Places by rule | 7 hospitals, 12 police stations, 10 gun shops, 16 garages, 12 taxi ranks, 2 boat spots |

### 6.3 Landmarks (original builds from the game's own parts)

| # | Name in the game | Stands for | Where |
|---|------------------|-----------|-------|
| 6.3.1 | Pentad Tower | the tallest tower, five-sided dark granite (305 m) | Downtown |
| 6.3.2 | Gable Crown Center | the red granite tower with stepped gables (238 m) | Downtown |
| 6.3.3 | Bluewater Plaza | the blue glass tower with rounded ends (302 m) | Downtown |
| 6.3.4 | Twin Wedges | the two dark trapezoid towers with sloping roofs | Downtown |
| 6.3.5 | City Hall and the Reflecting Lawn | the 1939 city hall and its pool | Downtown |
| 6.3.6 | Union Station Ballpark | the ballpark in the old station, its roof and locomotive | by Discovery Green |
| 6.3.7 | The Bayou Arena | the arena | Downtown's edge |
| 6.3.8 | EaDo Stadium | the newer soccer stadium | EaDo |
| 6.3.9 | Discovery Green | the lawn, lake and stage | Downtown |
| 6.3.10 | Museum Circle Fountain, The Fine Arts Halls | the art museum and fountain area | Museum District |
| 6.3.11 | Hermann Park Reflecting Pool | the long pool and its obelisk | Hermann Park |
| 6.3.12 | Medical Center Tower, Bayou Children's Hospital | the tall hospitals with helipads | Medical Center |
| 6.3.13 | Bayou Trail and the Old Cistern | the trail along Buffalo Bayou, laid by rule along the bank | Buffalo Bayou Park |
| 6.3.14 | Downtown Interchange | green signs on gantries over the freeways (only where they run on the ground) | round Downtown |
| 6.3.15 | Galleria Tower, The Waterwall, The Galleria | the Williams-tower-like tower with its beacon, an original horseshoe waterwall, the mall under a glass vault | Uptown (belt) |
| 6.3.16 | Turning Basin Wharves, Channel Tank Farm | gantry cranes with booms over the channel, round storage tanks and a flare stack | Ship Channel (belt) |
| 6.3.17 | Bayou City Stadium, The Old Dome | the big stadium with a sliding roof, and the first domed stadium (original name) | Dome Park (belt) |

The belt landmarks are fitted into the nearest block of the belt's land that no street crosses; where that block is smaller than the real building, the building is scaled to fit (the dome is up to 216 m across, as the real one, when the block allows). (Needs Discussion)

## 7.0 People

### 7.1 The four (all invented)

| # | Place in the game | Name | Who they are | Starts with |
|---|-------------------|------|--------------|-------------|
| 7.1.1 | The driver | Lourdes "Lulu" Cantu | wrecker driver on the freeway loops, her truck impounded on a parking ticket | an orange pickup, a pistol |
| 7.1.2 | The strong one | Thaddeus "Tad" Broussard | longshoreman of twenty years at the turning basin, replaced by automated cranes | a pickup, a crowbar and a bat |
| 7.1.3 | The shot | Laurel Dupree | barrel racer and trick shot, then a game warden who wrote up the wrong oil family's lease | an SUV, a pistol and a rifle |
| 7.1.4 | The quiet hand | Bao Lam | fits alarms and cameras in the downtown towers; knows the tunnel under the city | a hatchback, a knife and lock picks |

Each has a `person` (age, build, skin, hair, voice, clothes) and a `person.face`; no first name is used by any of the 30 other playable characters, and no two of the 20 city faces are alike (the faces test).

### 7.2 The street

| # | Item | Detail |
|---|------|--------|
| 7.2.1 | Who walks where | suits Downtown and in Uptown, scrubs round the hospitals, coveralls and hi-vis by the wharves and yards, pearl-snap shirts on rodeo days, made-up local team shirts, light cotton for the heat |
| 7.2.2 | What they say | about 60 original lines (greetings, weather, bumping, drivers, taxis, shops) |
| 7.2.3 | Street life | Houston's own mix of scenes: more joggers and dog walkers, building work, food-truck queues and weddings, fewer cabs; its own busker acts, cart and placard colours |
| 7.2.4 | Voices | Houston's own mix of the ten street voices; just under half speak the Southern way, at a slightly slower pace |
| 7.2.5 | Radio | two or three original lines about Houston for each station |

## 8.0 Play

### 8.1 The story: "High Water"

The Vantrease family has pumped oil, money and favours through Houston for ninety years. When a container goes missing at the turning basin, Marisela Ybarra, who runs the last independent tow yard on the city's rotation, finds its seal in the trunk of a wreck that Lulu tows off the freeway. Tad follows the heavy trucks out of the wharves and learns the container was emptied onto a family barge and then reported stolen. Laurel photographs the heir, Royce Vantrease III, with his fixer Dutch Arceneaux at the rodeo and finds their storm plan: when the next big storm comes, the family's terminal will flood "by accident", the empty container will be written off twice, and four names have been written in as the thieves (theirs). Bao copies the family's ledgers through the tunnel under Downtown and takes them to Deputy Odessa Fontenot, who patrols the channel. On the storm night, with the underpasses filling, all four run down the family's armoured car on the freeway. Royce offers them his barge company; the player chooses between handing everything to the deputy ("Dry Land") or keeping the crates and the barge ("High Water").

| # | Mission | For | Given by | What happens |
|---|---------|-----|----------|--------------|
| 8.1.1 | Wrecker Rotation | Lulu | Marisela Ybarra | Take the wrecker out of the impound lot, beat the family's trucks to a wreck, tow it to the yard |
| 8.1.2 | Turning Basin | Tad | Marisela Ybarra | Reach the wharf gate, stop the heavy truck, take its papers, fight off the gate men, lose the police |
| 8.1.3 | Rodeo Night | Laurel | Marisela Ybarra | Photograph Royce and Dutch at the stadium from a distance, take Dutch's folder, fight, lose the police |
| 8.1.4 | Under Downtown | Bao | Marisela Ybarra | Get into the family's offices, copy the ledgers, walk out, take them to the deputy on the bayou trail |
| 8.1.5 | High Water | all four | Deputy Fontenot | A flash flood starts; drive to the freeway, chase the armoured car, fight, haul the crates, put the ledgers on the lobby screens, choose, run for the Ship Channel, lose the police |

### 8.2 Sights and activities

| # | Item | Detail |
|---|------|--------|
| 8.2.1 | Sights | 40 cards: 22 landmarks, 5 roofs, 3 bridges, 3 waterfront, 3 flight points, 4 districts; each with its own line in the album |
| 8.2.2 | Loop Run | a driven time trial on the freeways: Downtown, the Galleria tower, the old dome, the Medical Center and back (about 24 km) |
| 8.2.3 | Barrel Pattern | the rodeo's cloverleaf, driven: round three junctions near the old dome and back over the line |
| 8.2.4 | Bayou Trail Run | on foot along Buffalo Bayou's trail, gate to gate (about 3.7 km) |

### 8.3 Weather, seasons and night

| # | Item | Detail |
|---|------|--------|
| 8.3.1 | Climate | hot and humid, rain 0.72, year mean 21 °C with a swing of 8 °C |
| 8.3.2 | Events | flash floods from stalled storms: the flood sheet fills the lowest street near the player (the cloudburst event, mostly in summer); hurricanes by the hurricane setting (Miami's); no tornadoes, wildfires or snow |
| 8.3.3 | Seasons | the light and the sun's height change with the year; the trees hardly turn; no snow |
| 8.3.4 | Night | 14 lit landmarks seen from far (the towers' crowns, the Galleria tower's beam, the stadiums on game nights, the tank farm and the cranes), three changing coloured lights on the street (ballpark, waterwall, Discovery Green) |

## 9.0 What changed

### 9.1 New files

| # | File | What it is |
|---|------|-----------|
| 9.1.1 | `web/src/data/cities/houston.js` | the city's description |
| 9.1.2 | `web/models/cities/houston.bin.gz` | the map data |
| 9.1.3 | `web/src/world/cities/houston/index.js`, `kit.js`, `landmarks.js`, `belt.js` | look, trees, landmark builders |
| 9.1.4 | `web/src/game/story/city/houston.js` | the story |
| 9.1.5 | `web/src/game/citygames/houston/index.js`, `runs.js`, `trail.js` | the activities |
| 9.1.6 | `REPORT-sbs-r23-houston.md` | this report |

### 9.2 Shared files changed

| # | File | Change | Why | Effect on others |
|---|------|--------|-----|------------------|
| 9.2.1 | `web/src/core/city.js` | `'houston'` added to `CITY_IDS` | the chooser, the Flights app and saves know the city | none |
| 9.2.2 | `web/src/data/cities/index.js` | one import and one entry | the registry | none |
| 9.2.3 | `web/src/world/cities/index.js` | one import and one entry | the city's world pieces | none |
| 9.2.4 | `web/src/game/story/city/index.js` | one import and one entry | the story | none |
| 9.2.5 | `web/src/game/citygames/index.js` | one import and one entry | the activities | none |
| 9.2.6 | `web/src/game/citygames/sightlines.js` | a `houston` table of 23 lines | the album | none |
| 9.2.7 | `web/src/game/citygames/sights.js` | 1 line: a bridge card is never placed on a freeway deck or on a street carried over one | Houston's longest bridges are freeway decks, where a card cannot be reached on foot | none: no other city had such a card (its test would have failed) |
| 9.2.8 | `web/src/game/travel/skyline.js` | Houston's line, skyline drawing and seed | the loading card | none |
| 9.2.9 | `web/src/game/streetlife.js` | a `houston` row of the flavour table; the bus-stop colour list gets a sixth colour | the street-life mix | none (the first five colours fall as before) |
| 9.2.10 | `web/src/audio/neuralvoice/voices.js` | a `houston` row | the street voices | none |
| 9.2.11 | `web/src/ui/guide_art.js` | Houston's place and label on the Guide's map | the Guide | none |
| 9.2.12 | `web/src/world/lots.js` | (a) a landmark builder may return the place it chose `{ x, z }`; (b) an optional `kerbsDry: true` in a city's description also takes out a kerbside lamp, bin, hydrant or tree that would stand in water | (a) the belt landmarks pick their own block, and the night lights and sights need that place; (b) a few streets run along the bayous' concrete channels | none: no other builder returns anything, and no other city sets `kerbsDry` |
| 9.2.13 | `desktop/oldsaves.js` | `'houston'` in the two city lists | old saves from the desktop app | none |
| 9.2.14 | `web/test/city_sweep.test.mjs`, `web/test/faces.mjs`, `web/test/r22events.mjs` | Houston added to the lists; the faces test counts from its list (20 described, 24 in all) | the tests cover Houston | the other cities' checks are as before |

## 10.0 Sizes

| # | File | Size |
|---|------|------|
| 10.1 | `houston.bin.gz` | 1.02 MB |
| 10.2 | Full file growth | see section 11 |

## 11.0 Test results

(filled in below)

## 12.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 12.1 | A belt landmark finds no free block near its hook | it is left out with a warning; the city loads |
| 12.2 | The trail finds no bank | the trail is left out with a warning; the trail run says "The trail is under water today" |
| 12.3 | The roads for a run cannot be found | the run says "The roads for this run are closed today" and does not start |

## 13.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 13.1 | Map size: 89 square km instead of about 60, so that the Medical Center and the Heights both fit. Shrink it (losing one end) or keep it? | (Needs Discussion) |
| 13.2 | The Galleria, the Ship Channel and the dome park stand in the belt, brought nearer, at a scale that fits the belt's blocks. | (Needs Discussion) |
| 13.3 | The flight point is by rule until the airports session's builder lands; then Houston should get a real field (Hobby or Bush). | (Needs Discussion) |
| 13.4 | No bayou boat race (bridges too low and bayous too narrow); a trail run instead. | (Needs Discussion) |
| 13.5 | The walkable downtown tunnel was optional and is not built. | (Needs Discussion) |
| 13.6 | Two freeway crossings come closer than 4.5 m (South Freeway over the TX 288 toll road), as a few do in every city (freeways test). | (Needs Discussion) |
| 13.7 | The first commit of this branch carries an attribution line naming the assistant, added automatically. Rewriting a pushed commit needs a force push, which was refused here; every later commit is clean. Rewrite it at merge time (squash) if wanted. | (Needs Discussion) |
| 13.8 | Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL); heights from AWS Terrain Tiles (open elevation data). | for the record |
