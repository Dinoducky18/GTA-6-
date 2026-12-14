# REPORT: sbs-r30-integration (round 30 integration)

Branch `sbs-r30-integration`, on top of `main` 2769eee. All 18 finished branches merged with merge commits (no rebasing), the conflicts resolved, the tests run against `main`. `main` was not touched; no pull request was made.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Branches merged | 18 of 18, in the suggested order |
| 1.2 | Merges with conflicts | 8 of 18: graphics, shopping, children, buildings, nature, streetlife, multiplayer, cars-half2 (2.0) |
| 1.3 | Problems the merge caused, found by the tests | 2: the shop shelves (r30shopping) and a duplicate import (would have stopped the game loading); both fixed (3.0) |
| 1.4 | Tests | Every test passes, or fails exactly as on `main`; reload and missions now pass (they failed on `main`). r30multiplayer passes 2 of 3 runs, as flaky as on its own branch (4.3) |
| 1.5 | Mini | The Mini limits survived: `mini.mjs` fails the same 8 checks as `main`, nothing new (4.2). Mini is 1.45 MB larger (5.0) **(Needs Discussion)** |
| 1.6 | Pack size limit | Not raised (the owner has not approved it). It is one constant, `LOOK.CAP`, used by the pack tool, the build and the game (3.4) **(Needs Discussion)** |
| 1.7 | Light size | About 26.2 MB with its textures (estimated): over the 25 MB e-mail limit **(Needs Discussion)** (5.0) |

## 2.0 The merges

| # | Branch | Head | Conflicts | How they were resolved |
|---|--------|------|-----------|------------------------|
| 2.1 | sbs-r30-physics | e2f2f20 | none | |
| 2.2 | sbs-r30-audio | 02dd5a1 | none | |
| 2.3 | sbs-r30-ui | de00bdb | none (game.js merged by git) | Brought the first `import { SPECS }` line |
| 2.4 | sbs-r29-mini720 | 80dc166 | none | |
| 2.5 | sbs-r30-graphics | 2e03a4e | `render/grade.js` imports | Kept both: Mini's Retro look (`MINI_RETRO`) and graphics' `MINI` and `CITY` (the per-city colour tint, not in Mini) |
| 2.6 | sbs-r30-body | 92ba673 | none | |
| 2.7 | sbs-r30-shopping | f76faf7 | `game/game.js` imports; `game/stores.js` buying food | game.js: one `SPECS` import, the body's `installBody` kept. stores.js: shopping's rule kept (food bought at a till goes into the bag and is eaten later through `player.consume`); the body's "hungry" exception kept on the no-bag path. Shopping's `consume()` already tells `body.eat()` once, when a thing is finished: the two are wired together (r30shopping checks it: 240 kcal through `player.consume`) |
| 2.8 | sbs-r30-garage | 40ee562 | none (git added a third `SPECS` import) | The extra import removed in 2.9 |
| 2.9 | sbs-r29-children | 39a79fe | `game/game.js` imports | Kept `installKids` and Mini's `MINI_LOOK`, `setMiniLook`; garage's duplicate `SPECS` line removed |
| 2.10 | sbs-r30-buildings | 5aa1c5d | `world/city.js` imports | Kept both: buildings' `CITY_ID`, `PAINTED_STYLES` and graphics' street-light pool numbers |
| 2.11 | sbs-r30-nature | 2b4ddd8 | `world/city.js` imports; `game/game.js` world update | city.js as in 2.10 (nature had only reordered them). game.js: nature's boat rings on the water and garage's `workshop` state both kept |
| 2.12 | sbs-r30-details | fdafe1a | none | (but see 3.2: shopping did not know its new fitting names) |
| 2.13 | sbs-r30-streetlife | f306d74 | `game/game.js` install lines | Kept the body; street life now installed in Mini too, as streetlife chose (one cheap scene at a time, people only) |
| 2.14 | sbs-r30-cities | d0e3187 | none (git added another `SPECS` import) | Removed in 2.15 |
| 2.15 | sbs-r30-multiplayer | 1168b17 | `game/game.js` `SPECS` import | Exactly one `import { SPECS }` left (from ui) |
| 2.16 | sbs-r29-sketchcars | 3fea0aa | none | |
| 2.17 | sbs-r29-cars-half1 | cf6d4a3 | none | |
| 2.18 | sbs-r29-cars-half2 | e49ebda | `web/tools/carglb_cars.mjs` | Git lined the two lists up wrongly; the file was rebuilt by hand: the pilot cars, then half 1's 11 entries, then half 2's, then the taxi line. 37 entries, no name twice (checked by loading the file) |

