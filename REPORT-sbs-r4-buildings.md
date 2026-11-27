# Report: buildings round (branch `sbs-r4-buildings`)

The owner said "the buildings aren't detailed". This report says what was found, what was changed, what it
costs, and what could not be checked. Pictures are in `web/test/shots/` (named below); the test that takes
them is `node web/test/buildings_look.mjs` (full build needed).

## 1.0 Summary

| Item | Result |
| --- | --- |
| Cause of the complaint | The walls are drawn well, but every building of a style looked the same (19 distinct looks in 300 m of Downtown), glass was drawn too dark to catch the sky, and the small things that make a wall read as a building were missing: entrances, plinths, trim, air-conditioning units, downpipes, balconies, shop names, painted roofs. Far towers were plain boxes with no windows, dark at night. The lowest quality level also loaded the biggest textures by mistake (a bug, section 2.3) |
| What was done | Detail worked out in the shader per pixel from each building's own numbers (nothing is stored, no new texture, no new draw call, no new shader program), switched by quality (Very low 1, Low 2, Medium and High 3) and taken away by the frame floor; real awnings and roof props as a few more instances in an existing field; windows and night lights on the far skyline; the Very low texture bug fixed |
| Facade looks in a 300 m disc of Downtown | 19 before, 214 after (over five 200 m chunks round Downtown and the Old Quarter: 41 and 33 before, 578 and 2003 after, section 5.0) |
| Draw calls | Unchanged: 121.8 before, 119.4 after (mean of 34 views at Low, 800 x 450); the budget test, 4 qualities x 3 views, differs by at most 11 in either direction (traffic and people coming and going), none from the buildings |
| Triangles | +0.6 % (mean of the same 34 views at Low); Downtown +3.3 %, a suburb street +0.4 %, the small town +1.7 %, the Rustbelt -1.2 %; the budget test is within -4 % and +2 % |
| Shader programs | 128 before and after (full build); none compiled in play (`bprograms.mjs`, exit code 0) |
| Texture memory | Very low 214 MB -> 40 MB (bug fixed), Low 37 -> 40 MB (+3 MB: brick and the roads at 512 px), Medium 131 MB and High 215 MB unchanged |
| Cost of the wall detail itself | In software rendering the same view at detail 0, 1, 2 and 3 differs by less than the noise of the measurement (section 4.4). Not measurable on a real graphics chip here (section 7.0) |
| Tests | Every named test passes on the final commit except `style.mjs` and `stutter.mjs`, which fail on one random check each (the build before the work fails the same way), and the script-time budget, which was over before and is over after; exit codes in section 6.0 |

## 2.0 Audit

### 2.1 How

The full build (`node web/build.mjs`, 46.7 MB, with the asset pack) was played in Chromium with software
rendering at 800 x 450. For each quality (Very low, Low, Medium, High) a fresh game was started with that
quality set from the first frame and pictures were taken (street level in thirteen kinds of place, a block from
5, 30, 100, 300 and 1000 m, a tower from its foot and whole, a shop front, house, petrol station, barn, church,
noon, dusk, night, rain, a wrecked building, an entered building). Every picture was looked at. The "before"
pictures are `web/test/shots/base_low_*.jpg` (Low, the owner's most likely level; the first audit pass,
`audit_low_*.jpg`, is the same code); the "after" pictures are `final_low_*.jpg` (Low), `after_verylow_*.jpg`,
`after_medium_*.jpg`, `after_high_*.jpg` (High: three views at 640 x 360, software rendering at High took five minutes a picture). Before pictures at the other three qualities were not taken: the walls are the
same shader at every quality, and what differs (texture size, shadows, resolution, draw distance, skyline) is listed in the table.

### 2.2 What was missing or wrong, and at which quality

(Y = seen at this quality; - = not applicable; "already fine" rows are things the brief listed that were found present.)

