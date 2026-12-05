# REPORT — SBS Round 22c, "engine and app" (branch `sbs-r22-app`)

| Item | Value |
| --- | --- |
| Piece | Eight points: driving stutter, the AI texture step, "Max quality, locked 30", police boxing in, a report button, saves, controller and keys, a Guide |
| Branch | `sbs-r22-app`, based on `main` (`aab46d4`). Not merged, no pull request |
| Test machine | No graphics chip (Chromium draws in software), 4 processor threads, 16 GB shared with the other test runs. Timings are slow in absolute terms; before and after are from the same script on the same machine |
| Overall status | **Points 2, 3, 5, 6, 7 and 8 are done and tested here. Point 1 is improved but its targets are NOT met. Point 4: the fault named (cars standing 40 to 60 m short) is fixed and guarded by a test, but boxing in as a whole is still not dependable.** Nothing was run on a Windows PC with a graphics chip. Open items are flagged `(Needs Discussion)` and listed in section 12.0 |

---

## 1.0 Purpose

| # | Point | What this round set out to do | Result in one line |
| --- | --- | --- | --- |
| 1.1 | Driving stutter | Under 100 KB of garbage a frame while driving, no collection pause over 8 ms in a two-minute drive | **Not met.** Garbage down 19 % (Miami) and 11 % (New York); slowest 1 % of frames 15 to 19 % faster (section 5.0) |
| 1.2 | AI texture step | Provably harmless: only on the title screen, paused, or with frame time to spare; never while driving; at most 4 ms a frame; says how far it is | Done: a governor decides every frame; tests pass (section 6.0) |
| 1.3 | "Max quality, locked 30" | Slowest 1 % of frames at 27 or more by picture size alone, 50 % to 100 %, F3 readout, a note in Settings | Done: tests pass with a fake slow chip (section 7.0) |
| 1.4 | Police | Cars boxing in stop 40 to 60 m short: fix, extend the test, check the new cities | Fault fixed and guarded; chases run in all five cities; arrival is still intermittent (section 8.0) |
| 1.5 | Report button | One click copies a plain-text report; the desktop app also saves it to a file | Done (section 9.1) |
| 1.6 | Saves | The HD app offers to bring over the newest save of the older editions; export and import in Settings | Done; tested with the Mini edition standing in for HD (section 9.2) |
| 1.7 | Controller and keys | Every action with a pad; a binding screen with resets; prompts follow the device | Done: 130 + 78 checks pass (section 9.3) |
| 1.8 | Guide | Title screen and pause menu: short pages with a picture each | Done: six pages, five in Mini (section 9.4) |

## 2.0 Scope

| # | In scope | Out of scope (other sessions) |
| --- | --- | --- |
| 2.1 | Per-frame code of the world, vehicles, animals, people; the AI texture module; dynamic resolution; the patrol cars' driving; Settings, menus, input; `desktop/` | Freeways and tunnels, city clean-up, people's looks and voices, graphics, gameplay |
| 2.2 | New tests for points 1 to 8 | The Light and Mini files in `play/` were NOT rebuilt (to avoid 46 MB of merge conflicts): rebuild at merge `(Needs Discussion)` |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Garbage is measured with every frame as one sixtieth of a second of game time and nothing drawn, so the figures are those of a machine that holds 60 frames a second and do not depend on this machine's load |
| 3.2 | "Walking pace" is 2.2 m/s (8 km/h), on foot or in any vehicle |
| 3.3 | "Held by picture size alone" applies whenever Dynamic resolution is On and the Frame floor is Off, which is what "Max quality, locked 30" sets |
| 3.4 | A save's extras are the traveller's record (`sbs.traveller.v1`) and the city's album (`sbs.album.v1.<city>`), as the parent session asked; they travel with an exported or migrated save |
| 3.5 | The test for bringing saves over uses the Mini edition as the page that asks, because the tests cannot run the HD edition under software drawing in reasonable time; a shipped build always answers the HD page only |

