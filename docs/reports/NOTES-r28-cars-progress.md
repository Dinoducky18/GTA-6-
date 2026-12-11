# Round 28 cars: progress notes (to resume after a pause)

Branch: this session may push only to `sbs-r27-carbodies`, so round 28 is committed there (it started equal to main bb90772). The parent asked for `sbs-r28-cars`; it can be made from this branch head **(Needs Discussion)**.

## Owner's ask (verbatim, relayed)
"remove the delorean, microbus, citroen, austin mini. Pull up pictures from the real world and use 1000-5000 nodes and beams for the design and use dimensions and angles to recreate them in the game and make it as realistic to the real life as possible. Also, recreate the interior as realistic to the real deal as possible. In the car, there is no engine and misallenous things in the cars like chip bags and soda, so add that."

## Done
| # | Item | Where |
| --- | --- | --- |
| 1.1 | Removed delorean, vwbus, c2cv, ds, mini65 (catalogue, traffic/parked lists, engine sounds, theft years, shading tables, test list); a save whose car was one of them loads with the Camaro | carprofiles.js, dsp.js, cartheft.js, game.js, softbody_cost.mjs |
| 1.2 | Engine bay for every car at full detail, by real layout: v8, v6t, tv6/ti4, hybrid, v6l, mid8, flat6, ev | carengine.js (ENGINE_OF, engineKind) |
| 1.3 | Own dashboard, cluster, screen, vents, selector, wheel, seats for the 25 reworked cars; police cage, laptop, radio | carinterior.js (INTERIOR), hooks in carcabin.js |
| 1.4 | Clutter: crisps, cans, bottles, coffee, phone, papers, sunglasses, bags; 6 variations per model, a copy per full-detail car | carclutter.js, carparts.js attachParts |
| 1.5 | Headlamps: projector = dark glass lens, satin reflector (no cartoon eyes); face kept below the bonnet lip on reworked bodies; lamp pieces finer and slide to the side instead of folding | carmaterial.js, carface.js, cardetail.js |
| 1.6 | Corvette cabin ends behind the seats (`cabEnd`), the mid V8 visible under the rear glass | carshape.js, carbodydef.js |
| 1.7 | Studio sheet: interior and engine views (bonnet opened), lamp close-up; `NH_VIEWS`, `NH_INSIDE` | web/test/studio.mjs, game/studio.js `open()` |
| 1.8 | Reference photos (Wikimedia Commons, scratch only, nothing shipped): Camaro, Mustang, Challenger, Corvette, F-150, Camry. The Commons search API rate-limits this machine (429); `Special:FilePath/<file>?width=1000` works | scratchpad |

## Notes
- Engine bay, interior and clutter pieces go in the shell's tail; bake_ao.mjs tables cover the tail, so any tail change needs a full re-bake (`bake_ao.mjs ... all`, ~15 min).
- Needles exist only where the cluster is 'dials2' (carbody.test accepts that).

## To do
- Done: sheets (web/test/shots/r28cars/compare), perf, tests, merge of origin/main, report docs/reports/REPORT-sbs-r28-cars.md. 19 new models added (see report 5.2).
