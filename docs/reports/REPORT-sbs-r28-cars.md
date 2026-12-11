# REPORT: sbs-r28-cars — real-world cars, interiors, engines, clutter, new models (round 28)

Written for the owner: tables first, plain words; open items marked **(Needs Discussion)**.

**Branch.** This session is only allowed to push to `sbs-r27-carbodies`, so all round-28 work is on that branch. It started equal to `main` (bb90772) and has `origin/main` merged in (eb0a373). The parent session agreed. No pull request was opened and `main` was not touched. A branch named `sbs-r28-cars` can be made from its head **(Needs Discussion)**.

## 1.0 Summary

| # | Owner's ask | Result |
| --- | --- | --- |
| 1.1 | Remove the DeLorean, Microbus, Citroens, Austin Mini | **Done.** DeLorean DMC-12, VW Type 2 Microbus, Citroen 2CV, Citroen DS 21, Austin Mini 1965 are out of the catalogue, traffic and parking lists, engine sounds, car-theft years, shading tables and tests. A saved game whose car was one of them loads with the Camaro instead (keeping its paint and wheels). Garage cars of those models are already skipped on load |
| 1.2 | Pictures from the real world; dimensions and angles | Published sizes were checked online (Camaro, Mustang, Highlander, Tundra, Telluride, Maverick, Grand Wagoneer). Real photographs were downloaded from Wikimedia Commons to a scratch folder for reference only (Camaro ×8, Mustang, Challenger ×2, Corvette ×2, F-150, Camry and its interior). **Nothing from them ships.** The Commons search service rate-limited this machine after the first batch, so references are fewer than planned **(Needs Discussion)** |
| 1.3 | 1,000–5,000 nodes and beams for the design | The design mesh of each reworked body is now **about 11,000–12,500 nodes and 33,000–37,000 beams** (edges) on its skin (7.2). That is more than the range asked for. It is driven by about 100–150 shape points per car (outline, plan, sections, creases). We can cap it if the range was meant as a ceiling **(Needs Discussion)** |
| 1.4 | As realistic as the real car | Headlamps redone: real-looking projector units (dark glass lens, satin chrome) in place of the "cartoon eyes", and lamps no longer clip into the body. Faces and outlines are otherwise round 27's. Honest verdicts are in 5.0 |
| 1.5 | Interiors like the real thing | **Each of the 25 reworked cars and the 19 new ones has its own cabin**: dash shape (twin humps on Camaro/Mustang, wrap-round cockpit and button spine on the Corvette, one wooden slab and a big floating screen on the Tesla, tall truck dash), instruments (two dials, digital panel, five dials on the 911, a top-mounted panel on the Prius, none on the Tesla), centre screen, vents (round, Honda mesh strip, Tesla slot), gear selector (T-bar, pistol grip, rotary dial, column stalk, push buttons, stubby stick), steering wheel shape (flat-bottom, squircle, two-spoke, four-spoke truck), sport seats with deep bolsters, cup holders. Police cars have the cage, a laptop on its stand and a radio |
| 1.6 | An engine in the car | **Every car has an engine bay** in its real layout, seen when the bonnet opens or is torn off in a crash: V8 lengthways (Camaro, Mustang, Challenger, Charger, the big trucks and SUVs), twin-turbo V6 (GT-R, Tundra), V6 or four across the bay (saloons, crossovers), a hybrid with its orange cables (Prius), a mid-engine V8 under the rear glass (Corvette), a flat six at the back (911), and a front boot with no engine (Tesla). Each bay has a radiator, battery, fluid bottles, air box, strut towers and pipes |
| 1.7 | Things in the car (chips, soda…) | **Done.** Crisp packets, soda cans and bottles, coffee cups, a phone, papers, sunglasses and paper bags lie on the passenger seat, in the footwells, in the cup holders, on the back seat and on the dash. Each car gets 2–6 items in one of 6 layouts, chosen per car. Cost: 0–390 triangles and one draw call, only on full-detail cars near the player |
| 1.8 | More cars (added later by the owner) | **19 common US models added:** Toyota Highlander, Honda Pilot, Chevrolet Traverse, Kia Telluride, GMC Yukon, Jeep Grand Wagoneer, Hyundai Santa Fe, Jeep Cherokee, Subaru Forester, Hyundai Tucson, Kia Sportage, Nissan Rogue, Chevrolet Equinox, Ford Escape, Mazda CX-5, Toyota Tundra, GMC Sierra, Ford Maverick, Nissan Sentra. Each has its own body fitted to its published sizes, its own face, cabin and engine. They are in traffic, parking (SUV, pickup and saloon mixes) and the showroom. Catalogue: 160 → 174 vehicles |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | Cars that look, sit and feel like the real ones, inside and out, with lived-in cabins and real engines |
| 2.2 | Scope | `web/src/vehicles/*`; a save fallback (`game/game.js`); a studio helper to open a bonnet (`game/studio.js`); engine sounds and theft years of the removed models (`audio/dsp.js`, `crime/cartheft.js`); tests and tools |
| 2.3 | Out of scope | Crash physics and the soft body (unchanged by rule); people (another session) |
| 2.4 | Assumption | New models' bodies start from the nearest reworked body (three-row SUV from the Explorer, boxy SUV from the Tahoe, crossover from the CR-V/RAV4, pickup from the F-150/Silverado, saloon from the Corolla). Each is then stretched onto its own front overhang, wheelbase, rear overhang, height and width, with its own roof, cab and window changes. They are **their own proportions, but not traced from photos** **(Needs Discussion)** |
| 2.5 | Constraint | No new npm packages, no paid tools, nothing downloaded ships, app security unchanged (no unsafe-eval; the car shader was edited as GLSL text only) |
| 2.6 | Test machine | 4 cores, software drawing, so times compare builds only and are noisy (two runs of the same build differ by up to 2×) |

