# Report: side activities, beach and night life, character skills (`sbs-r7-activities`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| Branch | `sbs-r7-activities` (from `main`), pushed; no pull request opened |
| What was added | Skills that grow with use (seven per character, shown in the pause menu and the phone's Stats app); about ninety new places to do things (the beach, street life, odd jobs, an off-road park, a raceway); a better fishing game; car meets that fill up at night with a drag-race challenge; the night club's doorman lets known faces in free, plus a VIP room; a new vehicle (ATV) |
| Old saves | Load as before: every character starts exactly at the skill numbers they had; two new save keys (`skills`, `sidelife`) are optional |
| Frame cost | No new shader programs (111 at the start and the end of play); see 5.0 |
| Tests | My new test `activities7.mjs` passes 31 of 31 checks; the required tests are listed in 4.0 with their exit codes |

## 2.0 What was added, and how to find it

### 2.1 Skills (all four characters)

| Skill | How it grows | What it does (small on purpose) |
| --- | --- | --- |
| Stamina | sprinting, swimming, the gym treadmill, surfing, volleyball, basketball, lifeguard rescues | up to 6 % faster sprint, 15 % faster swimming |
| Strength | gym weights and punch bag, melee blows, basketball | harder blows, less damage taken; the body looks a little more muscular (up to 12 % thicker build); a "carry faster" number other pieces (heists) can use |
| Shooting | hits | steadier aim and less kick (as before), reload up to 15 % quicker |
| Driving | clean fast driving, landed jumps, races, deliveries, track days, car meets | better grip and brakes (as before) |
| Flying | time in the air, landings | aircraft answer the controls up to 12 % quicker |
| Stealth | walking slowly near people while not wanted | crimes noticed from nearer (as before) |
| Lung capacity | time under water | new: hold Ctrl while swimming to dive; breath lasts 12 s plus up to 40 s more |

| Where to see it | How |
| --- | --- |
| Pause menu (Esc / P) | a "skills" panel under the menu buttons: seven bars for the character being played |
| Phone (T) → Stats | each character's seven skill numbers, with the amount earned in brackets |
| On screen | a short note when a skill gains a whole point |

Each character's four original numbers (driving, shooting, stealth, strength) are the starting floor; a skill can rise up to 30 points above where that character started, never past 100.

### 2.2 New places to do things

All appear on the big map (M), the minimap and the phone's Map app with their name, under four new legend switches: **The beach**, **Street life**, **Odd jobs**, **Off-road and raceway**. Walk or drive into the marker ring and press **E** (some offer **G** for a second choice; **X** stops any activity). Each keeps a best score per place in the save and pays money and/or skill.

| # | Activity | Where (count on this map) | Keys and how it plays | Reward / best kept |
| --- | --- | --- | --- | --- |
| 2.2.1 | Surfing | 4 beaches | E catches the wave when it reaches you; A/D carve; Space for tricks; three waves | money by points; best points; stamina, lung |
| 2.2.2 | Parasailing ($60) | 4 beaches | ride behind a boat 36 m up; A/D swing; E takes photos (up to 6) | $15 a photo; most photos |
| 2.2.3 | Beach volleyball | 4 beaches | timing bar, E; first to 7 | $60 for a win; best points; stamina |
| 2.2.4 | Sunbathing | 4 beaches | E: two hours pass, health back | times used |
| 2.2.5 | Lifeguard shift | 4 beach towers | three swimmers in trouble: swim out, bring them back to the sand | about $90+ each; most saved; stamina, lung |
| 2.2.6 | Food trucks and hot dog stands | 29 in the city and suburbs | E: eat ($5–$8) to heal | times used |
| 2.2.7 | Car wash ($15) | 8 | drive in, E: brushes run, the car comes out clean (dirt removed) | times used |
| 2.2.8 | Buskers / street performers | 5 | E tips $5; G: busk yourself (timing game) | best takings; respect |
| 2.2.9 | Pick-up basketball | 8 (beside existing courts) | first to 7 against a local: shoot and block with E | $50 for a win; best points |
| 2.2.10 | Fishing, improved | every existing fishing spot | cast, wait, strike on the bite, reel while watching line tension; fish kinds by sea/lake/river | $25 per kg; heaviest fish |
| 2.2.11 | Pizza delivery | 6 pizzerias (a scooter waits at each) | four drop-offs against the clock | pay + tips; most delivered; driving |
| 2.2.12 | Pool cleaning | 3 | three houses: drive, walk to the pool, skim (timing game) | $70 a pool; most in a round |
| 2.2.13 | Valet parking | 2 hotel-district stands | three guest cars: take, park in the coned bay, walk back | pay + tip (dents cost the tip); most parked |
| 2.2.14 | Off-road park free ride | 2 parks in Cedar Fork (2 dirt bikes + 2 ATVs at each) | two minutes over five jumps on a dirt loop | points for air time and length; best points |
| 2.2.15 | Motocross | 2 parks | two laps of the dirt loop, medals by time | race pay; best time |
| 2.2.16 | Mud pit | 2 parks (a pickup truck waits) | six gates through mud that slows cars (trucks less) and dirties them | race pay; best time |
| 2.2.17 | Speedway | 1 raceway with grandstands | three laps of the oval in your own car; G: track day (free laps, best lap kept) | race pay; best time and lap |
| 2.2.18 | Road course | same raceway (infield) | two laps; G: track day | as above |
| 2.2.19 | Car meets at night | existing meets, 20:00–05:00 | four cars with bonnets open and people around them; E: show your car (judges + respect); G: drag race ($100 stake) | $200 for a win; respect |
| 2.2.20 | Night club door and VIP | existing clubs | known faces (respect 40+, or social followers) get in free; G at the door: VIP room ($150, free with respect 120) | VIP visits |

Gym, club dancing, darts, pool and the two arcade games already existed and were not duplicated; the gym's sets now raise strength and stamina and grow the muscle look.

### 2.3 New vehicle

| Vehicle | Built from | Where |
| --- | --- | --- |
| ATV / quad bike (Yamaha Grizzly 700, Honda FourTrax Rancher, Polaris Sportsman 570 as lettering) | the motorbike code: four wheels, wide stance, no lean | two at each off-road park |
| Dirt bikes | already in the game (KTM 450, Honda CRF450R) | two at each off-road park |

### 2.4 Files

| File | Purpose |
| --- | --- |
| `web/src/game/skills.js` (new) | skills, their growth, effects, pause/phone display, save |
| `web/src/game/sidesites.js` (new) | where the new places go (rules, no coordinates) |
| `web/src/game/sidelife.js` (new) | how each new activity plays |
| `web/src/game/sidescene.js` (new) | the props, tracks and grandstands |
| `web/src/vehicles/atv.js` (new) | the ATV |
| `web/test/activities7.mjs` (new) | the test |
| small hooks | `game.js` (install, save, pause), `activities_map.js` (markers, fishing, meets, club VIP key), `venues.js` (doorman), `venue_games.js` (gym → skills), `phone/stats.js` (skills rows), `world/plan.js` + `world/lots.js` (no trees on the park and raceway fields), `style.css` (skills panel) |

## 3.0 Pictures (looked at)

| Picture | What it shows |
| --- | --- |
| Gym | the bench press game inside a gym room: the character lying on the bench, lockers, the rhythm meter on screen |
| Surfing | the rider standing on a yellow board in front of a long blue swell with a white foam band, the beach and hotel towers behind; recognisable but blocky |
| Club dance | the club's lit dance floor tiles, light beams, dancers, the four-lane dance meter on screen |
| Car meet (night) | four sports cars at the kerb with bonnets open (red, light blue, yellow, purple), people standing beside them under street lights |
| Off-road park | from above: a brown dirt loop with bends across the field, the dark mud pit in the middle, tyre stacks; no trees on the field |
| Raceway | from the infield at track level: the grey oval with white edge lines, the grandstand beyond it (seen edge-on as a long low stand under a white roof), no trees on the field; an earlier view from above showed the twisty road course with red kerbs |

## 4.0 Tests on the final code (exit code 0 = passed)

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 4.1 | `activities7.mjs` (new) | 0 | 31 of 31 checks: all 20 new activity kinds, fishing, car meet + drag race, club door/VIP played by script; skills rise, save through the game's save, load back; old save = starting values; pause menu shows 7 skill rows; 6 pictures |
| 4.2 | `activitymap.mjs --strict 1` | 0 | places per km²: Meridian 12.4, Brightwater 7.9, Cedar Fork 5.3; no empty land square |
| 4.3 | `venues.mjs` | 0 | bars, clubs, gyms etc. unchanged |
| 4.4 | `style.mjs` | 0 | |
| 4.5 | `reload.mjs` (full 46 MB build) | 0 | |
| 4.6 | `uicheck.mjs` | 0 | failed twice before on the crosshair timing check (listed as known-flaky); passed on two later runs, including the final one |
| 4.7 | `wave3.mjs` | 0 | |
| 4.8 | `missions.mjs` | 0 | |
| 4.9 | `floorgame.mjs` | 0 | |
| 4.10 | `bprograms.mjs low` | 0 | no shader program added in play |
| 4.11 | `budget.mjs` | 1 | 7 views over their worst-frame draw-call budget. **Not caused by this work:** the same test on the `main` build gives the same draw calls within run-to-run noise (about 10) and the same 7 views over (Needs Discussion: the budgets themselves) |
| 4.12 | `crimes.mjs` (`NH_SMALL=1 NH_NOSHOTS=1`, full build) | 0 | |
| 4.13 | `districts.mjs` (node) | 0 | |
| 4.14 | `straight.test.mjs` (node) | 0 | |
| 4.15 | `floor30.test.mjs` (node) | 0 | |
| 4.16 | lite and full builds | 0 / 0 | |

## 5.0 Frame cost, before and after

Measured at quality **Low** (software rendering on the build machine; a real Intel HD 620 was not available). "Before" = the same view with the new props hidden.

| Place | Draw calls before → after | New script time per frame (average / longest) | Shader programs |
| --- | --- | --- | --- |
| A beach (tower, net, loungers, boards, boat, food truck) | 39 → 40 | 0.06 ms / 0.6 ms | 111 → 111 |
| Off-road park (track, jumps, tyres, mud pit) | 38 → 40 | 0.09 ms / 2.4 ms (one frame) | 111 → 111 |
| Raceway (two tracks, two grandstands) | 51 → 54 | 0.04 ms / 0.2 ms | 111 → 111 |
| A food stand in the city | 79 → 89 (traffic changed between counts; 89 → 90 in an earlier run) | 0.05 ms / 0.2 ms | 111 → 111 |
| City start views (`budget.mjs`, all five quality levels) | same as `main` within noise | — | — |

| Other cost | Value |
| --- | --- |
| Skills update | under 0.01 ms a frame (checks four times a second) |
| Placing the new places at start-up | about 0.26 s (behind the loading screen) |
| Things out of reach | cost nothing: props drawn only within 260 m, tracks within 900 m, meet cars and performers made only when near |

## 6.0 What could not be verified

| # | Item |
| --- | --- |
| 6.1 | Frame rate on the owner's laptop (Intel HD 620): only software rendering was available; draw calls and script time were measured instead |
| 6.2 | Playing by hand: every activity was played by script (the test moves the player or vehicle to each objective), not with a keyboard by a person; how fun or hard each feels is untested |
| 6.3 | The skill effects' feel (6 % sprint, 12 % flying response, 15 % reload) was checked as numbers, not felt in play |
| 6.4 | How these pieces combine with the other sessions' work (Miami map, phone redesign, social media, heists) — they were not merged here; my hooks check that those pieces exist before using them (`game.social` followers for the doorman, `skills.carryMul()` for heists) |

## 7.0 Open items (Needs Discussion)

| # | Item |
| --- | --- |
| 7.1 | Races at the off-road park and raceway are against the clock only — no rival cars on the track (Needs Discussion) |
| 7.2 | The club's VIP room is a short scene behind a fade (two hours pass), not a furnished area inside the club (Needs Discussion) |
| 7.3 | Pictures: the surfing wave is a simple blocky swell, and the raceway's grandstands read as a long low wall from track level — both work but look plain (Needs Discussion: worth a pass by the 3D-models session) |
| 7.4 | Dirt bikes/ATVs at the park appear only when the player arrives from more than 220 m away (the game's normal rule for rentals, to avoid things popping in) |
| 7.5 | Trees are kept off the park and raceway fields only if that land is built after the game starts — true unless a save starts the player right beside them (Needs Discussion) |
| 7.6 | The drag race's rival car is moved along its line by script, not driven by the car physics; a meet with no straight road nearby offers no drag race |
| 7.7 | `budget.mjs` reports 7 views over budget on both `main` and this branch (Needs Discussion: budgets vs the current city) |
| 7.8 | Diving uses the Ctrl key (C was already the camera key) (Needs Discussion: key choice) |
| 7.9 | "Towing callout" and "tattoo and barber" already existed; they were left as they are rather than duplicated |
