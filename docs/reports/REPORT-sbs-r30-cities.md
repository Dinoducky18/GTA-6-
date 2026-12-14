# Report: Round 30, four new cities (Chicago, San Francisco, New Orleans, Seattle)

Branch `sbs-r30-cities` (from `main`). The game now has 10 cities.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | New cities | Chicago, San Francisco, New Orleans, Seattle: each playable from the city chooser, by travel, and in the content pack list |
| 1.2 | How the maps were made | Each city is drawn **by rule** from a short design file (coast, rivers, hills, street grids, districts, landmarks). Nothing is copied from real map data. A new tool turns the design into the same kind of map file the other cities use. |
| 1.3 | Checks in the browser | Start-up, story, activities and drive-through pass in all four cities. Grand heist: none in these cities (same as several existing cities). Graphics-limits check: shader counts are well inside the limit, but the check cannot finish on this machine (see 6.4). |
| 1.4 | Speed | Drive-through: the game code takes 2.5 to 3.1 ms per frame (median) in the new cities. Houston, measured the same way, takes 2.7 ms. |
| 1.5 | Download size | Mini build 14.15 MB → 14.56 MB (+0.41 MB of code). The four maps are 1.94 MB together and go in the content pack, not in Mini. |
| 1.6 | Content pack | The people models are kept. The pack stays within 22 MB; the pack tool's minimum room for building looks goes from 5.5 MB to 4.0 MB (6.3). |
| 1.7 | Existing cities | Unchanged except three small shared fixes listed in 5.0. Checks on Houston and New York still pass. |

## 2.0 Purpose, Scope, Assumptions, Constraints

### 2.1 Purpose

Add four well-known American cities, each easy to recognise from its shape and landmarks. Each city also gets its own weather, buildings, traffic, people, story and activities, at the same level of detail as the round 30 cities.

### 2.2 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 2.2.1 | City layout, districts, landmarks, building styles, trees, weather, traffic and people styles | Real map data from OpenStreetMap or any other source |
| 2.2.2 | Shops, garages, hospitals, police stations, petrol stations (placed by the shared rules) | A grand heist for the new cities |
| 2.2.3 | One five-step story per city and 3 activities per city | New npm packages, changes to security settings (CSP) |
| 2.2.4 | Content pack list, Mini decision, travel between cities | Building the content pack itself (see 6.5) |

### 2.3 Assumptions

| # | Assumption |
|---|------------|
| 2.3.1 | "Recognisable" means the general shape: lake and river for Chicago, peninsula and bridges for San Francisco, the river bend for New Orleans, the sound and lakes for Seattle. Streets and blocks are invented. |
| 2.3.2 | Landmark names are original. Real business names were replaced with invented ones (for example "Brothers Pan Pies", "The Alligator Room"). |
| 2.3.3 | Travel to and from the new cities works the same way as for the existing cities: chooser, airport and travel screen. |

### 2.4 Constraints

| # | Constraint | Effect |
|---|-----------|--------|
| 2.4.1 | No graphics card on this machine (software drawing) | Pictures are softer and foggier than on a real computer. Frame times are for the game code only. |
| 2.4.2 | No texture and model files on this machine (`web/assets` missing) | The content pack could not be built, and the graphics-limits check cannot finish (6.4). |
| 2.4.3 | One browser test at a time, always with a time limit | All checks were run one after another |

## 3.0 The four cities

### 3.1 Overview

| # | City | Districts | Landmarks | Buildings | Shops and services | Map file |
|---|------|-----------|-----------|-----------|--------------------|----------|
| 3.1.1 | Chicago | 23 | 18 | about 57,000 | 97 | 510 KB |
| 3.1.2 | San Francisco | 31 | 18 | about 55,000 | 68 | 504 KB |
| 3.1.3 | New Orleans | 26 | 22 | about 50,000 | 71 | 454 KB |
| 3.1.4 | Seattle | 23 | 20 | about 49,000 | 64 | 473 KB |

Existing map files for comparison: Las Vegas 161 KB, New York 748 KB, Atlanta 869 KB, Houston 1,021 KB, Los Angeles 1,619 KB.

### 3.2 What makes each city recognisable

