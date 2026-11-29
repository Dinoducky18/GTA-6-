# Report: Round 11c, the business empire (branch `sbs-r11-biz`)

## 1.0 Purpose

| # | Item | Detail |
| --- | --- | --- |
| 1.1 | Goal | Make owned businesses matter: what they earn should depend on where, when and how well they are run; rivals should threaten them; the player should be able to manage them from the phone. |
| 1.2 | Who it is for | The owner (a non-programmer) and players. |
| 1.3 | Result | Done. 30 kinds of business (5 new), takings that react to district, hour, weather and reputation, 5 upgrade lines and managers, raids with fights and car chases, extra missions, and a "Businesses" phone app with a 7-day chart. All of it saves and loads. Old saves still load. |

## 2.0 Scope

| # | In scope (done) | Notes |
| --- | --- | --- |
| 2.1 | Buyable businesses of many kinds, each with a price and a daily income | 25 kinds existed already; 5 added (table 5.1) |
| 2.2 | Income depends on upgrades, staff, district, time of day, weather, reputation | Table 5.2 |
| 2.3 | Upgrades: staff, security, equipment, decor, advertising; a manager | Table 5.3 |
| 2.4 | Rival raids: phone call, map marker, defend in time or lose stock and money | Table 5.4 |
| 2.5 | One or two missions per business kind | Table 5.5 |
| 2.6 | Phone app "Businesses": list, income per day, cash to collect, auto-collect with a manager, upgrades, chart | Table 5.6 |
| 2.7 | Saved and loaded; works with the existing money and save systems | Section 7.0 |
| 2.8 | Low cost: no background work for far businesses beyond a cheap tick | 0.05 ms every 30 s of play for 30 businesses |

| # | Out of scope | Why |
| --- | --- | --- |
| 2.9 | New 3D buildings or interiors for businesses | The existing "For sale" boards and buildings are used; art belongs to other sessions |
| 2.10 | A reputation system | Session `sbs-r11-events` builds it; this work reads it when it exists (3.3) |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | The existing property system (`web/src/game/property.js`) stays the base: it sells places, keeps each safe and runs the jobs. The new work adds to it rather than replacing it. |
| 3.2 | The "property clock" stays as it is: one game hour every 30 seconds of play, so changing the day length or the clock keys cannot speed up earnings. |
| 3.3 | Reputation will be on a 0 to 100 scale, as `game.reputation` (a number, or an object with `value`, `score` or `level()`). Until then the missions' standing is used. (Needs Discussion: confirm the scale with `sbs-r11-events`.) |
| 3.4 | Only the character you are playing gets raids and collects money, as before. Other characters' businesses keep earning into their safes. |
| 3.5 | Names are invented (for example "Taco Tide Food Truck", "Suds & Spin", rival gangs such as "the Harbor Kings"). |

## 4.0 Constraints

