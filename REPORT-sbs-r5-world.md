# REPORT — sbs-r5-world: Street props and nature

Branch: `sbs-r5-world` · Area: everything outside buildings, people and vehicles (street furniture, trees and plants, fences, airfield fittings)

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | Goal | Better-looking street props and trees at the same frame cost per quality level |
| 1.2 | Models made in Blender | 16 street models + 5 tree kinds, each at 2 levels of detail (42 meshes), from committed scripts |
| 1.3 | Draw calls | Unchanged at every quality level (no new draw call; differences of ±4 between runs are people and animals moving) |
| 1.4 | Triangles in view (full build) | Very low −6 % to 0 %, Low −2 % to −1 %, Medium −4 % to +3 %, High −4 % to +2 %, Ultra +6 % to +10 % |
| 1.5 | Shader programs | +1, compiled behind the loading screen (far-tree cards); none during play |
| 1.6 | Single HTML file | 46.80 MB → 47.37 MB (+0.57 MB) |
| 1.7 | Texture memory | +0.7 MB at Low / Very low, +2.8 MB at Medium and up (far-tree picture atlas) |
| 1.8 | Tests | All 19 named tests exit 0 on the final code (section 5.0) |

## 2.0 What looked poor before (audit pictures)

Pictures were taken with a new script (`web/test/streetlook.mjs`) at eight places — city street, suburban street, village (Cedar Fork main street), farmland, forest edge, beach, the park, the airfield — from 5 m, 30 m and 100 m, by day and night, at Low (all 48 views) and High (24 views). What was seen:

| # | Thing | Before |
| --- | --- | --- |
| 2.1 | Street lamps | A bare six-sided pole, a square bar for an arm and a flat box for a head; nearly black |
| 2.2 | Traffic lights | Boxes: a pole, a square arm, a black box head with a flat yellow plate; no lenses or visors (the coloured bulbs floated in front) |
| 2.3 | Bus shelters, phone boxes, billboards | Plain boxes; the billboard a slab on two square posts; no frames, no catwalk |
| 2.4 | Bollards, cones, barriers, post boxes (and in the lite build hydrants, bins, benches) | Single cylinders/cones/boxes |
| 2.5 | Broadleaf trees | A straight trunk with two sticks, and one round ball of leaf cards on top; every tree the same lollipop |
| 2.6 | Pines | A pole with flat layered discs of cards |
| 2.7 | Far trees (beyond 45–160 m) | Lumpy solid green shapes (an icosahedron, or two cones for pines) — 24 to 108 triangles each, looking nothing like the near trees; forests at distance read as green blobs |
| 2.8 | Fences | Flat slabs: chain-link, pickets, ranch rails and wire fences all one solid plane |
| 2.9 | Airfields | Runway lights were glows with nothing under them; the grass strips' windsock was an orange box on a pole; the big airports had none |

## 3.0 What was made

### 3.1 Street furniture and trees: triangles per model (`web/models/world/street.glb`, `trees.glb`)

