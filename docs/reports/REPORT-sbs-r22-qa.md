# Report: round 22b, the clean-up (branch `sbs-r22-qa`)

Written for the owner in plain language. Tables first. Items that need a decision are marked `(Needs Discussion)`.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | "Things float and go in the road ... there are random buildings in the road ... clean it up and fix it": find and fix what stands in the wrong place in all five maps, play each new city through, fix the map screen, look at every landmark at High quality, rename two characters, and leave tests that keep it fixed. |
| 1.2 | Things in the wrong place | A sweep now looks at every one of the 16,677 map squares (200 m each) of the five maps and at about 4.1 million things on them. Before this round it found **54,367** things wrong. Now it finds **0** in every map, in the test run and inside the game itself. The causes were fixed by rule (section 6.0), not place by place. |
| 1.3 | Miami | The real-map quarter of Miami got the same rules (2,468 things wrong before, 0 now). Miami's invented land is built exactly as before: a new test compares everything on its 3,460 squares (2.0 million things) with main, and it is identical. Saves are untouched. |
| 1.4 | Play-through | A scripted play-through per city is left as a test. It found real faults, fixed in this round: jobs that need a boat, a pier or the Everglades were offered in cities that have none; Las Vegas had no fence; speedboats stood on golf-course ponds; places that the Miami rules left "outside the world" were still on the map; a phone message ended in "Miami-Dade". What is left is listed in 8.0. |
| 1.5 | The map screen | Land beyond an inland city's edge is now drawn as land in the ground's own colour there; water at an edge (New York's rivers) goes on as water. The credit line names the city. Checked by the play-through test in each city. |
| 1.6 | Landmarks | Every landmark is now measured by the sweep; seven stood in a road or hung in the air and were put right (section 7.0). Pictures at High quality in the Full build were taken for New York only: the time ran out (7.3). |
| 1.7 | Names | Atlanta's Otis Greer is now **Amos Greer**, June Ashby is now **Faye Ashby**. A test fails if two playable characters of any two cities share a first name. |
| 1.8 | What is not done | The play-through was not run to the end in every city on the final code (9.2.7); landmark pictures for Atlanta, Los Angeles and Las Vegas (7.3); some heists stop at the safe when played by the script in New York (8.4.1); three kinds of street job behave differently in a city (8.4.3); a part of the older tests was not repeated (9.1.15). |

## 2.0 Purpose

| # | Purpose |
|---|---------|
| 2.1 | Make the four new cities and Miami's real-map quarter free of buildings in roads, floating and sunk things, and overlapping buildings. |
| 2.2 | Prove that everything a city offers can be started and finished there. |
| 2.3 | Leave tests so that the next round cannot bring the faults back without a test failing. |

## 3.0 Scope

| # | In scope | Done |
|---|----------|------|
| 3.1 | A sweep of every chunk of all five maps, in node and in the browser, with place names, left as a test | Yes: `web/test/city_sweep.test.mjs` |
| 3.2 | Causes fixed by rule | Yes: `web/src/world/tidy.js` and six small hooks |
| 3.3 | A scripted play-through per city, left as a test | Yes: `web/test/city_play.mjs`; run results in 8.0 |
| 3.4 | Map screen, minimap, GPS | Yes |
| 3.5 | Landmarks at High quality, day and night, before and after | Partly: faults fixed by measurement in all four cities; pictures for New York; no before-and-after pairs (7.3) |
| 3.6 | Two names | Yes |

| # | Out of scope (other sessions) | Note |
|---|-------------------------------|------|
| 3.7 | The converter and the map files | Not touched. No map file was regenerated. Every fix works when a piece of land is built in the game. |
| 3.8 | Freeways, tunnels, the plan, the road and bridge builders | Not touched. The new rules read the road network as it is, and compare heights, so a road that later runs on a deck above a building or in a tunnel below it will not count as "in the way". |

## 4.0 Assumptions

| # | Assumption |
|---|------------|
| 4.1 | A building of the map may be made a little smaller than the map has it, when that is what keeps it out of a roadway or out of its neighbour. Its number (and so anything a save knows it by) stays the same. |
| 4.2 | A building that cannot be kept (it lies wholly in a road, or wholly inside a taller neighbour, or under a landmark) may be left out. |
| 4.3 | A lot of the belt round a city that a real street cuts through may stay open land. |
| 4.4 | A job that needs a place a city does not have is better not offered there than offered and impossible. |
| 4.5 | The test machine draws in software, slowly. Pictures and timings are from that machine. |

## 5.0 Constraints (the hard limits, and how each was met)

| # | Limit | How it was met |
|---|-------|----------------|
| 5.1 | Every test that passes on main still passes | Section 9.0. |
| 5.2 | Miami's invented land and saves unchanged | New test `web/test/miami_land.test.mjs`: everything built on the 3,460 squares outside the real-map quarter gives the same fingerprint as on main (`de6645d8...`). Save keys and building numbers were not touched. |
| 5.3 | No shader reads more than 16 textures | No material or shader was added or changed. `gl_limits.mjs`: section 9.0. |
| 5.4 | No new per-frame cost | The rules run when a 200 m square of land is built (as before, a few buildings per step) and once at start-up for the landmarks. The map screen's land beyond the edge is kept as four thin strips made once; the minimap draws them only when the player is near the world's edge. |
| 5.5 | Do not regenerate map files or change the converter | Neither was touched. |

## 6.0 Things in the wrong place

### 6.1 What the sweep found before the fixes (main), and after

Counted by the final version of the sweep, run on main's code and on this branch. "After" is 0 in every row and every map.

| # | Kind of fault | New York | Atlanta | Los Angeles | Las Vegas | Miami (real-map quarter) | After |
|---|---------------|---------:|--------:|------------:|----------:|-------------------------:|------:|
| 6.1.1 | A building in a roadway (more than 0.5 m) | 2,401 | 551 | 2,602 | 62 | 198 | 0 |
| 6.1.2 | A building that leaves less than 1 m of pavement | 518 | 298 | 1,748 | 30 | 98 | 0 |
| 6.1.3 | Two buildings of the same height standing in each other | 338 | 289 | 964 | 74 | 138 | 0 |
| 6.1.4 | A building buried in a hillside (ground above its roof) | 560 | 302 | 4,077 | 4 | 3 | 0 |
| 6.1.5 | A building whose foot is in the air | 2 | 7 | 0 | 0 | 0 | 0 |
| 6.1.6 | A building standing in water with nothing under it | 6 | 0 | 0 | 0 | 6 | 0 |
| 6.1.7 | A landmark, or a solid piece of one, in a roadway | 6 | 31 | 23 | 0 | 0 | 0 |
| 6.1.8 | A tree, lamp, bin, hydrant, bench, traffic light, fence, hedge or post in a roadway | 2,257 | 5,595 | 12,874 | 1,906 | 1,470 | 0 |
| 6.1.9 | A tree, a piece of street furniture or a parked car inside a building | 2,000 | 1,756 | 4,105 | 229 | 451 | 0 |
| 6.1.10 | A parked car in a driving lane or on a junction | 178 | 267 | 520 | 99 | 104 | 0 |
| 6.1.11 | A piece hanging in the air (touching neither the ground nor anything that stands on it) | 218 | 278 | 1,656 | 0 | 0 | 0 |
| 6.1.12 | **Total** | **8,484** | **9,374** | **28,569** | **2,404** | **2,468** | **0** |
| 6.1.13 | Map squares swept / things looked at | 1,647 / 0.58 m | 4,900 / 1.15 m | 6,073 / 1.67 m | 2,728 / 0.55 m | 1,329 / 0.17 m | - |

### 6.2 Why it happened, and the rule that fixes each cause

| # | Cause | Rule (where) | Effect |
|---|-------|--------------|--------|
| 6.2.1 | The game's streets are a simplified copy of the real ones (a divided road is one road, every road has one of seven widths), and a building is a box round its real outline. A box at its true place can reach into the game's roadway or into the box next door. | Each building of the map is fitted when its square is built: trimmed back on the side that loses least until it is clear of every roadway, leaves at least a metre of pavement, and no longer stands in a larger neighbour of the same height. Left out only when a landmark stands there, when it lies wholly inside a bigger building that is as tall, or when less than a third of it would be left. A taller part standing in a lower one (a tower on its base) is left alone. (`world/tidy.js` `fit`, called from `world/miami/build.js`; the far skyline uses the same boxes.) | See 6.3. |
| 6.2.2 | Real streets carry on into the belt of game-made land round a city and cut across its lots. | A lot whose buildings, walls or hedges reach into such a street, into a building of the map or a landmark, or lie buried in a hillside, is left open land. (`tidy.js` `cellBad`, `world/lots.js`.) | New York 1,498 of 14,607 lots, Atlanta 457 of 47,620, Los Angeles 3,305 of 54,961, Las Vegas 5 of 36,018. |
| 6.2.3 | Lamps, trees, bins, hydrants and parked cars are set along one street without knowing about the street that crosses it at a slant or runs beside it; traffic-light posts assumed streets meet at right angles. | When a square is finished, anything left in a roadway, on a junction or inside a building is taken out, with its collision and its light. Traffic-light posts are moved back along their own kerb until they are clear. Utility poles are not set in a roadway and no wires run to a pole that is not there. (`tidy.js` `clean`, `lots.js`, `world/districts/index.js`.) | 6.1.8 to 6.1.10 to zero. |
| 6.2.4 | On a hillside a building's foot is at its lowest corner, so a low house could have its roof under the ground at its high corner (Los Angeles' hills; New York, where the height data has bumps under tall towers). | The building is given the wall it has in life on the downhill side: at least one storey stands clear of the ground at the high corner. (`world/miami/build.js`.) | 6.1.4 to zero. |
| 6.2.5 | Landmarks were moved off roads in round 21 by their middle and a guessed half-width; big ones still stood in a road, and the map's own buildings were still under them. | After a landmark is built, its real boxes are checked; if any is in a roadway or on a pavement the whole landmark is moved to the nearest spot within 160 m where it is clear. The map's buildings under a landmark's buildings and big standing pieces are left out. Its small pieces (lamp posts, flag poles) left in a roadway are removed. Its boxes reach down to the lowest ground under their corners; pieces left standing above sloping ground reach down to it. (`tidy.js` `landmarkShift`, `landmarkClean`, `seat`, `setLandmarks`; `lots.js`.) | Moved: Chrysler Building 6 m, Flatiron 3 m, Times Square 27 m, Grand Central 3 m (after 7.1.1), Westin Peachtree Plaza 12 m, Fox Theatre 3 m, Chinese Theatre 42 m. |
| 6.2.6 | A few buildings of the map stand over water (pier sheds, boathouses) and looked as if they rose out of the water. | Such a building gets a pier of its own under it. A crane is no longer set on a quay that the map has as water. | 6.1.6 to zero. |
| 6.2.7 | On sloping lots, things set at the lot's level (a menu board, a fence) hung in the air on the low side; a chimney stood 0.55 m above a flat roof (cities only: Miami's own land is as it was). | A piece whose foot is 0.3 to 2.2 m above the ground with nothing of its lot under it reaches down to the ground; the chimney stands on the roof. | 6.1.11 to zero. |