| # | City | Shape and character | Example landmarks (original names) | Weather |
|---|------|---------------------|------------------------------------|---------|
| 3.2.1 | Chicago | Lake shore to the east, river with branches through the centre, the Loop of tall towers, an elevated railway loop, opening bridge houses, a long lakefront park | Ninefold Tower, The Mirror Bean, The Great Tiered Fountain, Festival Pier, The Elevated Loop | Cold winters with snow, windy, lake-effect snow |
| 3.2.2 | San Francisco | Peninsula with water on three sides, steep hills, a red suspension bridge to the north and a long bay bridge to the east, an island prison | The Red Bridge, The Bay Span, Needle Pyramid, The Crooked Street, The Painted Row, The Rock | Mild all year, sea fog some mornings and evenings (new fog setting, 5.2) |
| 3.2.3 | New Orleans | The river's crescent bend with levees, the old square-grid quarter, streetcar avenues, raised cemeteries, a ferry to the west bank | Cathedral Square, The Magnolia Belle, Saint Louis Cemetery, The Crescent Dome, City Park Oak Alley | Hot and humid, cloudbursts, flooding, hurricanes |
| 3.2.4 | Seattle | Waterfront on the sound with piers, steep hills, a ship canal and lakes to the north, an industrial island to the south | The Needle Tower, Bluff Market, The Pier Wheel, Ballard Locks, The Bridge Troll, Gas Works Park | Frequent drizzle, fog now and then, occasional snow |

### 3.3 Story and activities

| # | City | Story (5 steps) | Activities |
|---|------|-----------------|------------|
| 3.3.1 | Chicago | "Lake Effect" | Beat the Train, Lake Shore Run, River Bridges |
| 3.3.2 | San Francisco | "Fault Line" | Bridge to Bridge, Crooked Street, Hill Climb |
| 3.3.3 | New Orleans | "Second Line" | Levee Run, Second Line, Streetcar Chase |
| 3.3.4 | Seattle | "Slack Water" | Ferry Race (by lent speedboat), Hill Bomb, Fish Run |

## 4.0 Test results

### 4.1 New cities

| # | Check | Chicago | San Francisco | New Orleans | Seattle |
|---|-------|---------|---------------|-------------|---------|
| 4.1.1 | Map rules (`cities.test`) | Pass | Pass | Pass | Pass |
| 4.1.2 | Map sweep: nothing in water, on roads or floating (`city_sweep.test`) | Pass | Pass | Pass | Pass |
| 4.1.3 | Faces are distinct (`faces`) | Pass | Pass | Pass | Pass |
| 4.1.4 | Start-up (`city_boot`) | Pass | Pass | Pass | Pass |
| 4.1.5 | Story, 5 checks (`city_story`) | 5 of 5 | 5 of 5 | 5 of 5 | 5 of 5 |
| 4.1.6 | Activities (`citygames`) | 2 of 2 | 2 of 2 | 2 of 2 | 2 of 2 |
| 4.1.7 | Drive-through (`city_tour`): game code per frame, median / 95 % / worst | 2.6 / 8.7 / 63.5 ms | 3.1 / 10.0 / 282.1 ms | 2.6 / 8.9 / 61.8 ms | 2.5 / 8.4 / 66.8 ms |
| 4.1.8 | Grand heist (`grand`) | No heist in this city | Same | Same | Same |
| 4.1.9 | Graphics limits (`gl_limits`): most textures one shader reads (limit 16) | 8 | 8 | 8 | 8 |

San Francisco's single worst frame (282 ms) came on a steep hill while the next area was being built. Its 95 % figure is normal. **(Needs Discussion)** whether to look into it further on a real computer.

### 4.2 Existing cities

| # | Check | Result |
|---|-------|--------|
| 4.2.1 | `city_sweep` New York, Houston | Pass |
| 4.2.2 | Houston drive-through (baseline) | Pass; 2.7 / 15.4 / 164.9 ms |
| 4.2.3 | Houston story with a saved game | Pass (after the fix in 5.1.1) |

## 5.0 Changes to shared files

### 5.1 Fixes (help every city)

