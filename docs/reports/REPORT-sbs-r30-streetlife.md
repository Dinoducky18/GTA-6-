# Round 30: Street life — report (branch `sbs-r30-streetlife`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 What was asked | Make every city (Miami, New York, Atlanta, Los Angeles, Las Vegas, Houston) feel busy and lived-in: everyday scenes on the streets, more people, parked cars and traffic, and small moving details |
| 1.2 What was built | 14 new kinds of street scene (added to the 12 the game already had), fuller kerbs, busier rush hours and pavements, blowing litter, lamp-post banners, manhole steam, pigeons and gulls by the scenes; cyclists in the road; traffic that slows and moves over past road works and emergency scenes; sounds for the scenes |
| 1.3 Safety | No child is ever placed in a scene; the police, ambulance, tow, road-works, building-site and bin-round scenes never draw children in as onlookers |
| 1.4 No "popping" | A scene now only starts where the player cannot see it, or more than 100 m away; it is only removed when out of sight (or very far). This applies to the older scenes too |
| 1.5 Speed, Light edition | The same as before within measuring noise, after the low-quality extras were trimmed (see 5.0; budget: about 10 %) |
| 1.6 Speed, Mini edition | No change (within measuring noise); Mini gets only scenes with no props, so not one extra draw call |
| 1.7 Required tests | boot, firstdrive, r25crash, weather pass; missions fails the same 2 of 6 checks it already fails on main (not caused by this work — see 9.0) |
| 1.8 Pictures | `web/test/shots/r30streetlife/`: each city by day and by night, before and after; a picture of each new scene |

## 2.0 Purpose

| # | Purpose |
| --- | --- |
| 2.1 | The owner asked: "Make the cities more jam-packed with detail." This session's part is street life and activity: the streets should look busy and lived-in, with things going on, not just people walking |
| 2.2 | Everything must reuse the game's existing people, vehicles and props, appear and disappear without being seen to pop in, and stay inside each edition's speed budget |

## 3.0 Scope

| # | In scope | Out of scope (other sessions) |
| --- | --- | --- |
| 3.1 | Scenes of everyday activity on the pavements and kerbs | Props, branded products and clutter (sbs-r30-details) |
| 3.2 | How many people, parked cars and traffic cars there are, by hour and district | Building fronts (sbs-r30-buildings) |
| 3.3 | Small moving life: birds by scenes, litter, banners, steam | Roads, trees and water (sbs-r30-nature) |
| 3.4 | Keeping children out of every scene | Children themselves (sbs-r29-children) |
| 3.5 | | Shops (sbs-r30-shopping), the renderer (sbs-r30-graphics) |

## 4.0 What is new on the streets

### 4.1 New scenes (file `web/src/game/streetlife30.js`)

| # | Scene | What you see | When | Where (most) |
| --- | --- | --- | --- | --- |
| 4.1.1 | Street vendor | Hot-dog cart, fruit stall, or newspaper kiosk (mornings); seller and customers who come and go; pigeons | 6:30–20:30 | Centre, old town, beach; New York most |
| 4.1.2 | Food truck | Truck at the kerb, lit serving hatch, menu board, a queue that moves up, people eating to the side; pigeons | Lunch and evening | Centre, beach, industrial; Los Angeles, Houston, New York most |
| 4.1.3 | Road works | Hole in the parking lane, mini digger, cones with a taper, barriers, workers with shovels, a flagger with a STOP/SLOW paddle, a tipper truck | 7–17 | Everywhere but the beach; New York, Houston most |
| 4.1.4 | Building site | Site hoarding with a gate along the back of the pavement, a cement mixer truck, foreman and builders | 7–17:30 | Centre, industrial; New York most |
| 4.1.5 | Delivery | Box truck or step van at the kerb, driver going to and fro with a hand truck, boxes, a shop worker signing | 6–15 | Centre, old town; New York most |
| 4.1.6 | Bin round | Refuse truck with its amber beacon flashing, crew tipping wheelie bins one by one, bags at the kerb; it moves on after about a minute | 5–11 | Residential, old town |
| 4.1.7 | Police traffic stop | Police car with flashing lights behind a pulled-over car, one officer at the kerb-side window, one by the police car, a few onlookers (adults only) | Any time | Everywhere, not often |
| 4.1.8 | Ambulance call | Ambulance with lights, an adult lying on the pavement, two kneeling paramedics, stretcher, medical bag, onlookers kept back (adults only) | Any time | Centre, rare |
| 4.1.9 | Tow truck | Tow truck behind a broken-down car, the driver and the owner talking | 6–23 | Everywhere, not often |
| 4.1.10 | Café tables | Tables with parasols (by day), bistro chairs, seated people chatting or on the phone, a waiter; pigeons | 7:30–22:30, dry weather | Old town, centre, beach |
| 4.1.11 | Farmers' market / street fair | Row of canopy stalls with produce, sellers, browsers who come and go; pigeons | 8–15, **two days in six per district** | Old town, centre |
| 4.1.12 | Club queue | Velvet rope, a bouncer in black, a glowing sign, a queue of people in night-out clothes (some dancing); the bouncer lets people in | 21:30–3 | Las Vegas and Miami most |
| 4.1.13 | Beach | Towels, umbrellas, cool box, people sunbathing or sitting on the sand beyond the promenade; gulls | 8:30–18:30, dry | Beach districts; Miami, Los Angeles most |
| 4.1.14 | Cyclists and skateboarders | Cyclists ride **in the road**, with the traffic, at the kerb edge (beside the parked cars); skateboarders on the pavement. They slow down for the player; a cyclist in sight at the end of the block waits there, as at the lights | 6–21 | Beach, residential; Los Angeles, Miami most |

