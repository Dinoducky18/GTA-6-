# REPORT: sbs-r27-carbodies — each car its own body (round 27)

Branch `sbs-r27-carbodies`, made from `main` at 78866ff (round 26 Mini). No pull request was opened; `main` was not touched. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | Cars shaped like the real ones, not one shared body | **25 models now have a body of their own** (the brief's whole list, plus the taxi and the Explorer the police SUV is built on). Each has its own side outline, plan (width along the car), window line, how the section changes from nose to tail, and the creases drawn into its sides and bonnet, measured off the real car. Round 26 only moved points of one shared body |
| 1.2 | More surface nodes and edges for detail | The full-detail body of these cars is lofted on a denser grid: **about 1.5 times the points round each section and twice the sections along the car** (Camaro: 27,451 → 41,220 triangles). Creases, shoulder lines, haunches, door scallops, bonnet domes and side intakes are now actually in the surface |
| 1.3 | Crash system unchanged | The soft-body nodes, beams, the cheap crash model and all their numbers are untouched. The visible skin follows the same crash nodes as before (every vertex is tied to its eight nearest cage nodes, worked out automatically), so dents and folds look the same, only smoother |
| 1.4 | Far cars and traffic | Mid and far bodies keep their size (mid ~1,700, far ~410 triangles) but now follow each car's own outline, so distant cars read right too |
| 1.5 | Cost | No change above this machine's noise in driving or crash frames (7.0). A first, denser version (2.3× the triangles) made crash frames clearly heavier; it was cut back to 1.5× (the hidden inner door lining no longer uses the dense grid, slightly fewer rows) with no visible loss |
| 1.6 | Honest verdict | See 5.0, per car. Short version: every body is now its own and closer; Challenger, the pickups, Tahoe and the police cars read at a glance; Camaro, Mustang, Corvette, 911, GT-R, Model 3, Prius are likely from side/rear; the saloons are "right shape, right family". The round-26 faces are now the weakest part on the hero cars |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | "Make them as same as possible … don't alter anything, add more surface beams and nodes, not for the crashes, but for the detail and design" |
| 2.2 | In scope | The body shape of the 25 most-seen/story cars; a tool so the other 135 can follow; more surface detail at full detail; pictures; cost; tests |
| 2.3 | Out of scope | Crash physics, soft body, the cheap crash model (unchanged by rule); lamps, grilles and badges (kept from round 26's design sheets, they now sit on the new surface); the 135 other models |
| 2.4 | Assumption | Sizes are the makers' published length, width, height, wheelbase and track (checked against online spec listings for the Camaro and Mustang; the others are the catalogue's figures). Overhang splits, heights of bonnet, waist and deck are read from the cars' well-known profiles; no maker's drawing or 3D model was used **(Needs Discussion: a check against real side-view photos by someone who knows the cars)** |
| 2.5 | Constraint | No new npm packages; no new shader, texture or draw call; app security unchanged (no unsafe-eval, strict CSP) |
| 2.6 | Constraint | Private build: real makes and exact designs allowed (as round 26). Showing them publicly may need the makers' permission **(Needs Discussion, as in round 26)** |
| 2.7 | Test machine | 4 processor cores, no graphics chip (software drawing). Times compare builds; they are not a gaming PC's |

## 3.0 What was built

| # | Piece | File | What it does |
| --- | --- | --- | --- |
| 3.1 | Body definitions | `web/src/vehicles/carbodydef.js` (new) | One entry per car, in metres from the nose: `top` (side outline with tagged points: nose, cowl, roof start/end, rear-window foot, tail), `bot` (underside), `plan` (half width along the car), `belt` (window line), `waist` (height of the fullest point of the side), `edge` (where the side turns into bonnet/boot), `sec` (tumblehome, shoulder, how the side tucks in, roof crown, changing along the car), `lines` (creases: ridge, groove or step), `tops` (bonnet domes and ridges), `pockets` (intakes scooped into the side). A police car can point at its civilian twin (`policecharger: 'charger'`) |
| 3.2 | Shape engine | `web/src/vehicles/carshape.js` | Reads a definition instead of the shared template when a car has one; smooth (no-overshoot) curves through the points; `bodyDress` puts the creases, domes and pockets into the fine surface |
| 3.3 | Denser grid | `web/src/vehicles/carbody.js` | For defined cars at full detail: 3 rows per step on the body side, 2 on shoulder/roof, a section every 5 cm (long trucks: length/100), 26 sections round each arch. Inner lining stays coarse. Mid and far levels unchanged in size |
| 3.4 | Fixes found on the way | `carcabin.js`, `carbody.js` | The inside door card could poke through a strongly curved shoulder (it now stays inside the skin everywhere); the bumper corner's height can be set per car (`bumperK`), so the bumper's shut line no longer climbs to the waist on the reworked cars |
| 3.5 | Shading | `web/models/cars/ao/` | Re-baked for the 25 changed bodies (`web/tools/bake_ao.mjs`); all fit (`carao.test`) |
| 3.6 | Picture tools | `web/test/studio.mjs sheet id,…` and `web/tools/carsheet_compose.py` | The game's own renderer draws front 3/4, side, rear 3/4 and a face close-up; the composer puts the old build's pictures over the new build's |
| 3.7 | Pictures | `web/test/shots/r27cars/compare/<id>.jpg` | Per car: top row before, bottom row after |

## 4.0 How to do the next car (for later sessions)

| Step | What |
| --- | --- |
| 4.1 | Look up the car's length, width, height, wheelbase, track (already in `carprofiles.js` for every model) |
| 4.2 | Copy the nearest existing entry in `carbodydef.js` (saloon → `saloon`, SUV → `rav4`/`tahoe`, pickup → `pickup`, sports → `muscle`/`p911`) and change the numbers: heights of nose, cowl, roof, deck, tail; where the screen and rear window start and end; the width along the car; the creases |
| 4.3 | Preview in seconds: `NH_SHEET=1 node --import ./web/test/lib/three-node.mjs web/tools/carsheet.mjs <dir> <id> side,front34,rear34,front 800` |
| 4.4 | Re-bake its shading: `node --import ./web/test/lib/three-node.mjs web/tools/bake_ao.mjs web/models/cars/ao <id>`; run `carao.test` and `carbody.test` |
| 4.5 | Pictures: build lite, `NH_TAG=r27cars/after node web/test/studio.mjs sheet <id>` |

## 5.0 The cars and an honest verdict

Pictures: `web/test/shots/r27cars/compare/<id>.jpg` (top row before, bottom row after; front 3/4, side, rear 3/4, face). Verdict = would a car fan name it at a glance from the body and face as drawn now. Triangles = full-detail body before → after.

| # | Id | Car | What the new body has | Honest verdict | Still wrong |
| --- | --- | --- | --- | --- | --- |
| 5.1 | `muscle` | Chevrolet Camaro SS 2019 | Very high waist rising to the tail, slit side windows set far back, long flat bonnet with SS dome, strong tumblehome (narrow roof on wide shoulders), wing crease, rear-haunch step, lower door sculpt, short ducktail deck | **Likely, from the side and rear 3/4** ("a Camaro") — clearly better than round 26 | Face: lamps and grille are round 26's and look boxy; the lower fascia is too flat **(Needs Discussion)** |
| 5.2 | `mustang` | Ford Mustang GT 2018 | Shark nose (grille top foremost), fastback roof in one fall, raised bonnet centre, haunch step, rising lower crease | **Likely from the side and rear** (fastback + tri-bar lamps); front only "a Ford-ish coupe" | Front corners still too deep and dark |
| 5.3 | `challenger` | Dodge Challenger R/T 2019 | Long straight slab body, upright face, flat roof, square deck, full-length crisp crease kicking up at the rear, scooped lower doors | **Yes** — the most recognisable of the set | Bonnet scoop shallow |
| 5.4 | `charger` | Dodge Charger R/T 2019 | Long four-door with falling roof, both door scallops, hip over the rear wheel | **Likely** with the racetrack tail; side scallops now visible | Front is generic |
| 5.5 | `corvette` | Chevrolet Corvette Stingray 2020 (C8) | Mid-engine proportions, low pointed nose, cab forward, long engine deck, **real side intake scooped into the body** | **Likely** ("mid-engine Corvette") | Lamps too small; the spoiler a little high |
| 5.6 | `police` | Ford Police Interceptor 2013 (Taurus) | Tall body, high waist, small windows, blunt face | **Yes, as "the police saloon"**; as a Taurus specifically, maybe | — |
| 5.7 | `policecharger` | Dodge Charger Pursuit | Same body as the Charger | As the Charger | As the Charger |
| 5.8 | `policesuv`, `explorer` | Ford Police Interceptor Utility / Explorer 2020 | Long upright SUV, long bonnet, floating-roof line, rising shoulder | **Fair** — reads as a big Ford SUV; the glasshouse is a touch tall and it leans towards an estate car | Bonnet should sit higher **(Needs Discussion)** |
| 5.9 | `policetahoe`, `tahoe` | Chevrolet Tahoe 2021 | Tall square box, flat bonnet, near-upright face, slab sides with crisp shoulder line, hard edges | **Yes** (with the round 26 face) | — |
| 5.10 | `civic` | Honda Civic 2022 | Low, level waist, long low bonnet, fastback-like roof, one straight shoulder line | **Fair** — "a modern compact saloon"; a fan would need the face | Too close to the Corolla from the side |
| 5.11 | `corolla` | Toyota Corolla 2020 | Pointed low nose, rising waist and two climbing creases | **Fair** | As above |
| 5.12 | `saloon`, `taxi` | Toyota Camry 2018 (and taxi) | Low sculpted body, rising shoulder, strong lower sweep, rear hip | **Fair to likely** (the taxi's livery helps) | Lower grille shape is round 26's |
| 5.13 | `accord` | Honda Accord 2023 | Long low fastback-like roof, long rear window, plain sides | **Fair** | — |
| 5.14 | `pickup` | Ford F-150 2021 | Towering square nose, bonnet dome, square cab, crisp shoulder line, deep lower-door step | **Yes** ("an F-150") | — |
| 5.15 | `f250` | Ford F-250 Super Duty 2020 | Bigger and taller F-150 body, long crew cab and bed, heavier step | **Yes** | — |
| 5.16 | `silverado` | Chevrolet Silverado 2019 | Square nose, twin bonnet ridges, crisp shoulder along cab and bed | **Likely** | Square-topped arches not modelled |
| 5.17 | `rav4` | Toyota RAV4 2019 | Squared rugged box, hard edges, strong door line, black cladding | **Likely** | — |
| 5.18 | `crv` | Honda CR-V 2023 | Calmer upright box, straight shoulder line | **Fair** — close to the RAV4 apart from the edges | — |
| 5.19 | `model3` | Tesla Model 3 2020 | Low round grille-less nose, screen far forward, glass roof, soft sides | **Likely** | The glass roof shows the cabin in software pictures (tinted in the game) |
| 5.20 | `prius` | Toyota Prius 2023 | Very low pointed nose, screen raked nearly flat, one long falling roof | **Likely** | — |
| 5.21 | `p911` | Porsche 911 Carrera S (992) | Flyline roof to the tail, front lid sunk between high wings, narrow waist, broad hips | **Likely from the side and rear** | Front lamps still sit low (as round 26) |
| 5.22 | `gtr` | Nissan GT-R 2017 | Chunky body, bonnet ridges, C-pillar kink, rear-haunch step, **vent scooped behind the front wheel** | **Likely** | Wing is round 26's and big |

Overall, honestly: compared with round 26 the bodies are now each their own and noticeably closer, and the trucks, Challenger, Tahoe and police cars read at a glance. For the saloons the body is right but not decisive on its own; and on the hero muscle cars **the faces (lamps, grille, bumper shapes from round 26) are now the weakest part** and the next thing to rebuild **(Needs Discussion)**. The software pictures have no reflections; a look on a real graphics card is still needed.

## 6.0 Not done

| # | Item |
| --- | --- |
| 6.1 | The other 135 models keep their round-26 bodies (the tool is ready for them, 4.0) **(Needs Discussion: which next, and how many per round)** |
| 6.2 | Lamps, grilles and badges were not redrawn; they are round 26's, now sitting on the new surfaces. On some cars (Camaro, Mustang) the face is now the weakest part |
| 6.3 | Panel gaps and window rubbers are drawn along the new denser edges as before; separate lamp housings with depth and real grille patterns beyond round 26's were not added |

## 7.0 Measurements

Machine: 4 cores, no graphics chip (software drawing): times are noisy (two runs of the same build differ by 2×). Old = main 78866ff, new = this branch.

| # | Measure | Old | New | Reading |
| --- | --- | --- | --- | --- |
| 7.1 | Full-detail body, Camaro (triangles) | 27,451 | 41,220 | +50 % (Camry 40,802; Tahoe 43,727). A first version at 63,000–75,000 was cut back after the crash test below |
| 7.2 | Vertices the crash code moves, Camry | 82,440 | 122,406 | +48 % (first version: +138 %) |
| 7.3 | Mid / far body (traffic, far cars) | ~1,670 / ~410 | ~1,700 / ~410 | Unchanged; 200 traffic cars cost the same |
| 7.4 | Driving into traffic (carperf spawn, low): median script time a frame | 17.7 / 16.8 ms | 25.1* / 15.3 ms | *that run drove at 169 km/h while the old runs stood still (more streaming); the like-for-like run is 15.3 ms. No difference above noise |
| 7.5 | … worst frame | 647 / 771 ms | 192 / 265 ms | Old build's worst are start-up hitches seen in both; no new long frames |
| 7.6 | Crash into a wall at 60 km/h (Camry, first crash), worst frame | 114 / 91 ms | 113 / 100 ms (first version: 117 ms) | Same within noise; car-visuals part 22–38 ms new vs 7–36 ms old |
| 7.7 | Crash into a parked car, worst frame | 221 / 82 ms | 189 / 76 ms (first version: 247 ms) | Same within noise; the worst part is vehicle physics in both builds |
| 7.8 | First drive (firstdrive test), new build | — | median 7 ms, worst 136 ms; warm drive median 7 ms, worst 16 ms; 0 new shader programs | Passes |
| 7.9 | Body growing time (in the worker, not the main thread) | ~150 ms | ~150–250 ms | Done ahead in the worker as before (no growing on the main thread was seen: `onMainThread: 0`) |
| 7.10 | Page size | 29.88 MB | 30.17 MB | +0.3 MB (re-baked shading tables are larger) |

**(Needs Discussion)** These are software-rendering numbers. A check on the owner's PC (stutter when crashing a reworked car) is the real test.

## 8.0 Test results

| # | Test | Result |
| --- | --- | --- |
| 8.1 | `boot` | Passed (title screen in 24 s) |
| 8.2 | `firstdrive` | Passed (7.8) |
| 8.3 | `r25crash` | Passed (crash costs 1.3 / 0.5 ms) |
| 8.4 | `softbody_game` | Passed (driven into a building at 58 km/h, 50 beams broken, soft-body hook ok) |
| 8.5 | `carbody.test all` (every model grows, panels, doors, seats, metadata) | All pass except `routemaster` 35,706 triangles over the 34,000 budget — **the same on main** (not caused here) **(Needs Discussion: raise its budget or slim it)** |
| 8.6 | `carao.test` (shading tables fit every body) | Passed |
| 8.7 | `crash_hitch` (low; wall 60, parked, wall 120), `carperf spawn` | Run twice each on old and new builds, see 7.0 |

## 9.0 Business rules

| # | Rule |
| --- | --- |
| 9.1 | A car with a body definition is grown from it; every other car exactly as before (one shared fix: the inside door card stays inside the skin, which can move it a few millimetres inwards on other cars) |
| 9.2 | Crash nodes, beams and the cheap crash model are never changed by a body definition; only the visible skin is |
| 9.3 | Mid and far bodies stay within their old triangle counts |
| 9.4 | Full-detail budget: 50,000 triangles for a defined car (34,000 for the rest), checked by `carbody.test` |
| 9.5 | Shading tables must match the body (`carao.test`); a changed body must be re-baked |

## 10.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 10.1 | A shading table no longer fits a body (shape edited, not re-baked) | That level is drawn without baked shading (no error); `carao.test` fails so it is caught |
| 10.2 | A definition missing a tagged point | The game would fail to grow that car; `carbody.test all` grows every model and catches it |
| 10.3 | A crease or dome pushed too far (skin folding) | Visible in the preview; no physics effect |

## 11.0 Open questions

| # | Question |
| --- | --- |
| 11.1 | Next: rebuild the faces (lamps with depth, real grille patterns, bumper shapes) of the hero cars, or give the next 20 models bodies of their own first? **(Needs Discussion)** |
| 11.2 | A car-knowledgeable person to check the sheets against real photos and list what is off per car **(Needs Discussion)** |
| 11.3 | Frame time on the owner's PC with a graphics card, especially crashing a reworked car **(Needs Discussion)** |
| 11.4 | The full-detail budget for defined cars is now 50,000 triangles (was 34,000 for all). Keep, or allow more on a fast PC (a "very high" car setting)? **(Needs Discussion)** |
| 11.5 | `routemaster` already over its budget on main (8.5) **(Needs Discussion)** |
| 11.6 | Public showing of real designs (as round 26) **(Needs Discussion)** |
