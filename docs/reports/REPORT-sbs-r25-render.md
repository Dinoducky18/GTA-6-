# SBS - Sandbox Simulator: round 25, render (realism and smoothness)

Branch `sbs-r25-render`, started from main at round 24 (`9534341`). No pull request was opened. Written for the owner in plain
language: tables first, decimal numbering, every open item flagged `(Needs Discussion)`.

**The most important limit of this report:** every frame time here was measured on a test machine that draws in software (no
graphics chip, four processor cores). Software drawing is 10 to 100 times slower than a real graphics chip and does not have
the same bottlenecks. Frame times are therefore given as **relative changes** (before against after, same machine, same
settings). **Nothing was measured on the owner's laptop (Intel Core Ultra 7 266V, Arc 140V) or on any real graphics chip.**
Whether the "Laptop: 1440p at 45" preset really holds 45 on that laptop is not proven here (Needs Discussion: 12.1).

## 1.0 Summary

| # | Item asked for | Result |
|---|----------------|--------|
| 1.1 | Auto-best settings (first start and a Settings button) | **Built and tested.** A short benchmark picks the level, upscaling and frame cap that hold 60, else the screen's even rate near 45, else 30, from the chip's name and measured frames; a choice that misses is dropped for the next one down; the reason is said in plain words. Browser test `r25pick.mjs` passed; rules test `bestpick.test.mjs` passed (nine simulated machines). Section 3.1 |
| 1.2 | "Laptop: 1440p at 45" preset | **Built and tested.** On a 2880 x 1800 screen at 200 %: output 2560 x 1600, Ultra look, Temporal HQ, the scene drawn at 1715 x 1072 (1.84 million pixels), dynamic resolution and a cap of 45. Its trims made Ultra 23 % cheaper and 160 MB smaller here. **Not measured on an Arc 140V** (12.1). On the owner's 120 Hz screen the cap shows as an even 40 (12.2). Section 3.2 |
| 1.3 | HD reaching 45 at 1440p on that class of chip | **Not shown.** The HD trims (listed in 3.2.9) cut 2 of 3 shadow maps' sizes, the mirror and the drawn pixels (3.6 to 2.0 million), but in this machine's measurement HD with the trims was no cheaper (+2.5 %, inside the noise): here HD's cost is its draw distance and density, which the trims keep. Whether it reaches 45 on an Arc 140V is open (12.3) |
| 1.4 | Hitches, 1 % and 0.1 % lows | **Partly.** Garbage per frame at High down 41 % (629 to 373 KB, same profiler, back to back; target 100 KB not met). Shaders are already all compiled at load (0 new programs in play, before and after). Textures already go to the chip one a frame. The countryside's worst drawn frames at Low and Ultra fell sharply (Ultra 1 % low 1,037 to 55 ms; Low 107 to 30 ms) but the Ultra one could not be shown to be caused by this round. Averages moved within the noise (+4 to +5 % at High in an alternating repeat). Sections 3.3, 6.0 |
| 1.5 | Realism: light, colour, haze, night, rain | **Done, all at no cost** (numbers only): a natural, photographic grade; warmer LED street lamps (about 4500 K); darker, more neutral nights; blue-grey daytime distance; fainter rain. Frame time at Low, High, Ultra and HD within ±3 % (two runs each, inside the noise); graphics memory unchanged. Section 3.4, 7.0 |
| 1.6 | Windows 16-texture limit, Full and HD at High, six cities | **Passed in all six cities on Full and HD** (13 and 15 textures at most of 16). No texture was added to any shader this round. Section 9.1.9 |
| 1.7 | Light and Mini not slower | **Not slower.** Light −8.7 % (two runs each), Mini +0.5 % (six runs each, alternated: the same within the noise); graphics memory unchanged (248 MB, 97 MB). Both boot (`boot.mjs` passed on each). Section 7.0 |
| 1.8 | Tests | All asked-for tests **pass**: boot, reload, missions, heistgo, city_boot and city_story (New York, Los Angeles), weather (after a fix of a fault this round caused: 9.1.7), r22events (Las Vegas), gl_limits; new: `bestpick.test.mjs`, `r25pick.mjs`. Section 9.0 |
| 1.9 | Pictures | Day, golden hour, night and rain at downtown, freeway and beach, before and after, plus four side-by-side sheets: `web/test/shots/r25render/` |

