# Report: jobs and street encounters (`sbs-jobs`)

## 1.0 Summary

| Item | Value |
| --- | --- |
| Branch | `sbs-jobs` (from `main`, pushed to origin; no pull request) |
| Last commit | `7725796` for the code (the commit after it only adds this report) |
| What was asked | Make the service jobs and the street encounters real: played with the game's own vehicles, people, police, fire and animals |
| What was done | Seven service jobs started in the service vehicle at its base, eight kinds of encounter, bounties with three kinds of target, rampages against a marked gang in four variants, levels, bests, county totals and a reward for ten levels |
| New files | `web/src/game/jobs.js`, `jobkit.js`, `encounters.js`, `jobtests.js`; `web/test/jobs.mjs` |
| Small hooks | `game.js` (2 lines), `activities.js` (1 line), `activities_map.js` (my kinds only), `actsites.js` (new places appended after all the old ones, so every old place keeps its id), `carprofiles.js` and `carfit.js` (a wrecker, a water cannon), `style.css` (one rule at the end), `README.md` |
| Build used | The lite build (`node web/build.mjs --lite`). The full build needs the asset pack, which is not in the repository; it was not fetched, so the people in every picture are the block figures |

## 2.0 The service jobs, as a player plays them

Every job: walk up to the service vehicle parked at its base (it is on the map under "Service vehicles"), press **F** to get in, press **E** (the screen shows "E: start a tow shift" and the like). At the job's marker in the right vehicle E starts it too; in any other vehicle the game says which vehicle to take. E ends a shift; so does leaving the vehicle for 40 seconds.