### 2.19 Checked after merging

| # | Check | Result |
|---|-------|--------|
| 2.19.1 | One `import { SPECS }` in `game.js` | Yes (line 16) |
| 2.19.2 | Street props do not overlap | Nature's speed-limit posts stand 9 m from each block end; buildings' `dress30` (`world/lots.js`) reserves exactly those spots on both pavements before placing its own props. Nature's cones skip parked cars. Streetlife's props are short-lived scenes. Collisions for nature's posts and cones are in `streetdetail.js` (the question in buildings 9.7 is answered: done on nature) |
| 2.19.3 | Mini gating | Nature, street detail and `dress30` are off in Mini (`!MINI`); kids at most 3 in Mini; streetlife only its cheap scenes; multiplayer `MINI_MAX`. `mini.mjs` unchanged against `main` (4.2) |
| 2.19.4 | Car models | 38 `.glb`, 38 light `.glb`, 38 credit files; `embed.json` still the 5 pilot cars (challenger, corvette, muscle, mustang, policecharger); the rest go to the HD pack. `CREDITS.md` rebuilt with `sketchfab_pipeline.mjs --credits` (38 rows). `rav4` has no hand-written rules: made by the automatic pass |

## 3.0 Changes made on the integration branch

| # | File | Change | Why |
|---|------|--------|-----|
| 3.1 | `web/src/game/game.js` | One `SPECS` import (four branches had added it) | Two imports of one name stop the whole game from loading ("Identifier 'SPECS' has already been declared") |
| 3.2 | `web/src/game/shop/shopping.js` | `kindOf()`: a branded fitting is read as its base kind (`gondola_chips` → `gondola`, `cooler_coke` → `cooler`, `candy_b` → `candy`, `magrack_b`, `endcap_soda` ...) at every lookup | Details stocks the store fittings by brand under new names; shopping knew only the old ones, so a shop had no shelf to take from (r30shopping: "shelves 0"). The new crisp rack (`chiprack`) stays a decoration **(Needs Discussion)**: should it be a shelf too? |
| 3.3 | `web/src/game/stores.js` | The bag's own size (`BAG_MAX`, 8 in Mini) instead of 12 | With 12, a Mini player with 8 things could pay for food that then did not fit in the bag |
| 3.4 | `web/src/assets/lookpack_format.js`, `web/tools/lookpack.mjs`, `web/build.mjs` | The pack size limit stays 22,000,000 bytes, in one place: `LOOK.CAP`. The build's messages now read it (they had 22,000,000 typed in). `LOOK_MIN` becomes 5.5 MB again by itself when `LOOK.CAP` is 24 MB or more (at 22 MB there are only about 4.4 MB of room for the looks) | The owner has not approved a larger pack: raising it is now a one-line change **(Needs Discussion)**: 22 → 30 MB (or 24 MB, REPORT-sbs-r30-cities 6.3.7) |
| 3.5 | `web/assets/cars/CREDITS.md` | Rebuilt from the 38 credit files | |
| 3.7 | `web/test/smoke.mjs` | The getting-in check reads the animation's own log as well | 4.4.1: the game was right, the check read too late on a slow page |
| 3.6 | `web/test/r30multiplayer.mjs` | The auto-pilot lets go of the brake before the ride-along step; the host's car starts at rest | Its earlier "stop" still held the brake, and a held brake at a standstill is reverse: the car backed away from the joiner (or into a wall) before the ride began. The same failure happens on `sbs-r30-multiplayer` alone (4.3). No check was removed or loosened |

## 4.0 Tests

Software drawing (no graphics card), one browser at a time, every run under `timeout 600`.

### 4.1 Results against `main` (2769eee)

