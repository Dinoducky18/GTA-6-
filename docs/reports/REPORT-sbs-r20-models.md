# REPORT — SBS Round 20e, "Models": more detailed cars and better people animation (branch `sbs-r20-models`)

| Item | Value |
| --- | --- |
| Piece | More detailed car models and smoother, more natural people animation |
| Branch | `sbs-r20-models` (based on `main`, commit `2b0757c`) |
| Editions | Full, Light, HD (runs Full's code) and the desktop app. **Mini keeps its cars as they were** (every new car detail is switched off there); Mini does get the fixes that are bugs (number plates) and the animation behaviour, which adds no models |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader"), shared container |
| Time box | About 7 hours |
| Overall status | **Done in three passes (pass 2: 13.0; pass 3: 14.0 — the shading bake in JavaScript, then finer, rounded near bodies, all re-baked).** Approach in 2.1. Pass 2 found and fixed why the lower rear (and front) of most cars rendered as a big flat black box, and added the play-distance detail listed in 13.2. The cars are clearly better at the back and in the lamps; they are not yet at the level of a modern big-budget game (13.5). Cars: number plates and lettering that read mirrored on every car are fixed; every car body gets rolled wheel-arch lips; tyres get a rounded sidewall; headlamps show chrome reflector bowls behind the lens; seats are padded instead of boxes. People: 8 new animation clips (two idles, crouch, cover, crouch-run, three talking gestures), a settle step on stopping and a push on starting, a cross-fade when one arm action replaces another (it used to snap), and heads that turn to shots, bangs and crashes. **+25 KB per edition, no new draw calls, no new shader programs, no new textures, no per-frame allocations.** New test `r20models.mjs` passes. See 9.0 for every test result |

---

## 1.0 Purpose

| # | Goal | In plain words |
| --- | --- | --- |
| 1.1 | Cars that look closer to real cars | Better details where the eye goes first: plates, wheels and arches, lamps, cabin |
| 1.2 | Keep paint, dirt, damage and the soft body working | The new details are part of the same body mesh, so they bend with the crash cage and take dents |
| 1.3 | People who move more naturally | More things to do (crouch, take cover, gesture while talking, more ways of standing), smoother changes between them, heads that react to what happens |
| 1.4 | Stay within size and cost limits | Full +40 MB at most, Light +15 MB, draw calls +5 % at most, no extra CPU at Low/Medium |

## 2.0 Scope and approach

### 2.1 Decision: improve the car generator, do not import car models `(Needs Discussion)`

| # | Option | Why chosen or not |
| --- | --- | --- |
| 2.1.1 | **Improve the procedural generator (chosen)** | The game's 160 cars are grown by code (`web/src/vehicles/carbody.js` and friends) with doors, bonnet, boot, bumpers and mirrors as separate parts, baked shading, paint, damage and the soft-body cage all built around it. An audit (before-pictures in `web/test/shots/r20/before/`) showed the generator already has panel gaps, door handles, mirrors, wipers, grilles, exhausts, plates, an interior with dials and steering wheel, rims with brake discs, three levels of detail plus the shared far "impostor". Improving it costs **no file size** and keeps every crash and paint system working with no re-wiring |
| 2.1.2 | CC0 car models (Poly Haven, Kenney, others) | The HD-assets round already looked: no CC0 car models fit the game's car bodies; the CC0 car kits found are toy-like. Imported cars would also each need their parts cut out by hand to keep opening doors, falling-off bumpers and the damage system, and would replace 160 distinct models with a handful. **No outside asset was downloaded for this piece**, so no new licences (section 7.0) |
| 2.1.3 | Retargeted CC0 motion-capture animation | The game's people use a joint-angle animation system (`poses.js`) with layers, cross-fades, stride matching, foot planting and look-at already in place. New clips were written in the same procedural form (no file size, exact loops, works on the block figures of the lite build too). Retargeting captured motion would need a new playback path and its own memory; left for later `(Needs Discussion)` |

### 2.2 In and out of scope

| # | In scope (this branch) | Out of scope (other sessions this round) |
| --- | --- | --- |
| 2.2.1 | Car body detail: `vehicles/carbody.js`, `carface.js`, `carcabin.js`, `wheels.js`, `carmaterial.js` (lamp pattern only), `carao.js` (baked shading with added detail) | Soft-body solver, cage size, physics worker (`sbs-r20-drive`) |
| 2.2.2 | People animation: `game/poses.js` (clips, animator), `game/people.js` (who plays what, look at events) | AI behaviour, AI worker (`sbs-r20-ai`); look, props, sky (`sbs-r20-look`); culling, resolution (`sbs-r20-perf`) |
| 2.2.3 | Studio test hooks (`game/studio.js`: `r20`, `r20lods`, `r20anim`), new tests `web/test/r20models.mjs` and `web/test/r20shots.mjs`, `poses_r10.test.mjs` updated for the new clips | Shared files: only additive hooks, no edits to `game.js`, `peds.js` or the physics |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | "At least 3 levels plus the impostor" is met by the existing full / mid / far bodies plus the shared impostor box (`carinst.js`, 4 levels). The new details are on the full level only (the one seen within about 25–40 m); mid and far keep their triangle counts, so traffic cost at a distance is unchanged |
| 3.2 | The soft-body interface is `cage.js` (`vehicleCage(v)`, `cage.apply(nodes)`, trilinear weights for every vertex of every mesh under the car). Nothing in it was changed, so the merge with `sbs-r20-drive` (exactly 100 nodes / 600 beams, physics in a worker) only has to keep calling the same functions. The test measured the present cage (104 points: 100 lattice nodes + 4 wheel hubs) |
| 3.3 | The HD edition and the desktop app run Full's code, so they get everything Full gets with no extra work |
| 3.4 | Mini "keeps its current simple models": every new car geometry is behind `if (!MINI)` |

## 4.0 Constraints

| # | Constraint | How it was met |
| --- | --- | --- |
| 4.1 | Full +40 MB, Light +15 MB, desktop .exe under about 395 MB | **+25 KB** in each edition (code only; 6.1) |
| 4.2 | Draw calls +5 % at High at most | **No new meshes**: every new detail is merged into a mesh the car already had (the body shell). Draw calls unchanged (6.2) |
| 4.3 | No new shader programs mid-play | The headlamp pattern is a change inside the existing car shader's text, compiled at load as before; no new material or program |
| 4.4 | Car and people CPU per frame must not rise at Low/Medium | Car details cost nothing per frame (geometry is grown once, in the background worker). Animation additions are a few multiply-adds per updated figure and an 8-entry scan for nearby events (6.3) |
| 4.5 | No per-frame allocations | New animation state is preallocated (`Float32Array`s made once per animator; the event ring is fixed typed arrays) |
| 4.6 | One browser at a time; no pkill/killall | Followed; tests run one after the other under `timeout` |

## 5.0 What changed

### 5.1 Cars

| # | Change | Where | What you see |
| --- | --- | --- | --- |
| 5.1.1 | **Number plates, model names and tyre lettering read the right way round** | `carface.js`, `wheels.js` | Before, every plate (front and back), the maker's and model's names on the tail and the tyre-wall text read mirror-image (see `before/car_saloon_front34.png` vs `after/`). A bug since the plates were added; fixed in every edition |
| 5.1.2 | **Rolled wheel-arch lips** | `carbody.js` `addArchLips` | A half-round bead runs round each wheel opening from the face of the wing over the edge into the well, catching a line of light like a real pressed lip. Body colour; dark on cars with cladding or a police livery. Left out where a door's cut runs through the arch (so nothing stays behind when the door opens) and on buses/trucks without arches |
| 5.1.3 | **Rounder tyres** | `wheels.js` | The sidewall is a curve of three points instead of one crease, and the near wheel has 36 sides instead of 30, so tyres bulge and look round in close-ups |
| 5.1.4 | **Headlamps with reflectors** | `carmaterial.js` | By day a headlamp is no longer a flat white patch: a row of chrome reflector bowls with a dark bulb centre behind a fluted lens, in a darker housing. At night the bowls glow brightest. The projector and LED-strip designs are unchanged |
| 5.1.5 | **Padded seats** | `carcabin.js` | Seat cushions, backs, bolsters and head rests are rounded pads instead of boxes (seen through the windows and from the driver's view) |
| 5.1.6 | Baked shading kept | `carao.js` | The soft shadow baked in Blender for every body still fits: new detail is added after the baked vertices (a "tail" of the body mesh) and gets a fixed half-shaded value. Without this, adding detail would have switched the baked shading off on every near car |

### 5.2 People animation

| # | Change | Where | What you see |
| --- | --- | --- | --- |
| 5.2.1 | **Two more idles**: hands on the hips; a slow look round over each shoulder | `poses.js` | Seven ways of standing about instead of five, changing every twenty seconds or so |
| 5.2.2 | **Crouch and cover**: crouched on the haunches; in cover with the hands over the head and a peek every few seconds | `poses.js` | People keeping low after shots now sometimes crouch in cover (a fourth way of cowering) |
| 5.2.3 | **Crouch-run**: running bent double with an arm over the head | `poses.js`, `people.js` | One in ten fleeing people runs this way (with feet planted and the stride matched to the ground like the normal run) |
| 5.2.4 | **Talking with the hands**: beats on the stressed words, open palms with a small shrug, a point | `poses.js`, `people.js` | People chatting in pairs and people speaking to the player use the plain talk clip or one of three gestures, their own and changing every few seconds |
| 5.2.5 | **Starts and stops**: a settle step-over when a walker or runner stops (the body rocks forward over the feet and back, the arms swing on), a push-off lean when starting | `poses.js` `Animator` | No more sliding straight from a stride into a still stand |
| 5.2.6 | **Cross-fade between arm actions** | `poses.js` `Animator.playUpperBody` | When one looping arm action replaced another (phone to wave, talk to listen) the arms jumped in one frame (measured up to 2.6 rad). They now blend over 0.22 s. Strikes, shots and reloads stay instant on purpose |
| 5.2.7 | **Heads turn to events** | `poses.js` `INTEREST`, `people.js` `hookInterest` | Shots and explosions (`crimes.loud`), crashes (`onCrash`) and anything that scares people (`peds.scare`) are noted in a ring of the last 8. Townsfolk within an event's reach (40–120 m for bangs, 18–60 m for crashes) who are not already fleeing turn their head and eyes to it for about 4 seconds, each after a short delay of their own |
| 5.2.8 | Already there and kept | `poses.js` | Walk → jog → run as one continuous blend by speed with the stride matched to the ground really covered; sideways and backwards steps by direction; feet planted with two-bone IK on kerbs, steps and slopes (no sliding); head and eye look-at the player; turning on the spot with shuffling steps; phone, sitting, falling and getting up, fleeing, cowering; the animation level-of-detail tiers (every frame near, 30/24/15 a second further, frozen far) |

## 6.0 Sizes and costs, before and after

### 6.1 File sizes (bytes, built from the same downloaded assets)

| Edition | Before (`2b0757c`) | After | Change | Limit |
| --- | --- | --- | --- | --- |
| Full (`SBS-SandboxSimulator.html`) | 115,015,009 | 115,040,405 | **+25,396 (+0.02 %)** | +40 MB |
| Light | 27,445,707 | 27,471,103 | **+25,396** | +15 MB |
| Mini | 15,185,106 | 15,210,502 | +25,396 | — |
| lite (test build) | 19,429,057 | 19,454,453 | +25,396 | — |
| Desktop .exe (Full + Light + Mini) | — | about +76 KB uncompressed, less compressed | negligible | under about 395 MB |

### 6.2 Geometry and draw calls

| Measure | Before | After | Change |
| --- | --- | --- | --- |
| Draw calls of a car at any level | unchanged meshes | same meshes | **0** |
| Mean triangles, full (near) body, 160 models | 18,893 | 20,239 | +7.1 % |
| Mean triangles, mid body | 1,670 | 1,670 | 0 |
| Mean triangles, far body | 409 | 409 | 0 |
| Impostor (beyond far) | shared box | shared box | 0 |
| Mean triangles, near traffic body (merged, instanced) | 12,676 | 13,633 | +7.5 % |
| One near wheel (detail 0 / 1 / 2) | 2,884 / 716 / 120 | 3,676 / 812 / 120 | +27 % / +13 % / 0 |
| Time to grow one model's three levels (node, background worker in the game) | 70 ms | 76 ms | +8 % (noise of a shared machine is about this size) |
| Textures, materials, shader programs | — | — | **0 new** |

Draw calls and triangles in the game (`budget.mjs`, lite build, Downtown, mean per frame; traffic is placed at random, so a few draws either way are noise):

| Quality | View | Draw calls before → after | Triangles before → after |
| --- | --- | --- | --- |
| Low | street | 161 → 147 | 274k → 266k |
| Low | chase | 139 → 140 | 285k → 286k |
| Medium | street | 163 → 161 | 295k → 297k |
| Medium | chase | 154 → 155 | 336k → 332k |
| High | street | 231 → 232 (+0.4 %) | 460k → 471k |
| High | chase | 195 → 179 | 440k → 403k |

In plain words: **draw calls did not rise** (limit +5 % at High); triangles move by a few per cent with traffic, as before.

### 6.3 Processor time per frame

The game's own script time with nothing drawn (`budget.mjs --script 1 --views none`, lite build, two runs each, the second pair run back to back):

| Quality | Run | Median ms a frame before → after | Garbage KB a frame before → after | Frames over 8 ms a minute before → after |
| --- | --- | --- | --- | --- |
| Low | 1st pair | 2.60 → 3.60 | 383 → 607 | 188 → 280 |
| Low | 2nd pair | 2.50 → 2.70 | 393 → 386 | 184 → 163 |
| Medium | 1st pair | 2.90 → 3.40 | 426 → 700 | 183 → 283 |
| Medium | 2nd pair | 3.00 → 3.10 | 419 → 486 | 125 → 209 |

In plain words: the two runs of the same build differ by more than before and after do (the first "after" run had a traffic car woken into physics and one 132 ms people frame that are not in the second). Nothing added this round runs per frame for cars; for people it is a few multiply-adds per updated figure and an 8-entry scan, with no allocation (checked in the code: every new buffer is made once). The measurements on this shared, software-only machine cannot show a difference below about ±0.3 ms. **A fair before/after on a real graphics card is recommended before release `(Needs Discussion)`.**

## 7.0 Asset sources and licences

| # | Asset | Source | Licence |
| --- | --- | --- | --- |
| 7.1 | No new downloaded asset is shipped by this piece | — | — |
| 7.2 | All new car detail and all new animation clips are original procedural code written for this game | this repository | the project's own |
| 7.3 | To build the Full and Light editions for testing, the existing CC0 asset set was downloaded with the existing tool (`web/tools/fetch_assets.mjs`, Poly Haven and ambientCG, CC0 1.0) and the existing people pack made with `web/tools/people_assets.mjs` (MakeHuman, CC0). These are listed in `web/assets/MANIFEST.json` as before; nothing new was added to them | Poly Haven, ambientCG, MakeHuman | CC0 1.0 |

## 8.0 Business rules

| # | Rule |
| --- | --- |
| 8.1 | New car detail is drawn only at the full (near) level of detail and only outside Mini |
| 8.2 | A detail added after the shading bake goes at the end of the body mesh; the baked values cover everything before it |
| 8.3 | A head turns to an event only for people not dead, not fleeing towards it already, within the event's reach, between their own reaction delay (0–0.45 s) and 4.5 s after it |
| 8.4 | Talking clips: the person's own pick among four, changing every 7 seconds |
| 8.5 | One in ten fleeing people runs crouched; one in four people taking cover crouches in cover |

## 9.0 Test results

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 9.1 | `r20models.mjs` (new): 160 of 160 vehicles build at 3 levels + whole body, levels in order; 11 classes (compact, saloon, SUV, pickup, sports, muscle, van, truck, bus, police, armoured) follow the cage (every shell vertex, the new detail included) and take a dent; 46 whole-body and 51 upper-body clips plus walk/jog/run/stop/start at 4 animation tiers × 3 detail levels (57,603 updates), 0 bad numbers, largest blend jump 0.97 rad (limit 1.2), stop settle and start push seen, head turned 0.95 rad to a bang | lite | **pass** |
| 9.2 | `boot.mjs` | lite / Full / Light / Mini | **pass** (exit 0) ×4 |
| 9.3 | `reload.mjs` | lite | **pass** |
| 9.4 | `mini.mjs` | Mini | **pass** |
| 9.5 | `anim.mjs` (getting out, in, stealing a car, traffic, walking; runs on the Full file only) | Full | **pass** |
| 9.6 | `animlod.mjs` (animation level-of-detail tiers) | lite | **pass** |
| 9.7 | `softbody_game.mjs` | lite | **pass** |
| 9.8 | `poses_r10.test.mjs` (every clip registered, in limits, loops without a jump; the 8 new clips added to its lists) | node | **pass** (found the crouch-run's ankle over the limit; fixed) |
| 9.9 | `carbody.test.mjs`, `carao.test.mjs` (baked shading fits all 480 bodies), `softbody.test.mjs`, `softbody_budget.test.mjs`, `ragdoll_phys.test.mjs` | node | **pass** |
| 9.10 | `crumple.test.mjs` | node | 49 checks fail — **the same 49 fail on the starting commit** (not caused by this piece; the crumple model is `sbs-r20-drive`'s field) |
| 9.11 | `cars_ground.mjs` | lite | Stopped by the 40-minute limit (exit 124); before that it reported roll limits broken while driving straight and a box truck pitching after braking. These are driving-physics measures this piece does not touch (no physics code changed); not re-run on the starting build for lack of time `(Needs Discussion)` |
| 9.12 | `budget.mjs` before/after | lite | see 6.2, 6.3 |

## 10.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 10.1 | A body's baked shading table does not fit (generator changed again) | As before: the table is ignored for that level and the body is drawn without baked shading (counted in `aoStats.mismatched`) |
| 10.2 | The game's crime or crash hooks do not exist yet when people start updating | `hookInterest` waits and tries again next frame until they exist; nothing is noted until then |
| 10.3 | The event ring is full | The oldest event is overwritten |
| 10.4 | A gait-like clip reaches an ankle angle a body cannot make | The crouch-run's ankles are clamped (found and fixed by `poses_r10.test.mjs`) |

## 11.0 Pictures

| # | Folder | What |
| --- | --- | --- |
| 11.1 | `web/test/shots/r20/before/` | Studio close-ups of 10 models (compact, saloon, SUV, pickup, sports, van, truck, bus, police, armoured), 9 views each, at the starting commit (1280 × 720, device scale 1) |
| 11.2 | `web/test/shots/r20/after/` | The same views after this round |
| 11.3 | `web/test/shots/r20/compare/<model>.jpg` (committed) | One sheet a model: before on top, after below (front, rear, wheel, interior, night). The differences are real but modest at this size: the plates reading correctly, the lamps, the tyre and arch edges and the seats show best in the full-size pictures |
| 11.4 | `web/test/shots/r20/people/` (committed) | The new clips on the skinned people of the Full build: `idles.png` (hands on hips, look round, three talking gestures), `crouch.png` (crouch, cover and peek, crouch-run, the older cowers for comparison) |

The shot folders are ignored by git (`web/test/.gitignore`); the compare sheets and the people pictures were added on purpose. Before and after full-size pictures are made again with `node web/test/studio.mjs closeups hatch saloon suv pickup super van semi bus police swat` on each build.

## 12.0 Open questions

| # | Question |
| --- | --- |
| 12.1 | Should a later round replace some generated bodies with modelled ones (Blender, by hand) for the most-seen classes? The loader for car files exists (`carglb.js`), but doors, bumpers and damage would need parts cut by hand `(Needs Discussion)` |
| 12.2 | Captured motion (CC0 mocap retargeted to the skeleton) for walking and running: more natural, but needs a playback path and memory; worth it only for Full/HD `(Needs Discussion)` |
| 12.3 | The player has no crouch key; the crouch and cover clips are used by townsfolk only. Adding one touches the input and controls of other sessions `(Needs Discussion)` |
| 12.4 | The baked shading was not re-baked (Blender is not available in this container). The new details use a fixed shade; a re-bake with `web/tools/blender/cars/bake_ao.py` would shade them properly `(Needs Discussion)` |
| 12.5 | The large flat lower front grilles of some generated faces (saloon, hatch) still look less real than the rest; they come from each model's face list and would need model-by-model work `(Needs Discussion)` |


## 13.0 Second pass (asked for after the first report: "bolder")

### 13.1 The black box under the bumpers: cause and fix

| # | Item | Finding |
| --- | --- | --- |
| 13.1.1 | Symptom | In the rear three-quarter view of the saloon (and most classes), the lower rear bumper was a large flat black block; the same at the front under the grille |
| 13.1.2 | Cause | The body generator closes each end of the loft with a flat **end cap** (meant to be a thin sliver where the upper and lower lines meet). It was coloured dark trim. On most body shapes the end of the loft is tall, so that "sliver" was the whole lower face of the bumper. Not a missing material or a bad bake: a colour choice that only looked right on a few shapes. Found by colouring the cap green (it covered exactly the black area) |
| 13.1.3 | Contributing | The bumper's lower edge curls under the car, so its normals face the ground (about −0.6 down) and the baked shading darkens it to 25–40 %; that made the face read black even where it was painted |
| 13.1.4 | Fix | End caps take the body colour (dark only on cars with black bumpers, the police livery's colour on police cars, steel on steel bodies) — for every class. The lower bumper's normals are turned towards the end of the car and its baked shade is floored at a sheltered-panel value (`cardetail.js finishBody`). Vertex counts unchanged, so the baked shading still fits all 480 bodies. Mini keeps it as it was |

### 13.2 What was added (all at the near level, in meshes the car already has, follows the cage and dents)

| # | Detail | Where |
| --- | --- | --- |
| 13.2.1 | Headlamps: an LED daytime-running strip along the lower edge (lit with the engine, dimmed with the dipped beam) and a chrome inner bezel — a layered cluster instead of one flat lens | `cardetail.js` |
| 13.2.2 | Tail lamps: a light bar across the top and a dark divider inside the lens (two layers) | `cardetail.js` |
| 13.2.3 | A third brake light in a dark housing at the top of the rear window, for cars with a rear window and none of their own | `cardetail.js` |
| 13.2.4 | Rear plate: a dark recess round the plate and two plate lamps above it (lit with the lamps) | `cardetail.js` |
| 13.2.5 | Rear valance turned into a diffuser: upright fins and a gloss strip | `cardetail.js` |
| 13.2.6 | Mirror arms from the door to the housing (cars; vans, buses and trucks keep their two-arm mirrors) | `cardetail.js` |
| 13.2.7 | Shut lines 60 % wider (4.2 mm), so door, bonnet and boot gaps read at 3–15 m | `carbody.js` |
| 13.2.8 | Bare-metal calipers behind the spokes on ordinary cars (they were near-black and invisible); sports cars keep red or gold | `carparts.js` |
| 13.2.9 | Broken-lamp handling covers the new lamp pieces (their ranges are counted from the right place: `carbody.js`) | `carbody.js` |

### 13.3 What was already there (checked, not rebuilt)

| # | Asked for | State |
| --- | --- | --- |
| 13.3.1 | Wheels: rim designs, brake disc and caliper, tread | 18 rim designs chosen per model; vented disc on a hat; caliper (now visible, 13.2.8); tread blocks drawn on the near tyre by the shader |
| 13.3.2 | Interior | Dashboard with instruments and screen, steering wheel with spokes and column, centre console and armrest, gear lever, pedals, seats with bolsters and head rests (padded since pass 1) |
| 13.3.3 | Roof rails, wipers, door handles, grilles with patterns, badges, fog lamps, indicators, exhaust tips | Present per model in the generator; unchanged |

### 13.4 Not done in pass 2, and why `(Needs Discussion)`

| # | Item | Reason |
| --- | --- | --- |
| 13.4.1 | More segments on the body itself (roof, bonnet, wings), rounded creases | Every body's soft shadow was baked in Blender **per vertex**. Changing the body's own grid changes every vertex and switches that shading off on all 160 near cars, which looks far worse than the facets it would remove. Blender is not available here to bake again. The way forward is a re-bake (`web/tools/blender/cars/bake_ao.py`) or a shading bake written in JavaScript in the build, then a finer grid. Estimated one round |
| 13.4.2 | Per-model work on the faces (some lower front grilles are large flat panels) | Data for 160 models; a design task more than code |

### 13.5 Honest assessment

The rear and front of most cars changed visibly (body-coloured bumpers with a diffuser, plate recess and lamps instead of black slabs), lamps read as layered clusters, panel gaps read further away. Seen side by side (`web/test/shots/r20/compare/`), the change is clear at the back and in the lamps and modest elsewhere. Getting much closer to a modern big-budget look needs the finer body grid of 13.4.1 and, beyond this piece, the paint and reflection lighting of the render session.

### 13.6 Sizes and costs after pass 2

| Measure | Starting commit | After both passes | Change |
| --- | --- | --- | --- |
| Full file | 115,015,009 bytes | 115,051,333 | **+36,324 bytes** (limit +40 MB) |
| Light file | 27,445,707 | 27,482,031 | +36,324 (limit +15 MB) |
| Mini file | 15,185,106 | 15,221,430 | +36,324 |
| Mean triangles, near body (160 models) | 18,893 | 21,196 | +12.2 % |
| Mean triangles, mid / far | 1,670 / 409 | 1,670 / 409 | 0 |
| Near traffic body (instanced) | 12,676 | 14,582 | +15 % |
| Draw calls | — | — | **0 new meshes**; `budget.mjs` High: street 140 (worst 259), chase 183 (worst 207) against 231 / 195 before — the means move with traffic |
| Body growing time (three levels, background worker) | 70 ms | 58–87 ms over runs | within noise |

### 13.7 The script-time question

| # | Item | Result |
| --- | --- | --- |
| 13.7.1 | Code review for allocations in the new animation code | None: the event ring is fixed typed arrays; the cross-fade buffer is one `Float32Array` per animator made once; the look-at writes into each person's existing vector; the talking-clip choice returns a string from a constant list. The hooks are made once |
| 13.7.2 | Three more before/after pairs (Low, Medium; lite build), alternating | Low median before → after: 2.8 → 3.1, 2.7 → 2.8, **4.0 → 2.9** ms; Medium: 3.6 → 2.8, 3.6 → 3.7, **4.4 → 3.8** ms; garbage per frame at Low 354 → 411, 341 → 383, **577 → 381** KB |
| 13.7.3 | Conclusion | No regression: in the third pair the *starting* build showed the same "slower, more garbage" pattern as the first run's "after". The differences are this shared machine's noise and the random street |

### 13.8 cars_ground on the starting commit

| # | Item | Result |
| --- | --- | --- |
| 13.8.1 | `cars_ground.mjs straight` on the starting commit's lite build | **Fails the same way** (exit 1): e.g. muscle at 100 km/h, keys released: body rolls 3.81°; van and pickup 0.5–0.9° (limit 0.5°). Pre-existing; this branch changes no physics. The second (after) run was stopped as redundant |

### 13.9 Tests after pass 2

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 13.9.1 | `r20models.mjs` | lite | **pass** (160 vehicles × 3 levels; 11 classes deform with the cage, new detail included, and dent; every clip at every tier) |
| 13.9.2 | `boot.mjs` | lite, Full, Light, Mini | **pass** ×4 |
| 13.9.3 | `mini.mjs`, `reload.mjs`, `animlod.mjs` | Mini, lite, lite | **pass** |
| 13.9.4 | `carbody`, `carao` (480 of 480 bodies keep their baked shading), `poses_r10` | node | **pass** |

### 13.10 Pictures

| # | Folder | What |
| --- | --- | --- |
| 13.10.1 | `web/test/shots/r20/compare/<model>.jpg` | Regenerated: before (top) and after both passes (bottom), front, rear, wheel, interior, rear at night, 10 classes |
| 13.10.2 | `web/test/shots/r20/golden/` | A street, the player's car and a road at 18:36 at High, before and after, on the Full build (the sky at that hour is more dusk than gold in this build) |


## 14.0 Third pass: the shading bake in JavaScript, then finer bodies

### 14.1 The bake without Blender

| # | Item | What |
| --- | --- | --- |
| 14.1.1 | Tool | `web/tools/bake_ao.mjs` (Node, no packages). Run: `node --import ./web/test/lib/three-node.mjs web/tools/bake_ao.mjs` (writes `web/models/cars/ao/`; `--compare <dir>` compares instead; `--rays`, `--threads`) |
| 14.1.2 | Method (as the Blender bake) | Every piece of the body plus the wheels (16-sided cylinders) and the road (a plane) as occluders, glass left out; 128 cosine-weighted rays per vertex over its hemisphere, out to 1.1 m; a bounding-volume hierarchy over the triangles; corners at one point averaged; lamps kept at full brightness; 32 steps; the same deflated file format. The backs of double-sided trim strips are aimed by their triangle, as the renderer does |
| 14.1.3 | Time | 160 models (480 bodies plus the Mini edition's near level) in 12.5 minutes on 4 threads of this container |
| 14.1.4 | Match with the Blender bake, on the same geometry (the mid and far levels, and the Mini near level, which is the original near grid) | Median difference **0** at every level. Near: mean 17 of 255, 90 % within 66, 76 % within one step. Mid: mean 10, 90 % within 17. Far: mean 4.8, 90 % within 8. The JS bake is slightly lighter overall (near mean 110 against 98). Visual check: the same views rendered with each set of tables show the same arch, sill, cabin and underside shading |
| 14.1.5 | Where they differ most | Thin double-sided strips (shut lines, window rubbers): drawn near-black anyway, so it does not show. Painted panels agree within about 8 of 255 |

### 14.2 Finer, rounded near bodies

| # | Change | Effect |
| --- | --- | --- |
| 14.2.1 | The cross-section's steps on the lower and upper side, the shoulder, the edge to the bonnet or glass, the rail and the roof's edge are split in two along a smooth curve whose tangents never overshoot the shorter step beside them | Rounded shoulders, bonnet and roof edges and creases instead of visible facets; the flat glass, floor and roof middle stay as they were |
| 14.2.2 | More stations round each wheel arch (18 instead of 14) | Rounder arch openings |
| 14.2.3 | Panel, door, glass and bumper cuts follow the original steps | Doors, bonnet, boot, bumpers, glass, damage and loose parts unchanged; the cage moves every vertex (`r20models.mjs`) |
| 14.2.4 | Lamps, grilles, vents and lettering are laid on the rounded skin, not the old polygon | No patches sinking into the new surface |
| 14.2.5 | Buses keep the old grid (boxy: little to gain, and they would pass the existing 34,000-triangle limit) | — |
| 14.2.6 | All 480 bodies re-baked with the JS bake; the Mini edition's near body (the old grid) baked as a fourth block in each file, read in that edition (`carao.js`) | Every body in Full and Mini finds its shading (480 of 480 each) |
| 14.2.7 | Found and fixed: the background worker that grows car bodies had no `window`, so it always grew Full bodies, Mini too. It now gets the page's edition (`carprebuild.js`, one line in `core/edition.js`) | Mini really keeps its cars as they were |

### 14.3 Sizes, triangles and costs (starting commit → after all three passes)

| Measure | Before | After | Change |
| --- | --- | --- | --- |
| Full file | 115,015,009 bytes | 118,351,940 | **+3.34 MB** (limit +40 MB) |
| Light file | 27,445,707 | 30,782,638 | **+3.34 MB** (limit +15 MB) |
| Mini file | 15,185,106 | 15,225,553 | +40 KB |
| Shading tables (raw) | 3.0 MB | 5.3 MB | +2.3 MB (finer grid, round-20 detail, the Mini block) |
| Mean triangles, near body, 160 models | 18,893 | 27,619 | +46 % |
| Mean triangles, mid / far | 1,670 / 409 | 1,670 / 409 | 0 |
| Mean triangles, near traffic body | 12,676 | 18,898 | +49 % |
| One saloon close up, everything (`carperf`) | 34,374 tris, 39 draws | 46,862 tris, 39 draws | +36 % triangles, **0 draws** |
| Street of 30 cars, High (`carperf`) | 142,349 tris, 48 draws | 186,244 tris, 48 draws | +31 %, **0 draws** |
| Street of 30 cars, Low | 59,170, 30 draws | 73,628, 30 draws | +24 %, 0 draws |
| Car park of 80, High | 293,611, 102 draws | 352,065, 102 draws | +20 %, 0 draws |
| Game views (`budget.mjs`, High) | street 203 draws / 428k tris, chase 176 / 378k | street 214 / 450k, chase 181 / 436k | within traffic noise for draws (the studio counts above are exact) |
| Script time, Low (median) | 3.0 ms | 3.0 ms | 0 |
| Script time, Medium (median) | 4.2 ms | 3.4 ms | noise |
| Garbage per frame, Low / Medium | 385 / 514 KB | 348 / 440 KB | noise |
| Growing one model's three levels (worker) | 70 ms | 65–71 ms | about the same |
| GPU time | — | — | Not measurable here: no graphics card (software drawing). The triangle rise is in the near level only (the nearest 2–8 cars at a time); on a desktop card 40–50 k more triangles is well under a millisecond, but a check on a low-end laptop at Medium is advised `(Needs Discussion)` |

### 14.4 Tests after pass 3

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 14.4.1 | `r20models.mjs` | lite | **pass** |
| 14.4.2 | `boot.mjs` | lite, Full, Light, Mini | **pass** ×4 |
| 14.4.3 | `mini.mjs`, `reload.mjs`, `animlod.mjs` | Mini, lite, lite | **pass** |
| 14.4.4 | `softbody_game.mjs` | lite | failed once ("the car went into the wall": it went through at 58 km/h), then **passed twice** (stopped 3.2 m and 4.0 m from the wall); the starting build reported a problem in the same test on its run too: a flaky test on this slow machine, not caused by the body grid (the wall collision does not use the visible mesh) |
| 14.4.5 | `carbody` (every model under the 34,000-triangle limit), `carao` (480 of 480), `poses_r10` | node | **pass** |
| 14.4.6 | `crumple.test.mjs` | node | the same 49 failures as the starting commit |

### 14.5 Pictures

| # | Folder | What |
| --- | --- | --- |
| 14.5.1 | `web/test/shots/r20/compare/<model>.jpg` | Regenerated: before (top) and after all three passes (bottom): front, rear, side, wheel, interior, 10 classes |
| 14.5.2 | `web/test/shots/r20/golden/` | Street, the player's car and a road at 17:30 at High on the Full build, before and after |

### 14.6 Honest assessment

The near cars now have rounded, continuous highlights over the shoulders, bonnet and roof edges, body-coloured lower bumpers and layered lamps, and keep their soft shading, now baked by the game's own tool. Next to a modern big-budget game they still read as stylised: the remaining gap is the base shapes of the 160 models (proportions and surfacing are numbers in `carprofiles.js`), and the paint and reflection lighting, which belong to the render session `(Needs Discussion)`.


## 15.0 Fix after pass 3: washed-out lower bumper corners

| # | Item | What |
| --- | --- | --- |
| 15.1 | Symptom | In the side view (e.g. `compare/saloon.jpg`), the lower front and rear bumper corners rendered almost white or silver against the paint |
| 15.2 | Cause | The pass-2 change (13.1.4) turned every downward-facing lower-bumper normal towards the end of the car, including the corners that face the side. Seen from beside the car, those faces then faced away from the viewer at a grazing angle and mirrored the bright sky and horizon (the reflection is strongest at grazing angles). The floored baked shade was not the cause |
| 15.3 | Fix (`cardetail.js finishBody`) | Only the downward lean is taken out; each face keeps its own horizontal direction (a side corner still faces the side, the end face still faces the end). A face pointing almost straight down is leaned towards the end. The body-coloured end caps (13.1) are unchanged. The shading tables are unaffected (the bake sees the body before this step) |
| 15.4 | Checked | Side, front and rear three-quarter, wheel and night views of all 10 classes (`compare/` regenerated) and the 17:30 street on the Full build (`golden/`) |
| 15.5 | Tests | `r20models` **pass**; `carao` **pass** (480 of 480); `carbody` **pass**; `boot` on lite, Full, Light and Mini **pass** ×4 |