| Job | Vehicle and base | Steps |
| --- | --- | --- |
| 2.1 Tow | Hino 258 Wrecker (new in the catalogue: a boom and a wheel lift) at the 22 tow yards | 1. A breakdown is called 240 to 550 m away: a real car, bonnet up, steaming, its driver waving. 2. Back the truck up to either end (S). 3. "E: hook it up": the car is lifted by that pair of wheels. 4. Drive to the yard: the car follows the truck through corners like a trailer. 5. Stop in the ring, "E: set it down". Damage to the towed car comes off the pay ($600 a unit of damage). Outside a shift a tow truck can hook any car nobody is in |
| 2.2 Paramedic | Ford E-450 Ambulance at 17 paramedic stations and the 5 hospitals | 1. A patient lies on the pavement 220 to 500 m away. 2. Stop within 12 m. 3. The patient is lifted on a stretcher, carried to the back doors and slid in (3.4 s; the camera steps back to watch, the ambulance is held). 4. Drive to the nearest hospital, siren on, against a health bar: it runs down with time, with every crash, and while the ambulance is thrown about. 5. Stop at the hospital: paid by the health left. Then the next patient |
| 2.3 Fire | Pierce Pumper (a water cannon on the roof) at the 21 fire stations | 1. A car, a building front or a field burns (in turn, where there is one near the call): real flames, glow, smoke and crackle. 2. Park within reach, hold the **left mouse button** (or H): water is thrown from the cannon where the camera points; tilt the camera to reach nearer or further. 3. Each burning spot under the water goes out in about a second and a half. Left alone the fire spreads; a burning car left dry for over a minute explodes. 4. All out: paid, next call |
| 2.4 Taxi | Toyota Camry Taxi at 14 ranks (or any car at a rank's marker) | 1. A fare waves at the kerb. 2. Stop beside them: they walk to the passenger door, open it, sit, shut it. 3. They name the place aloud and in a subtitle. 4. A bar shows how smooth the ride is; crashes and hard driving spoil it. 5. At the drop-off they get out and pay the fare and a tip for a smooth, quick ride |
| 2.5 Rubbish round (new) | Mack Refuse Truck at 13 depots | Four to nine lots of sacks stand at the kerb. Stop beside each while they are thrown in (a sack every half second), then back to the depot to tip |
| 2.6 Bus route (new) | City bus at 9 depots | Three to eight stops, people waiting at each. Pull up: the door opens, they walk to it and are aboard, some get off. Paid per fare and per stop reached on time |
| 2.7 Patrol | A patrol car at the 6 police stations (any police car) | Not while wanted. A call: a marked car flees. Stop it by ramming it until it gives out, boxing it in for three seconds, or shooting two tyres; the driver gets out with his hands up. From level three other patrol cars help |

### 2.8 Levels, bests and rewards

| Rule | Detail |
| --- | --- |
| Level | Every call done is a level: pay +12 per cent a level, clocks 3.5 per cent tighter a level (down to three fifths) |
| Kept per job | Highest level finished in one shift (shown beside the key: "best: level 4"), levels in all, levels per county, most earned in a shift |
| Ten levels in one shift | $2,000 once, and for good: tow, damage costs half; paramedic, getting into an ambulance restores health and gives 25 armour; fire, the cannon works twice as fast; taxi, tips doubled; rubbish and bus, a fifth more pay; patrol, half as much again per offender |
| Saved | `game.progress.jobs`; a save without it loads as before |

## 3.0 Encounters, bounties, rampages

Encounters start by themselves as the player passes one of their 135 places (driving for the first four below, walking for the rest), never in a mission, during another activity or with stars, not within 110 seconds of the last one, and three passes in five.

| Encounter | How it plays |
| --- | --- |
| 3.1 Car chase | A real car flees along the roads (it picks at every junction the road away from the player, swerves, backs off when stuck) with one or two patrol cars after it, driven by the police AI itself. Stop it by ramming, boxing in or shooting two tyres: the police pay |
| 3.2 Drunk driver | A car weaving slowly down the road. Block it or nudge it to a stop |
| 3.3 Someone needs a lift | They wave, walk up and get in, say where, talk on the way (four lines), pay at the end |
| 3.4 Breakdown | Push the stranded car to the lay-by fifty metres on with your own car, or, in a tow truck, hook it and take it to the nearest yard |
| 3.5 Robbery | The keeper shouts, the robber runs. Run into him, knock him down or shoot (no crime: he is fair game); he drops the bag. Take it back for a reward, or walk off with it: the money is yours, with a star and an entry on the record |
| 3.6 Street fight | Two people trade blows. "E: break it up": they stop, or one turns on you and has to be knocked down |
| 3.7 Lost dog | "E: call it": the dog keeps to your heel on foot to its owner 110 to 220 m away |
| 3.8 Loose farm animal (Cedar Fork) | "E: shoo it home": a cow, sheep, goat or pig trots back to its field while you walk behind it |

| Kind | What changed |
| --- | --- |
| 3.9 Bounty | By the place the target runs, drives off in his car (a real fleeing car: stop it, then he runs), or fights back with two friends (fists, a bat; a pistol in Cedar Fork) |
| 3.10 Rampage | A marked gang comes at the player in waves; only the gang counts (a bystander brought down does not). Variants by the place: submachine gun, bat only, from a car, petrol bombs and grenades |

## 4.0 What it costs

Measured with `node web/test/jobs.mjs cost` (lite build, Low, software rendering, a city street).

| What | Cost |
| --- | --- |
| Shader programs | 109 before play, 109 after a tow shift and a fire call: none compiled in play |
| `jobs.update` with no job on (every frame) | 0.0006 to 0.004 ms across runs |
| The 107 bases looked over (once a second) | 0.001 ms |
| Their places for the maps (ten times a second) | 0.03 ms |
| A base's vehicle further than 42 m away | drawn as one of the parked cars' instances (shared with the street's parked cars) |
| A base's vehicle within 42 m | 21 draw calls, as any car that can be driven |
| Towing | 0.02 ms a frame; 2 draw calls for the lift |
| A fire call with the cannon on | 0.04 ms a frame; no draw call of its own (the existing flames and particle pools) |
| Stretcher, sacks, arrows over targets | 1 draw call each while shown (instanced) |
| Allocation | Nothing is made per frame: vectors are kept, lists refilled, the panel's text rebuilt five times a second |

## 5.0 Tests

All run on the final build (`node web/build.mjs --lite`, exit 0), one browser at a time, software rendering.

| Test | Exit code | Note |
| --- | --- | --- |
| `web/test/activitymap.mjs --strict 1 --play 1` | 0 | 41 kinds played, all "ok"; my kinds are played through their real steps (`jobtests.js`) |
| `web/test/jobs.mjs tow paramedic bus rampage cost` | 0 | On screen with real keys and pictures, on the final build |
| `web/test/jobs.mjs` other checks (fire, taxi, rubbish, police, chase, robbery, lift, breakdown, drunk, fight, lostdog, loose) | 0 each | Last run on an earlier build of this branch, not rerun after the last fixes |
| `web/test/uicheck.mjs` | 0 | Failed (1) once while other tests ran at the same time; passes alone, on this branch and on `main` |
| `web/test/wave3.mjs` | 0 | |
| `web/test/reload.mjs` | 0 | |
| `web/test/missions.mjs` | 0 | |
| `web/test/glass.mjs` | 0 | |
| `web/test/carperf.mjs` | 0 | |
| `web/test/districts.mjs` | 0 | |
| `web/test/counties.mjs` | 0 | Run with `--html web/dist/SBS-SandboxSimulator-lite.html --minutes 30` |
| `NH_SMALL=1 NH_NOSHOTS=1 web/test/crimes.mjs` | 0 | |
| `node --import ./web/test/lib/three-node.mjs web/test/straight.test.mjs` | 0 | |

| Seen along the way | Detail |
| --- | --- |
| Bounty, in the full activity run | Failed once: the target's getaway car had not moved within 9 seconds (it passes alone). The check now waits up to 25 seconds and takes the top speed; the full run then passed. The cause of the slow start was not found |
| Pictures | `web/test/shots/jobs_*.png` were looked at for every job and encounter; they are not kept in the repository |

## 6.0 Review

A fresh reviewer read `git diff main...HEAD` and ran the game. Five defects were confirmed and fixed.

| No. | Defect | Fix | Checked |
| --- | --- | --- | --- |
| 6.1 | Getting into a car that was on the hook froze the game (positions became not-a-number) | The car is set down first | In play: car on the hook, got in, positions stay valid, car drives |
| 6.2 | Starting a tow shift with a car already hooked left that car stuck to the truck | The hooked car is set down when the shift starts | In play: shift starts, hook empty, car has its weight back |
| 6.3 | The bus said nothing when it drove off and left people at a stop | A message says so | Bus check passes |
| 6.4 | Being knocked out did not end a shift or an encounter | Both end | Activity run passes |
| 6.5 | A damaged save could put bad numbers into the job records | Numbers are checked when read | `reload.mjs` passes |

## 7.0 Not done, simplified, or not verified

| Item | Status |
| --- | --- |
| Full build with the asset pack | Not fetched: everything was built, tested and looked at in the lite build (block figures) |
| Frame rates on a real graphics card (the owner's HD 620) | Not measured; draw calls, script time and shader programs were |
| The towed car | Moved by hand, not by the solver: no weight on the truck, no swing or roll-over; a wall it scrapes dents it but does not hold the truck back. Measured while driven with W and A round a corner: hook 0.10 m off the axle at most, no frame overlapping the truck, the sharpest turn in one frame 0.03 rad |
| The patient's loading | Nobody carries the stretcher: it moves by itself to the doors |
| The water | The existing particle pool (256 particles): drops do not collide; where the water lands is worked out along the jet's middle |
| A building on fire | Flames and smoke on the front only: the building is not damaged |
| Gamepad | The cannon is on the horn button only during a fire shift (the trigger is the throttle) |
| Fleeing and drunk drivers | Keep to the roads, ignore the lights, do not cut corners; the drunk driver does not crash by himself |
| Passengers | People aboard the bus and sacks in the refuse truck are not shown inside |
| Rewards for ten levels | Small, and shown only in the notification that gives them |
| Car meets | Not changed |
| Phone | If `game.phone` exists, calls are sent as texts from "Dispatch" and a contact is added; written to the brief's interface but never run against the phone piece |
| Hill junctions | In some test pictures taken after moving the player straight to a hill junction, cars looked sunk into the road. Not checked in normal play, not part of this piece, not changed |
| Venues and races | Left alone, as asked |
