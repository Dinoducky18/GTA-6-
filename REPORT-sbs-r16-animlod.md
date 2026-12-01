# REPORT — SBS Round 16, Animation level of detail by distance (branch `sbs-r16-animlod`)

| Item | Value |
| --- | --- |
| Piece | Things further from the camera update their animation less often, in every edition (Full, Light, Mini) |
| Branch | `sbs-r16-animlod` (based on `main`, commit `d2cd9be`, the end of round 15) |
| Test machine | No graphics card (Chromium draws in software, "SwiftShader"), 4 processor threads, shared and noisy |
| Time box | About 3 hours |
| Overall status | **Done as asked; the saving is real but modest.** The schedule follows the table exactly (new test: 60 / 30 / 24 / 15 updates a second, the player and the player's car every frame, positions right every frame, walking stride unchanged to 0.00 %). While driving it leaves 40–50 % of animation updates waiting in lite, Light and Full. In a fair same-session comparison the people's processor time falls by **6–17 %** in lite, Light and Full, and garbage by up to 15 %; Mini is unchanged within noise (it runs at 30 frames a second and has few people) but its people now move every frame instead of every second frame. The figures' garbage fell from about 54 to about 12–15 KB a frame. All required tests pass (section 7.0) |

---

## 1.0 Purpose

| # | Goal set by the owner | In plain words |
| --- | --- | --- |
| 1.1 | Animation level of detail by distance | People and cars far away move their limbs and wheels fewer times a second; nearby, nothing changes |
| 1.2 | Positions stay smooth | A far person or car still **moves** across the screen every frame; only its limbs, wheels or suspension "tick" less often |
| 1.3 | Speeds stay right | When a waiting object gets its turn, its animation jumps forward by all the time that has passed, so a walker's legs keep pace with the ground |
| 1.4 | Work spread evenly | Not every far object updates in the same frame (which would cause a bump every few frames) |
| 1.5 | Every edition, and replace Mini's "people every second frame" rule | Mini's people now move every frame and use the same tiers |
| 1.6 | Less garbage | The block figures' maths made about 70 KB of throw-away memory a frame (round 15, 7.1.5): reduce it where possible |

## 2.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 2.1 | Townsfolk, police officers on foot, drivers at the wheel, people sitting on benches | The player's own figure (always every frame, as asked) |
| 2.2 | Physics cars: wheel spin, steering angle, suspension travel and arms, the wheels' lift onto the ground, loose doors/bonnet/boot swinging, steering wheel and dials | The car the player is in (always every frame); soft-body cars (they have their own animation code and are only ever the player's car) |
| 2.3 | Traffic cars: the wheels' spin and steering angle | Car and people **positions** (unchanged: cars are still drawn between the 120-a-second physics steps) |
| 2.4 | A test (`web/test/animlod.mjs`) and a fair measurement tool (`web/test/r16ab.mjs`); the round-15 tools now print the parts this round touches | New game features, look changes, committing built game files (`web/dist`) or the asset cache |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | **"Share of the current draw distance" is read as: share of the draw distance, or of the distance that kind of thing is kept round the player, whichever is shorter.** People are only ever kept within 175 m and cars within 400 m. At High the draw distance is 1,300 m: read literally, 30 % of it is 390 m, so every person and almost every car would always be in the "every frame" tier and nothing would be saved in Light or Full at Medium and above. With the shorter reach the tiers for people are 0–52 m / 52–87 m / 87–140 m / 140–175 m in every edition `(Needs Discussion)`, see 9.1 |
| 3.2 | "Very close to the camera" is 12 m: anything nearer always animates every frame, whatever the draw distance |
| 3.3 | Some moments always animate every frame wherever they are, because a late reaction would look wrong: a person falling, a ragdoll, a person hit or killed, a fallen officer |
| 3.4 | The rates are counted in **real** seconds (so slow motion does not make far people stutter more); the amount the animation moves on is the game time that passed |
| 3.5 | As in round 15, frame rates here mean nothing (software drawing). What is compared is the game's own processor time per part of a frame, in milliseconds ("ms") |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | No graphics card | Only processor time could be measured; the "draw" part is the processor's side of drawing |
| 4.2 | Shared, noisy machine | Between two runs, even parts this round did not touch moved by 30–100 %. Run-to-run comparisons (6.1, 6.3) are only indicative; the same-session on/off comparison (6.2) is the fair one |
| 4.3 | Each run places people and cars at random | Two runs never have the same street; another reason for 6.2 |
| 4.4 | One browser at a time, about 1–3 minutes a run | About 45 measurement runs and 17 test runs fitted in the time box |

