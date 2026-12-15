# REPORT: sbs-r31-ai-anim (Round 31: AI and animation polish)

Branch `sbs-r31-ai-anim`, started from `main` fdbacf1. Base-game work in every edition: no pack, no new assets, no new npm packages, no network use. `main` was not touched; no pull request was made.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | How the work was chosen | Measured first: a new in-game test (`r31ai.mjs`) counted what looks worst in 5 cities on `main`, then the worst were fixed first (2.0) |
| 1.2 | People turning | Snap turns (heading jumping round in one frame at corners, crossings, sidesteps) **down 70 to 90 %**: 9 to 17 a walker-minute on `main`, 1.7 to 4.6 now (3.1) |
| 1.3 | People walking through each other | Near pairs found one inside the other **down by about half**: 13 to 26 % on `main`, 4 to 11 % now |
| 1.4 | Cars through junctions | Turns driven at an even speed: speed error **0.11 to 0.20 on `main`, 0.01 now** (cars no longer surge and drag through every turn) |
| 1.5 | Cars stopping dead | Hard stops from speed **down in 4 of 5 cities** (Miami 1.9 to 0.2 a car-minute, Seattle 4.8 to 0.6); no stuck cars and no jams in a 5-minute New York run |
| 1.6 | Feet near the camera | Planted-foot slide down at most speeds, most on slopes (2 m/s on a slope: 20.6 cm a step on `main`, 1.7 to 3.1 cm now; a sprint 5.0 to 0.4 cm). The slow 0.8 m/s walk did **not** improve **(Needs Discussion)** (3.2) |
| 1.7 | Police | Officers running round to flank (or back to their car) no longer run through walls or cars. A pursuit-driving change was tried and **reverted**: it made the existing chase test worse (4.0) |
| 1.8 | Children | Child rules unchanged (always beside an adult, never harmable, traffic brakes for them). They share the people's animation, so the foot fixes apply to them; `kids.mjs` passes |
| 1.9 | Cost (Mini) | No measurable change: script time per frame 2.11 to 2.28 ms on `main`, 1.91 to 2.22 ms now (run-to-run noise is larger than any difference). The people AI itself costs about 0.005 ms a frame more (3.3) |
| 1.10 | Sizes | About +10 KB per file (+3 KB zipped): code only (5.0) |
| 1.11 | Tests | 3 new tests (`r31ai`, `r31anim`, `r31cost`), `ai_chase` extended; required tests pass (3.4) |

## 2.0 What was built

### 2.1 Measured first: what looked worst on `main` (Miami junction, 60 s, all 5 cities in 3.1)

| # | Problem seen | How bad on `main` | Fixed in |
|---|--------------|-------------------|----------|
| 2.1.1 | Walkers snapping round 90 degrees in one frame at every corner, crossing and sidestep | 17 a walker-minute | 2.2.1 |
| 2.1.2 | Walkers inside each other: same-way walkers passing through each other; everybody waiting for the green man on one spot; whole groups crossing in single file onto one point | 15 % of near pairs | 2.2.2 to 2.2.4 |
| 2.1.3 | Cars speeding up and dragging through every junction turn (the curve was stepped wrongly) | 11 % speed error | 2.3.1 |
| 2.1.4 | Cars braking flat out when a junction "wait" appeared 12 m ahead | 1.9 a car-minute | 2.3.2, 2.3.3 |
| 2.1.5 | Feet sliding under people near the camera | 5 cm a step at 2 m/s, 20 cm on a slope | 2.4 |

### 2.2 People (`web/src/ai/peds.js`, `web/src/game/people.js`)

