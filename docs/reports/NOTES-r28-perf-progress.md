# Round 28 perf: progress notes

Branch `sbs-r28-perf` (from main `bb90772`, main `eb0a373` merged). Machine: 4 cores, no graphics chip (SwiftShader software drawing): frame rates are far below a real laptop's; draw calls, triangles and script time carry over.

## 1.0 Tools (new this round)
| # | Tool | Use |
|---|------|-----|
| 1.1 | `web/test/r28render.mjs` | Real-time drive, Mini guard held from the title; per-pass draw calls/triangles, frame interval median / 1 % low / worst, script time, perf parts; `--eval "<js>"` switches something off for a cost test |
| 1.2 | `web/test/r28shadowwho.mjs` | One frame's draws by pass and object (calls, triangles) |
| 1.3 | `web/test/r28subprof.mjs --root <fn>` | Sampling profile of one function's calls during a stepped drive |
| 1.4 | `web/test/r28bootprof.mjs` | Time to title, and a profile of the start |

## 2.0 Findings
| # | Finding | Evidence |
|---|---------|----------|
| 2.1 | Mini Modern on software drawing is limited by pixel shading: a quarter of the pixels = 2.1x faster; shadows off saves 32 draw calls but no time; flat materials 60 ms vs real 235 ms vs plain lit 149 ms | `r28perf/render-mini-*.json` |
| 2.2 | A cheaper lighting model for Mini (Blinn-Phong + sky reflection on smooth surfaces only) gained nothing measurable (235 -> 233 ms): reverted | |
| 2.3 | The game's own script in Mini is light (median 1.7 ms stepped); script is not Mini's limit here | `r28perf/stutter-mini-before.txt` |
| 2.4 | High (Full code): "soft body" spikes 28-73 ms were really `readyParked` (round 26): first-time model readying (wheels, suspension, welds, up to 73 ms) and the standby Car (13-49 ms) made again and again for parked cars beside the road | timer split in `game.js` |
| 2.5 | Countryside "draw 250-300 ms" frames were one spot where the test car was stuck (0 km/h, 1.2 M triangles in view), not uploads | `drive_stutter.json` slow list |
| 2.6 | Garbage: readying wheels made ~120 KB a frame (tyre built from small arrays) | `--alloc` |
| 2.7 | Mini compiles 128 programs at start, 10 for passes it never uses; no parallel compile on SwiftShader | |
| 2.8 | Steady play re-checks no material programs; `getParameters` garbage is first use of new materials | `customProgramCacheKey` counting |

## 3.0 Changes
| # | Change | File |
|---|--------|------|
| 3.1 | Rentals (bikes, boats, planes) made one per check, 0.3 s apart | `game/fleet.js` |
| 3.2 | Parked-car readying in steps within 3 ms a frame; standby Car only for a parked car in the path, at most one per 2.5 s; notes name slow steps | `game/collide.js` |
| 3.3 | `prewake` and `ready parked` timed as their own parts (were inside "soft body") | `game/game.js` |
| 3.4 | Tyre vertices written straight out (no arrays) | `vehicles/wheels.js` |
| 3.5 | Motion vectors: one material per mesh kind (no program flip) | `render/motion.js` |
| 3.6 | Mini warm-up skips upscaler, motion vectors, SSR, shafts (128 -> 118 programs) | `render/pipeline.js` |

## 4.0 Next
| # | Step |
|---|------|
| 4.1 | A/B drives running: `r28perf/ab-*.txt` (before = main build in scratch worktree) |
| 4.2 | Pictures before/after per edition into `web/test/shots/r28perf/` |
| 4.3 | Tests: boot (3 editions), r25crash, firstdrive, carbody quick, softbody_game |
| 4.4 | Report `REPORT-sbs-r28-perf.md` |
