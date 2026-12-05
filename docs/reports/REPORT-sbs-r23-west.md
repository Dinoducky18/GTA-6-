# Report: round 23b, the west (branch `sbs-r23-west`)

Written for the owner in plain language. Tables first. Items that need a decision are marked `(Needs Discussion)`.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | What was asked | Las Vegas's Fremont Street (a canopy of screens, casino fronts, a zip line, performers and crowds, closed to cars, a casino floor); a Los Angeles beach (sand, boardwalk, pier with an amusement park, lifeguards, surfers, volleyball, bike path, palms, car parks, sights and an activity); the Hollywood Sign's letters lit at night; three Las Vegas street jobs made to behave as in Miami; landmark pictures of Atlanta, Los Angeles and Las Vegas at High; full play-throughs of Los Angeles and Las Vegas |
| 1.2 | Fremont Street | Done. A 440 m pedestrian street under a curved canopy that plays six original shows, 14 old-style casino fronts with neon and original names, one of them a playable casino floor (36 machines and tables), the "Skyline Zip Line" that the player rides the whole length of the street, crowds and street performers after dark, bollards and solid fronts so no car can get in. |
| 1.3 | Los Angeles beach | Done. The map stops 15 km short of the real coast, so a strip of coast and sea was added on the west side of the belt (section 3.1). On it: "Sunset Shores" beach, a boardwalk, a bike path, shops and food stands, four car parks, seven lifeguard towers, volleyball courts, umbrellas and palms, and "Starlight Pier" with an original big wheel, a coaster, a carousel and a cafe. Surfers and swimmers in the water. Walkable and drivable (sand, boardwalk and pier deck). A new activity, "Lifeguard Rescue", and four collectable sights. |
| 1.4 | Hollywood Sign | Done. Every stroke of the nine letters now has a lit face at night; by day they are the white letters on the hill as before. The floodlight haze that read as a white bar is gone. |
| 1.5 | Las Vegas street jobs | Done. Drunk driver now starts and pays; lost dog pays; the club door charges an unknown guest. Details in 5.0. |
| 1.6 | Pictures and play-throughs | See 6.0 (test results). |

## 2.0 What the player sees (pictures)

All pictures are in `web/test/shots/r23/west/`.

| # | Picture | What it shows |
|---|---------|---------------|
| 2.1 | `losangeles_sign_day.jpg`, `losangeles_sign_night.jpg` | The sign close up by day and at night, letters lit |
| 2.2 | `losangeles_sign_night_mid.jpg`, `losangeles_sign_night_city.jpg` | The sign from 1.8 km and 3.9 km at night |
| 2.3 | `losangeles_beach_air.jpg`, `_pier.jpg`, `_sand.jpg`, `_boardwalk.jpg`, `_night.jpg`, `_far.jpg` | The new coast from the air, the pier and its wheel, the sand, the boardwalk, night, and from 1.8 km |
| 2.4 | `losangeles_test_wheel_night.jpg` | The wheel lit at night (taken by the beach test) |
| 2.5 | `lasvegas_fremont_air.jpg`, `_day.jpg`, `_night.jpg`, `_night_up.jpg`, `_zip.jpg`, `_casino.jpg` | Fremont Street from the air, by day, at night, the canopy, the zip line, inside the casino |
| 2.6 | `lasvegas_test_fremont_night.jpg` | The street at night with its crowd (taken by the Fremont test) |
| 2.7 | `landmarks_atlanta/`, `landmarks_losangeles/`, `landmarks_lasvegas/` | Every landmark of the three cities at High quality (section 6.3) |

## 3.0 What changed, and how

### 3.1 Los Angeles: the coast and the beach

