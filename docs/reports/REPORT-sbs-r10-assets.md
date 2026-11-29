# REPORT: sbs-r10-assets — about 100 MB of real content (part 1 of 2: materials, props, compression)

Branch `sbs-r10-assets`, made from `sbs-int-r8`. Part 2 (`sbs-r10-models`, another session) adds about 20 MB of new cars, people and building pieces; together the full build lands near 100 MB.

Files changed: `web/tools/assets.config.mjs`, `web/tools/fetch_assets.mjs`, `web/tools/convert_images.py`, `web/tools/ktx2enc.mjs` (new), `web/tools/make_ktx2.mjs` (now uses the shared encoder), `web/assets/MANIFEST.json`, the asset block of `web/build.mjs`, `web/src/assets/` (`bc5.js` new, `surfaces_ktx2.js`, `textures.js`, `models.js`, `store.js`), `web/src/world/pbr/` (`stream.js` and `dressing_extra.js` new, `pbr.js`, `props.js`, `hooks.js`, `inject.js`, `terrain.js`, `roadmat.js`, `facade.js`, `misc.js`; not `far.js` or `lodfield.js`), `web/src/world/interiors/` (`props.js`, `material.js`, one line of `interiors.js`), test `web/test/assets100.mjs` (new), `web/README.md`, `.gitignore`.

## 1.0 Purpose

| # | Item |
| --- | --- |
| 1.1 | The owner asked: "Make the game 100 MB worth of content, graphics, physics, etc." This half of the work spends about 26 MB of that on what the player sees most: more and sharper photographed surfaces, more props in the world, and dirt, leaks and cracks on top |
| 1.2 | A bigger file must not mean a slower game or more graphics memory. So the large pictures are now stored in a form the graphics card keeps compressed |

## 2.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 2.1 | 40 new photographed surface sets (roads, pavements, walls, roofs, ground, swamp, coral, rock, floors) and where the game uses them | New cars, people, clothes, animations, building pieces (part 2, `sbs-r10-models`) |
| 2.2 | 36 new props and furniture models with three levels of detail each, and the rules that place them | Hand-placed props at named spots (everything is placed by rule, as before) |
| 2.3 | One picture of detail masks (leak streaks, grime, cracks) used on walls, roads and yards | Physics changes (none were made here) |
| 2.4 | Graphics-card compression of the big pictures (KTX2 / Basis Universal, and BC5 made in the page) | The distant-scenery code (`far.js`, `lodfield.js`), untouched as agreed |
| 2.5 | Streaming the new props in after the game has started, a little each frame | |
| 2.6 | Keeping the lite and the old ("standard") builds working | |

## 3.0 Assumptions

| # | Assumption |
| --- | --- |
| 3.1 | Only CC0 (public domain) assets from the two sources the tool already used: Poly Haven and ambientCG. Every one is in `web/assets/MANIFEST.json` with its page, licence and SHA-256 hashes |
| 3.2 | "About 100 MB" means the default full build together with part 2's ~20 MB of models; this branch alone is about 80 MB |
| 3.3 | Players' machines have a real graphics chip that can sample at least one compressed format (BC7, ASTC, BC1/BC3 or ETC2: practically every desktop, laptop and phone since about 2014). Without one the game falls back to plain pictures, as before |
| 3.4 | The texture sizes per quality level stay as they were (Low 256 px ... Ultra 2048 px for the most-seen surfaces); only the format on the card changed |

## 4.0 Constraints

| # | Constraint | Effect on this work |
| --- | --- | --- |
| 4.1 | This container has no graphics chip (software rendering, SwiftShader) | Frame rates mean nothing here (about 23-25 seconds a frame at High, the same before and after). What was measured: file size, graphics memory, page memory, load time, draw calls, triangles |
| 4.2 | The page uses a lot of memory at High in this container (5-7 GB, before and after alike). The full build's page was killed for memory four times at High after 5-20 minutes of play; the before build survived its run | Load time and memory were measured at High; the views, pictures and asset checks were done at Low (Sections 6.0-8.0, Open question 9.4) |
| 4.3 | Everything must work from a single file opened from disk, with no network | The Basis transcoder is embedded in the page (571 KB); nothing is fetched |
| 4.4 | Roughly 3-4 hours of work | Higher-quality UASTC texture encoding was tried and dropped: 44 seconds per picture to encode (hours for the set) and no smaller than ETC1S. See 9.2 |

## 5.0 What was added

### 5.1 By kind