| # | Model | Before (box shapes) | Detailed level (Medium and up) | Light level (Low, Very low) |
| --- | --- | --- | --- | --- |
| 3.1.1 | Street lamp (Medium and High use the light level) | 84 | 386 | 130 |
| 3.1.2 | Traffic light (model near the camera only; beyond: 60-triangle boxes) | 88 | 798 | 242 |
| 3.1.3 | Bus shelter | 84 | 600 | 212 |
| 3.1.4 | Phone box | 36 | 536 | 228 |
| 3.1.5 | Bollard | 36 | 110 | 66 |
| 3.1.6 | Traffic cone | 32 | 128 | 68 |
| 3.1.7 | Road barrier | 48 | 236 | 132 |
| 3.1.8 | Post box | 84 | 160 | 100 |
| 3.1.9 | Hydrant (lite build only) | 262 | 398 | 286 |
| 3.1.10 | Bin (lite build only) | 96 | 330 | 174 |
| 3.1.11 | Bench (lite build only) | 108 | 388 | 144 |
| 3.1.12 | Billboard (Medium and High use the light level) | 48 | 664 | 288 |
| 3.1.13 | Windsock (new) | 32 | 440 | 206 |
| 3.1.14 | Runway light fitting (new) | 56 | 108 | 66 |
| 3.1.15 | Park lamp | 200 | 328 | 186 |
| 3.1.16 | Broadleaf tree: trunk + leaves | 80 + 156 (far 32) | 240 + 184 | 96 + 156 (far 6) |
| 3.1.17 | Pine: trunk + leaves | 32 + 144 (far 24) | 150 + 180 | 66 + 144 (far 6) |
| 3.1.18 | Palm: trunk + fronds | 224 + 44 (far 108) | 240 + 44 | 60 + 44 (far 6) |
| 3.1.19 | Cypress: trunk + leaves | 32 + 88 (far 32) | 132 + 104 | 72 + 88 (far 6) |
| 3.1.20 | Cactus | 278 + 0 (far 278) | 400 + 0 | 258 + 0 (far 278) |

Triangles per single copy. Trees: trunk + leaf cards; "far" is the distant version (before: solid lumps; after: 6-triangle picture cards at every quality). Two levels per model = 42 meshes in all (16 street models + the shelter without glass + 5 trees, each twice).

Every model: original design, sizes matched to the old shape so collisions, light glows, signal bulbs, shelter glass and billboard posters still line up. Ambient occlusion (soft shadow in corners) is baked into the vertex colours in Blender; the lamp glass, poster and runway light glow at night.

### 3.2 Trees (`web/models/world/trees.glb`, from `web/tools/blender/world/trees.py`)

| # | Change | Detail |
| --- | --- | --- |
| 3.2.1 | Trunks and limbs | Broadleaf: flared foot, buttress roots, 3–4 limbs with side branches. Pine: tapered stem with whorls of branches. Cypress: limbs inside the column. Palm: ringed stem. Cactus: ribbed column with two arms |
| 3.2.2 | Leaves on the branches | The leaf cards now sit in clumps at the limb ends (positions stored in the model), the lower and inner clumps a little darker; same number of cards as before at Low |
| 3.2.3 | Far trees as pictures (impostor cards) | At start-up each kind is drawn once into a small picture atlas (two side views, one top view); far trees show as three crossed cards — 6 triangles instead of 24–108 — with the same leaves and outline as the near tree, swaying in the wind |

### 3.3 Fences by type (no new geometry)

Thin fence boxes are now drawn by kind from their colour in the full build: chain-link (see-through diamond mesh, posts, rails), wire on posts, ranch rails, pickets with pointed tops, close-boarded with joints. Same draw call; collisions unchanged.

### 3.4 Airfields

Runway edge-light fittings under the glows (old island strip, Meridian International) and windsocks (both airports, every grass airstrip; replaces the orange box). No rocks or scrub on airfields (unchanged `KEEP_CLEAR`).

### 3.5 Far traffic lights

The detailed traffic light is drawn near the camera (70 m Low, 90 m Medium, 120 m High, 160 m Ultra); beyond that each post is five boxes inside the existing box batch (no extra draw call). Before, 300 box-shaped traffic lights out to 500 m were in view of a city street.

## 4.0 Cost before and after

### 4.1 Full build (`budget.mjs`, 480 × 270, software rendering)

| Quality | View | Draw calls before | Draw calls after | Triangles before | Triangles after | Change |
| --- | --- | --- | --- | --- | --- | --- |
| Very low | street | 112 | 111 | 222k | 223k | +0 % |
| Very low | chase | 121 | 118 | 271k | 256k | −6 % |
| Very low | high | 70 | 69 | 187k | 181k | −3 % |
| Low | street | 153 | 155 | 305k | 301k | −1 % |
| Low | chase | 158 | 157 | 372k | 363k | −2 % |
| Low | high | 99 | 100 | 268k | 262k | −2 % |
| Medium | street | 157 | 162 | 352k | 361k | +3 % |
| Medium | chase | 166 | 169 | 434k | 416k | −4 % |
| Medium | high | 101 | 102 | 297k | 290k | −2 % |
| High | street | 202 | 201 | 466k | 449k | −4 % |
| High | chase | 199 | 202 | 500k | 510k | +2 % |
| High | high | 137 | 138 | 361k | 358k | −1 % |
| Ultra | street | 234 | 233 | 509k | 542k | +6 % |
| Ultra | chase | 229 | 230 | 610k | 670k | +10 % |
| Ultra | high | 163 | 165 | 408k | 445k | +9 % |

