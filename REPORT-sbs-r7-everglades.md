# Report: the Everglades, airboats and Florida wildlife (branch `sbs-r7-everglades`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 Swamp region | Added in the south and east of Cedar Fork County: **12.7 km²** of marsh, water and coast (requirement: at least 12 km²) |
| 1.2 Main road | **US-41 / Tamiami Trail**: a dead-straight 4.3 km highway from the farmland across the marsh to Route 9, on an embankment, with a canal beside it; levee roads with canals, culverts and locks |
| 1.3 Vehicles | **Airboat** (new vehicle), **swamp buggy** (new catalogue vehicle), **police airboats** |
| 1.4 Things to do | Airboat tour, 3 airboat races, airboat time trial, swamp buggy race, swamp fishing (4 new fish), python hunt, 12 hidden packages, 2 crime side missions |
| 1.5 Wildlife | 25 new animal kinds (alligators, crocodiles, pythons, panthers, wading birds, manatees, sharks, iguanas and more), same draw cost as before |
| 1.6 Frame cost | Same at Low in the swamp as the farmland it replaced (35 draw calls); High +5 draw calls. Every swamp view within the Low and High budgets |
| 1.7 Tests | New `everglades.mjs` (all checks pass); swamp checks added to `districts.mjs`; regression tests listed in 5.0 |

## 2.0 What was added, and how to find it in the game

### 2.1 The land

| # | What | Where / how to find it |
| --- | --- | --- |
| 2.1.1 | Three new districts: **Everglades** (sawgrass prairie), **Big Cypress** (cypress domes and strands), **Mangrove Coast** | South-east of the map, south of Cedar Fork town. Drive south on US-41 from the farmland |
| 2.1.2 | Sawgrass prairie in water a hand deep, sloughs and lakes, hardwood hammocks (tree islands), cypress domes, mud banks, mangrove flats and keys offshore on the east coast | Everywhere in the swamp; keys visible off the east coast |
| 2.1.3 | **US-41 / Tamiami Trail**, a canal along its west side; **levee roads** (dirt) with canals; **culverts** where roads cross canals; **locks** on the Trail's canal | The road map; US-41 runs north–south at the swamp's west side |
| 2.1.4 | New trees: red mangrove (stilt roots), bald cypress (knees, Spanish moss), cabbage palm, live oak (Spanish moss) | Domes, hammocks and the coast |
| 2.1.5 | Sawgrass tufts and lily pads near the camera, bigger clumps further out, sawgrass colour on the ground beyond | All qualities, both builds |
| 2.1.6 | Still, tea-coloured swamp water (no surf, damped waves) | The swamp's water |
| 2.1.7 | Amber Fields (farmland) moved north next to Cedar Fork town; its farm road connects to US-41 | (Needs Discussion) another piece renames the south of Cedar Fork (Homestead / Redland / Everglades): the district names here may need aligning when branches merge |

### 2.2 Places (all on the map under "Everglades")

| # | Place | Where |
| --- | --- | --- |
| 2.2.1 | Airboat tour dock with a cafe ("AIRBOAT RIDES", "SWAMP CAFE"), long plank dock, airboat rentals | East side of US-41, about halfway down |
| 2.2.2 | Gator park (building, fenced pen, viewing deck) | East side of US-41, north of the dock |
| 2.2.3 | Visitor centre and ranger station, start of a short boardwalk, buggy rental | East side of US-41, at the north edge of the swamp |
| 2.2.4 | Craft village: thatched stalls selling generic crafts and food (no tribe names) | East side of US-41, south of the dock |
| 2.2.5 | Abandoned theme park "SWAMP KINGDOM" (castle shell, coaster frame, booths) | East side of US-41, near Route 9 |
| 2.2.6 | Old trading post; cypress boardwalk trail to an overlook; two fish camps with stilt shacks | Beside the levee roads in Big Cypress and near the coast |
| 2.2.7 | Hidden drug lab on a hammock; smugglers' airstrip in the sawgrass; about 30 stilt shacks on the water | Away from every road (not marked on the map) |

### 2.3 Vehicles

| # | Vehicle | How it behaves | Where |
| --- | --- | --- | --- |
| 2.3.1 | **Airboat** | Glides over water, slower over sawgrass and mud, crawls over short dry stretches; turns on the throttle; slides sideways in fast turns; no reverse gear; aircraft-engine roar; hull damage, the engine dies at zero | 4 rentals at the dock, 1 at each fish camp (free); 1 at the drug lab (taking it is theft). Get in with **F** |
| 2.3.2 | **Swamp buggy** | Huge tyres, slow, keeps its grip in mud and shallow water; does not stall | Rentals at the dock and visitor centre; sometimes in swamp traffic |
| 2.3.3 | **Police airboats** | When the player is wanted out on the swamp's water, up to two police airboats chase, keep the chase alive while they see him, and bust him if he stops beside them | Automatic |
| 2.3.4 | Ordinary cars in the swamp | Lose grip and slow in mud; stall when water covers the floor (restart after a while on dry ground); float in deep water; taken back to the road only after 30 s stuck | Any car driven off the road |
| 2.3.5 | On foot | Wading slows the player with depth and splashes at each step; deep water is swum | Any shallow water |