The 12 scenes the game already had (buskers, film shoots, tourists' photos, protests, food-cart queues, weddings, bus stops, people hailing taxis, scaffolding, arguments, joggers, dog walkers) are unchanged, except that they too now never start in sight.

### 4.2 How scenes are placed

| # | Rule |
| --- | --- |
| 4.2.1 | About 1 in 5 pavements is a "site"; which ones is fixed, so the same corners are the lively ones each time you play |
| 4.2.2 | What a site shows depends on the kind of district, the city's own mix, the hour and the rain (see 4.1 and the test "mix" in 8.0) |
| 4.2.3 | Vehicles in scenes stand in the parking lane, never in a traffic lane; the parked cars that were in the way are put aside while the scene lasts and come back after |
| 4.2.4 | Scene vehicles are ordinary parked cars (same drawing, same levels of detail, solid); the player can take one, as with any parked car |
| 4.2.5 | People in scenes are ordinary townsfolk: they react to the player, run from gunfire, jump out of the way of cars; a scene whose main person has gone breaks up |
| 4.2.6 | How many scenes at once: very low 1, low 2, medium 3, high 4, ultra 5 (was 1 / 1 / 2 / 3 / 3). Mini: 1, and only scenes without props |

### 4.3 Busier streets

| # | Change | Not in Mini |
| --- | --- | --- |
| 4.3.1 | Parked cars: busy districts' kerbs about 38 % fuller (at most 82 % of spaces). Decided by the place itself, so nothing else in the street moves | Yes |
| 4.3.2 | Traffic: rush hours (7–9:30, 16:30–19) 38 % above normal (was 20 %; 28 % on low quality), and a 10 % lunchtime bump (not on low quality) | Yes |
| 4.3.3 | Pedestrians: 25 % more at lunch (11:30–14), 20 % after work (16:30–19:30), 12 % in the evening; a quarter of that on low quality | Yes |

### 4.4 Small life

| # | Detail | Notes |
| --- | --- | --- |
| 4.4.1 | Pigeons and gulls | The game's own birds (they scatter when startled), brought down by the food scenes and the beach scene and removed with them. The game already had pigeons on squares, gulls on shores, stray cats and dogs on leads |
| 4.4.2 | Blowing litter | Up to 14 sheets and wrappers that skip along the pavement in gusts, in the wind's direction; none in heavy rain; never appear in front of the player |
| 4.4.3 | Street banners | Pairs of banners on lamp posts in the busy districts, in each city's colours, swaying with the wind |
| 4.4.4 | Manhole steam | New York: steam from manholes in the street (beside the city's own steam stacks). Other cities: a little, only on cold or wet days |
| 4.4.5 | Flashing lights | Police and ambulance light bars flash red and blue; the bin truck and tow truck flash amber |

### 4.5 The traffic and the scenes

| # | What the cars do (near the player) | Speed past it |
| --- | --- | --- |
| 4.5.1 | Road works: slow down from 35 m before, move about 0.8 m over to the left of the lane (away from the works) | 6 m/s (22 km/h) |
| 4.5.2 | The flagger: slower still; while the paddle shows STOP, nearly a crawl | 2.2 m/s at STOP, 4.5 m/s at SLOW |
| 4.5.3 | A police traffic stop or an ambulance at the kerb: slow down and move over ("move over") | 5.5 m/s (20 km/h) |
| 4.5.4 | A tow truck at the kerb | 7 m/s |
| 4.5.5 | A bin lorry, delivery truck, building-site mixer or food truck at the kerb | 6–9 m/s, a little over |
| 4.5.6 | A cyclist in the road: move about a metre over to pass with room, slow to the cyclist's pace if it cannot | The cyclist's pace + 0.5 m/s |

Measured in the game (test 8.9): cars passing road works stayed within 0.5 m/s of the zone's speed and were on average 0.8 m over, away from the kerb.

### 4.6 Sounds

Short sounds made by the game's own audio system (tones, noise bursts and voice syllables), placed in the world through its existing pool of voices: distance, buildings in the way and the voice budget all apply. Nothing new is loaded.

| # | Scene | Sound |
| --- | --- | --- |
| 4.6.1 | Vendor, food cart | The seller calls out now and then |
| 4.6.2 | Food truck | The generator's hum |
| 4.6.3 | Road works | A jackhammer, four seconds on and four off; the digger's reversing beeps |
| 4.6.4 | Building site | Hammering |
| 4.6.5 | Bin round | Reversing beeps, the bin lift's whine, bins emptied |
| 4.6.6 | Market, café | Chatter; the odd call from a stall; cups |
| 4.6.7 | Club | The bass from inside, muffled through the wall (120 beats a minute) |
| 4.6.8 | Pigeons, gulls | Pigeons coo, gulls call |
| 4.6.9 | Mini | Mini's voice budget (10) is kept: a scene sound only while fewer than 8 voices are busy, one at a time. Mini's people-only scenes (joggers, dog walkers, arguments, taxi hailing) have no sounds of their own, so in practice Mini is unchanged |

## 5.0 Speed and memory (before → after)

Measured with `web/test/r30streetlife_perf.mjs`: the player on foot on a busy avenue at 13:00, the view turning slowly, 20 s measured after 30 s of warm-up. **This machine has no graphics card (it draws in software), so only the differences between before and after mean anything**, not the numbers themselves.

| # | Edition and quality | Game code per frame (median) | Drawing per frame (median) | Draw calls | Triangles | Memory (JS heap) | People / traffic / parked near |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 5.1 | Light, low (first version) | 3.1 → 3.4 ms | 3.6 → 3.8 ms | 66 → 67 | 228 k → 227 k | 1053 → 1116 MB | 40 → 45 / 26 → 29 / 25 → 31 |
| 5.1a | Light, low (final: with sounds and traffic zones, low-quality extras trimmed; two runs each) | 3.3 / 2.9 → 3.0 / 2.4 ms | 3.7 / 3.6 → 3.7 / 2.9 ms | 65 / 64 → 64 / 65 | 220 k / 221 k → 221 k / 223 k | 1049 / 1025 → 1100 / 1101 MB | 42 / 26 / 25 → 42 / 26 / 31 |
| 5.2 | Full game (test build), medium | 3.5 → 3.5 ms | 5.4 → 5.8 ms | 105 → 102 | 278 k → 286 k | 1122 → 1157 MB | 76 → 87 / 40 → 44 / 25 → 31 |
| 5.3 | Mini (two runs each) | 1.4 / 1.4 → 1.4 / 1.5 ms | 2.7 / 2.9 → 3.0 / 2.9 ms | 64 / 63 → 62 / 63 | 144 k / 143 k → 136 k / 143 k | 291 / 290 → 291 / 290 MB | 5 / 6 / 18 (unchanged) |

| # | Reading |
| --- | --- |
| 5.4 | Light: the first version measured 7 % slower in one pair of runs, but 15 % in a second pair once the sounds and traffic zones were added (about 11 % on average, just over the budget). On low quality the lunchtime traffic bump was then removed and the extra pedestrians cut to a quarter; the final build (5.1a) measures the same as before within the run-to-run noise. The fuller kerbs stay (parked cars far off are drawn as cheap stand-ins) |
| 5.5 | Mini: the same as before within the run-to-run noise (the two "before" runs differ from each other as much as before differs from after). A first version gave Mini a bus stop, a café and a food stand; it measured slightly slower, so Mini now only has joggers, dog walkers, arguments and taxi hailing, and makes no prop meshes at all |
| 5.6 | Each scene's props are instanced (one draw call per kind of prop, only while a scene with that prop is near). The new props use the game's existing furniture material, so no new shader is compiled |
| 5.7 | Memory: the "JS heap" figure moves by tens of MB between runs of the same build; the measured +35 to +63 MB in 5.1–5.2 is within that noise for most of it. The new prop shapes are small (a few thousand triangles in all) **(Needs Discussion: a longer memory soak test if the owner wants a firm figure)** |

## 6.0 Assumptions

| # | Assumption |
| --- | --- |
| 6.1 | Light runs at low quality on the owner's target machines; the 10 % budget was measured there |
| 6.2 | Mini's budget is "not one draw call more, not one millisecond more"; so Mini gets people-only scenes |
| 6.3 | The children's session may mark a child as `child`, `kid` or by an age under 16 (on the person or their look); all of these are kept out of scenes |
| 6.4 | Market days: a district holds its market two game days in six; the game day comes from the weather's calendar |
| 6.5 | Officers at a traffic stop stand at the kerb-side window (the driver's side is in traffic) |

## 7.0 Constraints

| # | Constraint | How it was met |
| --- | --- | --- |
| 7.1 | No new npm packages; original content only | None added; every shape is built from boxes and cylinders in code |
| 7.2 | Security unchanged (no unsafe-eval, page security policy untouched) | Not touched |
| 7.3 | Touch other sessions' files lightly | `lots.js` (parked cars: one block), `peds.js` and `traffic.js` (one function each), `game.js` (one line) |
| 7.4 | Light ≤ ~10 % slower; Mini no slower | 5.4, 5.5 |

## 8.0 Tests

| # | Test | Result |
| --- | --- | --- |
| 8.1 | `web/test/streetlife30.mjs` kinds: each of the 14 new scenes is made; people are there; nobody on the carriageway; everyone at least 0.3 m in from the kerb (riders and the beach aside); no prop in a traffic lane; vehicles in the parking lane; nobody inside a wall; no child; still there after 40 frames; after it goes, its vehicles go and the parked cars come back | All pass |
| 8.2 | `streetlife30.mjs` view: no scene starts in sight nearer than 100 m | Pass |
| 8.3 | `streetlife30.mjs` mix: a varied mix of scenes at 9, 13, 18 and 23 h (21–23 kinds by day); no road works or bin rounds at 23 h; no club queues at 13 h | Pass |
| 8.4 | `web/test/streetlife.mjs` kinds (the 12 older scenes) | All pass |
| 8.5 | boot, firstdrive, r25crash, weather | Pass |
| 8.6 | missions | 4 of 6: the "save" and "story" checks fail, **the same two fail on main without this work** (see 9.4) |
| 8.8 | `streetlife30.mjs` ride: cyclists ride in the road at its kerb edge, going the way of the traffic on that side | Pass |
| 8.9 | `streetlife30.mjs` traffic: cars passing road works no faster than the zone's speed (+1.5 m/s at most) and moved over away from the kerb. Police stop and ambulance: the zones are there; no traffic happened to pass them in the test's 900 frames, so they were not judged (the same code as the road works) | Pass (road works) |
| 8.10 | `streetlife30.mjs` sound: road works, club and market make their sounds near the listener (22, 31, 64 sounds in 400 frames) | Pass |
| 8.7 | A real fault found and fixed: the club scene asked for two body poses as arm movements, which stopped the animation; scenes now ignore any arm movement the game does not know |  |

## 9.0 Open questions

| # | Question |
| --- | --- |
| 9.1 | Sounds are added (4.6); a police radio at the traffic stop and an ambulance's idle are not **(Needs Discussion)** |
| 9.2 | Cyclists now ride in the road. The roads have no painted cycle lanes; if the roads session adds them, the cyclists should keep to them **(Needs Discussion)** |
| 9.3 | The traffic slows and moves over (4.5) only for the cars near the player (the detailed ones); far-off traffic, which is drawn simply, does not. The flagger does not stop traffic completely, since the lane beside the works stays open **(Needs Discussion)** |
| 9.4 | The missions test's "save" and "story" checks fail on main as well; owner of the missions code to look at it **(Needs Discussion)** |
| 9.5 | Should Mini get one cheap prop scene (a bus stop) once the Mini session has its steady 30 fps? **(Needs Discussion)** |

## 10.0 Pictures

All in `web/test/shots/r30streetlife/` (test build, software drawing, so the people are the simple figures).

| # | Pictures | Files |
| --- | --- | --- |
| 10.1 | Each city by day (13:00) and by night (22:00), before and after, from the same place | `<city>_<day|night>_<before|after>.jpg` |
| 10.2 | Each new scene | `kind_miami_<scene>.jpg` (the ride picture missed the cyclists, who had ridden out of the frame) |

### 10.3 What was in each city picture

| # | City | Time | People near (before → after) | Traffic cars | Parked cars within 120 m | Scenes going (before → after) |
| --- | --- | --- | --- | --- | --- | --- |
| 10.3.1 | Miami | 13:00 | 79 → 95 | 40 → 44 | 49 → 67 | queue,busk → foodtruck,busk |
| 10.3.2 | Miami | 22:00 | 62 → 72 | 40 → 40 | 49 → 67 | queue,busk → foodtruck,busk |
| 10.3.3 | New York | 13:00 | 80 → 96 | 40 → 44 | 52 → 74 | scaffold,protest → cafe,busstop,delivery |
| 10.3.4 | New York | 22:00 | 54 → 68 | 40 → 40 | 52 → 74 | scaffold,protest → cafe,busstop,delivery |
| 10.3.5 | Atlanta | 13:00 | 71 → 88 | 40 → 44 | 64 → 89 | cab → cafe |
| 10.3.6 | Atlanta | 22:00 | 52 → 57 | 40 → 40 | 64 → 89 | — → cafe |
| 10.3.7 | Los Angeles | 13:00 | 78 → 91 | 39 → 44 | 86 → 121 | argue,busk → photo |
| 10.3.8 | Los Angeles | 22:00 | 52 → 57 | 40 → 40 | 86 → 121 | argue,film → cab,cafe |
| 10.3.9 | Las Vegas | 13:00 | 70 → 88 | 40 → 44 | 30 → 40 | — → — |
| 10.3.10 | Las Vegas | 22:00 | 52 → 61 | 40 → 40 | 30 → 40 | — → — |
| 10.3.11 | Houston | 13:00 | 76 → 94 | 40 → 44 | 77 → 112 | dog,protest → ride,busstop,cafe |
| 10.3.12 | Houston | 22:00 | 52 → 57 | 40 → 40 | 77 → 112 | dog,protest → busstop |

At the Las Vegas spot (the longest avenue near the start) no scene started in either build during the 25 s run; the cause was not looked into. The busier pavement and kerbs still show. **(Needs Discussion: a picture on the Strip itself, and a check of why no scene started there)**


## 11.0 Files

| # | File | What |
| --- | --- | --- |
| 11.1 | `web/src/game/streetlife30.js` (new) | The 14 new scenes, their props, rules, city mixes; litter, banners, steam |
| 11.2 | `web/src/game/streetlife.js` | Hooks for the new scenes; never in sight; children kept out; Mini only cheap scenes; flashing lights, riders' bicycles and boards |
| 11.3 | `web/src/world/lots.js` | Fuller parking lanes |
| 11.4 | `web/src/ai/peds.js`, `web/src/ai/traffic.js` | Busier hours; the traffic slows and moves over for the scenes' zones |
| 11.5 | `web/src/game/game.js` | Street life on in Mini (people-only scenes) |
| 11.6 | `web/test/streetlife30.mjs`, `r30streetlife_perf.mjs`, `r30streetlife_shots.mjs` (new) | Tests, measurements, pictures |
