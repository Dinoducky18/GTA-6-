# Round 30 — Building exteriors (branch `sbs-r30-buildings`)

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What changed | Buildings near the player now have real 3D window frames, sills, heads, stone ledges, corner piers, AC units, balconies, fire escapes, downpipes, gutters, fabric window awnings and roof gear (hatches, ducts, vents). Windows look set back into the wall. Walls show dirt under the sills, streaks from the roof, a dirty foot and chipped corners. Lit windows at night show a room, and some have blinds, curtains or a TV glow. |
| 1.2 | Where | Light and Full only. Mini is unchanged: none of the new code runs there (see 5.6). |
| 1.3 | Cost | __COST__ |
| 1.4 | Pictures | `web/test/shots/r30buildings/`: the same views before and after, by day and at night, in all six cities (see 7.0). |
| 1.5 | Honest verdict | __VERDICT__ |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | The owner wants the game pushed towards AA-quality visuals. Round 28 (section 9.1 of its report) listed building geometry as not done: window depth, ledges, fire escapes and rooftop plant. |
| 2.2 | Goal: make buildings stop looking like flat, clean, painted boxes, while keeping draw calls, memory and frame time under control. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | 3D detail on walls near the camera: frames, sills, heads, ledges, piers, gutters, downpipes, awnings | Mini (another session is tuning it for 30 fps) |
| 3.2 | Roof gear on flat roofs: hatches, duct runs, gooseneck vents (added to the existing tanks, HVAC units and stair houses) | Changing the map itself (`lots.js`): it would have changed Mini's map too |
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
| 4.2.3 | Original assets only | All 12 new pieces are boxes and prisms made in code (`kit/r30.js`); no pictures or models were added |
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
| 5.2 | 12 new code-made pieces | `web/src/world/kit/r30.js` | Window jamb and head, string-course ledge (mitred at corners), corner pier, eaves gutter, downpipe in 3 m lengths with bracket, shoe and hopper head, striped fabric window awning, roof hatch, duct run, gooseneck vent. 10 to 72 triangles each. |
| 5.3 | Rules per building and city | `web/src/world/kit/r30.js`, `web/src/world/kit/rules.js` | Which building gets what, by style, its own number and its city (table 5.5). The same building always gets the same pieces. |
| 5.4 | Kit hook-up | `web/src/world/kit/kit.js`, `web/src/world/city.js` | Turns the above on outside Mini, and hands the painted table to the kit when there is no photo pack. |
| 5.5 | City flavour | `web/src/world/kit/r30.js` `FLAVOUR` | See table below. |
| 5.6 | Painted wall shader | `web/src/world/buildings.js` | (a) Set-back glass: the window is drawn 15 cm behind the wall, so its sides, head and sill show at an angle, and the head throws a shadow on the glass; this fades out between 90 and 150 m. (b) Weathering: drips under sills, streaks from the roof edge, a splashed foot, chipped corners, each building its own age. (c) Night: lit windows show a room (back wall, floor, ceiling, sides, lamp falloff); about 28 % have blinds part way down, 27 % curtains in a colour, 7 % a TV's blue light. Only arithmetic, no extra texture reads. |
| 5.7 | Test | `web/test/r30buildings.mjs` (new) | The pictures and numbers in this report. |

### 5.5 City flavour (share of suitable buildings)

| City | Window awnings (rendered fronts) | Stone ledges (masonry) | Corner piers | Roof ducts | Awning colours |
|------|------|------|------|------|------|
| Miami | 45 % | 35 % | 25 % | 35 % | teal, pink, yellow, blue, mint |
| New York | 6 % | 75 % | 50 % | 30 % | green, black, maroon (plus its own fire escapes, stoops and sidewalk sheds from round 23) |
| Atlanta | 15 % | 55 % | 35 % | 40 % | green, burgundy, navy |
| Los Angeles | 35 % | 30 % | 20 % | 45 % | terracotta, green, gold, red |
| Las Vegas | 40 % | 25 % | 15 % | 60 % | red, gold, blue, grey |
| Houston | 20 % | 50 % | 30 % | 55 % | navy, burgundy, green |

__RESULTS__
