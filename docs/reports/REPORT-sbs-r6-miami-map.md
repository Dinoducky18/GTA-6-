# Report: a real-layout quarter of Miami (branch `sbs-r6-miami-map`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| What was asked | Build part of the real city of Miami (about a quarter of it, the famous part) from OpenStreetMap, with its real streets, coast, causeways, islands, parks and buildings, inside the game's world |
| What was built | 11.4 x 7.4 km of real Miami at 1:1 (43 km² of land plus Biscayne Bay): Little Havana and Allapattah's blocks in the west to the Atlantic beach in the east, the Design District in the north to the south end of Brickell |
| Where it is | South of the Florida Keys' zone (corner at x -5063, z 6600), across a strait of about 1.9 km, joined to the Keys by two new causeways (see 9.0). It could not replace the coastal ring round the island (see 2.0) |
| Streets | 11,524 road pieces with their real names, 407 junctions with traffic lights, 2,851 one-way pieces; the MacArthur, Venetian and Julia Tuttle causeways |
| Buildings | 27,015 building boxes on the real footprints, with real or estimated heights |
| Named places | 2,660 real shops, restaurants, bars and hotels; 2,238 show their name on their building as lettering |
| Driving | GPS route from Brickell over the MacArthur Causeway to Ocean Drive works and is tested (with one limit: see 7.2) |
| Old saves and old places | Nothing on the old map moved. Every old activity, postcard, package, stunt ramp, shop and property keeps its place and its id (checked against the build before this work) |
| Frame cost | The Miami streets cost fewer draw calls than today's Downtown Core at every level measured; memory at start-up is about 60 MB (lite) to 100 MB (full) higher (Needs Discussion) |
| Credit | "Map data © OpenStreetMap contributors, ODbL" is on the title screen, on the map in the pause menu and in the README |

## 2.0 Where the quarter is, and why

| # | Decision | Reason |
| --- | --- | --- |
| 2.1 | A new region south of the map (since the merge with the Keys: south of the Keys), not in place of the coastal ring | The real quarter is wider than the whole urban county, and has the ocean east, the bay and islands in the middle, the mainland west. The ring wraps round an island, so the shapes cannot be made to fit |
| 2.2 | Joined by two causeways to the Keys: the Sandbar Causeway (Big Pine Key to Northwest 41st Street, 2.06 km) and the Coral Reach Causeway (Islamorada to Indian Creek Drive, 2.7 km). Before the merge: from the island's Boardwalk | So the GPS, traffic, police and taxis can reach it from the rest of the map |
| 2.3 | The west, north and south edges of the area are cut in a ragged shoreline | The real city continues past them; the cut makes the quarter an island instead of ending in straight lines. Virginia Key, cut by the south edge, is left out |
| 2.4 | Nothing on the old map was replaced | So no mission, activity, safehouse, shop or property had to move. The table of moved markers in the code (`world/miami/consts.js`, `MOVED_MARKERS`) is empty |
| 2.5 | The coastal ring (Coral Beach, Palm Isles, Bayfront, Seaport, Meridian International, Founders Park) keeps its old names | The other session left them unnamed for me to replace. Since they are not replaced, I did not rename them (Needs Discussion) |

## 3.0 What was built

### 3.1 The data

| Item | Detail |
| --- | --- |
| Source | OpenStreetMap main API, 84 tiles of 0.01°, one at a time with a pause, user agent `sbs-mapgen/0.1`, cached on disk (180 MB, not committed) |
| Tools (committed) | `web/tools/miami/fetch_osm.mjs` (fetch), `osm.mjs` (read), `geom.mjs`, `convert.mjs` (convert; `--png` draws a map picture) |
| Data file (committed) | `web/models/miami/miami.bin.gz`, 0.46 MB (0.74 MB unpacked), embedded in both builds |
| Personal data | Mapper names, ids and edit history in the tiles are never read or written |

### 3.2 Neighbourhoods (shown as district names on screen and on the map)