## 3.0 What was built

| # | Piece | File |
| --- | --- | --- |
| 3.1 | Engine bays by layout: `ENGINE_OF`, `engineKind`, `addEngineBay` | `vehicles/carengine.js` (new) |
| 3.2 | Cabins by car: `INTERIOR`, `interiorParts`, `interiorWheel`; hooks skip the generic dash pieces a car replaces | `vehicles/carinterior.js` (new), `carcabin.js` |
| 3.3 | Clutter: 9 kinds of item, 6 layouts per model, a copy per near car | `vehicles/carclutter.js` (new), `carparts.js` |
| 3.4 | Headlamp look (projector, reflector) | `vehicles/carmaterial.js` |
| 3.5 | Face pieces kept below the bonnet lip, finer, sliding to the side instead of folding; lamp detail on the same span | `carface.js`, `cardetail.js` |
| 3.6 | Mid-engine cabin end (`cabEnd`) | `carshape.js`, `carbodydef.js` |
| 3.7 | New models: catalogue entries with faces | `carprofiles.js` |
| 3.8 | New models: bodies (`derive` from a reworked body, fitted to the model's own sizes) | `carbodydef.js` |
| 3.9 | Removal of 5 models and the save fallback | `carprofiles.js`, `game.js`, `dsp.js`, `cartheft.js`, `softbody_cost.mjs`, `ao/` |
| 3.10 | Shading re-baked for **every** car (the engine bay changed every body) and baked for the 19 new ones | `web/models/cars/ao/` |
| 3.11 | Pictures: `NH_TAG=r28cars/after node web/test/studio.mjs sheet ids` now also shoots the cabin and the open engine bay (`NH_VIEWS`, `NH_INSIDE`); `web/tools/carsheet_compose.py` puts the old build over the new | `web/test/studio.mjs`, tools |
| 3.12 | Sheets: `web/test/shots/r28cars/compare/<id>.jpg`. Columns: front 3/4, side, rear 3/4, face, cabin, engine. Top row = round 27 (before; its bonnet cannot be opened, so the engine shot shows it shut), bottom row = now | |

## 4.0 How to bring the next model to this standard

| Step | What |
| --- | --- |
| 4.1 | Body: an entry in `carbodydef.js`, written out or `derive('<nearest>', [L, W, H, wheelbase, front overhang], { ... })` |
| 4.2 | Face and tail in its catalogue entry (`carprofiles.js`) or its design sheet (`cardesign.js`) |
| 4.3 | Cabin: a line in `INTERIOR`; engine: a line in `ENGINE_OF` (or it is worked out from power and drive) |
| 4.4 | Bake its shading: `node --import ./web/test/lib/three-node.mjs web/tools/bake_ao.mjs web/models/cars/ao <id>`; run `carao.test` and `carbody.test all` |

## 5.0 The cars and an honest verdict

Sheets are in `web/test/shots/r28cars/compare/<id>.jpg`. Verdict = would a car fan name the car at a glance from how it is drawn now, outside and inside.

**5.1 The 25 cars reworked in round 27.** Outsides: round 27's outlines, plus the cleaner nose and the new headlamps. Cabins and engines are new.

| # | Id | Car | Cabin now | Engine bay | Honest verdict |
| --- | --- | --- | --- | --- | --- |
| 5.1.1 | `muscle` | Camaro SS 2019 | Twin humps, round vents low in the centre, flat-bottom wheel, T-bar, sport seats | V8 lengthways | Likely from side and rear; cabin reads "Camaro-like"; face still boxy |
| 5.1.2 | `mustang` | Mustang GT 2018 | Twin humps, digital cluster, toggle switches, round vents | V8 | Likely from side and rear (fastback, tri-bar lamps) |
| 5.1.3 | `challenger` | Challenger R/T 2019 | Dash angled to the driver, pistol-grip shifter | V8 | Yes |
| 5.1.4 | `charger`, `policecharger` | Charger 2019 / Pursuit | Angled dash, rotary selector; police: cage, laptop, radio, column shifter | V8 | Likely |
| 5.1.5 | `corvette` | Corvette C8 | Wrap-round cockpit, button spine, squircle wheel | Mid V8, visible under the rear glass | Likely; the engine under glass helps a lot |
| 5.1.6 | `police` | Police Interceptor (Taurus) | Cage, laptop, radio | Transverse V6 | Yes, as "the police saloon" |
| 5.1.7 | `policesuv`, `explorer` | Explorer / PI Utility | Tall dash, floating screen; police kit | V6 lengthways | Fair (still a little estate-like) |
| 5.1.8 | `tahoe`, `policetahoe` | Tahoe | Tall dash, push-button selector, four-spoke wheel; police kit | V8 | Yes |
| 5.1.9 | `civic` | Civic 2022 | Honeycomb vent strip across the dash, floating screen | Transverse four | Fair; the cabin is the most recognisable part |
| 5.1.10 | `corolla` | Corolla 2020 | Floating screen | Transverse four | Fair |
| 5.1.11 | `saloon`, `taxi` | Camry 2018 | The swoop down the centre stack | Transverse four | Fair to likely |
| 5.1.12 | `accord` | Accord 2023 | Mesh vent strip, wide floating screen, push buttons | Transverse four | Fair |
| 5.1.13 | `pickup` | F-150 2021 | Tall dash, big screen, rotary selector | V8 | Yes (headlamps now look like real projector units) |
| 5.1.14 | `f250` | F-250 2020 | Tall dash, column shifter | V8 | Yes |
| 5.1.15 | `silverado` | Silverado 2019 | Tall dash, column shifter | V8 | Likely |
| 5.1.16 | `rav4` | RAV4 2019 | Tall dash, floating screen | Transverse four | Likely |
| 5.1.17 | `crv` | CR-V 2023 | Mesh vent strip, floating screen | Transverse four | Fair |
| 5.1.18 | `model3` | Tesla Model 3 | Wood slab across, full-width air slot, big floating screen, no cluster, two-spoke wheel, white seats | Front boot, no engine | **Yes**: the cabin is unmistakable |
| 5.1.19 | `prius` | Prius 2023 | Small panel far forward under the windscreen, floating screen | Hybrid with orange cables | Likely |
| 5.1.20 | `p911` | 911 (992) | Five round dials, stubby selector | Flat six at the back (the rear lid is not a part that opens; seen from below) | Likely from the side and rear; the five dials help |
| 5.1.21 | `gtr` | GT-R 2017 | Wrap-round dash, round vents | Twin-turbo V6 | Likely |

**5.2 The 19 new models (no "before": they are new).** Honest overall: each has its own size, a fitting face and its own cabin and engine. But their bodies are stretched from five base shapes, so **a car fan would mostly tell them apart by the face, not the body.**

| # | Id | Car | Verdict |
| --- | --- | --- | --- |
| 5.2.1 | `cherokee` | Jeep Cherokee 2019 | Likely (the seven slots) |
| 5.2.2 | `yukon`, `sierra` | GMC Yukon 2021, Sierra 2019 | Likely (big chrome grille, red badge, C-shaped lamps) |
| 5.2.3 | `tundra` | Toyota Tundra 2022 | Fair (huge grille); body is the F-150's shape |
| 5.2.4 | `wagoneer` | Jeep Grand Wagoneer 2022 | Fair (slatted grille, sheer size) |
| 5.2.5 | `telluride` | Kia Telluride 2020 | Fair (boxy, amber light bars) |
| 5.2.6 | `forester` | Subaru Forester 2019 | Fair (six-sided grille with chrome bar) |
| 5.2.7 | `maverick` | Ford Maverick 2022 | Fair (small crew-cab pickup, short bed) |
| 5.2.8 | `highlander`, `pilot`, `traverse`, `santafe`, `tucson`, `sportage`, `rogue`, `equinox`, `escape`, `cx5` | three-row SUVs and crossovers | Not at a glance: "the right kind of SUV" with a face of its family; reads more estate-like than the real ones **(Needs Discussion: give these their own traced bodies next)** |
| 5.2.9 | `sentra` | Nissan Sentra 2020 | Fair (V-shaped grille on a compact saloon) |


## 6.0 Not done, or done less than asked

| # | Item |
| --- | --- |
| 6.1 | Outlines were not re-traced from photographs in this round. The round-27 outlines stand; only the nose plan was refined (no bumper corners bulging past the lamps). The reference photos broadly confirmed them |
| 6.2 | Lamp graphics, grilles and badges: the headlamp look is new, but face layouts are round 26's (fixed where they clipped) |
| 6.3 | The rest of the catalogue (about 110 models) still has the generic cabin. It does have its own engine bay and clutter |
| 6.4 | Eight new model names do not fit the lettering texture, so they have no script on the tail (`cardecals`) **(Needs Discussion)** |

## 7.0 Measurements

Old = round 27 as merged to main (bb90772), new = this branch. Two runs each; software drawing, so times are noisy.

| # | Measure | Old (run 1 / run 2) | New (run 1 / run 2) | Reading |
| --- | --- | --- | --- | --- |
| 7.1 | Full-detail Camaro (triangles) | 41,220 | 45,912 | +11 % (engine bay ~2–3k, cabin pieces, finer lamps). Camry 43,086, Highlander 47,072; all under the 50,000 budget |
| 7.2 | Design mesh of a body (skin nodes / beams) | Camaro 11,541 / 34,173 | Unchanged | Pickup 12,451 / 36,968; Model 3 11,372 / 33,497 |
| 7.3 | Mid / far bodies | ~1,700 / ~410 | Same | Traffic cost unchanged |
| 7.4 | Clutter per near car | — | 0–390 triangles, 1 draw call | |
| 7.5 | Driving into traffic: median frame (ms) | 18.1 / 20.4 | 15.1 / 22.3 | Same within noise (new run 1 stood still, run 2 drove faster) |
| 7.6 | … worst frame (ms) | 175 / 323 | 341 / 310 | Same range |
| 7.7 | First crash, wall 60 km/h, worst frame (ms) | 57 / 51 | 101 / 57 | One new run heavier (vehicle physics 28 + car visuals), the other equal **(Needs Discussion)** |
| 7.8 | Crash into a parked car, worst frame (ms) | 192 / 93 | 214 / 307 | The second new run hit at 28.9 m/s against the old run's 6.3 m/s, so not like for like. Vehicle physics leads in both builds. **Possibly heavier; a check on a real PC is needed (Needs Discussion)** |
| 7.9 | First drive (firstdrive), new | — | median 9 ms, worst 186 ms; warm drive median 7 ms, worst 22 ms; 0 new shader programs | Passes |
| 7.10 | Page size | 30.17 MB | 31.11 MB | +0.9 MB (shading tables of all bodies, 19 new models) |


## 8.0 Tests

| # | Test | Result |
| --- | --- | --- |
| 8.1 | `boot` | Passed (title in 26 s) |
| 8.2 | `firstdrive` | Passed (7.9) |
| 8.3 | `r25crash` | Passed (crash costs 1.1 / 0.9 ms) |
| 8.4 | `softbody_game` | Passed (soft-body hook ok) |
| 8.5 | `carbody.test all` | All 174 models pass except `routemaster` (35,706 triangles over its 34,000 budget, **the same on main**) |
| 8.6 | `carao.test` | Passed (every table fits) |
| 8.7 | `carperf spawn`, `crash_hitch` | Run twice each on old and new; see 7.0 |


## 9.0 Business rules

| # | Rule |
| --- | --- |
| 9.1 | A removed model never spawns; a save naming it loads the Camaro (car) or drops it (garage) |
| 9.2 | Engine bay, cabin and clutter are full detail only (near cars), never in the Mini edition, never on mid/far bodies |
| 9.3 | Crash nodes, beams and the cheap crash model are unchanged; the new pieces follow the crash cage like the rest of the body |
| 9.4 | Full-detail triangle budget 50,000 for reworked/new cars (`carbody.test`) |
| 9.5 | Any change to a body, face, cabin or engine needs its shading re-baked (`carao.test` catches it) |

## 10.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 10.1 | Old save with a removed car | Loads the Camaro with the same paint and wheels |
| 10.2 | Shading table out of date | That level is drawn without baked shading; `carao.test` fails |
| 10.3 | A cabin with a digital cluster | No needles are made; the test accepts it |
| 10.4 | A model with no seats (bus) | No clutter |

## 11.0 Open questions

| # | Question |
| --- | --- |
| 11.1 | Was 1,000–5,000 nodes a ceiling? The skins are about 11,500 nodes and 34,000 beams now **(Needs Discussion)** |
| 11.2 | Crash frames with the new engines and cabins measure somewhat heavier in some runs (7.0). Should engine bays be kept only on the player's car and the nearest few, if the owner's PC shows stutter? **(Needs Discussion)** |
| 11.3 | Branch `sbs-r27-carbodies` holds round 28. Create `sbs-r28-cars` from it? **(Needs Discussion)** |
| 11.4 | Next round: re-trace outlines from photographs (needs a reference source that does not rate-limit), or bring the remaining ~110 models' cabins up? **(Needs Discussion)** |
| 11.5 | Public showing of real designs (as rounds 26–27) **(Needs Discussion)** |
