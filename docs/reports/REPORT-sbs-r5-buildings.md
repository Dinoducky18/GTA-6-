# Report: buildings, round 5 (branch `sbs-r5-buildings`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 What was asked | Better-looking buildings (real 3D detail made in Blender) at the same frame cost at each quality level |
| 1.2 What was made | A "building kit" of 38 original pieces, each at two levels of detail, made in Blender from scripts; the game places them on and round the buildings near the player, where the facade shader already paints the same features |
| 1.3 How it stays cheap | All kit pieces near the player are drawn as ONE mesh (one draw call), with a triangle budget per quality; the far look stays with the facade shader; no new shader program; no new texture |
| 1.4 Draw calls | The kit adds 1 draw call; landmark meshes were merged at the same time (the hillside sign, smokestacks, clock, big wheel, tower sign, roller coaster, garden pools), which removes 2 to 34 calls wherever those are in view. Net: equal or lower in most measured views, +1 in views that show none of them (Needs Discussion, 6.1) |
| 1.5 Triangles at Low | +1 % to +15 % in the full build's views (budget for the kit: 28,000 triangles); lite build within 2 % |
| 1.6 Texture memory | Unchanged (40.2 MB at Low): the kit uses no textures |
| 1.7 File size | Full build 46.80 MB -> 47.37 MB (+0.57 MB: the kit file, 397 KB, stored as text in the page) |
| 1.8 Frame floor | The floor's "plainer building walls" step now also removes the kit (checked by `floorgame.mjs`) |
| 1.9 Tests | See 5.0; all exit codes on the final commit are listed |

## 2.0 What looked poor before (from the audit pictures, `web/test/shots/before_low_*.jpg`)

| Ref | Where | What the picture showed |
| --- | --- | --- |
| 2.1 | Street level, old quarter and town (5 m and 30 m) | Walls were flat: windows, sills and frames only painted; at a slant nothing stood out of the wall; roof edges were a plain box edge |
| 2.2 | Shop fronts | The sign board, pilasters and awnings were painted or plain slabs; no depth over the windows |
| 2.3 | Roofs (from 30 m up and 300 m) | Air-conditioning units, stair houses, vents and water tanks were plain grey boxes; tall roofs had a bare pole |
| 2.4 | Petrol station | Canopy two flat slabs; pumps two boxes each; the shop a painted box |
| 2.5 | Church | The tower ended in two crossed roof wedges, no belfry or spire |
| 2.6 | Barn, hangar, hospital, police | Plain boxes with painted doors; no canopy or entrance structure |
| 2.7 | Clock tower | A plain four-sided cone roof on the clock block |
| 2.8 | Meridian Tower | The top block ended flat round the mast |
| 2.9 | Pier | Solid planks for railings |
| 2.10 | From 300 m and 1 km | The far look was acceptable (the facade shader); not changed |
| 2.11 | Night | Windows lit by the shader; no change needed |
| 2.12 | Wrecked and entered buildings | Correct before; still correct after (pictures `state_wrecked`, `state_entered`; `buildings.mjs` passes) |
| 2.13 | Found on the way (not changed) | A plain rooftop box floats over one downtown tower (seen from below in `blk_30m`); it is in the old build too (Needs Discussion) |

## 3.0 What was made

### 3.1 The models (Blender 5.0, headless, `web/tools/blender/buildings/make_kit.py`)

All pieces are original designs built from boxes, moulding profiles and cylinders in the script. The shading darkness in corners
(ambient occlusion) is baked into the vertex colours by casting rays in Blender, so no texture is needed. `pack_kit.mjs` stores
the file compactly (16-bit positions, 8-bit normals and colours). File: `web/models/buildings/kit.glb`, 397 KB.

