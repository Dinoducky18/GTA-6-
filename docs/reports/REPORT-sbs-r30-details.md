# SBS - Sandbox Simulator: Round 30, details (real brands on every small thing)

Branch `sbs-r30-details`, built on main (main had not moved when this report was written; merged again before the final push). Written for the owner: plain words, tables first. Every open item carries **(Needs Discussion)**.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Brand labels | One shared texture, painted by the game itself at start-up, holds about 200 labels: Doritos, Lay's, Cheetos, Pringles, Ruffles, Takis, Fritos; Coca-Cola, Pepsi, Sprite, Dr Pepper, Mtn Dew, Fanta; Dasani, Aquafina, Gatorade, Powerade; Red Bull, Monster, Celsius; Bud Light, Corona, Coors Light; Snickers, M&M's, Reese's, KitKat, Hershey's, Skittles, Twix, Trident, Extra, Orbit; Cheerios, Frosted Flakes, Froot Loops, Lucky Charms, Cap'n Crunch; Oreo, Cheez-It, Ritz, Goldfish, Pop-Tarts; Starbucks and Dunkin' cups; McDonald's, Burger King, Taco Bell, Chick-fil-A, Wendy's, Subway bags and cups; groceries and pharmacy items; newspapers, magazines, posters, stickers, price tags, aisle signs, lorry liveries, billboards, petrol price boards. No image files were downloaded: every label is lettering and simple shapes in the brand's colours. See `web/test/shots/r30details/brand_texture_mini.png`. |
| 1.2 | Stores | Shelves, fridges and racks are stocked with branded products instead of coloured blocks: crisp aisles, candy, cereal, snacks, drinks, groceries, pharmacy; fridges by brand (a Coca-Cola fridge, a Pepsi fridge, energy drinks, water, beer, dairy) with a lit brand header; price-tag strips on shelf edges; numbered aisle signs; sale cards on end caps ("2 for $5", "Buy 1 Get 1 Free"); Coca-Cola, Pepsi and snack vending machines; an ice chest; a lottery stand; a crisp rack and candy rack at the till; a newspaper stand; a coffee station with cup stacks; poster boards. |
| 1.3 | Cars | The things left in cars now carry real brands: Doritos and Lay's packets, Coca-Cola and Pepsi cans, Starbucks and Dunkin' cups, McDonald's and Taco Bell bags and cups, candy wrappers, receipts, parking tickets, phone chargers, air fresheners, sunglasses. What lies about depends on the car: work vans get fast-food bags and coffee; luxury cars a phone, sunglasses and a Starbucks cup; family cars crisps and wrappers. Box trucks get a brand livery (Coca-Cola, Pepsi, Frito-Lay, FedEx, UPS, Amazon, Publix) on both sides and the back. |
| 1.4 | Streets | Newspaper boxes show front pages (USA Today, Port Meridian Herald); ice chests carry their ICE label; bus stops carry brand posters; billboards carry brand adverts; bins overflow with cups, bags and cans; café tables have coffees and a newspaper; litter (cans, cups, bags, receipts) lies along the kerbs; Coca-Cola/Pepsi and snack vending machines stand by shop walls; real stores get stickers by their door (Open 24 Hours, EBT, ATM, Lottery, cards accepted, no smoking); petrol stations get a brand price board on the pole and a brand topper at each pump (Shell, Chevron, BP, Exxon, Marathon); large car parks get a trolley corral. |
| 1.5 | Homes and offices | Kitchen counters have a cereal box, kitchen roll, a ketchup bottle, a crisp packet, a coffee cup; desks have a coffee cup, a newspaper and a receipt; coffee tables a remote, a magazine and a can. |
| 1.6 | Speed (see 6.0) | Mini: the same as before (median 33.4 ms, worst 66.7 ms, same draw calls). Light: +2.7 % over the same 14 views (worst single view +11 %, one frame step). Full (without its photo pack): +4.9 %. |
| 1.7 | Honest verdict | Up close in Full the stores now look like real shops: you can read Doritos, Lay's, Cheez-It, Oreo, Pringles and Coca-Cola on the shelves. Light and Mini show the same labels on simpler box shapes. Mini gets the labels in stores and cars only, not in the street (to keep its frame rate). The car picture in this report shows only one item (a branded candy bar); cars have three to seven items, but this particular car's are mostly in the dark footwells. |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | The owner: "So much detail on every small thing that you can see Doritos or Lay's on the bags of chips, Coca-Cola or Pepsi for the soda, etc. So much tiny and big detail that the city is rich and full." |
| 2.2 | Put real, readable brands on the small things (products, cups, bags, cans, papers) and the big ones (signs, liveries, billboards, petrol boards), without making Mini slower and keeping Light within about 10 %. |