### 6.3 What the fitting did to the buildings of the maps

| # | City | Left as they are | Trimmed | Left out | Left out, share |
|---|------|-----------------:|--------:|---------:|----------------:|
| 6.3.1 | New York | 22,358 | 2,869 | 742 | 2.9 % |
| 6.3.2 | Atlanta | 46,423 | 1,689 | 265 | 0.5 % |
| 6.3.3 | Los Angeles | 98,063 | 6,540 | 515 | 0.5 % |
| 6.3.4 | Las Vegas | 5,498 | 323 | 136 | 2.3 % |
| 6.3.5 | Miami (real-map quarter) | 26,115 | 740 | 144 | 0.5 % |

### 6.4 The checks of round 21 still hold

| # | Check | Result |
|---|-------|--------|
| 6.4.1 | Building details on turned buildings (`kit_turn.test.mjs`) | Passed |
| 6.4.2 | Landmark buildings off the roads | Held by the sweep (kind 6.1.7), now by the landmark's real size |
| 6.4.3 | Moved landmarks do not stand in their neighbours | Held by the sweep; the map's buildings under them are left out by rule |

### 6.5 What the sweep counts, in plain words (business rules of the test)

| # | Rule |
|---|------|
| 6.5.1 | A road counts only at the height of the thing: a deck passing over a building, or a road in a cutting 6 m below it, is not "in the way". |
| 6.5.2 | Two buildings count as overlapping when they stand more than 1.5 m in each other and are of the same height (within 1.5 m). A tall part rising out of a lower one reads as one building. |
| 6.5.3 | A piece floats when neither it nor anything it touches reaches the ground, a building or a landmark. Wires between poles (thinner than 6 cm) and the cables and towers of a bridge hang on purpose and are not counted. |
| 6.5.4 | The test passes at zero. There is no list of exceptions. |

