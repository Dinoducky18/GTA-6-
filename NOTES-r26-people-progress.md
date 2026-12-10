# sbs-r26-people: progress notes (paused)

Paused at the parent session's request. This is a work-in-progress commit. The final report (REPORT-sbs-r26-people.md) has not been written yet.

## 1.0 Done

| # | Item | State |
| --- | --- | --- |
| 1.1 | `web/tools/mocap_cmu.mjs`: CMU motion-capture trials (walks and runs of subjects 02, 07, 08, 16, 35, 39, 69) are converted to the game's joint angles. Each one is cut into gait cycles at the left heel strike, averaged, and stored as Fourier series. Bad trials are rejected automatically (knees bending backwards, broken joins, marker jumps). Each subject's knee calibration offset is corrected | done |
| 1.2 | `web/src/game/mocap_data.js` (generated): 21 cycles, 36.6 KB. Credit: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | done |
| 1.3 | `web/src/game/mocapgait.js`: plays the captured cycles. Each person walks like one of 5 captured people (chosen by their seed) and is blended by speed. Above the fastest capture (about 3.5 m/s) the run is stretched. The person's own style is laid on top (arms, sway, bounce, stoop, lean, stance width) | done |
| 1.4 | `poses.js`: `gait()` uses the captured cycle when walking or running forwards (sideways, backwards, turning on the spot and limping keep the old rule-based motion). `move()` takes the capture's step length so the feet are not dragged | done; the walk/run/stop strips look human |
| 1.5 | `hair.js`: (a) strands no longer span gaps between guides that have parted (the stray lines across faces and necks), using a fade relative to the spacing at the roots; (b) an ellipsoid fitted to each head's own scalp (hair sits on the scalp, the ponytail is attached); (c) the face is kept clear below the brows; (d) hair under hats lies flat; (e) every strand keeps some of its shape, so a stop no longer throws hair into a ball; (f) a layer of cards under long hair hides skin at the nape; (g) short beards are denser and finer, with nothing growing on the lips | done; checked on Miami's 4 characters and 12 street people |
| 1.6 | Tests: `web/test/people_motion.mjs` (measure plus strips) and `web/test/people_hair.mjs` (shots; the `fit` part needs `Hair.fitStats` and `restDistance`, which are not written yet) | partial |

## 2.0 Next (to resume)

| # | Step |
| --- | --- |
| 2.1 | Assets: `node web/tools/fetch_assets.mjs` has finished (web/assets/full, web/assets/people). `web/tools/people_hd.py` has not been run (People HD files) (Needs Discussion) |
| 2.2 | Check the beard tweak. Check all 6 cities: `NH_HTML=web/dist/SBS-SandboxSimulator.html node web/test/people_hair.mjs shots` |
| 2.3 | Write `Hair.fitStats(fig)` and `Hair.restDistance(fig)` for the `fit` part of people_hair.mjs |
| 2.4 | The turn strip camera now follows the person. Run `people_motion.mjs strips` with `NH_BASE=<main build>` to get before/after pictures. Main is built in a worktree at 56ca151 (`git worktree add <dir> 56ca151`, symlink web/assets, `node web/build.mjs`) |
| 2.5 | The 0.8 and 2.0 m/s walks still show 9 to 11 cm of foot slide in the measure (1.4 m/s: 0.3 cm). Check the step length at the ends of each family's speed range |
| 2.6 | Not started: idles, conversations, sitting, getting in and out of cars, reactions (still the round-25 motions) (Needs Discussion) |
| 2.7 | Crowd frame cost (people_crowd_perf.mjs at Low/High/Ultra), Mini and Light sizes (+37 KB of data, plus code), then the full test list, the report, and the summary to the parent session |
