# REPORT: sbs-merged (the six pieces together)

Branch `sbs-merged`. Last code commit: `aabcbf6`. Build tested: the lite build (`web/dist/SBS-SandboxSimulator-lite.html`); the full single file was built and only smoke-tested (see 1.5).

## 1.0 What failed or is uncertain (read this first)

| No. | Item | State |
| --- | --- | --- |
| 1.1 | Soft-body skinning budget check (`stutter.mjs --only causes`, the `cage.js` combination) fails now and then: the longest frame of a pass is over the 8 ms allowed | Open (Needs Discussion). 2 failures in 13 runs on the merged code (10.7 ms and 19.4 ms against 8 allowed; one more sample read 7.8); the `sbs-smooth` branch, run the same way on this machine, failed 1 of 11 for a different reason (a garbage-count check) and never went over 7.3 ms. The merged code looks about twice as slow in the typical case (median longest frame about 4 ms against about 2 ms), with the rare big spike coming from the one-piece smoothing of the car's normals (3 to 10 ms, which varies on this machine in both builds). Not fixed. It last passed on the final commit |
| 1.2 | `uicheck.mjs` (HUD toasts read after 30 frames) | Known flaky, still flaky: on the final code it passed 1 of 5 runs on the lite build and failed all 3 runs on the full build. Every failure is the same check: the toasts have run out by the time they are read (the game runs at about one frame a second here). No page or console errors in any run |
| 1.3 | `jobs.mjs` (all kinds), the fire check | Random: the fire check passed in 2 of 4 runs; when it fails it is "the fire would not go out" (field or car) in the time allowed. Passed in the earlier full run (exit 0) and in a rerun of fire alone. Not looked into further (Needs Discussion) |
| 1.4 | Two soft-body cars hitting a standing soft car at about 90 km/h never settle (the cage keeps growing for seconds) | Open, not caused by the merge: the review found the same on the pre-merge `main` build. In the solver or its car-to-car contact (`web/src/physics/`). Needs Discussion |
| 1.5 | Full single file (`web/dist/SBS-SandboxSimulator.html`, 46 MB) | Built, loads, plays without page or console errors in three `uicheck` runs, but only that: the full test list was not run on it (the machine is too slow). The `uicheck` toast check fails on it every time for the timing reason in 1.2 |
| 1.6 | A crashed soft-body car kept in a bought home's garage and taken out again | Partly fixed (2.5 below): panels, glass, lamps and the damage number now come back. The fold of the body itself comes back only when the car is a soft body again. At Low quality the test could not show that, so it is **not verified** at Medium or High |
| 1.7 | `crashlook.mjs` in full | Not run to the end: the whole matrix needs more than 40 minutes here. Run as two scoped runs instead (see 3.0). No failure line appeared in the part that ran |

## 2.0 Failures found, cause and fix

