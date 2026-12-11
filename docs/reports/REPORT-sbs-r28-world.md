# SBS - Sandbox Simulator: Round 28, the world (fuller, more colourful streets; stores with real detail)

Branch `sbs-r28-world`, built on main (merged at the start and again before this report). Written for the owner: plain words, tables first. Every open item carries **(Needs Discussion)**.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Shop windows | Every shop window now shows a real shop behind the glass instead of a dark pane (by day) or one flat colour (at night). There are seven kinds of shop, ceiling lights, posters and OPEN signs. At night most convenience stores and diners stay lit while most other shops are closed and dark. This works in every edition. |
| 1.2 | Street furniture at shops | A-frame boards, café tables with parasols, planters with flowers, newspaper boxes, bike racks with a bike, produce stands, ice chests and barber poles stand outside the shops. Each matches the kind of shop drawn in that window. Mini gets about half as many. |
| 1.3 | Walk-in stores | Stores you can enter are fitted out by kind (convenience, grocery, pharmacy, electronics, petrol-station shop): a wall of lit drinks fridges, candy and magazine racks at the till, a coffee bar, an ice-cream freezer, end displays with signs, baskets by the door, a TV wall, a pharmacy counter, posters. Cafés and diners get a lit menu board, a pastry case, a coffee bar, booths, plants, posters and hanging lamps over the tables. |
| 1.4 | Colour | Two buildings in three are painted one of eight Florida colours (cream, terracotta, sage, sky, salmon, mint, ochre, lilac). The colour grade gains "vibrance": dull colours are lifted more than bright ones, so skin and sky stay natural. |
| 1.5 | Speed (median and worst frame, this test machine) | Mini: median the same (50 ms); worst frame 66.7 → 83.4 ms (one frame). Light: median +8 % (216.7 → 233.3 ms), worst the same. Full: median the same, worst better (350 → 300 ms). See 6.0. |
| 1.6 | Pictures | Before and after, day and night, same places: `web/test/shots/r28world/` (sheets `sheet_mini.jpg`, `sheet_light.jpg`, `sheet_full.jpg`). |
| 1.7 | Honest verdict | Mini changes the most: its shop fronts went from dark glass to lit, varied shops. In Light and Full, the shop fronts near the player already open as real 3D rooms, so there the gain is the street furniture, the café and store fit-outs, and livelier shop windows further down the street. Building details (window depth, ledges, fire escapes, rooftop plant) were not changed this round; see 9.0. |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | The owner: "make the graphic tricks better so that the world looks more full and colorful. Also, make the stores have more detail and stuff because it is bland." |
| 2.2 | Make the streets look lived-in and colourful, and make shops look like real shops, without making Mini slower. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | Shop windows in all three building shaders | Frame-rate work (owned by the perf session) |
| 3.2 | New street furniture at shop fronts | Cars, people, physics (other sessions) |
| 3.3 | Store and café interiors | New downloaded assets: only original shapes made in code |
| 3.4 | Wall paint colours, vibrance | Building geometry (window depth, ledges, fire escapes): not changed this round (9.1) |
| 3.5 | Before/after pictures and frame times per edition | Real laptops (see 4.3) |

## 4.0 Assumptions and constraints

### 4.1 Assumptions

| # | Assumption |
|---|------------|
| 4.1.1 | The shop kind may come from the same per-bay number the facades already use for the awning and the door, so the window, the awning and the street furniture always agree. |
| 4.1.2 | A US street at night: convenience stores and diners mostly open; clothing, electronics, barbers and bakeries mostly closed. |

### 4.2 Constraints kept

| # | Constraint | How |
|---|------------|-----|
| 4.2.1 | No new npm packages | None |
| 4.2.2 | Original assets only | Everything is built from boxes and cylinders in code, or worked out in the shader; no pictures or models were added |
| 4.2.3 | Security unchanged | No eval, no new script sources, no network, CSP untouched |
| 4.2.4 | Shared files touched lightly | `render/grade.js`: one uniform and four lines. The rest is in world and building files. |
| 4.2.5 | No model identifiers in commits, code or docs | Kept |

