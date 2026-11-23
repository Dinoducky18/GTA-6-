# Report: crash damage that shows (`sbs-crash`)

## 1.0 Branch

| Item | Value |
| --- | --- |
| Branch | `sbs-crash` (from `main`), pushed to origin |
| Last code commit | `be6fa6e`; the report itself is the last commit on the branch |
| Build used | lite build only (`node web/build.mjs --lite`); the full build with the asset pack was not tried |
| New files | `web/src/vehicles/crumple.js`, `web/src/game/crashfx.js`, `web/test/crashlook.mjs`, `web/test/crumple.test.mjs` |
| Hooks in existing files | `vehicles/car.js`, `carparts.js`, `cage.js`; `physics/softbody_game.js`, `softbody_vehicle.js`, `softbody_worker.js`; `game/game.js`, `collide.js`, `carfx.js`, `roster.js`; `ai/traffic.js`; `core/settings.js`; `ui/ui.js`; `style.css`; `README.md` |

## 2.0 Why crashes did not show

| # | Cause | What was measured before |
| --- | --- | --- |
| 2.1 | The Settings button "Potato: the lightest settings in one click" (made for the Intel HD 620) sets Very low **and switches soft-body cars off**. The car is then on the cheap rigid model, whose crash was one shallow dent. This is very likely what the owner has been playing. | Wall at 30 / 60 / 100 km/h: 5 / 17 / 21 cm, no glass broken at any speed; a 5 m drop: nothing at all |
| 2.2 | With soft bodies on, the body bent but nothing else followed: the hook never told the glass or the lamps, and a bonnet with a broken latch stayed within two degrees of shut. | 75 cm of crush at 60 km/h, 0 panes cracked, 0 lamps out, in every run |
| 2.3 | The chase camera looks at the back of the car. A folded nose cannot be seen from there; what tells the player is steam, flying pieces, a bumper in the road. None of that happened below a near-wreck. | Screenshots |
| 2.4 | At low frame rates a soft-body car could push the car it hit aside untouched and drive on (the game sees a soft body once a frame; the contact picked the sideways axis). | Seen in the test under load; a soft body into a standing car moved its own front 4 to 9 cm |
| 2.5 | A traffic car that was hit was made a soft body only about six times in ten (a 0.15 s flag sampled four times a second), and a lightly hit one drove off again drawn as new. | Code and test |

The owner's "50 nodes and 500 beams" were already exceeded (170 to 192 nodes, 1,200 to 1,371 beams); the problem was what reached the screen.

## 3.0 What changed

| Area | Now |
| --- | --- |
| Cheap model (soft bodies off, other cars) | The end, side, roof or floor that was hit folds over a crumple zone while the cabin holds; bonnet or boot springs open or comes off; bumpers and mirrors fly; a door pushed in jams; wheels in the zone are pushed back, lean and steer wrong; glass and lamps in the zone break |
| Soft bodies | Glass cracks and breaks where the body bent or the blow fell; lamps go out; mirrors come off; a loose bonnet stands ajar and lifts with speed; a loose panel keeps its shape and is no longer shown crushed twice; a soft body that hits a rigid car takes the fold too |
| Both | Flying pieces and dust; steam from a quarter damage, then smoke, the engine cutting out, then fire; the crunch lasts as long as the car loses speed; camera shake; the driver is hurt by a stop from more than 35 km/h |
| Traffic | A hit car is reliably promoted; a car that shows damage no longer rejoins traffic as new (at most four stay standing in sight) |
| Saved cars | Each character's car keeps how its damage looks (`carLook` beside the existing `carDamage`; no new save key; old saves load as before) |
| On screen | Second line of the frame counter: `body: 180 nodes, 1,260 beams, 326 bent, 42 broken`, or `body: simple model (soft bodies off), 1 fold, 21 % damaged` |
| Settings | "Crash detail": By quality / Simple / Full, with one line of explanation. Simple is the default at Low and Very low |
| Also fixed | Very low allowed 6 soft bodies by an oversight (now 2); a repair with soft bodies off left the solver's damage and displaced panels behind (also on `main`) |

## 4.0 Before and after: what a player sees

Each cell: how far the drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched. "Before" is `main`. At Very low the "before" rear run was invalid (a mistake in my test at the time) and is left out.