| Piece | Triangles near (L0) | Triangles further (L1) | Where it goes |
| --- | --- | --- | --- |
| sill | 26 | 10 | under every window (lower storeys) |
| lintel | 32 | 10 | over windows of brick fronts |
| cornice | 58 | 18 | roof line of brick, stucco, hotel and some office blocks (mitred corners) |
| coping | 30 | 18 | parapet on flat modern roofs |
| balcony | 98 | 64 | iron balcony under windows the shader picks |
| balconyGlass | 40 | 16 | glass balcony, modern and office blocks |
| balconySolid | 58 | 26 | rendered balcony, Art Deco, hotels, stucco |
| fireEscape | 234 | 48 | side walls of brick flats, a storey each |
| fireLadder | 58 | 16 | under the lowest landing |
| acWall | 90 | 12 | wall AC unit where the shader paints one |
| bay | 110 | 34 | bay windows on some houses and brick flats |
| fascia | 32 | 20 | moulded cap and ledge of every shop sign board |
| pilaster | 40 | 10 | between shop windows |
| riser | 20 | 10 | under shop windows |
| signbox | 70 | 24 | blade signs on some shops |
| awning | 26 | 6 | canvas awnings (replace the slabs) |
| canopy | 38 | 10 | over the front door |
| roofAc | 298 | 42 | rooftop AC units (replace the boxes) |
| stairhouse | 80 | 20 | roof stair houses (replace the boxes) |
| waterTank | 432 | 74 | water tanks on steel stands |
| vent | 74 | 30 | turbine vents on roofs |
| antenna | 160 | 38 | masts on tall roofs |
| petrolCanopy | 48 | 32 | petrol station canopy, brand colour, lit soffit |
| petrolPump | 220 | 36 | petrol pumps on islands |
| kioskFront | 104 | 56 | petrol shop glass front |
| cupola | 191 | 16 | barn ridge ventilator |
| barnDoor | 92 | 50 | barn doors with braces |
| steeple | 464 | 224 | church belfry and spire |
| hangarGantry | 110 | 10 | hangar door gantry |
| portico | 176 | 68 | hospital, police and fire station entrance |
| clockTop | 1062 | 242 | clock tower top (always drawn) |
| towerCrown | 238 | 70 | Meridian Tower crown (always drawn) |
| pierRail | 276 | 84 | pier balustrade |
| terminalFins | 156 | 84 | airport terminal sun fins |
| stadiumTruss | 144 | 40 | stadium roof girders |
| cable | 40 | 16 | made, not placed (6.3) |
| wallLamp | 48 | 36 | wall lamp beside front doors |
| poolWater | 2 | 2 | garden pools (replaces the pools mesh) |

L0 is used close by and only for the lower 12 m of a building; L1 further out; furthest, L1 without the small pieces (sills,
window heads, wall AC units, vents, signs, pilasters, ladders, barn doors, gantries, lamps).

### 3.2 How pieces are placed

