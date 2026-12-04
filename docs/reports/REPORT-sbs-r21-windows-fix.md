# SBS - Sandbox Simulator: round 21, missing ground and walls on Windows

## 1.0 Purpose

The owner's screenshots of the desktop app (Intel Arc graphics, Windows) showed bare sand-coloured ground with no roads, and buildings with roofs but no walls. This report says what caused it, what was changed, and how it is now tested.

## 2.0 Summary

| # | Item | Result |
|---|---|---|
| 2.1 | Cause | Three materials (land, roads and pavements, building walls) read more textures at once than Windows allows. Windows graphics drivers allow a shader 16; the software renderer the tests run on allows 32. On Windows those three materials were refused by the driver and were not drawn. |
| 2.2 | Why the tests missed it | Every test ran on the software renderer, which accepted them. Nothing checked the Windows limit. |
| 2.3 | Fix | Textures that were separate are now combined, so each material reads at most 15. No detail was removed. |
| 2.4 | Guard | A new test counts the textures of every shader against the Windows limits on any machine. The game also now says on screen when the graphics chip refuses a shader, instead of drawing nothing. |
| 2.5 | Same fault, earlier report | The "ground unrendered problem" reported after round 19 was very likely this fault. It was misread then as a loading problem. |
| 2.6 | Not tested | The fix has not been run on a Windows PC with a graphics chip from here. The count is exact; the picture on the owner's PC is still to be confirmed (Needs Discussion). |

## 3.0 What was measured

Texture inputs read by the pixel stage of each material, counted from the linked shaders (HD edition, High quality, the settings the owner's PC uses):

| Material | Before | After | Windows limit |
|---|---|---|---|
| Land (grass, sand, earth) | 21 | 14 | 16 |
| Roads and pavements | 20 | 15 | 16 |
| Building walls | 18 | 13 | 16 |
| Everything else | 14 or fewer | 11 or fewer | 16 |

In the Full edition at High quality the land read 18 and the roads 17 before (both refused on Windows); the walls read 15 (drawn).

## 4.0 What was changed

| # | Change | Where | Saves |
|---|---|---|---|
| 4.1 | The three sun-shadow maps are drawn side by side in one texture | web/src/render/csm.js, web/src/render/shafts.js | 2 per lit material |
| 4.2 | The snow map and the burn map share one texture | web/src/world/weather/cover.js | 1 per material |
| 4.3 | The land's three blend maps are the layers of one texture | web/src/world/pbr/terrain.js | 2 on the land |
| 4.4 | The noise, the detail masks and the fine-detail normals are the layers of one texture | web/src/world/pbr/inject.js, pbr.js, detail.js | 2 on land, roads and walls |
| 4.5 | A refused shader is reported on the console and, once, on screen | web/src/render/gllimits.js | - |
| 4.6 | The quality steps the game had taken down on the broken picture are reset once | web/src/core/autotune.js | - |

4.6 in plain words: the game lowers quality by itself when frames are slow and remembers that between sessions. On the owner's PC it had lowered everything while the picture was broken. The fixed build starts from the chosen quality again, once.

## 5.0 Business rules

| # | Rule |
|---|---|
| 5.1 | No shader may read more than 16 textures in its pixel stage, 16 in its vertex stage, or 32 together (Direct3D 11 through Chromium). |
| 5.2 | No shader may use more than 30 varyings, 1024 pixel-stage uniform vectors or 4096 vertex-stage uniform vectors. |
| 5.3 | web/test/gl_limits.mjs must pass on the Full and HD editions at High before a build is sent. |

## 6.0 Error handling

| # | Situation | What the game does |
|---|---|---|
| 6.1 | The graphics chip refuses a shader | The reason goes to the console; one line is shown on screen for 30 seconds asking for a screenshot. The rest of the picture is drawn. |
| 6.2 | The three shadow squares do not fit one texture on a chip with a small texture limit | The largest is halved until they fit. |

## 7.0 Tests

7.1 The new test:

| Test | What it checks |
|---|---|
| web/test/gl_limits.mjs | Starts an edition at a chosen quality from the first load (so the normal maps and HD arrays are read), plays by day, in rain, at night and at three places, then holds every linked shader to the limits in 5.1 and 5.2 and fails if the game reported a refused shader. Varyings cannot be counted from a linked shader, so the test measures them: every shader is given three spare rows and must still link. |

7.2 Results on this build:

| # | Test | Edition, quality | Result |
|---|---|---|---|
| 7.2.1 | gl_limits (day, rain, night, three places) | Full, High | Passed. Most textures read by one shader: 13. All 182 shaders link with three spare varying rows. |
| 7.2.2 | gl_limits (one place) | HD, High | Passed. Most textures: 15. All 180 shaders link with three spare rows. |
| 7.2.3 | gl_limits (one place) | Light, High | Passed. Most textures: 13. All 165 shaders link with three spare rows. |
| 7.2.4 | boot | Full, Light, Mini | Passed. |
| 7.2.5 | Pictures before and after, seven scenes (town, farmland, beach, forest, hills, snow, burnt ground) | Full, High | Match. Mean difference 1.0 to 1.5 parts in 255 (moving cars, people, clouds); the forest scene 4.5 (branches moving in the wind). |
| 7.2.6 | The .exe unpacked and compared with the built app | - | 557 files, identical. |

7.3 Not run:

| # | Item | Why |
|---|---|---|
| 7.3.1 | The .exe on a Windows PC | Cannot be run from here. (Needs Discussion: the owner's confirmation) |
| 7.3.2 | The desktop app's own test suite and the long play tests | The change is in drawing only; the checks above cover it. |

## 8.0 Assumptions and constraints

| # | Item |
|---|---|
| 8.1 | The limits are those Chromium reports on Windows with Direct3D 11. |
| 8.2 | The test machine has no graphics chip, so a driver fault that is not a limit (a shader the Windows compiler rejects for another reason) cannot be seen here. Item 4.5 is there to make such a fault visible on the owner's PC. |
| 8.3 | The combined noise and detail texture uses about 26 MB more graphics memory at High than the three separate ones did. |

## 9.0 Open questions

| # | Question |
|---|---|
| 9.1 | Does the picture now draw fully on the owner's PC? (Needs Discussion) |
| 9.2 | The "Enhancing textures with AI" job runs on the graphics chip in the background. If driving still stutters while its box is on screen, it can be switched off in Settings; whether it is the cause is not known. (Needs Discussion) |
