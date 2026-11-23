# Report: homes and businesses to buy (`sbs-homes`)

## 1.0 Branch

| Item | Value |
| --- | --- |
| Branch | `sbs-homes` (from `main`, pushed to origin) |
| Last commit | LASTCOMMIT |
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
| Draw calls | 106.4 with the boards, 105.5 without: one per board drawn, three at most |
| Shader programs | 112 before, 112 after: none added (the boards use the lettering material the door signs already have) |
| Script time every frame | 0.06 to 0.22 microseconds (a clock, two timers; nothing allocated) |
| Four times a second | 3 to 28 microseconds (the three nearest of 53 places, the prompt's text) |
| Once a second | 2.5 to 4.3 microseconds (cars left behind, full safes, trouble due) |
| The maps' list, ten times a second | 1.3 to 4.7 microseconds (53 kept objects) |
| `list()`, when asked | 6 to 41 microseconds |
| Start-up | about 0.12 to 0.2 s to place the 53 places |
| Income | worked out from the property clock when it is asked for; nothing is ticked |

## 6.0 Tests

TESTS

## 7.0 Review

REVIEW

## 8.0 Not done, simplified, or not verified

| # | Item |
| --- | --- |
| 8.1 | A place cannot be sold again |
| 8.2 | Nothing was added to the rooms indoors: a bought home's beds, kitchen and wardrobe are what the interiors already give a dwelling. The two homes that are not in a dwelling (room over a workshop, foundry loft) have the board only |
| 8.3 | The garage is a list in a panel, not a room: cars come out at the kerb. Cars only (no motorbikes, boats, aircraft) |
| 8.4 | The player's own car (the one a game loads into) cannot simply be put away, only swapped for a kept car, because a saved game resumes in it |
| 8.5 | The vandals are two or three passers-by who stand at the place and run when the player arrives; nothing is broken or painted, and there is no fight |
| 8.6 | The jobs' stops are kerb spots chosen at random round the business, not named customers. The car jobs and the wreck job were played through by script; the boat and flight jobs only as far as "their stops are found" |
| 8.7 | Bars, clubs, gyms, bowling alleys, arcades and cinemas are owned as money and a job only (their rooms belong to another piece) |
| 8.8 | The phone app and `game.style.openWardrobe()` were tested against a stand-in object only: those pieces are not on this branch |
| 8.9 | The property clock ignores the "Length of a day" setting on purpose (so a setting cannot hurry the takings): at another day length a "day" of takings is still twelve minutes of play |
| 8.10 | Frame rate on the owner's laptop (Intel HD 620) was not measured; only draw calls, programs and script time on the build machine |
| 8.11 | The full (photographic) build was not made or tested |
