# REPORT: sbs-r31-hdlook (round 31, the HD look)

Branch `sbs-r31-hdlook`, from `main` fdbacf1. The owner's words: "For the HD content pack, it will make the game look better, fix all of the graphic glitches like trees in the middle of the road or how a body shop looks tiny and the inside is humongous, and how the shops look bland and have not that much detail."

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Trees and street furniture on roads | **Fixed in every edition and every city.** One rule (`world/keepoff.js`) for every path that puts a tree, a plant or a piece of street furniture down. Before: **95,762** things stood on a roadway, a junction, a pavement's walking lane, a drive or a car park across the ten cities (478 trees in roadways, 3,222 trees on walking lanes, 58,325 trees on drives and car parks, 33,737 pieces of street furniture). After: **0** (3.1) |
| 1.2 | Body shop tiny outside, huge inside | **Fixed.** The garage front was a 6.7 x 5 m stub stuck on a wall; the hall inside is 20 x 17 x 6.4 m. Now the garage is either set into a city building that can hold the hall (its door on that building's face) or is a whole garage building of its own, 20.8 x 17.8 x 7.3 m, door in the middle of its front, with walls you cannot walk through (2.2) |
| 1.3 | Every other inside against its building | **Checked for 20 kinds of inside in all 10 cities (1,200 buildings, about 3,400 storeys):** every room, wall and piece of furniture inside its building. Two glitches found and fixed: car-park columns 0.7 m through the ceiling, TV walls 0.1 m through low ceilings (2.3) |
| 1.4 | Bland shops | Every shop kind fitted out more: lit brand signs, price boards over the tills, ceilings of lit panels, skirting and a colour band round the walls, door mats, mannequins in the windows, folding tables, fitting rooms, barbers' product walls, a drinks fountain at fast-food counters, target posters and a floor of glass cases in the gun stores; outside, striped awnings, lit sign boxes and door lamps on every shop the game places. Mini gets the signs and boards only (2.4) |
| 1.5 | HD pack | Collector `web/tools/packs/hd.mjs` and the game's reader. Full **366.3 MB** (75 texture sets at 2048 px, a 4096 px sky, and 43 Poly Haven furniture models drawn in place of the box-built chairs, tables, sofas, beds, desks, shelves and the like inside every building), Light **22.9 MB** (69 sets at twice Light's sizes + a 2048 px sky), Mini **5.4 MB** (all 85 sets as photographs for its Modern look). All real CC0 pictures, no padding (4.0) |
| 1.6 | Mini | Holds its cost: main-thread time per frame on its course 3.87 ms against `main`'s 3.71 to 4.18 ms, the same draw calls (3.2.16); file +0.04 MB. The keep-off rule runs in Mini too (it takes 744 things off its roads) |
| 1.7 | Tests | The two sweeps pass in every city (node and in the page); the round-22 sweep still finds nothing; boot Mini and Light, firstdrive, mini, garage, shopping, stores, gl_limits (Full, with the textures fetched) pass; r30stuckpad passed on its second run (3.2) |

## 2.0 What was built

### 2.1 Nothing on a road (`world/keepoff.js`, every edition)

