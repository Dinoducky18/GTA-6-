# SBS Round 12b — The Owner's Four Bank Decisions

Branch `sbs-r12-bank2` (built on `sbs-r12-crew`). Written for a project manager: plain language first, file names only where they help a reviewer find the change.

## 1.0 Purpose

| # | Item |
| --- | --- |
| 1.1 | Carry out the four decisions the owner made about bank jobs, which the previous round (crew AI, `REPORT-sbs-r12-crew.md` section 6.5) ran out of time for |
| 1.2 | Prove each one with automated tests and pictures, and confirm nothing else broke (the regression list in 6.0) |

## 2.0 Scope

| # | Owner's decision | In scope | Files |
| --- | --- | --- | --- |
| 2.1 | Loud bank job: the crew pushes in through the street door and clears the room as a team (stack at the door, enter one after another, each covers an angle, then hold and guard the bagging) | Yes | `web/src/game/crew4/squad.js`, `steps.js` |
| 2.2 | Bank staff and customers behave like hostages: they duck and cower, can be knocked down or shot; each one hurt costs the crew loyalty and draws police heat | Yes | `web/src/world/interiors/banks.js`, `web/src/game/crew4/crowd.js` |
| 2.3 | A real opening in the bank's front wall at the street door, so an open door shows the inside from the street | Yes | `web/src/world/interiors/banks.js` |
| 2.4 | A person who falls down stairs settles in about 1.5 s instead of writhing for 3 to 4 s | Yes | `web/src/game/ragbehave.js` |
| 2.5 | Police behaviour, the getaway drive, the quiet job's third bag carrier | No (recorded under 8.0) | — |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | "Each one hurt" means each person: the loyalty loss (5 for each crew member) and heat (+20) are charged **once per person**, the first time they are hurt, not once per bullet. A burst from a submachine gun into one hostage counts once `(Needs Discussion)` |
| 3.2 | Only the player's own bullets and blows count against the crew. Stray police fire can hurt a hostage too, but costs the crew nothing. The crew's own shots never hit hostages (their misses only strike walls, as before) |
| 3.3 | A lightly hurt hostage lies down for about 3 seconds, then cowers again where they fell; a hostage takes about 100 damage points to kill (a pistol round is about 35; a head shot counts 2.5 times) `(Needs Discussion)` |
| 3.4 | When the bank job has no walk-in bank (the job's target is a painted building in the city, which can happen on the map), the same team drill is used on the pavement in front of the door, since there is no inside to enter |
| 3.5 | The stair rule is triggered by uneven ground under the body (more than 30 cm between hips, head and feet). A steep slope triggers it too, so a body rolling down a hill also settles sooner `(Needs Discussion)` |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card on the test machine; the game draws in software | Tests run on the "lite" build; pictures are slow to take and long test runs can run out of memory (see 6.2.5) |
| 4.2 | The lite build has no human models, so it has no ragdolls: a falling person uses the canned "fall down" pose instead. In every build, a person far from the camera also gets the canned fall (the game's own rule for everyone) | Hostage falls are proved as ragdolls on the full build (6.3); the test asks for a ragdoll only where the game would give one |
| 4.3 | "Keep draw calls the same" | The new front wall costs one draw call; one was saved by folding the manager's keycard into the bank's main mesh, so the total is unchanged (11 for a mid-size bank) |
| 4.4 | One browser at a time | Tests run one after another (about 2.5 hours for the whole list) |

## 5.0 What changed

### 5.1 Loud bank job: the crew clears the room as a team

| # | Before | Now |
| --- | --- | --- |
| 5.1.1 | The crew fought from cover outside the bank. Guards behind the teller counter or in the loans office were never reached, so the "room taken" step never finished | The crew waits at the door stack, then goes in **one after another, 0.9 s apart** |
| 5.1.2 | — | Each takes **a different corner of the lobby** covering its own angle (left, right, straight ahead) and shoots any guard who shows up on the way |
| 5.1.3 | — | Then each goes after a **different guard still standing**, through the bank's doors (tellers' room, corridor, offices), stops and shoots once the guard is in sight |
| 5.1.4 | — | When the guards are down they **take posts**: the gunman by the street door watching the hostages; the others covering the lobby; then the usual vault and bag tasks |
| 5.1.5 | A quiet job that went loud during the breach played as the old loud job | The same drill starts the moment it goes loud |
| 5.1.6 | A job with no walk-in bank fought from cover on the pavement | The same drill on the forecourt in front of the door (3.4) |

### 5.2 Bank staff and customers as hostages

| # | What happens | Detail |
| --- | --- | --- |
| 5.2.1 | Duck and cower | When a crew job starts, the hostages are already down and cowering (as before). Without a job, a gun drawn or a shot inside sends staff and customers to hands up, hide or run (as before) |
| 5.2.2 | Shot | The player's bullets now hit them: blood, a fall (a ragdoll on the full build), about 3 s on the floor, then they cower again; enough damage and they die and stay down |
| 5.2.3 | Knocked down | A shove (unarmed) or a blow (bat, knife, crowbar) knocks them down the same way |
| 5.2.4 | Cost to the crew | Each person hurt by the player calls the existing `hostageHurt`: **loyalty −5 for each crew member, police heat +20**, once per person (3.1); it is also reported as an assault on the criminal record |
| 5.2.5 | The rest of the room | Everyone else in the bank reacts (hands up, hide, run) |
| 5.2.6 | A hostage making a run or reaching for the alarm | Shooting them stops the attempt |
| 5.2.7 | Fixes made along the way | A dead or hurt person no longer stands up and walks back to their place when the bank calms down, and no longer holds the street door open |

### 5.3 A real opening in the bank's front wall

| # | Before | Now |
| --- | --- | --- |
| 5.3.1 | The city draws each building as one painted box. The bank's street door opened onto a painted wall | While the bank is open, its box is taken out of the city's mesh and the **same box is drawn with the same look**, but with a **real 1.9 m × 2.2 m opening** at the bank's street door. The lobby is seen from the street |
| 5.3.2 | — | Every other building is untouched; this one goes back to the city's normal box when the player walks away (95 m) |
| 5.3.3 | Bank draw calls: 10 + keycard = 11 | 10 (keycard folded into the main mesh) + front wall = **11, unchanged** |

### 5.4 Stair falls settle sooner

| # | Before | Now |
| --- | --- | --- |
| 5.4.1 | A body lying across steps did not count as "down" for 4 s, then writhed 1.6 to 3.8 s more | On stairs it counts as down as soon as it slows, writhes only briefly, and **goes still at 1.5 s after the fall began once it has slowed** (3 s at the latest) |
| 5.4.2 | Pushed down a flight of 10 steps: at rest after **7.25 s** | At rest after **4.03 s** (the stair tumble itself takes about 2 s; this time includes the body sliding to a stop and the engine putting it to sleep) |
| 5.4.3 | — | A first version let the body go limp while still sliding, and a knee bent backwards for 3 frames; now it relaxes only once it has slowed (0 bad frames) |

### 5.5 Test changes

| # | File | Change |
| --- | --- | --- |
| 5.5.1 | `web/test/bank_hostages.mjs` (new) | Checks 5.2 and 5.3: the opening in the wall (a ray through the doorway passes, the wall around it is solid), draw calls, a customer shot (falls, gets up, dies on the second shot, loyalty and heat charged once), a shove, a hostage shot during a crew job (loyalty 60 → 55 for each, heat +20) |
| 5.5.2 | `web/test/bank_interiors.mjs` | When "room taken" fails it now prints where everyone is (diagnosis only). In the loud check, where the player plays the inside lead, the player now fills the bags as `crew4.mjs` already does. Before this, the job waited for the player's part for ever; nobody noticed because the check never got past the room `(Needs Discussion)` |

## 6.0 Tests

All on the lite build unless stated. "Before" is the previous round's report (`REPORT-sbs-r12-crew.md` section 9).

### 6.1 Acceptance (the owner's checks)

| # | Check | Before | Now | Notes |
| --- | --- | --- | --- | --- |
| 6.1.1 | `bank_interiors.mjs` loud: "room taken" | Failed (2 guards left, crew outside) | **Room taken in 6 of 7 runs** (one early run ended with 1 guard left; the diagnostic print in 5.5.2 was added after it, so the cause is not known) `(Needs Discussion)` | Room taken in about 240 frames (8 s). With the bag fix (5.5.2) the whole loud check passed **2 of 2** runs: vault opened, 5 of 5 bags, doors held, take $780,000 |
| 6.1.2 | `crew4.mjs` loud | Failed (1 guard never reached) | **Passed 1 of 2.** Both runs took the room and passed the job; the second failed the test's cover rule (8.6) | Guards dealt with in 73 and 107 frames; job passed both times ($780,000, four equal shares); crew dealt 1,848 and 1,529 damage, took 46 each time. Cover 27 % of 34 s under fire in run 2, the exposure being at the vault panel, moving and holding the doors (not while clearing) |
| 6.1.3 | `bank_hostages.mjs` (new) | — | **4 of 4** on lite and **4 of 4** on the full build | Two earlier runs crashed the browser (out of memory) while taking the front-wall picture; fixed in the test (drawing left on; camera placement) |
| 6.1.4 | `ragdoll_real.mjs` (studio, all cases) | Passed | **All passed** | Stairs at rest 4.03 s (was 7.25 s); slope 3.27 s |

### 6.2 Regression list

| # | Test | Result | Before | Notes |
| --- | --- | --- | --- | --- |
| 6.2.1 | `reload.mjs` | **Passed** | Passed | |
| 6.2.2 | `heists.mjs` | **8 of 8** | 8 of 8 | |
| 6.2.3 | `crew4.mjs` (all 11) | **8 of 11** (with loud failing; loud fixed afterwards, see 6.1.2) | 8 of 11 | Failing: quiet (third bag carrier stalls, 8.2), escape (getaway drive, 8.3). Quiet failed again in the later run |
| 6.2.4 | `crewcall.mjs` | **6 of 7** | 6 of 7 | Only "getaway" fails (0 of 3 runs lost the stars), the same as before |
| 6.2.5 | `bank_interiors.mjs` (all 7) | **4 of 7** in the full run: layouts, doors, nav, people pass; quiet fails (8.2); the browser tab ran out of memory during loud and took "cost" with it | 5 of 7 | Run on their own: loud and cost **both pass**. The out-of-memory crash in long runs also happened last round (4.1) |
| 6.2.6 | `ragdoll_real.mjs` | **All passed** | Passed | |
| 6.2.7 | `stores.mjs` | **All passed** | All passed | |
| 6.2.8 | `keys.mjs` | **All passed** | All passed | |
| 6.2.9 | Full build boot | **Booted**, no page errors (87.25 MB after `fetch_assets --profile full`) | Booted | Checked by running `bank_hostages.mjs` on the full build: **4 of 4**, with real ragdoll falls (6.3) |

### 6.3 Hostages on the full build

| # | Case | Result |
| --- | --- | --- |
| 6.3.1 | Customer shot 1.5 m from the player | Real ragdoll fall, lying 1 s later, up and cowering 5 s later; second shot kills, body stays down (ragdoll) |
| 6.3.2 | Customer shoved | Real ragdoll fall, cowering 4.7 s later |
| 6.3.3 | Job hostage shot, far from the camera | Canned fall (distance rule), back to cowering 4.3 s later; loyalty 60 → 55 for each crew member; heat +20 once |

### 6.4 Measurements

| # | Measure | Value |
| --- | --- | --- |
| 6.4.1 | Bank layouts' draw calls (branch, mid, central) | 10 each inside the bank + 1 front wall = 11 (was 11) |
| 6.4.2 | Bank update cost near a bank | 0.1 ms at the 95th percentile (limit 2 ms) |
| 6.4.3 | Far from every bank | Nothing of the bank left: 0 meshes, 0 colliders, the city's box back |

## 7.0 Pictures

In `web/test/shots/r12-bank2/` (1280 × 720 JPEG).

| # | Picture | Shows |
| --- | --- | --- |
| 7.1 | `facade-door-shut.jpg` | The bank's street door from the pavement, shut |
| 7.2 | `facade-door-open.jpg` | The same door open: the lobby (the queue rails) seen through the real opening, no painted wall |
| 7.3 | `customer-shot.jpg` | A customer lying where they were shot, the others cowering |

## 8.0 Open questions

| # | Question |
| --- | --- |
| 8.1 | Loyalty and heat once per person hurt, or for every hit? (3.1) `(Needs Discussion)` |
| 8.2 | The quiet job's third bag carrier still stalls at the street door (2 of 3 bags), in both `bank_interiors` quiet and `crew4` quiet. It was there before this round and is not part of the four decisions. Worth a separate fix `(Needs Discussion)` |
| 8.3 | The AI getaway drive still fails in `crew4` escape and `crewcall` getaway (the police session's area; unchanged this round) `(Needs Discussion)` |
| 8.4 | Should a steep slope settle as fast as stairs? (3.5) `(Needs Discussion)` |
| 8.5 | How hard should hostages be to kill, and how long should a knocked-down hostage stay down? (3.3) `(Needs Discussion)` |
| 8.6 | `crew4` loud's cover rule (behind cover 40 % of the time under fire) failed once at 27 %: the hacker exposed at the vault panel, moving between posts and holding the doors during the police waves. These later phases are only reached now that the room gets taken; damage dealt to taken was 33 to 1. While clearing the room the crew does not look for cover on purpose (taking the room fast is the safety). Tune the later phases, or relax the rule? `(Needs Discussion)` |
| 8.7 | The bank test changes in 5.5.2: the player now fills the bags in the loud check. Agree that this is the intended way to test it? `(Needs Discussion)` |
