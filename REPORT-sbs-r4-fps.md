# Report: the 30 fps floor (branch `sbs-r4-fps`)

## 1.0 In one paragraph

The tuner now has a fast half, the **floor** (`web/src/core/floor.js`). When the 1 % low is about to fall under 30 it takes quality away within 1.5 s, by a fixed ladder of 18 steps (largest saving, least harm first), and gives it back one step at a time, never faster than once a minute. Against a simulated machine the real tuner code reaches a 1 % low of 30 within 8 to 17 s on every device that can draw the emptiest picture at 30, from a quarter of an Intel HD 620's cost to 1.5 times it. **No graphics chip was available: real GPU time was not measured** (see 7.0). The owner's frame counter is the real test.

## 2.0 What the player sees

| 2.1 Item | Behaviour |
| --- | --- |
| Frame counter | second line: `floor 30: 34 held` (or `at risk`) and, when something was given up, `quality step n/18` |
| Toast | "Keeping the frame rate steady: picture quality lowered", once per session, on the first step down |
| Frame rate setting | choices unchanged. Automatic now holds a 30 floor and goes to an even 30 pace with the first step; 60 or 45 chosen by hand is honoured, and the help line says the slowest 1 % is kept at 30 whatever is chosen |
| Settings | the player's own values are never rewritten; the floor works on a copy (`game.eff`), so everything returns exactly at level 0. Kept in `settings.device.floor`; "Detect my device" clears it |

## 3.0 The ladder (in the order given up)

"Estimated saving" is the share of a frame's cost on the reference machine (an HD 620 at High, graphics-bound) from the model in `floor30.test.mjs` and the README's draw-call and pixel numbers. **None of these is measured on a graphics chip**; "Measured here" is what was measured on this machine (script time of applying the step in the lite build, `floorgame.mjs`).

