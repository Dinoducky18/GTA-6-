# Report: the Florida Keys (`sbs-r7-keys`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| What was built | A chain of low islands south of the map (a fourth county, Monroe County) over turquoise shallows, joined by two-lane bridges on piers that carry US-1, the Overseas Highway, from the south of Cedar Fork County to Key West |
| Islands, in order | Key Largo, Islamorada, Marathon, the Seven Mile Bridge (with the old broken bridge beside it), Big Pine Key, Key West |
| Scale chosen | About one tenth of real life: US-1 is 15.6 km here (5.8 km of it on bridges); with the islands' own streets the Keys have 34.7 km of road |
| Things to do | 4 races, jet ski and speedboat rental, a deep-sea fishing charter, a seaplane hop and a seaplane race, a smugglers' night run, a reef trip, two viewpoints, plus 40 of the map's everyday places to do things, 15 hidden packages and 4 postcards on the islands |
| Old saves and old places | Old saves load (reload test passes). Every place to do things, stunt ramp, postcard and hidden package the map had before keeps its number and its position exactly (checked one by one: 415 places, 39 ramps, 134 postcards, 138 packages) |
| Frame cost | Every view stays within its budget at every quality level. On a bridge the cost is well under a city street's (Low: 47 draw calls on the Seven Mile Bridge against 119 on a Downtown street) |
| Tests | All required tests pass on the final code (table in 4.0); two existing tests needed small fixes for the larger map (`activitymap.mjs`, the crimes test's car pick) |

## 2.0 What was added, and how to find it

### 2.1 The islands and the road

| Place | How to get there | What is there |
| --- | --- | --- |
| US-1 from the mainland | Drive south on Route 27 through Cedar Fork County to the coast | The Jewfish Creek Bridge onto Key Largo |
| Key Largo | First island, running south | Motels, bait and tackle and dive shops, petrol stations, houses on stilts, mangroves on the bay side, beaches on the ocean side; the state park on the ocean side; the coral reef 600 to 900 m offshore |
| Islamorada | After the Snake Creek Bridge | Sport fishing piers (the fishing charter), tiki bars on stilts over the water, stilt houses out in the shallow flats, marinas; here US-1 turns west |
| Marathon | After the Long Key Bridge | Marinas, motels, the seaplane base, a hospital and a police station |
| Seven Mile Bridge | West of Marathon | 3.3 km of bridge with a 9.5 m hump over the navigation channel; the old bridge 78 m to the north, two spans missing in the middle; Pigeon Key under the old bridge |
| Big Pine Key | West end of the Seven Mile Bridge | The widest key, pine woods, the deer refuge's ranger post |
| Key West | The end of US-1 | Old town grid with Duval Street (bars with neon names, shops, balconies over the pavement) and Whitehead Street (the lighthouse); wooden "conch" houses with porches, white picket fences and tin roofs; the harbour with marinas and the sunset pier; the southernmost-point marker (a painted buoy on the sea wall); Key West International airport for small planes |
| The water | Everywhere round the chain | White sand flats 1.5 to 3 m deep (pale turquoise), sandbars, sea grass on the bay side, darker deep channels under every bridge, reef patches on the ocean side, deep blue water beyond; boats moored at docks and at anchor |

### 2.2 Things to do (markers on the map; E starts them)

| Activity | Where | How it works |
| --- | --- | --- |
| Overseas Highway Time Trial | North end of Key Largo, in a car | 14.0 km of US-1 to Key West over every bridge, 32 gates, gold time 9 min 22 s |
| Seven Mile Bridge Sprint | West end of Marathon, in a car | 3.7 km over the bridge and its hump, gold time 2 min 21 s |
| Island Hop Jet-Ski Race | Marathon's bay, on a jet ski or boat | 16 gates beside the Seven Mile Bridge out to Pigeon Key and back |
| Reef Run | Key Largo's ocean side, in a boat | A speedboat race inside the reef |
| Jet ski and speedboat rental | Marinas on Key Largo, Islamorada, Marathon and Key West (on foot) | E once: jet ski, $40. E twice quickly: speedboat, $90. The craft is waiting off the dock with you on it |
| Deep-sea fishing charter | Islamorada's fishing piers (on foot) | $200. Take the boat past the reef to deep water, stop, wait for a bite, then press E when the line tension is in the green. Mahi-mahi ($180) kept; tarpon ($350) and blue marlin ($900) tagged and released |
| Seaplane hop | Marathon seaplane base (on foot) | $150. A light aircraft on floats takes off from the water; fly to Key West harbour and land on the water: +$400 |
| Seaplane Race | Same marker, E twice quickly | Gates in the air along the chain, finish on the water at Key West |
| Night run (smuggling) | Key West harbour, after 8 pm (on foot) | Collect two bales floating off the reef by boat, bring them to a mangrove cove on Big Pine Key. Police wanted level 2 from the first bale. $2,500 |
| Reef trip | State park beach on Key Largo (on foot) | Swim or take a boat to three buoys on the reef; at each the view looks straight down through the clear water at the coral. $300 |
| Sunset at the pier | Key West sunset pier (on foot) | Time runs on to sunset with the view west over the water. $100 the first time |
| Lighthouse climb | Key West lighthouse (on foot) | $5. A slow turn of the view from the lighthouse gallery over the old town |
| Hidden packages, postcards, everyday activities | All islands | Dealt by the map's existing system: 15 packages, 4 postcards, 40 places (bars, time trials, bounties, tow jobs, fire calls, deliveries, roadside encounters, fishing spots, a boat race) |

### 2.3 Police, ambulances, traffic, people, GPS

| Item | Status |
| --- | --- |
| GPS | Routes from the mainland to Key West over the bridges: 15.4 km by road (test) |
| Traffic | Runs on US-1 and the island streets (45 % of city density); 14 cars within 400 m in Key West in the test |
| People | Walk the islands (40 % of city density); 18 within 300 m in Key West in the test |
| Police | Patrol cars come in Key West when wanted (test) |
| Ambulances | The map's ambulance job places and the phone's ambulance call work anywhere on the road network, so also in the Keys; the Keys' share of places includes an ambulance-type deck. An ambulance driving to a scene in the Keys was not watched in a test (Needs Discussion) |

## 3.0 Pictures (described; files in `web/test/shots/keys_<quality>_*.jpg`)

| Picture | What it shows | Verdict |
| --- | --- | --- |
| `sevenmile_deck` (Low, High) | On the Seven Mile Bridge's deck looking west: two-lane asphalt with yellow centre lines and concrete parapets, turquoise water both sides, the old bridge's piers and broken deck alongside on the right | Good |
| `sevenmile_air` | From 140 m: the long bridge crossing pale turquoise flats, the darker band of a deep channel crossing under it, the old bridge beside it with its gap, the sun's glitter on the water | Good |
| `sevenmile_water` | From a boat at water level: the bridge deck on paired piers stretching across the horizon | Good |
| `stilts_key` | Over Islamorada's bay flats: bright turquoise shallows, the island's palm line and stilt houses and boats out in the water | Good; the stilt houses are small at this distance |
| `keywest_air` | Key West from 260 m: the grid of streets, houses among many trees, beaches on the ocean side | Acceptable; trees dominate the picture, and the haze is strong at this height |
| `duval_night` | On Duval Street: two-storey buildings with balconies on white posts over the pavement, shop awnings, people on benches | The street looks right; see 5.0 for the night lighting |
| `reef` | Over the reef from 6 m: patches of darker reef showing through clear turquoise water | Acceptable: the patches show but read as darker shapes, not as colourful coral |
| `lighthouse_view` | From the lighthouse gallery: the old town's houses, palms and streets, the sea beyond | Good |
| `keylargo_street` | On US-1 in Key Largo: roadside shops, a motel, parked cars, lamps | Good |

## 4.0 Tests (exit codes on the final code)

All browser tests ran on the lite build with software rendering, one browser at a time.

| Test | Exit code | Notes |
| --- | --- | --- |
| `keys.mjs --quality low` (new) | 0 | Every bridge crossed on the deck (lowest 4.4 m over the sea, never below 4 m), Key West reached through all four keys, the GPS distance 15.4 km by road, traffic (14 cars), people (18) and police in Key West, a car driven over the Seven Mile Bridge's hump by its own physics, a jet ski rented ($40) and ridden, every Keys marker present, the Seven Mile Sprint and the sunset viewpoint start |
| `keys.mjs --quality high --only views` | 0 | Pictures at High |
| `districts.mjs` (node) | 0 | |
| `counties.mjs --quality low` (lite build) | 0 | |
| `activitymap.mjs --strict 1` | 0 | The test assumed three counties and the old map edge; it now counts the Keys as a fourth county (17.4 places a km² of land, no empty square) |
| `budget.mjs` | 0 | Every view within budget |
| `budget.mjs --views bridge,bridgehigh` (new views) | 0 | |
| `weather.mjs` | 0 | |
| `reload.mjs` | 0 | Old saves load |
| `uicheck.mjs` | 0 | |
| `wave3.mjs` | 0 | |
| `missions.mjs` | 0 | |
| `floorgame.mjs` | 0 | |
| `bprograms.mjs low` | 0 | No shader compiled during play |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | 0 | Failed at first on the car break-in step: the test picked the nearest parked car, which was a taxi standing at a job base (the jobs system draws those as parked cars; they cannot be broken into). The test now skips job-base cars (one condition in `web/test/lib/crime_checks_b.mjs`); then it passes. The unchanged main build passed that step because its random earlier steps left the player elsewhere |
| `straight.test.mjs` (node) | 0 | |
| `floor30.test.mjs` (node) | 0 | |

## 5.0 Frame cost before and after (lite build, software rendering, 480 x 270)

| View | Quality | Before (draws / triangles) | After | Change |
| --- | --- | --- | --- | --- |
| Downtown street | Low | 112 / 276k | 119 / 283k | +7 draws |
| Downtown street | High | 147 / 401k | 155 / 408k | +8 draws |
| Downtown, 40 m up | Low | 67 / 251k | 67 / 257k | none |
| Chase camera | Low | 122 / 292k | 126 / 299k | +4 draws |
| Seven Mile Bridge deck (new) | Low / High | — | 47 / 158k, 59 / 184k | well under the street's |
| 40 m over the bridge (new) | Low / High | — | 34 / 152k, 41 / 169k | |

Where the few extra draws on the Downtown street come from: a second "before" run of the same view gave 108 draws instead of 112, so about half of the difference is the normal spread between runs; the rest is one more piece of sea-floor terrain south of the old island (the map did not reach there before) and two more instanced pieces. Every view is within its budget at every quality level.

| Start-up | Before | After |
| --- | --- | --- |
| Shaping the land (node, same machine) | about 1.8 s | about 2.2 s (+0.4 s: the map is 36 % taller) |
| JS memory after start (Low) | 307 MB | 347 MB (+40 MB: the taller height map and the maps painted over it) |
| Time to the title screen (browser, build machine, Low) | 17.7 s | 21.0 to 21.7 s (+3 to 4 s) (Needs Discussion: on the owner's slower laptop this will be longer; the deep sea floor is now painted without noise to win some back) |

How the cost is kept flat: the bridges are built once (a handful of merged meshes, cut out beyond the far-cull distance like the landmarks; one far mesh of the decks only, left out entirely when the camera is far from every bridge); everything on the islands is made with the existing instanced pieces and streams with the chunks; rental boats and aircraft are made only when used and removed when left far away; no new materials are compiled during play (the seaplane's floats use the bridges' material, compiled at start).

## 6.0 What could not be verified, and open points

| # | Item | Status |
| --- | --- | --- |
| 6.1 | The owner's laptop (Intel HD 620) | Not available; costs are counted draw calls and triangles in software rendering, which do not depend on the machine |
| 6.2 | Snorkelling under water | The swim system has no underwater view, so the reef trip looks down at the reef from just above the surface (Needs Discussion) |
| 6.3 | Seaplane, fishing charter, night run, reef trip, races played to the end | Each was started in the test or by hand in code; a full flight, a fish fight and a complete night run were not played through by a test (Needs Discussion) |
| 6.4 | Night pictures | Duval Street at night shows the lamps lit under a starry sky; the bars' neon names are small at that distance. In the first test runs night pictures came out as day because the sky's light table is only redrawn when the sun moves; the test now nudges the clock after drawing is switched on (a test fix, not a game change) |
| 6.5 | Connection to the Everglades work | US-1 starts where Route 27 meets Cedar Fork's south coast. The Everglades session works on the same coast at the same time; if it moves Route 27 or leaves a US-1 stub elsewhere, the join must be checked when the two are merged (Needs Discussion) |
| 6.6 | Merging with other sessions | The Keys' districts are numbered after all others at load time and their roads after all old roads, so other pieces adding districts do not clash; `plan.js`, `lots.js`, `actsites.js` and `activities.js` have small hooks that may need a hand merge |
| 6.7 | Coral colours | The reef shows as darker patches through the water; with the cheap water used at Low it cannot show bright coral colours |
| 6.8 | Real stilt-house and conch-house models | Built from the game's existing boxes, roofs and posts; the "better 3D models" session may replace them |
| 6.9 | Ambulance in the Keys | Not observed directly in a test (see 2.3) |