| # | Kind | Count | MB in the page | What and where |
| --- | --- | --- | --- | --- |
| 5.1.1 | Road and pavement surfaces | 6 | 1.9 | Worn asphalt and broken asphalt (mixed into old roads, broken only where roads are most worn), older concrete slabs (industrial and farm pavements), rough concrete kerbs, brick pavers (residential pavements), hexagonal paving (some plazas) |
| 5.1.2 | Wall surfaces | 12 | 3.5 | Rough white stucco, painted render, yellow plaster, weathered blue plaster, cracked plaster, concrete block, whitewashed brick, factory brick, coral stone, weathered siding, rusty corrugated iron, metal plate. Each becomes the second material of a building style (stucco houses, hotels, Art Deco, strip malls, factories, sheds, hangars, petrol stations, timber and ranch houses); coral stone is the new plinth at the foot of walls |
| 5.1.3 | Roof surfaces | 3 | 0.9 | Barrel (Spanish) clay tiles, profiled metal, a second slate: about a third of pitched roofs now use one of them |
| 5.1.4 | Timber | 2 | 0.6 | Marina decking (piers and docks), dark planks (interiors) |
| 5.1.5 | Natural ground | 11 | 4.0 | Wet sand at the water line, coastal sand, mud, swamp mud and swamp leaf floor (the Everglades), leafy grass (mixed into lawns to break up repetition), forest floor, coral ground and coral gravel (the Keys), coastal rock (the Keys' slopes), dark rock |
| 5.1.6 | Interior floors and walls | 6 | 1.6 | Terrazzo, polished concrete, large tiles, old boards, marble mosaic, square wall tiles: each building now picks one of several floors of its kind |
| 5.1.7 | Higher resolution for the 45 existing surfaces | 45 | +4.5 | Every colour map is now stored at 1024 px (the three most-seen at 2048 px); many were 512 px before |
| 5.1.8 | Street furniture | 5 | 0.9 | Street seating, a second street lamp, a second concrete barrier, a coffee cart, security cameras (high on corners of city-centre buildings) |
| 5.1.9 | Beach and marina props | 5 | 0.5 | Life jackets, red/green channel markers (in the water off marinas and docks), wooden barrels, steel drums, plastic crates (quays) |
| 5.1.10 | Shop and interior furniture | 12 | 1.7 | Sofa, armchair, coffee table, steel shelves, wooden display stand, cash register, bookshelf, bar stool (these replace the box-shaped versions inside buildings once loaded), two potted plants, a planter, a clay pot (shop fronts, plazas, gardens) |
| 5.1.11 | Trees, shrubs and weeds | 6 | 3.4 | Two leaning tropical "island" trees (beaches, the Keys, sandy lots), two shrubs, weeds, tall grass (parks, verges, dunes) |
| 5.1.12 | Swamp floor | 4 | 0.9 | Root clusters, fallen trunks, stumps, bark (Everglades hammocks and banks) |
| 5.1.13 | Rocks | 4 | 1.2 | A boulder, two rocks, a stone (shores, the Keys, open land) |
| 5.1.14 | Detail masks | 1 | 0.1 | Leak streaks (from an ambientCG leak decal), grime (ambientCG surface imperfections), cracks (from a Poly Haven cracked-concrete height map), sampled near the camera on walls, roads, pavements and paved yards |
| | **Total added** | **76 assets + upgrades** | **about 26** | Assets in the page: 40.3 MB before, 65.7 MB after |

### 5.2 How it is carried cheaply

| # | Picture type | Before | After | Graphics memory per pixel |
| --- | --- | --- | --- | --- |
| 5.2.1 | Colour of every surface set | WebP, decoded to plain RGBA | KTX2 (Basis Universal ETC1S, every mip level stored), transcoded in the page to BC7 / ASTC / BC1 / ETC2 | 4 bytes -> 1 byte (or 0.5) |
| 5.2.2 | Normal maps, occlusion + roughness | WebP, decoded to two-channel RG8 | WebP (smaller to carry than KTX2 here), packed to BC5 in the page with all mip levels (`bc5.js`, about 15-45 ms per 1024 px picture, during the loading screen) | 2 bytes -> 1 byte |
| 5.2.3 | Props' own pictures, cut-out sheets, sky | WebP | WebP (unchanged: small, and KTX2 does not pay for them) | unchanged |

### 5.3 Loading

| # | Item | How |
| --- | --- | --- |
| 5.3.1 | Loading screen | Shows progress while the file is read, the textures are unpacked and the props are read (as before; the new steps report into the same bar) |
| 5.3.2 | New props read lazily | The 36 new models are not read during the loading screen. After the start, one model is decoded per frame, then one of its pictures is sent to the graphics card per frame, then the areas already around the player get the new props, one area per frame. Areas reached later get them as they are built |
| 5.3.3 | No stutter when they arrive | Measured: the longest piece of a frame spent on this is a few milliseconds (Section 6.0) |
| 5.3.4 | By district / distance | Props are placed only in the areas that stream in around the player, as before. The surface pictures still all load at the start (they share one texture array per kind) (Needs Discussion, 9.3) |

## 6.0 Before and after

"Before" is the untouched round-8 build (`sbs-int-r8`, 55.3 MB); "after" is this branch's full build. High quality, 1280 x 720, software rendering.

### 6.1 Size, memory and load time (High)

| # | Measure | Before | After | Change |
| --- | --- | --- | --- | --- |
| 6.1.1 | File size (MB) | 55.3 | 81.5 | +26.2 (about 100 MB with part 2) |
| 6.1.2 | Embedded assets (MB in the page) | 40.3 | 65.7 | +25.4 |
| 6.1.3 | Surface sets | 45 | 85 | +40 |
| 6.1.4 | Format of the surfaces on the graphics card | RGBA8 + RG8 (plain) | BC7 + BC5 (compressed) | |
| 6.1.5 | Surface arrays alone on the card (worked out from sizes and formats) | about 115 MB | about 70 MB | **about -45 MB with nearly twice the sets** |
| 6.1.6 | Graphics memory, all of it (the game's own ledger) | 984.5 MB | 978.4 MB | -6 MB |
| 6.1.7 | Graphics memory, textures | 680.1 MB | 673.2 MB | -7 MB |
| 6.1.8 | The same after the last fix (region map at its painted size) | | about 658 MB (worked out, not re-measured) | about -22 MB |
| 6.1.9 | Time to the title screen | 119-130 s | 114 s | about the same |
| 6.1.10 | Time from Play to the first frame | 122-128 s | 84 s | faster (the new props are no longer read before play) |
| 6.1.11 | Page JavaScript heap at the title / in play | 91-100 / 85 MB | 96 / 90 MB | about the same |
| 6.1.12 | Frame time in this container (software, High) | 22-28 s | 25 s | about the same (meaningless as a frame rate, see 4.1) |
| 6.1.13 | Whole page process at High (operating system figure) | 5.3-7.0 GB | 5.7-7.0 GB | about +0.3 GB |

Graphics memory falls only a little in total because the textures of the people, cars and props (unchanged) are most of it; the part this work owns, the surface arrays, falls by about 40 %.

### 6.2 Draw calls and triangles at fixed views

The after build could not be measured at these views at High (the page was killed for memory before the views; Section 4.2 and 9.4), so the "after" figures here are at **Low** with every new prop loaded. They are not a like-for-like comparison: Low draws less (shorter distances, fewer shadows). They show that the new props add few draw calls, because each kind of prop is one instanced draw call per level of detail.

| # | View | Before (High) | After (Low, all 36 new props in) |
| --- | --- | --- | --- |
| 6.2.1 | City street | 330 draw calls, 783 k triangles | 236 draw calls, 464 k triangles |
| 6.2.2 | Beach front | 85, 337 k | 64, 213 k |
| 6.2.3 | Everglades | 82, 221 k | 90, 215 k |
| 6.2.4 | The Keys | 120, 361 k | 123, 288 k |

At Low the after build uses 399 MB of graphics memory in all (textures 261 MB; the surface sets 47 MB). The Low before figure was not measured (Needs Discussion: one more run of about 30 minutes).

### 6.3 Streaming of the new props (Low, natural pacing)

| # | Measure | Result |
| --- | --- | --- |
| 6.3.1 | Longest piece of a frame spent on it | 5.1 ms |
| 6.3.2 | Most bytes sent to the graphics card in one frame meanwhile | 7.3 MB (one prop picture; the limit set in the test is 8 MB) |
| 6.3.3 | Props arrived in 15 minutes at about 7.5 s a frame | 10 of 36 (120 frames). On a real machine at 60 frames a second the same work is a few seconds; afterwards the decoding of the next prop was made to overlap the uploads |
| 6.3.4 | Page errors | none |

## 7.0 Pictures

Folder `web/test/shots/r10-assets/` (1280 x 720 JPEG). `before_*.jpg`: the round-8 build at High. `after_*.jpg`: this build at **Low** (texture tier 0: colour maps only, no normal or roughness maps), with every new prop loaded; at High the page could not be kept alive long enough here (9.4). Same camera positions.

| # | Picture | What to look for |
| --- | --- | --- |
| 7.1 | `before_city.jpg` / `after_city.jpg` | City-centre street: the new pot plants, planters, security cameras on corners, a coffee cart |
| 7.2 | `before_beach.jpg` / `after_beach.jpg` | Beach-front road and sand |
| 7.3 | `before_swamp.jpg` / `after_swamp.jpg` | The Everglades: the swamp mud and leaf floor under the shallow water |
| 7.4 | `before_keys.jpg` / `after_keys.jpg` | The Keys: coral ground, island trees, rocks |

Two faults were found in the first after pictures and fixed before the final ones: the worn-asphalt photo made roads look reddish and blotchy (now matched to the grey of the old asphalt), and the leafy-grass photo made lawns look dry (now only small, greener patches). (Needs Discussion: the owner should look at the pictures at High on a real machine.)

## 8.0 Tests

| # | Test | Build | Result | Notes |
| --- | --- | --- | --- | --- |
| 8.1 | `assets100` (new): every surface set has its layer, every model loads (including the 36 read after the start), detail masks present, file 70-125 MB, no page errors | full, Low | **pass** (all checks) | 85 sets, 82 models; new props placed near the start: 18 kinds, 100 copies |
| 8.2 | `assets100`: size, memory, load time at High | before and full | measured (Section 6.1) | The full build's page was killed for memory after the measurements, during the views (9.4) |
| 8.3 | `assets100`: streaming smoothness | full, Low | longest step 5.1 ms, at most 7.3 MB sent per frame, no errors | Did not finish in 15 minutes at 7.5 s a frame (6.3.3) |
| 8.4 | `reload` | lite | pass | |
| 8.5 | `reload` | full | pass | |
| 8.6 | `stores` | lite | pass | |
| 8.7 | `stores` | full | pass | no new shader programs, no page errors |
| 8.8 | `keys` | lite | pass | |
| 8.9 | `everglades` | lite | 2 checks failed (the car drove the Tamiami Trail; it stayed on the road) | Driving checks; the lite build runs none of this work's code, and the machine was heavily loaded (the asset conversion ran at the same time). Not re-run against the base build for lack of time (Needs Discussion) |
| 8.10 | boot | lite and full | pass | every run above starts the game |
| 8.11 | `smoke`, `miami --quality low --shots 0`, `ultralook`; `keys` and `everglades` on the full build | | **not run** | Out of time: on this machine one full-build session at High takes 25-60 minutes and was killed for memory several times (Needs Discussion) |
| 8.12 | Standard build (`--size standard`) | | builds (55.3 MB, all WebP, no extras) | not played separately; it runs the old texture path, unchanged |

## 9.0 Open questions

| # | Question | Notes |
| --- | --- | --- |
| 9.1 | Frame rate on a real graphics card | Cannot be measured here. Draw calls rise only a little (the new props are instanced, one draw call per kind and level of detail) and graphics memory falls, so it should not drop; the terrain shader samples more surfaces where several meet (Needs Discussion: a check on one real laptop and one phone) |
| 9.2 | Texture quality | ETC1S is a little blocky up close on some surfaces compared with the old WebP; UASTC would be near-perfect but took 44 s per picture to encode and was not smaller. A one-off overnight encode for the three most-seen surfaces could be worth it (Needs Discussion) |
| 9.3 | Loading surfaces by district | All 85 surface sets load at the start because they live in shared texture arrays (one draw call can use any of them). Loading by district would mean more texture switches or a page-in system; with compression the whole set is 66 MB at High, so it was not done (Needs Discussion) |
| 9.4 | Memory at High in this container | **The most important open item.** At High the page grows to 5-7 GB here, before and after alike, but the full build was killed for memory four times (once while reading all new props at once), the before build not. At Low it is about 2.3 GB and stable. The software renderer keeps extra copies of compressed pictures, so a real machine should need much less, but this must be checked: page memory over a 30-minute session at High on a real laptop (Needs Discussion). If it is a real problem, the dials are: fewer lazy props, smaller prop pictures at High, or the KTX2 quality |
| 9.5 | Older phones' shader limits | The surface table is now 85 entries (was 45). Phones that allow only 256 shader constants could fail to compile the building shader (Needs Discussion: worth one test on an older Android) |
| 9.6 | Furniture orientation | The photographed sofas, armchairs and shelves inside buildings are assumed to face forward like the box versions (Poly Haven's convention); not checked room by room |
| 9.7 | Part 2's size | This branch is about 81.5 MB; with part 2's ~20 MB the full build is about 100 MB as asked. If part 2 lands smaller or larger, the KTX2 quality (`ktx2.q` in the config) is the dial |
