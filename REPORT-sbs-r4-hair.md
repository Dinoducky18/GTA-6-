# REPORT: hair physics (branch `sbs-r4-hair`)

For: project manager. Written in plain language; numbers come from `web/test/hair_look.mjs`
(new), measured on the build machine with a software renderer, so milliseconds are the machine's,
not the owner's laptop's.

## 1.0 In short

| 1.1 | The owner's words were "the hair physics is not correct". I did not know what they meant, so I put four people at a time in front of a camera, tried every cut in every situation on the list, looked at the pictures and measured. |
| --- | --- |
| 1.2 | **Eight things were physically wrong** (section 2.0) and are fixed. The most visible: hair running forward over the face instead of streaming back, hair that did not feel a gale, strands that went through the shoulders and neck, strands whose length changed by up to 150 %, and hair that did not move at all on the weak-laptop quality level. |
| 1.3 | **Probably the biggest cause for this owner (Needs Discussion): on an Intel HD 620 the game picks quality "Low", and at Low there were no hair strands, only fixed cards that turn rigidly with the head: no gravity, no swing, no wind.** I made the nearest head's cards move at Low too (about 0.15 ms). I cannot see their settings, so please ask which quality they run. |
| 1.4 | The new checks all hold on the final commit: deepest strand point inside the body 0.0 mm (bar 5), biggest change of a strand's length 0.8 % (bar 3), hair calm 1.5 s after a stop (0.03 m/s, bar 0.05), nothing invalid after a teleport, a 0.5 s frame or a change of character. Before: 99.8 mm, 96.5 %, and up to 100 mm and 75 % after those events. |
| 1.5 | Cost: the hair script time of a head is about **a quarter lower** (0.15 to 0.23 ms against 0.22 to 0.32 ms), at 60, 30 and 17 frames a second. No allocation in the frame, no shader programs added during play. |

## 2.0 What was wrong

Each cause was found by reading the code, then confirmed on the old build with the new test (the old
build is `hair.js` as it was on `main`, plus only the test hooks).

| # | Cause | How it looked | How it was measured (old build) |
| --- | --- | --- | --- |
| 2.1 | **Strand lengths were held to a made-up length, not the drawn rest shape's.** | Strands shrank and stretched as the head moved; when a head lost its strands (further from the camera) the hair changed shape. | A strand's length differed from its rest length by 62 % to 97 % in every moving scene (steadiest frames). |
| 2.2 | **The body was five spheres, and the hair was grown through the shoulders.** | Long hair, dreads and braids came out of the shoulders and neck; a strand lay half inside the body. Mostly hidden by the skin, so hair seemed to start from nowhere. | Standing still, hair tips sat 79 mm inside the shoulders of a reference body shape; in motion and swimming up to 100 mm. |
| 2.3 | **Strange time stepping and damping**: a frame clamped to 0.05 s and cut into two steps of changing length; damping and gravity were per step (gravity was half of real, and scaled down by stiffness). | Whipping, jitter: soft hair moved against the head at 6 to 9 m/s walking, running and sprinting (2 to 7 m/s now). | Peak speed of hair against the head, by scene (table 4.2). |
| 2.4 | **The wind was never connected to the weather** (only the studio set it: a constant 0.6 m/s), gusts could turn it round (negative gust), and the air the head moves through was ignored. | In the real game the hair never felt the weather. Running, the bob blew forward over the face (picture before_hair_run_hang_side). A 14 m/s gale moved hair at 1.4 m/s. | Reading the code; the pictures; the game check now matches `hair.wind` to the weather's `windX` and `windSpeed`. |
| 2.5 | **A frame with no time (a paused picture) or a head that moved more than 0.77 m in a frame put every strand back to rest.** | Hair snapped to rest when the game paused (menu, photo); on a slow machine (17 frames a second) any car faster than 47 km/h (30 frames a second: 83 km/h) held the hair frozen at rest. (The second is from the code: the test runs at 60 frames a second, where a car at 25 m/s stays under the limit.) | From the code (`jumped = ... || dt <= 0`); not seen in a picture. |
| 2.6 | **After a teleport, a long frame or a change of character (barber) the hair was not made valid.** | Strands through the body for a moment, or stretched. | Old build, after those events: up to 100 mm inside the body and 75 % change of length (section 4.3). |
| 2.7 | **No wet hair, no shelter, no hat, no seat.** Rain did nothing to hair; in a closed car the hair felt the wind of the road; a hat did not push hair in; the seat's back did not hold it. | Hair dry and loose in a downpour and in the car. | Not present in the code. |
| 2.8 | **At Low quality the hair is cards that turn rigidly with the head** (no strands, no simulation). | Hair stiff as a board: no hang, no swing (picture before_hair_low_run_hang_side). | An Intel HD 620 is tier 1 in `device.js`, which chooses quality Low. |