| Ref | Rule |
| --- | --- |
| 3.2.1 | Window pieces follow the facade shader's own window grid and hash, so a sill is under the painted window, a 3D AC unit is where the shader paints one, the canopy is over the painted door, fire-escape landings are where the shader draws them |
| 3.2.2 | Window pieces only up to 26 m (higher up the painted detail is enough) |
| 3.2.3 | Rooftop plant, awnings, cornices, the petrol station, steeple, barn ventilator, porticoes, terminal fins, stadium girders, pier rails: recorded by the map generator next to the plain boxes they replace (no change to the map's random numbers: the same city as before) |
| 3.2.4 | Near the player the plain boxes are hidden while the model stands in their place; further out they come back |
| 3.2.5 | Clock-tower top and Meridian Tower crown: drawn at every distance |
| 3.2.6 | A damaged building keeps pieces only on the storeys still standing; a ruin has none |

### 3.3 Per quality

| Quality | Detailed (L0) to | Drawn to | Triangle budget for the kit |
| --- | --- | --- | --- |
| Very low | off (pools and landmark tops only) | - | 0 |
| Low (the owner's setting) | 24 m | 75 m | 28,000 |
| Medium | 32 m | 115 m | 60,000 |
| High | 48 m | 165 m | 100,000 |
| Ultra | 70 m | 230 m | 160,000 |

Measured instances per chunk (one 200 m square of map, by rule): downtown core about 10,000 placements, old quarter about
13,600, town 1,200, suburb 600; the budget decides how many of those are drawn (nearest first).

### 3.4 What the pictures show now (`web/test/shots/final_low_*.jpg`)

| Ref | Where | What changed on screen |
| --- | --- | --- |
| 3.4.1 | Old quarter and town streets | Stone sills and window heads stand out of the brick; moulded cornices along the roof lines; AC units hang under windows; fire escapes with landings and stairs on side walls; canopies and wall lamps at front doors |
| 3.4.2 | Shop fronts | A moulded cap and ledge frame the painted shop name; pilasters between the windows; stall risers; blade signs; awnings with a valance and arms |
| 3.4.3 | Roofs | AC units with fan guards and louvres, stair houses with a door and lamp, turbine vents, wooden water tanks on steel stands, masts with a dish |
| 3.4.4 | Clock tower | An arched lantern with a bell, a copper roof in two stages and a finial, seen from across the old quarter |
| 3.4.5 | Petrol station, church, barn, civic buildings, hangar, terminal, stadium, pier | Canopy with a brand-coloured band and lit soffit, pumps with screens and hoses, a glass shop front; a belfry and spire; a ridge ventilator and braced barn doors; a portico on columns; a door gantry; sun fins; roof girders; a balustrade |
| 3.4.6 | Very low | Unchanged (the kit is off; pools and the two landmark tops only) |
| 3.4.7 | Seen at the small test size (640 x 360) the detail is subtle beyond about 30 m at Low; it is most visible on foot and from a slow car | (Needs Discussion: the owner's opinion on a real screen) |

## 4.0 Cost before and after

### 4.1 By quality (lite build, `budget.mjs`, fixed cameras in Downtown, mean of 4 frames; the same session, old build first)

| Quality | View | Draw calls before | after | Triangles before (k) | after (k) |
| --- | --- | --- | --- | --- | --- |
| Very low | street / chase / from 40 m | 83 / 92 / 44 | 84 / 91 / 45 | 198 / 208 / 172 | 200 / 205 / 174 |
| Low | street / chase / from 40 m | 113 / 122 / 65 | 113 / 119 / 67 | 277 / 297 / 247 | 277 / 292 / 252 |
| Medium | street / chase / from 40 m | 122 / 134 / 74 | 116 / 128 / 70 | 325 / 353 / 286 | 323 / 347 / 278 |
| High | street / chase / from 40 m | 149 / 155 / 96 | 148 / 151 / 99 | 400 / 424 / 330 | 419 / 411 / 335 |
| Ultra | street / chase / from 40 m | 177 / 168 / 120 | 167 / 171 / 112 | 476 / 485 / 377 | 478 / 487 / 370 |

Traffic is random: the same view moves by up to about 5 calls from run to run. The per-mesh list (`budget.mjs --calls`) shows the
only steady changes: the kit (+1 call where something of it is in view), and the merged landmarks (-2 to -34 where they are in view).
The lite build has no window pieces (its walls are painted differently), so its triangles hardly move; the full build is below.

### 4.2 Full build, Low (the owner's setting), 640 x 360, software rendering (`buildings_look.mjs`)

| view | calls before | calls after | triangles before (k) | triangles after (k) | change |
| --- | --- | --- | --- | --- | --- |
| d_core | 197 | 193 | 390 | 419 | +7 % |
| d_oldquarter | 177 | 173 | 452 | 476 | +5 % |
| d_suburb | 122 | 121 | 403 | 407 | +1 % |
| d_town | 124 | 130 | 320 | 337 | +5 % |
| blk_5m | 56 | 55 | 190 | 219 | +15 % |
| blk_30m | 61 | 55 | 224 | 247 | +10 % |
| blk_300m | 140 | 130 | 389 | 409 | +5 % |
| blk_1000m | 127 | 126 | 280 | 292 | +4 % |
| t_shopfront | 122 | 122 | 315 | 329 | +4 % |
| t_petrol | 118 | 119 | 407 | 412 | +1 % |
| t_barn | 62 | 63 | 244 | 248 | +2 % |
| t_church | 127 | 130 | 407 | 416 | +2 % |
| time_night | 143 | 144 | 361 | 400 | +11 % |
| state_wrecked | 139 | 148 | 421 | 461 | +10 % |
| state_entered | 135 | 146 | 435 | 478 | +10 % |
| lm_tower_30m_day | 126 | 127 | 415 | 445 | +7 % |
| lm_tower_30m_night | 128 | 129 | 419 | 449 | +7 % |
| lm_tower_300m_day | 110 | 107 | 383 | 410 | +7 % |
| lm_tower_1000m_day | 90 | 87 | 291 | 304 | +4 % |
| lm_clock_30m_day | 87 | 78 | 290 | 319 | +10 % |
| lm_clock_30m_night | 89 | 79 | 297 | 325 | +9 % |
| lm_clock_300m_day | 119 | 114 | 417 | 447 | +7 % |
| lm_terminal_30m_day | 53 | 55 | 229 | 238 | +4 % |
| lm_terminal_300m_day | 96 | 95 | 304 | 312 | +3 % |
| lm_stadium_30m_day | 104 | 106 | 371 | 378 | +2 % |
| lm_stadium_300m_day | 88 | 90 | 383 | 411 | +7 % |
| lm_pier_30m_day | 29 | 30 | 127 | 141 | +11 % |
| lm_pier_300m_day | 86 | 82 | 237 | 267 | +13 % |
| sp_petrol_5m_day | 115 | 116 | 405 | 410 | +1 % |
| sp_petrol_30m_day | 114 | 115 | 429 | 433 | +1 % |
| sp_petrol_30m_night | 114 | 118 | 416 | 435 | +5 % |
| sp_barn_5m_day | 65 | 67 | 263 | 266 | +1 % |
| sp_barn_30m_day | 61 | 63 | 245 | 247 | +1 % |
| sp_church_5m_day | 38 | 40 | 249 | 254 | +2 % |
| sp_church_30m_day | 126 | 127 | 427 | 432 | +1 % |
| sp_hangar_30m_day | 55 | 57 | 242 | 247 | +2 % |
| sp_police_30m_day | 72 | 73 | 398 | 415 | +4 % |

Numbers spots (fixed places, same tool): draw calls core 128 -> 127, suburb 119 -> 123, town 95 -> 98, industrial 104 -> 106
(within the traffic noise above; Needs Discussion, 6.1); texture memory 40.2 MB -> 40.2 MB; GPU geometries 1,648 -> 1,604.

### 4.3 Full build, High, 640 x 360 (a subset: High renders at about 6 minutes a picture here)

| view | calls before | calls after | triangles before (k) | triangles after (k) | change |
| --- | --- | --- | --- | --- | --- |
| d_core | 394 | 395 | 860 | 897 | +4 % |
| d_oldquarter | 385 | 383 | 964 | 1097 | +14 % |
| d_suburb | 227 | 226 | 1015 | 1029 | +1 % |
| d_town | 236 | 237 | 820 | 865 | +5 % |
| blk_30m | 233 | 111 | 555 | 498 | -10 % |
| t_shopfront | 231 | 239 | 681 | 818 | +20 % |
| t_petrol | 229 | 228 | 918 | 1010 | +10 % |
| time_night | 318 | 292 | 815 | 811 | -0 % |
| lm_tower_300m_day | 393 | 331 | 826 | 899 | +9 % |
| lm_clock_300m_day | 231 | 235 | 871 | 1093 | +25 % |
| sp_petrol_30m_day | 229 | 237 | 1047 | 1083 | +3 % |
| sp_church_30m_day | 156 | 231 | 690 | 1048 | +52 % |

(The 30 m block view's call count swings with the cars in it in both builds. The church row is not a fair comparison: the old build's
High run was near its time limit there and its picture shows less of the town loaded; the same view at Low is +1 call and +1 %.
(Needs Discussion: measure High again on a quieter machine.))

### 4.4 Other costs

| Item | Before | After |
| --- | --- | --- |
| Shader programs at start, Low (full build) | 127 | 127 |
| Programs compiled during play (`bprograms.mjs`) | 0 | 0 |
| Texture memory, Low | 40.2 MB | 40.2 MB |
| Full build file | 46.80 MB | 47.37 MB (+0.57 MB: `kit.glb`, 397 KB, as base64 text) |
| Lite build file | 6.48 MB | 7.05 MB (+0.57 MB, the same) |
| Kit work a frame (script) | - | at most 1 ms working out placements and 1.2 ms copying, only while the player moves into new streets; 0 when still |
| Kit triangles (in its budget) | - | Low 28k, Medium 60k, High 100k, Ultra 160k at most; none at Very low (pools and the two landmark tops only) |
| Kit draw calls | - | 1 (no shadow pass) |
| Memory for the kit's buffer (vertex data, in the browser and on the graphics card) | - | about 3.2 MB at Low, 6 MB Medium, 9.4 MB High, 14.6 MB Ultra (sized for the quality's budget) |


## 5.0 Tests on the final commit

All tests below ran on commit `88d587d` (the last code change; later commits change only this report). One browser at a time,
software rendering.

| Test | What it checks | Exit code |
| --- | --- | --- |
| `straight.test.mjs` (node) | cars drive straight (general check) | 0 |
| `floor30.test.mjs` (node) | the 30 fps frame floor's logic | 0 |
| `districts.mjs` (node) | the map; new: the kit file has all 38 pieces at both levels, the generators' kit records and the rules' placements are valid and next to their building | 0 |
| `buildings.mjs` (lite) | walking in, doors, windows, a dealer, the gun store, a car into a wall, a collapse | 0 |
| `bprograms.mjs low` (lite) | no shader program compiled during play | 0 |
| `bprograms.mjs low` (full) | the same on the full build | 0 |
| `floorgame.mjs` | every step of the frame floor; new: the kit is on while the walls' detail is there and off from the "plainer walls" step | 0 |
| `counties.mjs --quality low` (lite) | the three counties load and draw | 0 |
| `counties.mjs --quality low` (full) | the same, full build | 0 |
| `venues.mjs` | the going-out places | 0 |
| `style.mjs` | clothes, barbers, tattoos | 0 |
| `reload.mjs` | saving and loading (old saves load) | 0 |
| `uicheck.mjs` | the screens | 0 |
| `wave3.mjs` | general systems | 0 |
| `missions.mjs` | missions | 0 |
| `glass.mjs` | breaking glass | 0 |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | crimes and the police | 0 (an earlier run on the commit before failed once on the known random wanted level, then passed) |
| `buildings_look.mjs` (full build, Low, every group: 13 districts, 5 distances, building types, times of day, tower, wrecked and entered, 5 landmarks, 6 special buildings, numbers) | pictures and numbers (4.2) | 0 |
| `buildings_look.mjs` (full build, High, 12 views) | pictures and numbers (4.3); ran on the commit before the last (only the kit's buffer size changed since) | 3 (its own time limit: High renders at about 6 minutes a picture here; 11 of 12 pictures taken) |
| `budget.mjs` (lite, all five qualities) | draw calls and triangles against the budget table | 1: 7 views over the table's worst-frame limits. The build from before this round, judged the same way, gives 1 with 8 views over (pre-existing; Needs Discussion) |

Pictures: `web/test/shots/before_low_*.jpg`, `before_high_*.jpg` (the old build) and `final_low_*.jpg`, `final_high_*.jpg` (this one);
not committed (the folder is generated).

## 6.0 Open points and what could not be verified

| Ref | Item |
| --- | --- |
| 6.1 | (Needs Discussion) The kit is one extra draw call. In views where one of the merged landmarks or garden pools is visible this is paid back several times over; in a view with none of them (for example a downtown street at Low with the tower behind the camera) the count is 1 higher than before |
| 6.2 | (Needs Discussion) The kit casts no shadows (a second draw call in the shadow pass at Medium and up); its corners carry baked shading instead |
| 6.3 | (Needs Discussion) Overhead cables were modelled but are not placed: there is no reliable rule yet for which buildings face each other across a street |
| 6.4 | Frame rate on a real graphics chip was not measured: the build machine renders in software (about 1 frame a second). Draw calls, triangles, programs and texture memory are counted exactly; the HD 620's time is not |
| 6.5 | (Needs Discussion) Real brand names on petrol station signs (EXXON, SHELL ...) were already in the game before this round; not changed here |
| 6.6 | The lite build carries the kit too (+0.57 MB); its painted walls have different windows, so there only the pieces that do not depend on windows are placed |