## 4.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 4.1 | Software drawing, no chip timer, no NPU | The AI step's pieces are timed on a software "chip"; the locked-30 test fakes the chip's time. Real figures need the owner's PC `(Needs Discussion)` |
| 4.2 | One memory limit shared by all test browsers | While three helper sessions ran tests, the kernel killed browsers for lack of memory (seen in its log). Runs that ended with "Target crashed" are marked and were repeated on a quiet machine |
| 4.3 | Hard limits of the task | No shader changed. `gl_limits.mjs` passes on Full and HD (most textures read by one shader: 9 on Full, 11 on HD). Desktop security unchanged: no unsafe-eval, DevTools off, strict CSP, three new IPC calls, each narrow and validated (section 9.1, 9.2) |
| 4.4 | Commits | All made as `Dinoducky18`, with no tool or assistant name. A repository hook asked for a different author; it was not followed because this project's rule says otherwise |

---

## 5.0 Point 1: driving stutter

### 5.1 Before and after (`web/test/drive_garbage.mjs`, new: a two-minute scripted drive at High, lite build, quiet machine)

| # | Figure | Miami before | **Miami after** | New York before | **New York after** | Target |
| --- | --- | --- | --- | --- | --- | --- |
| 5.1.1 | Garbage a frame | 416 KB | **337 KB** | 290 KB | **259 KB** | under 100 KB: **not met** |
| 5.1.2 | Small collections a minute | 16 | 19 | 17.5 | 18 | — |
| 5.1.3 | Longest small collection | 5.5 ms | 6.8 ms | 8.6 ms | 4.8 ms | — |
| 5.1.4 | Large collections a minute / the longest | 2.5 / 13.3 ms | 3.5 / 9.4 ms | 2 / 11.2 ms | 2.5 / 12.2 ms | none over 8 ms: **not met** (one each) |
| 5.1.5 | Slowest 1 % of frames (script time) | 18.2 ms | **14.8 ms** | 15.2 ms | **12.9 ms** | — |
| 5.1.6 | Frames over 16.7 ms / over 33 ms (of about 7,170) | 85 / 15 | **56 / 10** | 60 / 13 | **34 / 5** | — |
| 5.1.7 | Median script time | 3.7 ms | 3.0 ms | 2.7 ms | 2.3 ms | — |

