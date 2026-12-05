# REPORT: round 23a, New York (`sbs-r23-newyork`)

Plain-language summary of what this round added to New York, what it fixed, and how it was tested. Map data (c) OpenStreetMap contributors, Open Database Licence (ODbL).

## 1.0 Summary

| # | Goal | Result |
|---|------|--------|
| 1.1 | New York's street fabric | Done. Brownstone stoops with iron railings, iron fire escapes with drop ladders up the street fronts of brick walk-ups, green sidewalk sheds (some with a pipe scaffold up the front), subway stair heads with railings and two green globe lamps, orange-and-white steam stacks and pavement vents that let out steam near the camera. The roof water towers of round 21 stay. All set by rule on the right buildings and districts, drawn as pieces of the building kit (one shared mesh, near the camera only, inside its triangle budget: no new draw call, material or texture). |
| 1.2 | Liberty Island, walkable, and a ferry | Done. The island is ground to walk on (lawns, paths, lamps, trees, a sea wall), with the statue at its true size (93 m from the ground to the flame) and a ferry pier facing Manhattan. A new ferry terminal juts out from Battery Park. A double-ended harbour ferry sails a timed loop between them (about 7.4 minutes round). The player can walk aboard, ride on deck while it sails (carried and turned with it), walk off at the other pier, or take the wheel (a theft: the police are told) and drive it. The map shows the ferry, both terminals with their next sailings, and the route as a dotted line; the pause map names the next sailings. The map has no Staten Island, so there is no third terminal. |
| 1.3 | Fixes carried from round 22 | (a) freeway deck: two causes found and fixed, the drive along the FDR Drive now passes (3 and 2 of 434 samples off, from 4 to 6), (b) the four heists now play to their end by script, (c) chop-shop delivery inside a building: fixed, (d) tree at deck height and an unlit bridge deck: fixed, (e) Miami's invented place names in New York's job texts: fixed. Details in section 4.0. Two older faults found on the way were also fixed (4.6, 4.7). |
| 1.4 | Pictures and a full play-through | Pictures done: all 12 landmarks at High in the Full build, near by day and at night, before (main) and after (this branch), the island from afar, and the street fabric by day and at night (section 7.3). The full play-through (`city_play.mjs`, `NH_ROUNDS=900`) ran to its end in 37 minutes: all 77 jobs, set-ups and heists played to their end with every place right (main: 72 of 77). Some activity and pastime checks fail on both main and this branch, a different set on each run on this machine (7.2.10). |

## 2.0 Scope, assumptions and constraints

| # | Item | Detail |
|---|------|--------|
| 2.1 | In scope | New York only: its street fabric, Liberty Island and the ferry, the five fixes of round 22, pictures, tests. |
| 2.2 | Out of scope | Other cities (other sessions work on Las Vegas, Los Angeles, Atlanta, Houston, polish). Miami is unchanged (checked by `miami_land.test.mjs`). |
| 2.3 | Assumption | The statue stays where round 21 put it (1.1 km from the Battery, nearer than in life, so that it is seen from Lower Manhattan). |
| 2.4 | Assumption | The ferry keeps its own clock (seconds of play), because a game hour is 30 seconds: a timetable in game hours would sail every few seconds. The map shows "next sailing in m:ss". |
| 2.5 | Constraint | No per-frame allocations, no new shader or texture, nothing in roads or buildings, every test that passed on main still passes. |

## 3.0 What changed: New York's street fabric and the ferry

### 3.1 The street fabric (`web/src/world/cities/newyork/fabric.js`)