| # | Constraint | How it was met |
| --- | --- | --- |
| 4.1 | Nothing may lower frame rate on a real graphics card | Nothing runs every frame. A check once a second compares two numbers; once every game hour (30 s of play) each business does a few multiplications and one weather lookup. Measured: 0.05 ms per hourly tick for 30 businesses. |
| 4.2 | No background work for far businesses | Far businesses are only arithmetic. People and cars are created only during a raid the player is answering, and removed when it ends. |
| 4.3 | Other sessions work in parallel | Only small, commented changes in shared files: one line in `phone/icons.js` (the app's icon), three test lines in `web/test/property.mjs`, one section in `web/README.md`. No change to `game.js` was needed. |
| 4.4 | Original content only | All names and text are invented. |
| 4.5 | Old saves must still load | Tested (7.3). |

## 5.0 What changed

### 5.1 New kinds of business

| # | Business | Where | Price | Base income a game day | Job 1 | Job 2 |
| --- | --- | --- | --- | --- | --- | --- |
| 5.1.1 | Taco Tide Food Truck | By the beach | $9,000 | $900 | Catering round (2 drops) | Find the crowd (3 spots) |
| 5.1.2 | Suds & Spin laundromat | Allapattah | $18,000 | $1,550 | Supply run | none |
| 5.1.3 | Key Largo Boat Rentals | The Florida Keys | $42,000 | $3,000 | Stranded renters (boat) | Snorkel trip (2 reefs) |
| 5.1.4 | Everglades Airboat Tours | The airboat dock, Everglades | $85,000 | $4,600 | Swamp tour (3 sights, airboat) | none |
| 5.1.5 | Midtown Miami Motors (car dealership) | Midtown | $240,000 | $8,400 | Customer delivery | Recover a stolen demo car |

The other 25 kinds (car wash, bar, night club, body shop (the car repair garage), petrol station, general store, marina, boat hire and so on) were already in the game and now get everything below. New places were added after the homes are placed, so no existing home or business moved.

### 5.2 What a business earns

| # | Factor | Effect | Example |
| --- | --- | --- | --- |
| 5.2.1 | District | 0.8x (woods) to 1.25x (downtown) | A downtown bar earns more than a farm-town bar |
| 5.2.2 | Time of day | Each kind has a busy pattern; over a whole day it averages out | Night club: about 3x normal at 23:00, almost nothing at noon. Car wash: busy 9 to 5. Diner: meal times. |
| 5.2.3 | Weather (at the business itself) | Rain, storms and strong wind | Rain: boat rental about -55 %, car wash -65 %, taxi firm +30 %, cinema +15 % |
| 5.2.4 | Reputation | 0.75x to 1.25x | (Needs Discussion: scale, see 3.3) |
| 5.2.5 | Upgrades | +7 % to +12 % per level (5.3) | |
| 5.2.6 | Stock | 60 % for one game day after a lost raid; any job brings fresh stock | |
| 5.2.7 | Manager | Keeps 10 % of the takings | |

"Income per day" in the app is the average without the hour-of-day swing; "right now" includes it.

### 5.3 Upgrades and manager

| # | Line | Levels | Effect per level | Cost per level (share of the price) |
| --- | --- | --- | --- | --- |
| 5.3.1 | Staff | A second shift, A full team, A trained crew | +12 % takings | 8 %, 16 %, 28 % |
| 5.3.2 | Security | Locks and cameras, A night guard, Guards round the clock | -22 % raid chance, +15 % time to get there, guards stop more raids alone | 6 %, 13 %, 24 % |
| 5.3.3 | Equipment | Serviced kit, New machines, Top of the range | +10 % takings, +15 % safe size | 10 %, 20 %, 32 % |
| 5.3.4 | Decor | A lick of paint, A refit, Designer interior | +7 % takings (+11 % where customers sit: club, bar, diner ...) | 5 %, 12 %, 22 % |
| 5.3.5 | Advertising | Flyers, Radio spots, Billboards | +10 % takings, but +6 % raid chance | 4 %, 10 %, 18 % |
| 5.3.6 | Manager | Hire once | Empties the safe into your account every game hour, keeps 10 %, calls earlier in a raid, +10 % chance guards stop a raid alone | 12 % of the price (at least $2,500) |

The older "premises level" (three refits) is kept as well.

### 5.4 Raids

| # | Item | Detail |
| --- | --- | --- |
| 5.4.1 | How often | About 5 % (under $100,000) to 7.5 % (over) per business per game day, times the district's crime (0.6 to 1.4), security and advertising. Never closer than about 16 game hours apart. In the test run: 14 raids in 20 game days with all 30 businesses owned (about one every 17 minutes of play). (Needs Discussion: is this too often or too rare?) |
| 5.4.2 | Kinds | Vandals (small places, the old system: walk up and they run), a robber (drives off: stop the car, then walk up to it), a rival gang (2 to 4 armed men at the door who shoot back) |
| 5.4.3 | Warning | The phone rings (from the business, or its manager), a message with a waypoint, a red marker on the map, a countdown on screen |
| 5.4.4 | Time to get there | 60 to 300 s depending on distance, +15 % per security level, +15 % with a manager |
| 5.4.5 | Win | The gang is down, or the robber's car is stopped and you reach it. The insurer pays a quarter of a day's takings. |
| 5.4.6 | Lose | Too late, the gang holds out 2 minutes, the robber gets 650 m away or 150 s pass, or you press E. 60 % of the safe (at least half a day's takings) is lost and the stock is low for a game day. |
| 5.4.7 | When you cannot answer | During a mission, a race, with the police after you, or more than 3.5 km away, the raid is settled at once: the guards may stop it (12 % + 22 % per security level, +10 % with a manager, up to 85 %), otherwise it is lost. The phone tells you either way. |
| 5.4.8 | Police | The existing police react to gunfire as usual during a gang fight. (Needs Discussion: should police also arrive on their own at a raid?) |

### 5.5 Missions

| # | Kind of mission | Used by | What you do |
| --- | --- | --- | --- |
| 5.5.1 | Deliver supplies (existing) | Most kinds | Collect goods and bring them back |
| 5.5.2 | Promote (new) | Night club ("Promote the club", $600), bar, car wash, diner, taxi firm, food truck | Stop at three busy corners in time |
| 5.5.3 | Stolen car (new) | Body shop ("Find a stolen car", $1,500), car dealership ($3,000), scrapyard | The car is hidden in a circle on the map; find it, drive it back |
| 5.5.4 | Tour (new) | Airboat tours, Keys boat rental, marina | Visit points on the water by boat and come back |

Every job, done in time, raises takings by half for a game day and restocks the shelves. Second jobs also pay cash. Twelve kinds now have two jobs; all 42 jobs were checked to find their stops.

### 5.6 The phone app "Businesses"

| # | Screen | Shows |
| --- | --- | --- |
| 5.6.1 | Home | Total income a day, cash waiting, "Collect everything", every business with income a day and safe (raids and low stock flagged), "Buy a business", recent events |
| 5.6.2 | A business | Safe and its size, income a day and right now, why (district, weather, reputation, upgrades), a 7-day earnings bar chart, Collect, hire or let go a manager, the 5 upgrades (pick to buy), its jobs (pick to start), Show the way |
| 5.6.3 | For sale | Every unowned business, cheapest first, with expected income; buy from the phone |

The panel at each business's sign has the same upgrades, manager and second job. On the big map, owned businesses have their own legend entry, "Your businesses" (sky blue), and turn red during a raid.

### 5.7 Files

| # | File | Change |
| --- | --- | --- |
| 5.7.1 | `web/src/game/business/data.js` (new) | All tables: hour patterns, weather, districts, upgrades, manager, raids, new jobs |
| 5.7.2 | `web/src/game/business/index.js` (new) | The engine: income, hourly tick, chart, upgrades, manager, saving, storm hook |
| 5.7.3 | `web/src/game/business/raids.js` (new) | Raids: call, marker, fight, chase, outcomes |
| 5.7.4 | `web/src/game/business/phone.js` (new) | The phone app and chart |
| 5.7.5 | `web/src/game/property.js` | Commented hooks: income, chart, saving, map, panel; second jobs; new job modes (promote, stolen, tour) |
| 5.7.6 | `web/src/game/propsites.js` | The 5 new kinds and where they stand |
| 5.7.7 | `web/src/game/phone/icons.js` | One line: the app's name and icon colours |
| 5.7.8 | `web/test/business.mjs` (new), `web/test/property.mjs` (3 small updates) | Tests |
| 5.7.9 | `web/README.md` | A section "The business empire" |

## 6.0 How to play it

| # | Step |
| --- | --- |
| 6.1 | Find a yellow "Businesses for sale" icon on the map (M), walk to its board and press E, or buy from the phone: T, then Businesses, then "Buy a business". |
| 6.2 | Its safe fills over time. Collect at the board, or from the phone (one business or "Collect everything"). |
| 6.3 | Upgrade it in the phone app or at the board. Hire a manager so money arrives by itself. |
| 6.4 | Do its jobs (from the board or the app) for +50 % takings for a game day and cash. |
| 6.5 | When the phone rings about a raid, follow the red marker. Gang: shoot them. Robber: ram or shoot the car until it stops, then walk up to it. E gives up. |
| 6.6 | Buy Security if raids hurt; Advertising earns more but draws more raids. |

## 7.0 Pictures

All in `web/test/shots/r11-biz/` (1280x720 JPEG, taken by the test in software rendering, so the lighting is simpler than on a real graphics card).

| # | File | Shows |
| --- | --- | --- |
| 7.1 | `02-gang-raid.jpg` | A gang raid on the Neon Lagoon night club: the countdown and the raiders at the door |
| 7.2 | `03-robber-chase.jpg` | A robbery at Medley Body Shop: the robber's car driving off, "stop the car" |
| 7.3 | `04-phone-list.jpg` | The Businesses app: $153,677 a day over 30 businesses, Collect everything |
| 7.4 | `05-phone-business.jpg` | One business: the seven-day chart, Collect, manager, upgrades with prices |
| 7.5 | `07-panel.jpg` | The board's panel: upgrades, manager, the second job "Promote the club" |
| 7.6 | `06-map-businesses.jpg` | The pause map with the new legend entry "Your businesses" |
| 7.7 | `01-takings-day.jpg` | Street view during the earnings test |

## 8.0 Tests

| # | Test | Result | Notes |
| --- | --- | --- | --- |
| 8.1 | `business.mjs` (new) | Passed, 70 of 70 checks | Every kind bought; earnings over 3 game days; hour, weather, district, reputation; each upgrade's effect on income, safe and risk; manager paying in; gang raid won, robber chase won, raid missed, raid settled both ways, no raid during a mission, raids happen by themselves; every job finds its stops; promote and stolen-car missions played through; phone app numbers and chart; buying an upgrade from the phone; map legend; the board's panel; save and load in memory and after a page reload; old save without business data; cost |
| 8.2 | `property.mjs` | Passed | Updated: allows the 5 extra businesses and the fourth county (the Keys); turns off the time and weather swings so its exact sums still hold |
| 8.3 | `reload.mjs` | Passed (lite build, and the full build for boot) | |
| 8.4 | `phone.mjs` | Passed | It listed the phone's apps by hand; it now also accepts the new "Businesses" app (one-line change) |
| 8.5 | `stores.mjs` | Passed | |
| 8.6 | `missions.mjs` | Passed (6 of 6) | |
| 8.7 | `social.mjs` | Passed on the second run | The first run failed in the Feed replay part, which has nothing to do with businesses. It passed on the untouched base build and again on this build: an unreliable test, not a fault |
| 8.8 | `uicheck.mjs` | Passed | |
| 8.9 | `smoke.mjs` | Did not finish in time (25-minute limit) | Its failures before the cut-off are all about the automatic picture-quality tuner and mouse capture, which don't work on this container's software graphics. Nothing about businesses. (Needs Discussion: run it on a machine with a real graphics card) |
| 8.10 | Summary | 8 of 9 passed, plus the new test; smoke ran out of time | No regression from this work found |

## 9.0 Open questions

| # | Question | Why it matters |
| --- | --- | --- |
| 9.1 | Reputation scale and source (Needs Discussion) | Read from `game.reputation` on a 0 to 100 scale when `sbs-r11-events` adds it. If they use another scale, the multiplier needs one line changed. |
| 9.2 | Raid frequency (Needs Discussion) | With all 30 businesses owned, about one raid every 1.4 game days (one every 17 minutes of play); fewer with fewer businesses or more security. Tune `RAID.base`, `RAID.dear` and `RAID.gap` in `business/data.js`. |
| 9.3 | Should police come to raids on their own? (Needs Discussion) | Now police only react to the player's own crimes or gunfire as usual. |
| 9.4 | Storm damage hook (Needs Discussion) | `game.business.damageAt(x, z, radius, severity)` is ready for `sbs-r11-storm`. They need to call it; no call is made yet. |
| 9.5 | Raids on other characters' businesses (Needs Discussion) | Only the character being played gets raids, as before. |
| 9.6 | Balance of prices and incomes (Needs Discussion) | Cheapest business pays for itself in about 2 hours of play, the dearest in about 8 hours, before upgrades. Upgrades and managers have not been play-tested for balance by a person. |