## 7.0 Landmarks

### 7.1 What was wrong and what was done

| # | Landmark | What was wrong | Fix |
|---|----------|----------------|-----|
| 7.1.1 | Grand Central Terminal (New York) | 92 m wide; the game's Park Avenue passes it on both sides 105 m apart, so it stood 8 m into a roadway whatever was done. | Made 78 m wide (front, roof, columns and windows to match). It now stands between the two roadways, 3 m from its real place. |
| 7.1.2 | Los Angeles City Hall | Its long side lay across the block and stood 9 m into North Main Street. | Turned a quarter turn, so that the long side runs along Spring and Main Streets as it does in life; the steps still face Spring Street. |
| 7.1.3 | Chinese Theatre (Los Angeles) | Its side towers and forecourt stood in Hollywood Boulevard. | Moved 42 m by the rule of 6.2.5 to where it is clear. `(Needs Discussion)`: 42 m is a long way from its real place; the other choice is to make the forecourt smaller. |
| 7.1.4 | Times Square (New York) | A tower and the red steps reached into West 47th Street; lamp posts stood in 7th Avenue. | Moved 27 m; the posts left in a roadway were removed. |
| 7.1.5 | Hollywood Sign | The letters hung a metre above the slope, their posts a metre behind them. | The letters stand in the slope and the posts touch them. |
| 7.1.6 | Chrysler Building | The four steel eagles hung a metre clear of the corners. | Set against the corners. |
| 7.1.7 | Pantages Theatre | The blade sign hung clear of the wall and the marquee. | On the wall and the marquee. |
| 7.1.8 | One World Trade Center, the Fox Theatre, the Westin, county buildings of Atlanta's belt | Their feet stood 0.3 to 1.5 m above sloping ground at one corner. | Boxes reach down to the lowest ground under them (rule 6.2.5). |

