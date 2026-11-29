# SBS round 9, piece 4: fixes for what the owner reported (branch `sbs-r9-fixes`)

What the owner said, in their words: "There are random things that float in the air." and "The game stutters
for a second when you crash and the cars lean."

## 1.0 Purpose

| # | Item | Status |
| --- | --- | --- |
| 1.1 | Find and fix everything that hangs in the air with nothing under it, everywhere on the map | Done for the causes found: 854 floating things before, 23 after, over 67 districts and 210,666 objects (7.1); after physics 6 of 18 things in the air before, 0 after |
| 1.2 | Find and remove the crash stutter (target: no crash frame over 50 ms of script time, no shader compiled in a crash) | Partly: no shader is compiled in any crash (Low and Ultra); one cause of a 51 ms crash frame removed; some crash frames still reach 50 to 94 ms here (see 6.0) `(Needs Discussion)` |
| 1.3 | "The cars lean" (the owner: "as I am driving straight, it leans") | Fixed: the soft-body car's tie rods bent for good under ordinary steering, so after one steer it kept turning and leaning with the wheel let go; now under 0.5 deg at 50 and 100 km/h for six models (7.3). 150 km/h is unsteady on this machine `(Needs Discussion)` |
| 1.4 | Regression | One test fails on this branch (Everglades drive, 9.2.8, cause not found) and five were not run `(Needs Discussion)` | see 9.2 |

## 2.0 Scope

| # | In scope | Out of scope (other sessions this round) |
| --- | --- | --- |
| 2.1 | Heights of placed things: `world/lots.js`, `world/districts/*` (builders of the map), `world/plan.js` (ground height), `world/terrain.js` (ground mesh detail), rooftop flags (`game/weather/wxgame.js`) | View culling (`world/stream.js`, `farcull.js`, city pools), branch `sbs-r9-view` |
| 2.2 | The crash path: debris of knocked-down props (`game/debris.js`), shed car parts (`game/carfx.js`), crash damage to buildings (`game/destruction.js`) | Far trees, impostors, building kit, car and people detail levels, branch `sbs-r9-lod` |
| 2.3 | New tests `web/test/floating.mjs` (+ `web/test/lib/float_probe.js`) and `web/test/crash_hitch.mjs` | Renderer and near-detail shaders (`web/src/render/*`), branch `sbs-r9-detail`; slow motion and heists UI, branch `sbs-r9-cine` |

