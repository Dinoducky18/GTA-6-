# SBS - Sandbox Simulator: round 22e, graphics

Branch `sbs-r22-gfx` (started from main at `aab46d4`). No pull request was opened.

## 1.0 Purpose

| # | Item | What it means |
|---|------|---------------|
| 1.1 | Each city is itself at night | Lit landmarks seen from across the city, coloured changing light from screens, windows that follow the hour and the kind of district. |
| 1.2 | Seasons | New York and Atlanta get autumn colour, bare trees, snow lying in winter and blossom in spring. Los Angeles and Las Vegas change only their light and temperature. Miami stays as it is. |
| 1.3 | City weather events | Dust storm, cloudburst with a flash flood, hot dry wind with a hill fire, winter snowstorm, a gentler city earthquake, a tornado watch. Each is forecast on the radio line, beside the map and on the phone. |
| 1.4 | Sharper moving leaves and water | Leaves and water write their own motion, so they smear less when the picture is upscaled. |
| 1.5 | A sharper texture pack without a bigger .exe | An optional pack file the player chooses in Settings. The game is complete without it. |
| 1.6 | A look at every city by day, dusk and night | Partly done: see 8.0. |

## 2.0 Summary

| # | Item | State |
|---|------|-------|
| 2.1 | Seasons | Built and tested. Passing in New York, Atlanta, Los Angeles and Miami. |
| 2.2 | City weather events | Built and tested. Passing in Las Vegas, Los Angeles, New York and Atlanta. |
| 2.3 | City night: lit landmarks and windows | Built and tested in all four cities. |
| 2.4 | City night: screens lighting the street | Only partly achieved. Cars (test build) and trees and some walls (Full edition) take the screens' colour; the road and pavement do not visibly. (Needs Discussion: 10.1) |
| 2.5 | Motion vectors for leaves and water | Built and tested. Sawgrass was left out: too dear. |
| 2.6 | HD texture pack | Built and tested, including in the packaged Linux desktop app. Not tried on Windows. |
| 2.7 | Cost limit (5 % of a frame at High for 2.1 to 2.5 together) | The last run reads under the limit, but single readings swing more than the limit itself, so it is not proven. (Needs Discussion: 10.2) |
| 2.8 | Windows shader limit on Full and HD, every city, day and night | HD passed in Miami and all four cities (15 of 16). Full passed in Miami (13); the four Full city runs were not run. See 7.3. |
| 2.9 | Day, dusk and night check of every city | Street and air views looked at. Light leaks under bridges and decks were NOT checked. |
| 2.10 | Hurricane test | Two problems reported; one is also on main, one only on this branch. See 7.4. |

## 3.0 What was built

### 3.1 Seasons

| # | Subject | Behaviour |
|---|---------|-----------|
| 3.1.1 | Which season | In a city the calendar starts on today's real date and moves on six days every game day. The Season setting holds a season instead. `?doy=<0..364>` in the address starts on a chosen day (tests, pictures). (Needs Discussion: 10.3) |
| 3.1.2 | New York | Autumn: yellow, orange and red crowns, each tree at its own time. Winter: bare branches with a few brown leaves, about 6 to 9 cm of patchy snow on grass, pavements, roofs and roads. Spring: about half the broadleaf trees in white or pink blossom. |
| 3.1.3 | Atlanta | The same, with a thinner snow cover (about 3 to 4.5 cm). |
| 3.1.4 | Los Angeles, Las Vegas | Only the sun's height and the temperature follow the calendar. |
| 3.1.5 | Miami | Unchanged. The new season numbers are zero there; `game.season` still names the season. |
| 3.1.6 | Roads in winter | The snow that lies by the season counts for a third on the carriageway (treated as ploughed), so grip stays at about 0.75 instead of dropping further. Fresh snow counts in full. |
| 3.1.7 | People | The game already gives people coats when it is cold; the colder calendar brings that with it. `game.season` (name, day, autumn, bare, blossom, winter, snow cover, `clothes`) is there for the people session to read. |
| 3.1.8 | How | One more number set (a uniform) and one number per tree-crown vertex saying which trees lose their leaves. No shader is compiled when the season changes (tested). |

### 3.2 City weather events

