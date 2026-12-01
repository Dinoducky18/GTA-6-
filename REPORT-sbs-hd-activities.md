# SBS - Sandbox Simulator: Side Jobs, Customs and Property Income (sbs-hd-activities)

Branch: `sbs-hd-activities` · Editions: Full, Light (and the desktop HD edition, which runs Full's code) · Mini: unchanged

---

## 1.0 Purpose

1.1 The owner asked for "everything that will make the game better". This piece gives the player more **things to do**: paid side jobs with rising difficulty, a fuller car customisation shop with performance parts and nitrous, and property that earns money over time with upgrades and events.

1.2 Everything is tied into what the game already has: the achievements and statistics screen, the full-screen map and minimap icons, the phone, and the saved game.

## 2.0 Scope

| # | Area | In scope | Already in the game before (kept, now hooked in) |
| --- | --- | --- | --- |
| 2.1 | Side jobs | **New:** delivery courier shift (fragile parcels), street-racing ladder (8 rivals, cash and car parts), end-of-shift summary card, "Side Jobs" phone app, two new map icons | Taxi, tow truck, paramedic and firefighter shifts (`jobs.js`), with start points, levels and pay |
| 2.2 | Car customisation | **New:** Performance tab (engine, turbo, brakes, tyres, suspension, nitrous) with before/after numbers; Wheels and tint tab; nitrous in play with a HUD gauge; parts won in races fitted free | Body shop: paint, finish, wraps, body kits (spoilers, bumpers, side skirts), neon underglow, plate text, before/after, turntable camera, prices |
| 2.3 | Property income | **New:** rent from owned homes with three upgrades; inspections (pass, fail, missed, or pay a consultant); "Landlord" phone app (collect everything, upgrade, see earnings and events) | Business takings, upgrades, manager, raids to defend (`business/`) |
| 2.4 | Achievements, statistics, map, phone | 14 new achievements, 7 new statistics rows, 2 map kinds, 2 phone apps | The achievements screen and Stats app |
| 2.5 | Out of scope | World map (`world/plan.js`), materials, asset loading, flight and boat code (other sessions' work); the Mini edition | |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | "Firefighter: put out the existing fire system's fires" is met by the existing fire-engine shift, which already uses the game's own fire system (`crime/fire.js`). It now also gets the summary card and counts for achievements. |
| 3.2 | "Taxi, tow, paramedic" likewise already existed with start markers, levels and pay; adding a summary and records was the gap. |
| 3.3 | A "robbery to defend" is the existing business raid. The Landlord app now shows a raid in progress with the way there, and an achievement counts raids fought off. |
| 3.4 | Game time for income is the property clock already used by businesses: 1 game hour = 30 seconds of play, 1 game day = 12 minutes. |
| 3.5 | The Light and Full builds tested here have no downloaded asset pack (none is in the repository), so they are the same game code without the photographic textures. The code paths are the same. |

## 4.0 Constraints

| # | Constraint | How it was kept |
| --- | --- | --- |
| 4.1 | Mini edition unchanged | `installHdActivities` is not called in Mini (`game.js`: `if (!MINI)`). The Mini boot test passes. |
| 4.2 | Original names only | All rivals, depots, meets and apps have invented names (e.g. "Swiftbox Couriers", "Augustin 'The Regent' Pryce", "Landlord"). Part levels are generic ("Stage 2: cams and intake"). |
| 4.3 | No per-frame allocations | The game loop only updates numbers and kept objects; text for the HUD is rebuilt five times a second; income is looked at once a second; nitrous changes the gauge only when it moves by 1 %. |
| 4.4 | Job locations in data tables | `web/src/game/hdact/sites.js` `JOB_SITES`; new areas call `addJobSites([...])`. Rows name a district kind, not coordinates, so a bigger map gets them where they fit. |
| 4.5 | Other sessions' files avoided | No change to `world/plan.js`, materials, asset loading, flight or boat code. Small marked hooks only in `bodyshop.js` (extra tabs), `achieve.js` (add achievements/statistics) and `game.js` (one install line). |

## 5.0 What changed

### 5.1 Files

| # | File | What |
| --- | --- | --- |
| 5.1.1 | `web/src/game/hdact/index.js` | The hub: saved records, start markers, map icons, summary card, Side Jobs and Landlord apps, achievements |
| 5.1.2 | `web/src/game/hdact/sites.js` | The data table of job locations |
| 5.1.3 | `web/src/game/hdact/courier.js` | The courier shift |
| 5.1.4 | `web/src/game/hdact/ladder.js` | The street-racing ladder |
| 5.1.5 | `web/src/game/hdact/customs.js` | Performance and Wheels tabs, nitrous and its gauge |
| 5.1.6 | `web/src/game/hdact/income.js` | Rent, home upgrades, inspections |
| 5.1.7 | `web/src/game/bodyshop.js` | Extension points for extra tabs (marked "sbs-hd-activities") |
| 5.1.8 | `web/src/game/achieve.js` | `addAchievements`, `addStats` |
| 5.1.9 | `web/src/game/game.js` | One install line (not in Mini) |
| 5.1.10 | `web/test/sidejobs.mjs`, `customs.mjs`, `income.mjs` | New tests |
| 5.1.11 | `web/README.md` | New section "Side jobs, customs and property income" |

### 5.2 How each side job plays

| # | Job | Start | How it plays | Difficulty rises by |
| --- | --- | --- | --- | --- |
| 5.2.1 | Delivery courier (new) | A courier depot (6 on the map), any car or van, press E | A round of parcels to kerbs round town, all on the map; stop beside each drop. Fragile parcels (orange on the map, coloured squares on the HUD) lose value with every crash; a hard crash breaks them. | More parcels per round (3 up to 7), more of them fragile, drops further apart, a tighter clock, higher pay per level |
| 5.2.2 | Street-racing ladder (new) | A street-racing meet (4 on the map), any car, press E | A race along the roads against the next of eight rivals; first to the last gate wins. Countdown, gates, a 1st/2nd read-out. | Each rival is faster (19 to 34 m/s top speed) and drives a better car |
| 5.2.3 | Taxi driver | Taxi rank or a taxi | Pick up and drop off townsfolk against the clock, tip for a smooth ride (existing) | Pay +12 % a level, clock 3.5 % tighter |
| 5.2.4 | Tow truck | Tow yard | Hook up and tow broken-down cars (existing) | As above |
| 5.2.5 | Paramedic | Hospital or paramedic station | Ambulance with siren, patient health bar (existing) | As above |
| 5.2.6 | Firefighter | Fire station | Water cannon on the fire system's fires (existing) | As above, fires spread faster |
| 5.2.7 | All jobs | | **New:** a summary card at the end (time, money, levels, calls, tips, bests, totals) | |

### 5.3 Customisation shop

| # | Tab | Choices | Effect |
| --- | --- | --- | --- |
| 5.3.1 | Performance (new) | Engine (3 stages), Turbo (3), Brakes (2), Tyres (2), Suspension (3), Nitrous (3) | Changes the car's physics numbers at once (power, torque, braking, grip, spring stiffness); a panel shows power, top speed, 0-100 km/h, grip, brakes and springs "now -> with this order" |
| 5.3.2 | Wheels and tint (new) | 18 rim designs, 8 rim colours, 4 tints | Changes the car's looks |
| 5.3.3 | Existing tabs | Paint, wraps, body kits (spoilers, bumpers, side skirts and more), lights and neon underglow, interior and plate text | Unchanged |
| 5.3.4 | Nitrous in play | Hold **Shift** (gamepad: **L3**) with the throttle down | +45 % power and an extra push while the bottle lasts (6, 9 or 12 s); refills slowly; a gauge under the speedometer |
| 5.3.5 | Saving per car | | Tune, rims and tint are part of the car's record, so each car in a garage keeps its own |

### 5.4 Property income

| # | Feature | Detail |
| --- | --- | --- |
| 5.4.1 | Rent | Every owned home earns 1.2 % of its price per game day into a rent box (holds 2 days; 3 with the concierge) |
| 5.4.2 | Home upgrades | Furnished rooms (x1.3 rent), Full renovation (x1.45, easier inspections), Smart locks and a concierge (x1.35, bigger box) |
| 5.4.3 | Inspections | Every 30 to 54 game hours at one of your places. Be there within 4 game hours (2 minutes of play). Pass chance 55 % plus upgrades (max 97 %) |
| 5.4.4 | Landlord app | Totals per day, money waiting, "Collect everything", each home and business with upgrades, the inspection and any raid, recent events |

## 6.0 Prices and pay tables

### 6.1 Performance parts (body shop)

| # | Line | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- | --- |
| 6.1.1 | Engine | Stage 1: tune and exhaust, $1,500 | Stage 2: cams and intake, $3,500 | Stage 3: forged internals, $7,000 |
| 6.1.2 | Turbo | Small single, $2,500 | Twin turbos, $5,000 | Big single, $9,000 |
| 6.1.3 | Brakes | Big brake kit, $1,200 | Carbon-ceramic, $2,500 | |
| 6.1.4 | Tyres | Sport tyres, $800 | Semi-slicks, $1,600 | |
| 6.1.5 | Suspension | Sport springs, $1,000 | Coilovers, $1,800 | Race suspension, $2,400 |
| 6.1.6 | Nitrous | Small bottle (6 s), $3,000 | Twin bottles (9 s), $6,000 | Race kit (12 s), $10,000 |

A part won on the street-racing ladder fits the next level of its line for $0.

### 6.2 Wheels and tint

| # | Item | Price |
| --- | --- | --- |
| 6.2.1 | Rims | $100 (wheel cover) to $1,200 (Y-spoke), by design |
| 6.2.2 | Rim colour | $150 |
| 6.2.3 | Window tint | None $0, Light $100, Dark $200, Limo $300 |

### 6.3 Courier pay

| # | Level | Parcels | Fragile | Drops up to | Pay multiplier |
| --- | --- | --- | --- | --- | --- |
| 6.3.1 | 1 | 3 | 0 | 660 m | x1.0 |
| 6.3.2 | 2 | 4 | 1 | 720 m | x1.1 |
| 6.3.3 | 3 | 5 | 2 | 780 m | x1.2 |
| 6.3.4 | 5 | 7 | 4 | 900 m | x1.4 |
| 6.3.5 | 8+ | 7 | 4 | 1,080 m (max 1,200) | x1.7 and up |

A parcel pays $60 + $0.12 a metre; fragile x1.6, times what is left of it after crashes (broken: $0). A round finished in time pays $4 per second to spare. A round more than 60 s late ends the shift.

### 6.4 Street-racing ladder

| # | Rival | Car | Purse | Part won |
| --- | --- | --- | --- | --- |
| 6.4.1 | Kip Marlowe | hatchback | $1,200 | Tyres |
| 6.4.2 | Rosa "Ripcord" Vance | saloon | $1,800 | Brakes |
| 6.4.3 | Tobias Quell | rally saloon | $2,600 | Engine |
| 6.4.4 | Juno Hartigan | rally saloon | $3,600 | Suspension |
| 6.4.5 | Marcus "Two-Step" Bell | muscle car | $5,000 | Turbo |
| 6.4.6 | Ines Calloway | sports saloon | $7,000 | Nitrous |
| 6.4.7 | Viktor Sable | sports coupe | $9,500 | Engine |
| 6.4.8 | Augustin "The Regent" Pryce | supercar | $15,000 | Turbo |
| 6.4.9 | Rematch with the champion (after all 8) | | $6,000 (40 %) | none |

### 6.5 Rent and home upgrades (examples)

| # | Home price | Rent per game day | Furnished (12 % of price) | Renovation (25 %) | Concierge (40 %) | Rent with all three |
| --- | --- | --- | --- | --- | --- | --- |
| 6.5.1 | $6,000 | $72 | $720 | $1,500 | $2,400 | $183 |
| 6.5.2 | $60,000 | $720 | $7,200 | $15,000 | $24,000 | $1,832 |
| 6.5.3 | $320,000 | $3,840 | $38,400 | $80,000 | $128,000 | $9,772 |
| 6.5.4 | $650,000 | $7,800 | $78,000 | $162,500 | $260,000 | $19,849 |

### 6.6 Inspections

| # | Outcome | Money |
| --- | --- | --- |
| 6.6.1 | Passed | + a quarter of the place's daily income |
| 6.6.2 | Failed | - 40 % of a day's income |
| 6.6.3 | Nobody there in time | - 60 % of a day's income |
| 6.6.4 | Consultant paid from the phone | 30 % of a day's income (at least $200); counts as passed |

### 6.7 New achievements

| # | Name | Goal |
| --- | --- | --- |
| 6.7.1 | Signed For | Deliver a parcel |
| 6.7.2 | Rain or Shine | Deliver 50 parcels |
| 6.7.3 | Handle With Care | 10 fragile parcels without a scratch |
| 6.7.4 | Off the Line | Beat the first rival |
| 6.7.5 | King of the Streets | Beat all 8 rivals |
| 6.7.6 | Jack of All Trades | A level as taxi driver, courier, tow truck, paramedic and firefighter |
| 6.7.7 | Hard Graft | $50,000 from side jobs |
| 6.7.8 | Bottled Lightning | Fit nitrous |
| 6.7.9 | Built, Not Bought | 10 performance upgrades |
| 6.7.10 | Spoils of the Street | Fit 3 parts won in races |
| 6.7.11 | Rent Day | Collect rent |
| 6.7.12 | Passive Income | $100,000 from rent and safes |
| 6.7.13 | Clean Bill of Health | Pass 3 inspections |
| 6.7.14 | Not on My Watch | Fight off 3 business raids |

## 7.0 Tests

Run one browser at a time on the shared build machine (software rendering), with `NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`. Exit code 0 means every check passed.

| # | Test | File | Exit code | What it checked |
| --- | --- | --- | --- | --- |
| 7.1 | boot | Full (`SBS-SandboxSimulator.html`) | 0 | Opens to the title screen with no page error (30.3 s) |
| 7.2 | boot | Light (`SBS-SandboxSimulator-Light.html`) | 0 | Same (31.5 s) |
| 7.3 | boot | Mini (`SBS-SandboxSimulator-Mini.html`) | 0 | Same (16.4 s); none of this piece is installed in Mini |
| 7.4 | sidejobs (new) | lite | 0 | Courier: E at the depot, level 1 (3 parcels, 0 fragile), level 2 (4 parcels, 1 fragile), every parcel paid, a crash cut a fragile parcel to 30 % (paid $69 of $229), E ends it, summary card, pay = earnings. Ladder: E at the meet, countdown holds the car, the rival drives, beaten (+$1,200 and a tyre part), the rival car removed, the next rival wins when first to the line. Paramedic (+$334), taxi (+$137), tow (+$326), firefighter (+$2,349): started, played, finished, paid, summary card, records. Side Jobs app lists six jobs; the map shows 6 depots and 4 meets; achievements and statistics; records survive a reload |
| 7.5 | customs (new) | lite | 0 | Performance and Wheels tabs; trying parts on changes power (339,000 -> 471,210), brakes, grip and springs at once; before/after read-out; the race part fitted free; the cart adds up ($16,900); Before / after restores stock; rims, gold rim colour, limo tint; paid = cart; no new shader compiled; nitrous: 9 s bottle, power up only while firing, the gauge runs down; a home garage keeps the tune; after a reload the car has its tune, rims and tint |
| 7.6 | income (new) | lite | 0 | Rent builds up ($72 a game day on a $6,000 home) and stops at its cap; business takings build up; "Collect everything" by a real click (+$1,494); an upgrade raises rent ($72 -> $94); an inspection called (message and app rows), passed (+$225), failed (-$360), missed (-$540), consultant ($200); a robbery raid shows in the app; achievements; everything back after a reload; an old save without the new records loads and rent starts again |
| 7.7 | reload | lite | 0 | Existing test, unchanged result |
| 7.8 | stores | lite | 0 | Existing test |
| 7.9 | achievements | lite | 0 | Existing test; its allowed count was raised from 35 to 60 because 14 achievements were added (now 46) |
| 7.10 | map | lite | 0 | Existing test |
| 7.11 | minigun | lite | 0 | Existing test |
| 7.12 | heists | lite | 0 | Existing test |

Notes: 7.13 The Full and Light files were built without the downloadable asset pack (it is not in the repository), so they run the same code without photographic textures. 7.14 In the side-jobs test the firefighter's old script reports a timing note ("did not spread" in the allowed real time on a slow renderer); the shift itself was played, paid and summarised.

## 8.0 Limits

| # | Limit |
| --- | --- |
| 8.1 | The street-racing rival is moved along the course by script (not by the car physics). It does not react to traffic or to being hit, and it cuts slightly across corners between gates. |
| 8.2 | Courier drops are kerbs chosen at random round the town, not named customers; nobody comes out to sign. |
| 8.3 | Nitrous has no exhaust flame or sound of its own yet. |
| 8.4 | The inspector is a message and a place to be, not a person who walks round. |
| 8.5 | All play in the tests was scripted (the car moved to each objective); frame rates on a real graphics card were not measured. |

## 9.0 Open Questions

| # | Question |
| --- | --- |
| 9.1 | Nitrous is on Shift (keyboard) and L3 (gamepad). L3 in a car also looks back. Should nitrous have its own rebindable button? **(Needs Discussion)** |
| 9.2 | Rent is 1.2 % of a home's price per game day, which pays a home back in roughly 14 hours of play without upgrades. Is that the right pace next to the businesses? **(Needs Discussion)** |
| 9.3 | Inspection fines can take the player's money below zero if they are broke. Should fines be capped at the money in hand? **(Needs Discussion)** |
| 9.4 | Should the street-racing ladder have an entry fee or bets, and should losing cost anything? **(Needs Discussion)** |
| 9.5 | The paramedic job's old scripted test (`jobtests.js`) gives the stretcher 12 seconds of real time, which slow software rendering cannot meet; the new test plays it by frames. Should the old script be changed the same way? **(Needs Discussion)** |
| 9.6 | When the larger map (sbs-hd-map) lands, should each new area add its own courier depots and racing meets to `JOB_SITES`? **(Needs Discussion)** |