| Group | Names |
| --- | --- |
| Mainland | Downtown, Brickell, Arts & Entertainment District, Edgewater, Wynwood, Design District, Overtown, Health District, Santa Clara, Grapeland Heights, Little Havana, The Roads, Shenandoah |
| Miami Beach | South Beach, Mid-Beach |
| Islands | Star Island, Palm Island, Hibiscus Island, Venetian Islands, Watson Island, PortMiami, Fisher Island, Brickell Key |
| Water | Biscayne Bay |

The parent session asked me to keep clear of names the rest of the map uses. So "Allapattah" is shown as Santa Clara and Grapeland Heights, and Midtown Miami's blocks count as Wynwood.

### 3.3 Streets

| Item | Detail |
| --- | --- |
| Road pieces | 11,524: 1,859 avenues, 4,083 streets, 5,356 residential streets, 226 causeway-highway pieces |
| Junctions | 9,877 junctions and bends; 407 with traffic lights |
| One-way streets | 2,851 pieces. AI traffic does not enter them the wrong way; the car GPS respects them |
| Divided roads | The two carriageways are joined into one game road down the middle |
| Left out | The elevated expressways over the city (I-95, I-395, the Dolphin Expressway and their ramps) and the PortMiami tunnel, because the game has no roads passing over other roads. The MacArthur Causeway's end is connected down to Biscayne Boulevard |
| Street names | On the HUD, on green street-name blades at junctions with lights, and on the pause map when zoomed in |
| Checked real streets | Ocean Drive, Collins Avenue, Brickell Avenue, Biscayne Boulevard, SW 8th Street (Calle Ocho), Flagler Street, MacArthur Causeway, Washington Avenue are all at their real places (1 to 26 m) |

### 3.4 Buildings

| Item | Detail |
| --- | --- |
| Count | 27,015 boxes on about 25,900 real footprints (L-shaped ones split into 2 to 4 boxes), turned to the footprint, cut back from the roads |
| Heights | From the map where it has them; otherwise estimated by neighbourhood and size (towers in Downtown, Brickell, Edgewater; 2 to 4 storey Art Deco on Ocean Drive and Collins; 1 to 2 storey houses round Calle Ocho; warehouses in Wynwood; sheds at the port) |
| Look | The game's existing facade styles chosen by rule: glass towers, Art Deco pastel, stucco, brick, concrete garages, metal sheds |
| Records | Same format the other sessions read (so the 3D kit pieces land on them too), plus `rot`, `name`, and for shops `shopName`, `brand`, `chain` (lower case) for the stores session |

### 3.5 Places, land, port

| Item | Detail |
| --- | --- |
| Named places | 2,660 with name, kind (e.g. `shop:supermarket`, `restaurant`, `hotel`) and brand. Names are lettering only; a hook for the brands session's logos (`globalThis.SBS_LOGOS.logoFor`) is in place but draws nothing unless that session provides it (Needs Discussion) |
| Land | Coast, river and canals, beaches, parks, golf courses, cemeteries, the port, car parks; land 2 to 3 m above the sea behind seawalls; the bay 2 to 4 m deep |
| Trees | The map's 3,694 trees, plus palms in parks and on the beach |
| Port | The map's 14 cranes as gantry cranes; container stacks on the port's open ground |

### 3.6 Things to do in the quarter (added after the old map's, with new ids)

| Item | Added |
| --- | --- |
| Activities | 230 |
| Stunt ramps | 23 |
| Postcards | 66 |
| Hidden packages | 67+ (one on every land square, including Fisher Island) |
| Clothes shops, barbers, tattoo parlours | 12 |
| Body shops | 2 |

## 4.0 Pictures (looked at, full build)

