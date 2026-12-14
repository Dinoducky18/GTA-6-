# Round 29: five cars with downloaded 3D models (Sketchfab, CC BY 4.0)

Branch `sbs-r29-sketchcars` (from `main` 2769eee). Pictures: `web/test/shots/r29cars/`.

## 1.0 Summary

| # | Item | Result |
|---|---|---|
| 1.1 | Cars changed | Chevrolet Camaro (`muscle`), Ford Mustang GT (`mustang`), Dodge Challenger (`challenger`), Chevrolet Corvette C8 (`corvette`), Dodge Charger police car (`policecharger`) |
| 1.2 | Licence check | All five were still free to download and licensed **CC BY 4.0** on 14 Dec 2026 (checked through the Sketchfab API before downloading). None skipped. |
| 1.3 | What the player sees | The five cars now look like the real cars (photo-modelled shapes, real lamps, grilles, wheels) instead of the game's generated shapes. Paint colour, headlights, tail and brake lights, indicators and the police lights all still work. |
| 1.4 | Size of each car in the game | About 30,000 triangles each up close (the test limit is 34,000), 4,800 at mid distance (limit 6,500). The downloaded models had 47,000 to 317,000. |
| 1.5 | Credits | `web/assets/cars/CREDITS.md`, inside each model file, and in the game: **Guide → last page "Credits: car models"** (title screen or pause menu). |
| 1.6 | Editions | Full and HD: full detail. Light: a lighter copy (9,000 triangles). Mini: unchanged (keeps the generated bodies). |
| 1.7 | File growth | Full +3.21 MB, HD +3.21 MB (same car data), Light +1.18 MB, Mini +0.01 MB (see 6.0) |
| 1.8 | Tests | See 7.0 |
| 1.9 | What no longer works on these five cars | Nothing major after part A (13.0): doors, bonnet and boot open, panels come off, windows and lamps break, kits and wraps apply, the generated cabin/engine is kept where the model lacks one. Kits fit only approximately (13.7) |

## 2.0 Purpose

Replace the game-generated bodies of five American performance cars with real, freely licensed 3D models, so that they look like the real cars, while keeping the game fast and keeping everything that makes them work as game cars (paint, lamps, wheels that turn and steer, damage).

## 3.0 Scope

| # | In scope | Out of scope |
|---|---|---|
| 3.1 | The five listed Sketchfab models, downloaded, checked, slimmed, fitted | Any other car (the other 169 keep their generated bodies) |
| 3.2 | Full/HD and Light editions | Mini edition (another session is tuning it for 720p at 30 fps; see 6.3) |
| 3.3 | A reusable tool so more cars can be done the same way | Doors and panels as separate moving parts (see 9.0) |
| 3.4 | Credits file and in-game credits page | Any change to security settings (CSP unchanged, no new packages, nothing from the downloads is run) |

## 4.0 How it was done (plain language)

