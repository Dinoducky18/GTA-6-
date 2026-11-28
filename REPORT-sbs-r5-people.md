# Report: Round 5, People (branch `sbs-r5-people`)

## 1.0 Summary

| Item | Result |
| --- | --- |
| 1.1 Goal | Better-looking people (the four playable characters and the townsfolk) at the same frame cost at every quality level |
| 1.2 What changed on screen | Crowds (the cheap far level that everyone past the nearest four shows at quality Low) now wear clothes with smooth collars, sleeves and hems, a belt line, folds and shadows, instead of zigzag edges and "body paint". Close up: soft shadows in the ears, nostrils, eye sockets, lips and between the fingers; folds, seams and stitches in every outfit; six new pairs of shoes |
| 1.3 How | Detail baked in Blender into textures that existed already (no new texture fetches for the near level, no new materials or shader programs), one small 256 x 256 texture for the far level, new shoe models with fewer triangles than the old ones |
| 1.4 Cost | Draw calls: unchanged in every scene. Triangles: slightly fewer in every scene (0.1 to 0.5 % less). Texture memory: +0.25 MB. Single HTML file: +1.19 MB (46.80 MB to 47.98 MB) |
| 1.5 Made with | Blender 5.0.1 (its Python module `bpy`, installed with `uv pip install bpy` for Python 3.11), run headless from scripts committed in `web/tools/blender/people/` |
| 1.6 Not verified | Nothing was measured on a real graphics chip (software rendering only; see 6.0) |

## 2.0 What looked poor before (audit)

Pictures were taken in the studio stage of the full build (`web/test/peopledev.mjs` with a list of
steps): the four characters front, side and back; their faces; a hand; six townsfolk walking and
running; ten townsfolk standing; crowds of 24 at 20, 50 and 100 m; at quality Low and High; by day
and at night.

| # | Where | What was seen | Done in this round? |
| --- | --- | --- | --- |
| 2.1 | Crowds, far level (at Low: everyone past the 4 nearest or 12 m) | Every collar, sleeve end and trouser hem was a zigzag ("bitten" necklines on every T-shirt), because clothes were painted by numbers per corner of a 741-polygon body | Yes (smooth edges) |
| 2.2 | Crowds, far level | Painted clothes looked like skin-tight body paint: one flat colour, no collar, no belt, no folds; shoes were black blobs | Yes (baked shading, hems, belt line) |
| 2.3 | Faces and hands, all levels | Flat: no shadow in the eye sockets, nostrils, ears, at the lips or between fingers | Yes (baked ambient occlusion in the skin) |
| 2.4 | Outfits, near and mid levels | Textures with little depth: no folds at elbows and knees, seams not visible | Yes (folds, seams and stitches baked in) |
| 2.5 | Shoes | Acceptable, but from a third-party pack and a little heavy in triangles | Replaced by six original pairs, lighter |
| 2.6 | Hair at Low, close up | Hair cards read as stiff ribbons with hard edges | No (Needs Discussion: hair is drawn by `hair.js`; a better card texture is the next step) |
| 2.7 | Mara's jeans | White patches at the ankles (a frayed hem piece of the jeans is taken for a sock and dyed the shoe colour) | No, existed before (Needs Discussion) |
| 2.8 | Level-of-detail changes | The switch from real clothes (mid level) to painted ones (far level) was obvious because of 2.1 and 2.2; with those fixed the switch is much less visible. No cross-fade was added (it would add draw calls) | Partly |
| 2.9 | Variety | Townsfolk differ in body, face, skin, hair, outfit and colours (100 people from a fixed seed); no change was needed. Invented patterns for far people were rejected, because they would change at the level switch | No change |
| 2.10 | Faces as shapes, eyes, mouths | The face shapes are made from the base mesh's shape targets (40 sliders per person) and were left as they are; a new head mesh would have broken the expressions, the hair's attachment and the tattoo layout | No (Needs Discussion) |

## 3.0 What was made

### 3.1 Generators (committed source of the models)