No file owned by another session was changed.

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | "Floating" means the bottom of a thing is more than 0.3 m above everything under it (ground, road, bridge deck, roof, another solid part), and it is not fixed to a pole, wall or arm that touches it. |
| 3.2 | Things that float on purpose are not counted: the postcards to collect, the big wheel's gondolas, flags (cloth on its pole), wires between poles, traffic-light heads under their arms, wall signs and neon, birds, mission markers. |
| 3.3 | This container has no graphics card. "Script time" (the game's own work per frame, in milliseconds) and "shader programs compiled" are measured, not frames per second. A real laptop GPU can add costs this machine cannot show (texture upload, driver work). |
| 3.4 | The owner plays at Low or Medium on a laptop; the tests were run at Low (and Ultra for the crash test). |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | Software rendering: one frame takes about a second to draw here | Crash tests draw a tiny picture (480 x 270) so that shader compiles are still caught; numbers vary 2-3x from run to run on this shared machine |
| 4.2 | Nothing may lower the frame rate on a real GPU | The only drawing cost added is the detailed ground mesh out to 330 m (about 4 more ground pieces of 8,192 triangles each, see 5.4) and a few extra posts and legs |
| 4.3 | One browser at a time, about 3 to 4 hours | The regression list was run in one queue; see 8.0 for what finished |

## 5.0 What was wrong and why

### 5.1 Floating objects: the causes

| # | Cause (plain language) | Where | Examples seen | Fix |
| --- | --- | --- | --- | --- |
| 5.1.1 | The game worked out the ground's height by blending the four corners of each 4 m square, but the ground is drawn as two triangles per square. On a steep bank the two differ by up to 0.8 m, so things set on the "blended" ground stood in the air over the drawn one. | `world/plan.js` `heightAt` | Utility poles on Everglades road embankments, lamps, benches and hydrants on the Pinecrest hills | `heightAt` now gives the height of the drawn triangle (the same split as `terrain.js`). The old blend stays for the map's own making. |
| 5.1.2 | Boxes and posts standing on the ground were set at the height of their middle. On a slope one end was in the air (a 17.9 m hedge on a hillside: 2.3 m). | `world/lots.js` `plain()`, `cyl()` (used by every district builder) | Hedges, fences, low walls, planters, poles | A piece standing on the ground now reaches down to the lowest ground under its corners; a piece longer than 8 m on a slope is laid as steps of about 4 m, each on its own ground. |
| 5.1.3 | The ground further than about 240 m is drawn with a coarse 16 m mesh that can be 2 m off the real ground; lamps and poles are drawn out to 420 m on top of it. | `world/terrain.js` | Lamps and poles standing in the air at 330 to 380 m | The detailed mesh is now used for every ground piece with any part within 330 m (before: only when its centre was within 420 m). |
| 5.1.4 | Missing support: a part was placed without the post, leg or arm that holds it. | district builders | see 5.2 | Posts, legs and arms added (5.2). |
| 5.1.5 | Placed from the building's unturned corner: on a turned building the rooftop flag pole stood beside the roof. | `game/weather/wxgame.js` (rooftop flags) | Flag poles up to 28 m in the air | The corner is turned with the building. |

### 5.2 Floating objects: the missing supports found by the scan

| # | Thing | Area | Count in the scan (before) | Fix |
| --- | --- | --- | --- | --- |
| 5.2.1 | Grey street boards 0.4 m up with no legs | City pavements (old island, Miami) | 479 | Two legs |
| 5.2.2 | Basketball backboards 0.4 m away from their pole, no arm | Suburbs (Brightwater County) | 120 | An arm from pole to board |
| 5.2.3 | Stilt houses: front deck with no posts under its outer edge, and the "stair" as one board 1.2 m up in the air | Keys | 110 | Two posts under the deck; the stair is now five steps down to the ground |
| 5.2.4 | Conch houses: porch floor 0.35 m up in the air; Duval Street balcony rail floating over the balcony floor | Key West | (part of 5.1.2) | Porch skirted to the ground; balcony posts run up to the rail |
| 5.2.5 | Picnic shelters: roof and table top with no posts or legs | Key Largo park; Everglades picnic spots | 6 | Four posts, two trestles |
| 5.2.6 | Overhead pipes across industrial yards 4 m up, nothing under them | Medley, Opa-locka, Little River | 16 | Trestles every 8 m |
| 5.2.7 | Elevated-rail station canopies 3 m above the platform, no columns | Station on the elevated line | 3 | A row of columns per platform |
| 5.2.8 | Container-crane trolley hanging 0.8 m under the boom | Seaport | 13 | Trolley moved up to run under the boom |
| 5.2.9 | Beach volleyball posts set at the net's centre height on a sloping beach | Coral Beach, the Keys | 2 | Each post from the sand under it |
| 5.2.10 | Rooftop flag poles beside turned buildings | Town centres | 3 poles (flag cloth counted apart) | see 5.1.5 |

### 5.3 Things after physics

| # | Problem | Fix |
| --- | --- | --- |
| 5.3.1 | A knocked-down lamp or post came to rest by its foot only: on a slope its top hung in the air downhill (or sank uphill). | Once it stops, it is laid along the ground between its two ends (`game/debris.js`). |
| 5.3.2 | A door, bonnet or bumper that came off rested by its hinge point, not its lowest corner: it could stand in the air or half in the road. | It meets the ground by its lowest corner and lies flat when it stops (`game/carfx.js`). |
| 5.3.3 | Ground that streams in later or changes detail: the coarse mesh under small things (5.1.3); the ground under everything now has the same height in the game and on screen (5.1.1). | see 5.1.1 and 5.1.3 |

### 5.4 Cost of the ground change

| # | Item | Before | After |
| --- | --- | --- | --- |
| 5.4.1 | Ground pieces drawn in full detail | centre within 420 m (about 9 to 12 pieces) | also any part within 330 m (about 4 more) |
| 5.4.2 | Triangles added | - | about 33,000 (4 x 8,192), a small share of a frame; the coarse pieces they replace are no longer drawn |
| 5.4.3 | Script time | one ground piece made per frame at most (about 1 ms), as before | unchanged rule |

## 6.0 The crash stutter

### 6.1 What was measured (`web/test/crash_hitch.mjs`)

A saloon is driven into a wall at 60 and 120 km/h, into a parked car, into a traffic car and into a lamp post;
the first 60 km/h wall is the first crash of the session and it is driven again at the end. Each frame from two
frames before the impact to about 1.5 s after records the script time, which parts of the game took it, the
shader programs compiled and the memory. "Driving before" is the same drive just before the crash, so that the
machine's own noise can be seen.

| # | Finding | Detail |
| --- | --- | --- |
| 6.1.1 | No shader program is compiled in any crash | 0 programs in all 18 crashes measured (Low before and after, Ultra after). The game already warms its effect shaders at load; the knocked-down prop was the one thing drawn with a new kind of mesh, now drawn like the standing props (5.3.1, `debris.js`). |
| 6.1.2 | A crash next to a building worked out that building's whole plan in the frame after the crash | 51 ms in one frame (traffic crash, Low, before). Now done one step per frame (`destruction.js` `crashStep`); the damage shows 2 to 3 frames later. Not seen after the change. |
| 6.1.3 | Hitting a parked car turns it into a full soft-body car in that frame | 22 to 31 ms of "soft body" (Low), 46 ms of "vehicle physics" (Ultra) `(Needs Discussion)` |
| 6.1.4 | The first crash of a session costs more than later ones | Low: 78 to 84 ms frame (physics 22 to 35 ms, car body 12 to 17 ms); the later 60 km/h crash: 46 ms |
| 6.1.5 | Ordinary frames on this machine already spike | Driving before the crashes: median 7 to 14 ms, longest 34 to 72 ms, with no crash at all |
| 6.1.6 | Nothing near one second of script time was found | The longest crash frame in all runs was 94 ms. A one-second freeze on the owner's laptop is more likely on the graphics side (for example, the first upload of a texture or buffer, or the browser's own garbage collection) `(Needs Discussion)` |

