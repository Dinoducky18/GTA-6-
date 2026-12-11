# Round 28 — Performance (branch `sbs-r28-perf`)

**Verdict in one line:** the repeated stutters while driving through the city are fewer and shorter on Light and Full. On Light the worst frame went from 99 ms to 42 ms. The cause was round 26's own crash-readying work, which is now split into small steps. On this test machine Mini Modern is limited by its graphics shading, not by the game's code. Nothing done here makes Mini Modern reach 27 frames a second, and that cannot be proven without the real laptop **(Needs Discussion, 9.1)**.

> This machine has **no graphics chip**: every picture is drawn in software (SwiftShader). Frame rates here are far below a real laptop's. The measures that carry over are the game's own script time, draw calls and triangles. Script times are "stepped" (each frame is 1/60 s of game time), as in earlier rounds.

## 1.0 Summary

| # | Goal (owner's brief) | Result |
|---|---|---|
| 1.1 | Mini Modern holds 27 fps on a Dell 3120 class laptop | **Not proven.** Measured where Mini's time goes (section 3). Its script is light (median 1.9 ms). Its drawing is limited by per-pixel shading: a quarter of the pixels gives 2.1× faster frames, while switching shadows off entirely saves 32 draw calls but no time. A cheaper lighting model was tried, gained nothing, and was taken out. Two existing features already cover this: the frame guard's resolution steps, and the automatic fallback to the Classic look **(Needs Discussion, 9.1)** |
| 1.2 | Cut worst frames everywhere | **Done for the biggest repeated cause.** The "soft body" spikes (16–20 a run, up to 46 ms) were round 26's parked-car readying. Now 4–11 a run, mostly under 25 ms. Light: worst frame 99 → 42 ms, 0.1 % low 74.6 → 42.1 ms. Rentals no longer appear several in one frame (Mini 23 → 15 ms) |
| 1.3 | Faster first start | **No measurable gain.** Mini compiles 10 fewer shader programs (128 → 118). Its start stays about 21 s here (target 20 s), within this machine's ±1 s noise. Shader compiling is 7.4 s of it, one program after another. Real Chrome on Windows compiles in parallel, so the laptop is likely faster **(Needs Discussion, 9.3)** |
| 1.4 | Light and Full the same treatment | Done: every change applies to every edition |
| 1.5 | Round 27 car bodies, 1.5× denser | Checked: their cost does not show in the driving numbers. The bodies are grown in the worker. Garbage from new wheel shapes is down about 50 KB a frame (4.4) |
| 1.6 | Picture | Unchanged: before/after pictures are identical (section 6) |

## 2.0 Purpose, Scope, Assumptions, Constraints

| # | Item | Text |
|---|---|---|
| 2.1 | Purpose | "Optimize every version and fix all the glitches": make every edition run smoother, with no worse picture |
| 2.2 | Scope | Frame-time spikes, garbage per frame, start-up programs, and Mini Modern's drawing cost. Cars, people and buildings were other sessions' areas: only the car code that spikes was touched (readying, tyres) |
| 2.3 | Assumptions | Script-time spikes measured here appear on real machines too, about 2–4 times longer on a Celeron. Drawing-time differences on SwiftShader do not map one-to-one to an Intel UHD 600 |
| 2.4 | Constraints | No graphics chip. One browser at a time. No new packages. Same security settings. This machine's numbers move ±10–20 % between identical runs, so Full/High was run twice each way |

## 3.0 What was found