## 3.0 Scope

| # | In scope | Out of scope (other sessions) |
|---|----------|-------------------------------|
| 3.1 | The brand texture and the product shapes (`web/src/world/brands/`) | Building exteriors and facades (sbs-r30-buildings) |
| 3.2 | Store, home and office fittings (`world/interiors/props.js`, `floorplan.js`, `material.js`) | Roads, vegetation, water (sbs-r30-nature) |
| 3.3 | Car clutter and box-truck liveries (`vehicles/carclutter.js`, `carparts.js`) | Car bodies themselves (sbs-r29-sketchcars) |
| 3.4 | Street overlays, litter, petrol boards, store-door stickers (`world/brands/street.js`) | Renderer, lighting, UI, people |
| 3.5 | Before/after pictures and frame times per edition | Real-laptop measurements (see 4.3) |

## 4.0 Assumptions and constraints

### 4.1 Assumptions

| # | Assumption |
|---|------------|
| 4.1.1 | Real brand names, colours and lettering are allowed in this private build (owner's instruction). Logos are simplified shapes drawn in code; no brand mascot or character is drawn. Brand taglines were replaced with plain descriptive text ("ICE COLD", "NEW FLAVORS"). |
| 4.1.2 | A product's label only needs to be readable up close; far away the texture's own smaller copies (mipmaps) make it a blur of the right colour at no extra cost. |
| 4.1.3 | In Light and Mini, products as labelled boxes (12 triangles each) are acceptable in place of rounded bottles, cans and pillow-shaped bags. |

### 4.2 Constraints kept

| # | Constraint | How |
|---|------------|-----|
| 4.2.1 | No new npm packages; no downloaded images or models | None; all labels drawn with the canvas at start-up |
| 4.2.2 | Security unchanged | No eval, no new script sources, no network; CSP untouched |
| 4.2.3 | One texture, instancing, merged batches, distance culling | One brand texture for everything; a whole stocked shelf is one geometry drawn once per kind for all open buildings; street items are instanced and drawn only within a radius (litter 45 m, cups 60 m, vending machines 110 m, bus posters 160 m, petrol boards 350 m, billboards 600 m) |
| 4.2.4 | Other sessions' files touched lightly | `world/world.js` (3 lines), `world/lots.js` (box trucks among street-parked vans), `world/roadside.js` (a box truck among parked lorries), `world/lots_county.js` (petrol station positions passed on), `game/stores.js` (one line: door stickers) |
| 4.2.5 | No model identifiers in commits, code or docs | Kept |

### 4.3 How the measuring was done

| # | Item |
|---|------|
| 4.3.1 | This machine has no graphics card: the browser draws in software. Frame times are much longer than on any laptop, and come in steps of one display frame (16.7 ms), so one step at 200 ms is already 8 %. Only before/after differences are meaningful; single views swing by about 10 %. |
| 4.3.2 | `web/test/r30details.mjs` stands at 10 views (street, store front, inside the store, a shelf, the fridges, the till, a car's cabin, a petrol station, a fast-food place, a wide view) by day, and four of them at night, in a 640 × 360 window, 40 frames each. The settings tuner and Mini's frame-rate guard are held so both runs draw the same. |
| 4.3.3 | "Before" is main's own build; "after" this branch's. The car and petrol views were added to the test after the first "before" run, so they were measured again on the "before" builds (`cargas_*_before.json`). The fast-food and wide views were measured once more in both builds on their own (`foodwide_*.json`), because in the full run the camera visits the far-off petrol station just before them, which changes what is loaded and made those two views unfair to compare. |
| 4.3.4 | "Full" here is the test build without the photo pack (as in round 28: the pack's host could not be reached from here). **(Needs Discussion, 9.2)** |

## 5.0 What was changed

| # | Part | File | What it does |
|---|------|------|--------------|
| 5.1 | Brand texture | `world/brands/atlas.js` (new) | About 200 labels laid out without a canvas and painted once at start-up: 2048 × 2304 (Full), 1536 × 1728 (Light), 1024 × 1152 (Mini). Big pictures (billboards, lorry sides, posters) are painted at three quarters size. |
| 5.2 | Product shapes | `world/brands/kit.js` (new) | Crisp packets (pinched at the seams), cans, bottles with a label band, boxes, cartons, cups with lids, fast-food bags, candy bars, newspapers, signs; the label on the front and back, the sides in the brand's colour. |
| 5.3 | Stocked fittings | `world/brands/stock.js` (new); `world/interiors/props.js`, `floorplan.js`, `material.js` | 7 kinds of aisle, 6 kinds of fridge, 4 end caps, 4 wall shelves, 3 vending machines, ice chest, lottery stand, crisp rack, candy rack, magazine rack, newspaper stand, coffee station, poster boards; kitchen counters, desks, coffee tables. Each store picks its aisles and fridges by what it sells (convenience, pharmacy, grocery). Light and Mini fold the many kinds into a few (two mixed aisles, two fridges, one end cap, one shelf, one vending machine) to save draw calls. |
| 5.4 | Cars | `vehicles/carclutter.js`, `vehicles/carparts.js` | Branded clutter by kind of car; box-truck liveries. One shared material for both. |
| 5.5 | Street | `world/brands/street.js` (new), `world/world.js` | Overlays on newspaper boxes, ice chests, bus stops, billboards, bins and café tables; litter; vending machines; petrol boards and pump toppers; store-door stickers; trolley corrals. Not in Mini. |
| 5.6 | Test | `web/test/r30details.mjs` (new) | The pictures and frame times in this report. |

## 6.0 Frame time per edition (median of 40 frames per view, ms; software drawing)

### 6.1 Mini (the views it has: Mini's test cannot furnish the store, see 9.5)

| View | Before | After | Draw calls before → after | Triangles before → after |
|---|---|---|---|---|
| Street, day | 50 | 50.1 | 120 → 121 | 373k → 371k |
| Store front, day | 49.9 | 50 | 111 → 111 | 275k → 276k |
| Fast food, day | 50 | 49.9 | 80 → 80 | 224k → 224k |
| Wide, day | 50 | 50 | 126 → 125 | 299k → 301k |
| Car cabin | 49.9 | 33.4 | 97 → 97 | 289k → 293k |
| Street, night | 50 | 50 | 84 → 83 | 257k → 257k |
| Store front, night | 33.3 | 33.4 | 77 → 77 | 184k → 184k |
| All frames: median / 90 % / worst | 33.4 / 50.1 / 66.7 | 33.4 / 50.1 / 66.7 | | |
| Brand texture memory | | about 6 MB (1024 × 1152 with its smaller copies) | | |

### 6.2 Light

| View | Before | After | Change | Draw calls before → after |
|---|---|---|---|---|
| Street, day | 250 | 250 | 0 % | 322 → 330 |
| Store front, day | 200 | 216.6 | +8 % | 301 → 329 |
| Inside the store | 150 | 166.6 | +11 % | 218 → 238 |
| Shelf close-up | 183.4 | 200 | +9 % | 298 → 321 |
| Fridges | 183.3 | 183.3 | 0 % | 234 → 266 |
| Till | 183.3 | 183.3 | 0 % | 219 → 241 |
| Car cabin | 183.3 | 183.3 | 0 % | 198 → 183 |
| Petrol, day / night | 249.9 / 250 | 250 / 250 | 0 % | 188 → 209 |
| Street, night | 266.6 | 283.3 | +6 % | 311 → 362 |
| Store front, night | 233.3 | 233.3 | 0 % | 295 → 365 |
| Fast food, day / night (own run) | 233.3 / 233.3 | 249.9 / 216.8 | +7 % / −7 % | 132 → 159 |
| Wide (own run) | 250.1 | 266.7 | +7 % | 367 → 385 |
| Sum of the 14 medians | 3,049.8 | 3,133.1 | **+2.7 %** | |
| Brand texture memory | | about 14 MB | | |

### 6.3 Full (the test build, no photo pack)

| View | Before | After | Change |
|---|---|---|---|
| Street, day | 233.4 | 250 | +7 % |
| Store front, day | 200 | 216.7 | +8 % |
| Inside the store | 150 | 183.3 | +22 % |
| Shelf close-up | 183.4 | 216.6 | +18 % |
| Fridges / till / car | 183.3 / 183.3 / 183.3 | 183.4 / 183.3 / 183.3 | 0 % |
| Petrol, day / night | 250.1 / 283.3 | 266.6 / 250 | +7 % / −12 % |
| Street / front, night | 266.6 / 216.7 | 283.3 / 250 | +6 % / +15 % |
| Fast food day / night, wide (own run) | 233.3 / 216.7 / 250 | 233.3 / 216.7 / 266.6 | 0 / 0 / +7 % |
| Sum of the 14 medians | 3,033.4 | 3,183.1 | **+4.9 %** |
| Brand texture memory | | about 25 MB | |

| # | Reading |
|---|---------|
| 6.4 | Mini: no change. The street layer is off in Mini, and its stores use labelled boxes and folded kinds. A first try with the street layer on in Mini added 5 to 7 draw calls a view and worse 90 % frames; it was taken out. |
| 6.5 | Light: within the 10 % asked overall (+2.7 %). Inside the store it is one frame step slower (+11 %). A first try (3D bottles and many fitting kinds) was +17 %; Light now uses labelled boxes and folded kinds. |
| 6.6 | Full: +4.9 % overall; inside the store and the shelf close-up +18 to 22 % on this machine, with about the same triangles and draw calls as before. The cost there is texture reading in software drawing, which a real graphics card does almost for free; this needs a check on a real PC. **(Needs Discussion, 9.3)** |
| 6.7 | Per-view figures with triangles, textures and memory: `web/test/shots/r30details/perf_<edition>_<before|after>.json`, `cargas_*_before.json`, `foodwide_*_<before|after>.json`. |

## 7.0 Pictures

All in `web/test/shots/r30details/`. Names are `<edition>_<view>_<day|night>_<before|after>.jpg`.

| # | File | What to look at |
|---|------|-----------------|
| 7.1 | `sheet_full.jpg` | Shelf: coloured blocks before; Pringles, Oreo, Cheez-It, Ritz, Goldfish, Cheetos, Takis after, with price tags. Fridge: Dasani, Aquafina, Gatorade, Powerade with a lit header. Till: a crisp rack (Doritos, Lay's, Cheetos, Takis, Ruffles), a candy rack, a lottery sign. Petrol: the brand price board and pump toppers. Fast food: Coca-Cola and Pepsi machines by the ice chest. |
| 7.2 | `sheet_light.jpg` | The same with labelled boxes. |
| 7.3 | `sheet_mini.jpg` | The street views unchanged (by design, 6.4); the car's clutter labelled. |
| 7.4 | `brand_texture_mini.png` | Every label, at Mini's size. |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | `cities.test.mjs` (node, all five cities) | passed |
| 8.2 | boot (test build, Mini, Light) | passed (title screen in 20.7 s, 19.2 s, 22.5 s) |
| 8.3 | stores (test build) | all checks passed; no shader compiled by the stores (141 → 141); no page errors |
| 8.4 | r25crash (test build) | passed (crash effects 0.0 to 0.4 ms) |
| 8.5 | firstdrive, 40 s (test build) | first drive: median 7 ms, 7 frames over 50 ms, worst 203 ms, 0 new shader programs; warm drive: median 5 ms, none over 50 ms, worst 33 ms. (The committed `firstdrive.json` was left as it was.) |
| 8.6 | gl_limits (test build, Mini, Light) | Reports FAILED on all three for the one reason known from round 28: "the normal maps were not read: the game did not start at the quality asked for" (main's own builds fail the same way here; the photo pack is missing). The Windows limits hold: at most 8 textures in one shader (Windows allows 16), 166 uniform vectors at most (1,024), and 0 of 160 programs (119 in Mini) failed to link with 3 extra varying rows. |
| 8.7 | `r30details.mjs` before/after, all three editions | ran, no page errors |

## 9.0 Open questions

| # | Question |
|---|----------|
| 9.1 | Logos are simplified shapes and lettering, not the real artwork, and no brand mascots are drawn. Is that close enough, or should particular brands be drawn more carefully? **(Needs Discussion)** |
| 9.2 | The photographic Full build (with its pack) and HD were not run here (the pack cannot be downloaded). The labels use their own texture and should look the same, but it needs a look on the owner's machine. **(Needs Discussion)** |
| 9.3 | Full's store views are 18 to 22 % slower in software drawing; on a real graphics card this should be small. A quick check on a real PC would settle it. **(Needs Discussion)** |
| 9.4 | Mini shows labels in stores and cars only, not in the street. Should Mini get a few street items (for example billboards only) if the perf session finds headroom? **(Needs Discussion)** |
| 9.5 | As in round 28, Mini's test cannot get inside a store from where it stands, so Mini's store pictures look through the building. The store code is the same as Light's (labelled boxes, folded kinds), which works. **(Needs Discussion)** |
| 9.6 | Box trucks with liveries appear among street-parked vans and parked lorries only, and only show the livery near the player (far copies stay plain white). Should delivery trucks also drive in traffic? That is the traffic and car-body sessions' area. **(Needs Discussion)** |
| 9.7 | Store signs on the buildings themselves (7-Eleven, CVS, Walgreens...) already exist and belong to the buildings session; this round added door stickers and a chain-sign cell in the texture that the buildings session could use. **(Needs Discussion)** |
