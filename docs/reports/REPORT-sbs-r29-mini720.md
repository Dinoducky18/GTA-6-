# SBS - Sandbox Simulator: round 29, Mini at 720p and 30 frames a second, and a Retro look

Branch `sbs-r29-mini720`, started from main at `2769eee` (round 28b; main had nothing newer when this was finished). No pull
request was opened and main was not touched. Written for the owner in plain language: tables first, decimal numbering, every
open item flagged `(Needs Discussion)`.

**Target machines:** Windows school laptops: the **Dell Latitude 3190** (Intel Pentium N5000 / Celeron N4100-N4120 class,
Intel UHD 605 / 600 graphics, 4 GB) and the newer Cobb County Lenovo school laptops (model not known yet; assumed a similar
Intel N-series with Intel UHD graphics), in Chrome or Edge. **Owner's measurement:** about **22 frames a second** on the
round 28b Mini at its lowest settings on the 3190.

**The most important limit of this report:** the test machine has **no graphics chip** and draws every picture in software.
Its frame rates mean nothing for the laptop. What carries over is the game's own work per frame on the processor, its
stutters, its garbage, and how much it asks the graphics chip to draw (draw calls, triangles, pixels). **Only the built-in
benchmark on the laptop can prove 30 frames a second with 1 % lows of 27** (section 6.0). (Needs Discussion: 9.1)

## 1.0 Summary

| # | Asked for | Result |
|---|-----------|--------|
| 1.1 | Mini draws at 720p | **Done.** The Modern look draws at **1280 x 720** at most, stretched by the browser to the window (before: about 1067 x 600 on a 1366 x 768 screen) |
| 1.2 | Dynamic resolution holds the frame rate | **Done.** Late frames lower the drawn size in 2.5 % steps, down to **half of 720p (640 x 360)**; it comes back one step at a time |
| 1.3 | Steady 30, even pacing | **Done.** Every 2nd refresh of a 60 Hz screen (the screen's own clock, no timer), the right step on other screens; the world moves exactly 2/60 s each frame |
| 1.4 | 1 % lows of 27: stutter sources | **Reduced** (section 3.0). Modern's main-thread time per frame: median 5.7 to 5.8 ms (the same within this machine's noise), 95th percentile 10.3 to 9.5, 99th 15 to 13.7, worst 44.3 to **24.2**, frames over 37 ms 2 to 0, **while drawing 44 % more pixels** |
| 1.5 | A Mini-only **Retro** look | **Built.** Settings, Picture, **Mini look: "Retro (fastest)"**. The game is drawn at **480 x 270** (or 640 x 360, Settings "Retro pixel size") and stretched with big square pixels, in a 512-colour palette with an ordered dither, simple lighting, no shadows or effects, a 170 m view in haze. Its cost: main thread median **1.9 ms** (Modern 5.8), 99th percentile 5.5 (Modern 13.7), 51 draw calls (Modern 102), 101 k triangles (Modern 252 k), 129,600 pixels (Modern 921,600). Pictures 5.2 and 5.3 |
| 1.6 | Retro chosen automatically when needed | **Done.** A benchmark whose 1 % low is under 27 picks Retro for the next start; the frame guard's own last resort (all steps taken, still under 27 for 30 s, on a first start) now picks Retro instead of Classic |
| 1.7 | What a UHD 600 cannot afford, cut in Modern | **Done** (3.16): bloom 3 to 2 levels, street lamps lighting the road 4 to 2 and extra night lights 4 to 2 (each light is paid at every pixel), near trees with cut-out leaves 45 to 35 m, props 50 to 40 m, dynamic resolution allowed down to 50 % |
| 1.8 | Built-in benchmark, both looks | **Built.** F9, or the pause menu's "Benchmark (75 s, F9)". PASS / FAIL, average, 1 % and 0.1 % lows, worst frame, internal resolution, the look, **and the last result of each other look on the same laptop**, with a Copy button |
| 1.9 | F1 readout with the 1 % low | **Done** |
| 1.10 | Which look will reach 30 / 27 on the 3190? | **Honest expectation:** Modern at 720p **will not** on a 22 fps baseline: it can only hold 30 by drawing at 50-70 % of 720p, and its 1 % lows will be borderline. **Retro is the look expected to hold 30 with 1 % lows of 27**: it asks the graphics chip for one seventh of Modern's pixels with cheap shading, 50 % of the draw calls and 40 % of the triangles, and its processor time is 34 % of Modern's (section 4.0). Proof: the benchmark (Needs Discussion: 9.1) |
| 1.11 | Size, Light/Full untouched | Mini 14,870,282 bytes (main 14,842,117), 4.34 MB zipped (main 4.33 MB). Every change is switched on only in the Mini edition |
| 1.12 | Tests | Pass: boot, firstdrive, r25crash (Mini), carbody.test, realperf.test, pacing and dynres tests. softbody_game fails on Mini exactly as on main (Mini has no soft bodies by design) (Needs Discussion: 9.7). Section 8.0 |

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | "For the Mini, make the goal for the game to run at 720p at 30 fps ... a very stable one; the 1 % lows should be 27 fps." If the normal look cannot, a Mini-only look between today's Mini and a pixel game |
| 2.2 | Scope | The Mini edition only: drawn size, frame pacing, the frame guard, stutter sources, a Retro look, a benchmark, the F1 readout |
| 2.3 | Out of scope | Light, Full and HD (a separate graphics session works on them); the Classic look is unchanged apart from the 720p limit |
| 2.4 | Assumption | A Celeron N4100 / Pentium N5000 runs the game's code about 3 to 4 times slower than the test machine: 5 ms here is about 15 to 20 ms there, out of the 33 ms a frame has at 30 a second (Needs Discussion: 9.2) |
| 2.5 | Assumption | The owner's 22 fps was the graphics chip's limit (Modern look, about 1067 x 600). Pixels then decide most of the frame rate: round 28 found a quarter of the pixels gave 2.1 times the frame rate |
| 2.6 | Constraint | No graphics chip here; one browser at a time; no new packages; security unchanged; original content; Mini small enough to e-mail |