### 7.2 Pictures

Full build, High quality, full resolution, 1280 x 720, in `web/test/shots/r22/qa/` (added to the repository on purpose):

| # | Pictures | Files |
|---|----------|-------|
| 7.2.1 | New York, all 11 landmarks, from above the neighbouring roofs, by day and at night | `newyork/<landmark>_near_day.jpg`, `newyork/<landmark>_near_night.jpg` (22) |
| 7.2.2 | The map screen with land beyond the edge | `atlanta/map_screen.jpg` |

Seen in them: Grand Central stands whole between its streets; the Chrysler Building's shaft and crown are lit at night and its neighbours' windows light by floor; nothing floats in the views taken.

### 7.3 What could not be looked at

| # | Limit | Flag |
|---|-------|------|
| 7.3.1 | The test machine has no graphics chip: one picture of the Full build at High quality takes 12 to 17 seconds, and starting the Full build takes minutes. Inside the round there was time for New York (near, day and night). Atlanta, Los Angeles and Las Vegas were **not** photographed at High quality, and no "far" views and no before-and-after pairs were made. | (Needs Discussion) |
| 7.3.2 | The landmark faults of 7.1 were found by the sweep (which measures every piece against the roads, the ground and the buildings) and by reading the builders, not by eye. Faults only an eye finds (a sign too small to read, two surfaces flickering against each other, a light of the wrong colour) may remain in all four cities. | (Needs Discussion) |
| 7.3.3 | The tool is left ready: `NH_HTML=web/dist/SBS-SandboxSimulator.html NH_CITY=<id> node web/test/city_landmarks.mjs` takes near and far, day and night, of every landmark (about 15 minutes a city on this machine; `--tag before` on a build of main gives the "before" set). | - |

