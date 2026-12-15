# REPORT: sbs-r31-economy (round 31, the economy)

Branch `sbs-r31-economy`, from `main` 50c6a9e (plus the round 31 rules commit). Base-game work in every edition; no pack.

The owner's request: *"for all people, make the starting cash 20k-100k based on who he/she is and what situation they are in and adjust the price of everything based on the inflation in the real world."*

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | Starting cash | All **40** playable characters (4 in each of 10 cities) start with $20,000 to $100,000, each with a one-line reason (2.1). Multiplayer joiner and computer player default: $30,000 |
| 1.2 | One price table | `web/src/game/prices.js`: every price in the game is read from it or converted by it (2.2, 2.6) |
| 1.3 | Real 2026 prices | Cars, ammunition, homes, businesses, fuel, rent, fines, taxi fares, barber, tattoos, insurance and wages are real 2026 US figures; everything else is converted from its old figure with the US consumer price index (BLS CPI-U) or one balance factor (2.3, 2.4) |
| 1.4 | Files changed | About 150 files: the price table, plus the call sites in shops, cars, guns, garage, jobs, missions, heists, story, crime, business, phone, casino and city games |
| 1.5 | Balance check | New `web/test/economy.test.mjs`: **1,149 of 1,149** checks pass (3.1) |
| 1.6 | Old saves | Money kept; anyone below their new starting cash is raised to it once **(Needs Discussion)** (2.5) |
| 1.7 | Tests | Builds of Mini, Light and Full pass. `boot` passes on Mini and Light. `firstdrive`, `mini` and `r30stuckpad` pass. 23 area tests: no new failures against `main` (3.4) |
| 1.8 | Sizes | +33 KB in each edition (+0.2 %) (4.0) |
| 1.9 | Open items | 15 items for the owner (5.0) |

## 2.0 What was built

### 2.1 Starting cash: who has what, and why

All starting cash is in `prices.js` `START_CASH`. Each figure there carries a code comment with its reason. The city files no longer carry their own `money:`.