## 5.0 What changed

### 5.1 The schedule

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.1.1 | **New: the animation schedule.** Once a frame the game tells it the frame's time, where the camera is and the draw distance. Each animated thing asks "is it my turn?": it gets "yes, animate by this much time" or "no, keep last frame's pose". Tiers exactly as the owner's table (0–30 % every frame, 30–50 % 30 a second, 50–80 % 24 a second, 80–100 % 15 a second); under 12 m always | `core/animlod.js` (new) | One shared, allocation-free schedule for every edition |
| 5.1.2 | **Staggered turns.** The first time a thing is seen it animates at once and its next turn is offset from the others' by a "golden-ratio" spread, so turns fall evenly across frames | `core/animlod.js` | Test: with 100 far objects at 15 a second and 60 frames a second, the busiest frame did 28 updates against an average of 25 |
| 5.1.3 | **Time carried over.** Every skipped frame's time is added up and handed to the animation on its next turn | `core/animlod.js` | Test: the time handed out equals the time passed to a millionth of a millisecond; walking stride unchanged (7.0, 8.2) |
| 5.1.4 | **Always every frame:** the player's figure, the car the player is in (told to the schedule each frame), anything under 12 m, falling/hit/dead people | `core/animlod.js`, `game/game.js`, `game/people.js` | Checked by the test |
| 5.1.5 | **Mini: people every frame.** Mini moved its people (their position) only every second frame (round 15). They now move every frame and animate by the tiers, as in the other editions. (The 30-fps "floor"'s last emergency step, which halves the big simulations in every edition, is unchanged) | `game/game.js` | Mini people move smoothly; the people's simulation cost on Mini stayed about 0.01 ms a frame (6.1) |

### 5.2 People

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.2.1 | A person whose turn it is not: the animator and the skeleton are skipped; the last pose is **turned and moved as one piece** with the person (`Figure.rebase`), so the body is exactly where the person is, every frame | `game/figure.js`, `game/people.js` | Test: 0 wrong positions in 33,422 checks |
| 5.2.2 | Block figures (lite, Light and Mini): the boxes of the last pose are kept and laid down again, moved with the person (`Figure.replay`), instead of being worked out again | `game/figure.js` | A waiting figure costs about 1 µs instead of 5–6 µs, with about 40 times fewer garbage collections in a plain-node benchmark (6.5) |
| 5.2.3 | Applied to townsfolk, officers on foot, drivers in traffic and in physics cars, people on benches | `game/people.js` | — |
| 5.2.4 | **Less garbage in the skeleton.** Each arm and leg was handed four freshly worked-out numbers, and the browser made a small throw-away object for each, every figure, every frame. The limb now reads them itself | `game/figure.js` (`limb`) | Skeleton garbage on lite High 20 → 10 KB a frame (6.4) |

### 5.3 Cars

| # | Change | File(s) | Effect |
| --- | --- | --- | --- |
| 5.3.1 | Physics cars: the car body's position and turn (and its lift onto the ground) every frame; wheel spin, steering, suspension, the wheels' lift, swinging panels, steering wheel and dials by the schedule. Lamps, indicators, brake lights and dirt stay every frame (they would flicker otherwise) | `vehicles/car.js` (`animWheels`, `syncLamps`), `vehicles/carparts.js` | No position change; panels and wheels move by the full time when their turn comes |
| 5.3.2 | Traffic: the wheels' spin and steering angle by the schedule; position, turn and tilt on the road every frame | `ai/traffic.js` | Small: traffic wheels are only drawn within about 30 m (High), which is the "every frame" tier anyway |

### 5.4 Tools and documents

| # | Change | File(s) |
| --- | --- | --- |
| 5.4.1 | New test: tier boundaries, the schedule's rates, spreading and time, the player and near people every frame, far people at about 15 a second, positions every frame, walking stride unchanged | `web/test/animlod.mjs` |
| 5.4.2 | New measurement: the schedule switched on and off in turn in one session, 4 windows of 5 s each way | `web/test/r16ab.mjs` |
| 5.4.3 | The perf report has a new line, **"traffic visuals"** (drawing the traffic, before part of "Traffic"); `r15probe.mjs` and `r15spikes.mjs` print People, Peds, Traffic, traffic visuals, vehicle visuals, draw, the total, and the schedule's counts | `ai/traffic.js`, `web/test/r15probe.mjs`, `web/test/r15spikes.mjs` |
| 5.4.4 | README section "Animation level of detail by distance" | `web/README.md` |

## 6.0 Before / after measurements

### 6.1 Old build against new build (`r15probe.mjs`, 25 s of the self-driving car, nothing drawn; average of three runs each)

Processor ms a frame (lower is better). "Old" is round 15 as merged, built with the same "traffic visuals" line for a fair split.

| # | Edition (level) | Part | Old | New | Change |
| --- | --- | --- | --- | --- | --- |
| 6.1.1 | lite, the test build (High) | People | 1.30 | 0.92 | −29 % |
| 6.1.2 | | Peds (their simulation) | 0.13 | 0.09 | (noise) |
| 6.1.3 | | traffic visuals | 0.19 | 0.15 | (noise) |
| 6.1.4 | | vehicle visuals | 0.26 | 0.26 | same |
| 6.1.5 | | draw (processor side) | 0.07 | 0.05 | (noise) |
| 6.1.6 | | all parts together | 6.22 (1 run) | 5.75 | (noise) |
| 6.1.7 | Light (Low) | People | 0.61 | 0.53 | −13 % |
| 6.1.8 | | traffic visuals | 0.07 | 0.09 | (noise) |
| 6.1.9 | | vehicle visuals | 0.26 | 0.23 | (noise) |
| 6.1.10 | | draw (processor side) | 0.04 | 0.04 | same |
| 6.1.11 | | all parts together | 4.39 | 4.05 | −8 % (noise level) |
| 6.1.12 | Mini (its forced Very low, 30 frames a second) | People | 0.28 | 0.28 | same |
| 6.1.13 | | Peds (now every frame, was every second frame) | 0.013 | 0.014 | same |
| 6.1.14 | | traffic visuals / vehicle visuals / draw | 0.035 / 0.099 / 0.011 | 0.030 / 0.092 / 0.013 | same |
| 6.1.15 | | all parts together | 2.01 | 2.00 | same |

| # | Reading the table |
| --- | --- |
| 6.1.16 | Run-to-run noise is large (4.2): lite's "People" alone read 1.00, 1.24 and 1.67 ms in three runs of the same old build. The new build's figures were lower in every run, but the size of the saving should be taken from 6.2. "Old" here also lacks the garbage fix (5.2.4) |
| 6.1.17 | Mini: moving its people every frame instead of every second frame cost nothing measurable, and the tiers paid for it. Mini runs at 30 frames a second, so the "30 a second" tier is every frame there; only the 24 and 15 tiers save anything (9.3) |

### 6.2 The fair comparison: the schedule on and off in the same session (`r16ab.mjs`, nothing drawn)

One session per row; after a warm-up pair that is thrown away, four windows of 5 s with the schedule on and four with it off, in alternating order. Same street, same machine load for both. Processor ms a frame.

| # | Edition, level, scene | People: on / off | Change | Frame total: on / off | Garbage KB a frame: on / off | Animation updates left waiting |
| --- | --- | --- | --- | --- | --- | --- |
| 6.2.1 | lite, High, driving | 1.085 / 1.276 | **−15 %** | 3.53 / 3.67 (−4 %) | 225 / 269 | 50 % |
| 6.2.2 | lite, High, on foot (walking in a circle) | 1.180 / 1.347 | **−12 %** | 3.77 / 4.18 (−10 %) | 286 / 330 | 36 % |
| 6.2.3 | Light, Low, driving | 0.591 / 0.713 | **−17 %** | 2.60 / 2.72 (−5 %) | 130 / 150 | 45 % |
| 6.2.4 | Light, Low, on foot | 0.679 / 0.722 | −6 % | 2.92 / 2.91 (0 %) | 185 / 182 | 36 % |
| 6.2.5 | Full, High, driving (skinned people) | 1.035 / 1.116 | −7 % | 3.04 / 3.14 (−3 %) | 145 / 161 | 40 % |
| 6.2.6 | Mini, driving | 0.270 / 0.286 | −6 % (noise) | 1.88 / 1.74 (noise) | 122 / 105 | 14 % |
| 6.2.7 | Mini, on foot | 0.259 / 0.244 | +6 % (noise) | 1.49 / 1.44 (noise) | 90 / 81 | 13 % |

| # | Other parts, same runs | On / off |
| --- | --- | --- |
| 6.2.8 | traffic visuals (lite drive, lite foot, Light drive, Full drive) | −1 %, −13 %, −9 %, −14 % (0.10–0.26 ms) |
| 6.2.9 | vehicle visuals (all rows) | between −5 % and +20 % of 0.07–0.10 ms: within noise. Physics cars are almost always near the player, and the player's own car always animates |
| 6.2.10 | draw (processor side, nothing drawn) | 0.01–0.05 ms either way: no effect, as expected (the schedule does not change what is drawn) |

| # | Reading the tables |
| --- | --- |
| 6.2.11 | **Where it saves:** the people, by 6–17 % in lite, Light and Full, and the throw-away memory, by up to 15 %. A third to a half of all animation updates are left waiting |
| 6.2.12 | **Why not more, with a third to a half of the updates skipped:** the updates that are skipped are the cheap ones. Far figures are drawn with less detail (no face, no hands) and in lite/Light/Mini are a handful of boxes; the costly figures are those within 52 m, which the table keeps at every frame. The rest of "People" is fixed cost: the player's own figure, deciding what each person does, the hand-over to the renderer |
| 6.2.13 | **Mini:** only 13–14 % of updates wait. Mini runs at 30 frames a second, so its "30 a second" tier is every frame, and it has few people. The change is within the noise (6.6). Its gain this round is smoothness: its people now move every frame (5.1.5) |

### 6.3 The noisy moments (`r15spikes.mjs`, lite High / Light Low / Mini, nothing drawn; one run each, a few seconds a phase)

| # | Edition | Phase | People, old → new (ms) | Frame total, old → new (ms) | Parts over 12 ms in one frame (old → new) |
| --- | --- | --- | --- | --- | --- |
| 6.3.1 | lite | On foot | 2.44 → 2.25 | 9.13 → 8.14 | 3 → 5 (none from People) |
| 6.3.2 | lite | Minigun | 1.51 → 1.70 | 5.16 → 5.62 | People ×2 (13 ms) → People ×1 (17 ms) |
| 6.3.3 | lite | Four stars of police | 0.60 → 1.56 | 4.18 → 6.63 | vehicle physics ×3 → ×1 |
| 6.3.4 | Light | On foot | 1.02 → 0.95 | 4.88 → 4.76 | 1 → 1 |
| 6.3.5 | Light | Minigun | 0.83 → 0.65 | 3.52 → 2.92 | none → 1 (animals) |
| 6.3.6 | Light | Four stars of police | 0.76 → 0.63 | 4.33 → 3.78 | none → 4 kinds (vehicle physics ×2, People ×1 at 15 ms, audio, input) |
| 6.3.7 | Mini | On foot | 0.35 → 0.53 | 1.79 → 2.15 | none → none |
| 6.3.8 | Mini | Minigun | 0.26 → 0.36 | 1.57 → 1.76 | none → none |
| 6.3.9 | Mini | Four stars of police | 0.43 → 0.45 | 2.51 → 2.56 | 1 → 2 (vehicle physics) |

| # | Reading the table |
| --- | --- |
| 6.3.10 | One run of a few seconds per phase, with a different street each time: too noisy to read a change from. The lite "after" run was slower across the board, including parts this round did not touch (Traffic 0.25 → 0.51 in the minigun phase). No new kind of long frame appeared; the long frames are the same causes as in round 15 |

### 6.4 Garbage (throw-away memory a frame, lite High, self-driving car, `allocprof.mjs`)

| # | Source | Round 15 build (15 s) | New build, schedule off (20 s) | New build, schedule on (20 s) |
| --- | --- | --- | --- | --- |
| 6.4.1 | Block figures' drawing (`Figure.blocks`) | 26.9 | 23.3 | about 8 |
| 6.4.2 | Figures' skeleton (`Figure.solve`) | 20.2 | 9.3 (the limb fix, 5.2.4) | 4.5 |
| 6.4.3 | Walking clip (`gait`) | 6.7 | under 5 | under 5 |
| 6.4.4 | Everything, all sources | 337 | 303 | 271 |

| # | Reading the table |
| --- | --- |
| 6.4.5 | The figures' own garbage fell from about 54 KB a frame to about 12–15 KB a frame (the owner's "~70 KB" of round 15 was measured over a different drive). The game's total fell by about a fifth, 337 → 271 KB a frame. Two causes: the limb fix (5.2.4) and the waiting figures, which make none (5.2.2) |
| 6.4.6 | Most of what is left of the block figures' garbage comes from the way the box-laying code hands a dozen worked-out numbers to the function that writes each box; removing it means rewriting that code around precomputed sizes `(Needs Discussion)`, 9.5 |

