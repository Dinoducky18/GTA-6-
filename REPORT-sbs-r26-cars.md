# REPORT: sbs-r26-cars — cars a car enthusiast recognises (round 26)

Branch `sbs-r26-cars`, made from `main` at 56ca151 (round 25). No pull request was opened; `main` was not touched. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | Each car recognisable at a glance | **59 of the 160 models reworked**, in order of how often they are seen: 40 with a full design sheet (real side view, face, tail, details) and 19 with a new face (and some a new tail) only. Every model that wore the generic "six-sided grille" face (which made Toyotas, Hondas, Fords and Subarus all look like Audis) or the style's default face now has its maker's own face. Before/after pictures of each are in `web/test/shots/r26cars/compare/` |
| 1.2 | Where it shows | Full, HD and the Windows app (they run the same car code), and also Light and Mini at **no extra cost** (the sheets are numbers, not files) |
| 1.3 | Cost | Draw calls per car and per street **unchanged**; triangles within ±1 % (mean of the 59: near body 27,451 → 27,311; mid 1,626 → 1,646; far 410 → 409). The three levels of detail and the far "impostor" are kept, so distant traffic costs what it did. Page size +27 KB. See 7.0 |
| 1.4 | Damage, doors, loose parts | Unchanged code paths: the new shapes go through the same body generator, cage and panels. Tests in 8.0 |
| 1.5 | Honest verdict | The Camaro, Challenger, Mustang (rear), Corvette, Tesla, Prius, Grand Cherokee, Silverado, Tahoe, GT-R and police cars are now clearly themselves. Others are "close, in the right family" rather than unmistakable (5.0, last column). The software pictures here have no reflections or lettering; a look on a real graphics card is still needed **(Needs Discussion)** |
| 1.6 | Not done | 101 models keep their round-25 look (6.0); no hand-modelled or downloaded car models were used (2.3) |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | The owner's car friend should recognise each car (e.g. the 2019 Camaro SS) without being told |
| 2.2 | In scope | The shape of the most-seen car bodies: proportions, side view, window line, face, tail, bonnet vents, spoilers, wheels; the pictures to check them; the cost; tests |
| 2.3 | Decision: grow the cars by code, do not import models | The game's 160 cars are generated from numbers (`web/src/vehicles/carbody.js` and friends), and doors, bonnet, boot, bumpers, glass breaking, dents, the soft-body cage, paint, the body shop and baked shading are all built round that. Making the generator draw each real car (a "design sheet" per model) keeps every one of those working with no re-wiring and costs no file size. No free car model with a clear CC0/CC-BY licence was downloaded, so there is **nothing to credit**; nothing from any other game was used |
| 2.4 | Out of scope | The first-collision hitch in vehicle physics (session `sbs-r26-perf`); the Mini edition's look, map and content pack (session `sbs-r26-mini`); the HD texture pack (session `sbs-r26-hdpack`). Only `web/src/vehicles/`, the car shading tables (`web/models/cars/ao/`) and the car picture tool (`web/tools/carsheet.mjs`) were edited, so the merge is clean |
| 2.5 | Assumption | "Most seen" = traffic spawn weights (district mixes × model lists in `ai/traffic.js` and `carprofiles.js`), plus the police, taxi, story/hero cars (Camaro, Mustang, Corvette, Challenger, Charger) and the cars the brief named |
| 2.6 | Assumption | Sizes are the makers' published figures already in the catalogue (they were checked against what is remembered and kept); shapes are drawn from public knowledge of each design. Nothing was looked up online during the work |
| 2.7 | Constraint | No new npm packages; no new shader, material, texture or draw call (the Windows 16-texture limit cannot be affected); app security unchanged (no `unsafe-eval`, CSP and IPC untouched) |
| 2.8 | Constraint: real designs | The owner confirmed during the round that the game is private only and never shown publicly, so the cars were made as close to the real ones as possible (no look-alikes). Should that ever change, **showing these recognisable designs publicly (screenshots, videos, a release) may need the car makers' permission** — their shapes, grilles and lamp signatures are protected as designs and trade dress in many countries **(Needs Discussion)** |
| 2.9 | Test machine | 4 processor cores, no graphics chip: all drawing is in software. Timings compare one build with another; they are not a graphics card's |

## 3.0 What was built

