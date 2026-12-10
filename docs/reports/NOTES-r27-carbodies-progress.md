# Round 27 car bodies: progress notes (to resume after a pause)

Branch `sbs-r27-carbodies` (from main 78866ff). Brief: real-car bodies, more surface detail, crash system unchanged.

## How it works
| # | Piece | Where |
| --- | --- | --- |
| 1.1 | Per-car body definitions (side silhouette with tagged points, underside, plan, belt, waist, edge, section keys, crease lines, bonnet tops, side pockets) | `web/src/vehicles/carbodydef.js` (`BODY`, `applyBody`) |
| 1.2 | Shape engine reads a definition instead of the shared template; `smooth()` splines; `bodyDress()` puts creases/tops/pockets on the fine section | `web/src/vehicles/carshape.js` |
| 1.3 | Denser full-detail grid for defined cars (`DENSE_SEGS`, stations every 4 cm, 30 per arch); lod 1/2 unchanged in size but follow the same shape | `web/src/vehicles/carbody.js` |
| 1.4 | Hook: `applyBody(P)` after the catalogue entry and design sheet | `web/src/vehicles/carprofiles.js` |
| 1.5 | Crash: untouched. The cage binds every vertex by trilinear weights (cage.js) so the dense skin follows the same nodes | — |
| 1.6 | Fixes found on the way: door card poking through a strongly curved shoulder (carcabin.js); bumper corner height option `bumperK` | |
| 1.7 | Pictures: `node web/test/studio.mjs sheet id,id` (NH_TAG=prefix) real renderer; quick preview `web/tools/carsheet.mjs` (NH_SHEET=1) | |
| 1.8 | Test budget: full body ≤ 72k triangles for defined cars (carbody.test) | |

## Cars
| Car | State |
| --- | --- |
| muscle (Camaro), mustang, challenger, charger, corvette | first pass done |

## To do
- remaining brief list; AO re-bake for changed cars (`web/tools/bake_ao.mjs`); frame-time; tests; before/after sheets; report.