### 6.5 What one figure costs (plain node, 60 block figures walking, 3,000 frames)

| # | Path | Time a figure | Garbage collections in 3,000 frames |
| --- | --- | --- | --- |
| 6.5.1 | Animated (animator + skeleton + boxes) | 4.7 – 5.9 µs | 169 |
| 6.5.2 | Waiting (pose moved as one piece + boxes laid again) | 1.1 µs | 4 |

### 6.6 Control run: how far two identical arms read apart

| # | Run | People: arm 1 / arm 2 | Frame total: arm 1 / arm 2 |
| --- | --- | --- | --- |
| 6.6.1 | lite, High, driving, schedule **on in both arms** (first version of the tool) | +12 % | +16 % |
| 6.6.2 | The same, after the fix below | +9 % | +4 % |

| # | Reading the table |
| --- | --- |
| 6.6.3 | The first version of `r16ab.mjs` gave its first measured window to the "on" arm, and the first seconds of play still stream the land and grow car bodies, so "on" read 15 % heavier in every run, even against itself (6.6.1). The tool now throws away a warm-up pair; all of 6.2 is from the corrected tool. Differences under about 10 % for one part, or 5 % for the frame total, are noise on this machine |

## 7.0 Tests

All on the final code (`NH_HTML=<file> timeout 2400 node web/test/<test>.mjs`, one browser at a time). Built files: Full 109.2 MB, Light 25.7 MB, Mini 14.0 MB, lite 18.1 MB.