Views: "street" = Downtown at eye height, "chase" = behind the player's car, "high" = 40 m above Downtown. Draw-call differences of a few are people, cars and animals moving between runs (checked call by call: no new draw call comes from this work).

### 4.2 Lite build

| Quality | View | Draw calls before | Draw calls after | Triangles before | Triangles after | Change |
| --- | --- | --- | --- | --- | --- | --- |
| Very low | street / chase / high | 86 / 90 / 44 | 85 / 92 / 43 | 200k / 204k / 173k | 191k / 199k / 166k | −5 % / −2 % / −4 % |
| Low | street / chase / high | 111 / 121 / 60 | 120 / 119 / 60 | 284k / 308k / 241k | 304k / 287k / 233k | +7 % / −7 % / −3 % |
| Medium | street / chase / high | 123 / 129 / 71 | 120 / 129 / 69 | 325k / 346k / 276k | 315k / 335k / 268k | −3 % / −3 % / −3 % |
| High | street / chase / high | 159 / 152 / 101 | 155 / 150 / 100 | 437k / 406k / 338k | 411k / 396k / 332k | −6 % / −2 % / −2 % |
| Ultra | street / chase / high | 173 / 177 / 124 | 180 / 172 / 112 | 459k / 499k / 382k | 529k / 513k / 397k | +15 % / +3 % / +4 % |

(The "street" and "chase" views include traffic, so they move by several percent between runs: an earlier run of the same Low street view gave 279k.)

### 4.3 Other costs

| # | Measure | Before | After | Change |
| --- | --- | --- | --- | --- |
| 4.3.1 | Single HTML file (full) | 46.80 MB | 47.37 MB | +0.57 MB (two model files 423 KB + code) |
| 4.3.2 | Lite HTML | 6.48 MB | 7.05 MB | +0.57 MB |
| 4.3.3 | Shader programs at start of play (Low / High) | 128 / 155 | 129 / 156 | +1 (far-tree cards), none added during play |
| 4.3.4 | Texture memory (GPU ledger, Low / High) | 225.4 MB / 592.3 MB | 226.1 MB / 594.9 MB | +0.7 MB / +2.6 MB (far-tree atlas) |
| 4.3.5 | All GPU memory (Low / High, city street) | 327.4 MB / 800.3 MB | 329.5 MB / 807.8 MB | +2.1 MB / +7.5 MB |
| 4.3.6 | Draw calls | — | — | unchanged |

## 5.0 Tests on the final commit

Run on commit 838dc5e (the commits after it change only the README, this report and remove test pictures from the branch).