### 4.3 How the measuring was done

| # | Item |
|---|------|
| 4.3.1 | This machine has no graphics card: Chromium draws in software. Frame times are much longer than on any laptop. Only the before/after difference is meaningful, and single runs swing by about 10 %. |
| 4.3.2 | `web/test/r28world.mjs` stands at four views (street, shop fronts, near shop front, the store) by day and at night, in a 640 × 360 window. It counts 40 frames at each, 320 in all, and reports the median, 90 % and worst frame-to-frame time. The automatic settings tuner is held, and Mini's frame-rate guard is held at its top step, so both runs draw the same. |
| 4.3.3 | "Before" is main's own build of each edition; "after" is this branch's build. Both were measured in the same run, one after the other. |
| 4.3.4 | The photographic texture pack could not be downloaded here (its host answered error 521). The "Full" measured here is the Full build without its pack, which draws the painted facade like Light at Medium. **(Needs Discussion, 9.2)** |

## 5.0 What was changed

| # | Part | File | What it does |
|---|------|------|--------------|
| 5.1 | Shop window | `web/src/world/shopwin.js` (new) | Works out per pixel what a shop pane shows: the room's back wall, sides, floor and ceiling, plus up to three things inside (shelf aisles, a clothes rail, display tables, a counter with stools, barber chairs, a cake counter) and a window display (mannequins, a stack of drinks, a big screen). Also ceiling strip lights, posters, a sale poster and a neon OPEN sign on the glass, and opening hours. Arithmetic only, no texture reads, and only on shop glass. |
| 5.2 | The three building shaders use it | `world/buildings.js` (painted facade: Mini's Modern look, Light and Full without the pack at Medium+), `world/facadeplain.js` (Low and Very low), `world/pbr/facade.js` (the photographic facade) | Shop glass shows the room through it; the glass's painted colour no longer covers it. |
| 5.3 | Street furniture | `world/lots.js` (`shopDress`, eight new prop kinds), `world/props.js` (`shopProp`, shapes and collisions) | Placed in each shop bay by its kind, at the end away from the door and within 1.6 m of the wall. Each kind is one instanced draw when in range. Breakable like other street props; planters are heavy. |
| 5.4 | Store interiors | `world/interiors/props.js` (cooler, checkout, candy, coffeebar, freezer, magrack, endcap, baskets, techtable, tvwall, rxcounter, menuboard, pastrycase, pendant), `world/interiors/floorplan.js` (`fitShop`, `shopKind`, café part of `dining`) | Furnished by the store's kind: a chain's own kind when a real chain took the building, else by the building's number. The fridges and freezer keep the "cold drinks" menu; the till and counter work as before. |
| 5.5 | Wall paint | `world/buildings.js` | Eight paint colours on render, hotel, house, modern, office and concrete walls (full strength on render and houses, softer on offices). Brick, glass, sheds and shop fronts keep their own colours. |
| 5.6 | Vibrance | `render/grade.js` | Strongest by day, less at sunset, a little at night; reduced under cloud and rain. |
| 5.7 | Test | `web/test/r28world.mjs` (new) | The pictures and frame times in this report. |

## 6.0 Frame time per edition (median / 90 % / worst, ms; 320 frames each; software drawing)

| Edition | Before (main) | After (this branch) | Draw calls before → after | Triangles before → after |
|---|---|---|---|---|
| Mini | 50 / 50.1 / 66.7 | 50 / 50.1 / 83.4 | 70 → 73 | 186,679 → 188,651 |
| Light | 216.7 / 300 / 433.4 | 233.3 / 316.7 / 433.4 | 274 → 266 | 900,235 → 624,840 |
| Full (no pack) | 216.7 / 266.7 / 350 | 216.7 / 250 / 300 | 256 → 257 | 673,788 → 632,819 |

| # | Reading |
|---|---------|
| 6.1 | Mini: no change to the median. One frame of 83.4 ms in the night store view, against 66.7 ms before; all other views have the same worst frame. Mini's frame rate is capped at 30 frames a second, and on this machine it sits at 50 ms either way. Whether Mini still holds at least 27 fps on the Dell Latitude 3120/3190 needs a real-laptop check. **(Needs Discussion, 9.3)** |
| 6.2 | Light: median +8 %, which is within this machine's 10 % swing but may be real. Draw calls and triangles went down, which points to noise rather than new load. **(Needs Discussion, 9.4)** |
| 6.3 | Full: no slowdown. |
| 6.4 | Per-view figures: `web/test/shots/r28world/perf_<edition>_<before|after>.json`. |

## 7.0 Pictures

All in `web/test/shots/r28world/`. Names are `<edition>_<view>_<day|night>_<before|after>.jpg`. Views: street, shops, shopnear, store, inside, counter.

| # | Sheet | What to look at |
|---|-------|-----------------|
| 7.1 | `sheet_mini.jpg` | The shop fronts: dark glass before; after, a TV wall, a bakery with a chalk board, a pharmacy, ceiling lights, a café table with a parasol outside. Warmer paint on some walls. |
| 7.2 | `sheet_light.jpg` | Newspaper boxes, A-frame boards and an ice chest outside the shops. The café counter now has a lit menu board and coffee machines, and lamps hang over the tables. |
| 7.3 | `sheet_full.jpg` | As Light. |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | `cities.test.mjs` (node, all five cities' map content with the new street furniture) | passed |
| 8.2 | boot (lite, Mini, Light) | passed (title screen in 25 to 27 s) |
| 8.3 | gl_limits (lite, Mini, Light) | Reports FAILED on all three for one reason only: "the normal maps were not read: the game did not start at the quality asked for". **Main's own Light build fails the same way** (the photographic pack is not here), so this is not new. The Windows limits themselves hold: 157 shaders, at most 8 textures in one (Windows allows 16), 166 uniform vectors at most (1,024), and with 3 extra varying rows each, 0 of 157 failed to link. |
| 8.4 | firstdrive, 40 s (lite) | First drive: median 9 ms, 11 frames over 50 ms, worst 195 ms, 0 new shader programs. Warm drive: median 8 ms, none over 50 ms, worst 33 ms. (The committed `firstdrive.json` was left as it was.) |
| 8.5 | stores (lite) | all checks passed; no shader compiled by the stores; no page errors |
| 8.6 | streetlook, city at 5 m and 30 m, day and night (lite) | ran: 72 to 89 draws, 179k to 208k triangles, 420 props drawn; shader programs 138 at the start and 138 at the end |
| 8.7 | `r28world.mjs` before/after, all three editions | ran, no page errors |

## 9.0 Open questions

| # | Question |
|---|----------|
| 9.1 | Building realism (window depth, ledges, AC units, fire escapes, rooftop plant, facades by district) was not changed this round: the time went on shops, which the owner called "bland". The building kit already adds balconies, fire escapes and AC units where it is loaded. Should this be the next round's world item? **(Needs Discussion)** |
| 9.2 | The photographic facade (Full with its pack, HD) got the same shop windows, but could not be seen here because the pack could not be downloaded. It needs a look on the owner's machine. **(Needs Discussion)** |
| 9.3 | Mini on the real school laptop: a short drive past shops to confirm at least 27 fps. The perf session's tools can do this. **(Needs Discussion)** |
| 9.4 | Light's median +8 % on this machine: noise or real? A second run, or a run on a real laptop, would settle it. **(Needs Discussion)** |
| 9.5 | In Mini, the test could not get a picture from inside the store: the store was not furnished in time from where the test stands, so the "inside" pictures look through the building. The store furnishing is the same code as Light's, which works. The test, not the game, may be at fault, but this is not proven. **(Needs Discussion)** |
| 9.6 | Opening hours at night are a fixed share per kind of shop, not real hours by the clock. Should shops follow the in-game hour (for example, open 7 am to 9 pm, convenience 24 hours)? **(Needs Discussion)** |