| # | Event | City (switch in the city's table) | What happens |
|---|-------|-----------------------------------|--------------|
| 3.2.1 | Dust storm | Las Vegas (`dust`) | The sky turns tan, visibility fell to 419 m in the test, grit blows along the street, light street furniture goes over. |
| 3.2.2 | Cloudburst, flash flood | Las Vegas (`cloudburst`) | A held thunderstorm; 1.5 m of water in the lowest street within reach; drains within the hour. |
| 3.2.3 | Hot dry wind, hill fire | Los Angeles (`hotWind`) | A hot gale (17 m/s, 30 C in the test), the country dries, a brush fire starts in the hills (searched out to 8 km). |
| 3.2.4 | Winter storm | New York (`snow`) | The game's blizzard, milder. |
| 3.2.5 | Earthquake | Los Angeles (`quake`: likelier) | In any city it now breaks glass, sets off car alarms (8 in the test) and throws loose things about, but brings no building down. Miami's earthquake is as before. |
| 3.2.6 | Tornado watch | Atlanta (`tornado`) | The existing tornado, now forecast hours ahead as a watch. |
| 3.2.7 | Forecast | all | Two to five game hours ahead: a line on the weather radio, an entry in the forecast beside the map, a card on the phone's weather page with advice. |
| 3.2.8 | Settings | all | A new row "City events (to see them)" with a button for each and "Forecast one". The six disaster buttons are unchanged. |

### 3.3 The city at night (High and Ultra, cities only)

| # | Part | Behaviour |
|---|------|-----------|
| 3.3.1 | Lit landmarks | Soft glows on crowns and fronts, drawn only from a distance: the Empire State, Chrysler and One World Trade in New York; the Hollywood Sign, City Hall and the towers in Los Angeles; the pyramid's tip, the tall tower and the wheel in Las Vegas; the gold spire and dome in Atlanta. One draw call. Some switch off in the small hours. |
| 3.3.2 | Screens | Times Square's boards glow at night. The nearest screen (one at High, two at Ultra) is added to the game's existing list of extra lights and moves through its colours. |
| 3.3.3 | Windows | The share lit follows the hour, the kind of district the camera is in and the building's height. Las Vegas resorts stay lit all night; offices in Los Angeles and Atlanta go dark late. Miami keeps its old rule exactly. |
| 3.3.4 | Off switch | `game.cityNight.disabled = true` turns all of it off (used for the before pictures). |

### 3.4 Motion vectors for leaves and water

| # | Subject | Result |
|---|---------|--------|
| 3.4.1 | What moves | Near tree crowns and the sea write their true motion. Lakes, the flood sheet and far tree cards are wired but were not exercised in a browser. |
| 3.4.2 | Picture | Upscaled frames closer to native: trees 30.96 to 32.6 dB, sea 28.48 to 29.42 dB. |
| 3.4.3 | When | Only at High and Ultra with the upscaler on. Nothing is drawn at Low or Medium, or when the wind's phase is held. |
| 3.4.4 | Sawgrass | Left on the old method: its vectors measured 3.5 to 4.8 % of a frame in the swamp. |
| 3.4.5 | Lawn grass | Wired, but never drawn in a browser here (the test build has no grass). |

### 3.5 HD texture pack

| # | Subject | Result |
|---|---------|--------|
| 3.5.1 | Build | `node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file` writes `web/dist/SBS-HD-Texture-Pack.sbshdpack`. |
| 3.5.2 | Content | The 72 surface sets that are not inside the app (13 of 85 stay inside). |
| 3.5.3 | Desktop app | Settings, "HD texture pack": Choose file, Verify, Remove. Unpacked into the user's data folder after every file's hash, size and name is checked. |
| 3.5.4 | Browser HD build | A folder `assets/hdpack/` beside the page, filled with `node web/tools/hdpack.mjs unpack`. |
| 3.5.5 | Network | None. There is no download path; "Choose file" is the only way in. |
| 3.5.6 | Takes effect | From the next start of the game, HD edition only. |

## 4.0 Business rules