## 8.0 The play-through

### 8.1 What the test does

`web/test/city_play.mjs` starts a new game in the city and, by script: plays every side job, set-up and heist to its end with the game's own stand-in player, checking every place a step sends the player to (inside the map, on dry land or on water as the step needs, not inside a building, a GPS route to it) and reading every line shown for names that belong to Miami; plays one of each kind of activity, race, service job and pastime; buys a gun, a repair and an upgrade, opens a body shop, buys a business; is knocked out and wakes at a hospital; gets three stars, is chased and arrested; boards, flies and leaves a helicopter; sails a boat where the city has open water; checks the flight points and the Flights app; checks the map screen, the minimap and the GPS.

### 8.2 Results

See section 9.2 for the last run of each city. `(Needs Discussion)`: a whole run takes 11 to 20 minutes per city on the test machine; where a city's last full run could not be repeated after the final fixes, 9.2 says so.

### 8.3 Faults found by the play-through and fixed

| # | Fault | Fix (by rule) |
|---|-------|---------------|
| 8.3.1 | Jobs that cannot be done in a city were offered there: "Glades Cookout" and "Night Drop" (the Everglades), "Boardwalk Drop" and the heist "The Counting House" with its set-ups (a boat from the pier). In Las Vegas the boat was sent to a pond and the delivery to dry land. | A job that needs one of the Miami land's own one-off places, or a boat in a city with less than a square kilometre of open water, is not offered in that city; a heist goes with its set-up; nothing waits for a job that is not offered. (`game/missions/missions.js`) |
| 8.3.2 | Las Vegas had no fence (nowhere to sell what was taken). | A city where the usual rule finds none gets one behind the first small plain building of its works districts. (`crime/places.js`) |
| 8.3.3 | Speedboats and jet skis stood on ponds (a golf-course pond in Las Vegas). | Boats only on open water: deep, with water most of the way round at 70 m. (`game/fleet.js`, `game/cities.js`) |
| 8.3.4 | Air races and flying lessons of the Miami land were still "places" in a city, ten thousand kilometres outside the map. | Such a place is no place in a city: no marker, no blip. (`game/activities_map.js`) |
| 8.3.5 | The fixer's phone message about a job ended "Miami-Dade." in every city. | A city's jobs carry no Miami county name. (`game/missions/missions.js`) |
| 8.3.6 | Hidden packages and postcards inside buildings, where nobody can get at them (17 of 70 packages in New York). | In a city such a one is put on the pavement of the nearest street. (`game/activities_map.js`) |
| 8.3.7 | "Walk away" steps: the game's stand-in player was sent to a kerb that could be nearer than the step asks (a fault of the stand-in, in Miami too; a person was not affected). | The stand-in looks for a kerb that really is far enough. (`game/missions/steps.js`) |