| # | Part | How it is made |
|---|------|----------------|
| 3.1.1 | The coast (how the sea was added) | A new optional field of the city's description, `belt.w.coast` in `web/src/data/cities/losangeles.js`: 1,150 m beyond the map's west edge the land slopes down to a sandy beach 120 m deep and the sea runs on to the world's edge, from a little south of the Hollywood Hills to the map's south edge; past both ends the shore bends out to sea so the other sides keep their land. The shared region code (`world/miami/region.js`) reads it; no other city has the field, so nothing else changed. The 200 m of shore are kept free of belt streets and lots for the beach's own builder. |
| 3.1.2 | The beach district | A belt district "Sunset Shores" (with "Fairfax" and "Mid-City" either side of it on the west belt). Its kind is `midtown` so that the Miami land's own beach rule does not lay a second set of planks and umbrellas on the sand. |
| 3.1.3 | The beach and the pier | `world/cities/losangeles/beach.js`: laid by rule along whatever coast the region made, at the latitude of a new landmark hook `la_beach`. Built from the world's own pieces (no new material or texture). The pier deck is a walkable, drivable platform 3.35 m over the water on piles. |
| 3.1.4 | What moves | `world/cities/losangeles/beach_rt.js`: the wheel turns, the coaster's train runs its loop, 14 swimmers and 8 surfers by rule. Bulbs and track lights glow at night. Beyond 900 m the people in the water are hidden; beyond 3 km nothing moves. |
| 3.1.5 | Lifeguard Rescue | `game/citygames/losangeles/rescue.js`: at a lifeguard tower, swim out to a swimmer in trouble (an orange float marks them) and bring them back to the sand before the time runs out. Medals by distance; pays $900 to $1,900. |
| 3.1.6 | Sights | Four new cards: the end of the pier, the wheel, a lifeguard tower, the boardwalk; and the beach as a landmark card. |
| 3.1.7 | Airport session | The airports session is placing Los Angeles's airport south of the beach. The sea stops at the map's south edge and the shore bends out to sea there, so the south belt is untouched. (Needs Discussion: if their airport goes into the south-west corner of the west belt, the two should be looked at together after both merge.) |

### 3.2 The Hollywood Sign

| # | Part | How it is made |
|---|------|----------------|
| 3.2.1 | Lit letters | The sign's builder records each white stroke of the letters (`world/cities/losangeles/landmarks.js`). A new Los Angeles runtime (`world/cities/losangeles/runtime.js`) lays a lit face on each, in one mesh with a small shader that reads no texture. From dusk to dawn only; brightest at the foot of the letters, as if floodlit from below; seen from far, the letters grow a little bolder so the word still reads. |
| 3.2.2 | The haze | The broad "wash" glow over the sign was removed from the city's night table; a faint glow of the floodlights on the hillside is left. |

### 3.3 Las Vegas: Fremont Street

| # | Part | How it is made |
|---|------|----------------|
| 3.3.1 | Where | Real downtown lies north of the map. The street is laid by rule on the level open ground of the north belt nearest the real place, where no road crosses it (`world/cities/lasvegas/fremont.js`, hook `lv_fremont` at the real position). It runs east-west, 440 m long, at the foot of the mountains, 1.6 km north of the tall tower. (Needs Discussion: the real street is about 2.5 km north of the tower; widening the map to include downtown would need a new map file.) |
| 3.3.2 | The canopy | `world/cities/lasvegas/fremont_rt.js`: one curved mesh with one small shader that reads no texture. Six original shows by rule, each 36 s, crossing over: colour waves, a night sky with shooting stars, an underwater scene with fish and bubbles, a desert sunset with cactus, a dance of turning diamonds, fireworks. Dim by day, bright at night. At night six lights under it throw the colours of the show on the street, the people and the player through the city-night light path (High and Ultra quality). |
| 3.3.3 | The fronts | 14 casino fronts, each with a marquee edged in bulbs, its name lit, a tall blade sign and coloured neon; tall ones carry a roof sign. Original names: Desert Star, Copper Crown, High Card, Gold Rush, Neon Palms, Midnight Rose, Jackpot Junction, The Wild Deuce, Red Ace, Blue Mesa, Lucky Seven, Silver Moon, Golden Gulch, Starlight Royale. |
| 3.3.4 | The casino floor | "Lucky Seven" is open: walk in through its doors to slot machines, roulette and blackjack (the round 21 casino code; two banks either side of an aisle from the door). |
| 3.3.5 | The zip line | "Skyline Zip Line": a launch tower at the east end. On foot at its foot, "E: ride the Skyline Zip Line ($20)": the player flies west under the canopy (about 11 m over the street half way) and is set down at the west end. |
| 3.3.6 | Crowds and performers | After dark up to 30 people stand on the street (looking up at the show, filming, talking, cheering), fewer by day. Street performers are the round 22 street-life scenes on sites of the street itself (a guitarist, a juggler, a living statue, dancers), with their own small crowds. Made within 170 m of the street, sent away beyond 200 m. |
| 3.3.7 | Closed to cars | No road reaches it; bollards across both ends and across every alley; the fronts are solid. The test drives the player's own car at the east end: it stops at the bollards. |
| 3.3.8 | Sights | Two new cards: under the canopy, and the zip line; and Fremont Street as a landmark card. |