### 6.2 Before and after (script time of the longest frame from the impact, milliseconds)

| # | Crash | Low before | Low after | Ultra after | Driving before it (median / longest), Low after | Shaders compiled |
| --- | --- | --- | --- | --- | --- | --- |
| 6.2.1 | Wall 60 km/h, first of the session | 83.7 | 78.3 | 58.5 | 12.4 / 52.4 | 0 |
| 6.2.2 | Wall 120 km/h | 38.8 | 50.3 | 63.3 | 7.1 / 62.1 | 0 |
| 6.2.3 | Parked car | 38.2 | 70.6 | 93.6 | 14.2 / 44.2 | 0 |
| 6.2.4 | Traffic car | 87.2 (building plan 51) | 56.7 | 51.5 | 9.3 / 71.8 | 0 |
| 6.2.5 | Lamp post | 48.3 | 62.4 | 39.7 | 9.6 / 57.7 | 0 |
| 6.2.6 | Wall 60 km/h, later crash | 76.4 | 46.0 | 56.1 | 8.2 / 61.3 | 0 |

How to read it: the numbers move by 2-3x between runs on this shared machine (compare "driving before" with the
crash frame). The clear crash-made costs are 6.1.2 (removed), 6.1.3 and 6.1.4 (open).

## 7.0 Before/after measurements

### 7.1 Floating objects per area (`web/test/floating.mjs`, 67 stops, everything drawn within 400 m)

Counted with the same scanner on the build before the changes and on the build after (Low quality). Postcards
(82 in both runs, they float on purpose) are left out of both columns.

| # | Area | Stops | Objects checked (after) | Floating before | Floating after |
| --- | --- | --- | --- | --- | --- |
| 7.1.1 | Old island districts | 8 | 37,759 | 42 | 8 |
| 7.1.2 | Meridian County | 6 | 34,956 | 82 | 1 |
| 7.1.3 | Brightwater County | 8 | 37,354 | 121 | 3 |
| 7.1.4 | Cedar Fork County | 8 | 13,435 | 19 | 3 |
| 7.1.5 | Meridian ring | 6 | 29,119 | 126 | 3 |
| 7.1.6 | Everglades | 3 | 6,091 | 15 | 2 |
| 7.1.7 | Keys | 5 | 31,652 | 154 | 1 |
| 7.1.8 | Miami quarter | 23 | 20,300 | 295 | 2 |
| 7.1.9 | **All** | **67** | **210,666** | **854** | **23** |