| # | Part | What it does |
|---|------|--------------|
| 2.1.1 | The rule | A thing is a circle (its trunk or its foot) at a height. It may not touch: a **roadway** (kerb to kerb), a **junction** square, a pavement's **walking lane** (between the kerb strip where street trees, lamps, hydrants, bins and meters belong and the frontage strip where benches and café tables belong: 1.5 m and 1 m on a pavement 3 m or wider, 0.55 m and 0.25 m on a narrower one), a **drive or car park** (trees and plants only: a lamp in a car park is where it belongs), a **rail line** (when a city registers one). A road above or below at another height does not count |
| 2.1.2 | `world/lots.js` | Every chunk (after its streets and the round-30 street dressing), every chunk's open-land trees, and the static content (landmarks, the cities' own parks) go through the rule; what breaks it is taken out with its collider, its lamp's light and its wires. No random number is drawn, so nothing else moves. Runs in **every edition** (Mini included) |
| 2.1.3 | `world/nature.js` (Light, Full) | Shrubs, flowers and rosettes kept to the rule; grass tufts kept out of roadways (beyond the gutter's crack) and junctions. Before, the shrubs "round the trees" of a street tree could land in the road |
| 2.1.4 | `world/pbr/dressing.js`, `dressing_extra.js` (Full) | The 3D props: every piece of a cluster held to the rule (before, a cluster's pieces were scattered up to 2 m round a checked middle, into the road) |
| 2.1.5 | `world/streetdetail.js` | Street-name and speed-limit posts kept off junction squares |
| 2.1.6 | The garages | Their way in and their building are drives for the rule: no tree stands in front of a garage door any more |

### 2.2 The body shop / garage (`game/workshop.js`)

| # | Item | Detail |
|---|------|--------|
| 2.2.1 | Before | A front 6.7 m wide and 5 m deep (two pillars, a lintel, a roller door, a dark bay) stuck on whatever stood behind it; drive in and the hall is 20 x 17 x 6.4 m |
| 2.2.2 | After, case 1 | A city building stands behind the door, square to the street, at least 20.6 x 17.6 m and 7.3 m high on the ground: the garage is set into it (its door on that building's face, slid up to 6 m along it to the middle of the room there is), only the garage front is drawn |
| 2.2.3 | After, case 2 | Otherwise a whole garage building of its own: **20.8 x 17.8 x 7.3 m** (the hall and a wall all round), the roller door in the middle of its front where the hall's door is; ribbed walls, high strip windows, parapet, roof vents and a spray-booth stack, a canopy over the door, a person's door with a lamp, the shop's lit name across the top. Walls with colliders. Low city buildings (up to 14 m) it stands in are taken out of the city's mesh with their colliders (the way an open building is) |
| 2.2.4 | Test | `r31_interiors_fit.test.mjs` (sizes) and `r31hd_shots.mjs` in the game (every site: the building holds the hall, the door is the middle of the front, the buildings taken out stood where it stands) |

### 2.3 Every inside fits its outside

| # | Item | Detail |
|---|------|--------|
| 2.3.1 | Kinds | home, flat, office, shop, petrol station, restaurant, bar, club, bank, clinic, hospital, police, gun store, car dealer, clothes shop, barber, tattoo parlour, lobby, warehouse, factory, hangar, parking: the ordinary buildings' insides are made from the building's own boxes, so they cannot be bigger, but their furniture could poke out |
| 2.3.2 | Found and fixed | Car-park columns (3 m) reached 0.7 m through the ceiling of a lower storey; a wall of TVs reached 0.1 m through a low shop ceiling. Now a column reaches exactly to the ceiling, and anything else taller than its room is drawn up to a quarter lower to fit, or left out (`floorplan.js`, `props.js` per-piece height) |
| 2.3.3 | Shooting range | It is a hall of its own (7 x 62 m), reached from a gun store's counter, not a building of the street: not changed **(Needs Discussion)**: a shorter range, or an outside annex behind the gun stores |

### 2.4 Shops: inside and out

| # | Shop | Added (after everything that stood there: no existing fitting moves) | Mini |
|---|------|------|------|
| 2.4.1 | Convenience, grocery, pharmacy, electronics, petrol station shop | Lit brand sign, a lit price board on the wall behind the till, a ceiling of lit panels, door mats, skirting with a band in the brand colour; electronics: window display stands | sign and board |
| 2.4.2 | Clothes | Two mannequins in the window facing the street and one on the floor, two tables of folded clothes, two fitting rooms (curtain, mirror, lit sign), posters, window stand, sign, ceiling, mats, wall band | sign, one mannequin |
| 2.4.3 | Gun store | Two target posters, sign, price board, ceiling, mat, wall band; a big store's floor gets islands of glass cases and racks (the room was a large empty hall) | sign, board, fewer cases |
| 2.4.4 | Barber, tattoo | A wall of hair products (inks), waiting chairs, posters, sign, ceiling, mat, wall band | sign, one shelf |
| 2.4.5 | Fast food, café, restaurant | A drinks fountain beside the counter, sign, mat (the menu board, pastry case and pendants were there) | sign |
| 2.4.6 | Outside (`game/places.js`) | Every shop the game places (the chains, clothes shops, barbers, gun stores, dealers, bars ...): a striped awning in the shop's colour over the door, a lit sign box on a bracket standing out from the wall, lamps either side of the door | not in Mini |
| 2.4.7 | New fittings (`interiors/props.js`) | mannequin, foldtable, fittingroom, productshelf, wallsign, ceilpanel, floormat, sodafountain, winpodium, targetposter, priceboard, wallband: boxes only, one instanced draw per kind |

### 2.5 The HD pack

| # | Part | Detail |
|---|------|--------|
| 2.5.1 | Collector | `web/tools/packs/hd.mjs`: `collect({ edition, cap })` per the shared contract; `node web/tools/packs/hd.mjs full|light|mini` prints what goes in; `... credits` writes `docs/credits/HD-PACK.md` |
| 2.5.2 | Full | `hdpack/`: the 75 texture sets the Full .exe leaves out (it keeps the most-seen 110 MB as real files, `--hd-real 110`), as 2048 px WebP at 44.5 to 46 dB (the round-26 format `assets/hdpack.js` already reads: now from the pack too); `look/`: the sky at 4096 x 2048 (the build has 2048) |
| 2.5.3 | Light | `look/`: 69 of the 85 sets at twice the Light file's sizes (the most-seen 2048 px with 1024 px normal maps, the others 1024 px), most-seen first, and the sky at 2048 x 1024. With the pack the surfaces are built one texture tier higher |
| 2.5.4 | Mini | `look/`: all 85 sets at Light's own sizes: photographs in place of the textures Mini paints for its Modern look (same sizes, same cost). Used only with the Modern look's surfaces on |
| 2.5.5 | Game reader | `assets/hdlook.js`: checks the index, every picture's size and SHA-256, lays them over the page's assets before the surfaces are built; `assets/hdpack.js`: reads the Full sets from the pack when there is one. Data only: no code comes from the pack |
| 2.5.6 | `assets/packs.js` | The shared API as a stand-in (no pack is ever found), with a test hook (`window.__SBS_PACKS_TEST`) **(Needs Discussion)**: the packs branch's container keeps a way for tests to hand a pack to a page |
| 2.5.8 | Furniture (Full, added after the first hand-in) | `look/models/`: 43 Poly Haven models (34.4 MB), three levels of detail each, for 19 kinds of furniture: chair (5 models), table (4), round table (2), sofa (3, with the build's own), armchair (3), coffee table (3), bed (2), single bed, desk (2), office chair, stool (3), shelf (3), bookshelf, cabinet (2), wardrobe (3), switched-off TV (2), stove, barber chair, shoe display. A kind with several is drawn with one of them per piece, by where it stands, so a room is not one model repeated. The game reads them after its own props (`assets/hdlook.js` hdLookModels, the build's own model reader) and draws a kind with them in every inside (`world/interiors/props.js`); without the pack the box-built pieces are drawn as before. List: `web/tools/assets_hd.config.mjs` PACK_MODELS; made by `node web/tools/fetch_assets.mjs --profile packmodels` |
| 2.5.7 | Sources | Poly Haven and ambientCG, CC0 1.0, the originals the game's textures already come from, and the 43 furniture models: `docs/credits/HD-PACK.md` (129 rows), `web/assets/MANIFEST-HD.json`, `MANIFEST-HDPACK.json` |

## 3.0 Tests (numbers against `main`)

Software drawing (no graphics card): frame times are slow and compared, not absolute. One browser test at a time.

### 3.1 Trees and street furniture: `node web/test/r31_keepoff.test.mjs` (every city; `--before` = the rule off, as `main`)

| # | City | Trees | Street furniture | On a road: before | After |
|---|------|-------|------------------|-------------------|-------|
| 3.1.1 | New York | 83,178 | 187,464 | 5,066 | 0 |
| 3.1.2 | Atlanta | 1,087,872 | 318,393 | 11,808 | 0 |
| 3.1.3 | Los Angeles | 356,994 | 325,162 | 13,054 | 0 |
| 3.1.4 | Las Vegas | 468,520 | 35,490 | 279 | 0 |
| 3.1.5 | Houston | 348,124 | 469,160 | 17,160 | 0 |
| 3.1.6 | Chicago | 117,858 | 252,077 | 6,354 | 0 |
| 3.1.7 | San Francisco | 136,130 | 175,258 | 4,792 | 0 |
| 3.1.8 | New Orleans | 136,299 | 168,042 | 9,746 | 0 |
| 3.1.9 | Seattle | 180,773 | 204,831 | 5,834 | 0 |
| 3.1.10 | Miami | 378,759 | 326,339 | 21,669 | 0 |
| 3.1.11 | Mini (`--mini`) | 20,316 | 18,582 | 744 | 0 |
| 3.1.12 | **All** | | | **95,762** (trees: 478 roadway, 3,222 walking lane, 58,325 drive or car park; furniture: 2,199 roadway or junction, 31,525 walking lane, 13 car park) | **0** |

### 3.2 The other tests

| # | Test | Build | Result | `main` | New failure? |
|---|------|-------|--------|--------|--------------|
| 3.2.1 | `node --import ./web/test/lib/three-node.mjs web/test/r31_interiors_fit.test.mjs` | | pass: 10 cities, 20 kinds of inside, 1,200 buildings, about 3,400 storeys | (new; on `main` it finds the columns and TV walls of 2.3.2) | no |
| 3.2.2 | `city_sweep.test.mjs` (round 22, node) | | pass, nothing wrong in any of the 10 cities | pass | no |
| 3.2.3 | `r31hd_shots.mjs` | lite | pass: every garage site holds the hall, its door is the middle of its front, what it took out stood where it stands; pictures 4.0 | | no |
| 3.2.4 | `r31hd_pack.mjs` | Light | pass: 69 sets and the sky taken, tier 0 -> 1, no page errors | (new) | no |
| 3.2.5 | boot | Mini | pass, title in 11.6 s | pass | no |
| 3.2.6 | boot | Light | pass, title in 29.6 s | pass | no |
| 3.2.7 | firstdrive | lite | pass: first drive median 8 ms, 1 % low 60.7 ms, 0 new shader programs; warm median 7 ms, worst 30 ms | pass (round 30: median 10 ms / 7 ms) | no |
| 3.2.8 | r30stuckpad | lite | pass on the second run; the first run failed "the game ran: 5 frames" (it wants more than 5 in 4 s: the machine was busy with the HD picture encoding) | pass | no (timing) |
| 3.2.9 | garage (round 30, drive in, design, tune, lift, dyno, buy, reverse out) | lite | all checks passed, twice (before and after the last garage change) | pass | no |
| 3.2.10 | r30shopping | lite | all held (shelves, tills, bag, costs) | pass | no |
| 3.2.11 | stores | lite | all checks passed | pass | no |
| 3.2.12 | mini.mjs | Mini | passed (0 failures) | (round 30: 8 known failures) | no |
| 3.2.13 | gl_limits (every shader against Windows' limits) | Full (137.8 MB, with the textures fetched) | passed: 199 shaders, at most 13 textures in one (16 allowed), 0 of 199 failed to link with 3 more varyings | | no |
| 3.2.14 | r31hd_pack | Mini (Modern look, surfaces on) | passed: the 85 photographs taken in place of the painted textures | (new) | no |
| 3.2.15 | r31_city_glance (every city in its own page) | lite | 0 trees, street things or plants on a road round the start in all 10 cities (59,000 trees, 21,500 street things, 46,000 plants looked at); round-22 sweep in the page: nothing wrong in 9 cities; Miami shows 78 old findings on its invented land, exactly as `main` (that sweep only covers Miami's real-map quarter: `floating.mjs` covers the rest) | (new) | no |
| 3.2.16 | Mini's cost (r29mini, the built-in course, main thread per frame) | Mini | final build: median 3.6 ms, mean 3.87 ms, 58 draws, garbage 225 kB a frame (three earlier runs, with one draw more: median 3.8, mean 4.00 to 4.04) | `main`, three runs: median 3.5, 3.7, 3.9 ms; mean 3.71, 3.96, 4.18 ms; 58 draws; garbage 224 kB | no: the same as `main` within its own run-to-run spread (0.5 ms); the one draw more of the earlier runs (the garage's name band) is left out in Mini |
| 3.2.17 | r31hd_pack | Full (137.9 MB page, edition full) | passed: the 43 furniture models read (19 kinds), a building's inside drawn with them (`07-pack-full-inside-*.jpg`), the 4096 px sky read, no page errors | (new) | no |
| 3.2.18 | After the furniture (second hand-in): boot Mini and Light, firstdrive (median 8 ms, 0 new shader programs), r30stuckpad, mini.mjs, r30shopping, garage, r31hd_pack Light, r31_interiors_fit, r29mini (mean 3.97 ms, 58 draws), gl_limits | as above | all passed (gl_limits: 199 shaders, at most 13 textures in one, 0 failed to link) | | no |

## 3.3 Pictures (`web/test/shots/r31hd/`, small JPEGs; "before" is `main`)

| # | Picture | Before | After |
|---|---------|--------|-------|
| 3.3.1 | Two palms growing out of a Miami car park among the parked cars | `00-spot-before.jpg` | `00-spot-after.jpg`: gone |
| 3.3.2 | A street with its trees | `01-street-trees-before.jpg` | `01-street-trees-after.jpg`: trees in the kerb strip, the walking lane clear |
| 3.3.3 | A shop from the street (the gun store) | `02-shop-front-before.jpg` | `02-shop-front-after.jpg` |
| 3.3.4 | The shop inside | `03-shop-inside-before.jpg`: an empty hall | `03-shop-inside-after.jpg`: lit ceiling panels, glass cases and racks, wall bands |
| 3.3.5 | The body shop from the street | `04-bodyshop-outside-before.jpg`: (the camera stands inside the tower: the stub front had no building) | `04-bodyshop-outside-after.jpg`: a whole garage building with its lit name |
| 3.3.6 | The hall inside | `05-bodyshop-inside-*.jpg` (the hall itself is unchanged) | |
| 3.3.7 | The HD pack, Light: the same street without and with | `06-pack-light-without.jpg` | `06-pack-light-with.jpg` |
| 3.3.8 | The HD pack, Mini (Modern look): painted textures, then photographs | `06-pack-mini-without.jpg` | `06-pack-mini-with.jpg` |
| 3.3.9 | Every city along a street and from above | | `glance-<city>-street-after.jpg`, `glance-<city>-above-after.jpg` |

## 3.4 Other glitches found and fixed while sweeping (1.1d)

| # | Glitch | Where | Fix |
|---|--------|-------|-----|
| 3.4.1 | Shrubs, flowers and grass round a street tree spilling into the road | `world/nature.js` | the keep-off rule |
| 3.4.2 | A 3D prop cluster's pieces scattered into the road or onto a drive | `world/pbr/dressing*.js` (Full) | every piece checked |
| 3.4.3 | Street-name and speed-limit posts standing on a junction's square | `world/streetdetail.js` | kept off junctions |
| 3.4.4 | Car-park columns 0.7 m through the ceiling; TV walls 0.1 m through low ceilings | `world/interiors` | fitted under the ceiling |
| 3.4.5 | A tree in front of a garage's door | `game/workshop.js` | its way in is a drive for the rule |
| 3.4.6 | Floating things, things in roads and buildings in roads (round-22 sweep): none found in any city, node or page | | |

## 4.0 Sizes per edition

| # | Item | `main` | This branch | Change |
|---|------|--------|-------------|--------|
| 4.1 | Mini file | 15.60 MB | 15.64 MB | +0.04 MB (code) |
| 4.2 | Light file (unzipped) | 25.11 MB | 25.14 MB | +0.03 MB (code) |
| 4.3 | lite (tests) | 38.88 MB | 38.93 MB | +0.05 MB |
| 4.4 | HD pack, Full | | **366.3 MB** of 395 MB: 264 files, 75 texture sets (331.7 MB), the sky (0.15 MB), 43 furniture models (34.4 MB) | 28.7 MB left (5.1) |
| 4.5 | HD pack, Light | | **22.9 MB** of 23 MB: 209 files, 69 sets, the sky | full |
| 4.6 | HD pack, Mini | | **5.4 MB** of 8 MB: 256 files, all 85 sets | room for 2.6 MB (5.0) |

## 5.0 Open items

| # | Item |
|---|------|
| 5.1 | **(Needs Discussion)** The Full pack is 366.3 MB of 395. Every texture set the .exe does not already carry is in it, with the furniture. What could fill the last 28.7 MB with real assets: more furniture kinds need matching pieces in the game first (Poly Haven has no shop counters, fridges or vending machines); second variants of the most-seen surfaces (another brick, plaster, asphalt) need a rule in the facades to alternate them. The 59 HD tree, rock and prop models are already in the .exe, so they would be duplicates. All hosts used (Poly Haven) were reachable; no other source was needed |
| 5.2 | **(Needs Discussion)** Mini's pack is 5.4 MB of 8: all 85 sets at Light's sizes. Larger ones would cost Mini's laptops memory; the sky is not used at Mini's texture tier |
| 5.3 | **(Needs Discussion)** The Full pack's reading path (`assets/hdpack.js` from the packs container) is written and loads in node, but could not be tried in a page: the HD build needs its asset folder served beside it and the real container. To try on the asset machine with the packs branch merged |
| 5.4 | **(Needs Discussion)** `assets/packs.js` test hook (2.5.6) |
| 5.5 | **(Needs Discussion)** The walking-lane widths (2.1.1) are a choice: 1.5 m kerb strip and 1 m frontage strip on wide pavements. Wider strips would keep more benches and café tables; narrower would clear more walking room |
| 5.6 | **(Needs Discussion)** A garage that is its own building next to a tower (taller than 14 m) is not allowed to take the tower out: it stands in front of it, its back inside the tower's foot. No such case was seen inside the hall's view; from the street it reads as a garage in front of a tower |
| 5.7 | **(Needs Discussion)** The shooting range (2.3.3) |
| 5.8 | Found by the in-page test and fixed: a garage placed on land already built (the start area) left a tree on its way in; now the chunk's trees and plants are drawn again without it (`world/city.js` retree) |
| 5.9 | The pack, the garage and the shops were not seen on a real graphics card (software drawing here) |

## 6.0 How to repeat

| # | Step | Command |
|---|------|---------|
| 6.1 | The sweeps (node) | `node web/test/r31_keepoff.test.mjs [--before] [--mini]`, `node --import ./web/test/lib/three-node.mjs web/test/r31_interiors_fit.test.mjs` |
| 6.2 | The HD originals | `node web/tools/fetch_hd_assets.mjs --no-models`, then `node web/tools/hdpack_encode.mjs` (Full's pictures), `node web/tools/fetch_assets.mjs` (Full build, sky) |
| 6.3 | The packs | `node web/tools/packs/hd.mjs full|light|mini` (prints what goes in), `node web/tools/packs/hd.mjs credits` |
| 6.4 | In the game | `NH_HTML=web/dist/SBS-SandboxSimulator-Light.html NH_EDITION=light timeout 1800 node web/test/r31hd_pack.mjs`; `NH_HTML=<lite> NH_TAG=after [NH_SPOT=-4444,-6439] timeout 1500 node web/test/r31hd_shots.mjs`; `NH_HTML=<lite> timeout 7000 node web/test/r31_city_glance.mjs [--city id]` |