| # | Test | Build | Integration | `main` (known) | New failure? |
|---|------|-------|-------------|----------------|--------------|
| 4.1.1 | `node web/build.mjs --lite / --mini / --light` | | built | built | no |
| 4.1.2 | boot | lite | pass | pass | no |
| 4.1.3 | boot | Mini | pass (title in 20.5 s) | pass | no |
| 4.1.4 | boot | Light | pass | pass | no |
| 4.1.5 | firstdrive | lite | pass: first drive median 10 ms, 1 % low 99 ms, 0 new shader programs; warm median 9 ms, worst 69 ms | pass | no |
| 4.1.6 | r25crash | lite | pass | pass | no |
| 4.1.7 | softbody_game | lite | pass, 3 of 3 runs | flaky (physics 12.9) | no |
| 4.1.8 | reload | lite | pass (Continue from a save works) | **fails** (`SPECS` not defined) | fixed |
| 4.1.9 | stores | lite | pass | pass | no |
| 4.1.10 | r30shopping | lite | pass after 3.2 (failed before it) | (new test) | fixed |
| 4.1.11 | r30body | lite | pass | (new test) | no |
| 4.1.12 | garage | lite | pass | (new test) | no |
| 4.1.13 | kids | lite | pass | (new test) | no |
| 4.1.14 | r30multiplayer | lite | 2 of 3 runs pass after 3.6 (see 4.3) | (new test) | no: as flaky on its own branch |
| 4.1.15 | r30ui_shots | lite | pass | (new test) | no |
| 4.1.16 | streetlife30 | lite | pass | (new test) | no |
| 4.1.17 | r30collide | lite | pass | (new test) | no |
| 4.1.18 | city_boot chicago | lite | pass | (new city) | no |
| 4.1.19 | city_boot sanfrancisco | lite | pass | (new city) | no |
| 4.1.20 | city_boot neworleans | lite | pass | (new city) | no |
| 4.1.21 | city_boot seattle | lite | pass | (new city) | no |
| 4.1.22 | missions | lite | **6 of 6** | 4 of 6 (save, story fail) | fixed (the `SPECS` import) |
| 4.1.23 | mini.mjs | Mini | 8 failures | 8 failures, the same | no (4.2) |
| 4.1.24 | smoke | lite | the getting-in check fixed (test timing); still stops: knock-out on the blind drive or the 600 s limit | stops early (the same knock-out) | no (4.4) |
| 4.1.25 | realperf.test | node | 125 of 125 | | no |
| 4.1.26 | realperf.test soft | node | 120 of 125 (the five misses in physics 12.2) | | no |
| 4.1.27 | carbody.test all | node | all checks pass | | no |
| 4.1.28 | carglb.test | node | passed (76 files) | | no |
| 4.1.29 | enginebuilder.test | node | all checks passed | | no |
| 4.1.30 | cities.test | node | all checks passed (9 cities) | | no |
| 4.1.31 | gl_limits, people_hd / faces HD check | | not run: they need the asset files, which are not here (known on `main`) | | **(Needs Discussion)**: run on the asset machine |

### 4.2 Mini (`mini.mjs`) side by side

The same 8 checks fail on both builds, with the same details, except one number: the first check reads resolution 1 instead of 0.85, which is the Mini 720p branch's own change (a 720p canvas). Nothing the merge added shows in Mini's lists of removed missions, activities, blips and systems.

### 4.3 Flaky tests (each run 3 times or more)

| # | Test | Runs | Passed | Notes |
|---|------|------|--------|-------|
| 4.3.1 | r30multiplayer, merged build, before 3.6 | 5 | 0 | Two ways: the car backs away before the joiner gets in, or it is pushed against a wall and moves 0 to 2 m |
| 4.3.2 | r30multiplayer, `sbs-r30-multiplayer` alone (1168b17) | 4 | 2 | The same two ways: the flakiness came with the branch |
| 4.3.3 | r30multiplayer, merged build, after 3.6 | 3 | 2 | The joiner got in all 3 times. The one failure: the host's car moved 2.2 m in 7 s of game time (the check wants over 3 m): the slow start under software drawing, as on the branch **(Needs Discussion)**: a longer drive in the test, or a run on a real graphics card |
| 4.3.4 | softbody_game | 3 | 3 | |

### 4.4 smoke

| # | Item | Detail |
|---|------|--------|
| 4.4.1 | "F beside your car did not start the getting-in animation" | **Test timing, not a game bug.** In the failing run the animation's own log reads `enter`, `enter:done` (own car, door shut, no wanted level): F started the animation and it was over when the test looked, two frames later. A copy of smoke's steps (out with F, walk, eyes camera, F beside the car) starts the animation every time; no prompt (shopping, body, streetlife, garage) takes the key. Fixed in the test: it passes when the animation is going or its log gained `enter` after the press. An instant entry writes no `enter`, so the check still catches one |
| 4.4.2 | Runs after the fix | 3: one reached the getting-in step and passed it, then ran into the 600 s limit; one stopped at `main`'s knock-out (4.4.3); one at the sound test ("element is not visible", UI 8.5) |
| 4.4.3 | `main`'s stop ("reading 'vel'") | Found: the blind 3.5 s drive at about 100 km/h sometimes crashes hard enough to knock the player out (`Weapons.knockOut` gets the player out of the car), so there is no car at the "stop" step. On `main` as well **(Needs Discussion)**: drive the smoke car on the auto-pilot, or with damage to the player off |
| 4.4.4 | The checks before it | The same nine problems on both builds (quality steps, resolution, mouse capture: UI 8.5 gives them to the weapons and graphics sessions) |
| 4.4.5 | After the fix: firstdrive, boot (Light) | firstdrive passed (first drive median 7 ms, 0 new shader programs; warm median 6 ms, worst 26 ms); boot Light passed (title in 24.7 s) |