| # | After physics (Pinecrest hills: 10 lamps and posts knocked down on the steepest ground, 8 panels torn off a car, a blast) | Before | After |
| --- | --- | --- | --- |
| 7.1.10 | Things at rest with an end in the air | 6 of 18 (lamps upside down: foot 0.7 to 0.9 m up, lamp head 5 to 6.5 m in the ground) | 0 of 18 (lamps lying along the slope, 5 cm off it; panels 3 to 5 cm off the road) |

The first scan, before the scanner knew what holds things up, listed 18,896 "floating" things; almost all were
parts resting on other parts (porch decks, gable roofs, stands). That is why the scanner checks supports in this
order: the ground and decks, the tops of solid things, other parts under it, and parts or poles it touches.

### 7.2 Floating objects by kind (what is left after the fixes)

| # | Kind of object | Count | Highest (m) | Example place | Why it is left |
| --- | --- | --- | --- | --- | --- |
| 7.2.1 | Unnamed single meshes (not identified by the scan) | 8 | 2.98 | Coral Gables (68, 502) | Not identified in the time `(Needs Discussion)` |
| 7.2.2 | Unnamed instanced meshes | 4 | 1.35 | Big Cypress (1727, -8949) | As above `(Needs Discussion)` |
| 7.2.3 | Far traffic cars (picture stand-ins) on a hillside | 2 | 0.70 | Pinecrest | Owned by the level-of-detail session |
| 7.2.4 | A landmark mesh made in world coordinates | 2 | 5.14 | Coconut Grove | Its box is read as one block; probably a false reading `(Needs Discussion)` |
| 7.2.5 | Newspaper boxes on a Miami pavement | 2 | 0.86 | Mid-Beach | Ground of the Miami quarter at that spot; not investigated |
| 7.2.6 | A traffic-light post at a steep junction | 1 | 0.37 | Pinecrest | Post set at the junction's height |
| 7.2.7 | One hedge step | 1 | 0.59 | Pinecrest | On a terrace edge |
| 7.2.8 | A small pitched roof | 1 | 2.08 | Miami Lakes | Not investigated |
| 7.2.9 | A gravel heap in the quarry | 1 | 0.70 | Krome Quarry | On a steep quarry side |
| 7.2.10 | A utility pole | 1 | 0.32 | Big Cypress | Just over the 0.3 m limit, on the coarse ground |

### 7.3 "The cars lean": what was measured

The owner's answer: "as I am driving straight, it leans": the player's own car, on a straight road, with no crash
and no turning. Measured with `node web/test/cars_ground.mjs straight`: six models (saloon, hatch, SUV, muscle, van,
pickup) on the runway, held at 50, 100 and 150 km/h by the throttle only, the real keyboard's steering either never
touched or tapped once (0.15 s) and let go; 10 s of: roll of the body against the ground (physics), roll of the car as
drawn, roll of the camera, the front wheels' angle, sideways drift.

| # | Finding | Before | After |
| --- | --- | --- | --- |
| 7.3.0.1 | Cause: in the soft-body car (the default), the tie rods (the links from the steering rack to the front wheels) were allowed to bend for good at a low force, which ordinary steering at speed reached. After one quick steer the front wheels kept a toe: with the wheel let go the car went on turning in a wide circle (about 90 m across at 50 km/h) and leaned into it, about 1 deg. The cheap car model never did this (tested: roll 0.0 deg after a tap). | | Tie rods no longer bend for good (they still break in a crash; the suspension arms still bend) - `physics/softbody_vehicle.js` |
| 7.3.0.2 | Cases over 0.5 deg of average roll at 50 and 100 km/h (6 models x 2 speeds x released / tapped = 24) | 9 (body roll up to 1.31 deg, drawn car up to 1.45 deg) | 0 (largest 0.38 deg) |
| 7.3.0.3 | Keys never touched, 50 and 100 km/h | roll -0.12 to +0.31 deg (one muscle run 1.31 deg) | -0.12 to +0.23 deg |
| 7.3.0.4 | Camera roll | 0.00 deg in every case (the chase camera keeps its up straight) | 0.00 deg |
| 7.3.0.5 | Keyboard steering left over after release | none: the keyboard gives exactly 0 when the key is up | - |
| 7.3.0.6 | 150 km/h | Unsteady before and after: some runs spin or roll over on this machine (frames of a second here make large physics steps), others hold within 0.2 deg. Not a lean but the soft body's stability at top speed on a slow machine `(Needs Discussion)`: please check at 150 km/h on the laptop. | |

