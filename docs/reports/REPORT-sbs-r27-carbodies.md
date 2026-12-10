# REPORT: sbs-r27-carbodies — each car its own body (round 27)

Branch `sbs-r27-carbodies`, made from `main` at 78866ff (round 26 Mini). No pull request was opened; `main` was not touched. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | Cars shaped like the real ones, not one shared body | **25 models now have a body of their own** (the brief's whole list, plus the taxi and the Explorer the police SUV is built on). Each has its own side outline, plan (width along the car), window line, how the section changes from nose to tail, and the creases drawn into its sides and bonnet, measured off the real car. Round 26 only moved points of one shared body |
| 1.2 | More surface nodes and edges for detail | The full-detail body of these cars is lofted on a denser grid: **about 1.5 times the points round each section and twice the sections along the car** (Camaro: 27,451 → ~41,000 triangles). Creases, shoulder lines, haunches, door scallops, bonnet domes and side intakes are now actually in the surface |
| 1.3 | Crash system unchanged | The soft-body nodes, beams, the cheap crash model and all their numbers are untouched. The visible skin follows the same crash nodes as before (every vertex is tied to its eight nearest cage nodes, worked out automatically), so dents and folds look the same, only smoother |
| 1.4 | Far cars and traffic | Mid and far bodies keep their size (mid ~1,700, far ~410 triangles) but now follow each car's own outline, so distant cars read right too |
| 1.5 | Cost | See 7.0. A first, denser version made crashes of these cars noticeably heavier; it was cut back (the hidden inner door lining no longer uses the dense grid, slightly fewer rows) before this report |
| 1.6 | Honest verdict | See 5.0, per car. Short version: the silhouettes are clearly better and the muscle cars and trucks read as themselves; the saloons are "right shape, right family" but a fan would still lean on the face and badges to tell a Corolla from a Civic |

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

PLACEHOLDER_CARS

## 6.0 Not done

| # | Item |
| --- | --- |
| 6.1 | The other 135 models keep their round-26 bodies (the tool is ready for them, 4.0) **(Needs Discussion: which next, and how many per round)** |
| 6.2 | Lamps, grilles and badges were not redrawn; they are round 26's, now sitting on the new surfaces. On some cars (Camaro, Mustang) the face is now the weakest part |
| 6.3 | Panel gaps and window rubbers are drawn along the new denser edges as before; separate lamp housings with depth and real grille patterns beyond round 26's were not added |

## 7.0 Measurements

PLACEHOLDER_PERF

## 8.0 Test results

PLACEHOLDER_TESTS

## 9.0 Business rules

| # | Rule |
| --- | --- |
| 9.1 | A car with a body definition is grown from it; every other car exactly as before |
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

PLACEHOLDER_OPEN