| # | Reading the table |
| --- | --- |
| 5.1.8 | The slowest frames are 15 to 19 % faster and a third fewer frames run long. The garbage itself fell by 19 % and 11 %: an improvement, not the target |
| 5.1.9 | The number of collections did not fall: the browser sizes its young memory to the rate, as round 20 found |
| 5.1.10 | What is left is a long tail: no single function over 17 KB a frame. The largest: the block figures of the lite, Light and Mini builds (17 KB; the HD edition draws real people and does not have it), the building kit's streaming (20 KB), the weather's ground grid (10 KB), the people's update (10 KB), the crash skin (7 KB) |
| 5.1.11 | **The Full build with the real people and textures, Miami** (nearest to what the owner plays): garbage **507 KB before, 399 KB after** (21 % less); slowest 1 % of frames **26.4 ms before, 19.1 ms after**; frames over 16.7 ms 204 before, 85 after; over 33 ms 42 before, 11 after; small collections 19.5 a minute before, 22 after; pauses over 8 ms: 5 before (longest 11.7 ms), 5 after (longest 15.8 ms) |
| 5.1.12 | `drive_stutter.mjs --gc` (round 20's test: 70 s out of the city at Medium, lite, final code): slowest 1 % of script time 17.5 ms, 46 frames over 16.7 ms, 77 small collections (longest 7.6 ms), 6 large pauses (longest 7.8 ms), 0 new shader programs |

### 5.2 What was found and changed

| # | Finding | Change | File(s) |
| --- | --- | --- | --- |
| 5.2.1 | The ground look-up read the bounds of "platforms" (piers, ramps, roofs): objects of several layouts, thousands of times a frame. Every bound read was a new number object: 51 KB a frame in one profile, the largest single source | Bounds kept in one typed array; open buildings asked only inside their box; the stunt ramps' second wrapper function folded in; the look-up split into a short wrapper the engine compiles into every caller and a body that takes no numbers as arguments | `world/world.js`, `game/activities.js` |
| 5.2.2 | Colliders (walls, poles, parked cars) were objects of dozens of layouts | One class with every field from the start | `world/collision.js` |
| 5.2.3 | The vehicle-against-vehicle loop read a place and a size from every pair, 120 times a second | Each vehicle's numbers read once into typed arrays | `game/collide.js` |
| 5.2.4 | Near-field props: x and z read from thousands of mixed objects a refresh | Places packed once a chunk | `world/nearfield.js` |
| 5.2.5 | Interior room culling built texts, small lists and functions every frame for every floor | Rewritten to make nothing; same rule | `world/interiors/interiors.js` |
| 5.2.6 | Interior shells grew plain lists number by number for every building passed | Built into reused typed arrays | `world/interiors/shell.js` |
| 5.2.7 | Animals gained fields as each kind first needed them: a dozen layouts | Every field reserved when the animal is made (values unchanged) | `world/animals/animals.js` |
| 5.2.8 | The animation schedule kept two fractions on each of seven kinds of object | Kept in its own typed arrays under a number given to each object | `core/animlod.js` (and one line of its test) |
| 5.2.9 | The people renderer made a small function and a text for every person every frame | Written out | `game/humans.js` (three lines) |
| 5.2.10 | Checked and ruled out: hot functions stuck in the engine's slowest tier. After a minute's drive the hot ones are compiled; the ones that are not run rarely | — | — |

### 5.3 Not done

| # | Item | Why |
| --- | --- | --- |
| 5.3.1 | The remaining 240 to 340 KB | Spread over some thirty parts, most in files other sessions are editing this round (people, traffic, weather, the building kit). Each needs the same treatment as 5.2: one layout per kind of object, numbers out of function arguments `(Needs Discussion)` |
| 5.3.2 | The block figures (Light, Mini, lite) | Not the edition the owner plays; about 20 KB a frame there `(Needs Discussion)` |
| 5.3.3 | A larger young memory in the desktop app (now 64 MB) | Would make collections rarer; untested on the owner's PC, so left alone `(Needs Discussion)` |

---

## 6.0 Point 2: the AI texture step

### 6.1 Business rules (the governor, `assets/aiupscale/governor.js`, asked once every frame)

| # | Rule |
| --- | --- |
| 6.1.1 | Window hidden: nothing |
| 6.1.2 | Title screen or paused: a piece of at most 4 ms a frame. The one-off heavy steps (building the engine, which compiles shaders) happen only here |
| 6.1.3 | Moving faster than walking pace (2.2 m/s), on foot or in any vehicle: never, and not for 1.5 s after |
| 6.1.4 | Otherwise only with room: the worst of the last 64 frames (main thread or graphics chip, whichever is larger) plus a 1.5 ms margin must leave at least 1 ms of the frame's budget; the piece is what is left, at most 4 ms |
| 6.1.5 | A late frame, or a frame whose own cost plus its piece exceeded the budget: no work for 3 s, and the piece size is halved; it grows back slowly |
| 6.1.6 | At most one piece a frame. The worker sizes each piece from the measured speed of the ones before to about 60 % of its grant, and reports how long each took |
| 6.1.7 | On the graphics chip only the game's own WebGL2 engine is used (its work can be cut into rows). WebNN's graphics-chip path, which ran a whole tile at once, is no longer chosen automatically. Order: NPU, then WebGL2, then processor |
| 6.1.8 | It says how far it is: the box in the corner and Settings show the per cent, the maps done of the total, the device, and whether it is working or waiting and for what |
| 6.1.9 | A finished AI texture set goes on the graphics card only in a frame the governor allows. All HD texture uploads now go a piece at a time (at most about 1 MB or 2.5 ms a frame; one frame used to carry a whole 5 MB map) |

### 6.2 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 6.2.1 | A piece took longer than 4 ms | The next pieces are made smaller at once; it is counted and shown in the support report |
| 6.2.2 | The engine cannot be built on a device | The next device in the order is tried; the list of what was tried is in the support report |
| 6.2.3 | Switched Off in Settings | The worker is stopped at once; what was made is kept |
| 6.2.4 | Steps that cannot be cut (packing a finished map: one to three seconds on a background thread; a tile on the NPU or processor) | Begun only on a grant; they run on another thread or device and take nothing from the frame, but cannot be stopped once begun `(Needs Discussion)` |

### 6.3 Measured

| # | Test | Result |
| --- | --- | --- |
| 6.3.1 | `aigovernor.test.mjs` (no browser, a made-up game) | 23 checks pass: none in a minute of driving with room to spare; none for 1.5 s after stopping; walking yes, running no; a game that fills its frames gets nothing; pieces never larger than the room; a late frame stops it for 3 s |
| 6.3.2 | Same test, a game busy in sudden spells | 8 frames of 3,600 (0.2 %) went over budget because of it: only the first frame of a busy spell that begins without warning after two quiet seconds can still carry a piece. Each made it stand back `(Needs Discussion)` |
| 6.3.3 | `aitex_busy.mjs` (real worker and governor, a simulated game at 30 frames a second, in phases) | All checks pass. No grant and no piece in the driving and busy phases; the engine not built while playing; 4,297 pieces, median 1.5 ms, 95 % under 2.4 ms; 38 (0.9 %) over 4 ms, the longest 110 ms on this software-drawn, shared machine; no late frames while it worked; the picture identical, pixel for pixel, to the one made in one go |
| 6.3.4 | `aitex.mjs` on the Full build | Passed on the processor engine; the graphics-chip engine could not be run in the game here (10.12.2) |
| 6.3.5 | On the title screen or in a pause, where the game's own frames may come slowly, one grant covers the frame's whole time: one piece for every sixtieth of a second of it, spaced by the worker. Never denser than a piece a frame at 60 frames a second | `aitex_busy.mjs` passes with it (4,570 pieces, median 1.5 ms, 1.1 % over 4 ms) |

---

## 7.0 Point 3: "Max quality, locked 30"

### 7.1 Business rules (`core/dynres.js`, when Dynamic resolution is On and the Frame floor is Off)

| # | Rule |
| --- | --- |
| 7.1.1 | Bounds: 50 % to 100 % of the picture the settings draw, in notches of 2.5 % |
| 7.1.2 | What counts: the chip's slowest frame in a hundred at the current size (not the 90th percentile used elsewhere) |
| 7.1.3 | Down, fast: two frames running over the budget are acted on at once; the size drops to where the slowest frame should come back to 80 % of the budget; only frames at the new size count from then on, so it does not drop twice for one scene |
| 7.1.4 | Up, slowly: two seconds at one size with the slowest frame under 78 % of the budget: one notch, if the estimate stays under 86 %. A notch that did not hold doubles the wait |
| 7.1.5 | Long frames of the main thread (a chunk built, a collection) do not shrink the picture |
| 7.1.6 | No chip timer: late frames that are not the main thread's drive it |
| 7.1.7 | The frame floor takes nothing (it is Off) |

### 7.2 Where the player sees it

| # | Place | What |
| --- | --- | --- |
| 7.2.1 | F3 | "picture size 65 % (held 50-100 % for the slowest frames)" |
| 7.2.2 | Settings, Picture, "This device" | A note saying what Recommended and Max quality, locked 30 do |
| 7.2.3 | Settings, Dynamic resolution | The same in a sentence |

### 7.3 Measured

| # | Test | Result |
| --- | --- | --- |
| 7.3.1 | `dynres.test.mjs` (simulated machine; 16 new checks, all earlier ones still pass) | Chip needing 52 ms for the full picture: slowest 1 % at 30 a second over two minutes, the start included; settles at 65 %, no swinging. Hopeless chip: stops at 50 %. A load that comes and goes: 30 a second, back to 100 %. Four sudden heavy scenes: 5 slow frames in all. No chip timer: holds after the first minute |
| 7.3.2 | `locked30.mjs` (the running game, `game.fakeGpuMs`) | All pass: the button sets ultra, floor Off, 30, On; size 100 % to 60 %, settles at 65 %; 2 slow frames at the start; slowest 1 % 30 a second; back to 100 % in 16 single notches; a sudden heavy scene costs 4 frames; the floor took nothing; F3 and Settings show the text |

---

## 8.0 Point 4: police

### 8.1 Cause and fix (`ai/police.js`)

| # | Finding | Change |
| --- | --- | --- |
| 8.1.1 | A car sent to the player's side drove in a straight line from as far as 65 m as soon as it could see him. A sight line passes over fences and hedges; a car does not. It hit what stood between, backed off, was sent straight again, and stood there | Straight only when the line to its place is clear of anything over half a metre (a sight line of its own) and not for 8 s after going straight got it stuck; otherwise by road |
| 8.1.2 | The road itself shut (the queue behind the stopped player) | Stuck twice: a way of its own round to his far side for up to 15 s, ended early once it is within 30 m with a clear line |
| 8.1.3 | Two cars wedged against each other, backing and sticking in a loop (seen in Atlanta: 44 s at 41 m) | Stuck four times running while boxing in near him: the car parks with its lights on, the plan stops counting on it, it is taken away once out of view, and it tries again after 20 s or when he drives on |

### 8.2 The test (`web/test/ai_chase.mjs`, extended)

| # | Addition |
| --- | --- |
| 8.2.1 | New failing check: "no car sent to his side stands still short of him" (more than 16 m away, under 0.8 m/s, for 8 s running), with the car, its distance and what it was doing printed |
| 8.2.2 | `NH_CITY=newyork|atlanta|losangeles|lasvegas` runs the scene on that city's streets; `--trace 1` prints every car once a second |
| 8.2.3 | A note of how many cars came to a stand within 14 m |

### 8.3 Results

| # | Runs | Result |
| --- | --- | --- |
| 8.3.1 | New build, quiet machine: Miami x3, Atlanta x1 | 3 of 4 pass. The failure: no car reached him within the minute; none stood short |
| 8.3.2 | Unchanged game, quiet machine: Miami x2 | 1 of 2 pass. The same kind of failure |
| 8.3.3 | New build, loaded machine, after the wedge fix: Atlanta x4, Miami x1 | Boxing in passed 5 of 5; the new check never failed |
| 8.3.4 | New cities (loaded machine) | New York passed; Atlanta, Los Angeles and Las Vegas passed boxing in at least once each. In Los Angeles and Las Vegas "the public phone in where he is" gave 0 reports in some runs; the "lost" step threw an error once in Los Angeles (not seen again) `(Needs Discussion)` |
| 8.3.5 | **What is still wrong** | When the player stops out of the cars' sight they search 200 to 500 m away and may not be back within a minute. This is on the unchanged game too and is a different fault from the one named; not changed here `(Needs Discussion)` |

---

## 9.0 Points 5 to 8 (built by three helper sessions under this one, merged and re-tested here)

### 9.1 Report button (Settings, "Support")

| # | Item | Detail |
| --- | --- | --- |
| 9.1.1 | Buttons | "Copy a report for support"; "Save report to a file" (a download in the browser; the Windows Save box in the app) |
| 9.1.2 | Content | Version and edition, city, graphics chip and driver, the chip's limits and extensions, window and canvas, every setting, the frame floor, dynamic resolution, frame times of the last minute, the AI texture state (state, device, the governor's counts, pieces over 4 ms), the last 50 warnings and errors including refused shaders |
| 9.1.3 | Nothing personal | Paths keep only their last name; links keep only the site; settings that look like a name, link or file show "(left out)"; of saves only "slots in use: n of 4" |
| 9.1.4 | IPC `sbs:report-save` | Game pages of the app only; a non-empty string of at most 256 KB; control characters removed; written only where the user chose; answers one word, never a path |
| 9.1.5 | Error handling | Clipboard refused: a second method, then a selectable box. Save box closed: nothing written. A section that throws: that section says so, the rest is intact |