| # | Finding | How it was measured |
|---|---|---|
| 3.1 | Mini Modern (guard held at full picture, 960×540): 238 ms a frame, 125 draw calls, 340k triangles. Shadows are 34 calls and 107k triangles | `r28render.mjs`, `r28shadowwho.mjs` |
| 3.2 | Where that time goes: flat colour instead of the materials 60 ms; a plain lit material 149 ms; the game's materials 235 ms. Shadows off: no change in time. A quarter of the pixels: 112 ms. **The time is in per-pixel shading** | `r28render.mjs --eval` (switches one thing off) |
| 3.3 | A lighter lighting model for Mini (cheaper highlight; sharp sky reflection only on smooth surfaces) measured 233 vs 235 ms: no gain, so it was **reverted** | same |
| 3.4 | On Light and Full, the "soft body" part's spikes were not soft bodies. They came from round 26's `readyParked`: (a) the first time a car model was readied, all its wheels, suspension and weld tables were built in one go, up to 73 ms; (b) a "standby" car (13–49 ms to make) was made and thrown away again and again for every parked car beside the road | own timers per step (`game.js`, `collide.js`) |
| 3.5 | Building a new wheel shape left about 1 MB of garbage per wheel (small temporary arrays) | `drive_stutter.mjs --alloc` |
| 3.6 | Rentals (bikes, boats, planes) coming into range were all built in the same frame, up to 29 ms | Mini stutter run |
| 3.7 | The countryside "250–300 ms drawing" frames of earlier reports: on this run, one spot where the test car was stuck facing 1.2 million triangles. That is a software-drawing view cost, not an upload hitch | `drive_stutter.json` slow list |
| 3.8 | In steady play no material has its shader program looked up again. The remaining `getParameters` garbage is the first draw of newly streamed objects | counted per material |

## 4.0 What changed

