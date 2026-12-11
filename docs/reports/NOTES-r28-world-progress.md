# Round 28, world: progress notes

Branch `sbs-r28-world`. Owner's words: "make the graphic tricks better so that the world looks more full and colorful. Also, make the stores have more detail and stuff because it is bland."

| # | Step | State |
|---|------|-------|
| 1 | Picture and timing script `web/test/r28world.mjs` (street, shop fronts near and far, a real store, inside it, a wide view; day and night; frame time per view) | done |
| 2 | "Before" pictures and frame times of main's Mini, Light and Full (copies of main's builds kept outside the repo while measuring) | done |
| 3 | Shop windows: a real shop behind every pane, seven kinds, ceiling lights, posters, OPEN signs, opening hours at night (`web/src/world/shopwin.js`, used by all three building shaders) | done, tuned once (was too bright) |
| 4 | Shop-front street furniture: A-frame boards, planters, newspaper boxes, bike racks, cafe tables, produce stands, ice chests, barber poles, by the kind of shop in that bay (`lots.js shopDress`, `props.js shopProp`); Mini about half | coded, to check in pictures |
| 5 | Walk-in stores fitted out by kind (convenience, grocery, pharmacy, electronics): fridge walls, checkout, candy and magazine racks, coffee bar, freezer, end caps, baskets, TV wall, pharmacy counter, posters (`interiors/props.js`, `floorplan.js fitShop`) | coded, to check |
| 6 | Painted walls (eight Florida colours, two buildings in three) on the painted facade; vibrance in the colour grade | coded, to check |
| 7 | After pictures, frame times, tests, report; cafes and diners fitted out too | done (REPORT-sbs-r28-world.md) |

Notes:
- Poly Haven answers 521 from here, so the photographic assets cannot be fetched: the "Full" measured here is the Full build without its asset pack (it then draws the painted facade, like Light at Medium). The photographic facade (`pbr/facade.js`) got the same shop windows but could not be seen here (Needs Discussion).
- Mini's Modern look draws buildings with the painted facade (`buildings.js`), not the plain one.
