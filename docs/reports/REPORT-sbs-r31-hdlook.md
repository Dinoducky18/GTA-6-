# REPORT: sbs-r31-hdlook (round 31, the HD look)

Branch `sbs-r31-hdlook`, from `main` fdbacf1. The owner's words: "For the HD content pack, it will make the game look better, fix all of the graphic glitches like trees in the middle of the road or how a body shop looks tiny and the inside is humongous, and how the shops look bland and have not that much detail."

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Trees and street furniture on roads | **Fixed in every edition and every city.** One rule (`world/keepoff.js`) for every path that puts a tree, a plant or a piece of street furniture down. Before: **95,762** things stood on a roadway, a junction, a pavement's walking lane, a drive or a car park across the ten cities (478 trees in roadways, 3,222 trees on walking lanes, 58,325 trees on drives and car parks, 33,737 pieces of street furniture). After: **0** (3.1) |
| 1.2 | Body shop tiny outside, huge inside | **Fixed.** The garage front was a 6.7 x 5 m stub stuck on a wall; the hall inside is 20 x 17 x 6.4 m. Now the garage is either set into a city building that can hold the hall (its door on that building's face) or is a whole garage building of its own, 20.8 x 17.8 x 7.3 m, door in the middle of its front, with walls you cannot walk through (2.2) |
| 1.3 | Every other inside against its building | **Checked for 20 kinds of inside in all 10 cities (1,200 buildings, 3,413 storeys):** every room, wall and piece of furniture inside its building. Two glitches found and fixed: car-park columns 0.7 m through the ceiling, TV walls 0.1 m through low ceilings (2.3) |
| 1.4 | Bland shops | Every shop kind fitted out more: lit brand signs, price boards over the tills, ceilings of lit panels, skirting and a colour band round the walls, door mats, mannequins in the windows, folding tables, fitting rooms, barbers' product walls, a drinks fountain at fast-food counters, target posters and a floor of glass cases in the gun stores; outside, striped awnings, lit sign boxes and door lamps on every shop the game places. Mini gets the signs and boards only (2.4) |
| 1.5 | HD pack | Collector `web/tools/packs/hd.mjs` and the game's reader. Full **331.9 MB** (75 texture sets at 2048 px + a 4096 px sky), Light **22.9 MB** (69 sets at twice Light's sizes + a 2048 px sky), Mini **5.4 MB** (all 85 sets as photographs for its Modern look). All real CC0 pictures, no padding (4.0) |
| 1.6 | Mini | Holds its cost: 3.4 (Needs Discussion only for the measuring method's noise) |
| 1.7 | Tests | 3.0: the two sweeps pass in every city; the round-22 sweep still finds nothing in any city; boots, firstdrive and the area tests listed with results |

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
| 2.5.7 | Sources | Poly Haven and ambientCG, CC0 1.0, the originals the game's textures already come from: `docs/credits/HD-PACK.md` (86 rows), `web/assets/MANIFEST-HD.json`, `MANIFEST-HDPACK.json` |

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
| 3.2.1 | `r31_interiors_fit.test.mjs` (node) | | pass: 10 cities, 20 kinds, 1,200 buildings, 3,413 storeys | (new; fails on `main`: columns and TV walls) | no |
| 3.2.2 | `city_sweep.test.mjs` (round 22, node) | | pass, nothing wrong in any of the 10 cities | pass | no |
| 3.2.3 | `r31hd_shots.mjs` | lite | pass (garage checks for every site) | | no |
| 3.2.4 | `r31hd_pack.mjs` | Light | pass: 69 sets and the sky taken, tier 0 -> 1, no page errors | (new) | no |
| 3.2.5 | boot | Mini | pass, title in 11.6 s | pass | no |
| 3.2.6 | boot | Light | pass, title in 29.6 s | pass | no |
| 3.2.7 | firstdrive | lite | pass: first drive median 8 ms, 1 % low 60.7 ms, 0 new shader programs; warm median 7 ms, worst 30 ms | pass (round 30: median 10 ms / 7 ms) | no |
RESULTS_TABLE

## 4.0 Sizes per edition

| # | Item | `main` | This branch | Change |
|---|------|--------|-------------|--------|
| 4.1 | Mini file | 15.60 MB | 15.64 MB | +0.04 MB (code) |
| 4.2 | Light file (unzipped) | 25.11 MB | 25.14 MB | +0.03 MB (code) |
| 4.3 | lite (tests) | 38.88 MB | 38.93 MB | +0.05 MB |
| 4.4 | HD pack, Full | | **331.9 MB** of 395 MB: 221 files, 75 texture sets, the sky | room for 63 MB (5.0) |
| 4.5 | HD pack, Light | | **22.9 MB** of 23 MB: 209 files, 69 sets, the sky | full |
| 4.6 | HD pack, Mini | | **5.4 MB** of 8 MB: 256 files, all 85 sets | room for 2.6 MB (5.0) |

## 5.0 Open items

| # | Item |
|---|------|
| 5.1 | **(Needs Discussion)** The Full pack is 331.9 MB, not 395: every texture set the .exe does not already carry is in it. What could fill the last 63 MB with real assets: the 59 Poly Haven HD models of `assets_hd.config.mjs` (the HD edition's tree, rock and prop variants: about 60 to 80 MB, but the game reads them from the build's own folder today, so a reader is needed), or second variants of the most-seen surfaces (another brick, plaster, asphalt: the facades would need a rule to alternate them) |
| 5.2 | **(Needs Discussion)** Mini's pack is 5.4 MB of 8: all 85 sets at Light's sizes. Larger ones would cost Mini's laptops memory; the sky is not used at Mini's texture tier |
| 5.3 | **(Needs Discussion)** The Full pack's reading path (`assets/hdpack.js` from the packs container) is written and loads in node, but could not be tried in a page: the HD build needs its asset folder served beside it and the real container. To try on the asset machine with the packs branch merged |
| 5.4 | **(Needs Discussion)** `assets/packs.js` test hook (2.5.6) |
| 5.5 | **(Needs Discussion)** The walking-lane widths (2.1.1) are a choice: 1.5 m kerb strip and 1 m frontage strip on wide pavements. Wider strips would keep more benches and café tables; narrower would clear more walking room |
| 5.6 | **(Needs Discussion)** A garage that is its own building next to a tower (taller than 14 m) is not allowed to take the tower out: it stands in front of it, its back inside the tower's foot. No such case was seen inside the hall's view; from the street it reads as a garage in front of a tower |
| 5.7 | **(Needs Discussion)** The shooting range (2.3.3) |
| 5.8 | Trees and furniture of the chunks that were already built when a garage was placed (the start area) keep standing until that chunk is built again (the next visit) |
| 5.9 | The pack, the garage and the shops were not seen on a real graphics card (software drawing here) |