Older measurements (crash, turns, parked and traffic cars) follow.


| # | Reading | Measured | Verdict |
| --- | --- | --- | --- |
| 7.3.1 | (a) Cars stay tilted after a crash | After 18 test crashes, at rest: roll -0.95 to +0.26 deg, pitch -0.93 to +1.1 deg; one traffic crash before the changes rested at roll -1.2 deg, pitch -3.5 deg (against the other car); a front crash leaves the nose about 1 deg up (the folded front). No wheel was left leaning. | Small; a nose-up of 1 deg after a hard front crash is what the folded front gives. Shed parts and fallen props lying wrong are fixed (5.3). |
| 7.3.2 | (b) Too much body roll in turns | `cars_ground.mjs turns`: saloon 1.8 / 3.2 / 3.7 deg at 0.37 / 0.67 / 0.79 g; SUV 2.3 / 4.0 / 4.6 deg at 0.39 / 0.71 / 0.78 g; level again within 0.2 deg after the turn; at rest on flat and on a 17 % road: roll 0.0 deg | Normal (a real car rolls 2 to 5 deg at these speeds); nothing changed |
| 7.3.3 | (b) Parked cars on sloped kerbs, cars at the edge of a pavement | 149 parked cars in 11 places: every tyre within 1 cm of the drawn ground; on the steepest hills the ground under the wheels is tilted up to 2.5 deg more than the car follows (95 % of cars: 1.8 deg or less) | Small; nothing changed |
| 7.3.4 | (b) Traffic cars tilting oddly while driving | 2,955 samples on hills and crests: tyres within 2 cm of the ground; the car's tilt against the ground under it: median 0.1 to 0.4 deg, 95 % under 3.0 deg, but up to 7.6 deg for a moment on a hill and 6.9 deg on a crest | The most likely visible "lean": a traffic car going over a crest tilts for a moment more than the road. The smoothing of their tilt (`ai/traffic.js`, owned by no session this round) was not changed `(Needs Discussion)` |
| 7.3.5 | Which one the owner meant | The owner answered: driving straight (7.3.0) | Settled |

## 8.0 Pictures (`web/test/shots/r9-fixes/`, 1280 x 720 JPEG)

Each picture is the same place from the same camera, before (top of each pair) and after the changes.

| # | Picture | What it shows |
| --- | --- | --- |
| 8.1 | `before-2.jpg` / `after-2.jpg` | Keys, a stilt house: before, the "stair" was one board 1.2 m up in the air; after, five steps down to the ground and posts under the deck |
| 8.2 | `before-3.jpg` / `after-3.jpg` | Pinecrest hillside: before, an 18 m hedge as one block level with its middle, its downhill end 2.3 m in the air; after, steps of about 4 m that follow the slope |
| 8.3 | `before-1.jpg` / `after-1.jpg` | Kendall: a basketball backboard, before without and after with its arm to the pole (small in the picture) |
| 8.4 | `before-4.jpg` / `after-4.jpg` | Coral Gables pavement: a grey street board, before 0.4 m up with nothing under it, after on two legs (small in the picture) |

No picture of a car leaning is included: no car was found leaning by more than about 1 degree at rest (7.3).

## 9.0 Tests

### 9.1 New tests

| # | Test | What it does | Result |
| --- | --- | --- | --- |
| 9.1.1 | `node web/test/floating.mjs [--after] [--shots] [--json f]` | Teleports to all 67 districts, builds the land, and checks every drawn object against what is under it; `--after` knocks down lamps on a slope, tears panels off a car and sets off a blast, then checks what comes to rest | Runs; 23 things left (7.2), so exit code 1 by design; after physics 0 of 18 in the air |
| 9.1.2 | `node web/test/crash_hitch.mjs [low] [ultra]` | Six crashes per quality, frame by frame: script time, parts, shaders compiled, memory, and how the car stands afterwards | Runs; exit code 1 because some crash frames are over 50 ms (6.2) |

### 9.2 Regression

All on the lite build after the changes (Low quality) unless said otherwise.