| Picture | What it shows | Judgement |
| --- | --- | --- |
| Ocean Drive, day and night | Low pastel buildings with shop signs on the left, Lummus Park's grass and palms on the right, street lamps | Reads as Ocean Drive |
| Brickell Avenue, day and night | Glass towers both sides, palms, lit windows at night | Reads as Brickell |
| Downtown from the bay | The skyline across the water, the causeway embankment in front | Right shape; heavy haze at Low hides detail |
| Little Havana (Calle Ocho) | A wide street with 2 to 4 storey blocks, shopfronts, parked cars | Plausible; real Calle Ocho is lower, so heights were reduced afterwards |
| Wynwood (NW 2nd Avenue) | Brick and concrete blocks, a crossing, street trees | Plausible |
| MacArthur Causeway | A four-lane road on a grassy embankment over the bay, beaches each side, South Beach on the horizon | Right; the night picture was first black (camera fix made) |

Files: `web/test/shots/miami_low_*.jpg` and `miami_high_*.jpg` (not committed; made by `node web/test/miami.mjs`).

## 5.0 Frame cost, before and after

### 5.1 Draw calls / triangles (lite build, `budget.mjs`, mean of a frame; budgets Low 120 / 400k, High 200 / 1000k)

| View | Low | High |
| --- | --- | --- |
| Downtown Core street, before | 109 / 282k | 150 / 418k |
| Downtown Core street, after | 107–111 / 302–317k | 142 / 427–431k |
| Little Havana street | 44 / 172k | 42 / 190k |
| Brickell street | 59 / 198k | 57 / 235k |
| Ocean Drive | 55 / 217k | 64 / 270k |
| Wynwood street | 50 / 205k | 56 / 242k |

Full build at High, same counter (`counties.mjs --why 1`): Downtown Core street 215 / 505k, Brickell 108 / 291k, Little Havana 103 / 250k.

### 5.2 Other costs

| Measure | Before | After |
| --- | --- | --- |
| Full / lite file size | 46.80 / 6.48 MB | 47.48 / 7.16 MB (+0.68 MB, far under the 15 MB allowance) |
| Time to title, lite / full (Low) | 15.0 / 26.3 s | 16.9 / 27.3 s |
| Memory after start, lite / full (Low) | 307 / 497 MB | 368 / 595 MB (Needs Discussion) |
| Chase view (camera behind the car), Low | 162 / 367k mean | 172 / 418k mean; this view varies a lot with traffic, and was over the call budget before too (Needs Discussion) |
| Longest step of building a Miami chunk | – | 0.14 to 0.27 ms |

Views over budget on the old build stay over: Downtown street worst frame at Low (156 to 158 calls) and High (208 to 212 calls).

## 6.0 Tests (final commit; exit codes)