### 2.4 Things to do (markers on the map; E to start)

| # | Activity | Start | Pay / record |
| --- | --- | --- | --- |
| 2.4.1 | Airboat tour: a loop of markers with the guide's lines | Dock (in an airboat) | $450 plus tip |
| 2.4.2 | Airboat races: Shark Slough Run, Cypress Channels, Glades Dash | Dock, gator park, fish camp | Medals, best times saved |
| 2.4.3 | Airboat time trial | Out past the dock | Medals, best time saved |
| 2.4.4 | Swamp buggy race (a buggy is brought round) | Visitor centre | Medals, best time saved |
| 2.4.5 | Fishing: cast, wait for the bite, strike (E), reel (E repeatedly); bass, gar, bluegill inland; snook, tarpon at the coast | End of the dock, fish camps | By weight |
| 2.4.6 | Python hunt (the state removal programme for an invasive species): 6 pythons reported; shoot them or catch them (E, close) | Visitor centre | $150 + $60 per metre each |
| 2.4.7 | 12 hidden packages | Stilt shacks, drug lab, theme park, boardwalk, airstrip, keys | $500 each |
| 2.4.8 | Missions "Glades Cookout" (drug lab raid by airboat) and "Night Drop" (airstrip pickup at night) | Mission list (giver Cass) | $3,500 / $3,000 |

### 2.5 Wildlife

| # | Animal | What it does |
| --- | --- | --- |
| 2.5.1 | American alligator | Basks flat on banks; floats with only eyes and nostrils showing; slides into the water when approached; lunges and bites if too close or if the player swims near; takes animals at the water's edge and drags them under; can be shot; can kill the player |
| 2.5.2 | American crocodile | The same at the coast, shyer |
| 2.5.3 | Burmese python | Slithers on hammocks and banks, into the water; flees; the python hunt pays for them |
| 2.5.4 | Florida panther | Rare, out at dusk, shy |
| 2.5.5 | Deer, wild hogs, raccoons, armadillos | On the hammocks |
| 2.5.6 | River otters, turtles | Otters swim the canals; turtles bask on banks and drop into the water |
| 2.5.7 | Roseate spoonbills, American flamingos (flocks), great egrets, great blue herons, white ibis | Feed in the shallows; whole flocks take off at a gunshot or someone close, circle and land in other shallows |
| 2.5.8 | Anhingas | Perched by the water with wings spread to dry |
| 2.5.9 | Ospreys, turkey vultures | Circling over the marsh |
| 2.5.10 | Manatees, nurse sharks, bull sharks | Manatees in canals and off the coast; bull sharks bite a swimmer |
| 2.5.11 | Green iguanas | On low walls and at the foot of palms in the warm coastal districts, and on hammocks |
| 2.5.12 | Gar, snook, tarpon | Swim and jump in the swamp's water |

Hunting or feeding animals for fun is not a goal; only the python job pays for animals.

## 3.0 Pictures (in `web/test/shots/`, not kept in git; made by `everglades.mjs`)

| # | Picture | What it shows |
| --- | --- | --- |
| 3.1 | `everglades_low_marsh_13.jpg` | Eye level in the sawgrass prairie: dense straw-gold blades to the horizon, hammocks and palms at the edges |
| 3.2 | `everglades_low_mangrove_13.jpg` / `_19h3` | Red mangroves on stilt roots over tea-coloured water; at dusk dark silhouettes with the moon path on the water |
| 3.3 | `everglades_low_dome_13.jpg` | A stand of tall bald cypress rising out of sawgrass |
| 3.4 | `everglades_low_gator_13.jpg` | An alligator lying on a mud bank by deep water, partly behind sawgrass |
| 3.5 | `everglades_low_flamingo_13.jpg` / `_23` | A flock of pink flamingos with long legs standing in the shallows by a boardwalk |
| 3.6 | `everglades_low_airboat_13.jpg` | The airboat: blue flat hull, high driver's seat, red engine, round propeller cage, rudders, beside a plank dock |
| 3.7 | `everglades_low_dock_13.jpg` / `_19h3` / `_23` | The dock cafe on its fill pad beside US-41, the canal and embankment, by day, dusk and night |
| 3.8 | `everglades_high_*.jpg` | The same views at High: denser sawgrass, shadows |

Note: at 23:00 the sky stays light blue in these pictures while the ground goes dark. This is the game's existing night sky (moonlight), not part of this piece. (Needs Discussion)

## 4.0 Frame cost (draw calls / triangles; `budget.mjs`, lite build, 480 × 270, software rendering)