## 2.0 Purpose, scope, assumptions, constraints

| # | Kind | Item |
|---|------|------|
| 2.1 | Purpose | "As realistic and as smooth as possible": every gain in realism paid for, so that smoothness does not drop |
| 2.2 | Scope | The renderer's settings and passes (`web/src/core/settings.js`, `autotune.js`, new `bestpick.js`), the frame's culling and occlusion (`render/instcull.js`, `world/visibility.js`, `world/nearfield.js`), the colour grade and haze (`render/grade.js`, `world/pbr/post.js`), the night lamps (`render/nightlights.js`), the rain streaks (`world/rain.js`), one Settings row (`ui/ui.js`), one line in `main.js`, one line in `game/game.js` (9.1.7). Tests in `web/test/` |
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

| # | Cause found (plain words) | Where | Fix | Effect (KB of garbage a frame at High) |
|---|---------------------------|-------|-----|------|
| 3.3.1 | Three.js empties the list of "parts of this buffer to send to the chip" by setting its length to 0; the engine then throws the list's storage away, and the game's next entry makes a new one. This happened for every buffer of every culled copy of the instanced objects (trees, props, cars' parts), every frame. Shown in node: 85 KB per 600 such updates with `length = 0`, 0 KB with removing entries one by one | `world/nearfield.js` (one function, set on three.js's buffer classes from the game's code; the vendor file is unchanged) | Empties the list entry by entry (the same result, the storage kept), for every buffer in the game, including the people, hair and animals code (none of their files edited) | The culler's 81 to 88 KB a frame: gone from the profile |
| 3.3.2 | The occlusion test handed four fractions (a sphere) to two large helper functions; each fraction passed to a function the engine does not build into its caller becomes a new object | `world/visibility.js` wallsHide, terrainHides | The helpers read the sphere from the array by position | (part of 3.3.1's line) |
| 3.3.3 | The terrain horizon's height helper took three fractions and gave one back, per step of every column | `world/visibility.js` groundMinA | Numbers in and out through a kept scratch array | 13.6 to 0 |
| 3.3.4 | The occluders were sorted with a comparison answering a fraction, in lists emptied and refilled every frame | `world/visibility.js` draw | Kept typed arrays, comparison answers -1, 0 or 1 | 19.7 to 0 |
| 3.3.5 | Every building's "stands on the ground?" asked the height map each time | `world/visibility.js` gather | Worked out once per chunk and kept | 14.4 to 10.4 |
| 3.3.6 | The culler read its six frustum planes from objects of two shapes in its innermost loops; its object gained two fields after it was made | `render/instcull.js` | Planes copied once into a typed array per pass; every field made in the constructor | (part of 3.3.1's line) |
| 3.3.7 | Shader compiles in play | Checked | Already warmed at load since round 12: 0 new programs during every drive, before and after | - |
| 3.3.8 | Texture uploads | Checked | Already one texture a frame since round 10 (`world/pbr/stream.js`) | - |
| 3.3.9 | The first collision of a drive: one frame of 90 to 99 ms in "vehicle physics" (every run, same moment). The crash effects themselves take 3.8 ms the first time (`r25crash.mjs`): the time is in the collision step | Not fixed | (Needs Discussion: 12.4) | - |
| 3.3.10 | One material drawn by an ordinary mesh and an instanced one (28 such materials, `r25matprobe.mjs`): three.js works out its program's parameters again at each switch (19 KB a frame) | Not fixed: needs a copy of each such material, and many carry custom shader hooks that a copy may not keep | (Needs Discussion: 12.5) | 19 (unchanged) |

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

### 6.1 Average, 1 % low and 0.1 % low, before (main) and after, three levels

Milliseconds per frame (lower is better; 16.7 ms is 60 a second). "1 % low" is the mean of the slowest 1 % of frames, "0.1 % low" of the slowest 0.1 %. `firstdrive`: the whole frame on the main thread, the first 40 seconds of driving after Play, then 40 seconds more ("warm"). `drive_stutter`: the frames that were drawn (script plus drawing), three legs of a route: out of the city on the highway, into the countryside, back. Software drawing at 480 x 270, so the drawing share is far larger than on a real chip.

| Level | Test | Part | Before: avg / 1 % / 0.1 % | After: avg / 1 % / 0.1 % |
|-------|------|------|---------------------------|--------------------------|
| Low | firstdrive | first drive | 12.0 / 81.0 / 161.2 | 15.2 / 106.5 / 191.4 |
| Low | firstdrive | warm drive | 8.5 / 23.7 / 30.1 | 10.5 / 29.6 / 44.2 |
| Low | drive_stutter | out: city and highway | 16.5 / 56.2 / 64.1 | 16.8 / 49.1 / 53.7 |
| Low | drive_stutter | on: countryside | 16.7 / 107.3 / 113.7 | 10.8 / 30.1 / 42.5 |
| Low | drive_stutter | back: warm | 12.2 / 37.5 / 61.0 | 9.4 / 20.8 / 24.2 |
| High | firstdrive | first drive | 20.2 / 135.6 / 144.5 | 24.1 / 156.9 / 177.0 |
| High | firstdrive | warm drive | 11.6 / 27.7 / 34.3 | 15.4 / 42.3 / 50.5 |
| High | drive_stutter | out: city and highway | 23.9 / 62.3 / 70.1 | 26.8 / 82.8 / 136.0 |
| High | drive_stutter | on: countryside | 17.3 / 50.0 / 60.2 | 19.4 / 48.2 / 57.4 |
| High | drive_stutter | back: warm | 15.4 / 34.7 / 48.4 | 17.1 / 35.2 / 37.6 |
| Ultra | firstdrive | first drive | 20.6 / 147.3 / 195.4 | 25.6 / 171.0 / 185.6 |
| Ultra | firstdrive | warm drive | 12.8 / 30.1 / 39.5 | 13.7 / 39.3 / 54.4 |
| Ultra | drive_stutter | out: city and highway | 26.7 / 75.0 / 84.0 | 30.2 / 75.4 / 86.7 |
| Ultra | drive_stutter | on: countryside | 66.0 / 1036.7 / 1157.2 | 23.3 / 54.6 / 61.4 |
| Ultra | drive_stutter | back: warm | 24.9 / 67.3 / 93.6 | 21.9 / 97.8 / 288.3 |

### 6.2 How much of that is noise

| # | Check | Result |
|---|-------|--------|
| 6.2.1 | `firstdrive` at High, before and after alternated twice (two runs each, one after another) | First drive average 19.1 to 20.0 ms (+5 %), warm drive 12.2 to 12.7 ms (+4 %); 1 % low first drive 121.9 to 122.6 ms (the same), warm 33.2 to 29.5 ms (better), 0.1 % low warm 45.0 to 33.2 ms (better) |
| 6.2.2 | The single runs of 6.1 | The first-drive rows of 6.1 read 20 to 30 % slower after; the alternated repeat (6.2.1) shows +4 to +5 %. **The single runs of 6.1 swing by up to 30 %: read them for large changes only** |
| 6.2.3 | Large changes in 6.1 | The countryside leg at Low (1 % low 107 to 30 ms) and Ultra (1,037 to 55 ms: frames of over a second gone) and the warm leg at Low (37.5 to 20.8 ms). The Ultra one could not be traced: the run before had the test's car stuck several times and a 1.2 GB heap, and the second-long frames did not come back in two later runs (Needs Discussion: 12.7). Against: the warm leg at Ultra has a worse 0.1 % low (93.6 to 288.3 ms: one frame) |

### 6.3 Garbage (what the game leaves for the collector each frame)

| # | Measure (`drive_stutter.mjs --alloc`, High, three legs, about 8,100 frames) | Main | Now | Target |
|---|-------------------------------------------------------------------------------|------|-----|--------|
| 6.3.1 | KB a frame, all of it (run back to back) | 629 | **373** (-41 %) | 100 |
| 6.3.2 | The culler (`build`) | 88 | not in the list | - |
| 6.3.3 | The terrain horizon (`horizonCol`) | 15 | not in the list | - |
| 6.3.4 | Buildings' occluders (`gather`) | 14 | 10 | - |
| 6.3.5 | Three.js re-working a program's parameters (12.5) | 22 | 19 | - |
| 6.3.6 | Car bodies following a crash (`skinStep`) | 19 | 9 | - |

What is left is a long tail (the weather's ground grid 8 KB, people's movement 5 to 7 KB, the HUD's map 5 KB, and more under 5 KB each). Round 23's "231 KB" came from a different instrument (`drive_garbage.mjs`, heap differences) and is not comparable with these figures (Needs Discussion: 12.6).

## 7.0 Measurements: cost and graphics memory of the changes

One fixed view (Miami's starting street, noon, clear, no traffic or people), 640 x 360 window, each frame waited for until drawing finished, median of 60 frames after a settle; two runs each, before and after alternated. Graphics memory as the game counts it (`render/gpumem.js`).

| Level | Before: frame (ms), run 1 / run 2 | After: run 1 / run 2 | Change (mean) | Graphics memory before / after |
|-------|----------------------------------|----------------------|---------------|-------------------------------|
| Low | 114.5 / 119.8 | 124.9 / 112.3 | +1.2 % | 247 / 247 MB |
| High | 306.4 / 315.4 | 325.7 / 301.1 | +0.8 % | 486-488 / 489 MB |
| Ultra | 481.2 / 450.6 | 450.9 / 454.7 | -2.8 % | 688-689 / 688 MB |
| HD (HD edition) | 462.0 / 472.9 | 468.6 / 495.6 | +3.1 % | 953-954 / 954 MB |
| Ultra + Temporal HQ, without / with the laptop trims | 434.3 / 412.9 | 319.1 / 334.9 | **-22.8 %** | 688-689 / **528 MB** |
| HD + Temporal HQ, without / with the laptop trims | 433.5 / 422.8 | 440.7 / 436.6 | +2.5 % (no gain) | 952-954 / 953 MB |
| Light edition, Low | 130.3 / 121.1 | 121.0 / 108.5 | -8.7 % | 248 / 248 MB |
| Mini edition, Very low (six runs each, alternated) | 45.4 / 37.9 / 49.6 / 41.6 / 39.9 / 38.6 | 52.3 / 41.9 / 41.9 / 39.0 / 40.1 / 39.0 | +0.5 % (median 40.8 to 41.0) | 97 / 97 MB |

Reading: single readings swing by about ±10 % here, so every "before against after" row except the laptop trims at Ultra is the same within the noise. The realism changes are numbers in the last pass and in the lamps' colour, so no cost was expected. The draw calls in the view vary from run to run (227 to 337) with what streamed in, and say nothing either way.

## 8.0 Pictures

`web/test/shots/r25render/`, Miami, test build (no photo textures), High, 1280 x 720, scene at 75 %:

| # | File | Shows |
|---|------|-------|
| 8.1 | `miami_<downtown|freeway|beach>_<day|dusk|night|rain>_<before|after>.jpg` | 24 pictures: three places, four conditions, before (main) and after. "Dusk" is found from the game's sky: the hour of that day when the sun is lowest while it is still day (17.4 h in June) |
| 8.2 | `compare_<condition>_top-before_bottom-after.jpg` | The three places side by side, before on top, after below |

| # | What to look for | Seen |
|---|------------------|------|
| 8.3 | Night | The clearest change: street-lamp pools warm white instead of blue-white; the asphalt between pools darker; the beach's sand still pale under the moon (Needs Discussion: 12.8) |
| 8.4 | Day | Small: the sea and sky a little less saturated, the far distance a little bluer |
| 8.5 | Golden hour | Small: a little less orange over everything |
| 8.6 | Rain | Streaks fainter; the fog is still milky white (not changed: 12.8) |
| 8.6a | In git | `web/test/shots/` is ignored by the project's `.gitignore`; this round's folder (3.1 MB) was added on purpose so the pictures travel with the branch (Needs Discussion: keep or drop at the merge) |
| 8.7 | Not checked | The Full and HD editions' photo textures with the new grade (the pictures are of the test build) (Needs Discussion: 12.9) |

## 9.0 Tests

### 9.1 Tests asked for (test build unless named; software drawing; one browser at a time)

| # | Test | Result | Note |
|---|------|--------|------|
| 9.1.1 | `boot.mjs` | **Passed** | Also on the Light and Mini editions (passed), and again after the weather fix (passed). A first start here now picks Very low (the picker) |
| 9.1.2 | `reload.mjs` | **Passed** | Again after the weather fix: passed |
| 9.1.3 | `missions.mjs` | **Passed** (6 of 6) | |
| 9.1.4 | `heistgo.mjs` | **Passed** (3 of 3 heists started by arriving and finished) | |
| 9.1.5 | `city_boot.mjs` New York, Los Angeles | **Passed**, passed | |
| 9.1.6 | `city_story.mjs` New York, Los Angeles | **Passed** (5 of 5), **passed** (5 of 5) | |
| 9.1.7 | `weather.mjs` | **Failed once, then fixed and passed.** The first run on this branch failed "snow does not settle"; main passed; this branch failed again. Cause (this round's): the picker's last settings apply (a few seconds after the title) put back the settings' weather over the snow the test had set. Fix: applying the settings now puts back the weather only when the weather setting itself changed (`game/game.js`, one line). Re-run: **all checks passed** | |
| 9.1.8 | `r22events.mjs`, Las Vegas | **Passed** | |
| 9.1.9 | `gl_limits.mjs`, Full and HD at High, six cities | **Passed, all twelve** (with the downloaded assets: normal maps and HD arrays on). Full: at most 13 textures in one shader, HD: at most 15 (Windows allows 16); every program links with 3 spare varying rows. Miami 187 shaders, New York 179, Atlanta 182 (Full) / 181 (HD), Los Angeles 183, Las Vegas 185, Houston 178. (A first set of twelve without the assets downloaded was within the limits too, at 8, but each stopped on the test's own condition that normal maps be read.) The HD edition was built plainly (`--hd`, the full build's assets beside it), not with `--hd-ai --hd-real 140` (Needs Discussion: 12.13) | |
| 9.1.10 | New: `bestpick.test.mjs` (rules, nine simulated machines, laptop preset, 1440p output) | **Passed** | |
| 9.1.11 | New: `r25pick.mjs` (the picker and the laptop preset in the running game at 1440 x 900, pixel ratio 2) | **Passed** (on the second run; the first found three faults, all fixed: the "why" missing when everything missed, the laptop mirror trim overridden, a re-measure after a reload; and a test-side reload timeout) | |

### 9.2 Probes (no pass or fail)

| # | Probe | What it found |
|---|-------|---------------|
| 9.2.1 | `r25hitch.mjs` | The longest frames of the first 40 s of driving and what they are made of (3.3.9) |
| 9.2.2 | `r25crash.mjs` | The crash effects take 3.8 ms the first time, 0.8 ms after |
| 9.2.3 | `r25matprobe.mjs` | 28 materials drawn by both ordinary and instanced meshes (12.5) |
| 9.2.4 | `drive_stutter.mjs` (new: the passes of drawn frames over 150 ms) | No drawn frame over 150 ms at Ultra after this round (the run before had frames over a second) |

## 10.0 Files changed

| # | File | Change |
|---|------|--------|
| 10.1 | `web/src/core/bestpick.js` (new) | The picker's rules, the laptop preset |
| 10.2 | `web/src/core/autotune.js` | `pickBest()`, `laptop()`, the measurement's slowest 5 % and script time, the two buttons, the words in Settings, a first start picks |
| 10.3 | `web/src/core/settings.js` | `outputRes`, `preset`, `LAPTOP_TRIM`, `OUTPUT_PX`, `outputDpr()` |
| 10.4 | `web/src/main.js` | The canvas's pixel ratio through `outputDpr()` (one line and the import) |
| 10.5 | `web/src/ui/ui.js` | One Settings row, "Output" |
| 10.6 | `web/src/world/pbr/post.js` | The laptop preset keeps its mirror every second frame; the daytime haze less warm |
| 10.7 | `web/src/render/grade.js` | The three looks (day, golden hour, night), the night's exposure lift |
| 10.8 | `web/src/render/nightlights.js` | The LED lamps' colour |
| 10.9 | `web/src/world/rain.js` | The streaks' opacity |
| 10.10 | `web/src/render/instcull.js`, `web/src/world/visibility.js`, `web/src/world/nearfield.js` | Garbage (3.3) |
| 10.10a | `web/src/game/game.js` | One line: the settings' weather is put back only when it changed (9.1.7) |
| 10.11 | Tests (new): `bestpick.test.mjs`, `r25pick.mjs`, `r25shots.mjs`, `r25cost.mjs`, `r25hitch.mjs`, `r25crash.mjs`, `r25matprobe.mjs`, `lib/lows.mjs` | |
| 10.12 | Tests (changed): `firstdrive.mjs`, `drive_stutter.mjs` | Average, 1 % and 0.1 % lows; `drive_stutter` names the passes of drawn frames over 150 ms |
| 10.13 | Results: `web/test/r25perf/` (drive runs, before and after), `web/test/r25logs/` (probes, costs, test logs) | |

Not touched: `web/src/people`, character shaders, the asset and pack tools, `desktop/` (security unchanged: no new IPC, no change to the content security policy, no `unsafe-eval`), `play/`, the vendor files. No npm package was added.

## 11.0 What was not measured on real hardware

| # | Item |
|---|------|
| 11.1 | Every frame time in this report (software drawing) |
| 11.2 | Whether the laptop preset holds 45 (or the screen's even 40) on an Arc 140V |
| 11.3 | Whether the picker's cost model fits a real chip (it is checked against simulated machines in `bestpick.test.mjs` and corrects itself with its own second measurement, but its numbers come from rounds 19 to 22's software measurements) |
| 11.4 | The Windows texture-unit limit is counted by `gl_limits.mjs` on this machine against Direct3D 11's numbers; it was not run on Windows |
| 11.5 | Garbage collection pauses on a real machine (the counts here are per frame of game time and do not depend on the chip, but pause lengths do depend on the processor) |

## 12.0 Open questions

| # | Question |
|---|----------|
| 12.1 | The laptop preset holding 45 on the owner's Arc 140V is not measured. A run on that laptop with F3 (frame graph) at downtown, the freeway and the countryside would settle it; the performance report (pause menu) gives the chip's own time. (Needs Discussion) |
| 12.2 | 45 frames a second cannot be shown evenly on a 60 or 120 Hz screen. On the owner's 120 Hz screen the preset runs at an even 40 (every third refresh); an uneven 45 would judder. Keep 40 there, or allow uneven 45? (A screen with variable refresh would show 45 evenly; the browser cannot tell whether it has one.) (Needs Discussion) |
| 12.3 | HD at 1440p on Arc 140V: the trims did not make HD cheaper in this machine's measurement. Cutting HD's own draw distance and density for the laptop would, but changes its look. Which matters more on the laptop: HD's distance and density, or 45? (Needs Discussion) |
| 12.4 | The first collision of a drive costs one frame of 90 to 99 ms in the collision step (not the crash effects). Not traced further this round. (Needs Discussion) |
| 12.5 | 28 materials are drawn by both ordinary and instanced meshes, which costs 19 KB of garbage a frame in three.js. Fixing it means a copy of each such material that keeps its custom shader hooks. (Needs Discussion) |
| 12.6 | Garbage: 373 KB a frame at High against a target of 100. What is left is many small pieces (none over 10 KB except 12.5). A one-instrument target (this profiler, or `drive_garbage.mjs`) would make rounds comparable. (Needs Discussion) |
| 12.7 | The second-long drawn frames at Ultra in the countryside (main, one run) did not come back after this round's changes, but were not traced to a cause. (Needs Discussion) |
| 12.8 | Still unlike photographs: the rain's fog is a milky white (photographs of rain in a city are grey and contrasty, with dark wet roads); sand and pale walls under the moon read as light grey. Both need tuning of the weather's fog and the moon's light. (Needs Discussion) |
| 12.9 | The new grade was looked at in the test build only; the Full and HD editions' photo textures with it were not looked at. (Needs Discussion) |
| 12.10 | The picker runs on every first start behind the title screen: 13 to 18 seconds on this slow machine (a few seconds with a real chip). Play is not blocked meanwhile; if it is pressed, the remaining measurements run in the first seconds of play and the settings may change then. Acceptable, or hold Play until it is done? (Needs Discussion) |
| 12.11 | Applying the settings now puts back their weather only when the weather setting changed (the fix of 9.1.7). A weather set by the game itself (a city event, a disaster) is therefore no longer reset by an unrelated settings change or a frame-floor step, which is the intent, but it is a change of behaviour in a shared file (`game/game.js`). (Needs Discussion) |
| 12.12 | The Windows .exe and real Windows drivers were not run. (Needs Discussion) |
| 12.13 | gl_limits ran on the HD edition built with the full build's assets; the HD pack's own 2048 px sets (`--hd-ai --hd-real 140`, 217 MB beside the page) were not downloaded this round. Round 22 measured that build at 15 of 16, as here. (Needs Discussion) |