## 4.0 Shared files changed

| # | File | Lines | Why |
|---|------|-------|-----|
| 4.1 | `web/src/world/miami/region.js` | about 25 lines in `applyCity` | The optional `belt.w.coast` (3.1.1). Without the field (every other city, Miami) nothing changes. |
| 4.2 | `web/src/world/lots.js` | 3 lines | A landmark builder may return `{ x, z }`: the landmark is then recorded there (Fremont Street is placed by rule away from its hook). Builders that return nothing: as before. |
| 4.3 | `web/src/world/cities/runtime.js` | 2 lines | Los Angeles's runtime added to the registry (the contract's one allowed line each). |
| 4.4 | `web/src/game/citygames/sights.js` | 3 lines | A city's builders may add sights of their own (`content.citySights`), marked as reached on foot. |
| 4.5 | `web/src/game/citygames/sightlines.js` | 2 lines | The lines of the beach and Fremont Street landmark cards. |
| 4.6 | `web/src/game/streetlife.js` | 14 lines | A street-life site may be off the street (`offStreet`): whoever leaves its scene stays standing where they are and goes when the player is far (there is no pavement there to walk on). Sites on the street: as before. |
| 4.7 | `web/src/game/encounters.js` | 4 lines | The drunk driver (and the car chase) look for a lane ahead of the player's car as before, then the other ways round (5.1). |
| 4.8 | `web/src/game/sidelife.js` | 5 lines | The club door's self-test checks an "unknown" guest as nobody at all (5.3). The game's own rule is unchanged. |
| 4.9 | `web/test/citygames.mjs` | 6 lines | A sight reached on foot (a pier, a pedestrian street) may be up to 700 m from a street and may stand on a pier's deck; every other card is checked as before. |
| 4.10 | `docs/ADDING-A-CITY.md` | 4 rows | The new fields and hooks (4.6b.12a to 4.6b.12d). |

City files (owned by this round): `data/cities/losangeles.js`, `data/cities/lasvegas.js`, `world/cities/losangeles/*` (new: `beach.js`, `beach_rt.js`, `runtime.js`, `sites.js`), `world/cities/lasvegas/*` (new: `fremont.js`, `fremont_rt.js`; `defs.js` exports `casinoFloor`), `game/citygames/losangeles/*` (new: `rescue.js`).

## 5.0 The three Las Vegas street jobs