## 3.0 What was changed

| File | Change |
| --- | --- |
| `web/src/game/hair.js` | New simulation (below); strands laid over the shoulders and back when grown (`drape`); the real length of every rest segment kept (`segs`); body shapes that follow the skeleton (`bodyShapes`: neck, shoulders, upper and lower back) and the seat's back (`seatPlane`); wet hair; simulated cards at Low; heads outside the picture get no slot; far heads (6 m) get one step a frame; test hooks (`inspect`) |
| `web/src/game/people.js` | Small hooks: the hair's wind and rain from the weather every frame; the cabin of the car the player or a driver sits in (`hairShelter`, `hairSeat`); an umbrella (`hairCover`); swimming sets the hair wet |
| `web/src/game/humans.js` | Low quality: one simulated head (`strands: 1`, no strands drawn) |
| `web/src/game/studio.js` | Test hooks only: `THREE`, the body shapes, a flag that keeps a paused picture from stepping |
| `web/test/hair_look.mjs` | New: pictures and numbers (section 7.0) |
| `web/README.md` | The People table (hair row, Low quality), a "Hair physics" section, the test row, the "Not done" paragraph |

The new simulation, in plain words: every strand is ten points from its root on the scalp. Each frame the
time is one step of the frame's length (60, 30 and 17 frames a second each take one step; two beyond 70 ms; a
frame shorter than 12 ms waits for the next, a longer one is cut to 66 ms). A point keeps its speed, slowed by damping, is pulled by gravity and by the
air blowing past it, then is drawn towards its shape: stiff hair towards its place in the head's frame, limp
hair towards the bend it has against the segment before. Then it is put at its exact rest length from the
point before, pushed out of the head, neck, shoulders, back and seat (deepest shape first; a pushed point
slides along the surface to the place at its right length) and the point before gets back the pull. Hair in
a closed car feels the car's air, not the road's. In rain it gets wet (heavier, softer, darker, clumped).

## 4.0 Before and after

### 4.1 The bars (final commit)

| Check | Bar | Before | After |
| --- | --- | --- | --- |
| Deepest a strand point sits in the head, neck, shoulders, back or seat (steadiest frames) | under 5 mm | 99.8 mm | 0.0 mm |
| The same, the single worst frame | printed | 160.3 mm | 0.0 mm |
| Biggest change of a strand's length | under 3 % | 96.5 % | 0.8 % |
| The same, the single worst frame | printed | 96.5 % | 2.0 % |
| At rest, longest strand over its rest length | under 1 % | 0.0 % | 0.0 % |
| Hair motion 1.5 to 2.25 s after the head stops (the pose held) | under 0.05 m/s | 0.002 | 0.031 |
| Strands with a point that is not a number or far from the root | none | none | none |
| After a teleport, 0.1, 0.3, 0.5 s frames, a change of character: change of length / depth in the body | under 3 % / 5 mm | 74.7 % / 100.3 mm | 0.2 % / 0.0 mm (section 4.3) |

The "before" calm value is low because the old hair barely moved against the head; it is not a sign of good
damping. The after value is a hair that does move, and settles (a ponytail swings and is still in about
0.4 s; long hair 0.5 to 0.9 s).

### 4.2 By scene (steadiest frames; scene names as in the test)

| Scene | Depth in body, mm, before / after | Length change, %, before / after | Hair speed against head, soft styles, m/s, before / after |
| --- | --- | --- | --- |
| Standing | 79.3 / 0.0 | 62.3 / 0.0 | 0.00 / 0.05 |
| Walking | 83.5 / 0.0 | 62.3 / 0.2 | 6.11 / 2.10 |
| Running | 83.0 / 0.0 | 87.6 / 0.1 | 8.61 / 5.24 |
| Sprinting | 83.4 / 0.0 | 93.7 / 0.0 | 9.20 / 6.84 |
| Head turned quickly | 83.8 / 0.0 | 62.3 / 0.5 | 4.12 / 2.20 |
| Jump and landing | 82.7 / 0.0 | 77.6 / 0.1 | (see table 4.3) |
| Falling | 81.5 / 0.0 | 93.3 / 0.2 | |
| Gale (14 m/s) | 82.1 / 0.0 | 62.3 / 0.2 | 1.36 / 0.68 (and now it is held out, not shaken) |
| Car, roof up / open | 81.1 / 0.0, 81.2 / 0.0 | 96.5 / 0.2, 94.9 / 0.3 | |
| Motorbike | 81.8 / 0.0 | 92.9 / 0.0 | |
| Swimming | 99.8 / 0.0 | 70.8 / 0.8 | |
| Hats and masks | 81.8 / 0.0 | 70.6 / 0.3 | |