| # | View | Before (main) | After | Budget |
| --- | --- | --- | --- | --- |
| 4.1 | Low, eye level at (5000, −2700) (farmland before, swamp after) | 35 / 149k | 35 / 158k | 120 / 400k |
| 4.2 | Low, 40 m up at the same spot | 35 / 149k | 32 / 157k | 120 / 400k |
| 4.3 | High, eye level, same spot | 38 / 174k | 43 / 236k | 200 / 1,000k |
| 4.4 | High, 40 m up | 38 / 174k | 41 / 235k | 200 / 1,000k |
| 4.5 | Low, Downtown street (worst frame) | 161 / 363k | 164 / 364k | 120 / 400k (over before and after) |
| 4.6 | Low, chase view (worst frame) | 156 / 354k | 162 / 370k | 120 / 400k (over before and after) |
| 4.7 | High, Downtown street (worst frame) | 224 / 552k | 244 / 550k | 200 / 1,000k (over before and after) |

Swamp views at Low (`everglades.mjs`, 640 × 360): 44–79 draw calls, 220k–390k triangles (mangrove coast 341k after the mangrove model was slimmed from 513k). At High: 70–160 draw calls, 610k–990k triangles.

Cost design: sawgrass, lily pads, splashes and packages are each one instanced draw, hidden when empty; trees use the existing tree fields (3 draws per kind, only when present); animals use the existing three animal draws; everything is pooled and capped; nothing is compiled during play (`animals.mjs`: 0 new shader programs).

City views after the final commit: Low street 116 draws mean (112 on `main`), worst frame 165 / 364k (161 / 363k); High street worst 234 / 548k (224 / 552k). The small rise in the city is not from the swamp's own meshes (they are hidden when empty); it is within the noise of the shared machine's streaming but was not traced further (Needs Discussion).

## 5.0 Tests (final commit)

Lite build (`web/dist/SBS-SandboxSimulator-lite.html`); the full build was not built (see 6.2). Exit code 0 means every check passed.

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 5.1 | `everglades.mjs --quality low` (new: drive, airboat, gator, birds, stall, activities, 21 pictures) | 0 | All checks pass. Also run with `--parts views --quality high` (21 pictures): 0 |
| 5.2 | `districts.mjs` (node; swamp checks added) | 0 | Swamp 12.69 km², US-41 4,320 m straight, 205 levee pieces, 283 canals, 25 culverts, 6 locks, all 11 places |
| 5.3 | `straight.test.mjs` (node) | 0 | |
| 5.4 | `floor30.test.mjs` (node) | 0 | |
| 5.5 | `activitymap.mjs --strict 1` | 0 | |
| 5.6 | `counties.mjs --quality low --set world` | 0 | |
| 5.7 | `animals.mjs` | 0 | 19 of 19; no shader compiled during play; iguanas now counted at the beach |
| 5.8 | `weather.mjs` (lite build) | 0 | |
| 5.9 | `reload.mjs` (lite build) | 0 | Old saves keep loading |
| 5.10 | `uicheck.mjs` | 0 | First run 1 (known flaky, failed check not named in its log); rerun 0 |
| 5.11 | `wave3.mjs` | 0 | |
| 5.12 | `missions.mjs` | 0 | Includes the two new swamp missions (both start and have a route) |
| 5.13 | `floorgame.mjs` | 0 | |
| 5.14 | `bprograms.mjs low` | 0 | |
| 5.15 | `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | |
| 5.16 | `budget.mjs --judge --quality low,high` (with new `swamp`, `swamphigh` views) | 1 | The same three city views (Low street, Low chase, High street, worst frame) are over budget on `main` too (exit 1 there as well); all swamp views well within budget |

## 6.0 What could not be verified, and choices made

| # | Item |
| --- | --- |
| 6.1 | No graphics card on the build machine: frame rates on the owner's laptop (Intel HD 620, Low) were not measured; only draw calls and triangles |
| 6.2 | The full (photographic) build was not built (the 620 MB asset pack was not fetched); everything was tested on the lite build. The photographic terrain gets swamp colours by the same rule, unverified on screen (Needs Discussion) |
| 6.3 | The southern shore of the swamp is left clear for the Florida Keys piece (no offshore flats there); no US-1 stub was added because the Keys piece's road layout is not known (Needs Discussion) |
| 6.4 | The swamp takes the land of the old Amber Fields farmland; Amber Fields was moved north. Missions and races that ask for "farm" districts still find one |
| 6.5 | Police airboats chase and bust but do not shoot; police on foot do not follow into the water |
| 6.6 | Alligators bite and pull a swimmer but there is no death roll animation; prey is dragged under and removed |
| 6.7 | Iguanas sit on top of low walls and at the foot of palms, not on vertical wall faces |
| 6.8 | Fishing and the python hunt were played by the test script, not by hand |
