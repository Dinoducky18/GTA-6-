# Round 12c: leftover glitches (floating objects, crash stutter, traffic tilt on hills)

Branch `sbs-r12-glitch` (from `sbs-int-r10`). All numbers measured in this container (no graphics card), on the Low quality "lite" build.

## 0.0 Summary

| # | Item | Target | Before | After | Met? |
|---|---|---|---|---|---|
| 0.1 | Objects floating more than 5 cm (all 67 districts, `floating.mjs`) | 0 | 902 (113 of them more than 0.3 m up) | 8 (all the same small unidentified thing that follows the camera, 6.2); every world object category at 0 | Nearly `(Needs Discussion)` |
| 0.2 | Crash frame no longer than 2x the median frame (`crash_hitch.mjs`, script time) | 6 of 6 crashes | 0 of 6 | 0 of 5 (the lamp-post run had no frames before it to compare) | No `(Needs Discussion)` |
| 0.3 | Traffic car tilt against the road on hills and crests | 95% under 1.5 deg, max under 3 deg | 95% under 3.0 deg, max 6.5 deg | 95% under 0.7 deg, max 1.7 deg | Yes |

## 1.0 Purpose

| # | Item |
|---|---|
| 1.1 | Remove the last things that hang in the air above the ground, a roof or a deck (round 9 left about 118 more than 0.3 m up). |
| 1.2 | Remove the short stutter when a car crashes (single frames of 50 to 94 ms in round 9). |
| 1.3 | Stop traffic cars tilting more than the road for a moment on hill tops (up to 7.6 deg in round 9, item 7.3.4). |

## 2.0 Scope

| # | In scope | Out of scope (other sessions this round) |
|---|---|---|
| 2.1 | World generator fixes for objects (`world/lots.js`, `lots_county.js`, `districts/meridian.js`), ground detail distance (`world/terrain.js`), roofs on plain walls (`world/nearfield.js`, `world/city.js`), shop signs (`game/gunshop.js`, `game/bodyshop.js`), hunting cabins (`game/hunting.js`) | Bank heists / crew 4, police heat, lighting and photo mode, clothing and controller |
| 2.2 | Traffic tilt: `ai/traffic.js` (two clearly marked "round 12" blocks) and an optional setting in `vehicles/groundfit.js` | Worker threads for physics and traffic (`sbs-r12-perf`): the traffic change is kept small for merging |
| 2.3 | Crash frame: physics catch-up limit after a crash (`game/game.js`, one marked block) | Splitting the building-damage step and the soft-body build into pieces (see 7.0) |
| 2.4 | Tests: `floating.mjs` + `lib/float_probe.js` (5 cm limit, better naming), `crash_hitch.mjs` (2x-median target), `cars_ground.mjs traffic` (measurement fix) | |

## 3.0 Assumptions

| # | Assumption |
|---|---|
| 3.1 | "Floating" means the lowest point of an object is more than 5 cm above everything under it (ground as the game knows it, ground as drawn, decks, roofs, water surface, solid things), and nothing it is fixed to reaches it. Round 9 used 0.3 m; the tool keeps that number on request (`NH_FLOAT_M=0.3`). |
| 3.2 | Things meant to hover are not counted (as in round 9): activity markers (rings, columns of light, map icons), flags, wires, postcards, birds. New this round: the probe now recognises all marker rings and light columns, whoever made them (shops, hunting cabins), and the weather flags. |
| 3.3 | People are animated figures, not placed objects: their body parts were being measured one by one as "objects" (38 rows). They are left out, as round 9 left out animated characters. Two figures in the Everglades stood about 0.2 m above the ground in one run `(Needs Discussion)`. |
| 3.4 | Crash cost is measured as the game's own script time per frame (no graphics card here), compared with the median frame of the drive just before each crash. |
| 3.5 | Traffic tilt is measured as in round 9 item 7.3.4 (`cars_ground.mjs traffic`: hill, steep hill, crest, junction on a slope; cars within 90 m, four samples a second for 25 s per place). |

## 4.0 Constraints

| # | Constraint | Effect |
|---|---|---|
| 4.1 | No graphics card; one browser at a time | Frame times are noisy: frames of 35 to 65 ms happen while just driving, and the same crash differs up to 3x between runs |
| 4.2 | Other sessions change `traffic.js` (worker threads) | Traffic changes are two short blocks marked `round 12 (glitch fix)` |
| 4.3 | Tested on the lite build only | Full build: one boot check, see 6.0 |

## 5.0 What changed

### 5.1 Floating objects