| # | Test | Edition | Exit code | Time | Notes |
| --- | --- | --- | --- | --- | --- |
| 7.1 | `animlod.mjs` (new) | lite | 0 | 71 s | Every check passed: tiers, rates 60.0 / 30.1 / 24.1 / 15.1, spread, time carried over, player and player's car every frame, near people every frame (5,713 of 5,713), far people 30.0 / 24.1 / 15.0 a second, 0 wrong positions in 33,422, stride 0.00 % different. Run again after the last test change: exit 0 (72 s) |
| 7.2 | `boot.mjs` (title screen reached) | Full | 0 | 50 s | |
| 7.3 | `boot.mjs` | Light | 0 | 41 s | |
| 7.4 | `boot.mjs` | Mini | 0 | 15 s | |
| 7.5 | `reload.mjs` (save and continue) | lite | 0 | 261 s | Nothing in the save format changed |
| 7.6 | `minigun.mjs` | lite | 0 | 200 s | 50,000 rounds a minute kept |
| 7.7 | `heists.mjs` | lite | 0 | 209 s | |
| 7.8 | `stores.mjs` | lite | 0 | 98 s | |
| 7.9 | `crew_skills.mjs` | lite | 0 | 102 s | |
| 7.10 | `map.mjs` | lite | 0 | 156 s | |
| 7.11 | `achievements.mjs` | lite | 0 | 270 s | |
| 7.12 | `mini.mjs` | Mini | 0 | 55 s | |
| 7.13 | `reload.mjs` | Mini | 0 | 140 s | |
| 7.14 | `animlod.mjs` (extra) | Full (skinned people) | 0 | 94 s | Every check passed: the skinned figures are where the people are, every frame (0 wrong of 26,414) |
| 7.15 | `animlod.mjs` (extra) | Mini | 1, then 0 | 35 s | First run: nobody came within 52 m of the self-driving car in 12 s, and the test counted "0 of 0" as a failure. The test now says "too few to judge" for an empty tier (the far tiers must still pass); second run exit 0 |
| 7.16 | `stores.mjs` on Mini | Mini | not run | | Fails by design (brand clothes shops do not fit in Mini's 1 km map) |

## 8.0 Honest expectations

| # | Edition | What to expect on a real machine |
| --- | --- | --- |
| 8.1 | All | No visible change close up. Far people's limbs and far cars' wheels move 15–30 times a second instead of every frame; their positions stay smooth. Watch for "stepping" limbs in the distance on a real screen `(Needs Discussion)`, 9.4 |
| 8.2 | All | Walking speed and stride are unchanged (test: 0.00 % difference) |
| 8.3 | Light, Full | A modest saving in the people's processor time (6–17 % in the fair comparison) and less garbage, so slightly fewer collection pauses. Not a frame-rate change anyone will notice on its own |
| 8.4 | Mini | About the same processor time as before, but people now move every frame instead of 15 times a second: smoother, at no measurable cost |

## 9.0 Open questions

| # | Question | (Needs Discussion) |
| --- | --- | --- |
| 9.1 | Reach (3.1): the tiers use the shorter of the draw distance and how far each kind is kept (people 175 m, cars 400 m). Read literally (share of the draw distance), nothing would be saved at Medium and above. Keep this reading? | (Needs Discussion) |
| 9.2 | The saving is small because the costly figures are near (6.2.8). To save more: a smaller "every frame" circle (for example 0–15 % instead of 0–30 %), or a cheaper near figure. Wanted? | (Needs Discussion) |
| 9.3 | Mini runs at 30 frames a second, so its "30 a second" tier is every frame. Should Mini use lower rates (for example 20 / 15 / 10)? | (Needs Discussion) |
| 9.4 | 15 updates a second for the furthest people and cars: please look on a real screen (the owner's laptop) for visible stepping of far limbs or wheels | (Needs Discussion) |
| 9.5 | Rewrite the block figures' box code around precomputed sizes to remove most of the remaining 15 KB a frame of figure garbage? | (Needs Discussion) |
| 9.6 | Physics cars' animation (vehicle visuals) showed no measurable change, because physics cars are nearly always close to the player. Leave as is? | (Needs Discussion) |
| 9.7 | Officers aiming at the player beyond 52 m update their aim 15–30 times a second: acceptable, or should an aiming officer always animate every frame? | (Needs Discussion) |