Run on commit `1106d8c` (all Miami work, README) and, after the last small change (`978c769`: the causeway parapets alone take the corrected collision angle), the node checks and `uicheck.mjs` again. Software rendering, one browser at a time.

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 6.1 | `node web/test/districts.mjs` | 0 | also on `978c769` |
| 6.2 | `node web/test/miami.mjs --node 1` (new) | 0 | real streets at real places, one network, arms, route over the MacArthur; also on `978c769` |
| 6.3 | `node web/test/miami.mjs --quality low` (drive) | 0 | ends 37 m from Ocean Drive via Brickell, Downtown, Watson Island, Star Island, South Beach (see 7.2) |
| 6.4 | `node web/test/miami.mjs` pictures, full build, Low and High | 0 | 24 pictures (causeway retaken after the camera fix) |
| 6.5 | `straight.test.mjs` | 0 | |
| 6.6 | `floor30.test.mjs` | 0 | |
| 6.7 | `reload.mjs` | 0 | |
| 6.8 | `uicheck.mjs` | 0 | failed 3 times in a row with different shooting-feedback checks, then passed twice on `978c769`; on the known-flaky list (the old build passed once in one try) |
| 6.9 | `wave3.mjs` | 0 | |
| 6.10 | `missions.mjs` | 0 | |
| 6.11 | `phone.mjs` | 0 | |
| 6.12 | `property.mjs` | 0 | test updated for the larger map |
| 6.13 | `style.mjs` | 0 | |
| 6.14 | `floorgame.mjs` | 0 | the frame floor still lowers a slow game |
| 6.15 | `bprograms.mjs low` | 0 | |
| 6.16 | `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | |
| 6.17 | `venues.mjs` | 0 | 49 of 49, after two fixes (turned buildings, Miami buildings not used as venues) |
| 6.18 | `activitymap.mjs --strict 1` | 0 | test now counts the Miami squares: Meridian County 109 land squares, no square empty |
| 6.19 | `counties.mjs --quality low`, lite | 0 | |
| 6.20 | `counties.mjs --quality low`, full | 0 | |
| 6.21 | `budget.mjs --quality low,high` | 1 | 3 views over budget; the build before this work is also 3 over (Downtown street worst frames at Low and High, and the chase view) |
| 6.22 | `smoke.mjs` | not run | skipped as instructed |

## 7.0 What could not be verified, and open points

| # | Item | Status |
| --- | --- | --- |
| 7.1 | Real frame rate on the owner's laptop (Intel HD 620) | Not measurable here (software rendering only); judged by draw calls and triangles |
| 7.2 | Driving the whole route on the car's own physics | The simple test autopilot drives only the first ~0.2 km before stopping at tight turns. The test then carries the car along the GPS route. On the way the game put the player out of the car 26 to 36 times, and the test put them back each time (Needs Discussion: may be a real issue when a car is moved by force) |
| 7.3 | Memory: +60 MB (lite) / +100 MB (full) at start | The world's height map now covers the quarter and the sea round it (Needs Discussion) |
| 7.4 | Bridges are solid embankments | Boats cannot pass under the river bridges or causeways; there are no overpasses |
| 7.5 | Miami buildings have no insides when turned off the axes, and none are used as bowling alleys, cinemas or bars | Their venue markers stay as markers (Needs Discussion) |
| 7.6 | Shop catalogues and logos | Hooks only (`chain`, `brand`, `logoFor`); they work once the brands session's branch is merged (Needs Discussion) |
| 7.7 | Coastal ring districts keep their old names | Not replaced, so not renamed (Needs Discussion) |
| 7.8 | AI traffic on one-way streets | Honours them when choosing the next street; cars that turn round or rejoin may still face the wrong way occasionally |
| 7.9 | Building heights where the map has none | Estimated by rule; some blocks are taller or lower than the real ones |

## 8.0 Other fixes made on the way

| Fix | Why |
| --- | --- |
| A causeway's side walls now collide where they are drawn (`world/lots.js`) | They stood across the diagonal MacArthur Causeway. Other turned boxes keep their old collision, so nothing on the old map changes |
| A tree catching fire when no flame slot is free no longer throws an error (`crime/fire.js`) | Found during the drive test |
| Tests updated for the larger map: `property.mjs` (flight drops), `activitymap.mjs` (counts Miami squares) | They hard-coded the old map edge |
| New test `web/test/miami.mjs`; `budget.mjs --at <place>`; `counties.mjs --set miami` | To measure and check the quarter |

## 9.0 Update: merged with `sbs-int-r7` and moved south of the Keys (diff base eb69dc4)

### 9.1 What changed

| # | Item | Result |
| --- | --- | --- |
| 9.1.1 | Merge | `origin/sbs-int-r7` (eb69dc4) merged in; every conflict combined, both sides kept (plan.js, actsites.js, world.js, nav.js, city.js, lots.js, build.mjs, budget.mjs, activitymap.mjs, README) |
| 9.1.2 | Where the quarter is now | Corner at x -5063, z 6600 (was z 1700); `WORLD.z1` 14,200 (6,000 with the Keys alone). It overlaps neither the Keys' zone (x -6900..6200, z -800..6200) nor anything else. Real orientation and 1:1 scale kept |
| 9.1.3 | Why south, not east | The height map and the per-cell maps grow only in z: about 28 MB more than the Keys build. East would have widened every row (about 40 MB) and put the quarter against the Keys' east leg (US-1 at x ≈ 3915) |
| 9.1.4 | Causeways (invented names) | **Sandbar Causeway**, Big Pine Key → Northwest 41st Street, Santa Clara, 2.06 km. **Coral Reach Causeway**, Islamorada's turn → Indian Creek Drive, Mid-Beach, 2.7 km. Both run from Keys land you can drive to (US-1) |
| 9.1.5 | Keys sea floor | The quarter writes its heights, its shallow bay and its "metres inland" only south of z 6200. A deep strait (about 30 m) lies between the Keys' zone and the bay |
| 9.1.6 | Ids | Districts: old 0-38, Keys 39-43, Miami 44-66. Roads: lattice, then the Keys (`keysEdge0`), then Miami (`appendRoads` after `indexBridges`). Activities: three passes, old map → Keys → Miami |
| 9.1.7 | Id check against `sbs-int-r7` | Old map and Keys identical: 447 activities, 39 ramps, 145 postcards, 150 packages. Miami adds about 230 activities, 27 ramps, 65 postcards and 70 packages after them; no repeated ids |
| 9.1.8 | Shop signs | Wired to `data/logos.js`: `logoFor(name)` beside the name while `logosOn()` is true; lettering alone otherwise. No mark is drawn in this branch. The sign atlas is the quarter's own (256 slots), so `SIGN_ROWS` (38) is unchanged |
| 9.1.9 | Fix found by the merge | Miami's map-data bridges were flagged `bridge`, which the Keys code treats as a Keys bridge (built whole, no embankment). Renamed to `overWater` |

### 9.2 Tests on the merged branch

| Test | Exit | Note |
| --- | --- | --- |
| `node web/build.mjs --lite` / full | 0 / 0 | lite 12.9 MB, full 54.4 MB |
| `miami.mjs` (drive) | 0 | The first run failed before the `overWater` fix; after it all checks pass. Route 10.6 km over the MacArthur Causeway, 36 m from Ocean Drive at the end |
| `miami.mjs --drive 0` (pictures, Low / High, day and night) | 0 / 0 | e.g. Ocean Drive Low 88 draws / 270k triangles; Wynwood at night, High, 190 / 500k |
| `keys.mjs` | 0 | |
| `everglades.mjs` | 1 | Flaky on `sbs-int-r7` itself: 2 of 3 runs there failed the same checks ("drove deep into the swamp / stayed on the road", "the alligator bit"). Not caused by this branch (Needs Discussion: owner of the Everglades test) |
| `districts.mjs` | 0 | |
| `reload.mjs` | 0 | |
| `missions.mjs` | 0 | |
| `activitymap.mjs --strict 1` | 0 | |
| `counties.mjs --quality low`, lite / full | 0 / 0 | |
| `stores.mjs` | 0 | |
| `budget.mjs --views swamp --script 1` | 1 | 2 views over budget here and 1 on `sbs-int-r7`: the script's frame-time limits, which vary from run to run. Draws and triangles are within budget; per-frame script time is about the same in both builds |

### 9.3 Open points

| # | Item | Status |
| --- | --- | --- |
| 9.3.1 | At the north edge, the land between Biscayne Bay and Indian Creek (La Gorce, Nautilus) is removed by the converter's edge rule, so the west end of 41st Street there runs over water on an embankment | (Needs Discussion): keep that island in the converter, or leave it out |
| 9.3.2 | In `miami.mjs`, during the rail part of the drive the player is put on foot now and then; the test puts them back in | (Needs Discussion): seen only after the merge; the test passes |
| 9.3.3 | The "Measured" tables in section 5.0 and the README are from before the merge | Not re-measured. Heap and title time will be higher by the Keys' share |
| 9.3.4 | `uicheck`, `wave3`, `phone`, `property`, `style`, `floorgame`, `bprograms`, `crimes` and the node tests were not rerun after the merge | Not in this update's list |