**Very low, soft bodies off** (before: saloon, suv, boxtruck; after: saloon, hatch, suv, pickup, van, muscle, boxtruck, bus)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 0 to 7 cm; glass 0 to 1; lamps 0 to 5; panels 0; untouched 0/3 | 10 to 23 cm; glass 0 to 2; lamps 6 to 12; panels 0 to 2; untouched 0/8 |
| Wall, 60 km/h | 6 to 22 cm; glass 0 to 3; lamps 0 to 8; panels 2 to 3; untouched 0/3 | 38 to 73 cm; glass 1 to 4; lamps 8 to 15; panels 2 to 4; untouched 0/8 |
| Wall, 100 km/h | 5 to 21 cm; glass 0 to 3; lamps 0 to 5; panels 2; untouched 0/3 | 61 to 105 cm; glass 1 to 5; lamps 8 to 12; panels 2 to 6; untouched 0/8 |
| Sideways into a wall, 45 km/h | 1 to 11 cm; glass 0 to 3; lamps 0 to 5; panels 0; untouched 0/3 | 15 to 23 cm; glass 2 to 3; lamps 0 to 6; panels 1 to 3; untouched 0/8 |
| Backwards into a wall, 40 km/h | not measured | 36 to 50 cm; glass 0 to 3; lamps 6 to 7; panels 0 to 2; untouched 0/8 |
| Tripped sideways at 60 km/h | 0 to 6 cm; glass 0; lamps 0 to 5; panels 0 to 1; untouched 1/3 | 20 to 48 cm; glass 0 to 2; lamps 2 to 8; panels 0 to 2; untouched 0/8 |
| Dropped 5 m | 0 cm; glass 0; lamps 0; panels 0; untouched 3/3 | 13 to 26 cm; glass 0; lamps 0 to 5; panels 0 to 1; untouched 0/8 |
| Into a standing car, 60 km/h | 20 to 31 cm; glass 0 to 4; lamps 5 to 10; panels 1 to 3; untouched 0/3 | 26 to 82 cm; glass 1 to 3; lamps 8 to 12; panels 1 to 3; untouched 0/7 |
| ... the car that was struck | 16 to 26 cm; glass 2 to 3; lamps 3 to 10; panels 2 to 4; untouched 0/3 | 64 to 83 cm; glass 3 to 4; lamps 6 to 10; panels 3 to 4; untouched 0/7 |

**Very low, soft bodies on** (before: saloon, suv, boxtruck; after: saloon, hatch, suv, pickup, van, muscle, boxtruck, bus)

| Crash | Before: drawn body moved; panes cracked or out; lamps out; panels loose or off; cars that look untouched | After |
| --- | --- | --- |
| Wall, 30 km/h | 24 to 41 cm; glass 0; lamps 0; panels 0 to 1; untouched 0/3 | 24 to 42 cm; glass 0 to 4; lamps 8 to 12; panels 0 to 2; untouched 0/8 |
| Wall, 60 km/h | 71 to 77 cm; glass 0; lamps 0; panels 2; untouched 0/3 | 70 to 100 cm; glass 1 to 5; lamps 8 to 14; panels 1 to 4; untouched 0/8 |
| Wall, 100 km/h | 106 to 150 cm; glass 0; lamps 0; panels 2 to 4; untouched 0/3 | 108 to 233 cm; glass 3 to 7; lamps 9 to 18; panels 2 to 4; untouched 0/8 |
| Sideways into a wall, 45 km/h | 9 to 13 cm; glass 0; lamps 0; panels 1 to 2; untouched 0/3 | 7 to 15 cm; glass 1 to 3; lamps 0; panels 0 to 2; untouched 0/8 |
| Backwards into a wall, 40 km/h | not measured | 26 to 69 cm; glass 0 to 3; lamps 6 to 10; panels 0 to 1; untouched 0/8 |
| Tripped sideways at 60 km/h | 26 to 68 cm; glass 0; lamps 0; panels 0 to 2; untouched 0/3 | 17 to 83 cm; glass 0 to 4; lamps 0 to 13; panels 0 to 3; untouched 0/8 |
| Dropped 5 m | 6 to 12 cm; glass 0; lamps 0; panels 0 to 1; untouched 0/3 | 4 to 11 cm; glass 0 to 2; lamps 0 to 8; panels 0 to 2; untouched 0/8 |
| Into a standing car, 60 km/h | 9 to 71 cm; glass 0; lamps 0; panels 0 to 2; untouched 0/3 | 32 to 108 cm; glass 1 to 5; lamps 8 to 14; panels 0 to 7; untouched 0/8 |
| ... the car that was struck | 1 to 25 cm; glass 2 to 3; lamps 3; panels 2; untouched 0/3 | 70 to 92 cm; glass 3 to 7; lamps 6; panels 2 to 4; untouched 0/8 |