| # | Test | Exit code | Note |
| --- | --- | --- | --- |
| 5.1 | `budget.mjs (full build, all 5 levels)` | 0 | every view within its budget |
| 5.2 | `budget.mjs (lite build, all 5 levels)` | 0 | every view within its budget |
| 5.3 | `counties.mjs --quality low (lite)` | 0 |  |
| 5.4 | `counties.mjs --quality low (full)` | 0 |  |
| 5.5 | `activitymap.mjs --strict 1` | 0 | all checks passed |
| 5.6 | `glass.mjs` | 0 | bus shelter glass breaks; shelter drawn without glass (new model); no program compiled in play |
| 5.7 | `weather.mjs (wind on trees)` | 0 |  |
| 5.8 | `skyflash.mjs verylow` | 0 |  |
| 5.9 | `bprograms.mjs low` | 0 | 0 programs added during play |
| 5.10 | `floorgame.mjs` | 0 |  |
| 5.11 | `reload.mjs` | 0 |  |
| 5.12 | `uicheck.mjs` | 0 |  |
| 5.13 | `wave3.mjs` | 0 | 26 of 26 |
| 5.14 | `missions.mjs` | 0 | 6 of 6 |
| 5.15 | `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 |  |
| 5.16 | `districts.mjs (node)` | 0 | all checks passed |
| 5.17 | `straight.test.mjs (node)` | 0 |  |
| 5.18 | `floor30.test.mjs (node)` | 0 |  |
| 5.19 | `streetlook.mjs --quality low` (new; full build) | 0 | programs do not grow during the run (129 → 129) |

Known flaky tests (`uicheck`, `crimes`) passed first time. `smoke.mjs` skipped as instructed.

## 6.0 What could not be verified

| # | Item | Why |
| --- | --- | --- |
| 6.1 | Real frame times on the owner's Intel HD 620 | No graphics chip here; everything was measured with software rendering, which counts draw calls and triangles correctly but not speed |
| 6.2 | How the alpha-tested far-tree cards and chain-link holes look with a real GPU's anti-aliasing | Software renderer only (Needs Discussion: check on the laptop) |
| 6.3 | The frame floor stepping down | The floor's ladder already shrinks tree and prop radii; the model level of detail itself changes only on a restart (same as the tree and prop counts before) (Needs Discussion) |

## 7.0 Open items

| # | Item | Status |
| --- | --- | --- |
| 7.1 | Street lamps are still drawn out to 315–380 m at their light level (130 triangles each); a box stand-in like the traffic lights' would need hooks in the prop-breaking code | (Needs Discussion) |
| 7.2 | Grass, flowers, rocks and water's-edge details were not changed (photo-scanned rocks and grass from the asset pack were already in place) | (Needs Discussion) |
| 7.3 | Hydrant, bin and bench models only show in the lite build; the full build keeps the photo-scanned models from the asset pack | By design |
| 7.4 | One tree model per kind (variety comes from size and rotation); more variants would need more draw calls | (Needs Discussion) |

## 8.0 Files and merge notes for the other sessions

| # | File | Change |
| --- | --- | --- |
| 8.1 | `web/tools/blender/world/` (new) | `lib.py`, `street.py`, `trees.py` (the Blender generators — the source of the models), `pack.mjs` (makes the files small), `build.sh` (re-makes both) |
| 8.2 | `web/models/world/street.glb`, `trees.glb` (new, committed) | The exported models, 366 KB + 48 KB |
| 8.3 | `web/build.mjs` | One new function, `worldModels()`, embeds `web/models/world/*.glb` in both builds (one line where the game script is assembled) |
| 8.4 | `web/src/world/worldmodels.js`, `web/src/world/impostor.js` (new) | Loading the models into the game's shared prop format; the far-tree picture cards |
| 8.5 | `web/src/main.js` | One line: load the world models at start-up |
| 8.6 | `web/src/world/props.js`, `city.js`, `lots.js`, `pbr/misc.js` | Models used where the box shapes were; trees; far traffic lights; two new prop kinds (windsock, runway light); fences in the shader |
| 8.7 | `web/src/world/districts/rural.js`, `meridian.js`, `web/src/game/glass.js` | Small hooks: windsocks and runway light fittings placed; the broken bus shelter uses the new model without glass |
| 8.8 | `web/test/streetlook.mjs` (new) | The before/after picture and cost test |
| 8.9 | `web/README.md` | New section "Street props and nature made in Blender", the "Props and plants" row and a test row |

| 8.10 | Branch history | Test pictures (about 7.7 MB) were committed by mistake in the middle of the branch and removed again in its last commits; a squash merge keeps them out of `main` (Needs Discussion) |

Old saves keep loading (nothing saved refers to props or trees; the reload, uicheck and crimes old-save checks pass).
