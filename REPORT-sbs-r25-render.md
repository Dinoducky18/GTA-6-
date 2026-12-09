# SBS - Sandbox Simulator: round 25, render (realism and smoothness)

Branch `sbs-r25-render`, started from main at round 24 (`9534341`). No pull request was opened. Written for the owner in plain
language: tables first, decimal numbering, every open item flagged `(Needs Discussion)`.

**The most important limit of this report:** every frame time here was measured on a test machine that draws in software (no
graphics chip, four processor cores). Software drawing is 10 to 100 times slower than a real graphics chip and does not have
the same bottlenecks. Frame times are therefore given as **relative changes** (before against after, same machine, same
settings). **Nothing was measured on the owner's laptop (Intel Core Ultra 7 266V, Arc 140V) or on any real graphics chip.**
Whether the "Laptop: 1440p at 45" preset really holds 45 on that laptop is not proven here (Needs Discussion: 12.1).

## 1.0 Summary

{{SUMMARY}}

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | "As realistic and as smooth as possible": every gain in realism paid for, so that smoothness does not drop |
| 2.2 | Scope | The renderer's settings and passes (`web/src/core/settings.js`, `autotune.js`, new `bestpick.js`), the frame's culling and occlusion (`render/instcull.js`, `world/visibility.js`, `world/nearfield.js`), the colour grade and haze (`render/grade.js`, `world/pbr/post.js`), the night lamps (`render/nightlights.js`), the rain streaks (`world/rain.js`), one Settings row (`ui/ui.js`), one line in `main.js`. Tests in `web/test/` |
| 2.3 | Out of scope | Characters (skin, faces, hair, clothes), `web/src/people`, character shaders and the asset/pack tools: the other session of this round (`sbs-r25-people`) works there. None of those files was edited |
| 2.4 | Assumption | The test machine's software drawing stands in for a graphics chip only as a relative measure (see the warning above) |
| 2.5 | Assumption | "Before" is main at `9534341` built the same way (a copy kept at the start of the round), measured on the same machine, one run after the other |
| 2.6 | Assumption | The test build ("lite") has no photo textures: it paints its own. The pictures therefore show the light, colour and haze changes, not the texture detail of the Full or HD editions |
| 2.7 | Constraint | One browser at a time; no new npm packages; no texture added to any shader (the Windows limit of 16); the app's security unchanged (no unsafe-eval, strict content security policy, the same narrow IPC); Light and Mini must not get slower |

## 3.0 What was built

### 3.1 "Pick the best settings for this computer" (auto-best)

| # | Part | What it does |
|---|------|--------------|
| 3.1.1 | When | On the first start (behind the title screen) and from a new Settings button, "Pick the best settings for this computer" (Settings, Picture, This device). Not in the Mini edition (its settings are fixed) |
| 3.1.2 | First guess | The graphics chip's name (the existing table in `core/device.js`) sets the highest level allowed at each frame rate: software drawing Low at most; weak integrated graphics (Intel UHD) Medium; integrated (Iris Xe, Radeon Graphics) High; strong integrated (Arc 140V, Radeon 780M/890M, Apple M) High at 60 and Ultra below 60; a graphics card Ultra; HD only in the HD edition on a strong machine |
| 3.1.3 | Measurement | Real frames of the city behind the title screen, each frame waited for until drawing has finished (so a frame's time is its real cost, not the screen's refresh): the median and the slowest 5 %. About 2.5 seconds per measurement |
| 3.1.4 | Choice | A cost model carries the measurement to every other choice (the chip's time follows the drawn pixels, with a fixed share that does not, and the level's passes). For each frame rate, best first, the first choice whose predicted slowest 5 % leaves a fifth of the frame free (room for traffic, people and physics in play) |
| 3.1.5 | Frame rates | 60 where it can; else the screen's **even** rate near 45; else near 30. "Even" matters: 45 frames a second can only be shown evenly on a 90, 135 or 180 Hz screen. On a 120 Hz screen the 45 class is 40 (every third refresh); on 144 Hz it is 48; on a 60 Hz screen there is no even 45, so it goes from 60 to 30 |
| 3.1.6 | Check | The choice is applied and measured again. If its slowest 5 % is over 90 % of its frame time it is dropped and the next one down is measured (up to three times); if all miss, the lightest choice is measured too and the words say it still missed. **A choice that missed its target is never kept while a cheaper one is left to try** |
| 3.1.7 | What it writes | Quality level, resolution scale (levels without an upscaler), upscaling (Temporal Quality, Temporal HQ, Balanced, Performance), the frame cap, sharpness to suit the upscaler, dynamic resolution on standby, the frame floor Gentle |
| 3.1.8 | What it says | In plain words, on the title screen and in Settings, for example (simulated Arc 140V laptop on a 120 Hz screen): "Chosen: High picture, Temporal Quality upscaling (the scene drawn at 1109 x 693, shown at 1440 x 900), capped at 60 frames a second, dynamic resolution standing by for heavy moments. Why: on Arc 140V the slowest frames took 13 ms there, and 60 a second allows 17 ms." On this test machine: "... Very low ... capped at 30 ... Why: ... the slowest frames took 178 ms ... Even this, the lightest choice, did not hold its rate in the measurement: expect slow frames ..." |
| 3.1.9 | Time | 13 to 18 seconds on this machine at the first start, 14 to 17 seconds from the button (software drawing; a real chip is quicker because each measurement ends after 2.5 s of frames) |

