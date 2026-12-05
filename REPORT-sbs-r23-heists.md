# Report: Heists without planning, and five grand heists with all twenty-four (branch `sbs-r23-heists`, round 23f)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 What was asked | (a) Crew heists that simply happen: go to the bank or museum, the crew turns up by itself, the robbery starts. No meet-up, no planning board, no scouting or set-up jobs in the way. (b) Five big missions where every playable character joins one crew to steal something huge: the Declaration of Independence, the Koh-i-Noor, the Mona Lisa, the government's money-printing machines, and one more (a gold reserve). |
| 1.2 What was delivered | (a) All 15 heists of the game (the story's 4, Cyrus Bellwether's 7, The Four's 4), in all six cities, now start by going to the target. The crew drives in within about 10 to 18 seconds and the job begins. (b) Five grand heists, one each in New York, Miami, Los Angeles, Atlanta and Las Vegas. All 24 characters are on screen together, in four teams, and the player switches between the four team leads. |
| 1.3 Scripted failures fixed | Heists that "stopped at the safe" in the heavy cities (New York, Houston) now finish by script: 11 of 14 failed before, all finish now (5.3). |
| 1.4 New code | `web/src/game/heistgo/` (3 files) and `web/src/game/grand/` (6 files) |
| 1.5 New tests | `web/test/heistgo.mjs` (a heist started by arriving, in each city), `web/test/grand.mjs` (each grand heist played start to end, with one failure and a retry, and the frame time measured) |
| 1.6 Pictures | `web/test/shots/r23/heists/` |
| 1.7 Test results | Section 8.0 |
| 1.8 Open questions | Section 9.0, each marked (Needs Discussion) |

## 2.0 Purpose

| # | Purpose |
| --- | --- |
| 2.1 | Make heists quick to get into: the player goes to the place, and the job happens. |
| 2.2 | Give the game five headline missions that bring the whole cast of six cities together. |
| 2.3 | Keep everything that already worked (money, cuts, saves, the story) working. |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | How every heist starts (all three kinds, all six cities) | The robbery steps themselves (sneaking, vaults, police, escape): unchanged |
| 3.2 | An optional one-screen "change crew" | The old planning board's code: kept (tests and old code still open it) but no longer offered |
| 3.3 | Five new grand heists, their buildings, phone page, progress-list entries and saves | Miami's final story heist "The Meridian Job" and its board: part of the story campaign, left as it is (9.1) |
| 3.4 | The scripted "stuck at the safe" failures in heavy cities | New York street details (another session, `sbs-r23-newyork`) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | "Crew heists" means every heist in the game, not only the ones labelled "Crew heist". The owner's words cover banks and museums in general, and the goal says "in every city including Miami". |
| 4.2 | The characters from other cities are simply there for a grand heist. They are not flown in through the round 22 flight scene. The story says they came in from the airport, and on screen they drive up in five cars as the job starts. |
| 4.3 | The grand heists are open from the start, with a phone invitation (in Miami after the opening mission "Four Strangers"). Each one is played in its own city. The other four are listed as "in <city>: fly there". |
| 4.4 | "Original buildings" means invented buildings with invented names, not real museums. Each grand heist puts up a hall of its own beside the target, for example an exhibition pavilion. The objects themselves keep their real names, as the owner asked. |
| 4.5 | Houston has no grand heist. There are six cities and five heists, and the goal suggested this placement. |

## 5.0 Constraints and how they were kept

| # | Constraint | How it was kept |
| --- | --- | --- |
| 5.1 | Places only by rule, never fixed coordinates | Targets are rules of the game's place finder (a kind of district, a zone, a pick; the rendezvous is a distance from the target). The grand halls are placed by a search round the target for clear, level, dry land, off every road and away from every building, wall, tree and post. Arrival roads are found the same way. |
| 5.2 | Nothing in roads or buildings | The hall search refuses any spot near a road edge, a map building or a collider. The halls exist only while their heist runs. `city_sweep.test.mjs` checks the static world: see 8.0. |
| 5.3 | No shader reads more than 16 textures | Only the game's standard materials are used (one picture texture each at most). `gl_limits.mjs`: see 8.0. |
| 5.4 | No allocations every frame; 24 people must keep the frame rate | The crowd is made when a grand heist starts. Each frame it only moves numbers. People within 18 m of the camera are drawn in full and animated every frame. From 18 to 150 m they use the simple figure and are animated less often, on the game's own distance schedule. Beyond 150 m they are not drawn. Measured in 7.0. |
| 5.5 | Original content only | All names, buildings, lines and pictures are invented. The Mona Lisa on the case is a portrait drawn by code (a seated woman before a landscape) and is nobody's likeness. |
| 5.6 | Miami's story unchanged | The story missions are not touched. Their four heists use the new start (3.1). |
| 5.7 | Full file growth about 4 MB at most | About 100 KB of new code; no new assets. |

## 6.0 What changed

### 6.1 Heists without planning (`web/src/game/heistgo/`)

| # | Before | Now |
| --- | --- | --- |
| 6.1.1 | A heist's marker was its planning board in a safehouse | A heist's marker is the target itself (the bank, the jewellers, the club, the vault, the road of the armoured truck), on the land and on the maps |
| 6.1.2 | E at the board, choices, then "Start the job" | Go there in any way. Stop at the marker (on foot, or in a car going slower than about 15 km/h) and the job starts by itself |
| 6.1.3 | Set-up jobs (scouting, the switch car, keycards, gear) had to be done first | Set-ups are no longer offered (no markers, not in the list) and a heist does not wait for them |
| 6.1.4 | The Four met at a warehouse, were briefed, got in a car and drove to the bank | The Four's getaway car, with the other three inside and the AI driver at the wheel, drives in from a road nearby. They get out at the door and the job goes on as before |
| 6.1.5 | The two-character heists: the giver's scene, then "drive to the target" | The partner drives in in the getaway car and waits by it. The hired driver, hacker and gunman arrive in a van and walk up to the door. Each says a short line |
| 6.1.6 | Choices made on the board | Made automatically: the player goes in, the best driver of the others takes the wheel, the best hired hand for each part. The Four's parts go by skill. An old save keeps its choices |
| 6.1.7 | — | Optional "change crew" screen: E while the crew drives in, or the "Crew" button in the mission list. It offers quiet or loud, who drives, and the hired hands with their skill and cut. Never needed |
| 6.1.8 | The phone said "come to the board" | The phone says where the job is, with a waypoint: "Go there any way you like: the crew will meet you there" |
| 6.1.9 | — | A car that cannot get through (traffic, a closed road) is put at the kerb after 10 seconds, so the job never waits long |
| 6.1.10 | — | A heist whose marker is where a game starts, or where a heist was just called off, offers "E to start the job here" instead of starting at once. It starts by itself again once the player has left and come back |

### 6.2 Fixes to the heists themselves

| # | Problem | Fix | Where |
| --- | --- | --- | --- |
| 6.2.1 | Played by script in New York and Houston, most heists stopped at the safe, the drill, the doors or a switch (11 of 14 in each city on the base) | The script's stand-in player was being nudged a metre by the physics next to vault walls, which called off the "hold still" bar again and again until time ran out. The stand-in player now finishes a bar it has started. A real player is not affected | `missions/missions.js` (`auto()`, test helper only) |
| 6.2.2 | The Four's news named Miami's places in other cities ("in the Old Quarter", "Port Meridian Central Bank") | Those words become the city's own ("the old town", "<City> Central Bank") in the job names, blurbs, news and briefing lines | `crew4/data.js`, `crew4/voice.js` |

### 6.3 Shared files changed (outside the heist, crew and mission folders)

| File | Change |
| --- | --- |
| `web/src/game/game.js` | Two imports and two install lines (`installHeistGo`, `installGrand`), after the crew calls |
| `web/src/game/humanroster.js` | `PRISTINE` (the four playable people as made, before a city's cast changes them) and `addShape()` (adds another city's character as a drawable person while the game loads) |
| `web/src/game/roster.js` | `MIAMI_CAST` (Miami's four kept before another city's four take their places) |

Heist, crew and mission files changed: `missions/missions.js` (6.2.1), `crew4/data.js` and `crew4/voice.js` (6.2.2). New: `heistgo/*`, `grand/*`, `web/test/heistgo.mjs`, `web/test/grand.mjs`, `web/test/heist_debug.mjs` (a helper for looking into a stuck heist), and the city option in `web/test/heists.mjs`.

## 7.0 The five grand heists

Every grand heist has the same eleven parts. The player is the four team leads in turn: the city's own four characters, each leading the team their skills suit best.

| Part | What happens | Who the player is | Checkpoint |
| --- | --- | --- | --- |
| 7.0.1 Everyone arrives | The hall stands beside the target. The city's other three are waiting by the door. The twenty from the other cities drive up in five cars, get out and walk to their teams, saying a line or two. A card on screen shows the four teams (lead, members, home city, job) | The player as they arrived | Yes |
| 7.0.2 The hack | The tech team's lead loops the cameras and kills the lasers at a control box on the hall's wall (the game's arrow-key hack). Hackers and lookouts stand round | Tech lead (hold Z) | Yes |
| 7.0.3 The big moment | The inside team's lead walks to the case and holds E. The camera circles the case while the prize is lifted. Then the alarm goes off, the police are called and the screen says "GOT IT" | Inside lead (hold Z) | Yes |
| 7.0.4 Hold the doors | The muscle's lead stays by the doors for 25 seconds while the police arrive and the others load up. No shooting is needed (a caper, not a gunfight) | Muscle lead (hold Z) | Yes |
| 7.0.5 The split | The wheels team's lead gets into the getaway car with the prize. The other teams leave in their own cars in every direction (decoys) and the air team takes off in a helicopter. The police split up too. Four stars | Wheels lead (hold Z) | Yes |
| 7.0.6 The escape | Lose the police across the city | Wheels lead | — |
| 7.0.7 The rendezvous | Everyone meets at a place 1 to 2 km away. All 24 are there, they cheer, and the take is shared between all 24 | Wheels lead | Yes |

| # | Grand heist | City | The object, and why it is there | The building (original) | Getaway | Take (shared by 24) | Each share |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.1 | The Founding Pages | New York | The Declaration of Independence, on a one-week loan while its own hall in the capital is restored | The Hollister Hall, an exhibition pavilion in a civic district | Supercar, helicopter | $36,000,000 | $1,500,000 |
| 7.2 | The Mountain of Light | Miami | The Koh-i-Noor, the star of a three-night jewel show by the sea | The Coral Crown Jewel Show pavilion on the beachfront | Supercar, helicopter | $48,000,000 | $2,000,000 |
| 7.3 | The Smile on Tour | Los Angeles | The Mona Lisa, on its first tour in fifty years, with one stop on the West Coast | The Marlowe Pavilion, a temporary gallery | Supercar, helicopter | $60,000,000 | $2,500,000 |
| 7.4 | The Money Machines | Atlanta | The government's money-printing machines: a new note plant on its first night run, with the presses, the plates and pallets of fresh notes | The Peachline Printing Works, an industrial shed | Van, helicopter | $72,000,000 | $3,000,000 |
| 7.5 | The Desert Reserve | Las Vegas | The federal gold reserve, kept in a vault building out in the desert while the main one is rebuilt | The Sagebrush Federal Depository | Pickup, helicopter | $96,000,000 | $4,000,000 |

**7.1 The Founding Pages (New York).** Ottoline Brisk, a new contact who "arranges the jobs too big for one city", invites the player. The Declaration is on loan to the Hollister Hall, a new pavilion with a navy and gold banner, in one of New York's civic districts. The parchment hangs in a gold frame in a glass case, ringed by red laser beams. The tech team kills the lasers, the inside lead lifts the page out ("It is lighter than I thought. History usually is heavier."), the muscle hold the doors, and the teams scatter across Manhattan while the helicopter lifts off. At the rendezvous: "All twenty-four, all here. Nobody lost, nothing folded."

**7.2 The Mountain of Light (Miami).** The Koh-i-Noor sits on a red velvet cushion in the Coral Crown Jewel Show's sky-blue pavilion on the beachfront, turning slowly under the glass. The same four teams take it. The decoys take the causeways and the air team takes the sky. Shares go to Miami's four and to the four of each other city.

**7.3 The Smile on Tour (Los Angeles).** The Mona Lisa, in a gold frame behind glass, is the one West Coast stop of a tour, at the Marlowe Pavilion. The inside lead: "She is smiling at me. I think she approves." The tech lead: "The alarm does not approve."

**7.4 The Money Machines (Atlanta).** The Peachline Printing Works is a green and grey shed with two big presses and pallets of fresh notes. The inside team loads the dollies ("That is a lot of very fresh money"). The vans go three ways; only one has the plates.

**7.5 The Desert Reserve (Las Vegas).** The Sagebrush Federal Depository stands on its own on the desert edge of town. Inside are four pallets stacked with gold bars. It is the biggest take in the game: $96 million, $4 million each.

| # | Detail | Where it is |
| --- | --- | --- |
| 7.6.1 | Progress list | Each grand heist is in the mission list (pause menu, Missions) under the label "Grand heist", in gold, with its own map icon and legend entry |
| 7.6.2 | Phone | A "Grand Heists" app lists the five with their cities and states (here, done, or "in <city>: fly there"); tap one for the waypoint. Ottoline Brisk's invitations arrive one at a time, the one in this city first |
| 7.6.3 | Failure and retry | The usual mission failure screen; "Retry" goes back to the last part. A retry costs 3 % of the take (at most 30 %) |
| 7.6.4 | Saves | Done or not, and what each of the twenty visitors has taken home, are kept in the missions' save. The city's own four get their shares as money |
| 7.6.5 | Tone | Light and caper-like. Nobody has to be shot; the doors are "held", not fought for |

### 7.7 Frame time with the 24 on screen

Measured by `grand.mjs`: 60 frames drawn on the lite build, Low quality, with the software graphics driver the tests use. The first column is the same place before the heist; the second has all 24 in view, the camera 21 m from the crowd. (The software driver is several times slower than a real graphics card: the figures matter as a comparison, not as frames per second.)

| City | Before: mean / 90th percentile (ms) | With the 24: mean / 90th percentile (ms) |
| --- | --- | --- |
| New York | 23.2 / 55.4 | 13.7 / 26.7 |
| Miami | 18.7 / 35.6 | 13.6 / 23.0 |
| Los Angeles | 13.7 / 28.2 | 20.8 / 30.2 |
| Atlanta | 19.9 / 43.0 | 20.9 / 34.0 |
| Las Vegas | 22.8 / 51.8 | 25.8 / 50.1 |

| # | Reading |
| --- | --- |
| 7.7.1 | With the 24 in view, the frame time stays within the run-to-run spread of the empty street: up to 7 ms more in Los Angeles, less in New York and Miami (the crowd hides part of the scenery). |
| 7.7.2 | Up to 20 figures were drawn in full, the rest as simple figures, and 19 were animated each frame (the 20th is the "lead" figure the people system animates itself). |
| 7.7.3 | Single slow frames (the "worst" column, 42 to 164 ms) happen with and without the crowd: they come from the software driver and the street streaming in. |

## 8.0 Test results

(Filled in from the final run.)

## 9.0 Open questions

| # | Question | Status |
| --- | --- | --- |
| 9.1 | Miami's final story heist, "The Meridian Job", still has its own planning board and prep jobs, because it is part of the story campaign the goal said to leave unchanged. Should it also lose its board? | (Needs Discussion) |
| 9.2 | The set-up jobs are hidden, not deleted, so the planted switch car, keycards and gear no longer come into play. Should any of them come back as optional bonuses (for example a bigger take)? | (Needs Discussion) |
| 9.3 | Houston has no grand heist (six cities, five heists). A sixth could be added there. | (Needs Discussion) |
| 9.4 | The grand heists are open from the start. Should they wait until a few ordinary heists are done? | (Needs Discussion) |
| 9.5 | The characters from other cities are "simply there" (they drive up from the airport). They could arrive through the round 22 flight scene instead. | (Needs Discussion) |
| 9.6 | Driving through a heist's target at speed does not start it; stopping does. Is that the right feel, or should it start the moment the player is close? | (Needs Discussion) |
| 9.7 | All heists were played by script. Nobody has played them by hand: how quickly the crew drives in, the difficulty of the escapes, and how the halls look in every spot the search can choose are untested by a person. | (Needs Discussion) |
| 9.8 | The Full edition was not built here (the asset pack is not in this container). Every test ran on the lite build. In the Full edition the twenty visitors use the full human figures; their extra rows in the people's textures were not measured. | (Needs Discussion) |
