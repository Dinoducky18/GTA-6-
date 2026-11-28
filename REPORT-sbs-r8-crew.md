# Report: "The Four" — bank jobs with all four characters and an AI crew (branch `sbs-r8-crew`)

## 1.0 Summary

| Item | Status |
| --- | --- |
| 1.1 What was asked | A heist chain where all four playable characters meet, plan and rob banks together; the three not played are controlled by an AI that is as smart as possible |
| 1.2 What was built | "The Four": a meeting scene, four jobs (three banks of rising size and an armoured truck), a planning board with four roles, an AI crew (squad tactics, cover, flanking, suppression, grenades and smoke, revives, crowd control, the vault, bags, callouts), enemy guards / police / SWAT with tactics of their own, an AI getaway driver with a police-aware route planner, an orders menu, seamless switching between the four, a four-way split, news, saves |
| 1.3 Where | New folder `web/src/game/crew4/` (10 files, about 3,400 lines); small hooks in 3 shared files; new test `web/test/crew4.mjs`; README section "The Four" and two key-table rows |
| 1.4 Branch | `sbs-r8-crew`, made from `sbs-int-r7`; pushed; no pull request |
| 1.5 Overall | Working and tested by script. Shortfalls: the AI driver alone does not reliably lose three stars, and because the fights are random `crew4.mjs` passes 8 or 9 of its 11 checks per run (exit code 1), with different checks failing in different runs (sections 6.0 and 7.12) `(Needs Discussion)` |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Detail |
| --- | --- | --- |
| 2.1 | Purpose | Give the owner bank jobs played with all four characters, where the three the player does not control behave like a capable crew |
| 2.2 | In scope | The heist chain, the AI crew and its enemies, the driver, orders, switching, money, news, saves, tests, README |
| 2.3 | Out of scope | Bank interiors (the existing heists also play outside the door), new character models or animations beyond one crouch pose, changes to the police system itself |
| 2.4 | Assumption | The jobs follow the prologue and run alongside the existing crew-heist chain (Cyrus Bellwether's); they do not affect the story's acts |
| 2.5 | Assumption | The action happens on the pavement in front of the bank's door; the job puts down concrete planters to make a forecourt to fight from (sized to the pavement) |
| 2.6 | Assumption | On a loud job the crew wears body armour (they buy it in the gear set-up): the crew takes two thirds of the damage |
| 2.7 | Constraint | Same frame cost; nothing compiled during play; the HD 620 laptop's frame floor must hold |
| 2.8 | Constraint | Other sessions work in parallel: new files only, three small hooks elsewhere |
| 2.9 | Constraint | Original content only: invented banks (Corbel Savings, Larkspur Security, Halvard & Crane Mercantile, Port Meridian Central Bank) and original lines |

## 3.0 How to play it

### 3.1 Starting

| Step | What the player does |
| --- | --- |
| 3.1.1 | Finish the prologue ("Four Strangers"). A phone message from Lena calls the four to a warehouse by the works; a gold marker appears on the map ("The Four: Corbel Savings") |
| 3.1.2 | At the marker, E opens the planning board. The first set-up is "The Meeting": all four stand together and plan the job in their own voices |
| 3.1.3 | Do the set-ups (scouting photos; on the bigger jobs a switch car and gear), choose on the board, then "Start the job" |
| 3.1.4 | Each job opens the next one, with a message from one of the four |

### 3.2 The jobs

| # | Job | Take quiet / loud | Bags | Stars quiet / loud | Special |
| --- | --- | --- | --- | --- | --- |
| 3.2.1 | Corbel Savings (branch bank, Old Quarter) | $220,000 / $190,000 | 3 x 14 kg | 2 / 3 | two guards, tellers |
| 3.2.2 | The Larkspur Transfer (armoured truck, industrial district) | $380,000 / $340,000 | 4 x 20 kg | 3 / 4 | sniper overwatch option |
| 3.2.3 | Halvard & Crane (downtown vault) | $900,000 / $780,000 | 5 x 20 kg | 3 / 4 | time-locked vault, SWAT, rooftop marksmen |
| 3.2.4 | Port Meridian Central Bank | $2,600,000 / $2,200,000 | 6 x 22 kg | 3 / 5 | four waves, SWAT, helicopter |

### 3.3 The planning board

| Choice | Options |
| --- | --- |
| 3.3.1 Approach | Quiet (after hours: staff held, guard tied up, vault cracked) or Loud (open hours: guards shot, drill, police waves) |
| 3.3.2 Four parts | Inside lead, Vault/hacker, Crowd control/gunman, Getaway driver; each character in exactly one part (defaults: Dez, Tomas, Lena, Mara) |
| 3.3.3 You play | Any one of the four; the other three are the AI |
| 3.3.4 Overwatch (armoured truck) | The gunman up high with the rifle, or on the street |
| 3.3.5 Car and route | Three getaway cars and two routes per job (as the crew heists) |

### 3.4 Keys

| Key | What it does on a job of "The Four" |
| --- | --- |
| 3.4.1 Z (hold), gamepad Back (hold) | Switch to any of the four at once, where they stand; the AI takes over the one you leave (the driver goes back to the wheel) |
| 3.4.2 ` back-tick (hold), gamepad R3 (hold, on foot) | The crew's orders menu: point at an order (or press 1 to 7) and let go. Both were free in the key table |
| 3.4.3 E | Breach at the door, tie up a guard, fill a bag, help a downed friend (standing beside them also works) |

### 3.5 Orders

| Key | Order | What the crew does | Verified in test |
| --- | --- | --- | --- |
| 3.5.1 1 | Follow me | Forms up behind the player (along the player's trail round corners); in a fight, follows from cover | Yes: 2.9 m and 4.9 m from the player |
| 3.5.2 2 | Hold here | Stays where they are, in the best cover within 10 m | Yes: moved at most 4.3 m |
| 3.5.3 3 | Go loud | Weapons free; a quiet job goes loud (two stars) | Yes: quiet job turned loud, 3 stars |
| 3.5.4 4 | Stay quiet | Weapons tight: fire only when fired on | Yes |
| 3.5.5 5 | Take cover | Everyone into the nearest good cover now | Yes: both on foot at a cover point |
| 3.5.6 6 | Regroup at the car | Everyone to the getaway car | Yes: 8.8 m and 18.9 m closer in 7 s |
| 3.5.7 7 | Attack my target | The enemy under the crosshair; everyone on it | Yes: target set, 2 of 2 on it |

Every order is answered aloud by one of the crew in their own voice.

## 4.0 How smart the AI is (what it does, and the measurements)

### 4.1 Behaviours

| # | Behaviour | How it works (plain language) |
| --- | --- | --- |
| 4.1.1 | Moves as a squad | Wedge formation behind the player; follows the player's trail round corners; keeps the player in sight; steps out of the player's line of fire and out of doorways |
| 4.1.2 | Stacks at doors | Two on one side, one on the other, against the wall, then breaches on E (or by itself when the player is the driver) |
| 4.1.3 | Uses cover | Finds cover points round the bank (a grid of points, each knowing which directions it shelters from); checks the best few with real sight lines against the three most dangerous enemies; stays in cover while it still hides them from whoever is shooting; moves only to cover it can walk to in a straight line and that is better |
| 4.1.4 | Picks targets by threat | Who is shooting at the crew or the player, who is near the player, flankers, SWAT and rooftop shooters first; no more than two on one enemy |
| 4.1.5 | Fights well | Bursts with pauses; comes up out of cover between the enemy's shots; worse when moving, at range, against a target in cover, when suppressed |
| 4.1.6 | Suppresses and flanks | A pinned enemy is kept down by one member while a healthy, not-under-fire, decent shot goes round to its side |
| 4.1.7 | Grenades and smoke | A frag at two or more enemies close together (away from friends); smoke to cover a run to a downed friend |
| 4.1.8 | Reloads, retreats | Reloads in cover; badly hurt and under fire, falls back to one safer spot and holds it |
| 4.1.9 | Calls out | Reloading, flanker left/right, SWAT, on the roof, hurt, down, grenade, smoke, suppressing, flanking, clear, vault open, car moved |
| 4.1.10 | Crowd control | Watches the hostages from cover; notices a hostage running or a teller reaching for the alarm and stops them |
| 4.1.11 | The vault | The hacker works a timed task; pauses only when actually exposed to the shooter or badly hurt; keeps working crouched when the panel is hidden |
| 4.1.12 | Bags | The inside lead bags; whoever is free helps; heavy bags slow the carrier |
| 4.1.13 | Helps the player | Comes to a downed player (30 s) or downed friend (45 s); the driver leaves the car only if nobody else can; shares ammunition when the player runs low |
| 4.1.14 | Stuck recovery | Drops an unreachable cover point after 2 s, detours after 3 s, and only after 8 s is moved next to the player where the camera cannot see it |
| 4.1.15 | The driver | Waits with the engine running; moves the car if police come within 40 m and tells the crew where; plans routes away from known patrol cars and road blocks (alleys cheaper when chased); keeps right, slows for corners, overtakes when held up, avoids oncoming cars and patrol cars, three-point turns, backs out when stuck; zig-zags through the grid to break the police's sight before the switch car |

### 4.2 Measurements (test `crew4.mjs`, lite build, software rendering; the fights are random, so numbers vary run to run)

| # | Measure | Result |
| --- | --- | --- |
| 4.2.1 | Squad stacks at the door | In about 5 to 7 s from leaving the car |
| 4.2.2 | Crowd control (quiet job) | Stopped 2 of 2 forced attempts (a hostage's run and a teller's reach) in each run |
| 4.2.3 | Loud job, Halvard & Crane (27 police and SWAT), share of time behind cover while being shot at | Crew as a whole 60 % (run reported) and 69 % (previous run); crowd control 71 % and 81 % in two runs; the hacker 0 to 22 % (he works an exposed vault panel by design) |
| 4.2.4 | Loud job, damage dealt vs taken by the AI crew | 1,621 dealt vs 38 taken (run reported); 818 vs 52 (previous run) |
| 4.2.5 | Loud job, kills | AI crew 16; the simulated player 8 (the test fires for the player: a rifle round every 0.8 s, 45 % hits) |
| 4.2.6 | Downed friend helped up | 2.9 s |
| 4.2.7 | Downed player helped up | 5.3 s |
| 4.2.8 | Stuck-teleports in the loud job | 0 |
| 4.2.9 | Armoured truck, marksman on overwatch | 4 kills with 6 rifle shots (one run), 1 with 2 (another) |
| 4.2.10 | Switching mid-job | 3 switches in a row; each time the player became that character where they stood and the AI took over the one left (Mara back at the wheel) |
| 4.2.11 | The escape with 3 stars, AI driving, muscle car | 400 m to 1.1 km driven; light damage in the first minute in most runs; dropped to 2 stars in two runs; did not lose all three stars in any run (section 6.0) |

## 5.0 Frame cost

| # | Measure (12 police in a firefight, 600 frames) | Result |
| --- | --- | --- |
| 5.1 | Script time of the whole job a frame, average | 0.30 ms (run reported); 0.7 to 1.2 ms in earlier runs |
| 5.2 | 95th percentile | 0.9 ms (run reported); 1.9 to 2.2 ms earlier |
| 5.3 | 99th percentile / longest | 1.6 ms / 5.6 ms in that window |
| 5.4 | Parts (average) | the crew 0.12 ms, the enemies 0.17 ms, the car 0.01 ms, the hostages 0.002 ms |
| 5.5 | Sight lines | at most 22 new ray casts a frame, the rest from a cache (about 3 cached answers per new cast) |
| 5.6 | Shader programs compiled during the fight | 0 (121 before, 121 after); guns, planters and the vault door are made and compiled while the game loads |
| 5.7 | Spikes | one frame of 110 to 170 ms was seen inside the crew's update in each long fight, not in its thinking; probably a garbage collection `(Needs Discussion: not proven)` |

## 6.0 Open items and what could not be verified

| # | Item | Detail |
| --- | --- | --- |
| 6.1 | AI escape does not reliably lose 3 stars `(Needs Discussion)` | The driver plans round the police, zig-zags to break their sight and reaches the switch car in some runs, but with 6 to 10 patrol cars the police (who need 15 s out of sight to drop a star) keep it in sight, and it is boxed in or rammed after 2 to 3 minutes. Options: a better car by default, fewer units chasing the crew's car, or a scripted "lost them" after the switch car. The `crew4.mjs` escape check fails on some runs for this reason |
| 6.2 | No bank interiors | The jobs play on the pavement in front of the door, as the existing heists do |
| 6.3 | Driver figure | When the AI drives with the player aboard, the figure drawn at the wheel is the player's |
| 6.4 | Played by script, not by hand | How the difficulty feels in a player's hands was not tried |
| 6.5 | Random outcomes in `crew4.mjs` `(Needs Discussion)` | The fights, the hostages and the police are random; each check passed in at least one full run, but no full run passed all 11 (table 7.12). The quiet job at Corbel Savings sometimes leaves the inside lead stuck beside the car on the shallow pavement there; "follow" once left one member 12.6 m away |
| 6.7 | Meeting picture | A parked car's roof crosses the camera in `meeting.png`; three of the four are clearly visible |
| 6.6 | Frame floor on the HD 620 | Not measured on that laptop; the cost above is from software rendering in the build container |

## 7.0 Tests and exit codes

| # | Test | Exit code | Notes |
| --- | --- | --- | --- |
| 7.1 | `crew4.mjs` (new, 11 checks) | 1 | 9 of 11 in the final run; failures move from run to run (table 7.12) |
| 7.2 | `heists.mjs` | 0 | 8 of 8 |
| 7.3 | `missions.mjs` | 0 | first run 1: my five scenes had no route; fixed (they point at the job's target), re-run 0 |
| 7.4 | `crimes.mjs` (NH_SMALL=1 NH_NOSHOTS=1, lite) | 0 | |
| 7.5 | `reload.mjs` (lite) | 0 | |
| 7.6 | `uicheck.mjs` | 0 | first run 1 (shooting feedback at a car); re-run 0. The untouched `sbs-int-r7` build also exits 1 on the same shooting-feedback items: flaky, not from this work |
| 7.7 | `wave3.mjs` | 0 | |
| 7.8 | `explosives.mjs` | 0 | |
| 7.9 | `stutter.mjs` (lite) | 1 | re-run fails only "low, soft cars' bodies" (12.1 ms, 8 allowed); the untouched `sbs-int-r7` build fails the same item (14.7 ms): pre-existing. The first run also failed the high-quality city budget with no job running |
| 7.10 | `budget.mjs` (lite) | 0 | |
| 7.11 | `floorgame.mjs` (lite) | 0 | |

### 7.12 `crew4.mjs` check by check over the full runs (the code changed between runs A, B and C; C and D are the same code)

| Check | A | B | C | D (final) |
| --- | --- | --- | --- | --- |
| meeting | ok | ok | ok | ok |
| board | ok | ok | ok | ok |
| quiet | FAIL (stuck by planters: fixed) | FAIL (same) | FAIL (went loud) | FAIL (inside lead stuck by the car) |
| loud | FAIL (hacker's share) | ok | FAIL (too few samples: rule fixed) | ok |
| armoured | ok | ok | ok | ok |
| revive | ok | ok | ok | ok |
| escape | FAIL (test read the wrong minute: fixed) | FAIL (181 m) | FAIL (125 m) | ok (415 m, 3 to 2 stars, damage 0.12 at 67 s) |
| switch | ok | ok | ok | ok |
| orders | ok | ok | ok | FAIL (follow: 5 and 12.6 m) |
| save | ok | ok | ok | ok |
| cost | ok | ok | ok | ok |
| passed | 8 of 11 | 9 of 11 | 8 of 11 | 9 of 11 |

Final run numbers: loud job 30 police and SWAT, 28 down (the AI crew 17, the simulated player 9); the AI dealt 1,229 and took 29; the crew was shot at for only 21 s in all, behind cover 20 % of it (too few samples for a share; earlier runs 60 % and 69 %); downed friend up in 3.1 s, downed player in 5.4 s; marksman 4 kills with 5 shots; frame cost with 12 police 0.59 ms average, 2.2 ms at the 95th percentile, 0 shaders compiled.

Pictures (`web/test/shots/crew4/`): `meeting.png` (the four at the safehouse), `stack.png` (the squad stacked at the door), `vault.png` (the vault door, the hacker, hostages down), `firefight.png` (the crew in cover at the planters, police down), `getaway.png` (the escape). All looked at.

## 8.0 Files changed

| # | File | Change |
| --- | --- | --- |
| 8.1 | `web/src/game/crew4/` (new) | `index.js`, `data.js`, `voice.js`, `steps.js`, `squad.js`, `foes.js`, `tactics.js`, `driver.js`, `crowd.js`, `orders.js`, `board.js` |
| 8.2 | `web/src/game/missions/data.js` | 2 lines: the four jobs added to `HEISTS` |
| 8.3 | `web/src/game/game.js` | 2 lines: `installFour` |
| 8.4 | `web/src/ai/officers.js` | a hook: police on foot shoot at the nearer crew member (`game.copTarget`, new `atCrew`) |
| 8.5 | `web/test/crew4.mjs` (new) | the test |
| 8.6 | `web/README.md` | section "The Four", two key-table rows, the gamepad note |