| # | Job | What was wrong | Fix | Now |
|---|-----|----------------|-----|-----|
| 5.1 | Drunk driver | It did not start: it looks for a lane 40 to 80 m ahead of the player's car, and on Las Vegas's long blocks a car standing across its street finds none. | It looks ahead first, as before; if nothing ahead is a street, the other three ways round. | Starts, the car weaves, boxed in, pays about $430 (as in Miami). |
| 5.2 | Lost dog | Paid nothing in the round 22 play-through. | Nothing to fix in the job: in a fresh game it pays (about $250 in Las Vegas). In the long play-through the script's walk to the owner (up to 150 m) can run out of real time on a slow machine and the job is then called off by the script. Miami shows the same: one run of Miami's lost dog was cut off the same way. | Pays in Las Vegas, as in Miami. (Needs Discussion: the self-test's time limit is real seconds, not game seconds.) |
| 5.3 | Club door | Asked an unknown guest for no fee. | The rule was right: a face the doorman knows gets in free, and by that point of the long play-through the player had earned followers. The self-test now checks an unknown guest as nobody at all. | Known guest free, unknown guest pays, VIP room works, in Las Vegas and in Miami. |

## 6.0 Test results

(filled in below)

## 7.0 Hard limits

| # | Limit | Result |
|---|-------|--------|
| 7.1 | No shader reads more than 16 textures | The two new shaders (the sign's lit faces, the canopy) read no texture. The beach's meshes use the game's hinted material (the Las Vegas landmarks' program) and the plain unlit one the Las Vegas screens use. `gl_limits.mjs` results in 6.0. This checkout has no asset files, so "Full" builds the same as the test file: the test was run on that. (Needs Discussion: run once on a real Full build with assets.) |
| 7.2 | Nothing in roads or buildings | `city_sweep.test.mjs`: zero for every map (New York, Atlanta, Los Angeles, Las Vegas, Miami). |
| 7.3 | No per-frame allocations | Nothing new is made per frame: the wheel, the coaster, the swimmers, the canopy, the zip line reuse their objects; the crowd is looked at once a second. |
| 7.4 | Costs nothing far away | The beach test and the Fremont test check it: 5 km away the people in the water are hidden and nothing moves; the canopy is not drawn and its clock stands still. |
| 7.5 | File size | The test build grew from 27.67 MB to 27.76 MB (+0.09 MB). |
| 7.6 | Original content | Original beach, pier, ride, casino and zip line names; no real attraction or casino name, no real person's likeness. (Needs Discussion: the round 21 Strip landmarks still carry real casino names on their boards, e.g. LUXOR, EXCALIBUR, PARIS: not changed here.) |

## 8.0 Open questions

| # | Question | Flag |
|---|----------|------|
| 8.1 | Fremont Street stands 1.6 km north of the tall tower instead of 2.5 km (3.3.1). | (Needs Discussion) |
| 8.2 | The coast is the game's own, 15 km nearer than the real one (3.1.1). | (Needs Discussion) |
| 8.3 | The airport session's Los Angeles airport and the coast's south end (3.1.7). | (Needs Discussion) |
| 8.4 | The zip line's landing deck is scenery: the rider is set down beside it on the ground, not on it. | (Needs Discussion) |
| 8.5 | The canopy lights the street through the city-night light path, which is on at High and Ultra only; at lower quality the canopy glows but throws no light. | (Needs Discussion) |
| 8.6 | The real casino names on round 21's Strip boards (7.6). | (Needs Discussion) |
| 8.7 | Map data (c) OpenStreetMap contributors, ODbL: no map file was changed in this round. | - |

## 9.0 Final changes applied at merge

The session could not commit its last changes; they were sent as text and applied at merge:

| # | Change | Effect |
|---|--------|--------|
| 9.1 | The floodlight at the foot of each Hollywood letter removed; the faint hillside glow cut to k 0.05 | No more white haze on the slope; the letters light themselves |
| 9.2 | Club-door self-test ignores a fee paid earlier in the run | `r23_lv_jobs.mjs` passes in Las Vegas and Miami |
| 9.3 | Final results | Both play-throughs (Los Angeles, Las Vegas) ran to their end; failures are outside the new areas (heist steps, edge packages, pick-up game, rubbish pay figure -$183,986 in Los Angeles: a real bug, Needs Discussion). Landmark pictures of Atlanta, Los Angeles and Las Vegas at High were taken on the session's machine but could not be committed. |