## 3.0 What changed (all Mini only)

| # | Change | Why | Files |
|---|--------|-----|-------|
| 3.1 | Canvas at most 1280 x 720, stretched by the browser | 720p on every screen and display scaling; smaller targets on big screens | `main.js` |
| 3.2 | Modern draws the whole 720p canvas (100 %, 921,600 pixels; was 85 % with at most 640,000) | The goal's 720p | `core/settings.js` |
| 3.3 | Dynamic resolution down to 50 % of 720p; "room to go up" is a main thread under 75 % of the frame (was 60 %) | Frame rate first; a picture lowered once came back never on a slow processor | `core/dynres.js` |
| 3.4 | Weak-chip first start: the dynamic scale starts at 75 % and climbs (was: the setting pinned at 60 % all session) | | `core/miniguard.js` |
| 3.5 | Pacing: the most refreshes per frame that still give 30 or more (60 Hz every 2nd, 75 Hz every 2nd, 120 Hz every 4th, 144 Hz every 4th) | Even frames; never 25 a second on a 75 Hz screen | `render/pacing.js`, `game/game.js` |
| 3.6 | World step = whole screen refreshes | Even motion; car physics does the same 2 steps every frame | `game/game.js` |
| 3.7 | One shadow flag per material (small background sweep) | 6 draws a frame rebuilt a material's program description; now 0 | `render/recvshadow.js` (new) |
| 3.8 | Radio band not composed at zero Music volume (Mini's setting) | A burst of new sound nodes every beat, for nothing heard | `audio/audio.js` |
| 3.9 | One new car-model batch per 12 ms; near batches kept 20 s | Two in one frame: 18.7 ms here | `vehicles/carinst.js` |
| 3.10 | One job vehicle made per second | Three at once: 10 ms here | `game/jobs.js` |
| 3.11 | Guard's 1 % low twice a second; corner counter without garbage | Small steady savings | `core/miniguard.js`, `game/game.js` |
| 3.12 | **Retro look**: Classic's simple materials, canvas 480 x 270 (or 640 x 360) stretched with square pixels, 8 levels a colour channel with a 4 x 4 ordered dither in the last pass, no dynamic resolution (pixels stay square), 170 m view | The fastest look | `core/mini26.js`, `core/edition.js`, `core/settings.js`, `render/grade.js`, `main.js` |
| 3.13 | Settings, Picture: "Mini look" (Modern, Classic, Retro) in every look (Classic had no way back before), "Retro pixel size" | | `game/game.js` |
| 3.14 | Automatic Retro: benchmark 1 % low under 27, or the guard's last resort | | `game/minibench.js`, `core/miniguard.js` |
| 3.15 | Benchmark and F1 | | `game/minibench.js` (new), `game/game.js` |
| 3.16 | Modern trims for UHD 600: bloom 2 levels (was 3), road lamps 2 (was 4), extra night lights 2 (was 4), near trees 35 m (was 45), props 40 m (was 50) | Fill rate and overdraw: every light is paid at every pixel at night; cut-out leaves are drawn over each other | `core/settings.js` |
| 3.17 | Checked, fine already: all shaders compiled while loading (none compiled in play), one texture uploaded in play | | — |

## 4.0 Measurements (test machine)

### 4.1 How

The benchmark's own course (6.2) in every build: 4 s settle, then 71 s of game time (drive 38, crash 7, walk 26), every frame
1/30 s of game time so all runs cover the same ground, window 1366 x 768, frame guard held at the full picture. "Before" is
main `2769eee` with the same benchmark file put into the page. Tool `web/test/r29mini.mjs`; results in `web/test/r29perf/`.

### 4.2 Main thread (game code and drawing calls), ms per frame, and what the graphics chip is asked to draw

| # | Measure | Before (main, Modern) | After, Modern | After, Retro |
|---|---------|------------------------|---------------|--------------|
| 4.2.1 | Picture drawn | 820 x 461 here (about 1067 x 600 on the laptop) | 1279 x 720 | 480 x 270 |
| 4.2.2 | Pixels drawn (laptop) | about 640,000 | 921,600 | 129,600 |
| 4.2.3 | Median frame, ms | 5.7 | 5.8 | 1.9 |
| 4.2.4 | Mean, ms | 6.31 | 6.1 | 2.1 |
| 4.2.5 | 95th percentile, ms | 10.3 | 9.5 | 3.6 |
| 4.2.6 | 99th percentile (the 1 % low frames), ms | 15 | 13.7 | 5.5 |
| 4.2.7 | Worst frame, ms | 44.3 | 24.2 | 21.6 |
| 4.2.8 | Frames over 37 ms | 2 | 0 | 0 |
| 4.2.9 | Stutters (over 2.5 x the median) | 6 | 5 | 1 |
| 4.2.10 | Material programs rebuilt a frame | 6.0 | 0 | 0 |
| 4.2.11 | Garbage a frame, KB | 340 | 310 | 202 |
| 4.2.12 | Draw calls (mean / most) | 105 / 167 | 102 / 165 | 51 / 68 |
| 4.2.13 | Triangles a frame | 254 k | 252 k | 101 k |
| 4.2.14 | Shader programs (none new in play) | 118 | 118 | 109 |

Software drawing speed on this machine, for reference only: before 5.6 (at 820 x 461) fps, Modern 3.0 (at 1280 x 720) fps, Retro 25.6 (at 480 x 270) fps.
The ratio Retro / Modern (about 8.6 times) is mostly the pixels and their shading, which is also what limits the UHD 600.

### 4.3 Slowest frames left

| # | Look | Frame | Main part |
|---|------|-------|-----------|
| 4.3.1 | Modern | 24.2 ms, crash 1.1 s | vehicle physics 12.8, draw 5.7 |
| 4.3.2 | Modern | 22.7 ms, drive 36.7 s | audio 11.1, draw 9.9 |
| 4.3.3 | Modern | 22.2 ms, drive 9.5 s | ready parked 7.9, draw 7.5 |
| 4.3.4 | Modern | 20.6 ms, drive 18.6 s | terrain 10.9, draw 6.8 |
| 4.3.5 | Retro | 21.6 ms, drive 23.4 s | WeatherGame 8.5, draw 7.7 |

## 5.0 Pictures (same place at the benchmark's start)

| # | Picture | File |
|---|---------|------|
| 5.1 | Before (main), Modern | `web/test/shots/r29mini/before-start.jpg` |
| 5.2 | After, Modern at 1280 x 720 | `web/test/shots/r29mini/modern-start.jpg` |
| 5.3 | After, Retro at 480 x 270 (the same start lane; Retro's car faces the other way because its route from the start differs) | `web/test/shots/r29mini/retro-start.jpg` |
| 5.4 | The results panel (first version: the panel now also names the look and the other looks' last results) | `web/test/shots/r29mini/after-start-results.jpg` |

## 6.0 Running the benchmark on the laptop

### 6.1 Steps (Dell Latitude 3190 or the Lenovo)

| # | Step |
|---|------|
| 6.1.1 | Copy `play/SBS-SandboxSimulator-Mini.html` from this branch to the laptop and open it in **Chrome or Edge** (write down which) |
| 6.1.2 | **Plug in the charger.** Set the Windows power mode to **"Best performance"** (Windows 11: Settings, System, Power & battery, Power mode; Windows 10: click the battery icon and drag the slider to Best performance). On battery Windows slows the processor |
| 6.1.3 | Close other programs and tabs. Press **F11** for full screen |
| 6.1.4 | Click **New game** (or Continue) and drive around for **about 2 minutes** first (the first start paints the textures and the frame guard learns the laptop) |
| 6.1.5 | Press **F9** (or Esc, then **Benchmark (75 s, F9)**). Hands off for 75 seconds |
| 6.1.6 | When the **Benchmark results** panel opens, click **Copy text** and paste it into an e-mail. Do this **three times** (**Run again**) |
| 6.1.7 | **Then the Retro look:** Esc, Settings, Picture, **Mini look: "Retro (fastest)"**, reload the page (F5), play 1 minute, F9 three times, copy each. (If a benchmark's 1 % low was under 27, the game has already chosen Retro for the next start: just reload) |
| 6.1.8 | The text of each run also lists the other looks' last results on that laptop, so the final copy has both looks |
| 6.1.9 | Optional: Retro at 640 x 360 (Settings, "Retro pixel size"), three more runs |

### 6.2 The course

| # | Part | Seconds | What happens |
|---|------|---------|--------------|
| 6.2.1 | Settle | 4 | the car is put on the new game's start lane at noon; not counted |
| 6.2.2 | Drive | 38 | it follows the roads through the city with traffic and people |
| 6.2.3 | Crash | 7 | into the nearest traffic car ahead, or the kerb side, at full throttle |
| 6.2.4 | Walk | 26 | the player gets out and runs along the pavement near people |

### 6.3 The numbers to send

| # | In the text | Meaning | Goal |
|---|-------------|---------|------|
| 6.3.1 | First line | PASS or FAIL, and the look | PASS |
| 6.3.2 | Average | frames a second | 30 (29.5 counts) |
| 6.3.3 | 1% low | frame rate of the slowest 1 % of frames | **27 or more** |
| 6.3.4 | 0.1% low, worst frame | the very slowest moments | for diagnosis |
| 6.3.5 | Late (over 37 ms) | frames slower than 27 a second | under about 20 of 2,130 |
| 6.3.6 | CPU per frame | the game's own work on the processor | under 33 ms; ideally under 25 |
| 6.3.7 | Internal resolution | the drawn size at the end and lowest | Modern 1280 x 720 ideally; Retro 480 x 270 |
| 6.3.8 | Frame guard | lowest scale, steps taken | 0 steps ideally |
| 6.3.9 | By part | drive, crash, walk | which part is slow |
| 6.3.10 | Earlier run, other look | the other look's last result on this laptop | both looks in one copy |

### 6.4 What happens next

| # | Result | Next step |
|---|--------|-----------|
| 6.4.1 | Modern PASS at 1280 x 720 | done |
| 6.4.2 | Modern PASS below 720p | 30 holds by drawing smaller; keep, or trade detail for size (Needs Discussion: 9.5) |
| 6.4.3 | Modern FAIL, Retro PASS | Retro becomes the laptop's look (the game already picks it) |
| 6.4.4 | Retro FAIL with CPU 99th over 33 ms | the processor is the limit: fewer cars and people for Mini |
| 6.4.5 | Retro FAIL with CPU low | the graphics chip even at 480 x 270: unexpected; send the text |

## 7.0 Which look for the 3190 (honest view)

| # | Look | Pixels drawn | Expected on a 22 fps baseline |
|---|------|--------------|-------------------------------|
| 7.1 | Modern 720p | 921,600 (44 % more than the 22 fps build) | about 15 to 18 fps at full 720p; 30 only near half of 720p (dynamic resolution), with borderline 1 % lows |
| 7.2 | Classic | 230,400 (640 x 360) with full-size passes | likely near 30; lows uncertain |
| 7.3 | **Retro 480 x 270** | **129,600**, cheap shading, half the draw calls | **expected 30 with 1 % lows of 27 or better** |
| 7.4 | Retro 640 x 360 | 230,400 | likely 30; a little less margin |

## 8.0 Tests

| # | Test | Result |
|---|------|--------|
| 8.1 | boot (Mini) | pass (title screen in 19.6 s, final build) |
| 8.2 | firstdrive (Mini) | pass (exit 0) |
| 8.3 | r25crash (Mini) | pass (crash frames 1.6, 0.6, 0.4 ms) |
| 8.4 | softbody_game | fails as on main: on Mini "the player car was not promoted" (soft bodies off by design); on the lite build "the car did not reach the wall", on main too (Needs Discussion: 9.7) |
| 8.5 | carbody.test, realperf.test (node) | pass (realperf: 121 of 125 cars within bounds, as main) |
| 8.6 | pacing.test (new Mini checks, 50 to 240 Hz), dynres.test | pass |
| 8.7 | Retro look in the browser | the whole course runs with no page error; picture 5.3 |

Size: 14,870,282 bytes (main 14,842,117), 4.34 MB zipped (main 4.33 MB).

## 9.0 Open questions

| # | Question | Detail |
|---|----------|--------|
| 9.1 | Do the laptops reach 30 / 27? (Needs Discussion) | Not provable here: please send the benchmark texts (6.1), both looks |
| 9.2 | Processor headroom (Needs Discussion) | Modern's 99th percentile main-thread time here, times 3 to 4, is close to or over the 37 ms line on a Celeron N4100; Retro's is well under. The benchmark's CPU line will tell |
| 9.3 | Garbage (Needs Discussion) | 200 to 320 KB a frame remains, mostly inside the 3D library's uniform uploads and the weather simulation; each clean-up is usually 1 to 3 ms |
| 9.4 | Retro's look (Needs Discussion) | Is 480 x 270 with 512 colours the right "in between"? Easy to tune: pixel size (Settings), the number of colour levels (one number in `render/grade.js`), the dither |
| 9.5 | Resolution or detail (Needs Discussion) | If Modern holds 30 only below 720p, drop shadows or bloom instead to keep 720p? |
| 9.6 | Lenovo model (Needs Discussion) | Unknown; the same benchmark applies |
| 9.7 | softbody_game on Mini (Needs Discussion) | Cannot pass on Mini (no soft bodies by design) and failed the same way before this round; drop it from the Mini list? |
| 9.8 | Not done for Retro | Earlier low-detail models and vertex lighting: the pixel size already removes most of their cost; left for later if the benchmark asks for it |

## 10.0 Files

| # | File | What |
|---|------|------|
| 10.1 | `web/src/game/minibench.js` | the benchmark (new) |
| 10.2 | `web/src/render/recvshadow.js` | one shadow flag per material (new) |
| 10.3 | `web/src/core/mini26.js`, `core/edition.js`, `render/grade.js` | the Retro look |
| 10.4 | `web/src/main.js`, `core/settings.js`, `core/dynres.js`, `core/miniguard.js`, `render/pacing.js`, `game/game.js` | 720p, pacing, guard, settings, F1 |
| 10.5 | `web/src/audio/audio.js`, `vehicles/carinst.js`, `game/jobs.js` | stutter sources |
| 10.6 | `web/test/r29mini.mjs`, `web/test/r29flip.mjs` | measuring tools (`--look`, `--alloc`, `--prof`, `--shot`, `--shotonly`) |
| 10.7 | `web/test/r29perf/*.json`, `web/test/shots/r29mini/*.jpg` | results and pictures |
| 10.8 | `play/SBS-SandboxSimulator-Mini.html` | the playable Mini |