| # | Rule |
|---|------|
| 4.1 | No texture was added to any shader. The ground, road and wall shaders gained one small number set each (the windows' rule) and nothing else. |
| 4.2 | Nothing of 3.3 runs below High, or in Miami. |
| 4.3 | A city event comes by itself only where the city's table switches it on, in its season, and never while another is under way. |
| 4.4 | A city earthquake keeps what each wall takes under a quarter of the weakest wall's limit. |
| 4.5 | The pack's files may only be named `tex/<name>_(col|nor|ar).ktx2`. Anything else is refused and nothing is written. |
| 4.6 | Miami's map, trees, windows and weather are unchanged. |

## 5.0 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 5.1 | A city has no night table | Nothing of 3.3 is drawn; the windows keep the old rule. |
| 5.2 | A landmark named in a night table is not built | That glow or screen is left out. |
| 5.3 | No brush within 8 km in a hot wind | No fire; the radio says crews are standing by. |
| 5.4 | A cloudburst while a flood is on (or the reverse) | The second does not start: there is one sheet of flood water. |
| 5.5 | A pack file is damaged, altered or has a path trick | Refused; the installed pack, if any, is left untouched. |
| 5.6 | One pack file fails its hash when read in play | That surface stays at its 1024 px version. |

## 6.0 Costs and sizes

### 6.1 Sizes

| # | File | Size |
|---|------|------|
| 6.1.1 | Full edition page | 125.42 MB |
| 6.1.2 | HD edition page (with `--hd-ai --hd-real 140`) | 53.66 MB, plus 217 MB of files beside it |
| 6.1.3 | Light, Mini pages | 30.29 MB, 15.45 MB (about 0.1 MB more each than on main); rebuilt and copied to `play/` |
| 6.1.4 | HD texture pack file | 462.7 MB (outside the app) |
| 6.1.5 | The .exe | Not built here. The round adds about 30 KB of code to it (calculated, not measured). |

### 6.2 Frame time (software drawing on the test machine)

| # | Measurement | Result | How sure |
|---|-------------|--------|----------|
| 6.2.1 | Winter trees, first version | 31 % dearer than the same park in leaf | Clear |
| 6.2.2 | Winter trees, after the fix (whole leaf cards dropped before any pixel) | About 16 % cheaper than in leaf | Clear |
| 6.2.3 | Autumn colour against plain green (same leaves) | 1.4 % and 2.7 % in two runs | Inside the noise |
| 6.2.4 | City night at High, with two to four screen lights | 1.8 %, 6.5 %, 12.7 %, 13.4 % in four runs | Not settled |
| 6.2.5 | City night at High, with one screen light (final) | -0.8 % (six readings from -202 ms to +156 ms on a 377 ms frame) | Not distinguishable from nothing |
| 6.2.5a | Autumn colour, same run | 0.1 % | Not distinguishable from nothing |
| 6.2.6 | City night at Medium (off by rule) | -5.1 % and 5.6 % | Shows the size of the noise |
| 6.2.7 | Leaf motion vectors | 0.6 % in a breeze, 1.2 to 1.6 % in a gale | The pass timed alone |
| 6.2.8 | Sea motion vectors | 0.7 to 0.8 % | The pass timed alone |

Reading: single readings swing by about plus or minus 10 % of a frame on this machine, so the 5 % limit for the four features together is neither shown to be met nor shown to be broken. The cost has to be measured on the owner's PC (10.2).

### 6.3 Shader programs and allocations

| # | Item | Result |
|---|------|--------|
| 6.3.1 | Programs compiled in play | None, in the season, event, night and motion-vector tests and in the existing night test (160 before and after a day and night). |
| 6.3.2 | New programs at load | One for the glows, six for motion vectors. |
| 6.3.3 | Per-frame allocations | None added by design; not measured with the allocation profiler. |

## 7.0 Tests

### 7.1 New tests

| # | Test | Covers | Last result |
|---|------|--------|-------------|
| 7.1.1 | `r22seasons.mjs` | Arithmetic; in each city the season state, the leaf numbers, snow in winter and none in summer, sun height, no program compiled | Passed: New York, Atlanta, Los Angeles, Miami |
| 7.1.2 | `r22events.mjs` | Each event from warning to end, what it does, nothing left behind, no program compiled; the forecast on radio, alerts and phone | Passed: Las Vegas (all), Los Angeles (hot wind, earthquake, forecast), New York (snowstorm, forecast), Atlanta (forecast) |
| 7.1.3 | `r22night.mjs` | Glows and screens present, drawn at night, windows by hour, off at Medium and in Miami, no program compiled | Passed: four cities at High; New York at Medium; Miami. New York re-run on the final code: passed |
| 7.1.4 | `r22mv.mjs`, `r22mv.test.mjs` | Motion on leaves and water, none when still, picture not worse, off at Medium | Passed |
| 7.1.5 | `hdpack.test.mjs`, `hdpack.mjs`, desktop step `hdpack:hd` | Build, install, verify, tamper, path tricks, remove | Passed (the browser and desktop parts were run by the pack's own work before the merge) |
| 7.1.6 | `r22cost.mjs` | Frame time with each feature off and on | Does not pass: see 6.2 |

Note on 7.1.3: the night test checks that the pictures with and without the night lights differ. It does not check that the street is coloured, and it passed while the street was not (2.4).

### 7.2 Existing tests

| # | Test | Build | Result |
|---|------|-------|--------|
| 7.2.1 | boot | lite, Full, Light, Mini | Passed. The Light and Mini files in `play/` were booted again after the last rebuild |
| 7.2.2 | city_boot | lite: New York, Atlanta, Los Angeles, Las Vegas | Passed |
| 7.2.3 | weather.mjs | lite | All checks passed |
| 7.2.4 | weather.test.mjs, cities.test.mjs | node | Passed |
| 7.2.5 | night.mjs | lite | Passed |
| 7.2.6 | r20look.mjs | lite | Passed |
| 7.2.7 | r20taa.mjs (at 640 x 360) | lite | Passed |
| 7.2.8 | hurricane.mjs | lite | Two problems: see 7.4 |
| 7.2.9 | aitex.mjs | Full | Passed on the final code |
| 7.2.10 | hdstream.mjs | HD (plain `--hd`, as the test asks) | Passed on the final code. On the `--hd-ai --hd-real 140` build with a shortened settle time it fails its eviction check, because that build holds 13 real sets for 16 slots and nothing can be evicted |

Most of these ran on builds from a few commits before the last night-light changes. Boot was re-run on the final code.

### 7.3 Windows shader limit (`gl_limits.mjs`, High, day, rain and night)

| # | Edition | Miami | New York | Las Vegas | Los Angeles | Atlanta |
|---|---------|-------|----------|-----------|-------------|---------|
| 7.3.1 | Full | Passed, 13 | Not run | Not run | Not run | Not run |
| 7.3.2 | HD (`--hd-ai --hd-real 140`) | Passed, 15 | Passed, 15 | Passed, 15 | Passed, 15 | Passed, 15 |

Each run takes about 22 minutes here. The Full run in Miami was on a build a few commits before the end; nothing since has added a texture to any shader.

### 7.4 Hurricane test

| # | Problem reported | This branch | Main |
|---|------------------|-------------|------|
| 7.4.1 | Power cut by district | Reported | Reported |
| 7.4.2 | Draw calls not back where they were after the storm (93, then 123) | Reported | Not reported |

7.4.2 is probably the new motion vectors drawing more while it is still windy after the storm. That is a guess; it was not confirmed. (Needs Discussion)

## 8.0 The look at every city (item 6)

| # | Finding | Action |
|---|---------|--------|
| 8.1 | A landmark glow lay over a Las Vegas street as white fog | Fixed: glows are drawn only from beyond about twice their own size. |
| 8.2 | Too many office windows lit at dusk in New York | Trimmed. |
| 8.3 | The Hollywood Sign's floodlight reads as a white bar or haze, not as lit letters | Dimmed. Lit letters need a change in the Los Angeles builder. (Needs Discussion) |
| 8.4 | On New York's longest bridge a tree stands at deck height beside the barrier, and the deck has no lamps at night | Not changed: the bridges session's area. |
| 8.5 | Banding, shimmer | None seen in the street and air views looked at (New York, Atlanta, Las Vegas, Los Angeles; day, dusk, night). Not every picture was examined. |
| 8.6 | Light leaks under bridges and decks | NOT checked: the "under the bridge" view did not get under the deck. |
| 8.7 | Wet streets mirroring the night lights | One wet night picture was taken; not examined. No change was made to the mirror. |

## 9.0 Shared files changed

| # | File | Change |
|---|------|--------|
| 9.1 | `web/build.mjs` | `--hd-pack-file`, an empty placeholder pack folder (+31 lines) |
| 9.2 | `web/src/core/settings.js` | +2 lines: motion vectors on at High, Ultra, HD |
| 9.3 | `web/src/ui/ui.js` | +3 lines: the pack's Settings row |
| 9.4 | `desktop/main.js`, `desktop/preload.js`, `desktop/build-app.mjs` | The pack's four calls (status, choose, verify, remove) |
| 9.5 | `web/src/game/weather/wxgame.js` | The "City events" Settings row, `game.season`, a note on the Season row |
| 9.6 | `web/src/game/phone/weather.js` | The forecast cards and the season line |
| 9.7 | `web/src/game/disasters/disasters.js`, `quake.js` | City events, the forecast ahead, the gentler city earthquake |
| 9.8 | `web/src/world/weather/sim.js`, `weather.js`, `web/src/world/sky.js` | Calendar start day, the season's snow, the sun's path in a city, the hot-wind sky |
| 9.9 | `web/src/world/city.js`, `foliage.js`, `impostor.js`, `pbr/clutter.js`, `water.js`, `everglades/flora.js` | Season numbers on leaves; motion-vector tags |
| 9.10 | `web/src/world/buildings.js`, `facadeplain.js`, `pbr/facade.js` | The windows' rule reads three numbers instead of two fixed ones |
| 9.11 | `web/src/render/xlights.js`, `motion.js`, `pipeline.js`, `web/src/world/pbr/post.js` | Screens offered to the light list; motion vectors; the night module hooked in |
| 9.12 | `web/src/data/cities/newyork.js`, `atlanta.js`, `losangeles.js`, `lasvegas.js` | A `night` table each; `quake: true` for Los Angeles |
| 9.13 | `web/src/world/cities/newyork/landmarks.js` | One line: Times Square's boards marked as screens (a city folder) |
| 9.14 | `docs/ADDING-A-CITY.md`, `web/README.md` | The new fields and a section on the round |

New files: `web/src/world/season.js`, `web/src/world/nightlit.js`, `web/src/render/citynight.js`, `web/src/render/motionsway.js`, `web/src/game/disasters/events.js`, `web/src/assets/hdpack.js`, `desktop/hdpack.js`, `web/tools/hdpack.mjs`, the tests of 7.1, `web/test/r22view.mjs`, `web/test/lib/r22.mjs`.

## 10.0 Open questions

| # | Question |
|---|----------|
| 10.1 | Screens do not visibly light the road or pavement. Cars take the colour in the test build; in the Full edition trees and some walls do. The street lamps' white pools on the road are drawn another way and drown it. Should the road material be made to respond? (Needs Discussion) |
| 10.2 | The 5 % cost limit could not be confirmed here. It needs a measurement on the owner's PC. Switches: `__NH.cityNight.disabled = true` and `__NH.post.pipeline.motion.sway.enabled = false`. (Needs Discussion) |
| 10.3 | A city's season follows today's real date, so a player in December sees New York in winter from the first minute. The alternative is the game's own calendar, which starts in May. (Needs Discussion) |
| 10.4 | Lying snow in a New York winter costs about a quarter of the grip on roads. Keep, or leave the roads clear? (Needs Discussion) |
| 10.5 | Sawgrass, lawn grass and far tree cards: sawgrass is off for cost; the other two are wired but unseen. (Needs Discussion) |
| 10.6 | The pack has no download path and no signature; it applies at the next start. (Needs Discussion) |
| 10.7 | Voices: the pack's mechanism could carry optional voice files, but its name check accepts only texture files today. A second allowed folder and a loader that looks in the pack first would be needed. Not done. (Needs Discussion) |
| 10.8 | The Windows .exe and its file dialog were not run. (Needs Discussion) |

## 11.0 Assumptions and constraints

| # | Item |
|---|------|
| 11.1 | Every picture and timing is from software drawing on a four-core test machine with no graphics chip. |
| 11.2 | One browser ran at a time throughout; that is why parts of the test matrix are missing. |
| 11.3 | For about an hour the branch on the remote did not start (a stray comment removed a closing brace, commits `4efb424` to `9aebfa7`); fixed in `4370cda`. |
| 11.4 | Pictures are in `web/test/shots/r22/gfx/`: `night_<city>_*` (before and after), `event_*`, `mv_*`. |