| # | Step | What it means |
|---|---|---|
| 4.1 | Licence check | Asked Sketchfab for each model's details: downloadable = yes, licence = "by" (CC BY 4.0) for all five. |
| 4.2 | Download | The `.glb` version of each, into a scratch folder, treated as data only (opened, never run). |
| 4.3 | Slim down (`web/tools/carglb_slim.mjs`) | Removes the parts nobody can see (inside doors, under the floor), small loose bits (bolts), fake lens-flare cards and shadow sheets; reduces the triangle count with the meshoptimizer library already in the project; turns the car to face forward and sets it to the real length. |
| 4.4 | Merge materials | The 16 to 47 materials of each model become **one** for the body (plus one for glass and one per wheel): the colours of the model's pictures are written onto the corners of the triangles, so no picture files are needed at all. Each car is 6 draw calls (body, glass, 4 wheels). |
| 4.5 | Mark lamps, paint and glass | A short rule list per car (`web/tools/carglb_cars.mjs`) says which parts are paint (takes the player's colour), headlights, tail/brake lights, indicators, daytime lights, police red/blue lights and windows. The game's own car shader then lights them exactly as on its own cars. |
| 4.6 | Wheels | The four wheels (tyre, rim, brake disc) are cut out and hung on the game's suspension: they spin, steer and ride the bumps. The model is placed by its own wheels on the game's axles, so the wheels sit in their arches. |
| 4.7 | Middle distance | A second copy of about 4,800 triangles for traffic further away. Far away (a car a few pixels tall) the game's own simplified body is drawn: automatic reduction of these models to 700 triangles left holes, the game's own far body does not. |
| 4.8 | Light edition | The same, at 9,000 triangles (mid 2,400). |
| 4.9 | Packing | The build compresses each model (gzip); the browser unpacks it with its own built-in function, so no new code library and no security change. |

## 5.0 What works and what does not

| # | Feature | Generated body (before) | Model body (now) |
|---|---|---|---|
| 5.1 | Paint colour (traffic colours, player's choice, body shop paint) | Yes | **Yes** |
| 5.2 | Headlights, tail lights, brake lights, indicators, reversing | Yes | **Yes** (reversing lamps: only where the model has a separate lens; not marked on these five) |
| 5.3 | Police light bar (red/blue flashing) | Yes | **Yes** (police car) |
| 5.4 | Wheels spin, steer, suspension | Yes | **Yes** (the model's own wheels) |
| 5.5 | Window tint and the game's glass | Yes | **Yes** (tint follows; windows do not crack or break) |
| 5.6 | Dirt and wear on the paint | Yes | **Yes** (same shader) |
| 5.7 | Dents in a crash | Soft-body crumple, or the cheap dent | **Yes**: with the soft-body crash model on, the model's body and glass follow the solver's cage like the generated body did (added this round); with it off, the cheap dent bends the model through a coarse cage (`dentGlb`). Panels do not come off (5.8). Scratched paint shows as before. |
| 5.8 | Doors, bonnet, boot open; panels fall off | Yes | **Yes** since part A (13.1, 13.2) |
| 5.9 | Lamps and windows break | Yes | **Yes** since part A (13.3, 13.4) |
| 5.10 | Body shop kits, wraps, liveries | Yes | **Yes** since part A (13.6, 13.7; kits approximate) |
| 5.11 | Interior | Round 28 interiors, engine bays, clutter | The model's own interior where it has one (Camaro, Mustang, Corvette, police car: seats, dashboard; Corvette also its engine under the rear glass). The **Challenger model has almost no interior** (the cabin is nearly empty through the windows). The moving steering wheel and dials of the generated car are not shown. **(Needs Discussion)** |
| 5.12 | Far-away traffic | Generated far body | Generated far body (unchanged) |

## 6.0 File size per edition

Builds made here without the downloadable texture packs (they are not in this checkout); the growth is what matters and is the same with the packs.

| # | Edition | Before | After | Growth | Notes |
|---|---|---|---|---|---|
| 6.1 | Full (`SBS-SandboxSimulator.html`) | 31.26 MB | 34.47 MB | **+3.21 MB** | 5 cars, 2.40 MB compressed before the page's base64 |
| 6.2 | HD | — | — | **+3.21 MB** (same car data as Full) | not built here (needs its packs) |
| 6.3 | Light | 14.77 MB | 15.95 MB | **+1.18 MB** | the committed playable Light is 23.5 MB, so it would become about **24.7 MB**, just under the 25 MB e-mail limit **(Needs Discussion: little room left)** |
| 6.4 | Mini | 14.15 MB | 14.16 MB | +0.01 MB | code only; no car models (another session is tuning Mini) |

| # | Car | Full file | Light file | Full, compressed | Light, compressed |
|---|---|---|---|---|---|
| 6.5 | Camaro | 1.30 MB | 0.51 MB | 0.54 MB | 0.21 MB |
| 6.6 | Mustang | 1.07 MB | 0.40 MB | 0.48 MB | 0.17 MB |
| 6.7 | Challenger | 1.02 MB | 0.34 MB | 0.39 MB | 0.14 MB |
| 6.8 | Corvette | 1.41 MB | 0.52 MB | 0.58 MB | 0.21 MB |
| 6.9 | Police Charger | 1.04 MB | 0.40 MB | 0.39 MB | 0.15 MB |

## 7.0 Tests

All on the tests' build (`--lite`, the Full edition's code without the texture packs), software drawing (no GPU).

| # | Test | Result | Notes |
|---|---|---|---|
| 7.1 | `boot.mjs` (lite, Light, Mini) | **pass** (all three) | title screen in 21.8 s (lite; 21.7 s before), 21.9 s (Light), 19.9 s (Mini) |
| 7.2 | `firstdrive.mjs` | **pass** | the player starts in the Camaro, so this drove the new model: first drive median 9 ms, 1 % low 70 ms, 0 new shader programs; warm drive median 8 ms, worst frame 15 ms (main's committed run, from another build and computer: median 10 / 8 ms) |
| 7.3 | `r25crash.mjs` | **pass** | crash 1: 2.9 ms, then 0.9 and 0.5 ms |
| 7.4 | `softbody_game.mjs` | **pass** | the player's Camaro is a soft body; driven into a building at 58 km/h, 52 beams broken; the model's body and glass now follow the soft-body cage (new in this round) |
| 7.5 | `carbody.test.mjs all` (node) | **pass** | all 174 catalogue bodies |
| 7.6 | `realperf.test.mjs` (node) | **unchanged** | 121 of 125 within the bounds, the same output as on main (the 4 outside are not these cars) |
| 7.7 | `carglb.test.mjs` (node, new) | **pass** | the 10 model files: budgets, four wheels on the right sides, wheelbase within 1 %, length within 3 %, height within 6 %, head/tail lamps (sirens on the police car), credits |
| 7.8 | `r29cars.mjs` (pictures, new) | no errors | studio and city pictures, old and new |

## 8.0 How close to the real cars

Sizes measured on the slimmed models, compared with the game's catalogue (which uses the manufacturers' published figures). In the game each model is also scaled very slightly (under 0.6 %) so that its wheelbase is exactly the catalogue's.

| # | Car | Length | Wheelbase (model / real) | Height (model / real) | Width over mirrors (model) | Track (model / real) | Tyre radius (model / real) |
|---|---|---|---|---|---|---|---|
| 8.1 | Camaro ZL1 (game: Camaro SS 2019) | 4.784 m (set) | 2.795 / 2.811 m | 1.354 / 1.348 m | 2.03 m | 1.57 / 1.60 m | 0.352 / 0.345 m |
| 8.2 | Mustang GT 2018 | 4.784 m (set) | 2.726 / 2.720 m | 1.396 / 1.381 m | 2.05 m (real 2.08 m) | 1.60 / 1.60 m | 0.359 / 0.345 m |
| 8.3 | Challenger SRT (game: R/T 2019) | 5.020 m (set) | 2.962 / 2.950 m | 1.424 / 1.460 m | 2.14 m | 1.47 / 1.61 m | 0.371 / 0.360 m |
| 8.4 | Corvette C8 2020 | 4.630 m (set) | 2.717 / 2.722 m | 1.228 / 1.234 m | 2.14 m | 1.60 / 1.62 m | 0.348 / 0.350 m |
| 8.5 | Charger police | 5.100 m (set) | 3.054 / 3.050 m | 1.534 m with light bar (body 1.48 m) | 2.08 m | 1.63 / 1.61 m | 0.375 / 0.355 m |

| # | Car | Honest verdict |
|---|---|---|
| 8.6 | Camaro | Very close. The model is the **ZL1** (vented black bonnet, big rear wing, deep front splitter); the game calls the car "Camaro SS". Proportions within 1 %. |
| 8.7 | Mustang | Close after one fix: the model came **9–10 % too wide** (2.27 m over the mirrors against the real 2.08 m); it is narrowed to the real width (`xScale 0.9`). Shape, lamps and grille match the 2018 car well. |
| 8.8 | Challenger | Close in length and wheelbase; about 2.5 % low; the wheels sit a little inboard (track 1.47 m against 1.61 m: the arches are right, the tyres are set in). It is an **SRT Hellcat-style** body (wide black bonnet, spoiler) where the game says "R/T". Almost **no interior**. |
| 8.9 | Corvette | Very close in every measure (all within 0.5 %); the most detailed of the five (engine visible under the rear glass, interior). |
| 8.10 | Police Charger | Measurements match, but the model is the **2006–2010 Charger** (older nose and tail), while the game lists a 2019 "Charger Pursuit". The "POLICE" side lettering and two-tone paint come from the model; its own paint is kept (the game's police colours do not apply). **(Needs Discussion)** |
| 8.11 | Visual check | Done by eye on the pictures in 10.0 against the look of the real cars; no photo overlay was made. |

## 9.0 Assumptions, constraints, open questions

| # | Type | Item |
|---|---|---|
| 9.1 | Assumption | Sketchfab's licence field is correct; the authors' credit as shown on Sketchfab (user names) is what CC BY needs. The models' brand names and designs are allowed in this private build (as the owner said). |
| 9.2 | Assumption | "Left" in the game is +x with the nose to +z (checked against the game's wheel order). |
| 9.3 | Constraint | No GPU here: all pictures are from software drawing; frame-time effects could not be measured on real graphics hardware. The car itself costs 6 draw calls (the generated one about as many or more) and about 32,000 triangles drawn in the studio for the whole scene. |
| 9.4 | Constraint | No new packages; nothing from the downloads is run; the security policy (CSP) is unchanged. The model files are unpacked with the browser's built-in gzip (DecompressionStream); a browser without it simply keeps the generated bodies. |
| 9.5 | Open question | (Answered by part A: doors open, the generated cabin/engine are kept where wanted.) Which cars should keep the generated cabin instead of the model's own? Now: the Challenger only. **(Needs Discussion)** |
| 9.6 | Open question | Police car: the model is the older 2006–2010 shape. Keep it, or find a 2015+ Charger Pursuit model? **(Needs Discussion)** |
| 9.7 | Open question | Challenger: the model has an empty cabin. Keep, or look for another model? **(Needs Discussion)** |
| 9.8 | Open question | The Light edition would be about 24.7 MB, close to the 25 MB e-mail limit. Accept, or leave the models out of Light? **(Needs Discussion)** |
| 9.9 | Open question | Body-shop kits are made for the generated shapes and fit the models only approximately. Acceptable? **(Needs Discussion)** |
| 9.10 | Open question | Mini: left unchanged. The Light copies (9,000 triangles, +1.2 MB) could be added later if the Mini session finds room. **(Needs Discussion)** |

## 10.0 Pictures (`web/test/shots/r29cars/`)

| # | File | What it shows |
|---|---|---|
| 10.1 | `<car>_compare.jpg` (one per car) | Top row: the old generated body; bottom row: the new model; same camera: front three-quarter, rear three-quarter, side, dented at the front left corner, and at night from behind with the lamps and brake lights on |
| 10.2 | `city_compare.jpg` | The five cars parked in a row in Miami, old (left) and new (right), by day (top) and at night (bottom) |

## 11.0 Files changed

| # | File | Change |
|---|---|---|
| 11.1 | `web/tools/carglb_slim.mjs` (new) | The slimming tool |
| 11.2 | `web/tools/carglb_cars.mjs` (new) | Per-car settings: credits, which way the nose points, the rules for paint/lamps/glass/wheels, the Mustang's width fix |
| 11.3 | `web/tools/carglb_tex.py` (new) | Shrinks a model's pictures for colour sampling (Pillow) |
| 11.4 | `web/assets/cars/*.glb`, `web/assets/cars/light/*.glb`, `CREDITS.md` (new) | The ten model files and the credits; `.gitignore` lets this folder in |
| 11.5 | `web/src/vehicles/carglb.js` | Reads the game-ready files (game shader, wheels on the axles, mid copy, credits, gzip); a fix for the first wheel of any model file, which was hung off its axle |
| 11.6 | `web/src/ui/guide.js` | The credits page |
| 11.7 | `web/build.mjs` | Gzips the car models; Light takes `cars/light/`; Mini none; `--no-car-models` |
| 11.8 | `web/test/carglb.test.mjs`, `web/test/r29cars.mjs` (new) | The model check and the pictures |
| 11.9 | `web/README.md` | "Game-ready car models (round 29)" |

To redo a car: download the model, then
`node web/tools/carglb_slim.mjs <id> <file.glb>` and `... --light`, then `node web/build.mjs`.

## 12.0 The rest of the catalogue (scope added by the owner)

### 12.1 The pipeline (repeatable, for batches)

| # | Step | Tool | What it does |
|---|---|---|---|
| 12.1.1 | Search and rate | `web/tools/sketchfab_coverage.mjs` | Every catalogue vehicle: Sketchfab search for downloadable CC BY / CC0 models, each candidate rated from its title (make, model, year or generation, triangle count, not a toy, kit, part, convertible, race or police version unless that is what the vehicle is). Writes `docs/reports/sketchfab-coverage.md` and `.json` |
| 12.1.2 | Licence check | `web/tools/sketchfab_pipeline.mjs` | Looks the chosen model up again: still downloadable, licence CC BY or CC0; otherwise skipped with the reason |
| 12.1.3 | Download | same | The `.glb` into a scratch folder (at most 400 MB; checked to be a glTF file; never run) |
| 12.1.4 | Slim, fit, merge | `carglb_slim.mjs` | Hand-written rules where the car has them (`carglb_cars.mjs`), else **automatic**: which way the nose points (the red lamps are at the back), the paint (a material named for it, else the largest coloured surface high on the car; police and taxi liveries kept), lamps by name, colour and place, glass by name or see-through, lens covers removed, wheels by name or, failing that, by shape (the dark rubber round the catalogue's axles). Full and Light copies |
| 12.1.5 | Gate | same | The made model against the catalogue: wheelbase within 3 %, tyre radius within 15 %, height within 8 %, width over the mirrors at most 1.2 x the body's, triangle budgets. A model that fails is **not installed**; it is listed as "needs hand-written rules" |
| 12.1.6 | Credits | same | `web/assets/cars/credits/<id>.json`, one file a car so that batch sessions never collide (title, author, link, licence, uid, date checked), and `CREDITS.md` made from them; the in-game credits page reads each file's own credit |

Proved on the pilot: the pipeline re-made the Challenger byte for byte. The automatic mode, tried on the five pilot downloads (hand rules switched off), made all five; its first try failed the gate on two (the Camaro's wheels taken too large, the police car's lens-flare cards kept), which is what the gate is for. **Expect about one in three automatic results to need a person's rules** (Needs Discussion: the share is a guess from five cars).

### 12.2 Coverage (summary; the table is `docs/reports/sketchfab-coverage.md`)

Searched 14 Dec 2026, 188 vehicles: the 174 cars, trucks and buses of the catalogue and the 14 motorbikes. (The parent's "about 199" also counts the boats and aircraft, which are not part of this.)

| # | Rating | Cars, trucks, buses | Motorbikes | All |
|---|---|---|---|---|
| 12.2.1 | done (the pilot) | 5 | 0 | 5 |
| 12.2.2 | good match | 123 | 10 | 133 |
| 12.2.3 | rough match (another year or generation, a variant, less detail) | 18 | 0 | 18 |
| 12.2.4 | nothing usable (keeps its code-built body) | 28 | 4 | 32 |

| # | Group | Vehicles |
|---|---|---|
| 12.2.5 | Nothing usable: keep the code-built body | eclass, volvo240, policesuv, hummer, econoline, stepvan, ambulance, boxtruck, flatbed, wrecker, garbage, firetruck, dump, mixer, tanker, unimog, bus, schoolbus, coach, routemaster, tractor, swampbuggy, v90, f250, expressbox, tbird, z4, shuttle; motorbikes Triumph Bonneville T120, BMW R 1250 GS, KTM 450 EXC-F, Honda CRF450R. Mostly the working vehicles (buses, lorries, the fire engine, the ambulance) |
| 12.2.6 | Rough: a person should choose | police, charger, fiat500, evo, s2000, p911, elise, etype, eldorado, corvette63, transam, xc90, c10, pete379, volvofh, coaster, odyssey, traverse |
| 12.2.7 | Caveat | The rating reads only the titles. A spot check of 25 "good" ones found 3 wrong (a 3D scan, a film-truck version, a pickup of a car), and the rules were tightened after it; **every "good" model still needs a look at its picture before it is used** (Needs Discussion: who checks) |
| 12.2.8 | Motorbikes | 10 have good candidates; the motorbike path is ready since part A (13.11) |

### 12.3 Where hundreds of models would go (size plan)

| # | Item | Number | Basis |
|---|---|---|---|
| 12.3.1 | One car, full copy (30,000 triangles), compressed | about 0.48 MB (0.39-0.58) | the five pilot cars |
| 12.3.2 | One car, Light copy (9,000 triangles), compressed | about 0.18 MB (0.14-0.21) | the same |
| 12.3.3 | 123 good matches (cars, trucks, buses), full copies | about 59 MB | 12.2 x 12.3.1 |
| 12.3.4 | 123 + 18 good and rough, full copies | about 68 MB | |
| 12.3.5 | HD texture pack (desktop) | limit 2,048 MB, about 450 MB today | `desktop/hdpack.js` MAX_TOTAL. **Fits easily: chosen.** The path `cars/<id>.glb` is in the format and the desktop reader since part A (13.10) |
| 12.3.6 | The one pack `SBS-Pack.sbspack` (Look + Content, e-mailable) | 21.5 MB of a 22 MB cap | `lookpack_format.js` CAP. **No room** (not even the Light copies: about 22 MB) |
| 12.3.7 | A third pack | not needed | the HD pack has the room (the owner's rule: a third only if both are full) |
| 12.3.8 | The single-file HD .exe (395 MB cap) | not used for models | the models stay in the HD pack, outside the .exe |
| 12.3.9 | Full edition (the browser file) | the five pilot cars embedded (+3.2 MB); more only through the HD pack | each further car embedded would add about 0.64 MB (base64) |
| 12.3.10 | Light edition | the five pilot cars, Light copies (+1.2 MB, about 24.7 MB with its packs) | about 1 MB of room left under 25 MB: at most 3-4 more of the commonest traffic cars **(Needs Discussion)** |
| 12.3.11 | Mini edition | code-built bodies (owner's decision) | |

## 13.0 Part A: what the model cars had lost, put back

| # | Feature | Now | How |
|---|---|---|---|
| 13.1 | Doors, bonnet, boot open and shut | **Yes** (all five) | The tool cuts the model's own panels out (`part_<name>` in the file): a whole piece of the model that lies in a generated panel's box goes to that panel, else each triangle whose middle lies in it (bonnet and boot: only what faces up). The game hangs them on the generated panels' hinges, so every door animation, getting in and out, and the latch logic work as before. The lids got a dark underside (seen when open) |
| 13.2 | Panels coming off; doors and lids popping open in a crash | **Yes** | The generated panels' logic runs on the model's pieces (`dentParts`): they dent, pop, swing and fall off as before |
| 13.3 | Windows crack and break | **Yes** | Each window triangle of the model belongs to the nearest generated pane; a crack shows the game's crack picture, a broken pane goes |
| 13.4 | Lamps break | **Yes** | Each lamp-coded vertex belongs to the nearest generated lamp; a broken lamp goes dark |
| 13.5 | Soft-body crumple | **Yes** (body, glass and the panels) | All follow the solver's cage |
| 13.6 | Body-shop wraps and liveries | **Yes** | They are drawn by the car's own shader, which the models now wear |
| 13.7 | Body-shop kits (spoilers, splitters, skirts, scoops) | **Yes, approximately** | They hang on the model's panels; they were made for the generated body's shape, so on these models they may stand a little off the surface **(Needs Discussion)** |
| 13.8 | Round-28 interior, engine bay, clutter | **Where wanted** (`graft` in `carglb_cars.mjs`) | The generated cabin (seats, dashboard, console, moving steering wheel and needles, clutter) and engine bay are kept inside the model: Challenger cabin and engine; Camaro, Mustang, police Charger engine (their own cabins are kept); Corvette none (its own engine and cabin) |
| 13.9 | A visible driver | **Yes** | The seats of the generated car are used (same size of car) |
| 13.10 | HD pack | **Yes** | New file kind `cars/<id>.glb` (version 2 packs): the desktop app checks it (a glTF file, size, SHA-256), installs it and serves it; the build puts every car not listed in `web/assets/cars/embed.json` into the pack (`--hd-pack-file`); the game reads them once the pack is accepted. Tested here: write, check, install and serve on the desktop side (a pack of two cars). **Not tested here: the game reading a pack** (the HD edition cannot be built in this checkout) **(Needs Discussion)** |
| 13.11 | Motorbikes | **Yes (path ready)** | File `bike_<name>.glb` (`bikemodel.js bikeId`), made by the same tool (two wheels) and pipeline (`--ids "bike:<name>"`, `--rating good --bikes`); in the game the model takes the generated bike's place, its wheels turn and steer on the bike's own. Tested with a synthetic test bike made by a script (the download key stopped working, 13.12) |
| 13.12 | Sketchfab key | **Stopped working** during this part | `/v3/me` and downloads answer 401 again; the parent is told. No real bike could be fetched; the batch sessions are blocked until it is fixed **(Needs Discussion)** |

### 13.13 Tests after part A

| # | Test | Result |
|---|---|---|
| 13.13.1 | boot, r25crash | pass |
| 13.13.2 | softbody_game | **pass 2 of 3 runs**: one run stopped 5.8 m short of the wall ("did not reach the wall", damage as usual); the two reruns reached it (2.6 and 2.9 m). The model's panels are drawn only, they do not touch the physics; the cause is not found **(Needs Discussion)** |
| 13.13.3 | firstdrive | pass: first drive median 6 ms, 1 % low 61 ms, 0 new shader programs; warm drive median 6 ms, worst 25 ms |
| 13.13.4 | carbody all, carglb (10 files), realperf | pass, pass, unchanged (121 of 125) |