| # | City | Character | Old | New | Reason (their story) |
|---|------|-----------|-----|-----|-----------------------|
| 2.1.1 | Miami | Mara Vance | $500 | $24,000 | An ex-taxi driver whose firm folded. She has some savings and owns an old Camaro outright |
| 2.1.2 | Miami | Dez Okafor | $1,200 | $38,000 | 15+ years of union crane pay, now suspended. He has savings, but lawyer's fees are ahead |
| 2.1.3 | Miami | Lena Sorokin | $2,500 | $30,000 | An ex-biathlete with no sponsor now, who works shifts at the range. Modest savings |
| 2.1.4 | Miami | Tomas Reyes | $900 | $65,000 | 55, and ran his own locks-and-alarms business for 20 years: the most put by of the four |
| 2.1.5 | Atlanta | Delphine Whitlow | $700 | $26,000 | A film picture-car driver, blamed for a stunt and dropped by the studio |
| 2.1.6 | Atlanta | Amos Greer | $1,300 | $42,000 | 22 years on the airport ramp; the union job is lost, the long-service savings remain |
| 2.1.7 | Atlanta | Faye Ashby | $1,900 | $55,000 | An Army veteran running her own barbecue truck: a business account and back pay |
| 2.1.8 | Atlanta | Xavier Tolliver | $1,500 | $34,000 | A studio producer and club sound installer with irregular freelance income |
| 2.1.9 | Chicago | Kasimira Wojcik | $800 | $23,000 | A plough and cab driver whose medallion was pulled: little left |
| 2.1.10 | Chicago | Ozell Gaines | $1,400 | $48,000 | 22 years an ironworker on union pay, injured and blamed |
| 2.1.11 | Chicago | Ingrid Solberg | $1,800 | $44,000 | An ex-Olympian with 8 years in the police marine unit, now working in a ski shop |
| 2.1.12 | Chicago | Ignatius Moy | $1,500 | $52,000 | A signal engineer for the L and the bridges: steady skilled pay |
| 2.1.13 | Houston | Lourdes Cantu | $800 | $27,000 | A heavy-wrecker driver whose truck was impounded: savings, but no truck income |
| 2.1.14 | Houston | Thaddeus Broussard | $1,400 | $46,000 | 20 years a union longshoreman; the job was automated away |
| 2.1.15 | Houston | Laurel Dupree | $1,800 | $40,000 | Ex-rodeo, then 6 years a state game warden, fired |
| 2.1.16 | Houston | Bao Lam | $1,500 | $58,000 | Ran the alarm and camera installs for downtown towers: a good trade |
| 2.1.17 | Las Vegas | Jacinta Verdugo | $700 | $22,000 | A desert truck racer whose sponsor folded mid-season: thin |
| 2.1.18 | Las Vegas | Otis Brannigan | $1,300 | $36,000 | An ex-boxer with 20 years in casino security, let go before his pension |
| 2.1.19 | Las Vegas | Wren Hadley | $1,900 | $30,000 | A trick-shot showgirl whose room was torn down: modest savings |
| 2.1.20 | Las Vegas | Theo Nakagawa | $2,400 | $62,000 | A graveyard-shift blackjack dealer who counted cards against the house |
| 2.1.21 | Los Angeles | Marisol Quintero | $700 | $25,000 | A studio precision driver, written off by the insurers |
| 2.1.22 | Los Angeles | Hector Villalobos | $1,000 | $33,000 | A lowrider builder whose shop is gone: his car and some savings |
| 2.1.23 | Los Angeles | Eunji Bak | $2,600 | $100,000 | Has run her own karaoke bar for 20 years and owns it outright: the richest of all 40 (owner's decision: the top of the range) |
| 2.1.24 | Los Angeles | Caleb Ashworth | $400 | $20,000 | An out-of-work actor and valet parker: the least anyone starts with |
| 2.1.25 | New Orleans | Odalie Thibodeaux | $900 | $24,000 | A jitney van driver whose permits went to an app company |
| 2.1.26 | New Orleans | Lazare Charbonnet | $1,300 | $37,000 | 30 years a piano mover and band musician |
| 2.1.27 | New Orleans | Evangeline Landry | $1,700 | $31,000 | A swamp-tour guide whose licence lapsed |
| 2.1.28 | New Orleans | Achille Delacroix | $1,500 | $28,000 | A costume maker and a locksmith's son: cash work |
| 2.1.29 | New York | Rosa Delgado | $600 | $26,000 | A night cab driver whose medallion was sold from under her |
| 2.1.30 | New York | Booker Halloran | $1,100 | $47,000 | 15 years a high-steel ironworker on union pay; card lost |
| 2.1.31 | New York | Yuna Sato | $2,200 | $41,000 | 6 years in the transit police, now gone: savings and a final cheque |
| 2.1.32 | New York | Sal Ferrante | $950 | $72,000 | 30 years a building superintendent: long savings, a rent-free flat |
| 2.1.33 | San Francisco | Esperanza Lacuesta | $800 | $27,000 | A delivery-van driver replaced by a robot car |
| 2.1.34 | San Francisco | Sefa Leiataua | $1,400 | $50,000 | 15 years an ironworker on the bridge crew, on union pay |
| 2.1.35 | San Francisco | Ondine Marchetti | $1,800 | $45,000 | 8 years a harbour-patrol marksman; badge taken |
| 2.1.36 | San Francisco | Anselm Oduya-Park | $1,500 | $68,000 | A security engineer for start-ups in SoMa: tech pay, laid off |
| 2.1.37 | Seattle | Winona Kettle | $800 | $25,000 | A log-truck and shuttle driver whose licence was suspended |
| 2.1.38 | Seattle | Dagfinn Arneson | $1,400 | $54,000 | 22 winters on crab boats: big seasons, saved |
| 2.1.39 | Seattle | Henrietta Varga | $1,800 | $39,000 | 8 years an avalanche-control technician, fired for reporting |
| 2.1.40 | Seattle | Ambrose Nakamura-Pell | $1,500 | $64,000 | A security contractor for office campuses: good contract pay |
| 2.1.41 | Multiplayer | A joiner with no save | — | $30,000 | The middle of the range (`START_CASH.mp`). Today a joiner plays their own game, so this is unused until multiplayer money exists |
| 2.1.42 | Computer players | `aiplayers.js` | — | $30,000 | `START_CASH.ai`. Computer players have no money today; the figure is ready for when they do |

How a new game starts: the game's money is the first character's own figure (game.js; it was $500 for everyone). Handing money to another character (G) was $500 and is now $4,000.

### 2.2 The price table (`web/src/game/prices.js`): the API for other workers

| # | Export | What it is | Example |
|---|--------|-----------|---------|
| 2.2.1 | `usd(kind, old)` | An old in-game amount in 2026 dollars, rounded to a price a shop would write. An unknown kind is an error, never a silent 1:1 | `usd('reward', 1500)` → 12,000 |
| 2.2.2 | `rate(kind, x)` | The same without rounding, for per-metre or per-second rates | `rate('job', 0.12)` |
| 2.2.3 | `F` | The conversion factors: `retail`, `job`, `reward`, `tuning`, `car`, `service` (2.4) | `F.reward` = 8 |
| 2.2.4 | `PRICE` | Named real prices: `fuel`, `rent`, `fine`, `hospital`, `taxi`, `insurance`, `barber`, `tattoo`, `gunshop` | `PRICE.fuel.regular` = 3.46 |
| 2.2.5 | `CAR_USD`, `carUsd(id, old)` | Every model's 2026 price | `carUsd('corolla')` = 16,500 |
| 2.2.6 | `BIKE_USD`, `bikeUsd(name, old)` | Motorbikes | |
| 2.2.7 | `AMMO_PER_ROUND`, `ammoBox(cal, pack, old)` | Ammunition per round | 50 × 9 mm = $15 |
| 2.2.8 | `HOME_USD`, `BIZ_USD` | Homes by kind; businesses by kind | |
| 2.2.9 | `START_CASH`, `startCash(id, cityId)` | Starting cash; `.mp` and `.ai` are the defaults | |
| 2.2.10 | `ECON_YEAR`, `migrateMoney(saved, start, econ)` | A save's price level; the one-time move of an older save | |
| 2.2.11 | `WAGE` | Real hourly wages (BLS) for the jobs, used by the balance check | |
| 2.2.12 | `CPI`, `CPI_NOW`, `CPI_GAME`, `inflate(amount, year)`, `tidy(v)`, `money(v)` | The index, conversion and showing | `inflate(100, 2024)` = 107 |

**For the missions, shops and multiplayer workers merging onto this:**

1. **Add a price where its number is defined.** Convert a new mission reward or shop item at its data table: `reward: { money: usd('reward', 2000) }`.
2. **Never convert inside a pay helper.** `panel.pay`, `map.pay` and `keys.pay` take dollars as they are.
3. **Import prices.js at the top of the file.** The bundle runs imports where they stand. An import placed below code that uses it stopped the game from starting (fixed, 3.3).
4. **A new kind of money** gets a new `F` factor or a `PRICE` entry, not a number typed in at the call site.

### 2.3 Real 2026 figures and their sources

| # | Item | 2026 figure | Source | CPI factor |
|---|------|-------------|--------|-----------|
| 2.3.1 | CPI-U all items | 336.04 (Nov 2026), +3.7 % in 12 months | BLS CPI news release, 10 Dec 2026 (USDL-26-1764) **(Needs Discussion: index level from a BLS page I could not tie to November for certain; check series CUUR0000SA0)** | — |
| 2.3.2 | CPI-U annual averages 2015-2024 | 237.017 … 313.689 | BLS CPI-U annual averages. 2025 is set at 322.0, an estimate **(Needs Discussion)** | — |
| 2.3.3 | Game prices of about 2020 → 2026 | ×1.298 | 336.04 / 258.811 (2020 average) | 1.298 |
| 2.3.4 | Petrol, regular | $3.46 a gallon (premium $4.33, diesel $3.95) | AAA national average, 10 Dec 2026. Premium and diesel use the usual AAA spreads **(Needs Discussion)** | — |
| 2.3.5 | New car, average | $50,089 (Aug 2026) | Kelley Blue Book / Cox Automotive ATP report | — |
| 2.3.6 | Used car, average | about $27,000 | Cox Automotive via NPR, 10 Nov 2026 | — |
| 2.3.7 | Each car model (150) | $6,000 (Crown Victoria, Smart) to $20.5 M (McLaren F1); median $35,000 | Recent models: KBB / Edmunds private-party used value for the model year the game shows. Classics: Hagerty valuation, condition 2-3. Rounded estimates, not one dated quote each **(Needs Discussion)** | — |
| 2.3.8 | Home, national median | $409,400 (Nov 2026) | NAR existing-home sales | — |
| 2.3.9 | Homes by kind (23) | $120,000 (hunting cabin) to $3.2 M (penthouse) | Zillow / Redfin Miami-Dade sale prices by kind and area, rounded. Other cities scale by the game's own city level | — |
| 2.3.10 | Rent | $2,446 a month (single-family median); one-bedroom by city $1,250-$4,300 | HouseCanary market pulse, Nov 2026; Zumper / Apartment List metro reports | — |
| 2.3.11 | Businesses (30) | $95,000 (food truck) to $7.5 M (marina) | BizBuySell Insight median sale prices by industry, rounded **(Needs Discussion: big leisure sites priced as small regional ones)** | — |
| 2.3.12 | Ammunition | 9 mm $0.30 a round, 5.56 $0.50, 12 gauge $0.85, .50 BMG $4.20 … | 2026 US online retail, plain range ammunition | — |
| 2.3.13 | Guns, gun parts, explosives | old figure × 1.298 (Glock 17 $450 → $585) | The catalogue's prices were US retail of about 2020 | 1.298 |
| 2.3.14 | Body armour; first aid; range lane | $7 a point (a $700 level IIIA vest); $1.30 a point; $30 an hour | 2026 US retail | — |
| 2.3.15 | Fines | speeding $280, red light $265, reckless driving $1,000, parking $60, misdemeanour $1,000, police cap $2,500 | Typical Florida / US amounts with court costs **(Needs Discussion: they vary by state)** | — |
| 2.3.16 | Taxi | $3.00 + $3.00 a mile + $0.60 a minute, $8 minimum | NYC TLC metered rate and ride-hail averages (3 km ≈ $10) | — |
| 2.3.17 | Hospital | emergency visit $2,600, ambulance $1,300 | Health Care Cost Institute 2024 × CPI. **No hospital bill exists in the game yet (Needs Discussion)** | 1.071 |
| 2.3.18 | Car insurance | $2,700 a year, $225 a month | Bankrate 2026 full-coverage average. **Not charged in the game yet** | — |
| 2.3.19 | Barber; tattoos | cut $35, shave $30, colour $90; tattoo $150 an hour, $100 minimum, removal $250 | 2026 US averages | — |
| 2.3.20 | Wages (for the balance check) | taxi $19, tow $26, paramedic $28, police $40, all jobs $35 an hour | BLS OEWS May 2024 mean hourly wage × CPI | 1.071 |
| 2.3.21 | Phones | $799-$999, unchanged | Already 2024 launch prices | — |

### 2.4 The conversion factors (old in-game dollars → 2026 dollars)

The old game's dollars were not one currency. Guns and clothes were real prices, cars about half of real, homes a fifth, businesses a tenth or less, and rewards were small to match.

| # | Factor | Value | Used for | Why this value |
|---|--------|-------|----------|----------------|
| 2.4.1 | `retail` | 1.298 | Guns, gun parts, clothes, shoes, food, drink, chain goods, tattoo designs, venue tickets | These were already real US prices of about 2020; CPI to 2026 |
| 2.4.2 | `job` | 1.298 | Tow, taxi, paramedic, fire, bus, rubbish, patrol, courier and delivery pay | The old per-call pay is kept as a fee per call, brought to 2026 by CPI. **(Needs Discussion: see 5.1)** |
| 2.4.3 | `reward` | 8 | Story missions, heists, crime takings, tills and safes, prizes, purses, business takings | Chosen so that a story mission (median $18,500) buys about a third of a median car, and the cheapest car is affordable after one mission. **(Needs Discussion)** |
| 2.4.4 | `tuning` | 2.5 | Garage parts, tuning, paint, wraps, body kits, repairs, engine builder | The garage's figures were about two-fifths of 2026 shop prices (a respray $200 → $500) |
| 2.4.5 | `car` | 2 | A car without its own entry (none today) | The median of 2026 car prices against the old prices is 2.1 |
| 2.4.6 | `service` | 1.298 | Rides, rentals, bribes, small fees, hotel room, doctor | CPI |
| 2.4.7 | business thresholds | ×14 | Raid groups, manager minimum (business/data.js `BIZ_K`) | The median of the 2026 business prices against the old prices |

### 2.5 Old saves (Needs Discussion: proposal)

| # | Case | What happens |
|---|------|-------------|
| 2.5.1 | A save from before round 31 (no `econ` mark) | Each of the four characters keeps their money, unless it is below their new starting cash; then it is raised to the starting cash. Done once, on loading |
| 2.5.2 | A save made after round 31 (`econ: 2026`) | Never touched |
| 2.5.3 | The alternative | Multiply all old money by 8 (the reward factor). This is fairer for a player deep into the story, but it would also multiply a stockpile built up under the old, cheaper prices |

### 2.6 Where the prices changed (by system)

| # | System | Files | Kind |
|---|--------|-------|------|
| 2.6.1 | Starting cash, new game, saves | `roster.js`, `game.js`, `data/cities/*.js` | START_CASH |
| 2.6.2 | Cars and motorbikes | `vehicles/carprofiles.js` (`usd` per model; `price` stays the catalogue's value index for tiers and trims), `dealer.js` (sell-back 60 %), `garage.js` showroom | CAR_USD |
| 2.6.3 | Guns, ammunition, armour, range | `data/guns.js`, `weapondata.js`, `gunshop.js`, `gunfinish.js` | retail, ammo |
| 2.6.4 | Homes and businesses | `propsites.js` (price; takings × 8), `property.js` (raid line), `business/*` | HOME_USD, BIZ_USD |
| 2.6.5 | Story, missions, heists | `missions/*`, `heists/data.js`, `crew4/data.js`, `grand/data.js`, `story/*` (10 cities), `achieve.js` | reward |
| 2.6.6 | Jobs and side jobs | `jobs.js`, `activities*.js`, `sidelife.js`, `hdact/*`, `everglades`, `citygames/*` | job, reward |
| 2.6.7 | Venues and casino | `venues.js`, `venue_games.js`, `venue_arcade.js`, Las Vegas casino (slots $1-$100, tables from $25; odds unchanged) | retail, real limits |
| 2.6.8 | Shops, clothes, food, barber, tattoos | `shop/*`, `data/chains.js`, `styledata.js`, `clothing_brands.js`, `style.js`, `tattoos.js`, `interiors/interact.js` | retail, PRICE.barber, PRICE.tattoo |
| 2.6.9 | Phone, rides, travel | `phone/*` (new `cabFare(m)`), `travel/*` | PRICE.taxi, service |
| 2.6.10 | Crime and police | `crime/*` (fines, loot, chop shop), `ai/police.js`, `heat.js`, `interiors/floorplan.js` (tills, safes, vault tables) | PRICE.fine, reward |
| 2.6.11 | Garage and tuning | `garage.js`, `bodyshop.js`, `workshop.js`, `carlook.js`, `carbuild.js`, `bodykit.js`, `hdact/customs.js` | tuning |
| 2.6.12 | Street life | `encounters.js`, `events/kinds.js`, `hunting.js`, `social/social.js`, `keys.js` | reward, service |

Before and after, a few examples:

| Thing | Before | After |
|-------|--------|-------|
| Toyota Corolla (2020) | $3,500 | $16,500 |
| Lamborghini Aventador (2012) | $60,000 | $230,000 |
| Glock 17 | $450 | $585 |
| 50 rounds of 9 mm | $45 | $15 |
| Burger and fries | $12 | $16 |
| Coffee | $3 | $4 |
| T-shirt (Walmart) | $6 | $8 |
| Haircut | $25 | $35 |
| Speeding fine | $150 | $280 |
| Taxi ride, 3 km | about $100 | $10 |
| Respray | $200 | $500 |
| Miami penthouse | $650,000 | $3.2 M |
| Car wash (business) | $12,000 | $650,000 |
| A story mission (median) | about $2,300 | $18,500 |
| A tow call | about $330 | about $430 |

## 3.0 Tests

### 3.1 The balance check (`web/test/economy.test.mjs`, new)

`node --import ./web/test/lib/three-node.mjs web/test/economy.test.mjs` → **1,149 of 1,149 checks passed.** What it checks:

| # | Section | Fails when |
|---|---------|-----------|
| 3.1.1 | CPI and factors | The CPI factor is outside 1.2-1.4, a factor is outside 1-20, zero or negative money is kept, or an unknown kind of money is quietly passed through |
| 3.1.2 | Starting cash | Any of the 40 characters is outside $20,000-$100,000, has no entry of their own, or a city file still carries a second figure. Also checks the old-save rule (raised if below, kept if above, a 2026 save untouched) |
| 3.1.3 | Cars | A priced model has no 2026 entry or costs under $2,500; a car not for sale gets a price; the median is outside $15k-$80k; any character cannot buy the cheapest car |
| 3.1.4 | Guns | A gun is under $250 or over $25,000; a Glock 17 is outside $450-$800; ammunition is outside $0.15-$12 a round; 50 × 9 mm is outside $10-$30; a part price is negative |
| 3.1.5 | Food | A counter item is outside $1-$120, a chain item is negative or absurd, or petrol is outside $2-$6 |
| 3.1.6 | Homes and businesses | A price is outside its range, the takings are zero, or the payback time is under 5 days or over 400 |
| 3.1.7 | Income per hour of play | A story reward is outside $1k-$250k. The cheapest car must take 0.2 to 6 missions. Legal work must pay $500-$20,000 an hour of play, must not buy the median car in half an hour, and must buy the cheapest car in 0.2 to 10 hours. Results: a mission ≈ $18,500; a legal job ≈ $285 a call, ≈ $4,275 an hour of play; the cheapest car ≈ 1.4 hours |
| 3.1.8 | Everywhere | Any figure in `PRICE`, `CAR_USD`, `START_CASH` or `WAGE` is negative or not a number |

### 3.2 Other tests

| # | Test | Edition | Result | Against main |
|---|------|---------|--------|-------------|
| 3.2.1 | Build | Mini / Light / Full | Pass | Same |
| 3.2.2 | `boot.mjs` | Mini | Pass (title screen in 11.2 s) | Same |
| 3.2.3 | `boot.mjs` | Light | Pass (23.1 s) | Same |
| 3.2.4 | `firstdrive.mjs` | Full | Pass: first drive median 6 ms; warm drive median 4 ms, worst 25 ms, 0 new shader programs | Same as main (the economy adds no per-frame work) |
| 3.2.5 | `mini.mjs` | Mini | Pass | |
| 3.2.6 | `r30stuckpad.mjs` | Full | Pass | Same |
| 3.2.7 | 23 area tests (missions, heists, shops, venues, casino ...) | Full | 14 pass; 9 fail exactly as on `main` or are flaky (3.4) | No new failure |
| 3.2.8 | Node tests touched by the change | — | `enginebuilder.test.mjs`, `carbody.test.mjs` and `r30codes.test.mjs` pass. `r19surfaces.test.mjs` fails one check ("natural ground hex-tiled"); that check is not about prices, and its price checks pass | |

Test files updated to the new amounts: achievements, crewcall, finale, grand, heists, missions, venues, lasvegas_casino, sidejobs, keys, citygames, customs, stores, style, heat, phone, business, travel22, garage.

### 3.3 A problem found and fixed

The first Mini and Light builds would not start: "Cannot access 'usd' before initialization". The bundle runs each `import` where it stands, and five files had the price import below code that used it. All imports of `prices.js` now sit at the top of their file, and boot passes. **Other workers: keep imports at the top (2.2).**

### 3.4 Area tests (browser, one at a time, Full "lite" build; failures compared with `main` 50c6a9e built the same way)

| # | Test | This branch | `main` | Verdict |
|---|------|-------------|--------|---------|
| 3.4.1 | missions, heists, crewcall, achievements, sidejobs, keys, stores, garage, r30shopping | Pass | — | Pass |
| 3.4.2 | travel22, lasvegas_casino, income | Pass (after updating the amounts they check: starting cash, a $100 sports-book stake, rent timing slack as a share) | — | Pass |
| 3.4.3 | business | Pass (promotion $4,800). It failed twice before: a random inspection fine or raid during the walk moved money. The check now reads the promotion's own line in the phone's money log | Pass | Pass; see 5.15 |
| 3.4.4 | finale, heat | Pass on the second run. First run: finale stopped at a hacking step, heat at "0 stars"; neither is a money check | Pass | Flaky, not price-related |
| 3.4.5 | phone | Bank list and Uber Eats ($34) fixed. Still failing: the app list, the d-pad, food healing (all fail on `main` too). The cab-ride checks failed once because the AI cab got stuck and took the automatic short cut (the fare charged was right); they passed on the first run | Same failures | Same as main, plus one flaky cab |
| 3.4.6 | venues | Club door at $19 passes. 3 checks fail (walking into the club, sound inside, the dance prompt) | The same 3 fail | Same as main |
| 3.4.7 | grand, customs, style, bodyshop, jobs, citygames | Fail | Fail with the same messages (grand: 36 names not 20; body shop ring; Ralph Lauren door; fire job; New York activity) | Same as main: not caused by this branch |

## 4.0 Sizes per edition

| # | Edition | main | this branch | Change |
|---|---------|------|-------------|--------|
| 4.1 | Mini (`--mini`) | 16,362,448 bytes | 16,395,882 bytes | +33 KB (+0.2 %) |
| 4.2 | Light (`--light`) | 18,309,908 bytes | 18,343,342 bytes | +33 KB (+0.2 %) |
| 4.3 | Full (default build) | 40,770,322 bytes | 40,819,888 bytes | +50 KB (+0.1 %) |

No pack: this is base-game work. Mini cost per frame: none. The prices are worked out once when the game loads, and `mini.mjs` and `firstdrive.mjs` are unchanged.

## 5.0 Open items (Needs Discussion)

| # | Item | Default chosen | Alternative |
|---|------|---------------|-------------|
| 5.1 | **Legal job pay** is about $4,000 an hour of play, around 100 times a real wage. A taxi fare earned is about $195 (real $12-$20) | Kept, so the cheapest car takes about 1.4 hours of honest work ("a cheap car after a few jobs") | Real fares: the cheapest car would take about 20 hours of work. Changing one number (`F.job`) does it |
| 5.2 | **Reward factor 8** applied to every prize. Small prizes become generous: a postcard pays $800, a deer $2,800, a sponsor deal up to $320,000 | One factor, for balance | Give small prizes their own lower factor |
| 5.3 | **Grand heists** pay $288 M-$768 M (12-32 M a head) | The rule applied as written | Cap them, or a lower factor for the grand heists |
| 5.4 | **Businesses** are at real prices but take ×8 takings, so payback is longer (car wash: about 68 game days, was 10) | Kept | Raise takings to keep the old payback |
| 5.5 | **Rare classics** at collector value: McLaren F1 $20.5 M, Ferrari F40 $3 M | Real values | A cap for gameplay |
| 5.6 | **Old saves**: raised to the starting cash if below it | 2.5 | All old money × 8 |
| 5.7 | **Heist gear** (masks, hammers) priced with the reward factor (masks $2,400) | As rewards | Shop prices (masks about $390) |
| 5.8 | **Some services are cheap** against 2026 prices: fishing charter $260 (real $700+), jet ski $52 (real ~$100 an hour), zip line $26 (real $50-$70) | CPI on the old figure | Named real prices in `PRICE` |
| 5.9 | **No hospital bill** or insurance is charged in the game | Figures ready in `PRICE.hospital` / `PRICE.insurance` | Add a bill on being taken to hospital |
| 5.10 | **Big fines and police bribes** follow crime money (felony fines $8,000-$160,000), not real court fines; an arrest charges the sum of the fines with no cap | Matched to crime cash | Real court fines |
| 5.11 | **Two side-job goals** in `hdact/index.js` ("Earn $50,000 from side jobs", "Collect $100,000 …") and the achievement goals: achievements were scaled ×8, these two were not | Left | Scale them too |
| 5.12 | **CPI 2025 and 2026 levels and the car valuations** are rounded figures from the news releases and price guides, not one dated quote each | Used as written | A check against the BLS table and one KBB / Hagerty lookup per car |
| 5.13 | Business groups (×14 thresholds): car wash, diner and campsite are no longer "vandals" raids; the motel joins the gang group | Kept | Per-kind groups |
| 5.15 | Random inspection fines and raids now take 2026-sized sums (a $2,981 fine seen in a test), so they show more in a short play session | Scaled with the prices | Lower fines for inspections |
| 5.14 | Brand clothing prices were already near 2024 list prices; the CPI factor may put them about 20 % high | Kept | Leave brands at their figures |