(The numbers of the old build are high mostly because a strand of the old build was never at the rest
length that the drawing uses; the test judges both builds against the same rest shape and the same body
shapes.)

### 4.3 Events

| Event (worst of the four people, the frame after and the half second after) | Old build: deepest in body / length change | New build |
| --- | --- | --- |
| Teleport 90 m | 81.3 mm / 31.0 % | 0.0 mm / 0.0 % |
| Frame of 0.1 s while walking | 80.7 mm / 68.8 % | 0.0 mm / 0.1 % |
| Frame of 0.3 s | 80.7 mm / 63.1 % | 0.0 mm / 0.0 % |
| Frame of 0.5 s | 81.5 mm / 74.7 % | 0.0 mm / 0.2 % |
| Change of character (barber) | 100.3 mm / 24.2 % | 0.0 mm / 0.0 % |

The test also runs walking, running, sprinting and a head turn at 30 and 17 frames a second (depth 0.0 mm,
length change 0.4 % at most).

## 5.0 The pictures I looked at (and what they show)

All in `web/test/shots/hair_r4/` (a selection; the test writes all of them: `node web/test/hair_look.mjs`).
Four people at a time: from left, a woman with long hair, a man with a ponytail, a woman with a bob, a man
with braids.

| Picture | What I saw |
| --- | --- |
| `before_hair_run_hang_side` / `after_hair_run_hang_side` | Before: the bob blown forward over the face, long hair a cloud. After: hair streams back, the ponytail trails behind and up, the braids swing back; the afro, mohawk and short styles keep their shape (`after_hair_run_stiff_side`). |
| `before_hair_gale_hang` / `after_hair_gale_hang` | Before: hair hangs as in still air in a 14 m/s gale. After: long hair streams sideways, the ponytail flies. |
| `before_hair_carOpen_hang` / `after_hair_carOpen_hang` | Open car at 22 m/s, the camera behind: before, the hair stayed put or fluffed up in place; after, the ponytail and braids stream flat back towards the camera and the long hair blows out behind the head. With the roof up the air moves with the car (`after_hair_carShut_hang`: the hair only lags the speed changes). |
| `before_hair_low_run_hang_side` / `after_hair_low_run_hang_side` | Low quality: before, rigid cards; after, the nearest head (the ponytail) swings back. The others stay rigid: only one head is simulated at Low. |
| `after_hair_walk_hang_side`, `after_hair_headturn_hang_side` | A ponytail swings behind a walker like a damped pendulum; a quick head turn lags and then follows. |
| `after_hair_jump_hang_side`, `after_hair_fall_hang`, `after_hair_bike_hang`, `after_hair_swim_hang` | Hair floats up with a jump and settles after the landing; lies where it falls on the ground; streams back on a bike; hangs from the head swimming face down. |
| `after_hair_rain_hang` | After 25 s of rain: darker, clumped, hanging flatter. |
| `after_hair_hats_hatsA` | Cap, beanie, hard hat and fedora with hair under them: hair comes out under the brim, not through the hat. |
| `after_hair_stand_hang` | Standing, seen from behind: the long hair and the bob hang straight to the shoulders, the dreads down the back, the braids behind the head; nothing comes out of the shoulders. |

## 6.0 What it costs

Script time of `hair.update` for four simulated heads walking, measured by the same test on the old and new
builds, one after the other (three runs each, this machine, a little noisy):

| Frame rate | Old build, ms a head | New build, ms a head |
| --- | --- | --- |
| 60 a second | 0.22 to 0.23 | 0.16 to 0.22 |
| 30 a second | 0.22 to 0.32 | 0.16 to 0.21 |
| 17 a second | 0.22 to 0.24 | 0.15 to 0.23 |

