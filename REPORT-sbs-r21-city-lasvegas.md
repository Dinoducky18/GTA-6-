# Round 21, city: Las Vegas

Branch `sbs-r21-city-lasvegas` (started from `sbs-r21-cities-core`, merged with it twice more, last at commit `af3dfbe`). No pull request was opened.

## 1.0 Purpose

| # | Item | What it means |
|---|------|---------------|
| 1.1 | A fifth place to play | Las Vegas is now a city of its own in SBS - Sandbox Simulator: chosen on the title screen ("City") or flown to from another city. It has its own map, its own saved games and its own four playable people. |
| 1.2 | The Strip is the point | The real streets of the Strip at full size, with its famous resorts rebuilt as original models on their real plots, desert on every side and bare mountains on every horizon. |
| 1.3 | Nothing else changes | Miami and New York play exactly as before. Miami's map file is byte for byte the same. |

## 2.0 Scope

### 2.1 What was built

| # | Part | Result |
|---|------|--------|
| 2.1.1 | The map | Real Las Vegas at 1:1 from OpenStreetMap: 4.1 km x 7.8 km (32 square km), from the welcome sign in the south to the tall tower in the north, the freeway (Interstate 15) on the west side, Paradise and the convention halls on the east, the airport's Terminal 1 at the south-east corner. 4,463 pieces of street, 5,003 buildings (5,957 boxes), 1,536 named places. |
| 2.1.2 | Districts | 22 real neighbourhoods, each given one of the game's district kinds (2.3). |
| 2.1.3 | Landmarks | 17 original models at their real places, 2 of them with a casino floor you can walk into (2.4), plus sign towers with moving screens all along the Boulevard and searchlights at night. |
| 2.1.4 | Casino games | Slot machines, roulette and blackjack, played for in-game money only, on both casino floors (2.5). |
| 2.1.5 | The desert | Sand and gravel ground instead of grass, palms and cactus instead of leafy trees, Joshua trees and scrub on the open land, desert belt on all four sides, mountains all round. |
| 2.1.6 | The four | Four new playable people with their own faces, bodies, clothes, cars, stories and about 120 spoken lines each (2.6). |
| 2.1.7 | The people of the street | Las Vegas's own mix of people by district, 100 original street lines, 36 radio lines, taxis in seven colours, black-and-white police named "Las Vegas Metropolitan Police" (2.7). |
| 2.1.8 | Weather | Very hot and dry: clear 73 % of a simulated year, dust storms 2 %, rain rare (wet 4 % of the time, with the game's own flash-flood rule after a cloudburst), no hurricanes, no snow. Temperatures from -2 to 46 degrees C over the year. |
| 2.1.9 | Travel | Flights from Terminal 1 (and the map's own heliports and gates) to Miami and New York and back, each city keeping its own saved game. |

### 2.2 What was left out

| # | Item | Why |
|---|------|-----|
| 2.2.1 | Fremont Street, its canopy and its neon cowboy | It lies 2.5 km north-east of the tall tower. Reaching it would grow the map from 32 to about 46 square km, well past the size the owner chose. `(Needs Discussion)` |
| 2.2.2 | Real ground heights | The valley is nearly flat along the Strip; the land is level, as in Miami. The landmark models are built on level plots. |
| 2.2.3 | The freeway beyond the map | Interstate 15 runs the whole length of the map (7.4 km, joined to the streets at 25 places) and stops at the map's north and south edges; three other roads carry on into the desert and loop back. `(Needs Discussion)` |

### 2.3 Districts

| # | District | Kind in the game | Known for |
|---|----------|------------------|-----------|
| 2.3.1 | South Strip | hotels (deco) | the pyramid and the castle |
| 2.3.2 | Tropicana Corner | towers | the little skyline and its coaster |
| 2.3.3 | CityCenter | towers | the glass towers |
| 2.3.4 | Center Strip | towers | the fountains, the iron tower, the Roman palace |
| 2.3.5 | The Promenade | midtown | the big wheel |
| 2.3.6 | Volcano Row | hotels (deco) | the volcano and the canal |
| 2.3.7 | Sphere District | civic | the giant sphere of screens |
| 2.3.8 | North Strip | towers | the bronze towers and the mall |
| 2.3.9 | Convention Center | civic | the exhibition halls |
| 2.3.10 | Sahara Corner | midtown | the old casino corner |
| 2.3.11 | Gateway | old streets | the tall tower, chapels, pawn shops |
| 2.3.12 | Paradise | blocks of flats | the apartment courts |
| 2.3.13 | Hughes Center | midtown | the office park |
| 2.3.14 | Winchester | houses | the low houses behind the Strip |
| 2.3.15 | Airport | port | terminals and runways |
| 2.3.16 | Welcome Sign | old streets | the sign and the little chapel |
| 2.3.17 | Stadium District | civic | the black stadium |
| 2.3.18 | Dean Martin Drive | industry | warehouses by the freeway |
| 2.3.19 | Rio District | midtown | the hotel across the freeway |
| 2.3.20 | Chinatown | old streets | Spring Mountain Road |
| 2.3.21 | Industrial Road | workshops | the sign yards |
| 2.3.22 | Rancho Oakey | houses | the ranch houses |
| 2.3.23 | Belt (four sides) | open country | North, East, South and Red Rock Desert |

### 2.4 Landmarks

Every model is made in code from simple solids, in the game's own material. None is copied from a file, a picture or another game. Each stands at its real position, has its collision, and is lit at night. Names on signs are the real ones, as in Miami.

| # | Landmark | Stands for | What is there | Moves / lights |
|---|----------|-----------|---------------|----------------|
| 2.4.1 | The pyramid | Luxor | Black glass pyramid 180 m wide and 107 m high, sandstone gate, avenue of obelisks; hollow, with a casino floor inside | Lit edges, a beam of light from the tip at night |
| 2.4.2 | The castle | Excalibur | White walls and gatehouse, 15 round towers with coloured cone roofs and flags, moat and bridge | Lit windows, floodlights |
| 2.4.3 | The little skyline | New York-New York | A dozen towers of big-city kinds at a third of the size on one podium | A roller coaster circles it with a five-car train |
| 2.4.4 | The fountain lake | Bellagio | The map's own lake, a stone rail with lamps | 96 jets that rise and fall in four changing patterns |
| 2.4.5 | The iron tower | Paris | A lattice tower 165 m high on four legs with two platforms | Glows gold at night, a beacon on top |
| 2.4.6 | The Roman palace | Caesars Palace | Marble hall with ten columns and a pediment, round fountain, statues, cypresses; a casino floor inside | Floodlit |
| 2.4.7 | The big wheel | High Roller | Wheel 158 m across with 28 cabins on four legs, boarding hall | Turns; rim lights |
| 2.4.8 | The volcano | The Mirage | Rock cone in a lagoon with waterfalls and palms | Erupts for 16 seconds in every 75 |
| 2.4.9 | The canal | The Venetian | Canal, arched bridge, palace arcade, bell tower 94 m high, striped mooring poles | Four gondolas with gondoliers go up and down |
| 2.4.10 | The Sphere | Sphere | A ball 157 m across on a ring | Its whole surface is a moving picture (five pictures in turn) |
| 2.4.11 | The tall tower | The Strat | Three legs, a shaft, a pod with two window bands, a mast: 350 m | Red beacons |
| 2.4.12 | The welcome sign | Welcome to Fabulous Las Vegas | The diamond-shaped board on two posts, both faces lettered, star on top | Bulbs lit at night |
| 2.4.13 | Three wedding chapels | Chapel of the Bells, Little Vegas Chapel, the little chapel by the sign | White chapel with steeple, neon heart, roadside sign, a bride, a groom and a guest outside | Neon |
| 2.4.14 | Two pawn shops | Gateway Pawn, Boulevard Pawn (invented names, on the stretch where the real ones are) | Flat-roofed shop, barred windows, big lit letters, arrow sign | Lit letters, neon glow |
| 2.4.15 | The Strip's sign towers | by rule, about every 230 m along Las Vegas Boulevard | A tall two-faced moving screen with the name of the nearest real hotel on its head | Screens change picture |
| 2.4.16 | Searchlights | six resorts | Pairs of beams sweeping the night sky | Night only |
| 2.4.17 | The desert | by rule round the city | Several hundred Joshua trees and over a thousand scrub bushes on open land off the streets, two rings of mountains beyond the game's own desert apron | - |

### 2.5 Casino games

| # | Game | How it plays | Long-run return (measured) |
|---|------|--------------|-----------------------------|
| 2.5.1 | Slot machine | Three reels, six symbols; stakes $5 to $500 | 93.3 % over 400,000 spins |
| 2.5.2 | Roulette | American wheel (0 and 00); red, black, odd, even, low, high, dozens, any single number; stakes $10 to $1,000 | 94.8 % |
| 2.5.3 | Blackjack | Six decks, dealer stands on 17, blackjack pays 3 to 2, hit, stand, double; stakes $20 to $2,000 | 98.2 % with simple play |
| 2.5.4 | Where | 116 slot machines, 7 roulette tables and 5 blackjack tables on the two floors (pyramid and Roman palace). Walk up on foot, press E. | - |

### 2.6 The four characters

| # | Name | Age | Who | Look | Car | Best at |
|---|------|-----|-----|------|-----|---------|
| 2.6.1 | Marisol "Sol" Quintero | 29 | Desert off-road racer whose sponsor folded mid-season | Lean, sun-browned, long dark braid, white cap, orange jersey, jeans, boots | Orange pickup | Driving |
| 2.6.2 | Otis Brannigan | 54 | Undercard boxer, then twenty years of casino security, let go a week before his pension | Very broad, dark skin, shaved head, grey moustache, burgundy blazer | Dark saloon | Strength |
| 2.6.3 | Wren Hadley | 41 | Trick-shot performer whose dinner show was torn down for a parking garage | Tall and spare, pale and freckled, cropped copper hair, olive shirt | Green muscle car | Shooting |
| 2.6.4 | Theo Nakagawa | 36 | Graveyard-shift blackjack dealer who counts every shoe; once a stage illusionist's assistant | Slight, neat black hair, wire glasses, white dealer's shirt | Grey hatchback | Stealth |

All four are invented. Homes and haunts are found by the game's rules; the character wheel, switching, daily routines and the phone work as for Miami's four.

### 2.7 The people of the street

| # | Where | Who walks there (largest shares first) |
|---|-------|----------------------------------------|
| 2.7.1 | The Strip | tourists, people dressed for the night, locals, retirees, convention suits, staff off shift, a few in swimwear |
| 2.7.2 | Gateway, Chinatown, Sahara Corner | locals, tourists, night people, retirees, shop staff, bikers |
| 2.7.3 | Convention Center, Hughes Center | suits, a few tourists and staff |
| 2.7.4 | Paradise, Winchester, Rancho Oakey | the people who work the Strip, at home: locals, shop staff, retirees, joggers, students, cooks |
| 2.7.5 | Industrial Road, Dean Martin Drive | builders, mechanics, bikers |
| 2.7.6 | Airport | travellers, pilots, suits |
| 2.7.7 | Their lines | 100 original short lines: greetings, the heat, the traffic, the place; lines for newly-weds, dealers and showgirls off shift, convention visitors, retirees; lines for drivers, police ("Metro") and shop staff |
| 2.7.8 | Radio | Three original lines about this city for each of the twelve hosts; the Miami lines are not said here |

## 3.0 Assumptions

| # | Assumption |
|---|------------|
| 3.1 | "About 20 square km" allowed the example box the task gave (3.6 km x 7.8 km is already 28 square km). It was widened 500 m to the east so that the roads into Terminal 1 are on the map: 32 square km. It is still the smallest map of the game. `(Needs Discussion)` |
| 3.2 | Resorts that have closed or been renamed in real life (The Mirage and its volcano, for one) are kept as most people remember them. |
| 3.3 | The four keep the order the game expects (driver, strong one, shot, quiet hand; women first and third), so the game's four voice pitches suit them. |
| 3.4 | Real ground heights are not needed for this city (2.2.2). |

## 4.0 Constraints

| # | Constraint | How it was met |
|---|-----------|----------------|
| 4.1 | Miami and New York unchanged | Miami's map file has the same checksum as before; Miami and New York tests pass (8.0). |
| 4.2 | No shader reads more than 16 textures (Windows) | Measured on the Full build started in Las Vegas: the most is 13. The city's own materials read none or one. |
| 4.3 | Build time and memory no worse than Miami's | 8.2 |
| 4.4 | Size of the Full file | Map data 0.16 MB (limit about 1 MB); everything else about 0.2 MB of code (limit about 2 MB). |
| 4.5 | Original content only | Every model, line and name of a person is new. No model, texture or logo comes from anywhere. |
| 4.6 | Only the city's own files | Shared files differ from the foundation by one line (7.0). |

## 5.0 Business Rules

| # | Rule |
|---|------|
| 5.1 | Casino games use the game's own money only. A stake larger than the player's money is refused. Money never goes below zero. |
| 5.2 | A blackjack hand left half played (the panel closed) is stood on: the stake is already on the table. |
| 5.3 | A landmark stands at its real latitude and longitude. Chapels, pawn shops and the welcome sign are then turned to the nearest street and set back from it by rule. |
| 5.4 | The map's own building on a landmark's plot is left out of the map file, so the model does not stand inside a grey box. Nothing else of the map is removed. |
| 5.5 | Sign towers, Joshua trees and scrub are placed by rule (along the Boulevard; on open land of the belt, off the streets), never by a coordinate. |
| 5.6 | Everything this city changes in the game's shared tables (ground colours, who walks where, lines, radio, taxi colours, the four's figures) is changed only when Las Vegas is the city being played. |
| 5.7 | No real person's name or likeness, in the cast or on the street. |

## 6.0 Error Handling

| # | Case | What happens |
|---|------|--------------|
| 6.1 | A landmark's model fails to build | A warning in the console; that landmark is left out; the city loads. |
| 6.2 | The city's own running code fails to start | A warning; the city plays without its moving parts and casino games. |
| 6.3 | A stake the player cannot cover | "You do not have that much: pick a smaller stake." Nothing is taken. |
| 6.4 | A sign tower's place is on a plot, in water or on a street | That tower is skipped; the next one is tried further along. |
| 6.5 | A map tile cannot be fetched | The fetcher retries with longer pauses, then stops; cached tiles are kept. |

## 7.0 Shared files changed

The foundation round has since taken these pieces into `sbs-r21-cities-core` itself, so after the last merge this branch differs from the foundation in shared files by one line only.

| # | File | Change | State after the last merge |
|---|------|--------|----------------------------|
| 7.1 | `web/tools/city/convert.mjs` | A landmark hook may say `clear: true` (leave out the map's building it stands in) or `clear: <metres>`. | In the foundation, unchanged. |
| 7.2 | `web/src/world/cities/runtime.js` and 2 lines in `web/src/game/cities.js` | A place for a city's own running code (meshes, games), kept apart from the files the node.js tests load. | In the foundation. This branch adds the one line that lists Las Vegas there. |
| 7.3 | `web/src/game/humanroster.js` | The table of who walks where can be added to by a city. | In the foundation. |
| 7.4 | Tests added (the city's own) | `web/test/lasvegas_casino.mjs`, `web/test/lasvegas_shots.mjs` | - |
| 7.5 | Taxi colours | Read by the game itself from the city's `colors.taxis`. | In the foundation; the city's own workaround was removed. |

## 8.0 Sizes, timings and test results

### 8.1 Sizes

| # | Item | Size |
|---|------|------|
| 8.1.1 | Map data `web/models/cities/lasvegas.bin.gz` | 0.16 MB |
| 8.1.2 | The city's code and data (11 files) | 0.19 MB |
| 8.1.3 | Full edition file with all cities and assets | 123.6 MB |
| 8.1.4 | Downloaded map tiles (not committed) | 96 MB, 48 requests, 2.5 s apart |

### 8.2 Timings (software drawing in the test browser)

| # | Measure | Miami | Las Vegas | New York |
|---|---------|-------|-----------|----------|
| 8.2.1 | Time to the title screen | 17.8 s | 16.0 s | 18.1 s |
| 8.2.2 | Memory in play (script heap) | 595 MB | 415 to 468 MB | 527 MB |
| 8.2.3 | World build | - | plan 1.2 s, content 0.1 s, city 1.2 s, sky and landmarks 0.2 s | - |
| 8.2.4 | Script time per frame on a 3.3 km drive | - | median 1.9 ms, 95 % under 6.7 ms | - |

### 8.3 Tests

| # | Test | Result |
|---|------|--------|
| 8.3.1 | `cities.test.mjs` (plan) | Passed for New York and Las Vegas (the shared test now accepts a small city; Las Vegas states a minimum of 25 square km) |
| 8.3.2 | `city_boot.mjs` Las Vegas | Passed |
| 8.3.3 | `city_tour.mjs` Las Vegas | Passed: 3,259 m driven through five districts, ground under the car all the way, no holes |
| 8.3.4 | `city_places.mjs` Las Vegas | Passed: hospital, police, gun shop, garage, taxi rank, bank, store, safehouse and flight point found and reachable; the four present; Flights on the phone |
| 8.3.5 | `city_travel.mjs` Las Vegas | Passed: Miami to Las Vegas and back twice, both saved games intact |
| 8.3.6 | `lasvegas_casino.mjs` | Passed: rules and returns; in the game, 12 rounds of each game on each floor through the panel's own buttons, money moving by exactly what the game says |
| 8.3.7 | `gl_limits.mjs`, Full build started in Las Vegas | Passed: 178 shaders, at most 13 textures in one (Windows allows 16) |
| 8.3.8 | `boot.mjs` Full, Light, Mini | Passed on all three (title screen in 29.6 s, 24.8 s and 10.8 s) |
| 8.3.9 | `miami.mjs` | All checks passed (node checks and the 815 s drive from Brickell to Ocean Drive) |
| 8.3.10 | `city_boot.mjs` New York | Passed |

### 8.4 Pictures

In `web/test/shots/r21/lasvegas/` (about 60): the Strip by day, at dusk and at night; every landmark by day and most by night; both casino floors and the three games; four street scenes; the map screen; the four characters; the desert edge and the mountains.

## 9.0 Sources and licences

| # | Data | Source | Licence |
|---|------|--------|---------|
| 9.1 | Streets, buildings, water, named places | OpenStreetMap, fetched from the main OpenStreetMap API with a generic client name | (c) OpenStreetMap contributors, Open Database Licence (ODbL). No mapper names, changeset ids or timestamps are stored. The title screen credits it. |
| 9.2 | Landmark models, signs, casino games, lines, characters | Written for this game | The project's own |
| 9.3 | Textures and people models of the Full build (unchanged, used for the tests) | Poly Haven, ambientCG, MakeHuman | CC0 |

## 10.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 10.1 | Map size: 32 square km against "about 20". Shrinking it would cut off either the airport terminal's roads or the west side of the freeway. | (Needs Discussion) |
| 10.2 | Fremont Street: add it as a second, separate piece of map, or grow this one to about 46 square km? | (Needs Discussion) |
| 10.3 | The freeway ends at the map's edge; the belt's own roads join the city at only three places. A rule for carrying a freeway on into the belt belongs in the shared world code. | (Needs Discussion) |
| 10.4 | The map screen's credit line says "Miami map data" in every city (shared text). | (Needs Discussion) |
| 10.5 | Voices: the four use the game's four voice pitches (which suit them); a city cannot yet set its own. | (Needs Discussion) |
| 10.6 | Some rule-placed stores take a chain name that is not found in Nevada where the map names none. | (Needs Discussion) |
| 10.7 | Dust storms and cloudbursts come from the game's own weather rules with this city's dry air; there is no separate setting for how often. | (Needs Discussion) |
| 10.8 | Casino winnings are unlimited apart from the stakes offered. Should there be a table limit per day? | (Needs Discussion) |