| No. | What failed | Cause | Fix |
| --- | --- | --- | --- |
| 2.1 | `property.mjs`: "the phone's app: apps 0", then the test hung | The test swaps in a stand-in phone with two methods. The game's frame loop calls `phone.frame()` every frame, which the stand-in lacked, so the loop died with a TypeError | Test only: the stand-in now hands everything but the app to the real phone (`web/test/property.mjs`) |
| 2.2 | `activitymap.mjs --play`: rubbish and bus lost money (rubbish $-2142), ambulance, drunk driver and street fight then also failed | The job self-test puts the truck down on a spot; a parked car was there; with crash damage in the game that is a crash, the engine caught fire and burned the driver to death (hospital bill of a tenth of the money). The jobs piece alone had no such fire | Test hook: `put()` in `web/src/game/jobtests.js` clears parked cars within 7 m first |
| 2.3 | `phone.mjs` failed once ("the cab is not driving the player") | Run while the asset download and the full build were using the machine; the cab sat still for 25 game seconds and the driver took the "short cut" | None needed: passes (exit 0) when run alone. A reminder to run tests alone |
| 2.4 | `crashlook.mjs` timed out at my 40-minute limit | Size of the matrix, not a failure | Run in scoped form |
| 2.5 | Review: the phone refused to open on any job shift ("Not during a taxi shift (E ends it)", even for tow), so the phone's cab and dispatch could never be used mid-shift | The phone borrows the character wheel's refusal rules (`roster.js`), and the jobs piece added shifts to them | `roster.refusal(i, phone)`: a job shift no longer stops the phone (races, mission locks, 3 stars and the rest still do) |
| 2.6 | Review: Stats app said "Story Act undefined" (also the story screen's act) | Two methods called `act` in `missions.js`; the later one hid the act-number one (existed in main) | Renamed the first `currentAct()`, callers updated |
| 2.7 | Review: Property app tile showed the text "hou" | The icon name `house` was shown as text | `kit.js` knows `house` as an icon |
| 2.8 | Review: Bank offered "Collect" for another character's business and did nothing | Not checked who owns it | Bank row only for the owner; a refusal is shown |
| 2.9 | Review: a crashed car put in a home's garage came out with a generic wreck | The record kept only the damage number | The record keeps the crash look as a save does (`property.js`, `saveLook` / `restoreDamage`); see 1.6 |

## 3.0 Tests with exit codes

Machine: 4 cores, software rendering, about 1 frame a second in play. One browser at a time. "Final" = code identical to `aabcbf6`. "Earlier" = run on an earlier commit of this branch (a merge-only change since then did not touch what the test covers; Needs Discussion if you want them all rerun).

### 3.1 Plain node

| Test | Exit | Commit |
| --- | --- | --- |
| straight, crumple, softbody, carbody, pacing, skyflash, weather, device (`*.test.mjs`) | 0 each | Final |

### 3.2 The pieces' own

| Test | Exit | Commit | Note |
| --- | --- | --- | --- |
| phone.mjs | 0 | Final | |
| property.mjs | 0 | Final | after 2.1 |
| property.mjs --plan 1 | 0 | Final | |
| crashlook.mjs scoped (low and high; saloon, suv, pickup; wall60, side, rollover, traffic; soft on and off) | 0 | Earlier | |
| crashlook.mjs NH_EXTRA=1 (settings row, engine, damage over a save) | 0 | Final | |
| jobs.mjs tow paramedic bus rampage cost | 0 | Final | |
| jobs.mjs (all) | 0 earlier, 1 on final | Final | fire check, see 1.3 |
| venues.mjs | 0 | Final | |
| stutter.mjs --only causes | 0 on final; 1 on two earlier runs | Final | see 1.1 |
| session.mjs verylow | 0 | Earlier | |

### 3.3 Regression

| Test | Exit | Commit | Note |
| --- | --- | --- | --- |
| reload.mjs | 0 | Final | |
| uicheck.mjs | 1 | Final | known flaky, 1.2 |
| wave3.mjs | 0 | Final | |
| missions.mjs | 0 | Final | |
| crimes.mjs (NH_SMALL, NH_NOSHOTS) | 0 | Final | |
| glass.mjs | 0 | Final | |
| weather.mjs | 0 | Earlier | |
| audio.mjs | 0 | Earlier | rewrites files in `web/test/audio/`; I restored them |
| music.mjs | 0 | Earlier | |
| activitymap.mjs --strict 1 --play 1 | 0 | Final | an earlier run failed `lostdog` once with +$0: the dog was 200 m away and the test's 150 second limit ran out; it passes alone |
| skyflash.mjs verylow | 0 | Earlier | |
| bodyshop.mjs | 0 | Final | |
| softbody_seam.mjs | 0 | Final | |
| districts.mjs | 0 | Earlier | |
| smoke.mjs, softbody_game.mjs | not run | | skipped as instructed |

## 4.0 The `cage.js` combination

| No. | Point asked | Result |
| --- | --- | --- |
| 4.1 | Repair, then crash again | Review script: after repair the body is back to 0 mm and damage 0; the second crash looked like the first. `crumple.test` passes |
| 4.2 | Soft bodies off and on on a crashed car | Drift about 0.6 mm per cycle (crashed) and 0.3 to 0.6 mm (repaired); the 3 mm limit holds |
| 4.3 | A save with a crashed soft car, reloaded | Fold 76.7 cm before, 76.8 cm after; same panels, glass, lamps. `crashlook` damage-over-a-save passes |
| 4.4 | A loose bonnet or bumper crushed twice | No: bent 0 to 5 mm |
| 4.5 | Other soft cars starved while the player's car keeps deforming | Four soft cars in a pile-up were all finished; none stayed queued. Not timed at a real frame rate |
| 4.6 | Changed or doubted | I changed nothing in `cage.js`, `car.js` or `crumple.js`. Doubt: 1.1 (a longer worst frame than `sbs-smooth` in this check) and that the combination was only checked at Low quality in these runs |

## 5.0 Seams played by the reviewer (fresh agent, running the game)

| Seam | Result |
| --- | --- |
| Phone in a club room, in a bought home, with pause and big map, with a character switch | Works |
| Phone on a shift, in a tow truck with a car on the hook | Was refused (2.5); fixed. Hook holds with the phone out |
| Bank collecting from an owned business; Property app; dispatch contact; cab from the phone | Work (Bank and icon problems fixed, 2.7, 2.8). A cab called while a jobs taxi shift exists: possible only after 2.5 (the shift case was not rerun after the fix) |
| Owned bar or club entered as a room | Free at night, unowned costs $15; buying or losing it at the door changes it at once |
| Sleeping at a home during a shift or encounter | Refused ("Finish what you are doing first"). Knocked out on a shift: wakes at the bought home, shift ended |
| Save with everything, loaded; an old save without the new keys; saves with junk in the new keys | All load, no errors |
| Controls screen and README key table | Agree with the keys (T phone, [ and ] hours, Y later) |

Left as is (Needs Discussion): the phone's Jobs app lists street-encounter sites such as "Drunk driver" (cosmetic); the owned-venue free door looks at property within 30 m of the venue, and any of the four characters gets it (a venue door can be up to 170 m from its marker, only the club has a door rule today); `property.list()` is rebuilt each time while standing at a club door at night.

## 6.0 Not verified

| No. | What |
| --- | --- |
| 6.1 | The full single file under the full test list (46 MB; too slow here) |
| 6.2 | Gamepad (phone on the d-pad) and mouse-driven phone use |
| 6.3 | Real frame rates: nothing was timed on real hardware |
| 6.4 | A crashed soft car's body fold through a garage at Medium or High quality (2.9) |
| 6.5 | The fixed phone-on-a-shift behaviour was covered by `phone.mjs` and `jobs.mjs` passing, not by a new test of its own |

## 7.0 Where the file is

The finished game is built to `web/dist/SBS-SandboxSimulator.html` (full, 46 MB, works offline) and `SBS-SandboxSimulator-lite.html`. `web/dist/` is not tracked by git; build with `node web/tools/fetch_assets.mjs` then `node web/build.mjs`.