| Script (`web/tools/blender/people/`) | Makes | Output (`web/models/people/`) | Size |
| --- | --- | --- | --- |
| `skin_ao.py` | Ambient occlusion of the human base mesh in the skin texture layout | `detail_skin_ao.webp` | 34 KB |
| `outfit_detail.py` (+ `outfit_fold.py`) | For each of the 12 outfits: the cloth hung on the body, a folded copy, its shadows and fold shading baked onto the cloth, seams and stitches along the borders of the cloth's pieces | `detail_outfit_<outfit>.webp` x 12 | 8 to 15 KB each, 131 KB in all |
| `far_detail.py` | A shirt, trousers and shoes, folded, their shading baked into the body's layout, for the far level | `detail_far_shade.webp` | 10 KB |
| `shoes.py` (+ `quantize_glb.mjs`) | Six original shoe designs (loafers, running shoes, work boots, laced leather shoes, trainers, canvas shoes), near and mid level, own textures, fitted to the foot | `shoes.glb` (positions, normals, texture coordinates and fitting stored as 16-bit numbers; textures WebP inside) | 745 KB |
| `to_webp.py`, `common.py` | Conversion to WebP; shared helpers | | |

All of it is original: shapes are written in the scripts and measured from the CC0 MakeHuman base
mesh the game already uses; no logos, nothing from other games, no likeness of real people.

### 3.2 Triangles per level of detail

| Piece | Near | Mid | Far |
| --- | --- | --- | --- |
| Body (unchanged) | 26,756 | 3,140 (men) / 3,168 (women) | 1,460 |
| Shoes 01 and 04, before | 3,320 | 995 | painted |
| Shoes 02, 05, 06, before | 3,064 | 918 | painted |
| Shoes 03 (boots), before | 4,128 | 1,237 | painted |
| All new shoes except boots | 2,896 | 868 | painted |
| New boots | 3,424 | 1,026 | painted |
| Outfits, face parts (unchanged) | 3,240 to 16,672 | 1,132 to 2,507 | painted |

| Other numbers | Before | After |
| --- | --- | --- |
| Bones | 53 (+2 eyes) | 53 (+2 eyes), unchanged |
| Skeleton, clips, poses, ragdoll | | unchanged and compatible (nothing in them was touched) |
| Skin texture layout (tattoos, skin layer) | | unchanged (`tattoos.js` needs no change) |
| Shop items in `styledata.js` | 132 | 132, all working: the new shoes keep the old names `shoes01` .. `shoes06` |
| Hair attachment and collision shapes | | unchanged (the head and body are the same mesh) |

### 3.3 How it reaches the game

| Step | Where |
| --- | --- |
| The build puts `web/models/people/*.webp` and `*.glb` into the people pack's own index | `web/build.mjs`, new function `peopleModels()` (one line added in `peopleBlocks`) |
| The pack reader decodes them; `shoes.glb` replaces the old shoes' meshes and textures | `web/src/game/humanpack.js` (a few lines), new `web/src/game/peoplemodels.js` |
| The detail maps are multiplied into the skin and outfit textures once while loading | `humans.js` `array()` (one line) |
| The far level reads smooth clothing edges from a 256 x 256 texture made at load, and shades with the baked map | `humans.js` skin shader, far branch only |
| The lite build | unchanged (block figures, no pack, so none of the new files) |
| Old saves | unaffected (no saved data changed) |
| Frame floor | unchanged: it still steps quality down, which lowers how many people get the near and mid levels exactly as before |

## 4.0 Cost before and after