| # | Test | Result | Note |
| --- | --- | --- | --- |
| 9.2.1 | `reload` | Passed | |
| 9.2.2 | `explosives` | Passed (twice) | |
| 9.2.3 | `glass` | Passed (twice) | "no program compiled in play for the glass" |
| 9.2.4 | `keys` (Low) | Passed | |
| 9.2.5 | `miami --quality low --shots 0` | Passed | |
| 9.2.6 | `softbody_seam` | Passed on re-run | First run: one car drifted 0.35 m over 200 m (limit 0.3); re-run 0.006 m; the old build 0.005 m. Run-to-run noise |
| 9.2.7 | `cars_ground rest parked traffic turns` (saloon, SUV) | Passed | Numbers in 7.3 |
| 9.2.7a | New part `cars_ground straight` (six models) | Passes at 50 and 100 km/h; 150 km/h fails (unsteady, 7.3.0.6) | |
| 9.2.7b | `softbody.test.mjs` (node), after the tie-rod change | Passed (0 failed checks) | |
| 9.2.8 | `everglades` (Low) | **3 checks failed** | (a) The scripted car on the Tamiami Trail swerves off its line near z -3830 to -4090: 10.5 to 25.7 m in 4 runs of changed builds (limit 9 m); the old build passed twice (6.1 and 8.2 m). Undoing the ground-height change (5.1.1) or the ground-detail change (5.1.3) alone did not make it pass. The poles, props and solid things along that road are the same in both builds (checked record by record). Cause not found `(Needs Discussion)`. (b) "The alligator lunged and bit the player" failed once in the full run; not re-checked |
| 9.2.9 | Full build: start and play | Passed (47 s to play, no errors) | This container has no large asset files: the full build comes out at 13.8 MB, not 57 MB |
| 9.2.10 | `districts` (node) | All checks passed | Map content with the new builders |
| 9.2.11 | `crimes`, `stores`, `smoke`, `crashlook`, `softbody_cost` | **Not run** | Out of time after the Everglades investigation `(Needs Discussion)` |
| 9.2.12 | New: `floating.mjs` | 854 -> 23 floating; after physics 6 -> 0 of 18 | 7.1 |
| 9.2.13 | New: `crash_hitch.mjs` | 0 shaders compiled in 18 crashes; some frames still over 50 ms | 6.2 |

Known failures listed for this round and not touched: ragdoll_real stairs, crew4 random 8-9/11, floorgame fps
counter, buildings_look timeout (none of these was run).

## 10.0 Open questions

| # | Question | Why it matters |
| --- | --- | --- |
| 10.1 | Does the fix (7.3.0.1) match what the owner sees? A short drive straight after a quick steer, on the laptop, would confirm it. `(Needs Discussion)` | Measured here only |
| 10.2 | The one-second crash stutter was not reproduced as script time here (longest crash frame 94 ms). Can it be reproduced on the owner's laptop with the pause menu's "Performance report" copied right after a crash? `(Needs Discussion)` | The report lists the long frames and what they were made of, including shader programs and textures created in that frame |
| 10.3 | Hitting a parked car still builds its soft body in that frame (22 to 46 ms). Growing parked cars' bodies ahead of time near the player costs memory and worker time. Worth it? `(Needs Discussion)` | 6.1.3 |
| 10.4 | The first crash of a session still costs 20 to 35 ms more than later ones (the deformation code running for the first time). A fuller warm-up of the crash path (a hidden test crash at load) would remove it. `(Needs Discussion)` | 6.1.4 |
| 10.5 | Far trees (pictures on cards beyond the near trees) are drawn on the coarse ground further out and can still float or sink there; they belong to the level-of-detail session (`impostor.js`). `(Needs Discussion)` | Not counted in 7.1 (things meant as far stand-ins are listed apart) |
| 10.6 | The Everglades drive check fails on this branch and passes on the old build (9.2.8); cause not found. Before this branch is merged, run `node web/test/everglades.mjs --parts drive` five times on each build to see whether it is a real change or an unsteady test. `(Needs Discussion)` | A car leaving the Tamiami Trail would be a real bug |
| 10.7 | The first commit of this branch carries an attribution line naming the tool used, against the round's rule; rewriting it needs a forced push, which was not done. `(Needs Discussion)` | Commit `36f7562` message only; no code is affected |