| # | Change | Files | Effect |
|---|---|---|---|
| 4.1 | Parked-car readying is done in steps (one wheel, one suspension, one panel's welds), within 3 ms a frame | `game/collide.js` | Model readying 47–73 ms → single steps, mostly under 25 ms |
| 4.2 | Standby car only for a parked car really in the car's path (within 2.6 m of its line, reached within 1.4 s), and at most one every 2.5 s | `game/collide.js` | No more make-and-throw-away in the city. The first-crash hitch test still passes |
| 4.3 | "prewake" and "ready parked" timed as their own parts in the frame graph (F3) and hitch log; slow steps are named in the frame's notes | `game/game.js`, `game/collide.js` | Long frames now say what they were |
| 4.4 | Tyre built without temporary arrays (same vertices, same order) | `vehicles/wheels.js` | Tyre garbage about 54 → 5.5 KB a frame while new models appear |
| 4.5 | Rentals made one per check, 0.3 s apart | `game/fleet.js` | Mini worst rental frame 23 → 15 ms |
| 4.6 | Motion-vector pass: separate material for plain, instanced and skinned meshes (same shaders and uniforms) | `render/motion.js` | No program flip-flop at High and Ultra |
| 4.7 | Mini warm-up no longer compiles upscaler, motion-vector, screen-space reflection and light-shaft programs, which Mini never switches on | `render/pipeline.js` | 128 → 118 programs |
| 4.8 | New measuring tools: `r28render.mjs`, `r28shadowwho.mjs`, `r28subprof.mjs`, `r28bootprof.mjs`, `r28shots.mjs` | `web/test/` | For the next round |
| 4.9 | Tried and taken out: cheaper lighting for Mini (no gain); shared shadow depth materials (1.4 KB a frame, not worth the risk to shadows) | — | — |

## 5.0 Frame times, before and after

City-and-highway leg (40 s, 9 km, stepped, software drawing). "Before" is main `eb0a373`; "after" is this branch. Script time per frame: median; 1 % low and 0.1 % low (average of the slowest 1 % / 0.1 % of frames); worst frame. Lower is better. Logs: `web/test/r28perf/ab-*.txt`.

| # | Edition | Run | Median | 1 % low | 0.1 % low | Worst | Frames > 33 ms | Soft-body/readying spikes > 12 ms (worst) |
|---|---|---|---|---|---|---|---|---|
| 5.1 | Full code, High | before 1 | 4.7 | 34.5 | 56.4 | 68.1 | 8 | 16 (39) |
| 5.2 | Full code, High | before 2 | 4.2 | 31.0 | 53.5 | 54.6 | 7 | 16 (36) |
| 5.3 | Full code, High | after 1 | 4.4 | 35.6 | 60.6 | 64.2 | 11 | 6 (51: one E-Type wire wheel) |
| 5.4 | Full code, High | after 2 | 4.1 | 30.8 | 42.1 | 43.0 | 7 | 4 (24) |
| 5.5 | Light, Medium | before | 3.6 | 32.9 | 74.7 | **99.2** | 6 | 20 (46) |
| 5.6 | Light, Medium | after | 3.8 | 27.2 | 42.1 | **42.3** | 2 | 11 (23) |
| 5.7 | Mini (Modern) | before | 1.8 | 9.8 | 20.8 | 24.9 | 0 | Fleet 23 |
| 5.8 | Mini (Modern) | after | 1.9 | 9.2 | 20.4 | 24.0 | 0 | Fleet 15 |

What it means: the repeated spikes are clearly fewer on every edition, and Light's worst frames are much better. Full/High's worst frame varies run to run (the other long frames come from traffic, people and audio, which differ every run). The single E-Type wheel (51 ms) is a one-off per model.

Mini Modern real-time drawing, guard held at full picture, 960×540, software: 238 ms a frame (4 frames a second), the same before and after. The drawing was not changed.

## 6.0 Pictures

`web/test/shots/r28perf/<edition>-<day|night>-<before|after>.jpg` (Mini, Light, Full code at High; 960×540 at 2×). Before and after are the same picture. Only measurement code and timing changed, nothing that draws. The Full pictures show "picture quality lowered" in both builds: that is the frame floor reacting to software drawing.

## 7.0 Tests

| # | Test | Edition | Result |
|---|---|---|---|
| 7.1 | boot | Mini, Light, Full code (lite) | **Pass** (all three) |
| 7.2 | r25crash | lite | **Pass** (crash cost 0.6–0.8 ms) |
| 7.3 | r25hitch (first crash into parked cars) | lite | **Pass** |
| 7.4 | firstdrive | lite | **Pass**: first drive median 7 ms, worst 133 ms (round 27: 136); warm drive worst 15 ms; 0 new shader programs |
| 7.5 | softbody_game | lite | **Fail, the same on main**: "the car went into the wall" after the crash (not caused here) **(Needs Discussion, 9.4)** |
| 7.6 | drive_stutter A/B | all three | Section 5 |

## 8.0 Business rules and error handling

| # | Rule |
|---|---|
| 8.1 | Readying a parked model never takes more than one step past 3 ms in a frame. If a crash comes first, the crash builds what is missing, as before |
| 8.2 | A step that fails is skipped; the crash builds that piece in its own frame (old behaviour) |
| 8.3 | Standby cars are made only for a parked car in the path and at most every 2.5 s. With no standby, a crash takes the parked car over as in round 25 |
| 8.4 | Mini can still switch on the passes it no longer warms up (by changing settings). They would compile once, in play |

## 9.0 Open Questions

| # | Question |
|---|---|
| 9.1 | (Needs Discussion) Mini Modern at 27 fps on the Dell 3120/3190 still needs one run on the laptop (start Mini, play two minutes, open Settings to see what the guard took). On this machine the limit is per-pixel shading, which only resolution (the guard's first step) reduces much. If the laptop misses 27, would a "Modern Lite" look be preferred over the automatic Classic fallback? For example, Modern at 70 % resolution with no bloom and no sun shadow |
| 9.2 | (Needs Discussion) A few first-time wheel shapes (E-Type wire wheels, express box van duals) still take 20–51 ms once per model. Build those few in the background thread, or accept a once-per-model hitch? |
| 9.3 | (Needs Discussion) The first start's 7.4 s of shader compiling cannot be measured fairly here (no parallel compiling in software drawing). A timing from the real laptop would tell whether the 20 s target is already met |
| 9.4 | (Needs Discussion) `softbody_game.mjs` fails on main too ("went into the wall" after the crash test). Belongs to the fixes session? |
| 9.5 | (Needs Discussion) The rest of Full/High's long frames are People (up to 38 ms), audio (up to 32 ms) and waking traffic cars (up to 41 ms). Next round's targets? |
