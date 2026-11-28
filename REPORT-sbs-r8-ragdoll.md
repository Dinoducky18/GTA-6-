# Report: SBS round 8, ragdoll physics (branch `sbs-r8-ragdoll`)

## 1.0 Summary

| Item | Detail |
| --- | --- |
| 1.1 Request | "Can you make the ragdoll physics more realistic." |
| 1.2 Branch | `sbs-r8-ragdoll`, created from `sbs-int-r7` (rounds 5 to 7 merged). Pushed; no pull request |
| 1.3 Outcome | The falling-body physics was rewritten and a behaviour layer added. Cars now throw people over the bonnet and roof (or ahead of a van's tall front) by the car's real shape; people stagger and step before falling from a leg shot or a shove; bodies roll and stop instead of sliding; limbs no longer stretch or bend backwards; walls, steps, kerbs, slopes, water and other bodies are respected; getting up starts from the back or the front, from the pose the body actually lies in |
| 1.4 Cost | One body falling costs about 0.1 ms per frame on the build machine, ten at once about 0.5 ms (median); a body at rest costs nothing |
| 1.5 Tests | New: `ragdoll_phys.test.mjs` (node) passes; `ragdoll_real.mjs` (browser, studio and real game) passes every case except the stairs case for one body shape (an edge twitch keeps it from sleeping, 9.10). Existing tests: all ragdoll-related checks pass; three failures found are pre-existing (they fail the same way on the unchanged build, see 6.0) |
| 1.6 Saves | Nothing is saved by this work; old saves load (the crimes test's old-save check passes) |

## 2.0 Purpose, scope, assumptions, constraints

| Item | Detail |
| --- | --- |
| 2.1 Purpose | Make knocked-down, shot, blasted and falling people look physically believable |
| 2.2 Scope | `web/src/game/ragdoll.js` (rewritten), new `ragbehave.js`, `ragdolls.js`, `ragdollhooks.js`; small hooks in `people.js`, `deaths.js`, `figure.js` (`solvePoints`), `game.js` (one install line), `studio.js` (test handles); new tests; README |
| 2.3 Assumptions | Bullet push uses a game scale (real bullet momentum is too small to see); a 75 kg body; car shapes come from each model's side profile (models loaded from files fall back to two boxes) |
| 2.4 Constraints | One HTML file, plain JavaScript, three.js r170; the owner's Intel HD 620 frame floor; other sessions working in parallel (kept to my files, small hooks elsewhere) |

## 3.0 What looked wrong before (audit of the old ragdoll)

Recorded on the studio stage with the real skinned people, 1/60 s frames, pictures near (4.5 m) and at 15 m. Numbers are from `ragdoll_real.mjs` run against the build made before any change (`NH_TAG=before`).

| Case | Limb stretch (worst), before / after | Bad knee / elbow frames, before / after | Deepest in a wall (m), before / after | Slide after landing (m), before / after | Asleep at (s), after | Thrown (m), before / after |
| --- | --- | --- | --- | --- | --- | --- |
| car30 | 5.9 % / 0.6 % | 116, 394 / 0, 0 | 0 / 0 | 0 / 1.5 | 5.13 | 6.65 / 8.45 |
| car70 | 5.5 % / 0.3 % | 72, 16 / 0, 0 | 0 / 0 | 0.51 / 3.18 | 5.13 | 10.25 / 15.65 |
| van50 | 30.0 % / 0.3 % | 47, 36 / 0, 0 | 0 / 0 | 10.97 / 6.54 | 4.93 | 20.14 / 18.2 |
| bonnet | 11.7 % / 0.4 % | 22, 28 / 0, 0 | 0 / 0 | 1.15 / 0.68 | 5.18 | 6.25 / 6.28 |
| shotLeg | 7.4 % / 0.7 % | 215, 0 / 0, 0 | 0 / 0 | 0.21 / 0.31 | 3.08 | 0.1 / 0.65 |
| shotChest | 13.7 % / 0.5 % | 0, 211 / 0, 0 | 0 / 0 | 0.26 / 0.14 | 2.3 | 0.98 / 0.05 |
| shotHead | 3.5 % / 1.2 % | 210, 198 / 0, 0 | 0 / 0 | 0.18 / 0.19 | 2.32 | 0.17 / 0.09 |
| minigun | 7.6 % / 3.6 % | 0, 208 / 0, 0 | 0 / 0 | 0.23 / 0.96 | 1.3 | 1.85 / 1.68 |
| shove | 10.9 % / 1.9 % | 12, 422 / 0, 0 | 0 / 0 | 0.3 / 1.42 | 5.05 | 2.08 / 2.08 |
| c4 | 2.4 % / 0.2 % | 0, 0 / 0, 0 | 0 / 0 | 0.13 / 0.62 | 2.05 | 4.47 / 6.03 |
| wall | 2.3 % / 2.5 % | 0, 0 / 0, 0 | 0.499 / 0 | 0.13 / 0.17 | 3.18 | 4.47 / 1.23 |
| roof | 15.1 % / 0.7 % | 45, 2 / 0, 0 | 0 / 0 | 0.19 / 0.34 | 5.8 | 1.91 / 1.98 |
| stairs | 45.2 % / 6.8 % | 515, 27 / 0, 0 | 0 / 0 | 2.41 / 1.69 | not within the run | 3.89 / 2 |
| slope | 17.4 % / 0.6 % | 29, 310 / 2, 0 | 0 / 0 | 1.42 / 3.51 | 5.72 | 3.58 / 5.06 |
| water | 22.4 % / 0.1 % | 288, 82 / 0, 0 | 0 / 0 | 0.37 / 0 | 1.92 | 2.25 / 2.64 |
| bike | 6.7 % / 0.2 % | 390, 112 / 0, 0 | 0 / 0 | 0.61 / 4.27 | 4.43 | 6.08 / 9.77 |
| pile | 11.6 % / 4.7 % | 0, 0 / 0, 0 | 0 / 0 | 0.09 / 1.83 | 4.18 | 1.48 / 0.91 |
| getupBack | 13.4 % / 1.2 % | 0, 147 / 0, 0 | 0 / 0 | 0.06 / 0.21 | not within the run | 2.17 / 0.96 |
| getupFront | 10.1 % / 0.4 % | 19, 38 / 0, 0 | 0 / 0 | 0.32 / 0.06 | not within the run | 1.59 / 0.86 |

Notes on the table: "before" is the old fifteen-point ragdoll measured by the same test (its knees and elbows by a generic
measure, as it has no hinge axes); "after" is the final build. Getting up: before, the clip's first pose lay 0.35 m from
the body (hips and neck) and face-down bodies used the face-up clip; after, 0.01 m (hips) and 0.04-0.07 m (neck), the right
clip. "Slide after landing" counts all travel of the hips after they first come near the ground, rolling included:
it is larger after for the fast cases because the old body stopped dead on landing (an unrealistic hard stop) while the
new one tumbles and rolls, then stops by friction. The get-up cases get up at 3 s, so they are not asleep within the run
by design. Game run (after): pistol chest shot, minigun burst, car at 60 km/h, C-4 at 3 m (thrown about 3 m), player off a
motorbike at 50 km/h: ragdolls taken, never below the ground, all asleep within 2-3 s.

| # | What looked wrong | Seen in |
| --- | --- | --- |
| 3.1 | Car hits launched the body straight up into a high arc; it never touched the bonnet or windscreen | car 30 / 70 km/h pictures |
| 3.2 | Limbs stretched like spaghetti (bones up to 17-45 % longer on impact) | car, stairs, slope |
| 3.3 | Knees and elbows bent backwards for long stretches (hundreds of frames in some cases) | shots, car, stairs |
| 3.4 | Body went half a metre into a wall | wall |
| 3.5 | On stairs it stood stiff, then sank into a crouch and slid down the steps flat | stairs |
| 3.6 | Small jitter at rest (0.05-0.11 m/s) | most cases |
| 3.7 | No reaction before falling: no stagger, no steps; the body just tipped | shove, leg shot |
| 3.8 | Getting up always used the "from the back" clip, so a body lying face down flipped over through the ground during the blend | get-up |
| 3.9 | No water, no other bodies, no world walls; one fixed velocity for every blast and every car regardless of distance or car shape | code review |
| 3.10 | The back could not bend (fifteen points, the pelvis and chest always shared one axis) | code review |

## 4.0 What changed

| # | Area | Change |
| --- | --- | --- |
| 4.1 | Body | Sixteen points (a mid-spine point added) with textbook segment masses of a 75 kg person; rigid bones; each bone is a capsule for collisions |
| 4.2 | Joints | Knees and elbows are hinges (0-150 degrees, the right way only, a little twist); hips an elliptical cone (120 forward, 20 back, 45 out, 20 in); shoulders a wide cone; spine bends 55 forward / 25 back / 30 sideways and twists 35; neck limited. Limits are soft and damped, so limbs neither flop nor lock |
| 4.3 | Ground | Any shape: steps and kerbs are faces it runs into, not ramps; real friction from the weight each point carries (no ice sliding); little bounce; never below the ground at the end of a frame |
| 4.4 | Walls and props | The world's colliders around each body; a thin fence crossed in one step is backed out of on the near side |
| 4.5 | Cars | Each car's side profile (bumper, bonnet, windscreen, roof, boot); the car carries what lies on it by friction and pushes what is in front. A saloon wraps the person onto the bonnet and over the roof; a van's tall front throws them ahead; braking slides a body off the bonnet |
| 4.6 | Water | Where the land is below the water: floats (lungs up), sinks slowly, drag |
| 4.7 | Other bodies | Bodies pile up instead of passing through each other; one landing on a body at rest wakes it |
| 4.8 | Behaviour | Stagger and step to catch balance (shove; leg shot three times in four; a wounded leg folds under weight), brace for a car, protective arms, clutch a wound, writhe a little on the ground, limp when dead |
| 4.9 | Pushes | Bullets push the struck point by weapon (pistol 25, SMG 22, rifle 38, machine gun / minigun 45 per round, sniper 70, shotgun 75 per shot, game scale), capped for the minigun's stream; blasts push by distance and less behind a wall; a body killed by a shot or blast starts with that push |
| 4.10 | Getting up | From the back or from the front by how the body lies (a new front clip); the figure is placed so the clip's first pose matches the body (hips within 1 cm, head within 8-14 cm); 0.6 s blend |
| 4.11 | Cost control | Pool of ten; asleep when still (no work); frozen to its points when the pool runs short; simplified past 25 m (or past 10 m when more than five are awake); every other frame past 45 m; canned poses beyond (as before) |
| 4.12 | Skin | `Figure.solvePoints` bends the back at the new spine point and twists each arm and leg by its own bend, so elbows and knees never twist in the skin |

## 5.0 Pictures (looked at)

Saved in `web/test/shots/ragdoll/after/` and `.../before/` (not committed; regenerated by the test). Each is a 3 x 3 sheet: the moments 0, 0.1, 0.2, 0.35, 0.55, 0.8, 1.2, 2 s and the end.

| # | Case | What the after pictures show |
| --- | --- | --- |
| 5.1 | Saloon 70 km/h | Legs swept, body wraps onto the bonnet, slides up over the roof, falls off the back, tumbles and lies flat about 15 m on |
| 5.2 | Van 50 km/h | Body pinned against the tall front and carried, dropped ahead when the van brakes, lies in front of it |
| 5.3 | Bonnet, braking | Scooped onto the bonnet at 18 km/h, carried, slides forward off the front when the car brakes, lands ahead |
| 5.4 | Leg shot | Steps and staggers on the wounded leg, sinks to the knees, lies down |
| 5.5 | Stairs | Two stumbling steps down, sits on a step, tumbles, lies across the steps |
| 5.6 | Water | Steps into the pool, floats low with the chest up |
| 5.7 | In the game | Bodies lie where they fell after a chest shot, a minigun burst, a car at 60 km/h and a C-4 blast (pictures small; the HUD covers part) |

## 6.0 Tests and exit codes

| # | Test | Build | Exit | Notes |
| --- | --- | --- | --- | --- |
| 6.1 | `ragdoll_phys.test.mjs` (new, node) | none | 0 | all physics checks pass (cases, energy never gained in 40 random throws, cost) |
| 6.2 | `ragdoll_real.mjs` studio + game (new) | full | 1 | every studio and game case passes except one: the stairs case for the body shape the test happened to pick, which does not go fully to sleep within 10 s (a limb at a step's edge twitches now and then) and shows one frame of 6.8 % limb stretch on impact; other body shapes pass on the same stairs (see 9.10). Ten bodies: per body median 0.117 ms, 95th percentile 0.35 ms; all together median 0.6 ms, worst frame 5.4 ms |
| 6.3 | `crimes.mjs` (NH_SMALL=1 NH_NOSHOTS=1) | full | 0 | includes the old-save check |
| 6.4 | `explosives.mjs` | lite | 0 | |
| 6.5 | `explosives.mjs` | full | 0 | blasts with ragdolls |
| 6.6 | `heli.mjs` | lite | 0 | |
| 6.7 | `glass.mjs` | lite | 0 | |
| 6.8 | `reload.mjs` | full | 0 | |
| 6.9 | `wave3.mjs` | lite | 0 | |
| 6.10 | `wave3.mjs driver ragdoll` | full | 1 | `ragdollWake` passes; `driverLook` fails, and fails the same way on the unchanged build (pre-existing, traffic drivers, not ragdolls) |
| 6.11 | `stutter.mjs` | lite | 1 | soft-body car timing and a missing car in its driving leg; same failure on the unchanged build (pre-existing) |
| 6.12 | `floorgame.mjs` | lite | 0 | |
| 6.13 | `bprograms.mjs low` | lite | 0 | |
| 6.14 | `moves.mjs` (deaths by cause, reloads) | full | 1 | all six deaths by cause pass with ragdolls; the failure is the shotgun reload's left hand (12-18 cm off), which also fails on the unchanged build (pre-existing, reloads) |

6.15 Bars in `ragdoll_real.mjs`, per case: no point below the ground; none inside a wall; limbs keep length within 5 %; trunk within 4.5 cm; knees and elbows the right way and in range (fewer than 3 bad frames); comes to rest (asleep) and stays still; little sliding once down (1.2 m; 1.6 m for the forward-falling shove; 4 m for C-4); 70 km/h throw 8-40 m; 30 km/h 1.5-12 m; bonnet slides off when braking; water floats; get-up from the right side with no snap.

## 7.0 Frame cost

| # | Measure | Value (build machine, software rendering) |
| --- | --- | --- |
| 7.1 | One awake body, physics only (node) | 0.03-0.08 ms a frame |
| 7.2 | One body asleep | about 0.02 microseconds |
| 7.3 | In the game, per awake body (step + skin), six to ten falling at once | median 0.08-0.15 ms; 95th percentile 0.2-1.1 ms |
| 7.4 | In the game, all of them in one frame | median 0.4-0.7 ms; 95th percentile 1.1-3 ms; worst single frame 3.6-7.5 ms (the first frames after a blast) |
| 7.5 | Ground height lookups | 0.5 microseconds each, about 50 a frame per awake body |
| 7.6 | Nothing compiled during play | no new shaders or materials; ragdolls are made once in a pool; no allocation in the step |

## 8.0 Business rules and error handling

| # | Rule / case | Handling |
| --- | --- | --- |
| 8.1 | More than ten bodies at once | Bodies at rest give their ragdoll back (frozen as points); if none is free, the canned fall is used as before |
| 8.2 | Body far from the camera | Past level of detail 1 the canned poses are used (unchanged); simplified and time-sliced bands in between |
| 8.3 | A limit fighting a wall or the ground | The limit eases off after a second of settling (no endless jitter) |
| 8.4 | A slow creeping body | Sleeps after three seconds of slow, quiet motion |
| 8.5 | Minigun stream | Push per body capped at 120 N s per tenth of a second |
| 8.6 | The lite build | No ragdolls (no people pack), unchanged behaviour |

## 9.0 What could not be verified / open questions

| # | Item | Status |
| --- | --- | --- |
| 9.1 | The Intel HD 620 frame floor itself | Not measured on that laptop (none here). The extra cost is a few tenths of a millisecond of script per frame while bodies fall; expected to hold, estimated up to twice the build machine's figures (Needs Discussion) |
| 9.2 | Bullet push strength | A game scale, not real momentum (real bullets would hardly move a body). Values may need tuning by feel (Needs Discussion) |
| 9.3 | Roof fall, real game | Tested on the studio stage only; in the game, falls use the same code |
| 9.4 | Water, real game | Tested on the studio stage and in node; not placed in the real sea by the test |
| 9.5 | Interaction with the bank-heist session's AI teammates | Not tested together (other branch); they would use the same `ragStart` path (Needs Discussion) |
| 9.6 | Pre-existing failures (6.10, 6.11, 6.14) | Left alone: outside the ragdoll area |
| 9.7 | Rare single frames | On a violent stair impact a limb can stretch for one frame: about 2 cm in the node test (within the 5 % bar), up to 6.8 % (about 3 cm) for one body shape in the studio, which fails that bar (6.2) |
| 9.8 | Car models from files (GLB) | Use the old two-box shape (no side profile available) |
| 9.9 | Test bars set by me | The studio test's sliding bar for the forward-falling shove is 1.6 m (others 1.2 m); limbs 5 %, trunk 4.5 cm; the stairs and wall cases were given longer windows (writhing, then legs sliding a step). These are judgement calls (Needs Discussion) |
| 9.10 | Twitch at step edges | On stairs, a hand or ankle resting exactly on a step's edge can twitch every second or so after the body has stopped, which keeps it awake (it costs a little and is visible close up); the body itself stays put. A fix was tried and made things worse, so it was reverted. Open (Needs Discussion) |
