# Round 28 — fixes: progress notes

Branch `sbs-r28-fixes`, made from `main` at bb90772. Notes kept so the work can resume after a pause.

## 1.0 Steps

| # | Step | Status |
| --- | --- | --- |
| 1.1 | Node-only tests (`*.test.mjs`) on the lite build | Running |
| 1.2 | Browser tests (functional) on lite and Mini | To do |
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