Low and High, saloon only (drawn body moved, cm, before to after):

| Crash | Low, off | Low, on | High, off | High, on |
| --- | --- | --- | --- | --- |
| Wall, 30 km/h | 5 to 19 | 24 to 25 | 5 to 19 | 26 to 26 |
| Wall, 60 km/h | 17 to 65 | 75 to 75 | 17 to 65 | 75 to 75 |
| Wall, 100 km/h | 21 to 100 | 127 to 127 | 21 to 100 | 128 to 128 |
| Sideways, 45 km/h | 9 to 23 | 13 to 14 | 9 to 23 | 13 to 13 |
| Backwards, 40 km/h | 17 to 44 | 45 to 45 | 17 to 44 | 45 to 45 |
| Dropped 5 m | 0 to 25 | 7 to 7 | 0 to 25 | 6 to 9 |
| Into a standing car, 60 km/h | 31 to 82 | 8 to 39 | 31 to 82 | 46 to 43 |

With soft bodies on the depth of the crush is the solver's and did not change; what changed there is glass (0 before, 1 to 7 panes after), lamps (0 before, 6 to 14 after) and the rest of section 3.0.

| Further check | Result |
| --- | --- |
| 18 frames a second (every frame held to 55 ms), saloon into a standing car at 60 km/h, soft on | Own front 40 cm, struck car's rear 76 cm |
| Same, at 100 km/h half a width to one side | 74 and 106 cm |
| Engine, soft body, wall at 100 km/h repeatedly | Black smoke after the first crash, on fire after the second |
| Engine, cheap model | Steam after the first, grey smoke after the third, black after the fourth, fire after the fifth |
| Save and reload, soft body | Front 77 cm before and after; same pane, lamps, bumper; damage 0.91 |
| Save and reload, cheap model | Front 66 cm before and after; damage 0.32 |
| Driver hurt | 11 to 15 health at 60 km/h, 43 at 100 km/h |

## 5.0 Cost

Longest frame of a 60 km/h crash, the car's own work on the main thread (step, picture, effects), milliseconds, three runs each. The build machine is shared, so single runs vary; all three are given.

| Preset | Before (`main`) | After |
| --- | --- | --- |
| Very low, soft bodies on | 12.4, 14.5, 48.6 | 6.3, 10.2, 29.3 |
| Very low, soft bodies off | 7.7, 9.3, 29.3 | 9.4, 11.4, 39.2 |
| High, soft bodies on | 7.6, 15.4, 35.2 | 27.2, 30.8, 50.5 |
| High, soft bodies off | 6.5, 10.6, 16.4 | 13.2, 14.2, 35.1 |

| Point | Finding |
| --- | --- |
| 5.1 Very low, soft on | Cheaper than before: the mesh now moves only the vertices whose cage nodes moved, normals wait until the shape stops |
| 5.2 Soft off | The one frame in which the car folds costs 2 to 4 ms more than the old dent |
| 5.3 High, soft on | **Worse: about twice the old worst frame.** Moving the mesh is not dearer (8.8 ms against 14.1); the extra is glass breaking into cubes, lamps, parts handed to the effects and pieces thrown, all in the impact frame. Not brought down further |
| 5.4 Solver | Unchanged: 17.5 microseconds per sub-step per vehicle against 17.8 on `main` (0.8 ms per 22 ms frame for one sedan); same worker, same caps |
| 5.5 Driving without crashing | 0.04 to 0.25 ms of car work per frame, as before |
| 5.6 Draw calls | One more (the pieces), only while pieces are in the air or on the road; its shader is compiled at load |
| 5.7 Memory per frame | Not isolated: the heap figure the test prints covers the whole game. The reviewer found no per-frame allocation by reading; it was not measured |