| # | Piece | Where (by rule) | How many on the map |
|---|-------|-----------------|---------------------|
| 3.1.1 | Brownstone stoop (7 steps up to the door, stone cheek walls, an iron railing with a newel and balusters) | Brick houses and walk-ups of 2 to 5 storeys, no shop below, in the old quarters and the blocks (the Village, the Lower East Side, Brooklyn Heights, Gramercy, Murray Hill, and the belt's Uptown and Brooklyn rows that stand for Harlem, the Upper West and East Side and brownstone Brooklyn); only where the pavement in front is clear and level | 1,900 |
| 3.1.2 | Iron fire escape up the street front, a landing at each storey from the second, a drop ladder under the first | Brick walk-ups of 4 to 7 storeys in the old quarters, the blocks and the loft districts (the shared kit's side-wall fire escapes stay as well) | 19,076 landings, 5,022 ladders |
| 3.1.3 | Green sidewalk shed on posts, lit underneath, and on half of them a pipe scaffold 2 to 4 levels up | About one building in fourteen of 9 m and taller in Midtown, the lofts, the blocks and the old quarters, where the pavement in front is clear | 2,022 bays, 2,448 scaffold bays |
| 3.1.4 | Subway stair head: a dark well with the first steps, green railings on three sides, two lamp posts with green globes that glow at night | On the pavement near junctions (about one in three in the towers districts, one in six in the others) | 378 |
| 3.1.5 | Steam stack (orange and white bands over a grating) and pavement vent; steam from the nearest six within 75 m | Near junctions in Midtown, the Financial District and the loft districts | 139 stacks, 192 vents |
| 3.1.6 | Water towers on roofs | As in round 21 (unchanged) | - |

| # | Rule that keeps it right | How |
|---|-------------------------|-----|
| 3.1.7 | Turned with its building | Every piece on a building is put through the kit's own `put()`, the function that turns pieces with the building (round 21). Tested on turned buildings like `kit_turn.test.mjs`. |
| 3.1.8 | Never floating | Pieces on a building are on its wall's plane and between its ends; stoops and sheds stand at the building's foot on level ground; ladders hang from their landing. |
| 3.1.9 | Never in a road or a building | Every footprint corner is checked against the roadways (and junction corners), this chunk's buildings and the map's buildings round it, and kept clear of lamps, trees and posts. |
| 3.1.10 | Cheap | All drawn by the building kit: one mesh shared with every other kit piece, built near the camera only (out to 165 m at High), within the kit's triangle budget. No draw call, material, shader or texture was added. The steam uses the game's existing smoke puffs. |

### 3.2 Liberty Island and the ferry (`landmarks.js` liberty and ferryTerminal, `runtime.js`)

| # | Part | Detail |
|---|------|--------|
| 3.2.1 | The island | 240 x 200 m, eight-sided, a sea wall 2.6 m above the water; lawns, a ring path round the fort, walks along the wall, 34 trees, 40 lamps; the island's top and its pier are platforms (walked on like ground). |
| 3.2.2 | The statue | The granite star of the old fort, the pedestal with its cornice, the copper figure with robe folds, tablet and raised torch: 93 m from the ground to the flame (46 m of figure). Facing out to the Narrows. Original model of the game's own boxes and drums. |
| 3.2.3 | The piers | Liberty Island: 52 x 12 m on piles, on the side facing the Battery. The Battery Ferry Terminal: from the shore of Battery Park, on the side facing the island, with steps up from the shore, lamps, a shelter and a sign. Both decks are level with the ferry's deck. |
| 3.2.4 | The ferry | An original double-ended harbour ferry, 36 m x 11 m: navy hull with a white band, a long cabin with a band of windows, an open upper deck, wheelhouse, funnel, navigation lights, six passengers at the rails. Never turns round: it sails either way, as a double-ended ferry does. |
| 3.2.5 | The timetable | 50 s at the Battery, 172 s across (1,078 m), 50 s at the island, 172 s back: a loop of 7.4 minutes. Speeds up and slows down smoothly. |
| 3.2.6 | Riding | Anyone who stands on the deck is carried with it and turned with it; the rails hold them in while it sails; they walk round the cabin, not through it; at a pier they walk off where they like. |
| 3.2.7 | Taking it | The enter key by the wheelhouse puts the player at the wheel: a theft (the police are told). It drives like the game's boats (slow, heavy, wide turns). The player who lets go steps out onto the deck. Left alone and out of sight (20 s, 260 m), it goes back to its timetable. |
| 3.2.8 | The maps | The ferry (with where it is and when it arrives or leaves), both terminals ("next sailing in m:ss, every 7 min"), the route as a dotted line, a legend entry "Ferry". The pause map's line of figures: "Liberty ferry: the Battery in m:ss, Liberty Island in m:ss". |

## 4.0 What was fixed (round 22's open items)

| # | Fault | Cause found | Fix |
|---|-------|-------------|-----|
| 4.1 | (a) The FDR Drive's ground was not the road at a few deck samples | Two causes. 1: where the FDR Drive's deck crosses over the Queens-Midtown Tunnel, the deck lookup took the tunnel's lid (1 to 2 m off the deck) because of a tie-break meant for two overlapping pieces of one bridge. 2: at the Battery, the floor of West Street's cutting was laid, in the last digging pass, over the ground already lowered under the FDR Drive's deck, so the ground stood above the deck. | 1: a deck that crosses a tunnel's lid is the ground, unless the lid stands more than 1.5 m over it. 2: the last digging pass keeps the ground under a deck's own paved strip below the deck. `freeways.test.mjs` (node): New York's off points 99 to 89 (0.84 % to 0.76 %); the other three cities unchanged and passing. Remaining: the drive now fails at 3 and 2 of 434 samples (it allows 1 %, so it passes). The samples left are three places where a street's own wide deck (South Street, West Street, the old FDR Drive street) lies only 2.1 m over the FDR Drive where it dips towards the Battery: the map leaves no room there for the clearance of 5.5 m the converter aims for (a tight crossing, ADDING-A-CITY 10.1). A car is not lifted onto it (it looks 1.2 m above itself); the test's probe looks higher (Needs Discussion). |
| 4.2 | (b) Four heists stop at the safe when played by script | Not the safe. The script's stand-in player waits through a timed bar (cracking the safe, feeding the gas, setting the charge) that runs on the game's clock; in New York the script's frames are very short (about 2.5 ms each with no drawing), so 12 frames a round gave only 0.03 s of game time a round, and the script's round limit came before a 12-second bar could fill. A person playing is not affected. | The stand-in player (`missions.auto`, used only by the test scripts) keeps a running bar going half a second more each round, in a city only. The cancel rules are unchanged. Saltwater Sparkle, The Ironside Run, Villa Brisa and The Central Reserve now finish (city_play, 5 of 5 with the chop delivery). |
| 4.3 | (c) "Chop Order: Push to Start" delivered to a door inside a building (Navy Yard) | The rule that puts a chop shop's (or a fence's, a home's) door on its building's wall worked as if the building stood square to the map; the map's buildings in a city are turned, so the door could fall inside it or inside the next building. | In a city the door is worked out in the building's own frame and turned back, and a door whose spot or way out is inside another building of the map is not used. Miami is worked out exactly as before. The mission now plays to its end (city_play). |
| 4.4 | (d) A tree at deck height beside the longest bridge; the deck unlit at night | Trees were planted by the shared rules without regard to decks. The river bridges had no lamps. | New optional city hook `noTree`: New York plants no tree under a deck or beside one with its crown at the deck's height (all decks). Lamp posts every 40 m along both edges of the Brooklyn, Manhattan and Williamsburg Bridges, lit at night. Tested: no tree reaches any deck (ny_fabric test). |
| 4.5 | (e) Job texts in New York still used Miami's invented place names | The fixer's phone texts, the newsdesk's headlines and one character's description were never passed through the city's renaming; and phrases like "on the beachfront", "on the strip", "on the islands" have no district name in them to rename. | Those three tables now take the city's names in another city. New optional city field `names`: the city's own words for those phrases, where `{District}` stands for the city district that the missions' where-rules use for that Miami one (so "Seaglass & Pearl on the beachfront" becomes "Seaglass & Pearl in <the district the heist is in>"). |
| 4.6 | (found) The album's sight cards on New York's bridges were on no bridge (citygames failed on main too) | Since round 22 a river bridge is a carried road, which the street lookup leaves out, and the list of longest bridges also holds freeway decks and tunnels. | The bridge cards take river bridges only; the test looks up any road for a bridge card. citygames passes (it fails on main). |
| 4.7 | (found) Building-kit exports | The game's bundler exports only the first name of a line such as `export const A = 1, B = 2;` (the second is undefined in the game, though node runs it). New York's ferry sizes were hit first. | One name to a line in New York's files; written into the guide (ADDING-A-CITY 8.6a). |
| 4.8 | (found) Two Miami names on New York's phone | A crew-heist message was signed with a Miami character's full name written in the code, and the phone's tips were signed "Miami Life". | Both pass through the city's renaming ("New York Life", New York's own character). Miami is unchanged. |

## 5.0 Business rules

| # | Rule |
|---|------|
| 5.1 | Everything New York adds is placed by rule (a kind of building, a kind of district, the nearest street or the shore), never by a coordinate written in code; real places come from latitude and longitude. |
| 5.2 | The ferry is on its timetable unless the player drives it, and goes back to it only out of the player's sight. |
| 5.3 | Taking the ferry's wheel is a theft. Riding it is free. |
| 5.4 | Miami's texts, land and saves are unchanged. |

## 6.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 6.1 | The building kit's models are not in the build | The street fabric pieces are still made (they are made in code); the shared pieces that need the models are left out, as before. |
| 6.2 | A street-fabric rule throws for a chunk | A warning in the console; that chunk has no fabric; the city loads. |
| 6.3 | The island or the terminal could not find its berth (a changed map) | The ferry is not started (a warning); the island is still walkable. |
| 6.4 | The player jumps off the ferry | They swim; the ferry sails on. |
| 6.5 | The player leaves the stolen ferry in the bay | It drifts; once out of sight it is back on its timetable. |

## 7.0 Test results

All browser tests ran on the test machine, which has no graphics chip (software drawing), one browser at a time, with `timeout`.

### 7.1 Node tests

| # | Test | Result | Detail |
|---|------|--------|--------|
| 7.1.1 | `cities.test.mjs` (4 cities) | Passed | |
| 7.1.2 | `city_sweep.test.mjs` (every map) | Passed | Zero for every kind of fault on all five maps (New York: 1,695 chunks, 571,408 things). |
| 7.1.3 | `kit_turn.test.mjs` | Passed | 6,156 pieces, 0 wrong. |
| 7.1.4 | `freeways.test.mjs` (4 cities) | Passed | New York's off points 99 to 89 of 11,752 (0.84 % to 0.76 %); the other cities unchanged. |
| 7.1.5 | `miami_land.test.mjs` | Passed | Miami's invented land unchanged. |
| 7.1.6 | `ny_fabric.test.mjs` (new) | Passed | Every chunk of New York: 1,900 stoops, 19,076 fire-escape landings, 5,022 ladders, 2,022 shed bays, 2,448 scaffold bays, 378 subway stairs, 139 steam stacks, 192 vents. None off its wall, none floating, none in a roadway or a building, turned with its building; no tree under or into a deck. |

### 7.2 Browser tests (`NH_CITY=newyork` unless said)

| # | Test | Result | Detail |
|---|------|--------|--------|
| 7.2.1 | `city_boot.mjs` | Passed | |
| 7.2.2 | `city_tour.mjs` | Passed | Script time per frame: median 3.4 ms, 95 % 13.9 ms (main on the same machine: 3.2 ms and 11.3 ms). |
| 7.2.3 | `city_places.mjs` | Passed | |
| 7.2.4 | `city_travel.mjs` | Passed | |
| 7.2.5 | `city_story.mjs` | Passed, 5 of 5 | |
| 7.2.6 | `citygames.mjs` | Passed, 2 of 2 | Fails on main (the bridge cards, 4.6). |
| 7.2.7 | `ny_ferry.mjs` (new) | Passed, 20 checks | Island walkable (4 points and its pier), deep water round it, torch at 93 m; route open water (284 points); loop of 7.4 min; at each berth on time (0.0 m off); a ride from the Battery to the island on deck (never more than 0.19 m off the deck, never outside the rails), off onto the island's pier; 18 blips and the next sailings on the maps and the pause map; the wheel taken (a theft), 6 m under its own power, the player on deck after; no page errors. |
| 7.2.8 | `freeway_drive.mjs` | Carriageways and street: passed. Self-driven leg: failed (also on main) | FDR Drive both ways: 3 and 2 of 434 samples off (was 4 to 6); the street under it 0 of 39. The run is longer than 40 minutes on this machine, so the self-driven leg was run on its own (`--only driven`): it reaches the end, never below the road (main: 16 samples below), but is put back on the route 5 times (allowed: 1; main: 5 too). (Needs Discussion) |
| 7.2.9 | `city_play.mjs`, missions only, the 5 of round 22's list | Passed, 5 of 5 | Saltwater Sparkle, The Ironside Run, Villa Brisa, The Central Reserve, Chop Order: Push to Start. |
| 7.2.10 | `city_play.mjs`, full run (`NH_ROUNDS=900`), to its end | Missions: passed, 77 of 77 (main: 72 of 77). Whole run: 15 checks failed (main, same machine, same day: 12) | Failed on both: the hidden package outside the map (4340, 5284), the breakdown push, the street fight, the pick-up game, the club door, helicopters placed in a building. Failed on main only: five missions at a safe or a timed bar (fixed, 4.2), the rampage. Failed on this branch only in that run: gym, arcade, bar and club "took more than three minutes" (the script's real-time limit), hoops, the bounty, the tow, the lost dog, the busker. An activities-only run on this branch the same afternoon gave a different set again (the rampage and the taxi failed there, gym and hoops differently): these checks are not steady on this machine. That run also showed two Miami names on New York's phone (a crew-heist message signed by Miami's character, tips signed "Miami Life"): fixed (4.8); a second activities-only run after the fix showed no Miami name, and 7 checks failed (the hidden package, gym, arcade, rampage, fire, breakdown, lost dog). `boot.mjs` (Miami) passed again after the fix. (Needs Discussion: run the activities once on a machine with a graphics chip) |
| 7.2.11 | `heists.mjs` (Miami) | 7 of 8 | "pictures" fails the same way on main ("the job did not reach the getaway: enter 8"). |
| 7.2.12 | `boot.mjs` (Miami) | Passed | |
| 7.2.13 | `gl_limits.mjs`, Full file, High, `NH_CITY=newyork` | Passed | Run with the real asset pack (fetched for this round, CC0, not committed): normal maps on; 177 shaders; the most textures read by one: 13 (Windows allows 16). The test's page reload was given the same long wait as its other steps (30 s was too short for the 126 MB file here). |

### 7.3 Pictures (`web/test/shots/r23/newyork/`)

| # | Pictures | What they show |
|---|----------|----------------|
| 7.3.1 | `landmarks/<id>_near_day_before.jpg`, `_near_night_before`, `_after` (12 landmarks) | Every landmark at High, Full build, by day and at night, main and this branch. After: the walkable island, the lamps on the three bridges at night, the new ferry terminal. |
| 7.3.2 | `landmarks/liberty_far_day_after.jpg` | Liberty Island from afar with Manhattan behind. |
| 7.3.3 | `fabric_<kind>_<n>_<day|night>.jpg` | Stoops (Gramercy), fire escapes, a sidewalk shed with its scaffold (Greenwich Village), subway stairs with their globes, a steam vent and a stack (Chelsea). |
| 7.3.4 | `ferry_island.jpg`, `ferry_ride.jpg` | The island at dusk; standing at the island's pier after the ride. |

### 7.4 Size and cost

| # | Item | Value |
|---|------|-------|
| 7.4.1 | Full file | 126.19 MB on main, 126.26 MB on this branch (+0.07 MB; the limit was about 3 MB). |
| 7.4.2 | Street fabric rules per chunk of the map | About 0.4 ms on average (a chunk takes about 1.5 ms without them), once, when the chunk is built. |
| 7.4.3 | Draw calls, materials, textures | None added for the street fabric (the kit's one mesh) or the island (the shared batches). The ferry is one mesh with the game's boat material. |
| 7.4.4 | Building kit at High near the street fabric | At its triangle budget (100,000) in the busiest spots; the budget decides as before which buildings get the detailed pieces. |

## 8.0 Shared files changed

| # | File | Lines | Why |
|---|------|-------|-----|
| 8.1 | `web/src/world/kit/names.js` | +8 | `addPiece(name)` and `KIT_EXTRA`: a city's own kit pieces made in code. |
| 8.2 | `web/src/world/kit/pieces.js` | +2 | A piece the model files lack is taken from `KIT_EXTRA`. |
| 8.3 | `web/src/world/kit/rules.js` | +4 | `KIT_CITY.after`: a city's own rule per building, after the shared ones. |
| 8.4 | `web/src/world/lots.js` | +1 | A city's optional `noTree` rule asked of every tree (cities only). |
| 8.5 | `web/src/world/plan.js` | +20 | Deck lookup over a tunnel's lid; the last digging pass keeps the ground under a deck; the city's optional `names` pairs. |
| 8.6 | `web/src/crime/places.js` | +12 | Doors on a turned building's wall (cities only). |
| 8.7 | `web/src/game/heists/crew.js`, `web/src/game/heists/index.js` | +3, +2 | The fixer's texts, a character's description and the news headlines take the city's names (cities only). |
| 8.6a | `web/src/game/crew4/index.js`, `web/src/game/phone/messages.js` | +2, +2 | A message's sender passes through the city's renaming (4.8). |
| 8.7a | `web/src/game/missions/missions.js` | +5 | The test scripts' stand-in player keeps a running bar going, in a city only (4.2). |
| 8.7b | `web/src/game/citygames/sights.js`, `web/src/game/citygames/sightlines.js` | +2, +2 | Bridge cards on river bridges only (4.6); the album's lines for the ferry terminal and the walkable island (New York's own rows). |
| 8.7c | `web/test/citygames.mjs`, `web/test/gl_limits.mjs` | +3, +1 | A bridge card is checked against any road (4.6); the Full file's reload is given a long wait. |
| 8.8 | `web/src/world/cities/runtime.js` | +2 | New York's runtime entry (the one shared file a city edits). |
| 8.9 | `docs/ADDING-A-CITY.md` | +4 | The new optional hooks, and a bundler gotcha (one name to an `export const` line). |

## 9.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 9.1 | The street fabric pieces have no collision (a player walks through a stoop's railing or a shed's post), like the kit's other near-camera pieces. | (Needs Discussion) |
| 9.2 | There is no Staten Island on the map, so the ferry has two terminals. A third stop (Brooklyn Heights, Governors Island) could be added. | (Needs Discussion) |
| 9.3 | The ferry's timetable runs on play time, not game hours (2.4). | (Needs Discussion) |
| 9.4 | The freeway drive's self-driven leg is put back on its route 5 times (1 allowed), on main as well; it is the test's autopilot meeting the ramps' barriers, not the ground. | (Needs Discussion) |
| 9.5 | Three tight crossings by the Battery and the South Street viaduct, where a street's deck is 2.1 m over the FDR Drive (4.1). Widening the clearance needs the map converted again (the map tiles are not in the repository). | (Needs Discussion) |
| 9.6 | The Miami heist test's "pictures" check fails on main and on this branch (7.2.11). | (Needs Discussion) |
| 9.7 | Statue and ferry are original, simple models of the game's boxes and drums; a finer model of the figure could come later. | (Needs Discussion) |
