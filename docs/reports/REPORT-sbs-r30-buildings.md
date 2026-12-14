# Round 30 — Building exteriors (branch `sbs-r30-buildings`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What changed | Buildings near the player now have real 3D window frames, sills, heads, stone ledges, corner piers, AC units, balconies (with plants, bikes and washing), fire escapes, wall satellite dishes, downpipes, gutters, fabric window awnings, side-wall billboards, scaffolds on a few fronts, and more roof gear (condensers, masts, hatches, ducts, vents). Windows look set back into the wall. Walls show dirt under the sills, streaks from the roof, a dirty foot and chipped corners. Lit windows at night show a room; some have blinds, curtains, a TV glow, a person or plants on the sill. |
| 1.2 | Where | Light and Full only. Mini is unchanged: none of the new code runs there (see 4.2.1 and 6.0). |
| 1.3 | Cost | Light and Full at High: +6.3 % frame time (one step of this machine's timer), the same draw calls (241 → 233 Light, 239 → 242 Full), +9 % triangles, graphics memory unchanged (525 → 524 MB Light). Light at Medium: +0.1 %. Light at Low: no change (the new pieces start at Medium). Mini: no change. |
| 1.4 | Pictures | `web/test/shots/r30buildings/`: the same views before and after, by day and at night, in all six cities (see 7.0). |
| 1.5 | Honest verdict | The biggest change is close up, from the street: windows now have depth and frames, walls have AC units, sills, ledges and dirt, and at night the windows look like rooms. From further away the change is small: far buildings are still painted boxes (see 9.3). Light at High is 6.3 % slower here, inside the 10 % limit; at Medium and Low it is not slower. |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | The owner wants the game pushed towards AA-quality visuals. Round 28 (section 9.1 of its report) listed building geometry as not done: window depth, ledges, fire escapes and rooftop plant. |
| 2.2 | Goal: make buildings stop looking like flat, clean, painted boxes, while keeping draw calls, memory and frame time under control. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | 3D detail on walls near the camera: frames, sills, heads, ledges, piers, gutters, downpipes, awnings | Mini (another session is tuning it for 30 fps) |
| 3.2 | Roof gear on flat roofs: condensers, masts with a dish and a red lamp, hatches, duct runs, gooseneck vents (added to the existing tanks, HVAC units and stair houses) | Changing the map itself (`lots.js`): it would have changed Mini's map too |
| 3.3 | Set-back glass, weathering and night rooms in the painted wall shader (Light and Full without the photo pack) | The photo-pack wall shader (`pbr/facade.js`): not changed, it could not be seen here (see 9.2) |
| 3.4 | City flavour for Miami, New York, Atlanta, Los Angeles, Las Vegas and Houston | New downloaded assets: everything is made in code |
| 3.5 | Before/after pictures and timings | Real laptops (see 4.3) |

## 4.0 Assumptions and constraints

### 4.1 Assumptions

| # | Assumption |
|---|------------|
| 4.1.1 | Light and Full on the owner's machine may have the photo texture pack; here they do not. Without it, both draw the painted walls at Medium and above, which is what was measured. |
| 4.1.2 | Detail only needs to be real 3D close up. The building kit already draws its pieces only near the camera, inside a triangle budget per quality, and fades them out with distance. The new pieces use that same system, so their cost is capped the same way. |
| 4.1.3 | Window positions on the painted walls can be read from how the textures are painted (`textures.js`). The 3D frames are placed on those positions, so they sit exactly round the painted glass. |

### 4.2 Constraints kept

| # | Constraint | How |
|---|------------|-----|
| 4.2.1 | Mini unchanged | All new code is behind `!MINI` (`core/edition.js`). In Mini the wall shader gets empty strings in place of the new parts, and the kit is not given the new rules. |
| 4.2.2 | No new npm packages | None |
| 4.2.3 | Original assets only | All 21 new pieces are boxes and prisms made in code (`kit/r30.js`); no pictures or models were added |
| 4.2.4 | Security unchanged | No eval, no new script sources, no network |
| 4.2.5 | No model names in commits, code or docs | Kept |

### 4.3 How the measuring was done

| # | Item |
|---|------|
| 4.3.1 | This machine has no graphics card: Chromium draws in software, so frame times are far longer than on any laptop. Only the before/after difference means anything. |
| 4.3.2 | `web/test/r30buildings.mjs` (new) finds five views by rule in any city: **facade** (a 4+ storey building from across the street), **oblique** (the same front from 3 m, looking along it), **side** (a side wall), **roof** (30 m above the roofs) and **street**. It takes pictures by day and at night, then times 40 frames at each view in a 640 × 360 window. |
| 4.3.3 | Quality is fixed (High, or Low where stated), the frame-rate cap is off, the automatic tuner is held. "Before" is main's build, "after" is this branch's, same machine, run one after the other. |
| 4.3.4 | Graphics memory is the game's own ledger (`render/gpumem.js`): everything the game puts on the graphics card. |

## 5.0 What was changed

| # | Part | File | What it does |
|---|------|------|--------------|
| 5.1 | Painted window table | `web/src/world/kit/r30.js` (new) | For each wall style, where the painted window sits in its bay (width, foot, head). The kit uses it to put sills, frames, heads, AC units, balconies and fire escapes on painted windows. Before, without the photo pack, the kit placed only cornices and copings. |
| 5.2 | 12 new code-made pieces (9 more in 5.7) | `web/src/world/kit/r30.js` | Window jamb and head, string-course ledge (mitred at corners), corner pier, eaves gutter, downpipe in 3 m lengths with bracket, shoe and hopper head, striped fabric window awning, roof hatch, duct run, gooseneck vent. 10 to 72 triangles each. |
| 5.3 | Rules per building and city | `web/src/world/kit/r30.js`, `web/src/world/kit/rules.js` | Which building gets what, by style, its own number and its city (table 5.5). The same building always gets the same pieces. |
| 5.4 | Kit hook-up | `web/src/world/kit/kit.js`, `web/src/world/city.js` | Turns the above on outside Mini, and hands the painted table to the kit when there is no photo pack. |
| 5.5 | City flavour | `web/src/world/kit/r30.js` `FLAVOUR` | See table below. |
| 5.6 | Painted wall shader | `web/src/world/buildings.js` | (a) Set-back glass: the window is drawn 15 cm behind the wall, so its sides, head and sill show at an angle, and the head throws a shadow on the glass; this fades out between 90 and 150 m. (b) Weathering: drips under sills, streaks from the roof edge, a splashed foot, chipped corners, each building its own age. (c) Night: lit windows show a room (back wall, floor, ceiling, sides, lamp falloff); about 28 % have blinds part way down, 27 % curtains in a colour, 7 % a TV's blue light. Only arithmetic, no extra texture reads. |
| 5.7 | Density (owner's later request, via the parent session) | `web/src/world/kit/r30.js`, `web/src/world/buildings.js` | Balcony plants, bikes and washing lines; wall satellite dishes; a billboard high on a side wall of some blocks; pipe scaffolds with a green net up a few fronts; rows of roof condensers and a mast with a dish and a red lamp; at night, a person's outline in some rooms and plants on some window sills. |
| 5.8 | Kit budget | `web/src/world/kit/kit.js` | At High and Ultra the kit's triangle budget is 25 % bigger, and a quarter of it is kept for the simple far level, so the new close-up detail does not take cornices and roof plant away from the rest of the street. At Low and Very low the kit works exactly as before. |
| 5.9 | Numbering fix | `web/src/main.js`, `web/src/world/kit/r30.js` | The new pieces are numbered after every city's own pieces (the map data refers to pieces by number). Found when a first build drew a city piece as an awning. |
| 5.10 | Test | `web/test/r30buildings.mjs` (new) | The pictures and numbers in this report. |

### 5.5 City flavour (share of suitable buildings)

| City | Window awnings (rendered fronts) | Stone ledges (masonry) | Corner piers | Roof ducts | Awning colours |
|------|------|------|------|------|------|
| Miami | 45 % | 35 % | 25 % | 35 % | teal, pink, yellow, blue, mint |
| New York | 6 % | 75 % | 50 % | 30 % | green, black, maroon (plus its own fire escapes, stoops and sidewalk sheds from round 23) |
| Atlanta | 15 % | 55 % | 35 % | 40 % | green, burgundy, navy |
| Los Angeles | 35 % | 30 % | 20 % | 45 % | terracotta, green, gold, red |
| Las Vegas | 40 % | 25 % | 15 % | 60 % | red, gold, blue, grey |
| Houston | 20 % | 50 % | 30 % | 55 % | navy, burgundy, green |

## 6.0 Results: frame time, draw calls, triangles, memory

Median / 90 % / worst frame time in milliseconds over 400 frames (10 views × 40), 640 × 360, software drawing. Draw calls and triangles: average over the 10 views. Memory: the game's graphics-memory ledger at the end of the run.

| Edition, quality | Frame time before | Frame time after | Change (median) | Draw calls before → after | Triangles before → after | Graphics memory before → after |
|---|---|---|---|---|---|---|
| Light, High | 266.7 / 300.1 / 383.3 | 283.4 / 333.4 / 383.4 | +6.3 % | 241 → 233 | 691,310 → 751,637 | 525.2 → 524.1 MB |
| Light, Medium | 149.9 / 183.3 / 200.0 | 150.0 / 183.4 / 216.7 | +0.1 % | 177 → 178 | 442,830 → 494,084 | 417.4 → 419.4 MB |
| Light, Low | 50.1 / 83.3 / 83.5 | 50.1 / 66.7 / 83.4 | 0 % | 116 → 111 | 311,723 → 303,074 | 264.6 → 256.7 MB |
| Full (no pack), Miami, High | 266.7 / 300.1 / 333.3 | 283.4 / 333.3 / 383.4 | +6.3 % | 239 → 242 | 690,492 → 752,256 | 519.7 → 523.7 MB |
| Mini (its own settings) | 33.4 / 50.0 / 66.7 | 33.4 / 50.0 / 66.7 | 0 % | 84 → 84 | 215,537 → 215,632 | 149.3 → 149.1 MB |

| # | Reading |
|---|---------|
| 6.1 | This machine's frame timer moves in steps of 16.7 ms. At High one step is 6 %, so +6.3 % means "one step slower in most views". The true cost may be a little less or a little more. A real laptop would settle it **(Needs Discussion, 9.1)**. |
| 6.2 | Draw calls do not grow: all new pieces go into the building kit's single shared mesh (one draw call whatever the number of pieces). The shader work adds no draw call and no texture. |
| 6.3 | Triangles: the kit now uses up to 126k triangles at High (was 30k), inside its fixed budget. At Medium it uses its old budget (60k), at Low it is as before (8k). |
| 6.4 | Graphics memory: no measurable change (± 5 MB is run-to-run noise in what the game streams). The kit's own buffer is 0.7 MB bigger at High. The 21 new pieces are made in code: no texture or file. |
| 6.5 | Shader programs: the same number (160 at High, 158 at Medium, 138 at Low), so nothing more to compile at start-up. |
| 6.6 | First version measured Light at Low +33 % (50 → 66.6 ms). That was fixed by keeping the kit as before at Low and Very low (5.8); the figure above is after the fix. |
| 6.7 | Per-view figures: `web/test/shots/r30buildings/perf_<edition>_<city>_<quality>_<before|after>.json`. |

## 7.0 Pictures

All in `web/test/shots/r30buildings/`. Single pictures: `<edition>_<city>_<quality>_<view>_<day|night>_<before|after>.jpg`. Side-by-side sheets (before left, after right, all views, day and night):

| # | Sheet | What to look at |
|---|-------|-----------------|
| 7.1 | `sheet_light_miami.jpg` | Facade: framed windows, AC units, sills, a cornice. Night: rooms with blinds, curtains, a TV glow. Roof: rows of condensers and a duct run. |
| 7.2 | `sheet_full_miami.jpg` | As Light (Full without the pack draws the same walls). |
| 7.3 | `sheet_full_newyork.jpg` | Ledges and sills on the rendered blocks; blinds and rooms at night. New York's side view stands close under a shop awning, so it shows less. |
| 7.4 | `sheet_full_atlanta.jpg` | Brick and concrete fronts with ledges, AC units and dishes. |
| 7.5 | `sheet_full_losangeles.jpg` | AC units and frames on the stucco blocks, shop fascias. |
| 7.6 | `sheet_full_lasvegas.jpg` | Roof ducts and condensers, awnings. |
| 7.7 | `sheet_full_houston.jpg` | Concrete fronts with ledges and downpipes. |
| 7.8 | `sheet_mini.jpg` | Mini: the same before and after (proof it was not touched). |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | boot (lite, Light, Mini) | passed (Light: title screen in 20.8 s) |
| 8.2 | firstdrive, 40 s (lite) | passed. First drive: median 5 ms, 4 frames over 50 ms, worst 119 ms, 0 new shader programs. Warm drive: median 5 ms, none over 50 ms, worst 34 ms. (The committed `firstdrive.json` was left as it was.) |
| 8.3 | r25crash, High (lite, Light) | passed (lite: crash steps 4.4, 0.9, 0.7 ms) |
| 8.4 | gl_limits (lite, Light, Mini) | Reports FAILED on all three for one reason only: "the normal maps were not read" (no photo pack here). **Main's own Light build fails the same way** (checked in this round), so this is not new. The Windows limits hold: 157 shaders (Mini 118), at most 8 textures in one (limit 16), at most 194 uniform vectors (limit 1,024; was 166: the +28 is the new per-style window table; Mini stays at 166), 0 programs failed to link with 3 extra varying rows. |
| 8.5 | stores (lite) | all checks passed; no shader compiled by the stores (138 → 138); no page errors |
| 8.6 | `r30buildings.mjs`, 26 runs before and after (Light High/Medium/Low, Full in six cities, Mini) | all ran, no page errors |
| 8.7 | Kit rules in node (all 28 styles, two cities) | no invalid positions; piece counts as expected |

## 9.0 Open questions

| # | Question |
|---|----------|
| 9.1 | Light at High is +6.3 % here, which is one timer step. A short run on a real laptop (the perf session's tools) would give the true figure. If it is too much, the High budget raise (5.8) can be taken back with one number, at the price of fewer buildings with detail. **(Needs Discussion)** |
| 9.2 | The photo-pack wall shader (`pbr/facade.js`, Full and Light with the pack) was not changed: it already paints reveals, sills and AC units, and it could not be seen here (no pack). The new kit pieces (ledges, piers, downpipes, roof gear, dishes, billboards, balcony items) are placed there too; the window frames and awnings are not. This needs a look on the owner's machine. **(Needs Discussion)** |
| 9.3 | Far buildings (past about 150 m) are unchanged: still painted boxes with baked windows. Real depth far away would need a separate far-facade pass (for example, the set-back glass in the far baked squares). Should that be the next round's building item? **(Needs Discussion)** |
| 9.4 | Billboards show blocks of colour, not real adverts. Printed adverts would need an atlas of original artwork. Wanted? **(Needs Discussion)** |
| 9.5 | Turned buildings (most of New York's grid) get all the same pieces, but this test's views prefer square buildings, so New York's pictures show fewer of them. **(Needs Discussion)** whether to add a New York-specific view set. |
| 9.6 | At Medium, about a third fewer buildings carry kit pieces than before (89 against 140), because the nearest ones now carry much more inside the same budget. Medium could get the same 25 % budget raise as High (it measured +11 % with it). **(Needs Discussion)** |