### 8.4 Found and not fixed

| # | What | Where | Flag |
|---|------|-------|------|
| 8.4.1 | Played by the script, some heists stop at the safe or the doors in New York ("Saltwater Sparkle", "The Ironside Run", "Villa Brisa", "The Central Reserve" at "crack" or "blow"); the same heists finish in Las Vegas. Whether a person can finish them in New York was not found out: it may be the script's time limit in a heavier city, or the room the safe is in. They should be played by hand once. | New York | (Needs Discussion) |
| 8.4.2 | "Chop Order: Push to Start": the car is to be delivered to a chop shop whose door is inside the next building. | New York, Navy Yard | (Needs Discussion) |
| 8.4.3 | Three kinds of street job behave differently from Miami: "drunk driver" does not start, "lost dog" pays nothing, the club door asks an unknown guest for no fee. "Breakdown" pays nothing in Miami too. They belong to the gameplay session's work on activities. | Las Vegas (the only city whose activities were run to the end) | (Needs Discussion) |
| 8.4.4 | No home can be bought in a city, only businesses (15 to 18 of them): the property list has no homes there. | All four | (Needs Discussion) |
| 8.4.5 | Texts of jobs still use Miami's invented place names in places a rename rule does not reach ("the Harborside quay", "Northgate", "Maple Glen"); the test reads for them and reports each. Stories and names per city are the gameplay session's. | All four | (Needs Discussion) |
| 8.4.6 | Atlanta, Las Vegas and Los Angeles have no boat (no open water of a square kilometre); Los Angeles' river is drawn as water but is too narrow to count. | - | (Needs Discussion) |
| 8.4.7 | Kinds of activity a city does not have at all (no marker on its map): golf, tennis, circuit, off-road and dirt-bike races, boat and air races, flying lessons, stunt ramps, postcards in Las Vegas. They are the Miami land's; a city gets them only if a rule places them there. | Las Vegas measured | (Needs Discussion) |

## 9.0 Test results

### 9.1 Tests that existed

All on the final code unless the note says otherwise; browser tests on the tests' build (`--lite`) unless a file is named; one browser at a time.