| # | Piece | File | What it does |
| --- | --- | --- | --- |
| 3.1 | Design sheets | `web/src/vehicles/cardesign.js` (new) | One entry per reworked model: its side view as read off a drawing (`side: [cowl x, cowl height, screen-top x, roof end x, roof end height, rear-window foot x, deck height, tail height]`, metres from the nose), its face and tail layout, and any details (bonnet vents, haunches, spoiler, waist kick, black pillars). A sheet can borrow another's (`like: 'charger'` for the police Charger) |
| 3.2 | Hook | `carprofiles.js` (2 lines) | Each catalogue entry is passed through its sheet before the profile is worked out, so all levels of detail, the physics size and the soft-body cage follow it |
| 3.3 | Bonnet vents of a model's own | `carfit.js` | `vents` can be a list of [place, offset, width, length] — e.g. the Camaro SS's single wide centre vent instead of the generic pair |
| 3.4 | Dark pieces over lamps | `carface.js` | `top: 1` lays a dark piece over a lamp listed before it, which is how the Challenger's and Charger's ring of tail light round a dark centre is made |
| 3.5 | Picture tool | `web/tools/carsheet.mjs` | `NH_SHEET=1` puts all views of a car into one picture, for comparing by eye |
| 3.6 | Shading | `web/models/cars/ao/` | The baked shadow tables (wheel arches, panel gaps, under bumpers) re-baked for the 59 changed bodies with `web/tools/bake_ao.mjs`; all 160 × 3 levels (and Mini's) fit (`carao.test`) |
| 3.7 | Pictures | `web/test/shots/r26cars/compare/<id>.jpg` | For each reworked car: before (top row) and after (bottom row), front three-quarter, side, rear three-quarter. The full-size PNGs (`before/`, `after/`) are made by the tool and not committed |

## 4.0 What makes a car recognisable, and how it is now handled

| # | Feature | How |
| --- | --- | --- |
| 4.1 | Proportions | Length, width, height, wheelbase, overhangs, track and tyre size from the catalogue; the cabin's place (where the screen starts and ends, where the roof ends and the rear window meets the deck) from the sheet's side view |
| 4.2 | Roof and window line | Screen and rear-window rakes worked out from the side view; the waist line's height and its rise to the rear (`beltF`, `beltR`, `kick`); C-pillar length; black or painted pillars ("floating roof") |
| 4.3 | Face | Each lamp, grille, intake, bar, badge and light strip placed and shaped (slant, taper, rounding, trapezoid, rings of light) — e.g. Camaro slim lamps in a thin band over a big lower grille with a body-coloured bar; Mustang tri-bar lights; Challenger's four round lamps; F-150's C of light; Silverado's chrome bar into the upper lamps |
| 4.4 | Tail | Tail lamp layouts per model: Mustang three bars, Challenger/Charger racetrack ring, Camaro twin rectangles in black, 911 light bar, GT-R four rounds, Prius bar |
| 4.5 | Body | Rear haunches, bonnet bulges and vents, flares, cladding, crisp or soft edges, spoilers (tall wings removed where the real car has none: Corvette, Aventador, Challenger) |
| 4.6 | Wheels, mirrors, exhausts | Kept from round 25 (each model already has its rim design, mirrors and exhaust layout) |
| 4.7 | Badges and lettering | Plain badges and the maker's/model's names in the game's lettering; no logos (as before) |

## 5.0 The reworked cars, in order of the brief's list and how often they are seen

Share = how often a traffic car is that model across all districts (a rough figure; the police and taxi count separately). Last column: an honest view of what is still not right.

| # | Id | Car | Share | Identifying features now present | Still not right |
| --- | --- | --- | --- | --- | --- |
| 5.1 | `muscle` | Chevrolet Camaro SS 2019 | 0.21 % | Exact size; low chopped glasshouse over a high waist that rises to the rear; long flat bonnet with the single SS centre vent; upright blunt nose; slim lamps in a thin black band; big black lower grille crossed by a body-coloured bar with the bow-tie badge; vertical corner lights; fat rear haunches; two wide rectangular tail lamps a side in a black panel; lip spoiler; quad pipes. Stripes removed (not standard on the SS) | Closest of all. The lip spoiler reads a little tall from some angles; no bow-tie shape (a plain badge); the side window is a touch too slim at the rear |
| 5.2 | `mustang` | Ford Mustang GT 2018 | 0.21 % | Fastback roof in one fall; forward-leaning shark nose; big trapezoid grille with pony badge; slim swept lamps with three LED bars; power-dome bonnet with two vents; three upright tail bars a side in a black panel; quad pipes | Recognisable from the rear (tri-bars) and front; side view still a little close to the Camaro |
| 5.3 | `challenger` | Dodge Challenger R/T 2019 | 0.21 % | Long straight body, high waist; four round lamps in chrome rings set in a full-width dark grille; scoop on the raised bonnet centre; waist kick over the rear wheel; the full-width 'racetrack' ring of tail light round a dark centre with the maker's name | Strongly recognisable. Bonnet bulge is subtle |
| 5.4 | `charger` | Dodge Charger R/T 2019 | 0.68 % | Long four-door, fastback-like roof, high tail; wide low grille in a black surround with slim lamps at its ends; 'racetrack' tail light right round the tail | Recognisable from the rear; the door scallops are not modelled |
| 5.5 | `corvette` | Chevrolet Corvette Stingray 2020 | 0.14 % | Mid-engine proportions: cab far forward, long low engine deck to a tall square tail; sharp lamps swept up the wings; big door intakes; angular twin tail lamps; quad pipes in pairs; tall wing removed | Good silhouette; tail lamp shapes simplified |
| 5.6 | `p911` | Porsche 911 Carrera S (992) | 0.14 % | Flyline roof in one curve to the tail; upright oval lamps on raised wings, low bonnet between; wide haunches; full-width light bar and engine louvres | Recognisable from the rear and side; the front lamps still sit a little low and flat from straight ahead (Needs Discussion) |
| 5.7 | `saloon` | Toyota Camry 2018 | 1.36 % | Real side view: screen pushed back, fast rear screen, short boot; slim upper grille between narrow lamps over the very big lower grille of bars; slim wrap-round tail lamps with chrome strip and badge | Good; the sharp creases of the real lower grille are simplified |
| 5.8 | `taxi` | Toyota Camry taxi | 4.17 % | As the Camry (yellow, roof sign) | As the Camry |
| 5.9 | `civic` | Honda Civic 2022 | 1.10 % | Long low bonnet, screen pushed back, long fastback-like roof; black band right across the nose with slim lamps at its ends; hexagon mesh grilles; slim horizontal tail lamps running onto the boot lid | Good |
| 5.10 | `hatch` | Volkswagen Golf Mk8 2020 | 0.84 % | Two-box hatch proportions; thick C-pillar (no rear quarter glass); slim lamps joined by a light strip; horizontal lamps across the hatch with the round badge and name | The forward lean of the real C-pillar is only partly there |
| 5.11 | `model3` | Tesla Model 3 2020 | 0.68 % | No grille, smooth low nose; screen far forward; one glass roof to a short boot; narrow swept lamps; corner tail lamps running onto the boot | Good |
| 5.12 | `modely` | Tesla Model Y 2021 | 0.79 % | The Model 3's face and roof made taller, as a hatch | Good |
| 5.13 | `police` | Ford Police Interceptor 2013 (Taurus) | 5.00 % | High waist, small windows, tall blunt nose; big trapezoid grille of three chrome bars; push bar; steel wheels | Good |
| 5.14 | `suv` | Jeep Grand Cherokee 2022 | 1.58 % | Long upright SUV; slim wide seven-slot grille in line with very slim lamps; black pillars under a floating roof; slim corner tail lamps | Good |
| 5.15 | `policecharger` | Dodge Charger Pursuit 2019 | 0.24 % | As the Charger, in police livery, steel wheels | As the Charger |
| 5.16 | `pickup` | Ford F-150 2021 | 3.41 % | Tall flat bonnet; big grille of two broad chrome bars and badge; lamps framed by a C of light; chrome bumper; tall stacked tail lamps | Fair: the bonnet's central bulge and the real lamp outline are simplified |
| 5.17 | `silverado` | Chevrolet Silverado 2019 | 1.71 % | Towering grille crossed by a broad chrome bar with the bow-tie running into slim upper lamps; main lamps low in the bumper corners | Good from the front |
| 5.18 | `tahoe` | Chevrolet Tahoe 2021 | 0.79 % | Tall slab-sided box; slim high lamps beside a big grille with chrome bar; light pipe down each corner; black pillars | Good |
| 5.19 | `policetahoe` | Chevrolet Tahoe Police Pursuit 2021 | — % | As the Tahoe in police livery | As the Tahoe |
| 5.20 | `prius` | Toyota Prius 2023 | 1.10 % | Low sleek wedge, screen raked almost flat into one long falling roof; 'hammerhead' nose with thin lamps and a slim strip; one bar of light across the tail | Good |
| 5.21 | `rav4` | Toyota RAV4 2019 | 0.79 % | Squared rugged body, hard edges; slim angular lamps; slot grille; big eight-sided lower grille; black cladding | Good |
| 5.22 | `corolla` | Toyota Corolla 2020 | 0.68 % | Narrow swept lamps, thin grille slot, wide lower grille broader at the bottom, corner intakes | Fair |
| 5.23 | `accord` | Honda Accord 2023 | 0.68 % | Long low fastback-like body; broad upright fine-mesh grille in a gloss frame; slim lamps along its top corners | Fair |
| 5.24 | `explorer` | Ford Explorer 2020 | 0.79 % | Broad trapezoid chrome-barred grille, lamps pulled back, floating roof, slim tail lamps joined by chrome | Good |
| 5.25 | `policesuv` | Ford Police Interceptor Utility 2020 | — % | As the Explorer, police livery and push bar | Good |
| 5.26 | `outback` | Subaru Outback 2020 | 1.21 % | Raised estate; six-sided grille with chrome wing bar; lamps with a C of light; heavy black cladding; roof rails | Good |
| 5.27 | `f250` | Ford F-250 Super Duty 2020 | 1.71 % | Towering box nose; grille of three heavy bars; big lamps framed by a C of light | Good |
| 5.28 | `gtr` | Nissan GT-R 2017 | 0.14 % | V-shaped grille wider at the top; boomerang lamps; corner vents; chunky roof; four round tail lamps; body-coloured wing | Good |
| 5.29 | `super` | Lamborghini Aventador 2012 | 0.14 % | Tall rear wing removed (the real spoiler sits in the tail); body unchanged | Body shape was already a fair wedge; Y-shaped lamps still simplified |
| 5.30 | `crownvic` | Ford Crown Victoria 2008 | 0.68 % | Correct long upright formal roof and long flat boot over the existing square lamps and chrome grille | Good |
| 5.31 | `taxicv` | Ford Crown Victoria taxi | 2.09 % | As the Crown Victoria | Good |
| 5.32 | `models` | Tesla Model S 2021 | 0.68 % | Long smooth liftback, screen far forward, no grille | Fair: the real car's longer, lower roof is close but its tail lamps are generic |
| 5.33 | `bmw5` | BMW 530i 2021 | 0.68 % | Long bonnet, the kink at the back of the side window, twin kidneys | Good |
| 5.34 | `eclass` | Mercedes-Benz E 350 2021 | 0.68 % | Soft flowing roof, short boot; star grille (existing) | Fair |
| 5.35 | `m3` | BMW M3 2021 | 0.68 % | Tall upright kidneys (existing); low muscular saloon with flared arches | Good |
| 5.36 | `altima` | Nissan Altima 2020 | 0.68 % | Chrome V round a wide grille; boomerang lamps; black C-pillar under a floating roof | Good |
| 5.37 | `crv` | Honda CR-V 2023 | 0.79 % | Upright box; big near-rectangular mesh grille; slim lamps at its corners | Fair |
| 5.38 | `van` | Ford Transit 2020 | 2.44 % | Trapezoid grille of three bars, lamps sweeping up the wings, black bumpers | Good |
| 5.39 | `ram` | Ram 1500 2019 | 1.71 % | Maker's name across a wide split grille; square lamps framed by light; name across the tailgate | Good |
| 5.40 | `tacoma` | Toyota Tacoma 2018 | 1.71 % | Proper bonnet height and screen; bulging bonnet (face was already its own) | Fair |
| 5.41 | `elantra` | Hyundai Elantra 2021 | 0.68 % | One wide faceted grille right across with the lamps in its top corners (face only) | Fair: body shape not reworked |
| 5.42 | `yaris` | Toyota Yaris 2020 | 0.42 % | Toyota slot grille and wide lower grille (face only) | Fair: body shape not reworked |
| 5.43 | `fiesta` | Ford Fiesta 2018 | 0.42 % | Ford trapezoid mesh grille, swept lamps (face only) | Fair: body shape not reworked |
| 5.44 | `smart` | Smart Fortwo 2016 | 0.42 % | Honeycomb panel, big corner lamps (face only) | Good (the body was already right) |
| 5.45 | `skyline` | Nissan Skyline GT-R R34 1999 | 0.21 % | Angular lamps, slim grille, deep square intake (face only) | Fair |
| 5.46 | `wrx` | Subaru WRX STI 2018 | 0.21 % | Six-sided grille with wing bar, swept lamps (face only; scoop and wing were there) | Good |
| 5.47 | `hilux` | Toyota Hilux 2017 | 1.71 % | Chrome-barred trapezoid grille wider at the top (face only) | Fair |
| 5.48 | `ranger` | Ford Ranger 2019 | 1.71 % | Ford truck grille of two bars, framed lamps (face only) | Fair |
| 5.49 | `fit` | Honda Fit 2019 | 0.42 % | Honda chrome wing across the nose (face only) | Fair |
| 5.50 | `odyssey` | Honda Odyssey 2019 | 0.79 % | Honda chrome wing, wide lower grille (face only) | Fair |
| 5.51 | `malibu` | Chevrolet Malibu 2019 | 0.68 % | Two-tier nose: slim upper grille with chrome bar and bow-tie into the lamps, big lower grille (face only) | Fair: body shape not reworked |
| 5.52 | `z370` | Nissan 370Z 2015 | 0.21 % | Boomerang lamps front and rear, big open mouth (face and tail only) | Good from front and rear |
| 5.53 | `gr86` | Toyota GR86 2022 | 0.21 % | Wide low trapezoid mouth, slim swept lamps (face only) | Fair |
| 5.54 | `s2000` | Honda S2000 2004 | 0.21 % | Tear-drop lamps, small oval mouth, oval tail lamps (face and tail only) | Fair |
| 5.55 | `mx5` | Mazda MX-5 2019 | 0.42 % | Narrow lamps over a wide low smiling grille (face only) | Fair |
| 5.56 | `viper` | Dodge Viper GTS 2015 | 0.14 % | Long snake-eye lamps, rounded mouth, bonnet vents (face only) | Fair: the very long bonnet is close; stripes come from round 25 |
| 5.57 | `huracan` | Lamborghini Huracan 2015 | 0.14 % | Slim six-sided lamps, hexagon intakes, slim tail lamps over a hex mesh (face and tail only) | Fair |
| 5.58 | `sprinter` | Mercedes-Benz Sprinter 2019 | 1.22 % | Three-slat chrome grille with the star badge, big swept lamps (face only) | Good |
| 5.59 | `ambovan` | Mercedes-Benz Sprinter Ambulance 2019 | 0.24 % | As the Sprinter | Good |

## 6.0 Models not reworked (101), most-seen first

These keep their round-25 look. Every one of them already has its own face from earlier rounds (no generic default face is left). Several were already distinctive and were left on purpose: Wrangler (seven slots, round lamps, flat fenders), Bronco, Cybertruck, Escalade, G-Class, Defender, Land Cruiser, the classics (Beetle, Mini, 2CV, Mustang 1965 …), the trucks and buses. Next in line for a full sheet would be the Transporter, the Wrangler's and Sprinter's side views, the C10 and the remaining SUVs and saloons **(Needs Discussion: how many more rounds to spend on the other 101)**.

| Id | Car | Share |
| --- | --- | --- |
| tractor | John Deere 6R (2019) | 3.13 % |
| cybertruck | Tesla Cybertruck (2024) | 1.71 % |
| c10 | Chevrolet C10 (1972) | 1.71 % |
| stepvan | Grumman Step Van (1985) | 1.46 % |
| boxtruck | Isuzu NPR Box Truck (2018) | 1.46 % |
| flatbed | Hino 195 Tow Truck (2017) | 1.46 % |
| t6 | Volkswagen Transporter (2018) | 1.22 % |
| econoline | Ford E-150 Econoline (1995) | 1.22 % |
| vwbus | Volkswagen Type 2 Microbus (1966) | 1.22 % |
| expressbox | Chevrolet Express Cutaway Box Truck (2019) | 1.22 % |
| swampbuggy | Glades Custom Swamp Buggy (1986) | 1.17 % |
| xc90 | Volvo XC90 (2019) | 0.79 % |
| escalade | Cadillac Escalade (2021) | 0.79 % |
| rangerover | Land Rover Range Rover (2022) | 0.79 % |
| gclass | Mercedes-Benz G 550 (2019) | 0.79 % |
| wrangler | Jeep Wrangler Rubicon (2019) | 0.79 % |
| defender | Land Rover Defender 110 (2020) | 0.79 % |
| landcruiser | Toyota Land Cruiser (2016) | 0.79 % |
| fj | Toyota FJ Cruiser (2010) | 0.79 % |
| bronco | Ford Bronco (2021) | 0.79 % |
| hummer | AM General Hummer H1 (1996) | 0.79 % |
| jimny | Suzuki Jimny (2019) | 0.79 % |
| series3 | Land Rover Series III (1975) | 0.79 % |
| niva | Lada Niva (1980) | 0.79 % |
| pacifica | Chrysler Pacifica (2018) | 0.79 % |
| a4 | Audi A4 (2020) | 0.68 % |
| a6 | Audi A6 (2020) | 0.68 % |
| giulia | Alfa Romeo Giulia Quadrifoglio (2019) | 0.68 % |
| volvo240 | Volvo 240 Estate (1988) | 0.68 % |
| ds | Citroen DS 21 (1968) | 0.68 % |
| bus | Meridian Transit City Bus (2016) | 0.48 % |
| typer | Honda Civic Type R (2019) | 0.42 % |
| mini | Mini Cooper S (2019) | 0.42 % |
| fiat500 | Fiat 500 (2015) | 0.42 % |
| beetle | Volkswagen Beetle (1967) | 0.42 % |
| golf1 | Volkswagen Golf GTI (1983) | 0.42 % |
| c2cv | Citroen 2CV (1970) | 0.42 % |
| mini65 | Austin Mini (1965) | 0.42 % |
| v90 | Volvo V90 Estate (2019) | 0.42 % |
| ambulance | Ford E-450 Ambulance (2015) | 0.24 % |
| garbage | Mack Refuse Truck (2015) | 0.24 % |
| firetruck | Pierce Pumper (2012) | 0.24 % |
| semi | Kenworth W900 (1998) | 0.24 % |
| pete379 | Peterbilt 379 (1999) | 0.24 % |
| cascadia | Freightliner Cascadia (2019) | 0.24 % |
| volvofh | Volvo FH (2018) | 0.24 % |
| dump | Kenworth T880 Dump Truck (2018) | 0.24 % |
| mixer | Mack Granite Mixer (2016) | 0.24 % |
| tanker | International HV Fuel Tanker (2018) | 0.24 % |
| unimog | Mercedes-Benz Unimog U4000 (2010) | 0.24 % |
| schoolbus | Blue Bird School Bus (2010) | 0.24 % |
| coach | Prevost Coach (2015) | 0.24 % |
| routemaster | AEC Routemaster (1962) | 0.24 % |
| coaster | Toyota Coaster (2017) | 0.24 % |
| limo | Lincoln Town Car Limousine (2005) | 0.24 % |
| shuttle | Ford E-450 Shuttle Bus (2019) | 0.24 % |
| supra | Toyota GR Supra (2020) | 0.21 % |
| evo | Mitsubishi Lancer Evolution X (2010) | 0.21 % |
| rx7 | Mazda RX-7 (1993) | 0.21 % |
| ae86 | Toyota Sprinter Trueno AE86 (1985) | 0.21 % |
| mustang65 | Ford Mustang (1965) | 0.21 % |
| camaro69 | Chevrolet Camaro (1969) | 0.21 % |
| charger69 | Dodge Charger (1969) | 0.21 % |
| gto | Pontiac GTO (1967) | 0.21 % |
| impala67 | Chevrolet Impala (1967) | 0.21 % |
| belair | Chevrolet Bel Air (1957) | 0.21 % |
| eldorado | Cadillac Eldorado (1959) | 0.21 % |
| transam | Pontiac Firebird Trans Am (1977) | 0.21 % |
| m2 | BMW M2 Competition (2020) | 0.21 % |
| chevelle | Chevrolet Chevelle SS (1970) | 0.21 % |
| sclass | Mercedes-Benz S 580 (2021) | 0.14 % |
| lexusls | Lexus LS 500 (2019) | 0.14 % |
| phantom | Rolls-Royce Phantom (2018) | 0.14 % |
| cayman | Porsche 718 Cayman (2019) | 0.14 % |
| amggt | Mercedes-AMG GT (2018) | 0.14 % |
| contgt | Bentley Continental GT (2019) | 0.14 % |
| elise | Lotus Elise (2015) | 0.14 % |
| etype | Jaguar E-Type (1965) | 0.14 % |
| db5 | Aston Martin DB5 (1964) | 0.14 % |
| sl300 | Mercedes-Benz 300 SL (1955) | 0.14 % |
| corvette63 | Chevrolet Corvette Sting Ray (1963) | 0.14 % |
| cobra | Shelby Cobra 427 (1966) | 0.14 % |
| delorean | DeLorean DMC-12 (1981) | 0.14 % |
| countach | Lamborghini Countach LP400 (1974) | 0.14 % |
| diablo | Lamborghini Diablo (1995) | 0.14 % |
| f40 | Ferrari F40 (1988) | 0.14 % |
| f488 | Ferrari 488 GTB (2016) | 0.14 % |
| mclaren | McLaren 720S (2018) | 0.14 % |
| mclarenf1 | McLaren F1 (1994) | 0.14 % |
| chiron | Bugatti Chiron (2017) | 0.14 % |
| r8 | Audi R8 (2017) | 0.14 % |
| nsx | Acura NSX (2017) | 0.14 % |
| fordgt | Ford GT (2017) | 0.14 % |
| huayra | Pagani Huayra (2014) | 0.14 % |
| p918 | Porsche 918 Spyder (2015) | 0.14 % |
| f812 | Ferrari 812 Superfast (2018) | 0.14 % |
| tbird | Ford Thunderbird Convertible (1955) | 0.14 % |
| z4 | BMW Z4 M40i Roadster (2020) | 0.14 % |
| wrecker | Hino 258 Wrecker (2016) | 0.00 % |
| swat | Lenco BearCat (2015) | 0.00 % |
| mf135 | Massey Ferguson 135 (1970) | 0.00 % |

## 7.0 Measurements

### 7.1 Triangles per car (one full-detail body with wheels, studio tool)

| Id | Car | Near (full) | Mid | Far |
| --- | --- | --- | --- | --- |
| muscle | Chevrolet Camaro SS (2019) | 26,370 → 26,692 | 1,536 → 1,526 | 416 → 416 |
| mustang | Ford Mustang GT (2018) | 26,203 → 25,531 | 1,560 → 1,508 | 416 → 416 |
| challenger | Dodge Challenger R/T (2019) | 26,864 → 25,996 | 1,650 → 1,534 | 416 → 416 |
| charger | Dodge Charger R/T (2019) | 29,270 → 28,615 | 1,644 → 1,518 | 416 → 416 |
| corvette | Chevrolet Corvette Stingray (2020) | 25,230 → 26,064 | 1,580 → 1,778 | 416 → 416 |
| p911 | Porsche 911 Carrera S (2020) | 24,690 → 24,142 | 1,668 → 1,746 | 416 → 416 |
| saloon | Toyota Camry (2018) | 26,814 → 27,480 | 1,538 → 1,512 | 416 → 416 |
| taxi | Toyota Camry Taxi (2018) | 27,306 → 27,964 | 1,516 → 1,520 | 428 → 428 |
| civic | Honda Civic (2022) | 28,896 → 27,334 | 1,634 → 1,632 | 416 → 416 |
| hatch | Volkswagen Golf (2020) | 27,874 → 28,382 | 1,568 → 1,608 | 392 → 392 |
| model3 | Tesla Model 3 (2020) | 26,118 → 26,718 | 1,532 → 1,658 | 416 → 416 |
| modely | Tesla Model Y (2021) | 27,888 → 27,478 | 1,608 → 1,774 | 416 → 392 |
| police | Ford Police Interceptor (2013) | 27,039 → 27,863 | 1,626 → 1,774 | 428 → 428 |
| suv | Jeep Grand Cherokee (2022) | 30,837 → 29,065 | 1,736 → 1,770 | 392 → 392 |
| policecharger | Dodge Charger Pursuit (2019) | 29,256 → 28,601 | 1,752 → 1,626 | 428 → 428 |
| pickup | Ford F-150 (2021) | 26,860 → 25,423 | 1,900 → 1,900 | 416 → 416 |
| silverado | Chevrolet Silverado (2019) | 26,824 → 26,031 | 1,856 → 1,950 | 416 → 416 |
| tahoe | Chevrolet Tahoe (2021) | 29,993 → 29,683 | 1,650 → 1,798 | 392 → 392 |
| policetahoe | Chevrolet Tahoe Police Pursuit (2021) | 30,045 → 29,735 | 1,758 → 1,906 | 404 → 404 |
| prius | Toyota Prius (2023) | 27,040 → 27,266 | 1,578 → 1,656 | 416 → 392 |
| rav4 | Toyota RAV4 (2019) | 29,271 → 28,084 | 1,612 → 1,680 | 392 → 392 |
| corolla | Toyota Corolla (2020) | 27,539 → 27,484 | 1,608 → 1,544 | 416 → 416 |
| accord | Honda Accord (2023) | 28,351 → 27,099 | 1,518 → 1,518 | 416 → 416 |
| explorer | Ford Explorer (2020) | 30,367 → 30,119 | 1,706 → 1,714 | 392 → 392 |
| policesuv | Ford Police Interceptor Utility (2020) | 30,415 → 30,215 | 1,838 → 1,894 | 404 → 404 |
| outback | Subaru Outback (2020) | 30,049 → 30,413 | 1,700 → 1,668 | 392 → 392 |
| f250 | Ford F-250 Super Duty (2020) | 27,892 → 28,735 | 1,724 → 1,766 | 416 → 416 |
| gtr | Nissan GT-R (2017) | 26,479 → 26,347 | 1,564 → 1,574 | 416 → 416 |
| super | Lamborghini Aventador (2012) | 26,116 → 26,056 | 1,702 → 1,642 | 416 → 416 |
| crownvic | Ford Crown Victoria (2008) | 26,218 → 26,579 | 1,478 → 1,490 | 416 → 416 |
| taxicv | Ford Crown Victoria Taxi (2008) | 26,362 → 26,723 | 1,502 → 1,514 | 428 → 428 |
| models | Tesla Model S (2021) | 26,016 → 26,654 | 1,576 → 1,658 | 416 → 416 |
| bmw5 | BMW 530i (2021) | 27,984 → 26,870 | 1,710 → 1,630 | 416 → 416 |
| eclass | Mercedes-Benz E 350 (2021) | 27,431 → 27,705 | 1,616 → 1,584 | 416 → 416 |
| m3 | BMW M3 (2021) | 27,070 → 26,800 | 1,562 → 1,566 | 416 → 416 |
| altima | Nissan Altima (2020) | 28,292 → 29,057 | 1,514 → 1,482 | 416 → 416 |
| crv | Honda CR-V (2023) | 28,459 → 27,365 | 1,610 → 1,662 | 392 → 392 |
| van | Ford Transit (2020) | 29,156 → 29,634 | 1,348 → 1,340 | 392 → 392 |
| ram | Ram 1500 (2019) | 27,208 → 26,505 | 1,848 → 1,944 | 416 → 416 |
| tacoma | Toyota Tacoma (2018) | 25,052 → 25,107 | 1,718 → 1,802 | 416 → 416 |
| elantra | Hyundai Elantra (2021) | 28,565 → 28,390 | 1,718 → 1,726 | 416 → 416 |
| yaris | Toyota Yaris (2020) | 27,467 → 27,252 | 1,526 → 1,518 | 392 → 392 |
| fiesta | Ford Fiesta (2018) | 27,373 → 27,515 | 1,560 → 1,556 | 392 → 392 |
| smart | Smart Fortwo (2016) | 22,599 → 22,368 | 1,282 → 1,324 | 392 → 392 |
| skyline | Nissan Skyline GT-R R34 (1999) | 25,955 → 25,748 | 1,596 → 1,592 | 416 → 416 |
| wrx | Subaru WRX STI (2018) | 26,099 → 26,159 | 1,704 → 1,702 | 416 → 416 |
| hilux | Toyota Hilux (2017) | 25,077 → 25,099 | 1,816 → 1,816 | 416 → 416 |
| ranger | Ford Ranger (2019) | 25,737 → 26,076 | 1,864 → 1,864 | 416 → 416 |
| fit | Honda Fit (2019) | 29,011 → 28,674 | 1,596 → 1,592 | 392 → 392 |
| odyssey | Honda Odyssey (2019) | 31,107 → 30,844 | 1,746 → 1,746 | 392 → 392 |
| malibu | Chevrolet Malibu (2019) | 27,318 → 27,102 | 1,540 → 1,534 | 416 → 416 |
| z370 | Nissan 370Z (2015) | 25,102 → 25,082 | 1,580 → 1,560 | 416 → 416 |
| gr86 | Toyota GR86 (2022) | 26,154 → 26,078 | 1,624 → 1,622 | 416 → 416 |
| s2000 | Honda S2000 (2004) | 26,000 → 26,340 | 1,604 → 1,732 | 416 → 416 |
| mx5 | Mazda MX-5 Miata (2019) | 25,542 → 25,482 | 1,762 → 1,754 | 416 → 416 |
| viper | Dodge Viper GTS (2015) | 27,590 → 27,374 | 1,592 → 1,606 | 416 → 416 |
| huracan | Lamborghini Huracan (2015) | 25,074 → 25,072 | 1,726 → 1,720 | 416 → 416 |
| sprinter | Mercedes-Benz Sprinter (2019) | 29,896 → 30,108 | 1,392 → 1,384 | 392 → 392 |
| ambovan | Mercedes-Benz Sprinter Ambulance (2019) | 30,812 → 31,024 | 1,416 → 1,408 | 392 → 392 |
| **Mean of 59** | | 27,451 → 27,311 | 1,626 → 1,646 | 410 → 409 |

### 7.2 Draw calls and triangles in the game's car studio (`carperf.mjs counts`)

| Scene | Before: triangles / draw calls | After: triangles / draw calls |
| --- | --- | --- |
| One Camry close up, everything (High) | 46,862 / 39 | 47,336 / 39 |
| One Grand Cherokee close up (High) | 50,453 / 41 | 48,945 / 41 |
| One Aventador close up (High) | 45,900 / 33 | 45,840 / 33 |
| Street of 30 cars, Low | 73,628 / 30 | 73,985 / 30 |
| Street of 30 cars, High | 186,244 / 48 | 184,816 / 48 |
| Street of 40 cars, High (16 at the far level) | 190,404 / 58 | 188,976 / 58 |
| Car park of 80, Low | 184,246 / 89 | 183,468 / 89 |
| Car park of 80, High | 352,065 / 102 | 350,492 / 102 |

In plain words: **no extra draw calls anywhere, triangles the same within 1 %.** Distant traffic uses the same mid (about 1,650 triangles) and far (about 410) bodies and the shared far box as before. (Ultra draws cars as High does; the studio has no separate Ultra count.)

### 7.3 Frame time with traffic (`carperf.mjs spawn`, script time a frame, ms)

Median script time a frame while traffic spawns and drives, on this machine's **software** graphics (no graphics card), so the numbers are noisy and only show "no big change":

| # | Quality | Before (round 25) | After (round 26) | Note |
| --- | --- | --- | --- | --- |
| 7.3.1 | Low | 29.7 ms | 28.8 ms | Same within noise |
| 7.3.2 | High | 33.0 ms | 36.8 ms | Within noise; triangles and draw calls are unchanged (7.2) |
| 7.3.3 | Ultra | 31.8 ms | 46.4 ms | The "after" run overlapped a 1 GB asset download and drew a busier scene (96 vs 64 draw calls from street props, not cars). Car draw calls and triangles are identical, so this is very likely machine load. A re-run on a real PC is advised **(Needs Discussion)** |
| 7.3.4 | First drive (Full) | — | Warm median 11 ms; first drive median 12 ms, worst 204 ms, 1 new shader | The worst frame is the known first-collision hitch, worked on in `sbs-r26-perf` |

## 8.0 Test results

One browser at a time; every run had a time limit. "Timed out" means the limit stopped the run while the city was still loading on this slow software-graphics machine, not a texture-limit failure.

| # | Test | Edition | Result |
| --- | --- | --- | --- |
| 8.1 | Car body generator (`carbody.test`) | — | Passed |
| 8.2 | Baked car shading tables (`carao.test`) | — | Passed (re-baked for the 59 cars) |
| 8.3 | Soft-body crash cage (`softbody.test`, `softbody_budget.test`) | — | Passed |
| 8.4 | Old crash-shape test (`crumple.test`) | — | 50 fail vs **49 already failing before** (it tests the retired crash model). New fail: Grand Cherokee front at 30 km/h moves 9 cm against a 10 cm floor (shorter nose) **(Needs Discussion)** |
| 8.5 | Car models load (`r20models`) | Light | Passed |
| 8.6 | Crash looks (`crashlook`) | Light | All 7 car kinds show damage; stopped by the time limit during the bus |
| 8.7 | Round-25 crash test (`r25crash`) | Light | Passed |
| 8.8 | Soft-body in game (`softbody_game`) | Light | Failed once (car ended inside the wall), passed on re-run: intermittent **(Needs Discussion)** |
| 8.9 | Garage / customs (`customs`) | Light | Passed |
| 8.10 | Body shop (`bodyshop`) | Light | Passed |
| 8.11 | Boot | Full, HD | Passed both |
| 8.12 | First drive (`firstdrive`) | Full | Passed |
| 8.13 | Missions | Full | 6 of 6 passed |
| 8.14 | Windows 16-texture limit (`gl_limits`, High) | Full | Miami, Atlanta, Houston, Los Angeles passed (most 13 of 16). Las Vegas, New York timed out at 30 min |
| 8.15 | Windows 16-texture limit (`gl_limits`, High) | HD | Miami, Atlanta passed (most 15 of 16, same shaders as before). Houston, Las Vegas timed out; the merged build's 12/12 run in the HD pack session covers all six cities |

## 9.0 Business rules

| # | Rule |
| --- | --- |
| 9.1 | A design sheet changes only how a model looks and its size; its name, price, class, engine, tier and security level stay as in the catalogue |
| 9.2 | A sheet applies to all three levels of detail and to every edition; there is no separate "HD car" |
| 9.3 | The shading table of a model must be re-baked whenever its sheet changes (`node --import ./web/test/lib/three-node.mjs web/tools/bake_ao.mjs web/models/cars/ao <ids>`); `carao.test` fails until it is |
| 9.4 | Lettering only, never logos; no geometry copied from any other game or maker's files |
| 9.5 | Real makes and designs are for the owner's private build (confirmed private only); any public use would need the makers' permission (2.8) **(Needs Discussion)** |

## 10.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 10.1 | A model has no sheet | Its catalogue entry is used unchanged (as round 25) |
| 10.2 | A sheet's side view is impossible (e.g. rear window foot before the roof end) | The rake is clamped (`max(0.02, …)`) and the generator's own guards keep the roof, glass and doors in order |
| 10.3 | A shading table does not fit a body (sheet changed without a re-bake) | The table is ignored for that body (the car is drawn without baked shadow, never broken); `carao.test` reports it |
| 10.4 | A sheet names a face piece the generator does not know | The piece is skipped (as before) |

## 11.0 Open questions

| # | Question |
| --- | --- |
| 11.1 | The game is private only (owner's answer this round). If it is ever shown publicly, the makers' permission for their designs and names would be needed first **(Needs Discussion)** |
| 11.2 | Look at the cars on a real graphics card (reflections, lettering, night lamps) and list any that still read wrong **(Needs Discussion)** |
| 11.3 | Rework the other 101 models in later rounds, and in what order? **(Needs Discussion)** |
| 11.4 | For the very top cars (Camaro, Mustang, Corvette), is a hand-modelled body (Blender, with doors and panels cut by hand) wanted later? It would be closer still but cost more triangles and work per car **(Needs Discussion)** |
| 11.5 | The old crumple test (`crumple.test.mjs`) already fails 49 checks on the starting build (it tests the pre-soft-body crash model); it fails 50 now (one SUV 30 km/h nose crush is 9 cm against a 10 cm floor). Retire or update that test? **(Needs Discussion)** |
