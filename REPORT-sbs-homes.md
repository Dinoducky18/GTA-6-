# Report: homes and businesses to buy (`sbs-homes`)

## 1.0 Branch

| Item | Value |
| --- | --- |
| Branch | `sbs-homes` (from `main`, pushed to origin) |
| Last commit | the commit that adds this report (see `git log -1 sbs-homes`); the code's last commit is "Property test: the wake check takes the new wording ..." |
| New files | `web/src/game/propsites.js` (where the places stand), `web/src/game/property.js` (the system, `game.property`), `web/test/property.mjs` (its test) |
| Hooks in existing files | `game.js` (install, save, load, one pause figure), `weapons.js` and `crime/response.js` (one line each: wake at home), `world/interiors/interact.js` and `interiors.js` (one condition each: the beds and doors of a bought home), `index.html` (a pause-menu button and the Property screen), `style.css` (one block at the end), `README.md` (a section and a table row) |
| Save | one new top-level key, `property`; a save without it loads with nothing owned |
| Build used | the lite build (`node web/build.mjs --lite`). The full build was not made: the asset pack is not in the repository and was not fetched |

## 2.0 What was built

| # | Part | What there is |
| --- | --- | --- |
| 2.1 | Places for sale | 28 homes and 25 businesses over the three counties, placed by rule from the plan (no coordinates in the code), the same in every game, with stable ids. Homes belong to a real building of the right class (flats, house, cabin). Bars, club, gym, arcade, cinema and bowling alley are the places the map already has; the diner, motel, sawmill, petrol station, boat hire, golf club, drive-in, campsite and general store are the map's own places of those names; the hangars stand on the aprons, the marina at a mooring, the taxi firm at a rank |
| 2.2 | The board | A "For sale" board with the name and the price at each place (bought: the owner's name). A pool of three, only the nearest within 170 m drawn |
| 2.3 | The map | Legend kinds "Homes for sale", "Businesses for sale", "Owned property", with the name, price and takings in the tooltip |
| 2.4 | Buying | Walk to the board, E, a panel with what it is, the price and what it gives, Buy |
| 2.5 | Ownership rule | The buyer owns. Only the owner collects, upgrades, does the job and gets trouble. The other three characters are guests in every home (sleep, garage, locker with their own money, wardrobe) |
| 2.6 | A home | Sleep (six hours, full health, saves); waking there after hospital or arrest when nearer; a garage for 2 to 6 cars kept with paint and damage; a locker with ammunition at shop prices; the wardrobe; a house icon on the map |
| 2.7 | A business | Takings build up in a safe to a cap, worked out when asked for; three upgrades; one repeatable job per kind (+50 % for a game day); trouble (vandals or a raid) now and then |
| 2.8 | Progress | A "Property" page in the pause menu and a "Property n/53" figure beside postcards and stunt jumps |
| 2.9 | Interface for other pieces | `game.property.list()`, `buy(id)`, `collect(id)` as specified; a phone app and notifications when `game.phone` exists |

## 3.0 How it plays, step by step

| Step | What the player does | What happens |
| --- | --- | --- |
| 3.1 | Opens the map (Esc) | Homes for sale (green board icons) and businesses for sale (yellow) are on it; pointing at one shows its name, price and takings |
| 3.2 | Walks up to a "For sale" board | The line at the bottom reads "E: (name): for sale, $(price)" |
| 3.3 | Presses E | A panel: what the place is, where, the price, a list of what it gives, and "Buy". With too little money the button is dimmed and pressing it says what it costs |
| 3.4 | Presses Buy | "HOME BOUGHT" or "BUSINESS BOUGHT"; the board now carries the owner's name; the map icon moves to "Owned property"; the game saves |
| 3.5 | At a home: E, "Sleep" | The screen fades, six hours pass, health is full, the game is saved |
| 3.6 | Drives a car to the home's board, E | The garage: "Put it in the garage" (the car goes in with its paint and dents), or swap it with a kept car. On foot, "Bring it out" puts a kept car at the kerb |
| 3.7 | At a home: the locker | "Fill it all up" or one calibre, at the gun shops' prices; "Wardrobe" opens the wardrobe |
| 3.8 | Is taken to hospital or arrested | Wakes at the nearest owned home if it is nearer than the hospital or the station |
| 3.9 | At an owned business: E | The safe (money in it, the cap, a bar), "Collect", the three upgrades with their price and effect, the job |
| 3.10 | Starts the job | An objective and a route: for example collect the drums of wax 350 to 950 m away and bring them back, in a car, against the clock. Done: takings half as much again for a game day |
| 3.11 | Plays on | Now and then "VANDALS" or "A RAID" at one of the character's businesses with a time limit: arrive and they run; miss it and a day's takings are gone |
| 3.12 | Pause, "Property" | What is owned (whose, worth, takings a day, in the safe) and everything still for sale, with "Show the way" |

## 4.0 Prices and takings

A game day of the property clock is twelve minutes of play (one game hour every thirty seconds), whatever the day-length setting is.

| Business | Price | Takings a day | At level 3 | Pays for itself (hours of play) |
| --- | --- | --- | --- | --- |
| Car wash | $12,000 | $1,200 | $2,520 | 2.0 |
| General store | $15,000 | $1,400 | $2,940 | 2.1 |
| Diner | $20,000 | $1,750 | $3,675 | 2.3 |
| Campsite | $24,000 | $2,000 | $4,200 | 2.4 |
| Boat hire | $30,000 | $2,300 | $4,830 | 2.6 |
| Taxi firm | $38,000 | $2,800 | $5,880 | 2.7 |
| Bar | $45,000 | $3,100 | $6,510 | 2.9 |
| Petrol station | $55,000 | $3,600 | $7,560 | 3.1 |
| Body shop | $65,000 | $4,000 | $8,400 | 3.3 |
| Scrapyard | $72,000 | $4,200 | $8,820 | 3.4 |
| Arcade | $80,000 | $4,500 | $9,450 | 3.6 |
| Gym | $90,000 | $4,800 | $10,080 | 3.8 |
| Farm | $100,000 | $5,100 | $10,710 | 3.9 |
| Bowling alley | $110,000 | $5,400 | $11,340 | 4.1 |
| Sawmill | $125,000 | $5,800 | $12,180 | 4.3 |
| Motel | $140,000 | $6,200 | $13,020 | 4.5 |
| Drive-in cinema | $150,000 | $6,400 | $13,440 | 4.7 |
| Warehouse | $170,000 | $6,900 | $14,490 | 4.9 |
| Cinema | $190,000 | $7,400 | $15,540 | 5.1 |
| Vineyard | $220,000 | $8,000 | $16,800 | 5.5 |
| Golf club | $260,000 | $8,800 | $18,480 | 5.9 |
| Air freight hangar | $300,000 | $9,500 | $19,950 | 6.3 |
| Night club | $360,000 | $10,500 | $22,050 | 6.9 |
| Marina | $430,000 | $11,500 | $24,150 | 7.5 |
| Hangar | $520,000 | $12,500 | $26,250 | 8.3 |

| Upgrade | Costs (of the price) | Takings | The safe holds |
| --- | --- | --- | --- |
| As bought | | x 1 | 1.5 days |
| 1 New equipment | 35 % | x 1.3 | 2 days |
| 2 More staff, longer hours | 60 % | x 1.65 | 2.5 days |
| 3 A full refit | 90 % | x 2.1 | 3 days |

| Homes | Price | Garage |
| --- | --- | --- |
| Cheapest: room over a workshop (Rustbelt), room (Northgate) | $6,000, $9,000 | 2 cars |
| Cabins (Cedar Fork's woods) | $14,000 to $22,000 | 2 |
| Small flats, lofts, cottage, town house | $28,000 to $95,000 | 2 to 3 |
| Farmhouses, lake house, houses in the suburbs | $70,000 to $290,000 | 2 to 5 |
| Flats in Midtown, Uptown, Coral Beach, Bayfront | $120,000 to $320,000 | 3 to 4 |
| Villas (Palm Isles, Sunset Hills) | $390,000, $480,000 | 5, 6 |
| Dearest: penthouse (Downtown Core) | $650,000 | 6 |

## 5.0 What it costs

Measured with `node web/test/property.mjs --cost 1` (lite build, Low, software rendering, standing at a board).

| Measure | Result |
| --- | --- |
| Draw calls | 107.3 with the boards, 106.1 without: one per board drawn, three at most |
| Shader programs | 112 before, 112 after: none added (the boards use the lettering material the door signs already have) |
| Script time every frame | 0.06 to 0.22 microseconds (a clock, two timers; nothing allocated) |
| Four times a second | 3 to 28 microseconds (the three nearest of 53 places, the prompt's text) |
| Once a second | 2.5 to 4.3 microseconds (cars left behind, full safes, trouble due) |
| The maps' list, ten times a second | 1.3 to 4.7 microseconds (53 kept objects) |
| `list()`, when asked | 6 to 41 microseconds |
| Start-up | about 0.12 to 0.2 s to place the 53 places |
| Income | worked out from the property clock when it is asked for; nothing is ticked |

## 6.0 Tests

All on the lite build, Chromium with software rendering, one test at a time, on the final code.

| # | Test | Exit code | Note |
| --- | --- | --- | --- |
| 6.1 | `web/test/property.mjs --cost 1` (mine) | 0 | 370 s. Buys a home and a business with the real E key and clicks; locker, sleep, garage, takings, cap, collect, upgrade, job, every kind's job stops, trouble met and missed, reload, old save, legend, pause page; the garage's money holes found by the review are now checked too |
| 6.2 | `web/test/property.mjs --plan 1` (mine, placement only) | 0 | 28 homes, 25 businesses, the same on a second run |
| 6.3 | `wave3.mjs` | 0 | |
| 6.4 | `reload.mjs` | 0 | |
| 6.5 | `missions.mjs` | 0 | |
| 6.6 | `uicheck.mjs` | 0, after two failures | Run four times on the same build: exit 1, 1, 0, 0. The two failures were different checks each time (a hit marker on a shot; a money notification), neither touching property. I take it for a timing-dependent test, but did not prove that it also fails now and then on `main` |
| 6.7 | `glass.mjs` | 0 | |
| 6.8 | `weather.mjs` | 0 | |
| 6.9 | `audio.mjs` | 0 | |
| 6.10 | `music.mjs` | 0 | |
| 6.11 | `activitymap.mjs --strict 1` | 0 | |
| 6.12 | `districts.mjs` | 0 | |
| 6.13 | `skyflash.mjs verylow` | 0 | |
| 6.14 | `NH_SMALL=1 NH_NOSHOTS=1 ... crimes.mjs` | 0 | |
| 6.15 | `straight.test.mjs` | 0 | |

An earlier pass that ran three browsers at once crashed five tests ("Target crashed", timeouts) from the machine's memory limit; they passed when run singly. `smoke.mjs` was not run (the brief calls it unreliable). The full build was not made, so nothing was tested on it.

## 7.0 Review

A fresh reviewer played the lite build by script (181 tool calls, its own scripts and screenshots) against `git diff main...HEAD`. What it confirmed, and what was done:

| # | Finding | Done |
| --- | --- | --- |
| 7.1 | Another character's own car could be put in a garage, and the game gave that character a new one: free copies without limit | Fixed: the garage refuses it ("That is somebody else's own car"). Replayed and in the test |
| 7.2 | Any kept car (a stolen one too) became "your own car" by the swap, and the dealer then bought it back at 55 % of list price | Fixed: only a kept car that was itself bought can take the place of the player's own car. Replayed and in the test |
| 7.3 | A garbled `tune` in a stored car in a save loaded cleanly and then stopped the game when the car was brought out | Fixed: only the seven tuning parts are kept, each a whole number within the tuning garage's levels. Replayed and in the test |
| 7.4 | One board (Studio, The Boardwalk) stood inside a bus shelter | Fixed: boards step along the pavement clear of shelters, benches, phone boxes and billboards. Bins are not counted (the world places them differently on each build of a chunk) |
| 7.5 | The character wheel said "Not during a taxi shift" during a job and during trouble | Fixed (one line in `roster.js`) |
| 7.6 | The job panel was a line taller than the other panels and the message line was drawn over it | Partly: the panel is three lines now, the same height as the taxi panel. At a 960 x 540 window the message line still touches every such panel (the taxi's too); not changed |
| 7.7 | "Bring it out" put the car inside a car already at the kerb | Fixed: the first free length of kerb of six along the road |
| 7.8 | Flight jobs: the drop zone was outside the map in 14 % and 30 % of cases | Fixed, in the test (0 of 600) |
| 7.9 | Waking at home put the player exactly on the board; odd arrest wording | Fixed: two metres beside it; "At home, (name): ..." |
| 7.10 | After missed trouble the vandals stood frozen | Fixed: they walk off |
| 7.11 | "Show the way" far down the Property page gave no visible answer and lost keyboard focus | Fixed: the button itself reads "On the map", the page is not rebuilt |
| 7.12 | Strings were built every frame during a job | Fixed: built five times a second |
| 7.13 | Two E prompts at once near six boards (bowling started instead of the board) | Fixed by distance: those boards stand 9 m from the marker, not 7. Not replayed after the change |
| 7.14 | Sleeping was possible during a mission or a race | Fixed: refused during a mission, a race, a job or trouble |

Left as they are: a garbled owned record in a save is clamped to valid values, not dropped; each load puts the next trouble at least two game hours ahead. The reviewer did not check garbled `look` objects on a stored car, the boat and flight legs driven by hand, or the legend's last rows at 960 x 540.

## 8.0 Not done, simplified, or not verified

| # | Item |
| --- | --- |
| 8.1 | A place cannot be sold again |
| 8.2 | Nothing was added to the rooms indoors: a bought home's beds, kitchen and wardrobe are what the interiors already give a dwelling. The two homes that are not in a dwelling (room over a workshop, foundry loft) have the board only |
| 8.3 | The garage is a list in a panel, not a room: cars come out at the kerb. Cars only (no motorbikes, boats, aircraft) |
| 8.4 | The player's own car (the one a game loads into) cannot simply be put away, only swapped for a kept car that was bought, because a saved game resumes in it. A car taken from the street can be kept and driven but never becomes the own car |
| 8.5 | The vandals are two or three passers-by who stand at the place and run when the player arrives; nothing is broken or painted, and there is no fight |
| 8.6 | The jobs' stops are kerb spots chosen at random round the business, not named customers. The car jobs and the wreck job were played through by script; the boat and flight jobs were completed by the reviewer with the craft placed at each stop by script, never steered by hand |
| 8.7 | Bars, clubs, gyms, bowling alleys, arcades and cinemas are owned as money and a job only (their rooms belong to another piece) |
| 8.8 | The phone app and `game.style.openWardrobe()` were tested against a stand-in object only: those pieces are not on this branch |
| 8.9 | The property clock ignores the "Length of a day" setting on purpose (so a setting cannot hurry the takings): at another day length a "day" of takings is still twelve minutes of play |
| 8.10 | Frame rate on the owner's laptop (Intel HD 620) was not measured; only draw calls, programs and script time on the build machine |
| 8.11 | The full (photographic) build was not made or tested |
| 8.12 | `uicheck.mjs` failed in two of four runs on the final build, on checks that have nothing to do with property (see 6.6) |
| 8.13 | `game.properties.owns(id)` and `give(id)` (what `missions.js` asks a property system for) were added without a test of their own |
| 8.14 | Commits carry no co-author or session trailer lines (the brief forbids model identifiers in commits) |
