# Round 26 perf: progress notes (paused at the parent session's request)

Branch `sbs-r26-perf`, from main `56ca151`. Work is unfinished; nothing here has been through the full test list yet.

## 1.0 Done so far (item 1 of 7: the first-collision hitch)

| # | What | Where | State |
|---|------|-------|-------|
| 1.1 | Cause found with the new profiling probe `web/test/r26hitchprof.mjs`: the first crash hits parked cars. In that one step: each parked car becomes a full car (`Parked.takeOver` -> `spawnCar`, 13-33 ms each, mostly first-time wheel and suspension shapes), both bodies are folded (`crumple`/`fold`/`smoothSkin`/`floorCar`, up to 58 ms, cold unoptimised code plus the panel weld table built once per model), and the crash sounds/glass hooks (5-20 ms) | logs in `web/test/r26logs/` | Done |
| 1.2 | Crash code warmed at load: a never-shown car is crashed 8 times behind the title screen, then dropped (about 250-400 ms at load here) | `game/collide.js` `warmCrashCode`, one call in `game/game.js` init | Built, measured |
| 1.3 | A soft-body car's fold goes through the one-fold-per-frame queue (`crumpleSoon`) instead of folding at once | `physics/softbody_game.js` | Built |
| 1.4 | Parked cars near the player (nearest to where the car will be in 1.5 s first): wheel/suspension shapes and panel/shell weld tables made ahead, 3 ms budget every 4th frame; unbuilt bodies asked of the worker | `game/collide.js` `readyParked`, `vehicles/carparts.js` `skinWeld` (split out of `smoothSkin`, same result), one line in `game/game.js` | Built; on the test drive the two cars hit at frame ~38 are still not ready in time (needs Discussion: the crash is only ~2.5 s into driving) |
| 1.5 | Result so far (High, software drawing, noisy): worst marked frame 151-196 ms before -> 118 ms on the latest run; vehicle-physics part 91-97 -> about 65 ms. **Target of 33 ms not reached yet** | | Open |

## 1.6 Continued in the parent session (the child session's checker blocked these edits)

| # | What | Where | Result |
|---|------|-------|--------|
| 1.6.1 | Standby car: the parked car likeliest to be hit next (nearest to where the player's car will be in 1 s) has its Car made ahead, out of the scene, and handed over by `Parked.takeOver` | `game/collide.js` `readyStandby`/`takeStandby`, `game/game.js` `spawnCar(..., pre)`, `ai/parked.js` | First-crash frame 175 -> 104 ms; vehicle physics 100 -> 48 ms (`r26logs/hitch_standby_high.txt`) |
| 1.6.2 | See-through two-sided materials drawn in one pass (three.js drew them twice and re-looked-up their shader program each time, every frame) | `render/drawsort.js` (`Material.forceSinglePass` defaults to true; `twoPassTransparent` opts back in) | Material re-checks ~15 a frame -> 0 (`web/test/r26matprobe.mjs`) |
| 1.6.3 | Building visibility gather: typed array grown when full, list not emptied each time | `world/visibility.js` | |
| 1.6.4 | Garbage while driving (High, 3 legs): 477 -> 444 KB a frame (`r26logs/alloc_before_high.txt`, `alloc_after1_high.txt`); boot and firstdrive pass | | |

## 2.0 Next steps when resumed

| # | Step |
|---|------|
| 2.1 | Item 1: get the hit models ready earlier (start readying at the title for the parked cars round the start spot, or ready on foot before the player enters the car); consider a pre-made standby Car for the nearest parked car in the car's path; then measure with `r25hitch.mjs` (no profiler) at Low/High/Ultra |
| 2.2 | Item 2: garbage per frame (`drive_stutter.mjs --alloc`), top allocators, before/after at Low/High/Ultra |
| 2.3 | Item 3: separate instanced copies of the 28 shared materials keeping onBeforeCompile/defines/customProgramCacheKey (`r25matprobe.mjs`), pixel-compare pictures |
| 2.4 | Item 4: other hitches over 50 ms in the first 2 minutes (drive, walk, fly) |
| 2.5 | Items 5-7: avg/1 %/0.1 % lows before/after, Light/Mini checks (Mini at most 22,000,000 bytes), the full test list, `REPORT-sbs-r26-perf.md` |

## 3.0 How to resume

1. `git checkout sbs-r26-perf`; `node web/build.mjs --lite` (about 1 s).
2. Probe: `timeout 1500 node web/test/r26hitchprof.mjs 40 --quality high --over 45 > web/test/r26logs/x.txt 2>&1` (do not pipe into `head`: it cuts the log). Line 2 lists timed calls: `kind <model>` with the models ready at that moment, `spawnCar` ms, `fold` shell/normals/panels/rest ms.
3. `game.readyKinds` (a Set) shows which parked models are ready; `game.crashWarmMs` the load-time warm cost.
4. The parked car is still built in the crash step (`game/game.js` `onParkedHit` -> `parked.takeOver`): that is the remaining piece of 2.1.
