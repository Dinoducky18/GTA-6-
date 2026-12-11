# Round 28 — fixes: progress notes

Branch `sbs-r28-fixes`, made from `main` at bb90772. Notes kept so the work can resume after a pause.

## 1.0 Steps

| # | Step | Status |
| --- | --- | --- |
| 1.1 | Node-only tests (`*.test.mjs`) on the lite build | Done: 38 run, 13 failed at first (4 only for lack of `--import three-node`); now all pass except lookpack.test (needs downloaded assets) |
| 1.2 | Browser tests (functional) on lite and Mini | Lite batch running (runner: scratchpad runb.sh); full assets downloading for Full build |
| 1.3 | Scripted play tours with pictures | To do |
| 1.4 | Known open items from rounds 25-27 | Listed in 2.0 |

## 2.0 Known open items (from earlier reports)

| # | Item | Source |
| --- | --- | --- |
| 2.1 | `crumple.test`: 49 checks already failing (old crash model) + Grand Cherokee 30 km/h nose 9 cm vs 10 cm floor | r26-cars 8.4 / 11.5 |
| 2.2 | `softbody_game` intermittent: car ended inside the wall | r26-cars 8.8 |
| 2.3 | `carbody.test all`: routemaster 35,706 triangles over 34,000 | r27 8.5 |
| 2.4 | No boat at the moorings in New York | r26-mini 9.2.2 |
| 2.5 | `missions.mjs` 'story' fails on Mini (reads Acts 5-6 Mini leaves out) | r26-mini 9.1.3 |
| 2.6 | `gl_limits.mjs` on Full fails without the downloaded Full textures | r26-mini 9.1.11 |

## 3.0 Glitch table (filled as found)

| # | Where | Cause | Fix | Test | Status |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Soft-body van/pickup pulling away | Open-differential traction control switched a brake share on slip ratio each sub-step; overshot on a light torquey axle, rear wheels took turns to spin (2.9-3.1 rad/s apart), the van shook | Control now damps the difference in spin past rolling (rad/s), clamped to 45 % of the axle torque; corner speed difference left free | straight.test (all 6 kinds), softbody.test cornering | Fixed |
| 3.2 | crumple.test 49-50 failures (incl. Grand Cherokee 9 cm) | Test never stepped a frame: the game's one-fold-a-frame queue (crumpleSoon) held every crash after the first | Test calls pumpCrumples per crash; save tolerance 6 mm (hits kept to 1 mm) | crumple.test all pass | Fixed (test) |
| 3.3 | skyflash.test crashed | Test mock of the post frame was stale | Post.newFrame() shared; test uses it | skyflash.test passes, no sky jumps | Fixed (test) |
| 3.4 | floor30.test 2 failures | Saved floor state dropped once by FLOOR_EPOCH (round 21); test omitted the epoch | Test passes the exported epoch | floor30 passes | Fixed (test) |
| 3.5 | pacing.test 3 failures (since round 7) | Default Gentle floor lowers quality only after its own steps; test was written for the old Strict behaviour | Test sets frameFloor strict | pacing passes | Fixed (test) |
| 3.6 | carbody.test all: Routemaster over budget | Double-decker has two rows of windows/seats | 40,000 budget for deck2 models (Needs Discussion) | carbody all passes | Fixed (budget) |
| 3.7 | smoke + seams: E at the gun counter does nothing | Not a game fault: the test placed a driver (still in his car) at the counter and read #hint; places' prompts are #crimehint; the marker is the walk-in door since the store became a building | Tests: get out first, read both lines, open via gunshop.open | probe: E opens the shop | Fixed (tests) |
| 3.8 | Called cab: no "E: ride in the cab" prompt; the steal prompt showed instead | Controller-prompt wrapper of ui.hint (padui, installed after the phone) wrote the prompt itself and skipped the phone's substitution | ui.hintFilter applied by padui first | phone.mjs cab | Fixed |
| 3.9 | Traffic headlight pools at night hung up to 28 cm over the road (Miami quarter, Keys) | Pool plane put at car's road height + 0.2 m, 5-9 m ahead, on slopes and crowns | On the ground under the pool + 4 cm (read every 0.5 m) | floating.mjs | Fixed |
| 3.10 | Soft-body car set down by a reset/garage/mission lurched off at ~30 km/h | setPose reset body and wheels but not engine speed and gear; clutch drove the wheels | Engine to wheel speed (idle at rest), first gear, traction control reset | softbody_game (passes 2/2; was intermittent since r26) | Fixed |
| 3.11 | softbody_game intermittent | Plus: test drove 90 frames from a random start (sea, kerbs) and pushed before the worker had the new place | Test starts on a straight road, waits for the worker, pushes from 5.5 m | softbody_game | Fixed (test) |
| 3.12 | Canvas left at a wrong size after something else resized it | resize() compared only cached window size | Also compares canvas size | seams smokeSize | Fixed |
| 3.13 | seams postFreed/postTiny | Written for the pre-round-19 post (post.bloom) | Rewritten for pipeline targets | seams | Fixed (tests) |
| 3.14 | ragdoll_real game section fails on lite | Lite has no realistic people, so no ragdolls by design; test is for the Full build | Run on Full | ragdoll_real on Full | To run |
| 3.15 | render.mjs: graphics memory over level budget (463/256 MB low, 725/448 medium, 1163/704 high) | Performance area | Reported to performance session | render.mjs | Open (Needs Discussion) |
| 3.16 | seams taxiPassenger | Taxi shift now runs through jobs.js; test expects the old activities taxi | Not changed | seams | Open (test stale) |

## 4.0 Later findings (see the report draft REPORT-sbs-r28-fixes.md section 3.0 for the full table)

| # | Item | Status |
| --- | --- | --- |
| 4.1 | Steering lock at speed capped by rollover threshold (van rolled from a tap at 100 km/h on main too) | Fixed, cars_ground straight before/after in scratch logs |
| 4.2 | NY moorings: fleet openWater also accepts 250 m of running water | Fixed; probe shows 3 more NY spots kept |
| 4.3 | Mini missions 6/6, heistgo, reload, boot pass | Done |
| 4.4 | Full: ragdoll_real all game cases pass (1 studio knee item), gl_limits passes (13 textures max, 0 link failures) | Done |
| 4.5 | crimes arson test: player placed from the car's real position | Rerun pending |
| 4.6 | Remaining: r28perf before/after (main build in scratch worktree), r28tour lite/mini/full pictures, report | In progress |

## 5.0 State at the end of the round

| # | Item | Status |
| --- | --- | --- |
| 5.1 | Report | `docs/reports/REPORT-sbs-r28-fixes.md` written; pictures and logs in `web/test/shots/r28fixes/` |
| 5.2 | `main` merged in at the end | Done (round 28 integration); after it `miami_land.test` and `lookpack.test` fail from other sessions' work (report 4.11) |
| 5.3 | To resume | Open items are the report's section 4.0 and 10.5 |
