# Round 28 perf: progress notes

Branch `sbs-r28-perf` (from main `bb90772`). Machine: 4 cores, no graphics chip (SwiftShader software drawing): frame rates are far below a real laptop's; draw calls, triangles and script time carry over.

## 1.0 Tools
| # | Tool | Use |
|---|------|-----|
| 1.1 | `web/test/r28render.mjs` (new) | Real-time drive, Mini guard held; per-pass draw calls/triangles, frame interval median / 1 % low / worst, script time, perf parts. Writes `web/test/r28perf/render-<out>.json` |
| 1.2 | `web/test/drive_stutter.mjs` | Stepped drive: script time per frame, worst parts |

## 2.0 Log
| # | Step | State |
|---|------|-------|
| 2.1 | Baselines: stutter Mini (`r28perf/stutter-mini-before.*`) | Running |