Measured with `web/test/people_perf.mjs` (studio stage, a frame including the shadow pass, the
stage's own cost subtracted), this branch against the build before it. Draw calls and triangles do
not depend on the machine; script time is this machine's under load (a rough guide).

| Scene | Quality | Draw calls before / after | Triangles before | Triangles after | Script ms before / after |
| --- | --- | --- | --- | --- | --- |
| One person 1.6 m away | Low | 8 / 8 | 44,878 | 44,710 | 0.28 / 0.23 |
| 20 people 10 to 40 m | Low | 5 / 5 | 39,761 | 39,761 | 0.23 / 0.23 |
| 60 people 4 to 90 m | Low | 10 / 10 | 128,268 | 128,094 | 0.47 / 0.43 |
| One person 1.6 m away | High | 9 / 9 | 129,056 | 128,888 | 0.23 / 0.23 |
| 20 people 10 to 40 m | High | 10 / 10 | 137,742 | 137,092 | 0.52 / 0.47 |
| 60 people 4 to 90 m | High | 10 / 10 | 209,334 | 208,684 | 0.45 / 0.80 (Needs Discussion: one run on a loaded machine; the work per frame did not change, see 4.2) |

| Resource | Before | After | Change |
| --- | --- | --- | --- |
| 4.1 Shader programs | | | none added (the skin, cloth and part programs are the same three; the skin one has a few more lines, compiled while loading as before); see `bprograms` in 5.0 |
| 4.2 Script work per frame | | | none added: everything new happens once while loading (about 0.1 s of extra work at load for the texture multiply and the coverage texture) |
| 4.3 Texture memory | | | +0.25 MB (the far coverage texture, 256 x 256, no mipmaps); the detail maps go into textures that existed |
| 4.4 Single HTML file (full build) | 46.80 MB (49,072,623 bytes) | 47.98 MB (50,316,075 bytes) | +1.19 MB: shoes.glb 0.71 MB, 14 WebP maps 0.18 MB, base64 overhead 0.30 MB |
| 4.5 Lite build | 6.48 MB (6,794,976 bytes) | 6.49 MB (6,809,892 bytes) | +15 KB of code (the new module); no models, block figures as before |

## 5.0 Tests on the final commit

All on the final code (commits up to this report; the report itself changes no code). Browser tests
ran one at a time in Chromium with software rendering. "Full" is the build with the people pack,
"lite" the build with block figures.

| # | Test | Build | Exit code | Notes |
| --- | --- | --- | --- | --- |
| 5.1 | `style.mjs` | full | 0 | clothes shops, wardrobe, skinned figures wear the right meshes |
| 5.2 | `style.mjs` | lite | 0 | |
| 5.3 | `hair_look.mjs` | full | 0 | "all bars held" (hair attachment and collision unchanged) |
| 5.4 | `people_perf.mjs` | full | 0 | numbers in 4.0 (run before and after) |
| 5.5 | `peopledev.mjs` | full | 0 | used for every audit picture (before and after, Low and High, day and night) |
| 5.6 | `studio.mjs` | full | 0 | |
| 5.7 | `missions.mjs` | lite | 0 | |
| 5.8 | `venues.mjs` | lite | 0 | 49 of 49 checks |
| 5.9 | `bodylook.mjs` | lite | 0 | |
| 5.10 | `bprograms.mjs low` | lite | 0 | |
| 5.11 | `budget.mjs` | lite | 1 | 7 views over budget (worst single frames of the street and chase scenes). The untouched base build (`origin/main`, 684219e) gives the same result, exit 1 with the same 7 views, so it is not from this work; the lite build has none of the new people files (Needs Discussion: the budget limits or the scenes) |
| 5.12 | `reload.mjs` | full | 0 | |
| 5.13 | `uicheck.mjs` | lite | 0 | |
| 5.14 | `wave3.mjs` | lite | 0 | |
| 5.15 | `glass.mjs` | lite | 0 | |
| 5.16 | `floorgame.mjs` | lite | 0 | |
| 5.17 | `NH_SMALL=1 NH_NOSHOTS=1 crimes.mjs` | full | 0 | includes loading an old save |
| 5.18 | `straight.test.mjs` (node) | | 0 | |
| 5.19 | `floor30.test.mjs` (node) | | 0 | |
| 5.20 | Full and lite builds | | 0 | `node web/build.mjs`, `node web/build.mjs --lite` |

## 6.0 What could not be verified

| # | Item |
| --- | --- |
| 6.1 | No real graphics chip here: frame times on an Intel HD Graphics 620 were not measured. The argument that the frame cost is the same rests on equal draw calls, fewer triangles, no new shader programs, no new per-frame work and +0.25 MB of texture memory |
| 6.2 | Pictures were taken with software rendering (SwiftShader); colours and shading on a real chip may differ slightly |
| 6.3 | The bakes were done on the neutral body shape; on very large or very thin people the folds and shadows are in the same places, which may be a little off (not seen in the pictures) |
| 6.4 | The outfit folds are deliberately soft so that a dyed garment never looks dirty; whether they should be stronger is a matter of taste (Needs Discussion) |