At Low quality, which had no simulation, the nearest head now costs about the same per head (section 7.0). The simulated head count is unchanged (Medium 1, High 2,
Ultra 4; Low now 1). Nothing is allocated in the frame by the new code. No shader program is added (the
simulated cards at Low use the cards' own program with a second set of data). `people_perf.mjs` is in
section 7.0.

## 7.0 Tests, with exit codes on the final commit

| Test | Build | Exit code | Note |
| --- | --- | --- | --- |
| `hair_look.mjs` (all scenes, events, cost, Low quality, the real game) | full | 0 | all bars held: depth in body 0.0 mm, length change 0.8 %, calm 0.031 m/s, 455 strand heads measured |
| `style.mjs` | lite | 0 | |
| `style.mjs` | full | 0 | |
| `bodylook.mjs` | lite | 0 | |
| `people_perf.mjs` | full | 0 | table below |
| `reload.mjs` | lite | 0 | |
| `uicheck.mjs` | lite | 0 | (known flaky: passed first time) |
| `wave3.mjs` | lite | 0 | |
| `missions.mjs` | lite | 0 | |
| `glass.mjs` | lite | 0 | |
| `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | lite | 0 | (known flaky: passed first time) |
| `straight.test.mjs` (node) | none | 0 | |
| `studio.mjs hair` | full | 0 | the studio's own hair pictures |
| `peopledev.mjs` (one step: a person, a picture) | full | 0 | |

`smoke.mjs` was skipped, as told. The test commands ran on the final code; only the README, this report and
the pictures changed after.

`people_perf.mjs`, script milliseconds per frame, old build against new build (two runs each, a little noisy):

| Scene (full build) | Old | New |
| --- | --- | --- |
| One person at 1.6 m, High (one strand head) | 0.23, 0.23 | 0.20, 0.22 |
| Twenty people, High | 0.30, 0.33 | 0.45, 0.65 (no hair is simulated in this scene; the noise is the machine's) |
| Sixty people, High | 0.62, 0.40 | 0.62, 0.48 |
| One person at 1.6 m, **Low** | 0.07, 0.08 | 0.37, 0.20 (the new simulated cards of the nearest head: **about +0.15 ms**, the one place where the cost goes up) |
| Twenty and sixty people, Low | 0.17 to 0.72 | 0.20 to 0.45 (noise) |

The extra 0.15 ms at Low is under 0.5 % of a 33 to 58 ms frame on the owner's laptop, and it is what makes the hair
move on that quality level at all. If you would rather not spend it, change `strands: 1` back to `0` for `low` in
`humans.js`: the hair at Low is then rigid again. **(Needs Discussion)**

## 8.0 What I could not verify

| # | What | Why |
| --- | --- | --- |
| 8.1 | Frame times on the owner's laptop (Intel HD 620) and whether they run Low. | Only a software renderer here. The tier table says an HD 620 is Low; their real setting is unknown. **(Needs Discussion)** |
| 8.2 | That "the hair physics is not correct" meant what I found. | They did not say. All eight causes are real and measured, but there may be something else they saw. **(Needs Discussion)** |
| 8.3 | Cars and bikes in the real game with hair. | Cars and bikes are tested with a moving frame and the seat plane in the studio, and the game check covers the shelter of a shut car, wetness, the weather, a teleport and a switch; I did not drive a car in the game with the camera on the hair. |
| 8.4 | Hoods, helmets with visors, head rests, roofs. | The shops sell no hoods; a helmet is a dome that pushes hair in; the car's head rest is not modelled (the seat back stops at the shoulders); the roof was not needed (nothing reached it). |
| 8.5 | Hair against hair, hair against upper arms. | Not done. |
| 8.6 | Cards and shells when a head loses its strands (further from the camera). | They show the rest shape; the simulated hair hangs a little off it (standing, soft styles: 0.8 cm on average and up to 7.4 cm at the tips; the old build 0.3 cm and up to 6.5 cm, so on average this is slightly worse). That is a small pop when a head changes level of detail. **(Needs Discussion)** |
| 8.7 | Thin strands across the cheek of a close-up of long hair (the hair at the temples falls in front of the ear and across the face). | The shape the strands are grown in is old and I did not change it; the strands are outside the head shape but the face mesh sticks out of it at cheeks and nose. A grown-shape change, not physics. **(Needs Discussion)** |
| 8.8 | The bars skip 0.3 s after a pose is changed in one frame or a car stops dead. | In earlier versions of the work such frames showed a strand up to 20 mm in the body for a frame or two (a hair swung into the corner between head, neck and shoulders by a sudden stop); the cause was a neck shape that overlapped the skull, now fixed, and in the final run the worst single frame is 0.0 mm and 2.0 % (printed by the test). Skipping those frames in the bars is still a choice. **(Needs Discussion)** |
