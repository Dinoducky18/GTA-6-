# Round 26 Mini: progress notes (paused at the parent session's request)

Branch `sbs-r26-mini`, started from main `56ca151`. **Work in progress: not tested in the browser yet; do not merge.**

## 1.0 Done

| # | Item | Where |
|---|------|-------|
| 1.1 | Baseline measured (round 25 Mini, reference: SwiftShader, 2x CPU throttle, 640 x 360): avg 20.9 fps, 1 % low 8.5 fps, 0.1 % low 4.5 fps; 88.6 % of frames under 27/s | `web/test/r26perf/before-mini-ref.json` |
| 1.2 | Baseline counts: land 0.79 km²; 31 things to do (2 map activities, 3 races, 3 stunt jumps, 13 missions + 7 set-ups + 3 heists) | `web/test/r26perf/count-before-mini.json` |
| 1.3 | Before pictures of Mini, day/dusk/night/rain, street + wide (round 25 Mini has a fixed midday, so all four are midday) | `web/test/shots/r26mini/*_before.jpg` (wide view to be retaken higher for before and after) |
| 1.4 | Test scripts: real-time fps on the reference (`r26fps.mjs`), map/activity counts (`r26count.mjs`), pictures (`r26shots.mjs`) | `web/test/` |
| 1.5 | One module for all Mini choices of this round (merge-friendly): Modern/Classic look, the whole old island as the map (8 districts, about 8 km²), district mapping, more activity kinds, systems kept, 11 more missions + the Route 40 heist | `web/src/core/mini26.js`; read by `core/edition.js`, `world/plan.js` (WORLD box), `game/activities_map.js` (collectibles) |
| 1.6 | Modern look settings: Medium with Mini trims (1 shadow cascade, bloom, exposure/tone map, FXAA, sky with clouds, env reflections, 4 street lamps, night lights); Classic = round 25 Potato | `web/src/core/settings.js` (`MINI_FORCED_MODERN`), `core/autotune.js` |
| 1.7 | Painted texture sets in the browser (45 sets: colour, normal, occlusion+roughness), cached in IndexedDB, fed to the existing photographic pipeline | `web/src/assets/proctex.js`, hook in `world/pbr/pbr.js` |
| 1.8 | Frame guard: dynamic resolution (down to 50 %) + gentle frame floor, late from 37 ms (27/s); Settings row "Mini look"; day/night clock back in Modern | `web/src/core/miniguard.js`, `core/floor.js` / `core/dynres.js` (`lateCap`), `game/game.js` |
| 1.9 | CC0 asset profiles small, look, lookstd downloaded locally (not committed) for Light and the Content pack | `web/assets/` |

## 2.0 Next (in order)

| # | Step |
|---|------|
| 2.1 | Build Mini (`node web/build.mjs --mini`) and boot it: the last build passed `node --check`, but the new start (bigger island, painted textures) has not been seen to reach the title screen yet. Debug script: page errors and load progress every 3 s |
| 2.2 | Check that the painted textures look right (pictures), tune colours; check first-start time (target under about 20 s) and cached start |
| 2.3 | Measure with `r26fps.mjs --throttle 2 --w 640 --h 360` and tune the guard until the 1 % low is 27 or better; then firstdrive and drive_stutter before/after |
| 2.4 | Check the added missions resolve their places on the island (missions.mjs, heistgo.mjs on Mini); old faults (missions/heistgo in Miami, NY boat, The Four) |
| 2.5 | Content pack rebuild (needs `fetch_assets.mjs` people profile too), Light size/speed check, test list of the brief, after pictures, `REPORT-sbs-r26-mini.md` |

## 3.0 How to resume

1. `git checkout sbs-r26-mini`; the round 25 Mini for "before" comparisons: `git show 56ca151` build, or rebuild it from main.
2. If `web/assets/small|look|lookstd` are gone (new container): `node web/tools/fetch_assets.mjs --profile small` (then `look`, `lookstd`).
3. Continue at 2.1. One browser at a time; stop only your own processes by their id (no pkill/killall).

Open item (Needs Discussion): which real device the owner plays Mini on; the reference above stands in for it.

## 4.0 Owner's answers received before the pause (to apply when resuming)

| # | Answer | What it changes |
|---|--------|-----------------|
| 4.1 | Mini is played on a Dell Latitude 3120/3190 school laptop: Celeron N4120/N5100 or Pentium Silver, Intel UHD 600 / Jasper Lake UHD, 4 GB shared memory, 1366 x 768, Windows, Chrome/Edge, possibly school-managed | The 27 fps floor (1 % lows too) is for this class. Reference to state against it; default drawn size at or below 1366 x 768 with dynamic resolution; tab memory well under 1 GB; few shader programs, draw calls and passes (few lights, small shadow map); light first load and texture painting for a slow processor |
| 4.2 | The laptop may not be able to load packs | Mini must look its best with no pack at all (the painted textures are the main look; packs are a bonus) |
| 4.3 | Merge the Look pack and Content pack into ONE pack for Light and Mini (under 22,000,000 bytes) if better | Loader must still accept the two old packs, or refuse them with a plain message |
| 4.4 | Best-settings picker runs automatically on the first start only, then remembers | Mini start pick in `core/miniguard.js` / `core/bestpick.js` |
| 4.5 | People HD skins stay off at Low | Protect frame rate |
| 4.6 | Another session (sbs-r26-people) edits the people code | Do not edit `web/src/game/humans.js`, `hair.js`, `poses.js`, `figure.js` |