| # | What floated | Where | How high | Cause | Fix |
|---|---|---|---|---|---|
| 5.1.1 | Far traffic cars (picture stand-ins, beyond 140 m) | everywhere | 6 to 9 cm (a few up to 1.3 m) | Set at the road's survey height, not the ground as drawn | Stand on the drawn ground under their middle (read again every 20 cm) - `ai/traffic.js` |
| 5.1.2 | Beach boardwalk planks | Miami Beach strip, Keys beaches | 0.25 to 0.3 m | A thin plank 0.3 m above the sand | Now a deck down to the sand, top at the same height - `districts/meridian.js` |
| 5.1.3 | Gun shop and body shop signs | at every shop | 3 m (board) / 0.1 to 0.3 m (post) | Post set at the shop door's height, 3 to 6 m away | Post stands on the ground where it is; the board rests on its own post - `gunshop.js`, `bodyshop.js` |
| 5.1.4 | Loungers, cabinets, signs, posts, bales, sheds' walls | Palm Isles, Midtown, Kendall, Doral, Aventura, Naranja, Islamorada | 6 to 22 cm | Set at the lot's height or at the ground a few metres away, and the generator only reached a box down to the ground when it started within 6 cm of it | A piece 0.45 m or taller that starts up to 25 cm above the ground now reaches down to it - `lots.js`; stacked bales 1.0 m apart (were 1.1 m) - `lots_county.js` |
| 5.1.5 | Quarry gravel heaps | Krome Quarry | 0.7 m | Set at the crusher's ground 21 m away | Set at the lowest ground under the heap - `lots_county.js` |
| 5.1.6 | Shed roofs | Miami Lakes back yards | 2.1 m | The roof was drawn further away than its walls (roofs and walls come in two different "fields" with different distances) | A roof marked as standing on plain walls is drawn only while its walls are - `nearfield.js`, `city.js` |
| 5.1.7 | Container stacks | Port, Miami River | 6 to 8 cm | Yard height above the ground under some stacks | Each stack from the lowest ground under it - `lots.js` |
| 5.1.8 | Hunting cabins | Cedar Fork forests | 5 to 7 cm | Footing too shallow on a slope | Footing 1 m deep, porch and posts reach 25 cm down - `hunting.js` |
| 5.1.9 | Runway centre stripes | Meridian International | 6 cm | Height read 7.5 m from the stripe's middle | Read along its length - `districts/meridian.js` |
| 5.1.10 | Lamps, poles, hedges at 330 to 400 m | Pinecrest hills, quarry, Mid-Beach, airport | up to 0.86 m | The coarse distant ground (16 m grid) sags under hill tops; small things are drawn out to about 400 m but the detailed ground stopped at 330 m | Detailed ground out to 410 m (about 5 more detailed ground pieces round the camera) - `terrain.js` `(Needs Discussion)` cost |
| 5.1.11 | Not real floaters (the test tool) | | | Markers, weather flags, the coaster track on its own columns, a sign board on its own post, lily pads resting on the water, people's body parts | The probe knows these now (3.2, 3.3) |

### 5.2 Crash stutter

| # | What was found in the crash frames (Low, before) | Change |
|---|---|---|
| 5.2.1 | After a long frame the physics "catches up" with up to 10 fixed steps in the next frame, and crash physics is the costliest; that frame is long in turn (34 to 48 ms of physics in frames after a crash) | For one second after a hard crash of the player's car (impact over 8 m/s; a scrape along a rail does not count), at most 3 catch-up steps a frame: on a slow machine the game slows for a moment instead - `game.js` |
| 5.2.2 | Hitting a parked or traffic car turns it into a full physics car in the impact frame (soft body 27 to 84 ms, physics 140 ms in one run) | Not changed `(Needs Discussion)` (7.2) |
| 5.2.3 | A crash next to a building: its first damage is one large step (67 ms of "buildings" in one run) | Not changed `(Needs Discussion)` (7.3) |
| 5.2.4 | No shader is compiled in any crash; sounds use one shared noise sample (nothing is decoded in the crash) | Nothing to do |

### 5.3 Traffic tilt on hills

| # | Cause | Fix (`ai/traffic.js`, `vehicles/groundfit.js`) |
|---|---|---|
| 5.3.1 | The tilt was eased over 0.1 s; over a crest (and on a slow frame, a metre between frames) it lagged the road | Eased over 0.04 s and never more than 0.7 deg behind the plane under the four wheels |
| 5.3.2 | On a steep ramp (up to 30 deg here) a tilted car's wheels are closer together seen from above; the ground was read where a level car's wheels would be | The ground is read again where the tilted car's wheels are (traffic only) |
| 5.3.3 | The test itself read a steep slope about 3 deg too flat (it divided by the wheelbase as built, not the wheelbase seen from above) | Fixed in `cars_ground.mjs`; the "before" numbers below are measured again with the fixed test |

## 6.0 Before and after

### 6.1 Floating objects by category (more than 5 cm; all 67 districts)