## 5.0 File sizes

Built here, without the texture assets (the asset folder is not on this machine).

| # | Build | `main` | Integration | Change | Largest shares |
|---|-------|--------|-------------|--------|----------------|
| 5.1 | lite | 31.26 MB | 38.88 MB | +7.62 MB | the five pilot car models, the cities, the building kit, the new code |
| 5.2 | Mini | 14.15 MB | 15.60 MB | +1.45 MB | garage +0.46 (engine library), cities +0.41 (city code), details +0.12, multiplayer +0.10, others under 0.1 each |
| 5.3 | Light | 14.77 MB | 17.46 MB | +2.69 MB | car models (Light copies) +1.27, garage +0.45, cities +0.41 |

| # | Item | Detail |
|---|------|--------|
| 5.4 | Light with its textures | `play/SBS-SandboxSimulator-Light.html` on `main` is 23.51 MB; +2.69 MB gives about **26.2 MB**, over the 25 MB e-mail limit **(Needs Discussion)**: leave the car models out of Light (−1.27 MB), load garage's engine library from the pack, or accept a bigger file |
| 5.5 | Mini growth | Every branch said "Mini unchanged" in looks and features, and that holds (4.2), but its file is 1.45 MB bigger **(Needs Discussion)**: accept, or move the garage's and the new cities' code to the pack (cities 9.2) |
| 5.6 | Playable files in `play/` | Not rebuilt: Mini there is mini720's, Light is `main`'s. Light needs the asset machine **(Needs Discussion)**: rebuild both there from this branch |
| 5.7 | Content pack | 22 MB limit kept; the room for building looks is about 4.4 MB (cities 6.3) |

## 6.0 Assumptions and constraints

| # | Type | Item |
|---|------|------|
| 6.1 | Constraint | No graphics card: all browser tests use software drawing (about 6 to 10 frames a second), which makes the driving tests slow and some flaky |
| 6.2 | Constraint | The texture assets and packs are not here: gl_limits, the HD people check and the pack build cannot run |
| 6.3 | Assumption | The test failures listed for `main` in the brief (smoke, missions 2 of 6, mini 8, gl_limits, people_hd) are the baseline; mini and smoke were run again on `main` here to compare |
| 6.4 | Assumption | Streetlife turning on street life in Mini (cheap scenes, people only) is wanted: it is in its report |

## 7.0 Open items from all branch reports

All marked **(Needs Discussion)** unless the branch says otherwise. Numbers refer to each branch's own report.