| No. | Finding | Very low | Low | Medium | High | Picture (before) | Fixed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2.2.1 | Every building of a style has the same wall colour (only a brightness figure varied); the same window frames, glazing and trim: 19 looks in 300 m of Downtown, 7 in a suburb street | Y | Y | Y | Y | `base_low_d_core`, `d_oldquarter`, `d_suburb` | Yes (wall colour: Very low and up; frames, glazing: Low and up) |
| 2.2.2 | Glass is drawn dark (a metal's reflection is tinted by the albedo, which was 0.35 of the tint): windows and shop glass do not catch the sky; blinds drawn in a share of the panes of glass towers read as pale noise | Y | Y | Y | Y | `base_low_blk_30m`, `blk_300m`, `tower_whole` | Yes (Low and up) |
| 2.2.3 | No entrance on offices and flats (doors only on shop fronts and houses); no plinth, no dark corners where walls meet, no string courses, no downpipes, no air-conditioning units | Y | Y | Y | Y | `base_low_blk_100m`, `d_oldquarter` | Yes (plinth and corners: Very low and up; the rest: Low and up) |
| 2.2.4 | Shop fronts: a plain coloured fascia with no name, awnings painted flat on the wall, dark glass | Y | Y | Y | Y | `base_low_t_shopfront`, `d_core` | Yes (lettering and glass: Low and up; awning slabs: every level) |
| 2.2.5 | Flat roofs: coping and felt only from above; sheds, hangars and factories have no roof props at all (a share of 20 % of buildings had a prop in the Rustbelt, 4 % on the farm land) | Y | Y | Y | Y | `base_low_blk_1000m`, `tower_whole` | Yes (painted roofs: Low and up; real props: every level) |
| 2.2.6 | Far towers (the skyline, drawn beyond the draw distance) are plain flat boxes: no windows, no lit windows at night | no skyline is drawn at all (`farLite`) | Y | Y | Y | `base_low_time_skyline_night` | Yes (Low and up) |
| 2.2.7 | Barns show pale yellow patches like rust (the photograph's weathered planks under a red tint); sheds look camouflaged by orange rust over blue-grey metal | Y | Y | Y | Y | `audit_low_t_barn`, `base_low_d_industrial` | Yes |
| 2.2.8 | Walls repeat at one scale and look soft: Low's textures are colour only at 256 px, no normal maps (Medium 512 px with normal maps, High 1024) | Y | Y | less (512 px colour, normal maps 256) | no (1024 px for the most-seen sets, normal maps 512) | `base_low_blk_100m` | Partly: the brick and road set is 512 px at Low and Very low (+3 MB); the rest of the wall sets stay at 256 px (a cost in memory and in samples per pixel that Low cannot afford) (Needs Discussion) |
| 2.2.9 | The lowest level draws the biggest textures: Very low fell through the texture table to tier 2 (214 MB of textures against Low's 37 MB; the same normal and roughness maps as High's) | Y | - | - | - | numbers in 4.3 | Yes, a bug (section 2.3) |
| 2.2.10 | Houses are simple boxes: three windows, no trim | Y | Y | Y | Y | `base_low_t_house` | Partly: corner boards, fascia board, window headers, chimneys on a third more houses (Low and up); no real porches or dormers beyond what the generator already had |
| 2.2.11 | A building turns into a plain box too near | not found | not found | not found | not found | `base_low_blk_5m` to `blk_1000m` | Nothing to fix: near buildings keep windows, sills and reveals to the end of the draw distance; the plain box stage is the far skyline (2.2.6), now with windows |
| 2.2.12 | Window depth (reveal), sills, lintels (brick), a room behind each pane, rails on hotel windows, door handles on shop doors, coping, cornice slabs, stair houses, water tanks, antennas | - | - | - | - | `base_low_*` | Already fine; left as it was |
| 2.2.13 | Not done: bay windows, real balcony and fire-escape geometry (they are painted, Medium and High), stairs outside, cables, graffiti, a porch and dormers for houses beyond the generator's own, a petrol station's glass front still reads as an open box from the front | Y | Y | Y | Y | `final_low_t_petrol` | No (Needs Discussion) |

### 2.3 A bug found on the way: Very low loaded Medium-and-above textures

`textureTier(settings)` (`assets/textures.js`) looked the quality up in a table that had no `verylow`, so Very low
fell to the default, tier 2: 1024 and 512 pixel maps with normal and roughness maps. Measured (`textureMB` of
`buildings_look.mjs`): 213.7 MB at Very low, 37.2 MB at Low, 130.7 MB at Medium, 215 MB at High. It now uses Low's tier 0 (40.2 MB).
(Needs Discussion: if the owner's machine runs Very low, walls and roads will look softer than before and the picture will
cost less memory and bandwidth. It was not measured on a graphics chip.)

## 3.0 What changed

| No. | Change | Files | Quality | Costs per frame |
| --- | --- | --- | --- | --- |
| 3.1 | Wall colour by building, dark corners, stone plinth; barns painted | `world/pbr/facade.js` | Very low and up | a few multiplies per pixel on walls |
| 3.2 | Frame colour, glazing, string courses, air-conditioning units, downpipes, house trim, shed and hangar kerb and stripe, glass towers in four glass colours with fewer blinds, brighter glass | `facade.js` | Low and up | per pixel on walls, branch on a uniform |
| 3.3 | Entrance doors (leaf, handle, transom, step, canopy) on the face nearest a street, where the interior cuts its door | `facade.js`, `interiors/layout.js frontFace`, `interiors/registry.js`, `lots.js faceToStreet` | Low and up | per pixel on one bay |
| 3.4 | Shop names on fascias, shadow under the fascia, glass that mirrors the sky | `facade.js` | Low and up | per pixel on shop fronts |
| 3.5 | Painted roofs (felt seams, skylights, air-conditioning pads, vents, a hatch) | `facade.js` roof | Low and up | per pixel on roofs |
| 3.6 | Balconies under some windows of flats; fire escapes on brick flats | `facade.js` | Medium and High | per pixel on walls |
| 3.7 | Awning slabs over shop-front pavements (one box a bay, the bays where the shader paints one) | `lots.js awnings` | every level | instances in the plain field |
| 3.8 | Roof props: fan cowl, vent stack on 55 % of flat roofs, stair-house door, ridge vent and two ventilators on sheds, a chimney on a third more houses | `lots.js`, `lots_county.js` | every level | instances in the plain field |
| 3.9 | Far skyline: window panes, a third lit at night, each tower its own brightness | `world/pbr/far.js`, `farring.js` | Low and up | per pixel on the skyline |
| 3.10 | The frame floor's fifth step ("fewer trees, grass, street furniture and plainer building walls") sets the detail to 0 | `core/floor.js`, `game/game.js`, `world/city.js` | floor | a uniform |
| 3.11 | Very low uses Low's texture tier; tier 0's brick and road set is 512 px | `assets/textures.js` | Very low, Low | memory |
| 3.12 | `buildings_look.mjs` (pictures, numbers, generator numbers in node) | `web/test/buildings_look.mjs` | - | - |

Detail is a number of the facade material (`uDetail`, 0 to 3): `qualityOf` gives 1, 2 or 3, `game.applySettings` sets 0 when the
floor has taken its fifth step, `city.setQuality` writes it. The same shader program serves every level; nothing is compiled when it
changes (checked by `floorgame.mjs`: the ladder's "wall detail" column goes 3, 3, 3, 3, 3, 0 ... and back to 3 at level 0).

## 4.0 Cost, before and after

All counts are from software rendering (no graphics chip here); draw calls, triangles, programs and memory do not depend on the machine.

### 4.1 Draw calls and triangles

| Level | View | Draw calls before | after | Triangles before (k) | after (k) | Programs before | after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Very low | street | 108 | 111 | 216 | 216 | 125 | 125 |
| Very low | chase | 122 | 114 | 265 | 255 | 125 | 125 |
| Very low | high | 66 | 66 | 179 | 182 | 125 | 125 |
| Low | street | 146 | 153 | 292 | 298 | 128 | 128 |
| Low | chase | 157 | 158 | 369 | 364 | 128 | 128 |
| Low | high | 100 | 99 | 258 | 263 | 128 | 128 |
| Medium | street | 169 | 158 | 347 | 344 | 154 | 154 |
| Medium | chase | 173 | 167 | 433 | 422 | 154 | 154 |
| Medium | high | 102 | 99 | 283 | 287 | 154 | 154 |
| High | street | 207 | 204 | 457 | 465 | 156 | 156 |
| High | chase | 201 | 206 | 488 | 498 | 156 | 156 |
| High | high | 141 | 141 | 352 | 355 | 156 | 156 |

(`node web/test/budget.mjs --html <full build>`, 480 x 270, mean of the frames of each view; the differences in draw calls are traffic and people
coming and going, the buildings add none.) The counties views (`counties.mjs --quality low`, full build): draw calls 183, 204, 253, 89, 48, 57, 172, 125, 256, 116
after against 181, 210, 253, 89, 48, 57, 170, 115, 257, 114 before; triangles within -4 % and +3 %; JS heap 497 MB both.

On the 34 pictures of the audit at Low (800 x 450): mean draw calls 121.8 before, 119.4 after; mean triangles 326 k before, 328 k after (+0.6 %).
The same four views (the browser's count in a 300 m disc, `numbers`, Low): Downtown 195 calls / 369 k triangles before, 198 / 381 k after; a suburb street 123 / 378 k, 124 / 380 k; the small town 125 / 314 k, 131 / 320 k; the Rustbelt 107 / 237 k, 101 / 234 k. Plain boxes in the disc: 1545 -> 2320, 1912 -> 2078, 2047 -> 2156, 237 -> 237. The awnings and
roof props are instances (plain boxes of 12 triangles): in the generator's numbers the plain boxes of five 200 m chunks round Downtown went from 3809 to 5638, the Old Quarter
from 5373 to 7960, a suburb from 6765 to 7315, the farm land 1252 to 1261.

### 4.2 Programs

| What | Before | After |
| --- | --- | --- |
| Shader programs at the start, full build, Low | 128 | 128 |
| Compiled during play (shop at night, dealer, gun store, window, wall, fire, grenade), full build | 0 | 0 (`bprograms.mjs`) |
| The same, lite build | 113, 0 | 113, 0 |

### 4.3 Texture memory (`textureMB` of the numbers; the ledger of `textures.js`)

| Level | Before | After |
| --- | --- | --- |
| Very low | 213.7 MB | 40.2 MB |
| Low | 37.2 MB | 40.2 MB |
| Medium | 130.7 MB | 130.7 MB |
| High | 215 MB | 215 MB |

No texture was added for the detail (all of it is worked out in the shader); the +3 MB at Low is the brick and road set at 512 px.

### 4.4 Frame time, script time and build time

| What | Before | After |
| --- | --- | --- |
| Wall detail: the same view drawn at detail 0, 1, 2, 3 (software, ms a frame, best of two rounds), Low, Downtown | 1274 (0) | 1394 (1), 1395 (2), 1295 (3) |
| The same, a suburb street | 1184 (0) | 1238 (1), 1196 (2), 1240 (3) |
| The same at Very low, Medium, High (Downtown) | 1000, 3366, 1726 at detail 0 | 1074 / 1020 / 1008, 3400 / 3278 / 3200, 1735 / 1699 / 1893 at 1 / 2 / 3 |
| Generator: one 200 m chunk (node, ms, mean of nine places) | 0.3 to 1.5 | 0.3 to 1.4 (the same within noise) |
| Title screen, full build, Low (s) | 28.3 | 24.9 |
| Script time of the game's own work in a frame, Low (budget.mjs --script 1, full build, 1500 frames, nothing drawn): median / 99 % / frames over 8 ms a minute / worst | 2.9 ms / 12.9 ms / 114 / 58.5 ms | 2.4 ms / 11.4 ms / 76 / 56.0 ms |
| The same, High | 3.2 ms / 15.8 ms / 172 / 49.1 ms | 3.6 ms / 12.8 ms / 127 / 54.5 ms |
| The side of a building the street is nearest (the door's side) | (new) | set while the lot is built (a few comparisons a building); the first version asked the road network once per building at chunk add, up to 12 ms for a chunk, and was replaced |

In software rendering the shader's work is the frame's time, so the first rows are the best available measure of what the detail costs; the spread between the four levels
is as large as the noise (a run to run difference of about 8 %), and does not rise with the level: no cost could be shown. What the HD 620 does with it is not measured (section 7.0).

## 5.0 Checks (numbers printed by `buildings_look.mjs`)

| Check | Before | After |
| --- | --- | --- |
| Distinct facade looks in a 300 m disc, Downtown / suburb street / small town / Rustbelt (the browser's count) | 19 / 7 / 23 / 11 | 214 / 60 / 120 / 88 |
| Distinct facade looks over five 200 m chunks round nine places (generator), style and brightness only / with the new variation | 41 / 33 / 22 / 13 / 23 / 27 / 6 / 24 / 25 (core, Old Quarter, Rustbelt, suburb, village, town, farm, Bayfront, beach) | 578 / 2003 / 292 / 215 / 475 / 157 / 24 / 772 / 621 |
| Share of buildings with a roof prop (a box or tank on the roof, chimney, vent), same nine places | 0.81 / 0.58 / 0.20 / 0.33 / 0.87 / 0.61 / 0.04 / 0.99 / 1.00 | 0.82 / 0.58 / 0.27 / 0.51 / 0.90 / 0.72 / 0.16 / 0.99 / 1.00 |
| Share with any roof feature (a prop or a gable roof) | 0.99 / 1 / 0.93 / 1 / 1 / 0.99 / 1 / 0.99 / 1 | 0.99 / 1 / 0.93 / 1 / 1 / 0.99 / 1 / 0.99 / 1 |
| Windows to a facade (median; Downtown / Old Quarter / Rustbelt / suburb / town) | 15 / 9 / 21 / 6 / 6 | the same (window positions are the interiors' and are not changed) |
| Texture memory added | - | 3 MB at Low (brick, roads), none for the detail; Very low -173 MB |
| Draw calls added per quality | - | 0 at Very low, Low, Medium and High (4.1) |
| A wrecked building looks right | - | `final_low_state_wrecked.jpg`, `after_verylow_` and `after_medium_state_wrecked.jpg`: after two blasts the building is opened (its own real door and window openings), panes are broken and wall sections cracked; the rest of the walls keep their paint |
| An entered building looks right | - | `final_low_state_entered.jpg`, `after_verylow_` and `after_medium_state_entered.jpg`: the player inside a supermarket (floor, shelves, ceiling lights, the street through the glass); `buildings.mjs` (doors, walk, dealer, gun, window, collapse) passes |

## 6.0 Tests on the final commit

The source of the game has not changed since commit `Buildings: rust on sheds as streaks` (the lite and full builds used below were built from it); later commits are the test, the README, the pictures and this report.

| No. | Test | Build | Exit code | Result |
| --- | --- | --- | --- | --- |
| 6.1 | `buildings.mjs` | lite | 0 | all checks passed (walk, doors, portal, memory, dealer, gun, window, car, collapse, till and safe) |
| 6.2 | `bprograms.mjs low` | lite / full | 0 / 0 | 113 / 128 programs at the start, +0 in a shop at night, a dealer, the gun store, a window, a wall, a fire, a grenade |
| 6.3 | `districts.mjs` | none (node) | 0 | all checks passed |
| 6.4 | `counties.mjs --quality low` | lite / full | 0 / 0 | the ten views drawn; full build numbers in 4.1 |
| 6.5 | `budget.mjs` (every level, three views) | lite | 0 | every view within its budget; on the full build (4 levels, one commit earlier, shader only changed since): 0 |
| 6.6 | `budget.mjs --script 1` (the game's own time in a frame, full build) | before / after | 1 / 1 | over budget before the work (2 views: Low and High) and after (1 view); the numbers are in 4.4 and are on a machine that was busy with other work: no regression, a failure that was there before |
| 6.7 | `reload.mjs` | lite | 0 | passed |
| 6.8 | `wave3.mjs` | lite | 0 | 26 of 26 checks |
| 6.9 | `uicheck.mjs` | lite | 0 | passed |
| 6.10 | `style.mjs` | lite | 1 | one check failed, "a keeper remarks on an expensive outfit": the keeper's greeting is picked at random from five lines and only one of them contains a word the check looks for. The build before the work: passed once, failed twice; after: failed four times, always that one check. A flaky check, not the buildings (Needs Discussion: the check should look for any of the keeper's lines) |
| 6.11 | `floorgame.mjs` | lite | 0 | all checks pass; the new "wall detail" column goes 3 (levels 0 to 4), 0 (5 and up), and back to 3 at level 0 |
| 6.12 | `floor30.test.mjs` | none (node) | 0 | all checks pass |
| 6.13 | `device.test.mjs` | none (node) | 0 | passed |
| 6.14 | `stutter.mjs --quality low,high` | lite | 1 | first run: "low, on foot (city): the longest frame 62.3 ms (45)"; second run: "soft cars' bodies: the longest frame 9.1 ms (8 allowed)"; both known flaky (README: occasionally over 8 ms). The build before the work crashes in the same place on the `high` leg: "TypeError: Cannot read properties of null (reading 'place')" (stutter.mjs moveTo). `stutter.mjs --quality low` on the final build: exit 0 and 0 (1 % low 18.6 and 21.0 ms, no shader program compiled in play); before: 1 (soft cars 8.4 ms, then the same TypeError) |
| 6.15 | `buildings_look.mjs` (the new test) | full | 0 | the pictures and numbers of this report |
| 6.16 | `smoke.mjs`, `crimes.mjs`, `phone.mjs` | - | not run | the brief says to skip them |


## 7.0 What could not be verified, and open questions

| No. | Item |
| --- | --- |
| 7.1 | Real graphics hardware: nothing here runs on an Intel HD Graphics 620 or any graphics chip. Frame times above are software rendering. The shader adds per-pixel work (a few more branches and a handful of texture-free calculations on walls and roofs, a window grid on the far skyline); on a chip bound by fill rate or by texture reads it could cost a little, on one bound by draw calls (the HD 620's reported limit) it should cost nothing. The frame floor's fifth step takes it away. (Needs Discussion: have the owner check the frame counter at Low and Very low before and after) |
| 7.2 | The Very low texture fix (2.3): the picture is softer, memory is 173 MB lower. Not measured on the owner's machine (Needs Discussion) |
| 7.3 | The detail at Very low is deliberately small (wall colour, corners, plinth; barns painted); Very low draws no far skyline (existing `farLite`), so night lights on far towers start at Low |
| 7.4 | Balconies and fire escapes are painted, not geometry, and only at Medium and High; a fire escape does not exist when a building is opened or wrecked (the real walls take over) |
| 7.5 | The painted entrance of an office or a block of flats is in the place the interior cuts its door (same function), but if that face is blocked (another building or a fence in front) the interior picks the next face and the painted door stays where it was (Needs Discussion: rare) |
| 7.6 | The "before" pictures were taken at Low only; the "after" pictures at Very low, Medium and High were taken on the build before the last small changes (house trim, rust on sheds, front face set while the lot is built); no setting differed |
| 7.7 | `style.mjs` and `stutter.mjs` results: see section 6.0 (flaky checks, compared with the build before) |
| 7.8 | Not done: bay windows, outside stairs, cables, real balconies, shop-front glass that reads as glass on the petrol station, textures sharper than 256 px for the rest of the wall sets at Low |

## 8.0 Where to look

| What | Where |
| --- | --- |
| The pictures | `web/test/shots/` (`base_low_*` before at Low; `final_low_*`, `after_verylow_*`, `after_medium_*`, `after_high_*` after) |
| The test | `node web/test/buildings_look.mjs [--q verylow,low,medium,high] [--groups gen,districts,distance,types,time,tower,state,numbers] [--html ...]`; `NH_SRC=<web/src of another checkout>` with `--groups gen` for the generator numbers of that checkout |
| README | `web/README.md`, "The buildings' walls, roofs and skyline: detail by quality" |