### 3.2 "Laptop: 1440p at 45" (one click)

| # | Part | Value |
|---|------|-------|
| 3.2.1 | For | Modern integrated graphics on a sharp laptop screen: the owner's Intel Core Ultra 7 266V with Arc 140V, 32 GB, 2880 x 1800 |
| 3.2.2 | Look | Ultra (HD in the HD edition) |
| 3.2.3 | Output | "1440p class": the finished picture at most 2560 x 1600 pixels whatever the display scaling (new Settings row "Output": By quality, 1080p class, 1440p class). On 2880 x 1800 at 200 % scaling: **2560 x 1600 = 4.10 million pixels**, enlarged 1.125 times by the screen |
| 3.2.4 | Drawn | Temporal HQ upscaling: the scene drawn at 67 % each way, **1715 x 1072 = 1.84 million pixels** (measured in the game), rebuilt to 2560 x 1600 from several frames |
| 3.2.5 | Dynamic resolution | On, aiming at the frame cap; it may lower the drawn size to 78 % of that (1338 x 836 = 1.12 million pixels) in a heavy moment, and comes back up slowly |
| 3.2.6 | Frame cap | 45 (on the owner's 120 Hz screen this is shown as an even 40: see 3.1.5 and 12.2) |
| 3.2.7 | Sharpness | 0.62 (the middle is 0.5): a touch more for the 1.125 times enlargement |
| 3.2.8 | Trims at Ultra (kept / cut) | Cut: the nearest shadow map 4096 to 2048 (the soft-shadow filter blurs past the difference); the wet-road mirror redrawn every second frame; reflection steps 24 to 16; occlusion samples 12 to 10; at most 2.0 million drawn pixels. Kept: draw distance, trees, props, lamps and lights, volumetric fog, shafts, contact shadows, textures, traffic and people |
| 3.2.9 | Trims at HD (kept / cut) | Cut: shadow maps 4096/4096/4096 to 4096/2048/2048, far cascades redrawn every 2nd and 4th frame (were every frame and every 2nd), the mirror at a third of the picture (was half) and every second frame, occlusion samples 16 to 12, reflection steps 24 to 16, at most 2.0 million drawn pixels (was 3.6 million). Kept: HD draw distance, trees and props, the 512 px reflection probe, six lamps, the HD pack's textures |
| 3.2.10 | Ends | A quality chosen by hand ends the preset (its trims stop; tested). It survives a restart (tested) |

### 3.3 Smoothness: hitches and garbage

{{SMOOTH_BUILT}}

### 3.4 Realism (compared with photographs of the cities, not with any game)

| # | What a photograph shows | What the game did before | Change | Cost |
|---|--------------------------|--------------------------|--------|------|
| 3.4.1 | Daylight colour close to neutral; the blue of shade and the warmth of sun come from the light itself | A graded look: colours 16 % more saturated, a warm cast, teal shadows and orange highlights (split toning) | Saturation boost 16 % to 7 %, white balance nearly neutral, split toning halved, a slightly longer roll-off of bright colours to white | None (numbers in the last pass) |
| 3.4.2 | Golden hour: warm, but not orange everywhere | Strong warm gain and contrast | Warm gain and contrast reduced by about a quarter; saturation boost 14 % to 8 % | None |
| 3.4.3 | Night: deep, neutral blacks between lamps | Blacks lifted towards blue; the night exposure lifted up to 2.1 times, so asphalt and even sand read as pale grey "snow" under the lamps | Black lift halved and less blue; the night's extra exposure 0.55 to 0.30 (darker between pools of light) | None |
| 3.4.4 | American city LED street lights are mostly 3000 to 4000 K: a warm white | 6500 K blue-white (linear 0.86 / 0.92 / 1.00) | About 4500 K (1.00 / 0.78 / 0.58); sodium and the older mixed lamps unchanged | None |
| 3.4.5 | Daytime distance haze in a city is blue-grey (the sky's colour); it warms only as the sun gets low | The far haze was warmed by the sun all day | The sun's warmth in the haze by day 0.020 to 0.006 of its light, more at golden hour (0.045 to 0.055) | None |
| 3.4.6 | Rain in a photograph at a normal shutter: faint streaks | Bright, wide white streaks over the whole view | Streak opacity 0.50 to 0.34 | None (one constant in the streaks' shader; no texture) |
| 3.4.7 | Ambient occlusion, contact shadows, reflections on glass and wet roads, road wear (cracks, patches, tyre marks, gutters, worn paint) | Already in the game since rounds 9 to 22 (checked in the code) | Not changed this round: nothing found that costs nothing and looks more like the photographs (see 12.6) | - |

## 4.0 Business rules

| # | Rule |
|---|------|
| 4.1 | The picker never keeps a choice whose measured slowest 5 % is over 90 % of its frame time while a cheaper choice is left to try |
| 4.2 | The chip's name caps the level whatever a short measurement says (a flattering measurement of an empty street cannot give a weak chip Ultra) |
| 4.3 | Only even frame rates are offered (the screen's refresh decides 60, 45/40/48 or 30) |
| 4.4 | The picker clears the "changed by hand" marks only of the settings it writes, and only because the player asked (button) or on the first start |
| 4.5 | The laptop preset is marked as chosen by hand, so the automatic tuning leaves it; a quality chosen by hand ends it |
| 4.6 | No change adds a texture to a shader; every look change is a number (no new shader program in play) |
| 4.7 | The Mini edition is unchanged (no picker, its fixed settings) |

## 5.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 5.1 | No frames can be measured (a hidden tab) | The picker stops after 9 seconds without frames, keeps the settings by the chip's name and says "not measured yet" |
| 5.2 | Every choice misses (a very slow machine, software drawing) | The lightest choice is kept, measured, and the words say it did not hold its rate; the frame floor lowers the picture further in play |
| 5.3 | The browser hides the chip's name | The guess uses the processor and memory; the measurement decides |
| 5.4 | The screen's refresh is not measured yet | 60, 45 and 30 are tried |
| 5.5 | The window is resized after the laptop preset | The output cap is worked out again (it is a share of the window, never more than 2560 x 1600) |
| 5.6 | A save from before this round | Loads as before: the two new settings default to "By quality" and no preset |

## 6.0 Measurements: smoothness

{{SMOOTH_MEAS}}

## 7.0 Measurements: cost and graphics memory of the changes

{{COST_MEAS}}

## 8.0 Pictures

{{PICTURES}}

## 9.0 Tests

{{TESTS}}

## 10.0 Files changed

{{FILES}}

## 11.0 What was not measured on real hardware

| # | Item |
|---|------|
| 11.1 | Every frame time in this report (software drawing) |
| 11.2 | Whether the laptop preset holds 45 (or the screen's even 40) on an Arc 140V |
| 11.3 | Whether the picker's cost model fits a real chip (it is checked against simulated machines in `bestpick.test.mjs` and corrects itself with its own second measurement, but its numbers come from rounds 19 to 22's software measurements) |
| 11.4 | The Windows texture-unit limit is counted by `gl_limits.mjs` on this machine against Direct3D 11's numbers; it was not run on Windows |
| 11.5 | Garbage collection pauses on a real machine (the counts here are per frame of game time and do not depend on the chip, but pause lengths do depend on the processor) |

## 12.0 Open questions

{{OPEN}}