| # | File | Change | Why |
|---|------|--------|-----|
| 5.1.1 | `web/src/game/game.js` | Load the list of car types (one import line) | Loading a saved game with a car crashed in every city. This was already broken on `main`. |
| 5.1.2 | `web/src/world/miami/build.js` | A city can ask for no street-sign posts below the water line (`kerbsDry`) | Chicago's river bridges put sign posts in the river. Only Chicago turns this on. |
| 5.1.3 | `web/src/game/citygames/index.js` | Activities may say their marker is on water | Needed by the Seattle Ferry Race. Other activities are unchanged. |

### 5.2 New settings

| # | File | Change |
|---|------|--------|
| 5.2.1 | `web/src/world/weather/sim.js` | A city may set `fogs` (how often fog rolls in, mornings and evenings). Only San Francisco, New Orleans and Seattle set it. Cities without it behave exactly as before. |

### 5.3 One line or row each (the city lists)

`core/city.js`, `data/cities/index.js`, `world/cities/index.js`, `world/cities/runtime.js`, `assets/lookpack_format.js`, `story/city/index.js`, `citygames/index.js`, `citygames/sightlines.js`, `travel/skyline.js`, `grand/visitors.js`, `ui/guide_art.js`, `audio/neuralvoice/voices.js`, `game/propsites.js`, `game/streetlife.js`, and the two test lists `city_sweep.test.mjs` and `faces.mjs`.

### 5.4 New tool

| # | File | What it does |
|---|------|--------------|
| 5.4.1 | `web/tools/city/synth.mjs` | Turns a design file (`web/tools/city/designs/<city>.mjs`) into a map, with streets, bridges, traffic lights, buildings, trees, shops and districts. The existing converter then makes the game's map file. How to use it: `docs/ADDING-A-CITY.md` section 3.8. |

### 5.5 Fixes after the first review of the pictures

