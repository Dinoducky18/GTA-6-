# SBS - Sandbox Simulator: round 29, Mini at 720p and a steady 30 frames a second

Branch `sbs-r29-mini720`, started from main at `2769eee` (round 28b). No pull request was opened and main was not touched.
Written for the owner in plain language: tables first, decimal numbering, every open item flagged `(Needs Discussion)`.

**The most important limit of this report:** the test machine has **no graphics chip**. It draws every picture in software,
about ten times slower than a school Chromebook's Intel graphics. Its frame rates (3 to 6 frames a second) mean nothing for
the Chromebook. What carries over is the game's own work per frame on the processor, its stutters, the garbage it makes, and
how much it asks the graphics chip to draw. **Whether the Mini holds 30 frames a second with 1 % lows of 27 on the Chromebook
can only be proven on the Chromebook, with the new built-in benchmark (section 6.0).** (Needs Discussion: 9.1)

## 1.0 Summary

| # | Asked for | Result |
|---|-----------|--------|
| 1.1 | Mini draws at 720p | **Done.** The Mini's picture is now drawn at **1280 x 720** at most (the browser stretches it to fill the window). A smaller window is drawn at its own size. Before, a 1366 x 768 Chromebook screen was drawn at about 1067 x 600 (at most 640,000 pixels); now 1280 x 720 (921,600 pixels, **44 % more detail**) |
| 1.2 | Dynamic resolution so the frame rate holds, not the picture | **Done.** When frames run late, the drawn size drops in small steps of 2.5 %, down to **60 % of 720p** (768 x 432); it comes back up one step at a time after a few clean seconds. A weak chip's first start begins at 75 % and climbs (before: it stayed at 60 % for the whole first session) |
| 1.3 | Steady 30 frames a second, even pacing | **Done.** The game draws on every 2nd refresh of a 60 Hz screen (no timer-based limiter: the screen's own refresh clock), and picks the right step on other screens (75 Hz: every 2nd = 37.5; 120 Hz: every 4th = 30; 144 Hz: every 4th = 36). The world now moves by exactly 2/60 s each frame, so motion is even and the car physics does the same two steps every frame |
| 1.4 | 1 % lows of 27 (no frame over about 37 ms) | **Stutter sources found and reduced** (section 3.0): materials re-checked every frame (6 a frame, now 0), the radio's music being composed note by note although Mini's music volume is zero, several car models or job vehicles made in the same frame, the slow-frame guard's own sorting. Main-thread time per frame: median 5.7 to 5.4 ms, 95th percentile 10.3 to 8.9 ms, 99th 15.0 to 13.2 ms, worst 44.3 to 39.5 ms, **while drawing 44 % more pixels**. Proof on the Chromebook: (Needs Discussion: 9.1) |
| 1.5 | Built-in benchmark | **Built.** Pause menu, **"Benchmark (75 s, F9)"**, or **F9** while playing. About 75 seconds: city driving with traffic, a real crash, a run on foot near people. Shows average fps, 1 % low, 0.1 % low, worst frame, internal resolution and **PASS / FAIL**, with a **Copy text** button. Section 6.0 |
| 1.6 | F1 readout with the 1 % low | **Done.** F1 now also shows the 1 % low of the last ten seconds, how many of the last 300 frames were late, and the drawn size (e.g. `1% low 29 fps  late 2/300  drawn 1280x720 of 1280x720`) |
| 1.7 | Mini file size about the same | **14,866,853 bytes** (was 14,842,117: +25 KB of code); zipped **4.34 MB** (was 4.33 MB). Still e-mailable (section 4.4) |
| 1.8 | Light and Full unchanged | Every change is switched on only in the Mini edition (section 3.0, last column) |
| 1.9 | Tests | Pass: boot, firstdrive, r25crash on Mini; carbody.test and realperf.test; pacing and dynres tests. **softbody_game fails on Mini exactly as it does on main** (Mini has soft bodies switched off by design) and fails on the non-Mini lite build as on main too: not caused by this round (Needs Discussion: 9.7). Section 8.0 |

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | The owner's goal: "For the Mini, make the goal for the game to run at 720p at 30 fps on the Chromebooks, a very stable one; the 1 % lows should be 27 fps" |
| 2.2 | Scope | The Mini edition only: its drawn size, frame pacing, frame guard, the stutter sources it meets in normal play, a benchmark the owner can run, the F1 readout |
| 2.3 | Out of scope | Light, Full and HD behaviour; the look itself (no detail was taken away to win time); the Classic look's size (2.6) |
| 2.4 | Assumption | Target machine: school Chromebook or laptop with an Intel Celeron N4020 / N4500 class processor, Intel UHD 600 class graphics, 4 GB, Chrome on ChromeOS, a 60 Hz screen |
| 2.5 | Assumption | A Celeron of that class runs the game's own code about 3 to 4 times slower than the test machine's processor. So 5.4 ms here is roughly 16 to 22 ms there, out of the 33 ms a frame has at 30 frames a second (Needs Discussion: 9.2) |
| 2.6 | Assumption | The Classic look (the lightest one, for machines that cannot hold Modern) keeps its own smaller size: it now also never draws more than 720p, but at half of it (640 x 360) as before. Raising Classic to full 720p would cost it four times the drawing (Needs Discussion: 9.4) |
| 2.7 | Constraint | No graphics chip here; one browser at a time; no new packages; security unchanged (no `unsafe-eval`, the page's rules untouched); original content only; Mini stays small enough to e-mail |

## 3.0 What changed

| # | Change | Why it matters on a Chromebook | Files | Mini only |
|---|--------|-------------------------------|-------|-----------|
| 3.1 | The canvas is never more than 1280 x 720; the browser scales it to the window | 720p whatever the screen or display scaling (a 1920 x 1080 Chromebook at 125 % used to draw its full CSS size). The last full-screen pass and every render target are smaller on big screens | `main.js` | Yes |
| 3.2 | Modern look draws the whole 720p canvas (resolution 100 %, pixel budget 921,600; was 85 % and 640,000) | The goal's 720p | `core/settings.js` | Yes |
| 3.3 | Dynamic resolution floor 60 % of 720p (was 50 % of the smaller picture); "room to go up" is a main thread under 75 % of the frame (was 60 %) | Holds the frame rate first; a Celeron's main thread is often 20 ms, and before, a picture lowered once by a crash never came back | `core/dynres.js` | Yes |
| 3.4 | Weak-chip first start: the dynamic scale starts at 75 % and climbs, instead of the resolution setting being pinned at 60 % for the whole session | The first session gets 720p back when there is room | `core/miniguard.js` | Yes |
| 3.5 | Frame pacing: the most refreshes per frame that still give 30 or more (60 Hz: every 2nd; 75 Hz: every 2nd; 144 Hz: every 4th) | Even frames on every screen; never 25 frames a second on a 75 Hz screen | `render/pacing.js`, `game/game.js` | Yes |
| 3.6 | The world's time step is a whole number of screen refreshes (2/60 s at 30 fps) | Even motion; the car physics does two fixed steps every frame, never one then three | `game/game.js` | Yes |
| 3.7 | One shadow setting per material (a small background sweep, 200 objects a frame, nothing allocated) | About 6 draws a frame made the renderer rebuild a material's program description (about 4 KB of garbage and a little time each) because a car body and its doors, or two prop sets, shared a material but not the "receives shadow" flag. Now 0. The doors and the farthest car copies now take the sun's shadow like the rest of the car | `render/recvshadow.js` (new), `game/game.js` | Yes |
| 3.8 | The radio's band is not composed while the Music volume is zero (Mini holds it at zero) | It made a handful of sound nodes on the game's thread for every note: a burst every beat for a sound nobody hears | `audio/audio.js` | Yes |
| 3.9 | At most one new car-model batch per 12 ms (traffic and parked cars), and near batches kept 20 s unused instead of 40 frames | Two batches made in one frame were one of the slowest frames of a drive (18.7 ms here) | `vehicles/carinst.js` | Yes |
| 3.10 | At most one job vehicle (tow truck, bus...) made per second | Three bays coming into reach together made a 10 ms frame here | `game/jobs.js` | Yes |
| 3.11 | The frame guard looks at its 1 % low twice a second, not every frame; the corner frame counter makes no garbage and touches the page only when its text changes | Small steady savings | `core/miniguard.js`, `game/game.js` | Yes |
| 3.12 | The built-in benchmark and its results panel | The owner can measure the Chromebook | `game/minibench.js` (new), `game/game.js` | Yes |
| 3.13 | F1 shows the 1 % low, late frames and the drawn size | Live check while playing | `game/game.js` | Yes |
| 3.14 | Checked and found fine already: shaders are all compiled during loading (118 programs, **no new one** in 75 s of play, before and after); one new texture in play; city streaming's longest single step 6.5 ms, within its budget | Nothing to fix there | — | — |

## 4.0 Before and after (test machine)

### 4.1 How it was measured

The same course in both builds: the benchmark's own route (section 6.2), 4 s of settling then 71 s of game time (drive 38 s,
crash 7 s, walk 26 s), every frame 1/30 s of game time so both builds cover exactly the same ground, window 1366 x 768,
the frame guard held at the full picture so both builds draw at their own normal size. "Before" is main `2769eee`, which
has no benchmark: the test puts the same benchmark file into the page. Tool: `web/test/r29mini.mjs`; results:
`web/test/r29perf/before-1366.json` and `after-1366.json`.

### 4.2 Main thread (the game's code and its drawing calls), milliseconds per frame, 2,131 frames

| # | Measure | Before | After | Change |
|---|---------|--------|-------|--------|
| 4.2.1 | Picture drawn | 820 x 461 on this machine (about 1067 x 600 on a Chromebook) | **1280 x 720** | +44 % pixels vs the Chromebook's before |
| 4.2.2 | Median frame | 5.7 | **5.4** | -5 % |
| 4.2.3 | Mean | 6.31 | **5.83** | -8 % |
| 4.2.4 | 95th percentile | 10.3 | **8.9** | -14 % |
| 4.2.5 | 99th percentile (the "1 % low" frames) | 15.0 | **13.2** | -12 % |
| 4.2.6 | Worst frame | 44.3 | **39.5** | -11 % |
| 4.2.7 | Frames over 37 ms | 2 | **1** | |
| 4.2.8 | Stutters (over 2.5 x the median) | 6 | 6 | same count, shorter |
| 4.2.9 | Material programs rebuilt per frame | 6.0 | **0** | `web/test/r29flip.mjs` |
| 4.2.10 | Garbage per frame | 340 KB | **317 KB** | -7 % |
| 4.2.11 | Draw calls per frame (mean / most) | 105 / 167 | 106 / 167 | same |
| 4.2.12 | Triangles per frame | 254 k | 253 k | same |
| 4.2.13 | Shader programs (at start / new in play) | 118 / 0 | 118 / 0 | none compiled in play |

The test machine's own frame rate (software drawing): before 5.6 fps at 820 x 461, after 3.0 fps at 1280 x 720. That is
the software renderer filling 2.4 times the pixels; it says nothing about the Chromebook, whose graphics chip does this work.

### 4.3 What the slowest frames still are (after; main thread here, expect 3 to 4 times longer on a Celeron)

| # | Frame | Main part | Note |
|---|-------|-----------|------|
| 4.3.1 | 39.5 ms, drive | weather 30.4 | one frame; most likely a memory clean-up (garbage collection) landing in the weather step (Needs Discussion: 9.3) |
| 4.3.2 | 25.3 ms, the crash | vehicle physics 13.2 | the impact frame itself; 18.6 to 21.8 ms for the two after it (dents) |
| 4.3.3 | 26.9 ms, drive | drawing 21.2 | a view with much more in it |
| 4.3.4 | 20 to 24 ms | drawing, people, job vehicles, car visuals | single frames |

### 4.4 Size

| # | File | Before | After |
|---|------|--------|-------|
| 4.4.1 | `SBS-SandboxSimulator-Mini.html` | 14,842,117 bytes | 14,866,853 bytes |
| 4.4.2 | Zipped (deflate, best) | 4,328,470 bytes | 4,337,005 bytes |

## 5.0 Pictures (same place, same view)

| # | Picture | File |
|---|---------|------|
| 5.1 | Before: the benchmark's start, 820 x 461 drawn on this machine | `web/test/shots/r29mini/before-start.jpg` |
| 5.2 | After: the same view at 1280 x 720 | `web/test/shots/r29mini/after-start.jpg` |
| 5.3 | After: the results panel at the end of the benchmark (numbers are this machine's software drawing) | `web/test/shots/r29mini/after-start-results.jpg` |

The look is unchanged; the after picture is sharper (more pixels). The one visible difference by design: car doors and the
farthest car copies now take the sun's shadow like the rest of the car (3.7).

## 6.0 Running the benchmark on the Chromebook

### 6.1 Steps

| # | Step |
|---|------|
| 6.1.1 | Copy `play/SBS-SandboxSimulator-Mini.html` from this branch onto the Chromebook (e-mail or USB) and open it in Chrome |
| 6.1.2 | Plug the Chromebook into power (on battery ChromeOS may slow the processor). Close other tabs and apps |
| 6.1.3 | Use Chrome full screen (the full-screen key, or F11 on a laptop keyboard) so the window is the whole screen |
| 6.1.4 | Click **New game** (or Continue) and play for **about 2 minutes first**: drive around Downtown. The game's frame guard learns the machine in the first minute, and the first start lays down the island's painted textures |
| 6.1.5 | Press **F9** (or Esc, then **Benchmark (75 s, F9)** in the pause menu). Take hands off the keyboard and mouse |
| 6.1.6 | Wait about 75 seconds: the car drives itself through the city, crashes, then the player runs along the pavement |
| 6.1.7 | The **Benchmark results** panel opens. Click **Copy text** and paste it into an e-mail or message. A phone photo of the panel also works |
| 6.1.8 | Please run it **three times** (the **Run again** button) and send all three, so one odd run does not decide |
| 6.1.9 | Optional: press **F1** during normal play and send a photo of the corner readout after a few minutes of driving |

### 6.2 What the benchmark does

| # | Part | Seconds | What happens |
|---|------|---------|--------------|
| 6.2.1 | Settle | 4 | the car is put on the new game's start lane in Downtown at noon; not counted |
| 6.2.2 | Drive | 38 | follows the road plan through the city with traffic and people; cars right in front are cleared so every run is the same |
| 6.2.3 | Crash | 7 | turns into the nearest traffic car ahead, or into the kerb side, at full throttle |
| 6.2.4 | Walk | 26 | the player gets out and runs along the pavement near the people |

### 6.3 What to send back, and what each number means

| # | Number in the text | Meaning | Goal |
|---|--------------------|---------|------|
| 6.3.1 | First line, PASS or FAIL | both goals below met | PASS |
| 6.3.2 | Average | frames a second over the 71 s | 30 (29.5 or more counts) |
| 6.3.3 | 1% low | the frame rate of the slowest 1 % of frames (their average time) | **27 or more** |
| 6.3.4 | 0.1% low, worst frame | the very slowest moments | for diagnosis |
| 6.3.5 | Late (over 37 ms) | frames slower than 27 a second | as few as possible (under about 20 of 2,130) |
| 6.3.6 | CPU per frame | the game's own work on the processor, average and 99th percentile | under 33 ms; ideally under 25 |
| 6.3.7 | Internal resolution | the size the scene was drawn at, at the end and at its lowest | 1280 x 720 ideally; down to 768 x 432 is the guard at work |
| 6.3.8 | Frame guard | lowest scale, quality steps taken | 0 steps ideally |
| 6.3.9 | By part | drive, crash, walk separately | shows which part is slow |
| 6.3.10 | Graphics, Browser | the chip and Chrome version | to know the machine |

### 6.4 What happens next, by result

| # | Result | Next step |
|---|--------|-----------|
| 6.4.1 | PASS, internal resolution 1280 x 720 | done: 720p at 30 |
| 6.4.2 | PASS, resolution lower than 720p | the frame rate holds by drawing smaller; decide whether that is acceptable or whether some detail should go instead (Needs Discussion: 9.5) |
| 6.4.3 | FAIL, CPU 99th over about 33 ms | the processor is the limit: lighter traffic, people or simulations for Mini |
| 6.4.4 | FAIL, CPU low but frames late | the graphics chip is the limit even at 60 %: cheaper shading or the Classic look |

## 7.0 How the pieces fit (plain words)

| # | Piece | What it does |
|---|-------|--------------|
| 7.1 | Pacing | waits for every second refresh of the screen, then draws: 30 frames a second, each on screen for exactly 33.3 ms |
| 7.2 | Even step | the world moves 33.3 ms of time every frame, never a jittery 32 or 35 |
| 7.3 | Dynamic resolution | a frame later than 37 ms (slower than 27 a second) is a warning; two in a second and the drawn size drops 5 to 7.5 %; after 4 clean seconds with room it rises 2.5 % |
| 7.4 | Frame guard | when the size is already at 60 % and frames are still late: effects, trees, draw distance, shadows, then fewer people and cars, as before |
| 7.5 | Classic look | if even all of that cannot hold 27 a second for 30 s on the first start, the lightest look is chosen for the next start (as before) |

## 8.0 Tests

### 8.1 Run on the Mini build

| # | Test | Result |
|---|------|--------|
| 8.1.1 | boot | pass (title screen in 19.8 s on the final build) |
| 8.1.2 | firstdrive | pass (exit 0) |
| 8.1.3 | r25crash | pass (crash frames 1.6, 0.6, 0.4 ms) |
| 8.1.4 | softbody_game | **fails, as on main**: on Mini "the player car was not promoted" (Mini forces soft bodies off; main's Mini fails identically); on the lite build "the car did not reach the wall" (main's lite build fails identically: 3.69 m from the wall on main, 5.25 m here, the same check) (Needs Discussion: 9.7) |
| 8.1.5 | carbody.test (node) | pass: "all checks pass" |
| 8.1.6 | realperf.test (node) | pass (exit 0; 121 of 125 cars within bounds, the same as main) |
| 8.1.7 | pacing.test (node, with new Mini checks for 50 to 240 Hz screens) | pass |
| 8.1.8 | dynres.test (node) | pass |
| 8.1.9 | r29mini course, before and after | section 4.0 |

### 8.2 Size

See 4.4. The playable copy is `play/SBS-SandboxSimulator-Mini.html` (rebuilt from this branch).

## 9.0 Open questions

| # | Question | Detail |
|---|----------|--------|
| 9.1 | Does the Chromebook reach 30 / 27? (Needs Discussion) | Not provable here. The benchmark (6.0) answers it; please send three runs |
| 9.2 | Is the processor fast enough? (Needs Discussion) | The main thread's 99th percentile is 13.2 ms here. At 3 to 4 times slower that is 40 to 53 ms on a Celeron N4020, over the 37 ms line. The guard's processor steps (fewer people and cars, half-rate simulations) exist for this; the benchmark's "CPU per frame" line will show it |
| 9.3 | Garbage collection (Needs Discussion) | 317 KB of garbage a frame remains, most of it inside the 3D library's uniform uploads (numbers handed to the graphics driver) and the weather simulation. Each clean-up is usually 1 to 3 ms, sometimes longer. Reducing it further means changes inside the 3D library or the weather code |
| 9.4 | Classic look at 720p? (Needs Discussion) | Classic stays at half of 720p (2.6). Should it be raised, given it is the fallback for the weakest machines? |
| 9.5 | Resolution versus detail (Needs Discussion) | If the Chromebook holds 30 only at 60 to 80 % of 720p, should the game instead drop sun shadows or bloom to keep the full 720p? |
| 9.6 | The crash in the benchmark (Needs Discussion) | On this machine the crash was into the kerb side every time (the traffic ahead had been cleared). It is a real crash with dents; if a car-into-car crash is wanted, the course can place a parked car on the route |
| 9.7 | softbody_game on Mini (Needs Discussion) | The test expects the player's car to be a soft body. Mini forces soft bodies off, so it cannot pass on Mini, and failed the same way before this round. On the non-Mini build it fails one later check on main as well. Should it be dropped from the Mini test list, or should the lite-build failure be looked at in a separate round? |

## 10.0 Files

| # | File | What |
|---|------|------|
| 10.1 | `web/src/game/minibench.js` | the built-in benchmark (new) |
| 10.2 | `web/src/render/recvshadow.js` | one shadow flag per material (new) |
| 10.3 | `web/src/main.js`, `core/settings.js`, `core/dynres.js`, `core/miniguard.js` | 720p canvas, pixel budget, dynamic resolution, first start |
| 10.4 | `web/src/render/pacing.js`, `game/game.js` | pacing, even step, F1, benchmark menu button, sweep |
| 10.5 | `web/src/audio/audio.js`, `vehicles/carinst.js`, `game/jobs.js` | radio at zero volume, car batches, job vehicles |
| 10.6 | `web/test/r29mini.mjs` | the course measured in any build (`--alloc`, `--prof <part>`, `--shot`) |
| 10.7 | `web/test/r29flip.mjs` | counts materials whose program is looked up again each frame |
| 10.8 | `web/test/r29perf/*.json` | before, after and allocation results |
| 10.9 | `web/test/shots/r29mini/*.jpg` | pictures |
| 10.10 | `play/SBS-SandboxSimulator-Mini.html` | the playable Mini, rebuilt |