| 3.1 Step | What changes | Estimated saving | Measured here |
| --- | --- | --- | --- |
| 1 | shadows off | 16 % | step costs 1.6 ms once |
| 2 | picture 85 % | 15 % | 2.7 ms once |
| 3 | picture 70 % | 16 % | 3.0 ms once |
| 4 | draw distance and far detail x0.7 | 10 % | 1.7 ms once |
| 5 | trees, grass, street furniture x0.6 | 7 % | 3.4 ms once |
| 6 | no planar reflections, no post effects | 14 % | 1.6 ms once |
| 7 | picture 55 % | 15 % | 5.7 ms once |
| 8 | particles and effects x0.5 (rain 8000 to 4000) | 3 % | 3.1 ms once |
| 9 | soft bodies on the player's car only (Crash detail Simple) | 2 % script | 1.5 ms once |
| 10 | no hair simulation | 3 % script | (Needs Discussion: done by giving the people pool its Low figures, which also lowers the player's hair detail) |
| 11 | no soft bodies, simple crumple model | 2 % script | 1.7 ms once |
| 12 | people and traffic x0.6 | 7 % script | 3.1 ms once |
| 13 | plainer interiors | 2 % | not separately measured |
| 14 | rain x0.5 more; window glass detail | 3 % | glass detail flag is set (`game.floorGlass`) but `glass.js` does not read it yet (Needs Discussion) |
| 15 | picture 45 % | 12 % | |
| 16 | draw distance x0.45, trees x0.25 | 10 % | |
| 17 | people and traffic x0.3 | 7 % script | |
| 18 | traffic, street people, animals every second frame (with the time of both); picture 0.4 of the window (never lower) | 15 % script | camera, player's car and input stay at full rate |

Not done: "interior detail" and "window glass detail" are only partly wired (13 uses the interiors' cheapest table; glass detail is a flag nothing reads yet).

## 4.0 Simulated devices (`web/test/floor30.test.mjs`, plain node)

Model: frame = max(script, graphics) with noise, a 14 ms hiccup every 4 s, one frame in 120 40 % dearer, whole refreshes on a 60 Hz screen. Speed 1 is an HD 620 at High: about 55 ms, 18 fps (what the owner reports). Started at High, frame rate Automatic.

| 4.1 Device | Frames/s at start | Emptiest picture | Can hold 30 | Level after 60 s | Last step down at | 1 % low, 22 to 58 s |
| --- | --- | --- | --- | --- | --- | --- |
| 0.25x (fast) | 70 | 2.6 ms | yes | 0 / 18 | none needed | 30.0 |
| 0.5x | 35 | 5.1 ms | yes | 2 | 7.7 s | 30.0 |
| 0.75x | 23 | 7.7 ms | yes | 6 | 8.4 s | 30.0 |
| 1x (HD 620) | 17 | 10.2 ms | yes | 8 | 9.1 s | 30.0 |
| 1.5x | 12 | 15.3 ms | yes | 16 | 15.7 s | 30.0 |
| 2x | 9 | 20.5 ms | borderline | 18 | 17.2 s | 30.0 |
| 3x | 6 | 30.7 ms | no | 18 | 7.7 s | 20.0 |
| 4x | 4 | 40.9 ms | no | 18 | 7.6 s | 20.0 |
| 5x | 3 | 51.2 ms | no | 18 | 7.7 s | 15.0 |

Devices that cannot hold 30 at the emptiest picture go to the end of the ladder in about 8 s and stay there; nothing it controls is left unspent.

| 4.2 Other checks | Result |
| --- | --- |
| Ten minutes, 0.5x / 1x / 2x | at most 1 step up in any minute; any two steps up at least 60 s apart; windows away from a try all at 30 (one 20 s window at 2x was under, next to a failed try) |
| Margin (0.25x Ultra, 0.33x, 0.37x at High) | 0 steps, the player's settings untouched |
| A 100 ms spike every 10 s | 0 steps, 1 % low 30.0 |
| Repeated 100 ms frames (every 1.2 s) | steps down one at a time (6 steps) |
| Player's Ultra / shadows / 1.0 on a machine that slows down | floor lowers what is drawn to 0.40, shadows off; the player's settings still Ultra / on / 1.0 |
| Saved state | loads the level; damaged values (7 kinds) load safely; the saved level holds 30 on load |
| A step up that fails (cliff in the model) | undone within 2 s, remembered per step, wait doubles |

## 5.0 Long frames before and after (`session.mjs`, lite, Very low, scenes at half length)

The run is not the same twice; single scenes move by a third. **No long-frame fix was made in this round** beyond the floor itself: the existing per-frame budgets in streaming (2.5 ms) and the queues of earlier rounds were already in. The table shows the build of `main` against this branch, to show the floor costs nothing in play.

| 5.1 | main | this branch |
| --- | --- | --- |
| long frames a minute, all of play | 223.0 | 225.7 |
| worst frame | 100.7 ms (garbage collection, click on Play) | 89.2 ms (same) |
| script median, first minute | 1.60 ms | 1.40 ms |
| KB a frame, first minute | 190 | 194 |
| shader programs at the end | 110 | 110 |

Remaining causes (by time over the limit, this branch): streaming 194 ms, vehicle physics 157 (one 49 ms frame in the police chase), car bodies 152, audio 99, garbage collection 81 (click on Play, 89 ms), soft body 72, vehicle visuals 69. (Needs Discussion: the 89 ms collection at the click on Play, the one 49 ms physics frame, a 26 ms hud frame, a 33 ms spread frame; not fixed, in other sessions' areas or not reproducible.) The floor answers repeated long frames; it cannot remove a single one.

## 6.0 What it costs

| 6.1 Cost | Amount |
| --- | --- |
| Per frame | one ring write and an addition; two small looks a second (no allocation; a sort of up to 600 numbers twice a second for the counter) |
| Memory | six small typed arrays (about 12 KB) |
| Applying a step | 1.5 to 5.7 ms once (software renderer, lite build); no shader program compiled in any step (checked at all 19 levels) |
| Quality | the whole point: what it takes away, see 3.0 |

## 7.0 Tests, on the final commit (exit codes)

| 7.1 Test | Exit |
| --- | --- |
| floor30.test.mjs, pacing.test.mjs (unchanged), device.test.mjs, skyflash.test.mjs, weather.test.mjs, straight.test.mjs | 0, 0, 0, 0, 0, 0 |
| floorgame.mjs (new), reload.mjs, uicheck.mjs, wave3.mjs, missions.mjs, glass.mjs | 0, 0, 0, 0, 0, 0 |
| audio.mjs, music.mjs, activitymap.mjs --strict 1, skyflash.mjs verylow, NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs | 0, 0, 0, 0, 0 |
| stutter.mjs --only causes, budget.mjs --script 1 --views none | 0, 0 |
| weather.mjs | 1 on the first commit (a floor step reset a forced snowstorm to the player's weather setting, because the test leaves the tuner on and software drawing is slow); fixed (`applyFloor` keeps the weather), then 0. reload.mjs and floorgame.mjs were run again after that fix: 0, 0. The other browser tests ran before the fix, which touches only `applyFloor` |

Changed in existing tests: `test/lib/play.mjs` leaves the tuner on with `NH_TUNER=1` (the other tests' own stop code still works). `pacing.test.mjs` needed no change (the floor runs beside `govern`, not inside it).

## 8.0 What could not be measured

| 8.1 Not measured | Why |
| --- | --- |
| Real graphics time of any step | the build machine has only a software renderer; the savings in 3.0 are estimates from a model and from draw-call and pixel counts |
| Whether the first guess of a step's size is right on an HD 620 | the size comes from the estimates; a wrong one is corrected by the next look 1.5 s later |
| Whether a tried step up fails | the main thread's time cannot see the chip's; it is a trial, bounded to about 2 s of low frames per try, tried less often after each failure |
| 1 % low as the owner's counter shows it | the counter's own number (last 240 frames) is unchanged; the floor line shows its own, over the last ~10 s |

## 9.0 Open items (Needs Discussion)

1. Hair step lowers the player's hair detail too (see step 10).
2. Window glass detail is not wired in `glass.js`.
3. Trials: a failed step up costs about 2 s under 30 per try; if that is unwelcome the first wait can be raised from 60 s.
4. On a 60 or 45 chosen by hand the slow path still tries to hold that rate (as before); the floor holds 30 beneath it.