| # | Change | Detail |
|---|--------|--------|
| 2.2.1 | Turning at a human rate | A walker's heading turns at most 6.5 radians a second (a right angle in a quarter second); a runner faster. Corners, crossings and sidesteps are turned through, not jumped |
| 2.2.2 | Passing and pacing | Someone catching up with a slower walker on the same pavement passes on his free side (left by choice), or keeps a step behind at his pace where the pavement is too narrow. Two going the same way inside each other: the later one steps over and drops back |
| 2.2.3 | Waiting at the kerb | People waiting to cross take spots side by side and in rows behind (never in a wall, a post or a bin) and walk to them; they then cross keeping to their right, so the two groups pass each other in the middle of the road |
| 2.2.4 | Back on the pavement | After a crossing, a fright or a dive, a walker carries on from where he is (no jump of up to a metre onto the pavement's middle line). On the way back he no longer walks through walls (after 6 s held up he goes on as before) |
| 2.2.5 | Sidesteps | Taken at most at half the walking pace (they veered walkers 40 degrees off their way) and held 0.8 s, never thrown to the other side meanwhile (people wobbled from side to side) |

### 2.3 Traffic (`web/src/ai/traffic.js`)

| # | Change | Detail |
|---|--------|--------|
| 2.3.1 | Junction curves | A near-circular curve (cubic, handles 4/3 tan(angle/4) of the radius) instead of a curve that was sharpest in the middle, moved along by the metres really driven: even speed and an even turning rate through every turn |
| 2.3.2 | Stopping at a line or a queue | Braking no harder than stopping short of it needs (and a little more). The driver model braked flat out when a stop line appeared 12 m ahead at 9 m/s, where 4 m/s2 does it |
| 2.3.3 | Coming up to a junction | Not yet let into the junction ahead (it is asked from 12 m), a car brakes gently down to a speed from which a stop at the line is still comfortable |
| 2.3.4 | Between looks | A car that looks round only every 2nd or 4th frame (further from the player) brakes for a standing obstacle between looks instead of being stopped dead by it |
| 2.3.5 | Heading over bends | The heading turns at most as fast as about a 5 m circle allows at that speed: no flick where two pieces of a real-map street meet, or when a lane change or a sidestep begins |

### 2.4 Animation (`web/src/game/poses.js`, the existing animation system and its CMU motion-capture walks)

| # | Change | Detail |
|---|--------|--------|
| 2.4.1 | Planted feet held | A foot the capture has on the ground is held where it was put down until it lifts (the release distance 12 to 22 cm: at 12 cm a foot was let go while still down and glided back) |
| 2.4.2 | Lift detected per person | "Down" and "lifting" are measured as a share of the foot's own swing, so a slow walk's low swing is still seen to lift |
| 2.4.3 | Swing clearance | A swinging foot is lifted clear of the ground (the slowest captured walk is damped so much that feet skimmed the pavement) |
| 2.4.4 | Stride matching | The walk cycle's pace is corrected a little from the planted foot (if it creeps forward, the cycle is too slow), kept within 8 % so a walk does not turn into a scurry |
| 2.4.5 | More idle variety | Six fidgets for someone standing about, was three: added a weight shift onto one leg, a look over the shoulder, hands rubbed together |
| 2.4.6 | Not changed | Getting in and out of cars, sitting, shop actions, hit reactions and ragdoll blending: read through, no problem found by the tests; left as they are **(Needs Discussion)**: a real-graphics-card review of these moments would find what the software renderer cannot show |

### 2.5 Police and enemies (`web/src/ai/officers.js`)

| # | Change | Detail |
|---|--------|--------|
| 2.5.1 | Officers on foot | Running round to flank, or back to the car, an officer is kept out of walls, posts and cars (all but his own car), and turns at a running pace instead of at once |
| 2.5.2 | Pursuit driving | **Tried and reverted.** Speed-eased steering, a proportional throttle and pulling up beside the player's rear quarter instead of ramming made `ai_chase` worse (cars saw him 6 % of the time instead of 35 %; the box-in at a stop failed). `police.js` is exactly `main`'s. `ai_chase` now counts rams and weaves for the next try (4.0) |
| 2.5.3 | Cover, flanking, search and give-up | Already in the game (round 20, 22); unchanged |

## 3.0 Tests

Software drawing (no graphics card), one browser at a time, every run under `timeout`. Numbers vary a lot from one run to the next (the traffic and people are random): compare the ranges, not single values.

### 3.1 In-game smoothness, 5 cities, 60 s each (`r31ai.mjs`, a busy junction at noon, highest counts)

| # | City | Snap turns a walker-minute (main / now) | People inside each other (main / now) | Turn speed error (main / now) | Hard stops a car-minute (main / now) | Stuck / jammed (now) |
|---|------|------|------|------|------|------|
| 3.1.1 | Miami | 17.1 / 1.7 | 15.4 % / 5.2 % | 0.113 / 0.014 | 1.92 / 0.16 | 0 / 0 |
| 3.1.2 | Chicago | 13.2 / 4.0 | 20.8 % / 8.5 % | 0.116 / 0.010 | 1.00 / 1.31 | 0 / 0 |
| 3.1.3 | New York | 13.4 / 3.0 | 26.2 % / 10.9 % | 0.120 / 0.007 | 1.93 / 0.17 | 0 / 0 |
| 3.1.4 | San Francisco | 14.0 / 2.8 | 13.4 % / 4.4 % | 0.198 / 0.011 | 1.53 / 0.75 | 0 / 0 |
| 3.1.5 | Seattle | 9.0 / 4.6 | 21.1 % / 10.0 % | 0.182 / 0.009 | 4.84 / 0.58 | 0 / 0 |
| 3.1.6 | New York, 5 minutes | 2.8 | 9.1 % | 0.007 | 1.13 | 0 / 0 |

| # | Other numbers from the same runs | `main` | now | Note |
|---|---------|--------|-----|------|
| 3.1.7 | Side-to-side wobble of walkers (a minute each) | 2.1 to 3.0 | 1.0 to 1.9 | |
| 3.1.8 | Someone inside a wall (share of sightings) | 0.06 to 0.6 % | 0.07 to 1.4 % | Up in New York (0.6 to 1.3 %), the worst spot the same 1.4 m on both: one fixed place, not the walkers **(Needs Discussion)**: a look at that New York corner |
| 3.1.9 | Car heading snaps (hilly cities) | 4.3 to 6.9 | 4.3 to 5.6 | San Francisco and Seattle only; other cities near 0 on both |
| 3.1.10 | Car pairs overlapping (samples / distinct pairs) | 0 to 17 samples | 5 to 85 samples, 1 to 5 pairs | Noisy: one pair held together in a queue gives many samples. 12 distinct pairs in 5 minutes in New York **(Needs Discussion)** |

### 3.2 Feet near the camera (`r31anim.mjs feet`, 4 people each, pinned as in the game; mean slide of a planted foot over one step; "now" is two runs of the final code and the one before it)

| # | Speed | `main` level ground | now | `main` slope | now |
|---|-------|------|-----|------|-----|
| 3.2.1 | 0.8 m/s (slow walk) | 5.9 cm | 6.3 to 7.9 cm | 3.8 cm | 3.3 to 7.5 cm |
| 3.2.2 | 1.4 m/s (walk) | 1.3 cm | 0.2 cm | 3.0 cm | 0.2 cm |
| 3.2.3 | 2.0 m/s (brisk) | 5.2 cm | 1.6 to 4.3 cm | 20.6 cm | 1.7 to 3.1 cm |
| 3.2.4 | 3.2 m/s (jog) | 0.0 cm | 0.2 to 0.3 cm | | |
| 3.2.5 | 4.5 m/s (run) | 3.3 cm | 1.4 to 2.8 cm | | |
| 3.2.6 | 6.0 m/s (sprint) | 5.0 cm | 0.4 cm | | |

The spread from run to run is large (each person starts the cycle at a random point). Holding the pace correction to 8 % (to keep a 2 m/s walk under 2.4 steps a second, an existing check) gave back part of the 2 m/s gain.

Every swing lifts the foot at least 4 cm. The slow walk's worse number is partly how it is measured (a foot just lifting off counts as "down" for its first centimetre) **(Needs Discussion)**: whether to give the slowest captured walk its own clip.

### 3.3 Cost on the main thread (`r31cost.mjs`, script time per frame, busy junction, nothing drawn)

| # | Edition | `main` (2 runs) | now (3 runs) | People AI part (main / now) | People animation part (main / now) |
|---|---------|-----------------|--------------|------|------|
| 3.3.1 | Mini | 2.28, 2.11 ms | 2.00, 2.22, 1.91 ms | 0.018 to 0.028 / 0.023 to 0.028 ms | 0.57 / 0.48 to 0.61 ms |
| 3.3.2 | Lite (desktop counts) | 3.71, 5.18 ms | 4.32, 4.87 ms | 0.038 to 0.040 / 0.063 to 0.065 ms | 1.01 to 1.33 / 1.17 to 1.29 ms |

Mini keeps its frame rate: the round's changes are within the run-to-run noise, far under the 3 % limit of the rules. The only steady difference is the people AI, about +0.025 ms a frame on the desktop counts (+0.005 ms on Mini).

### 3.4 Required and area tests

| # | Test | Build | Result | `main` |
|---|------|-------|--------|--------|
| 3.4.1 | `node web/build.mjs --lite / --mini / --light` | | built | built |
| 3.4.2 | boot | Mini | pass (title in 11 s) | pass |
| 3.4.3 | boot | Light | pass (title in 23 s) | pass |
| 3.4.4 | firstdrive | lite | pass | pass |
| 3.4.5 | mini.mjs | Mini | pass | pass |
| 3.4.6 | r30stuckpad | lite | flaky on both builds: its "the game ran" check wants over 5 frames in the first 4 s under software drawing. 5 runs of this branch: 3 pass; 4 runs of `main`: 3 pass (the same "5 frames" failure). All its pad checks pass every time | flaky (same) |
| 3.4.7 | kids | lite | pass | pass |
| 3.4.8 | ai_traffic (signals, overlaps, flow, lanes, people) | lite | pass | pass |
| 3.4.9 | ai_chase | lite | pass (final code); prints 0 rams and the weaves count | pass |
| 3.4.10 | r31ai --check (new) | lite | 7 of 7 limits met (Miami, 60 s; New York over 5 minutes; runs of the build before the pursuit revert and the 8 % pace limit, which do not touch these numbers) | (limits sit between `main` and now) |
| 3.4.11 | r31anim (new) | lite | pass with the limits in 3.2 (level ground under 5 cm, slopes under 5 cm, slow walk under 10 cm, every swing lifts 3 cm) | |
| 3.4.12 | people_motion measure | lite | the "slides under 4 cm" check fails at 2 m/s (10.6 cm) **on `main` too** (15.5 cm). This check reads the feet of a far-away person (not pinned); near the camera they are pinned (3.2). Steps a second within limits (1.55, 1.96, 2.31) | fails (the same check) |
| 3.4.13 | Final runs on the final code | lite and Mini | ai_chase, kids, ai_traffic, mini.mjs, boot Mini, boot Light, firstdrive: all pass | |

### 3.5 Picture strips (`web/test/shots/r31ai/`, small JPEGs)

| # | File | What it shows |
|---|------|---------------|
| 3.5.1 | `feet_08_before_after.jpg`, `feet_2_before_after.jpg` | The feet of someone walking at 0.8 and 2 m/s, a fixed camera low at the side with a marker line (before above, after below) |
| 3.5.2 | `junction_miami_before.jpg`, `junction_miami_after.jpg` | Six frames 0.7 s apart at a Miami junction from the player's corner (people waiting and crossing, cars turning) |

## 4.0 Sizes per edition

| # | Edition | `main` | now | Difference |
|---|---------|--------|-----|------------|
| 4.1 | Mini (`.html`) | 16,362,448 bytes (4,729,893 gzipped) | 16,372,538 bytes (4,732,697 gzipped) | +10 KB (+2.8 KB gzipped) |
| 4.2 | Light (`.html`) | 18,309,908 bytes (6,201,269 gzipped) | 18,319,998 bytes (6,204,932 gzipped) | +10 KB (+3.7 KB gzipped) |
| 4.3 | Full/HD (Windows .exe) | not built here (needs the asset machine) | | code only: +10 KB expected |
| 4.4 | Packs | no pack from this branch: nothing large was added (no new animation clips), so no collector `web/tools/packs/<kind>.mjs` | | **(Needs Discussion)**: more CMU captures (slow walks, turns on the spot, starts and stops, stairs) would be real `content` pack material: a few MB of clips, worth it for the slow walk (3.2.1) |

## 5.0 Open items

| # | Item | Default chosen | Flag |
|---|------|----------------|------|
| 5.1 | Pursuit driving (ramming, weaving at speed) | Left as on `main` after the tried change made the chase test worse; `ai_chase` now prints rams and weaves to measure the next try | **(Needs Discussion)** |
| 5.2 | Slow walk (0.8 m/s) feet | Not improved; a dedicated slow-walk capture in the `content` pack would be the real fix | **(Needs Discussion)** |
| 5.3 | One New York corner where people stand inside a wall (1.4 m) on `main` and now | Not looked into | **(Needs Discussion)** |
| 5.4 | Car-in-car overlaps in queues, a few pairs a minute in some cities | Not looked into; the existing `ai_traffic` overlap check passes | **(Needs Discussion)** |
| 5.5 | Getting in and out of cars, sitting, shop actions, hit reactions, faces | Read through, not changed: the tests found nothing; a look on a real graphics card would | **(Needs Discussion)** |
| 5.6 | The junction picture strip is taken over the player's shoulder with the game's HUD on | Kept simple; a free camera from above would show crossings better | |
| 5.7 | Commit trailer | The rules file names another session in `Claude-Session:`; the commits carry this session's own link | **(Needs Discussion)** |