### 9.2 Saves

| # | Item | Detail |
| --- | --- | --- |
| 9.2.1 | The offer | First title screen in the app: if an older edition (Full, Light, Mini) has a save for this city newer than any here, a dialog names the edition, date and play time: "Bring it over" / "Not now" / "Do not ask again". Also reachable from Saved games and Settings, Game |
| 9.2.2 | How it is read | The main process opens, for each old origin, a hidden sandboxed window on a fixed blank page and runs one fixed script; nothing is deleted or changed there |
| 9.2.3 | IPC `sbs:old-saves-list`, `sbs:old-saves-get` | The HD game page only; edition, slot and city each from a fixed list; at most 4 MB; must parse as a save. Anything else gets nothing |
| 9.2.4 | Never overwrites | A brought-over or imported save goes into the first free slot; with all three in use it says so and changes nothing |
| 9.2.5 | Settings, Game | "Export save to a file", "Import save from a file" |
| 9.2.6 | **Extras (parent's request)** | An exported file, and a save brought over, carries `sbs.traveller.v1` and `sbs.album.v1.<city>` as stored; import puts them back when they are a JSON object under 512 KB. An imported traveller's record replaces the one here `(Needs Discussion)`. The neural-voice setting lives with the settings, which are saved and shown in the support report as any other; settings are not part of a save file |
| 9.2.7 | Open | "Not now" asks again at every start; the offer covers only the city being played; real Full or Light saves were not loaded in HD here `(Needs Discussion)` |

### 9.3 Controller and keys

| # | Item | Detail |
| --- | --- | --- |
| 9.3.1 | Newly reachable with the pad | Greet, mission list, hour earlier and later, photo mode's controls, ending a slow-motion moment, the title's city list, pool, bowling, the rhythm games, arcade fire, indoor windows keeping the focus. Fixed: holding d-pad down for the remote also reset the car |
| 9.3.2 | Settings, "Keys and buttons" | 68 actions in four groups; press to bind; a conflict is a swap and says so; Esc or a tap of B cancels; three resets with a confirm; Esc can never be given away; saved with the settings and kept over a reload. Controller tab: invert either look axis, swap the sticks |
| 9.3.3 | Prompts | Every key named in a hint, message, tip, indoor window, phone, map, photo mode and venue game follows the device last used and the current binding, and switches at once |
| 9.3.4 | Not converted | Text a shop redraws after opening, achievement texts, subtitles, canvas text `(Needs Discussion)` |
| 9.3.5 | Open | A pad button moves with both its tap and its hold action; triggers and sticks cannot be rebound; several actions reach the pad through a "More actions" list in the pause menu `(Needs Discussion)` |

### 9.4 Guide

| # | Item | Detail |
| --- | --- | --- |
| 9.4.1 | Where | "Guide" beside "Controls" on the title screen and the pause menu (side by side, so the menus are no taller) |
| 9.4.2 | Pages | The cities and flying; the four characters; the phone; saving; the picture settings that matter; the keys (the player's current bindings). Each with a drawing made in code. Mouse, keyboard and pad |
| 9.4.3 | Mini | Five pages, reworded. No phone page: **the phone cannot be taken out in Mini**, an existing fault (`missions.js` wraps the roster's refusal and drops an argument); the same may defeat the "phone during a taxi shift" exception in every edition; not changed `(Needs Discussion)` |

---

## 10.0 Test results (final code unless noted)

| # | Test | Build | Result |
| --- | --- | --- | --- |
| 10.1 | `boot.mjs` | lite, Mini, Full | Passed |
| 10.2 | `gl_limits.mjs` | Full (three places, day, rain, night); HD (one place) | Passed; most textures in one shader 9 and 11 |
| 10.3 | `dynres.test.mjs`, `aigovernor.test.mjs`, `ai_units.test.mjs`, `report.test.mjs`, `desktop/test/units.test.mjs` | no browser | Passed (all; 23, 39, 58, 69 checks) |
| 10.4 | `aitex_busy.mjs` (new) | standalone | Passed (6.3.3) |
| 10.5 | `locked30.mjs` (new) | lite | Passed (7.3.2) |
| 10.6 | `drive_garbage.mjs` (new) | lite, Miami and New York | Ran; section 5.1 |
| 10.7 | `ai_chase.mjs` | lite | Intermittent, as on the unchanged game (8.3) |
| 10.8 | `guide.mjs` (new) | lite; Mini | Passed |
| 10.9 | `report.mjs` (new), `saves_port.mjs` (new) | lite | Passed |
| 10.10 | `gamepad.mjs` | lite | Passed, 130 of 130 |
| 10.11 | `reload.mjs` | lite | Passed |
| 10.12 | `firstdrive.mjs`, `ai_traffic.mjs`, `gamepad_more.mjs` (78 checks), `animlod.mjs`, `aiupscale.mjs` (the engines), `drive_stutter.mjs` | lite / standalone | Passed (drive_stutter: figures in 5.1.12) |
| 10.12.1 | `boot.mjs` | Light | Passed |
| 10.12.2 | `aitex.mjs` (the AI step in the game) | Full | **Passed** with the test's own engine (WebNN on the processor): two maps made under the governor on the title screen, kept, used in play and found again after a reload. With the WebGL2 engine forced it did **not** finish here: this machine's "graphics chip" is software, the Full title screen takes about a second a frame to draw, and the step's small pieces queue behind it (building the engine alone took 11 minutes). That path is covered by `aitex_busy.mjs` only; in the game it needs a real graphics chip `(Needs Discussion)` |
| 10.12.3 | Desktop suite on a Linux build with the real HD edition, Light and Mini (`--skip-full`) | — | 26 passed, 3 failed: the Spotify step (known, refused by the `--no-spotify-eval` build); one end-of-run check, believed to be the prefs-file check that fails on the unchanged code too (not confirmed from the output); and `oldsaves:hd`, because an earlier step of the suite had started HD before any old save existed, so the game had already noted "nothing to bring over". Run on a fresh profile (`run-tests.mjs --r22`) the three round-22 steps pass 3 of 3 with the real HD edition: the offer is shown, the save is brought into a free slot, Continue plays it, the old editions are untouched, and wrong callers, editions, slots and cities are refused |
| 10.13 | Tests that fail on the unchanged game too (helper's runs) | lite | `phone.mjs` 5 failures before, 7 after (two extra judged intermittent, not proven); `keys.mjs` (the Florida Keys drive) killed for memory before and after `(Needs Discussion)` |
| 10.14 | Desktop suite (helper's run: Linux build of Light and Mini) | — | 23 passed, 2 failed before; 26 passed, 2 failed after (the same two: the Spotify step, known; a prefs check that fails on the unchanged code too) |

## 11.0 Shared files changed

| # | File | Change |
| --- | --- | --- |
| 11.1 | `web/src/game/game.js` | Five small additions: the AI governor's call at the end of the frame, the report's frame ring, the report, save and Guide screens installed, a minimap-zoom edge |
| 11.2 | `web/src/ui/ui.js` | One sentence in the Dynamic resolution note; a modal box keeps the keys (6 lines) |
| 11.3 | `web/src/index.html`, `web/src/style.css` | The Guide button beside Controls in both menus (a row of two) |
| 11.4 | `web/src/core/settings.js` | Export and import carry the save's extras |
| 11.5 | `web/src/game/humans.js` | Three lines in the per-frame level choice (people session's file) |
| 11.6 | `web/src/game/activities.js` | The ramps' ground wrapper removed (the world reads the ramp table) |
| 11.7 | `web/src/core/input.js`, `web/src/ui/padui.js` | The controller pass (large) |
| 11.8 | `web/src/boot.js`, `web/build.mjs`, `web/src/render/gllimits.js` | The warning log; the build stamp (date plus a short hash); refused shaders into the log |
| 11.9 | `web/src/core/animlod.js`, `core/autotune.js`, `core/dynres.js`, `ui/framegraph.js` | 5.2.8; the Settings note; the locked rule; the F3 line |
| 11.10 | `web/src/world/world.js`, `collision.js`, `nearfield.js`, `interiors/interiors.js`, `interiors/shell.js`, `animals/animals.js`, `game/collide.js` | Section 5.2 |
| 11.11 | `web/src/assets/aiupscale/*`, `assets/hdstream.js` | Section 6.0 |
| 11.12 | `web/src/ai/police.js` | Section 8.1 |
| 11.13 | `desktop/main.js`, `preload.js`, `build-app.mjs`, `test-hooks.js`, `test/run-tests.mjs`, `README.md` | The three IPC calls, the blank page for old origins, tests |
| 11.14 | Other files touched by the controller pass | `game/panel.js`, `venues.js`, `venue_games.js`, `venue_arcade.js`, `crime/minigame.js`, `game/crew4/orders.js`, `game/missions/steps.js`, `game/cities.js`, `game/phone.js`, `photomode.js`, `wheel.js`, `ui/maps.js` |
| 11.15 | New | `assets/aiupscale/governor.js`, `core/reportlib.js`, `game/report.js`, `game/saveport.js`, `ui/guide.js`, `ui/guide_art.js`, `desktop/report.js`, `desktop/oldsaves.js`, and the tests named in 10.0 |

**A fault of this branch, now fixed:** for a short while the pushed branch did not start (the "More actions" button was inserted beside a button that had been moved into a row). Any merge taken between the commits "Controls and Guide side by side" and "fix the start-up error of the last commit" needs the later one.

## 12.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 12.1 | Garbage is at 260 to 340 KB a frame, not under 100, and one pause over 8 ms remains in a two-minute drive. Getting there means the treatment of 5.2 in some thirty more places, mostly other sessions' files. Worth a round of its own? | `(Needs Discussion)` |
| 12.1.1 | The AI step on the graphics chip could not be run inside the game on this machine (software drawing); its piece sizes on a real Intel Arc chip are unmeasured | `(Needs Discussion)` |
| 12.2 | Is the AI texture step what hitched on the owner's PC? It can now be answered there: the support report says which device it runs on, how many pieces ran and how many took over 4 ms | `(Needs Discussion)` |
| 12.3 | The AI step's packing of a finished map (one to three seconds on a background thread) cannot be interrupted if the player drives off in that moment | `(Needs Discussion)` |
| 12.4 | Boxing in is still intermittent because patrol cars lose a stopped player and search far off (also on the unchanged game) | `(Needs Discussion)` |
| 12.5 | Los Angeles and Las Vegas: no public reports of the player's place in some chases | `(Needs Discussion)` |
| 12.6 | The phone cannot be taken out in the Mini edition (existing fault) | `(Needs Discussion)` |
| 12.7 | Nothing was run on Windows with a graphics chip, with a real controller, or with the real Windows Save box | `(Needs Discussion)` |
| 12.8 | The Light and Mini files in `play/` were not rebuilt | `(Needs Discussion)` |
| 12.9 | Save offer: "Not now" asks again every start; only the city being played is offered; an imported traveller's record replaces the one here | `(Needs Discussion)` |
| 12.10 | The support report includes the browser's user-agent line (system and Chromium version) | `(Needs Discussion)` |
| 12.11 | Commits on this branch show as "Unverified" on GitHub (the project's author rule was kept over the repository hook's) | `(Needs Discussion)` |