Frame by frame figures for Very low and High are in `web/README.md`, "Crash damage that shows", Cost.

## 6.0 Tests

| Test | Exit code | Note |
| --- | --- | --- |
| `web/test/crashlook.mjs`, Very low, 8 body types x 8 crashes x soft on/off (128 crashes) | 0 | No car looks untouched |
| `crashlook.mjs`, Low and High, saloon | 0 | |
| `crashlook.mjs` `NH_EXTRA=1` (setting, engine, save) | 0 | |
| `crashlook.mjs` `NH_FRAME_MS=55` (18 fps) | 0 | |
| `crashlook.mjs` `NH_COST=1` | 0 | |
| `web/test/crumple.test.mjs` (new, node) | 0 | Fold by speed and type, repair exact, saved look back to 4 mm, solver state back to 0.25 mm |
| `softbody.test.mjs` | 0 | |
| `straight.test.mjs` | 0 | Undamaged cars drive straight |
| `carbody.test.mjs` | 0 | |
| `softbody_seam.mjs` | 0 | |
| `softbody_game.mjs` | **1** | "the car went into the wall" / "did not reach the wall". **Fails the same two ways on the unchanged `main` build in this container (3 of 3 runs)**, so I do not attribute it to this branch, but it is not green |
| `glass.mjs` | 0 | |
| `bodyshop.mjs` | 0 | |
| `carperf.mjs` | 0 | |
| `wave3.mjs` | 0 | |
| `reload.mjs` | 0 | |
| `missions.mjs` | 0 | |
| `uicheck.mjs` | 0 on rerun | Failed once in each of two suite runs with different messages (HUD toasts; hit marker), passed 4 of 4 reruns alone and on `main`: flaky here |
| `crimes.mjs` (`NH_SMALL=1 NH_NOSHOTS=1`) | 0 | |
| `smoke.mjs` | not run | As instructed |

## 7.0 Review

A separate reviewer ran the game against the branch (no page or console errors in any run).

| # | Finding | Outcome |
| --- | --- | --- |
| 7.1 | A repaired car was crushed again when soft bodies came back on | Fixed |
| 7.2 | Repair with soft bodies off left solver-moved panels off their mounts | Fixed |
| 7.3 | A motorbike folded a car as deep as a wall would | Fixed (a crash counts for less against something lighter); not re-measured with a bike |
| 7.4 | A save made with soft bodies on, loaded with them off, brings back generic dents, not the crash | Not fixed |
| 7.5 | Switching soft bodies off mid-crash and on again loses most of that crash | Not fixed (settings toggle only) |
| 7.6 | At 8 fps a soft car into a rigid one can report impacts above its own speed | Not fixed; cause not established |
| 7.7 | Once, on an overloaded machine, a soft car went through a rigid one | Not reproduced at 18 or 8 fps |

## 8.0 Not done, simplified, or not verified

| # | Item |
| --- | --- |
| 8.1 | **The Potato button still switches soft bodies off.** I left it: whether the owner's laptop can afford them is a frame-time decision I could not measure. With them off the car now folds; "Soft-body cars: On" with "Crash detail: Simple" is the next step up (Needs Discussion) |
| 8.2 | Nothing was run on real graphics hardware or on the owner's laptop; all figures are software rendering on a shared 4-core machine |
| 8.3 | From the chase camera a frontal crash still shows mainly as steam, pieces and the bumper in the road; the folded nose itself is hidden by the car. I looked at chase and outside screenshots for the saloon; not for every type |
| 8.4 | The cheap model's fold is computed from one point, direction and speed; it has no structure. A car on the cheap model does not roll over (it never did), so its roof only flattens if it lands on it |
| 8.5 | Soft-body glass, lamps and mirrors go by how far the cage moved near them, not by forces |
| 8.6 | A saved soft body is drawn as new for the first half second to two seconds after loading |
| 8.7 | Flying pieces are one grey shape, not the car's colour |
| 8.8 | Crashed traffic cars now stand where they stopped until out of sight; if more than four stand in view the furthest is removed in view |
| 8.9 | The ajar bonnet was not confirmed in a picture; the tow-truck piece (another branch) was not considered |
| 8.10 | Screenshots are written to `web/test/shots/crashlook/` by the test and are not committed |