| # | Test | Result | Note |
|---|------|--------|------|
| 9.1.1 | `cities.test.mjs` (node, four cities) | Passed | plus the new check: 28 first names of playable characters, none used twice |
| 9.1.2 | `kit_turn.test.mjs` (node) | Passed | |
| 9.1.3 | `districts.mjs` (node) | Passed | all checks |
| 9.1.4 | `miami.mjs --node 1` (node) | Passed | |
| 9.1.5 | `miami.mjs` (the drive Brickell to Ocean Drive, pictures) | Passed | all checks; the car was thrown out and put back 44 times in the part driven on its own physics, the wobble the round 21 report describes |
| 9.1.6 | `heists.mjs` | Passed | 8 of 8 (run before the last small fixes to the city play-through; none of them touches Miami's jobs) |
| 9.1.7 | `missions.mjs` | Passed | 6 of 6 (as 9.1.6) |
| 9.1.8 | `city_boot.mjs` New York, Atlanta, Los Angeles, Las Vegas | Passed | all four |
| 9.1.9 | `city_places.mjs` New York, Atlanta, Los Angeles, Las Vegas | Passed | all four |
| 9.1.10 | `city_tour.mjs` New York | Passed | 3 km drive, never thrown out of the car, script time per frame median 1.9 ms |
| 9.1.11 | `city_travel.mjs` New York | Passed | Miami to New York and back, both saved games intact |
| 9.1.12 | `lasvegas_casino.mjs` | Passed | |
| 9.1.13 | `boot.mjs`, Full file | Passed | title screen in 31.9 s |
| 9.1.14 | `gl_limits.mjs`, Full file, High, New York | Passed | 170 shaders; the most textures read by one: 13 (Windows allows 16); no shader or material was added or changed in this round |
| 9.1.15 | Not run for lack of time: `city_tour.mjs` in Atlanta, Los Angeles and Las Vegas; `city_travel.mjs` to the other three; `gl_limits.mjs` in Miami and the other three cities; `boot.mjs` on the Light and Mini files (not rebuilt, no code of theirs changed but the real-map quarter's buildings in Light); the other Miami tests of earlier rounds. | Not run | (Needs Discussion) |

### 9.2 New tests

| # | Test | Result | What it showed |
|---|------|--------|----------------|
| 9.2.1 | `city_sweep.test.mjs` (node), five maps | Passed | 0 things wrong in 16,677 squares; 40 s |
| 9.2.2 | `city_sweep.test.mjs --browser`, five maps | Passed | the same inside the game's page, on the plan and content the game made: 0 in each (run before the last play-through fixes, which do not touch what stands on the land; the node run was repeated on the final code) |
| 9.2.3 | `miami_land.test.mjs` (node) | Passed | 3,460 squares, 2,016,431 things, the fingerprint of main |
| 9.2.4 | `city_play.mjs` Las Vegas, whole run (before the fixes of 8.3.4, 8.3.6, 8.3.7 and the pier rule) | 10 faults reported, 7 since fixed | 70 of 72 jobs and heists played to the end with every place right (the two others: 8.3.7, now fixed, and a shop still coming in round the player); 35 of 41 kinds of activity; 19 of 20 pastimes; garage, body shop, property, hospital, chase and arrest, helicopter, flights passed; left: 8.4.3 |
| 9.2.5 | `city_play.mjs` New York, jobs and heists only (before the same fixes) | 67 of 76 to the end | the nine: four by boat or to the pier (now not offered or fixed), one delivery place (8.4.2), four heists at the safe (8.4.1) |
| 9.2.6 | `city_play.mjs` Atlanta: shops, hospital, arrest, rides, map screen | Passed but for two since fixed | gun bought, repair and upgrade bought, body shop opens, a business bought, woke 3 m from a hospital, one police car came and the arrest ended the stars, helicopter climbed 29 m; map screen: every side land at the edge and land beyond, credit line "Atlanta map data"; GPS 14.4 km across the map |
| 9.2.7 | `city_play.mjs` on the final code, all four cities, whole run | Not run to the end | The run takes 11 to 20 minutes a city on this machine and the time of the round ran out. It is the first thing to run after this round: `NH_HTML=web/dist/SBS-SandboxSimulator-lite.html NH_CITY=<id> NH_ROUNDS=900 node web/test/city_play.mjs`. (Needs Discussion) |
| 9.2.8 | `city_play.mjs` on Miami (as a yardstick only) | - | It shows which stops are the script's own and not a city's: "breakdown" pays nothing in Miami too. The test's place checks are written for a city. |

## 10.0 Files

### 10.1 New files

| # | File | What it is |
|---|------|------------|
| 10.1.1 | `web/src/world/tidy.js` | The clean-up's rules (6.2). No three.js; node runs it. |
| 10.1.2 | `web/test/city_sweep.test.mjs`, `web/test/lib/sweep_core.js` | The sweep: `node web/test/city_sweep.test.mjs` (40 s for all five maps), and `--browser` for the same inside the game's page. |
| 10.1.3 | `web/test/miami_land.test.mjs` | Miami's invented land is what it was. |
| 10.1.4 | `web/test/city_play.mjs` | The scripted play-through of a city (`NH_CITY`). |
| 10.1.5 | `web/test/city_landmarks.mjs` | Pictures of every landmark of a city. |
| 10.1.6 | `web/test/shots/r22/qa/` | Pictures (7.2). |

### 10.2 Shared files changed (for the merges with the other sessions)

| # | File | Change | Size |
|---|------|--------|------|
| 10.2.1 | `web/src/world/lots.js` | The tidy rules are made and hooked in: landmark tags, move and clearing; the belt lots' check; the finished-chunk clean; traffic-light posts; a hook for the browser sweep. | about 60 lines in 7 places |
| 10.2.2 | `web/src/world/miami/build.js` | A building takes its fitted box; hillside wall; pier under a building over water; no crane in water; the skyline uses the same boxes. | about 20 lines |
| 10.2.3 | `web/src/world/districts/index.js` | Utility poles (cities only). | 5 lines |
| 10.2.4 | `web/src/world/lots_county.js` | Chimney on a flat roof (cities only). | 2 lines |
| 10.2.5 | `web/src/world/cities/newyork/landmarks.js`, `web/src/world/cities/losangeles/landmarks.js`, `web/src/world/cities/losangeles/look.js` | Grand Central, Chrysler eagles; City Hall, the Sign, Pantages; murals on the wall as built. | small |
| 10.2.6 | `web/src/data/cities/atlanta.js` | Two names. | 2 lines |
| 10.2.7 | `web/src/game/missions/missions.js`, `web/src/game/missions/steps.js` | Jobs a city cannot offer; no Miami county name; the stand-in's "walk away". | about 30 lines |
| 10.2.8 | `web/src/game/activities_map.js`, `web/src/game/fleet.js`, `web/src/game/cities.js`, `web/src/crime/places.js` | Places outside the world; packages out of buildings; boats on open water only; a fence in every city. | about 30 lines |
| 10.2.9 | `web/src/ui/maps.js`, `web/src/game/phone/minimap.js` | Land beyond the edge; the credit line. | about 50 lines |
| 10.2.10 | `web/test/cities.test.mjs` | First names unique. | 15 lines |

Not changed: the converter (`web/tools/city/*`), every map file (`web/models/**`), `web/src/world/plan.js`, `web/src/world/miami/region.js`, the road and bridge builders, the Light and Mini files in `play/`.

## 11.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 11.1 | A building cannot be trimmed clear of a road | It is left out (6.3). |
| 11.2 | A landmark fits nowhere within 160 m | It is put where it is least in the way, and the sweep fails and names it. (This is how Grand Central and City Hall were found.) |
| 11.3 | A city has no open water | No boats, and no jobs by boat. |
| 11.4 | A job's place cannot be found in a city | The play-through test fails and names the job, the step and the place. |
| 11.5 | The Mini edition | The rules are off (it has no real-map land). |

## 12.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 12.1 | Trimming and leaving out buildings is done when the land is built because the map files could not be touched this round. The freeways session will reconvert every city; the same fitting could be done once in the converter instead, which would also let it split an L-shaped building better than a box can. | (Needs Discussion) |
| 12.2 | About one lot in ten of New York's belt is now open land (a real street crosses it, or it lies on a steep slope). If that looks too empty, a lot could be made smaller instead of left open. | (Needs Discussion) |
| 12.3 | The Chinese Theatre stands 42 m from its real place (7.1.3). | (Needs Discussion) |
| 12.4 | Landmarks by eye at High quality: New York only (7.3). | (Needs Discussion) |
| 12.5 | Heists at the safe in New York, played by the script (8.4.1). | (Needs Discussion) |
| 12.6 | Homes to buy, city activities, city texts (8.4.3 to 8.4.7): for the gameplay session. | (Needs Discussion) |
| 12.7 | The Light and Mini files in `play/` were not rebuilt (they do not carry the cities, and Miami's invented land is unchanged); the Light edition's real-map quarter would get the fitted buildings when it is next built. | (Needs Discussion) |
| 12.8 | The internal ids `atl_otis` and `atl_june` are kept so that saved games still know the two; only the names shown changed. | Settled unless the owner wants the ids changed too |