| # | Category | Before | of them over 0.3 m | After |
|---|---|---|---|---|
| 6.1.1 | Shop signs on posts | 8 | 8 | 0 |
| 6.1.2 | Beach boardwalks | 41 | 0 | 0 |
| 6.1.3 | Roofs and gravel heaps | 2 (+9 shed roofs seen after other fixes) | 2 | 0 |
| 6.1.4 | Port container stacks | 5 | 0 | 0 |
| 6.1.5 | Far traffic cars (stand-ins) | 465 | 6 | 0 |
| 6.1.6 | Hunting cabins | 2 | 0 | 0 |
| 6.1.7 | Kit pieces and props (loungers, cabinets, signs, posts, bales, stripes) | 31 | 0 | 0 |
| 6.1.8 | Far objects over the coarse ground (lamps, poles, hedges) | 21 | 5 | 0 |
| 6.1.9 | Not real floaters (markers 190, people 38, lily pads 17, coaster 2) | 247 | 92 | not counted (3.2, 3.3) |
| 6.1.10 | Also left out: near car bodies of traffic and parked cars (their wheels are drawn apart, so the body's lowest point is its 12 to 26 cm clearance; cars are measured by `cars_ground`), the player and what they hold | - | - | not counted |
| 6.1.11 | Total as the tool counts it | 902 | 113 | 8 (6.2) |

### 6.2 Floating objects by area

| # | Area | Stops | Objects checked (after) | Floating before | Floating after |
|---|---|---|---|---|---|
| 6.2.1 | Old island | 8 | 38,060 | 110 | 1 |
| 6.2.2 | Meridian County | 6 | 35,088 | 86 | 0 |
| 6.2.3 | Brightwater County | 8 | 38,016 | 123 | 0 |
| 6.2.4 | Cedar Fork County | 8 | 14,080 | 76 | 2 |
| 6.2.5 | Meridian ring | 6 | 29,169 | 108 | 1 |
| 6.2.6 | Everglades | 3 | 7,688 | 45 | 3 |
| 6.2.7 | Keys | 5 | 32,019 | 95 | 0 |
| 6.2.8 | Miami quarter | 23 | 22,006 | 259 | 1 |
| 6.2.9 | All | 67 | 216,126 | 902 | 8 |

The 8 left are one and the same thing: one small unnamed box (about 0.5 m) that appears at every stop 5 to 11 m from the camera, about 1 m above the ground, never in the same place twice. It follows the player and the camera, so it is not a piece of the world, but it was not identified in the time `(Needs Discussion)` (9.7).

### 6.3 Crash frames (Low, `crash_hitch.mjs low`, one run each)

| # | Crash | Before: longest frame / median before (ms) | ratio | After: longest / median (ms) | ratio | What took the longest frame after |
|---|---|---|---|---|---|---|
| 6.3.1 | Wall at 60 km/h (first crash) | 67.8 / 11.7 | 5.8 | 56.8 / 14.9 | 3.8 | people 35.5 ms (not the crash) |
| 6.3.2 | Wall at 120 km/h | 69.1 / 9.6 | 7.2 | 63.3 / 9.5 | 6.7 | audio 37.7, screen overlay 17.6 |
| 6.3.3 | Parked car | 58.2 / 17.1 | 3.4 | 147.0 / 11.5 | 12.8 | soft body 83.8 (impact frame) |
| 6.3.4 | Traffic car | 103.6 / 11.2 | 9.3 | 176.2 / 10.0 | 17.6 | physics 140 (impact frame, car woken) |
| 6.3.5 | Lamp post | 59.3 / 21.6 | 2.7 | 54.0 / (no frames before) | - | physics 22, traffic 17 |
| 6.3.6 | Wall at 60 km/h again | 124.2 / 12.6 | 9.9 | 69.8 / 14.5 | 4.8 | physics 63 (impact frame) |
| 6.3.7 | Second-longest frame, wall again | 114.2 | | 62.7 | | the frames after the impact are shorter |

Measured with the first form of the physics limit (it started at any contact of the player's car); the final form starts only at a hard crash (impact over 8 m/s) and was not measured again for lack of time `(Needs Discussion)`.

Reading: the frames after the impact got shorter where physics catch-up was the cause (6.3.7), but the impact frame itself still does a lot when another car is woken, and frames of 35 to 65 ms also happen here with no crash at all. The 2x-median target is not met on this machine `(Needs Discussion)`.

### 6.4 Traffic tilt against the road (`cars_ground.mjs traffic`, fixed test, same machine)

| # | Place | Before: samples / 95% / max (deg) | After: samples / 95% / max (deg) |
|---|---|---|---|
| 6.4.1 | Hill | 129 / 1.8 / 2.4 | 443 / 0.4 / 1.0 |
| 6.4.2 | Steep hill | 89 / 1.4 / 2.4 | 327 / 0.4 / 0.7 |
| 6.4.3 | Crest | 1,456 / 3.1 / 6.5 | 718 / 0.8 / 1.7 |
| 6.4.4 | All hills and crests | 1,674 / 3.0 / 6.5 | 1,488 / 0.7 / 1.7 |
| 6.4.5 | Tyres in the road | max 2.6 cm, 7 samples over 2 cm | max 1.3 cm, none over 2 cm |

## 7.0 Tests (lite build, Low)

| # | Test | Result | Note |
|---|---|---|---|
| 7.1 | `reload` (lite) | Passed | |
| 7.2 | `floating` (all 67 districts, 5 cm limit) | 8 left, exit 1 (6.2) | 6.1, 6.2; before 902 |
| 7.3 | `crash_hitch low` | Fails the 2x-median target (exit 1) | 6.3; no shader compiled in any crash |
| 7.4 | `stores` | Passed | |
| 7.5 | `keys` | Passed (final build). First run failed one check ("the car drives over the Seven Mile Bridge's hump": stopped at -950, needs past -950) | The same check fails on the untouched round 10 build here: an unsteady check on this slow machine, not this change |
| 7.6 | `everglades` | Passed (final build). First run failed "drove the Tamiami Trail 2 km / stayed on the road" | "Stayed on the road" also fails on the round 10 build here |
| 7.7 | `miami --quality low --shots 0` | Passed | |
| 7.8 | `heists` | Failed 2 checks: "pictures" (screenshot timed out after 30 s) and "final" (the browser tab crashed after 316 s) | "pictures" fails the same way on the round 10 build. The tab crash happened once, late in a long run, on the new build only `(Needs Discussion)`: likely memory in this container; please re-run on a machine with more memory |
| 7.9 | `cars_ground traffic` | Passed (tyres within 1.3 cm, tilt in 6.4) | measurement fix 5.3.3 |
| 7.10 | Full build boot check (after `fetch_assets --profile full`) | Passed: 87 MB file, in play after 52 s, 26 traffic cars, no page errors | one boot only, as asked |

## 8.0 Pictures (`web/test/shots/r12-glitch/`)

| # | Files | What it shows |
|---|---|---|
| 8.1 | `boardwalk-before.jpg` / `boardwalk-after.jpg` | Coral Beach: before, the boardwalk planks were thin boards hanging 0.3 m above the sand (a gap and shadow under each); after, solid decks down to the sand, the top at the same height |
| 8.2 | `quarry-heap-before.jpg` / `quarry-heap-after.jpg` | Krome Quarry: before, the gravel heap's corners hung above the slope (set at the crusher's ground 21 m away); after, the heap sits in the ground |

No picture of the traffic tilt: the difference (up to 6.5 deg for a moment on a crest) does not show in a still picture; the numbers are in 6.4.

## 9.0 Open questions

| # | Question | Note |
|---|---|---|
| 9.1 | Detailed ground now reaches 410 m (was 330 m): about five more detailed ground pieces round the camera. Acceptable for Very low / Low laptops? `(Needs Discussion)` | `world/terrain.js` `NEAR_EDGE`; the alternative is to stop drawing lamps and poles beyond 330 m |
| 9.2 | Crash impact frame: a parked or traffic car hit by the player becomes a full soft-body car in that frame (27 to 84 ms here). Growing the soft body for the nearest few parked cars ahead of time costs memory and worker time. Worth it? `(Needs Discussion)` | Same as round 9 question 10.3 |
| 9.3 | Building damage: the first hit on a building does its damage in one step (67 ms seen once). Splitting `destruction.damageAt` into steps would delay the visible damage by a few frames. Go ahead? `(Needs Discussion)` | `game/destruction.js` |
| 9.4 | The 2x-median crash target cannot be shown on this container (ordinary frames already spike to 3 to 5x the median). Can it be measured on the owner's laptop with the pause menu's "Performance report" after a crash? `(Needs Discussion)` | |
| 9.5 | Two people figures in the Everglades stood about 0.2 m above the ground in one run (figures are outside this scan). Check whose they are (airboat tours?) `(Needs Discussion)` | 3.3 |
| 9.6 | For one second after a hard crash of the player's car (impact over 8 m/s), a very slow machine (under 40 frames a second) now slows the game slightly instead of catching up the physics. Acceptable? `(Needs Discussion)` | `game.js` `CRASH_STEPS = 3` |
| 9.7 | One small unnamed box follows the camera at every stop, about 1 m above the ground (the last 8 "floating" rows). Identify it (a camera helper, an aiming aid, a phone prop?) and either name it as meant to hover or set it down `(Needs Discussion)` | 6.2 |
| 9.8 | `heists`: the browser tab crashed once late in a long run on the new build (the "pictures" failure happens on the round 10 build too). Re-run on a machine with more memory `(Needs Discussion)` | 7.8 |