| # | Problem seen | Cause | Fix |
|---|--------------|-------|-----|
| 5.5.1 | Aerial views washed out by haze in all four cities | The picture script ran at the "very low" preset this machine picks for itself, with a 450 m view distance and haze to match. The game's 30 fps safeguard also cut the view back. New York looked the same with the same script. | The picture script now uses the High preset, 2,600 m view distance, full resolution, safeguard off and clear weather (the way `atlanta_shots.mjs` does). Fog in play is also halved: San Francisco 3 → 1.4, Seattle 1.5 → 0.7, New Orleans 1 → 0.5, so it is an occasional weather event. |
| 5.5.2 | Chicago: white bits floating over the park | Snow on lamp posts and benches, broken up by the half-resolution preset; Chicago also lay deeper snow (12 cm) than New York (9 cm) | Pictures at full resolution; Chicago's winter snow set to New York's 9 cm |
| 5.5.3 | San Francisco: the red bridge's cables looked like floating stepped red blocks | The fixed scenery can only draw level boxes, so the cables were stacks of flat pieces | The main cables and hangers of both bridges are now drawn by the city's runtime as smooth sloped pieces, hangers down to the deck. Towers, piers, railings and lamps unchanged. |
| 5.5.4 | Seattle: the needle tower read as thin lines | Its legs were stacks of thin drums | Three pairs of thick sloped legs (drawn by the city's runtime), touching at the waist and spreading under the saucer, with cross-braces and struts under the saucer |
| 5.5.5 | Floating or overlapping objects | | `city_sweep` run again for all four cities: nothing wrong |

## 6.0 Size, packaging and the Mini build

### 6.1 Build sizes

| # | Build | `main` | This branch | Change |
|---|-------|--------|-------------|--------|
| 6.1.1 | Mini | 14.15 MB | 14.56 MB | +0.41 MB (code only: stories, activities, city data) |
| 6.1.2 | Light (without textures, as built here) | 14.77 MB | 15.17 MB | +0.40 MB |

### 6.2 Mini decision

| # | Option | Mini size | Recommendation |
|---|--------|-----------|----------------|
| 6.2.1 | Put the four maps inside Mini | about 16.5 MB | No: Mini grows by 1.94 MB, and it would need to load more at start. |
| 6.2.2 | Leave the maps out of Mini; Mini players get them from the content pack (same as the other added cities) | 14.56 MB | **Yes (chosen).** Start-up is not slower: a city's map is only read when the player goes there. |
| 6.2.3 | The +0.41 MB of code in Mini | | **(Needs Discussion)**: accept it, or load the city stories and activities only with the pack. |

### 6.3 Content pack (22,000,000-byte limit)

| # | Part | Bytes |
|---|------|-------|
| 6.3.1 | Pack header | 320,000 |
| 6.3.2 | All nine city maps (four new: 1,940,562) | 6,358,851 |
| 6.3.3 | People models | about 10,930,000 |
| 6.3.4 | Room left for building looks | about 4,390,000 |
| 6.3.5 | Smallest room the pack tool accepts before it drops the people | was 5,500,000; now **4,000,000** |

**Result:** the people models stay in the pack. The building looks get about 4.4 MB instead of about 6.3 MB before the new cities, so the least useful look files (the sharpest extra textures, which the tool adds last) are left out.

| # | Option considered | Outcome |
|---|-------------------|---------|
| 6.3.6 | Lower the pack tool's minimum look room (chosen) | Done: 5.5 MB → 4.0 MB in `web/tools/lookpack.mjs`. One file, people kept, about 0.4 MB of spare room. |
| 6.3.7 | Raise the 22 MB pack limit to 24 MB | Not done in this round. The same number is the size check the game applies when a player loads a pack, so changing it was held back for the owner's approval. **(Needs Discussion)** It would give the looks about 2 MB back. |
| 6.3.8 | A second small pack for the four new cities (about 2 MB) | Not needed now; kept as the fallback if the people grow. |

### 6.4 Graphics-limits check

The check fails on this machine for every city, `main` included, because the texture files are not here, so the game cannot start at the quality the check asks for. Its counts (8 textures per shader at most, against a limit of 16, and no shader failing to build) are fine. **(Needs Discussion)**: rerun `gl_limits` on a machine with the asset files.

### 6.5 Pack not built here

The content pack could not be built because `web/assets/small` is missing on this machine. The numbers above are worked out from the file sizes. **(Needs Discussion)**: build it once on the asset machine to confirm.

## 7.0 Known limits

| # | City | Limit | Flag |
|---|------|-------|------|
| 7.1 | All four | People kept in the pack, with about 1.9 MB fewer building looks (6.3) | (Needs Discussion) 22 MB → 24 MB limit |
| 7.2 | Seattle | The freeway is drawn as a main road, so the freeway test does not apply to it | (Needs Discussion) |
| 7.3 | New Orleans | Streetcars share the road with cars, with no separate track | (Needs Discussion) |
| 7.4 | Seattle | Ferries, cable cars and streetcars are decoration: cars do not collide with them | (Needs Discussion) |
| 7.5 | New Orleans | The red streetcar line runs on Levee Road rather than the Canal Street avenue | (Needs Discussion) |
| 7.6 | San Francisco | The island prison (The Rock) can only be reached by boat | By design |
| 7.7 | All four | The pictures come from software drawing, so the air, landmark and night views are softer and darker than on a real computer. Look and feel should be checked on a real computer. | (Needs Discussion) |
| 7.8 | All four | The map files are 454 to 510 KB, smaller than New York (748 KB) and Houston (1,021 KB), because they hold fewer small paths and shapes. Building counts are similar. | (Needs Discussion) |

## 8.0 Pictures

In `web/test/shots/r30cities/`, five per city: `<city>_downtown_street.jpg`, `<city>_downtown_air.jpg`, `<city>_residential.jpg`, `<city>_landmark.jpg`, `<city>_night.jpg`. To take them again: `NH_HTML=<lite build> NH_CITY=<city> node web/test/r30_cities_shots.mjs`. The landmarks shown are The Mirror Bean (Chicago), The Red Bridge (San Francisco), Cathedral of the Three Spires (New Orleans) and The Needle Tower (Seattle).

## 9.0 Open Questions

| # | Question | Flag |
|---|----------|------|
| 9.1 | Content pack: approve raising the 22 MB limit to 24 MB so the building looks get their room back (6.3.7)? | (Needs Discussion) |
| 9.2 | Accept +0.41 MB of code in Mini (6.2.3)? | (Needs Discussion) |
| 9.3 | Who reruns `gl_limits` and the pack build on the asset machine (6.4, 6.5)? | (Needs Discussion) |
| 9.4 | Add a grand heist for any of the new cities in a later round? | (Needs Discussion) |
| 9.5 | Fix the limits in 7.2 to 7.5 now, or in a later round? | (Needs Discussion) |