| # | Branch | Item |
|---|--------|------|
| 7.1 | integration | Pack limit 22 → 30 MB (3.4); Light over 25 MB (5.4); Mini +1.45 MB (5.5); `play/` not rebuilt (5.6); `chiprack` as a shelf (3.2); smoke's knock-out on the blind drive and its 600 s limit (4.4); gl_limits and people_hd on the asset machine (4.1.31) |
| 7.2 | physics | 12.1 the 48 % front-weight floor and stability control; 12.2 five 0-60 misses; 12.3 Eldorado; 12.4 C10 and limousine ratios; 12.5 pedestrian riding the bonnet; 12.6 M3 roll; 12.7 supercar cornering; 12.8 crash rebound too high; 12.9 softbody_game flaky on slow machines |
| 7.3 | audio | 9.1 nobody has listened; 9.2 limiter with automatic gearboxes; 9.3 which shops chime; 9.4 pedestrians' footsteps; 9.5 guard-rail crash sounds; 9.6 5 MB of WAV clips in the repository |
| 7.4 | ui | 8.1 where Weather, Flying, My Music sit; 8.2 phone, garage, shops redesign; 8.3 screenshots on preset cards; 8.4 four notifications at 720p; 8.5 smoke's 34 old failures |
| 7.5 | mini720 | 9.1 laptops reaching 30/27 fps (benchmark texts wanted); 9.2 processor headroom; 9.3 garbage per frame; 9.4 Retro look; 9.5 resolution or detail; 9.6 Lenovo model; 9.7 softbody_game on Mini (drop from Mini's list?) |
| 7.6 | graphics | 10.1 SMAA; 10.2 memory budgets; 10.3 rain glare; 10.4 pale blotches on dry roads; 10.5 shop-window light; 10.6 real-hardware costs; 10.7 Full edition not measured |
| 7.7 | body | 12.1 eating off screen; 12.2 tan lines; 12.3 bruises drawn; 12.4 no bicycles; 12.5 sprint meter; 12.6 speeds of beard, dirt; 12.7 skin dirt pattern |
| 7.8 | shopping | 9.1 clothes to the till; 9.2 gun shop, bar etc.; 9.3 "closed for a refit"; 9.4 queues; 9.5 shoplifting; 9.6 details' products through `registerGoods()` (the fittings now work, 3.2; the products are not yet wired); 9.7 calories when finished (works with body, 2.7); 9.8 the **H** key not in Settings |
| 7.9 | garage | 11.1 online designer (hosting, cost, privacy, opt-in); 11.2 dealer paint; 11.3 garage front inside walls; 11.4 body-shop ride height; 11.5 prices; 11.6 reliability breakdowns; 11.7 quick model vs physics (physics is now merged: enginebuilder passes); 11.8 engine library in the pack |
| 7.10 | children | 10.1 teenagers and school groups; 10.2 protecting adults with children; 10.3 play, voices; 10.4 people stepping round children; 10.5 −0.27 MB of look textures; 10.6 real hardware and Mini; 10.7 an adult with no shins in two pictures |
| 7.11 | buildings | 9.1 Light +7 % frame time; 9.2 photo-pack facade; 9.3 far buildings; 9.4 billboard art; 9.5 New York view set; 9.6 Medium budget; 9.7 nature's post collisions (done on nature, 2.19.2); 9.8 street trees in other cities |
| 7.12 | nature | 9.1 ground cover look; 9.2 Full one frame step slower; 9.3 hedges with collision; 9.4 flagpole collision; 9.5 pack road wear; 9.6 the flag; 9.7 litter and cars; 9.8 wide test view; 9.9 weather test flaky once; 9.10 planters and trees |
| 7.13 | details | 9.1 logo artwork; 9.2 Full and HD not seen; 9.3 shelf close-up +18 %; 9.4 Mini street labels; 9.5 Mini store pictures; 9.6 delivery trucks in traffic; 9.7 store signs; 9.8 rounded products in Full; 9.9 next furniture; 9.10 crisp packets |
| 7.14 | streetlife | 9.1 police radio, ambulance idle; 9.2 cycle lanes; 9.3 far traffic; 9.4 missions save and story (now passing, 4.1.22); 9.5 a bus stop in Mini; 10.3 no scene on the Las Vegas test spot |
| 7.15 | cities | 9.1 pack limit (3.4); 9.2 +0.41 MB in Mini; 9.3 gl_limits and the pack on the asset machine; 9.4 grand heists; 9.5 the limits in 7.2 to 7.5 (Seattle freeway, New Orleans streetcars, ferries) |
| 7.16 | multiplayer | 9.1 the "AI" mark; 9.2 school test; 9.3 a relay (TURN); 9.4 nickname list; 9.5 phase 4 |
| 7.17 | sketchcars | 9.5 generated cabins; 9.6 police car shape; 9.7 Challenger's empty cabin; 9.8 Light near 25 MB (now over, 5.4); 9.9 body-shop kits fit roughly; 9.10 Mini models; 12.1 one in three automatic results needs rules; 12.2.7 who checks each "good" model's picture; 12.3.10 more cars in Light; 13.12 the Sketchfab key stopped working; 13.13.2 softbody_game 2 of 3 |
| 7.18 | cars-half1 | 3.1 three downloads lie on their tails (an `up` setting); 3.2 `super` is the LB-Works widebody, `hatch` the Mk8 GTI; 3.3 dark lenses on pickup, m3, lexusls by day |

## 8.0 Head and how to repeat

| # | Item | Value |
|---|------|-------|
| 8.1 | Branch | `sbs-r30-integration` |
| 8.2 | Builds | `node web/build.mjs --lite`, `--mini`, `--light` |
| 8.3 | A browser test | `NH_HTML=web/dist/SBS-SandboxSimulator-lite.html [NH_CITY=seattle] timeout 600 node web/test/<test>.mjs` |
| 8.4 | Node tests | `node --import ./web/test/lib/three-node.mjs web/test/realperf.test.mjs [soft]`, `carbody.test.mjs all`, `carglb.test.mjs`, `enginebuilder.test.mjs`, `cities.test.mjs` |
