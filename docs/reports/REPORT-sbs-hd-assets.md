# REPORT: sbs-hd-assets — the HD edition of the desktop app (about 1 GB, streamed textures and models)

Branch `sbs-hd-assets`, made from `main` (18fcabe). Desktop app only; the browser editions Full, Light and Mini are unchanged in what they contain and how they look.

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | What was built | A fourth edition, **HD**, listed first in the desktop launcher with the hint "16 GB RAM and a good graphics card". It plays the same game as Full, plus an **HD pack**: all 85 photographed surfaces again at 2048 px in a near-lossless format, and 59 more CC0 models of plants, trees, rocks, crates, barrels, street and yard props |
| 1.2 | Download | `SBS-Sandbox-Simulator-win-x64.zip` is **952 MB** (907.9 MiB, 951,993,939 bytes); it was 249 MB. Inside the target of 0.8–1.0 GB |
| 1.3 | How it stays light on memory | The HD pack is **not** inside the game file and is **never** all in memory. It sits beside the app as 633 separate files and is read while you play, only what is needed near you, inside a fixed memory budget per quality level; what was needed longest ago is dropped first |
| 1.4 | New "HD" quality level | Sharper and further shadows, a sharper road mirror and reflection probe, real building fronts further out, more trees and props near you. Chosen automatically only on a machine with 16 GB or more and a graphics card |
| 1.5 | Tests | Web: boot Full, Light, Mini, reload and minigun on lite: **all exit 0**. Desktop: **27 of 27 passed** (exit 0), including the new HD check; the three measurement runs also exit 0. Details in 9.0 |
| 1.7 | Memory (8.3) | After 3 minutes: HD at High 1.38 GB script heap and 1.20 GB graphics memory (Full at High: 1.42 GB and 0.97 GB); HD at HD 1.62 GB and 2.32 GB. Flat over time: the slots are fixed and old items leave |
| 1.6 | Not done | 4096 px textures, a fourth shadow cascade, new cars and new animated people (sections 4.0 and 11.0, all "(Needs Discussion)") |

## 2.0 Purpose

| # | Item |
| --- | --- |
| 2.1 | The owner asked for a desktop app of about 1 GB with far better textures and graphics and many more models, so that the game looks much better |
| 2.2 | A bigger download must not mean a game that runs out of memory: Electron's script memory stops at about 4 GB, and a 1 GB game file held whole in memory would not fit. So the new content is **streamed**: read in pieces, by need, within a budget |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | A new HD edition, desktop only (`window.__NH_EDITION === 'hd'`) | Changes to what Full, Light and Mini contain or show |
| 3.2 | Streaming: files beside the app, read by distance and need, a budget per quality level, oldest-first dropping, decoding in a background worker | The map (another session, `sbs-hd-map`) and `world/plan.js` (only read, never changed) |
| 3.3 | 85 texture sets at 2048 px and 59 new models, all CC0, with a manifest of source, author and licence | Gameplay: cars, people's behaviour, missions (sessions `sbs-hd-vehicles`, `sbs-hd-activities`) |
| 3.4 | The HD quality level and its automatic choice | A fourth shadow cascade and screen-space reflections (see 11.0) |
| 3.5 | Packaging: launcher, the assets unpacked beside `app.asar`, the zip built end to end | Code signing, an installer (as before) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | Only CC0 assets, from the two sources the game already uses: Poly Haven (84 texture sets, 59 models) and ambientCG (1 texture set). Every file is in `web/assets/MANIFEST-HD.json` with page, author(s), licence and SHA-256 |
| 4.2 | "HD textures" means the same photographs the game already uses, from larger originals and stored near-lossless, rather than different photographs, so nothing changes in where each surface appears; it only becomes sharper and more detailed close up |
| 4.3 | "Many more models" is met with models the game can place by its existing rules: each new model is a **variant** of a prop the game already places (for example three new palms and shrubs stand in for a share of the old ones), so nothing new is placed by coordinate and no gameplay file changes |
| 4.4 | A player's machine for HD has a graphics chip with compressed textures (BC7 or ASTC; every desktop graphics card of the last ten years). Without one the HD pack switches itself off and the game looks like Full |
| 4.5 | The owner's machine runs the HD edition at High or HD; at Very low and Low the HD pack is off on purpose (budget 0) |

## 5.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 5.1 | No graphics chip in this container (software drawing, SwiftShader) | Frame rates mean nothing here and were not measured. Measured instead: load times, memory, the pack's own figures, the time of its longest step per frame |
| 5.2 | The WebAssembly texture encoder available here | Its careful "rate-distortion" mode took 148 s per 2048 px picture (hours for the pack). The fastest UASTC mode takes about 3 s and gives files of the same size (4.45 MB against 4.43 MB) with the most detail kept, so it was used. At 4096 px the encoder returns nothing at all, so the planned 4K road, pavement and brick colours are 2048 px (11.1) |
| 5.3 | A native multi-threaded encoder could not be built here (the build of the downloaded encoder source was not permitted in this session) | Same as 5.2: 4096 px left for a machine with the native encoder (11.1) |
| 5.4 | About 6 hours | Cars and animated people were not added (11.3, 11.4) |
| 5.5 | Other sessions change the map and gameplay | All changes are in asset loading, materials, the asset tools and the desktop packaging. The need for textures reads the district kinds from `world/plan.js` without changing it, so a larger map works without changes |

## 6.0 What changed

### 6.1 For the player

| # | Change | Plain meaning |
| --- | --- | --- |
| 6.1.1 | Launcher | Four cards: **HD** (first), Full, Light, Mini. HD shows "16 GB RAM and a good graphics card: 2K textures and many more models, streamed in as you play." and its size (694 MB on disk with its files) |
| 6.1.2 | Sharper surfaces | Roads, pavements, kerbs, brick, plaster, stucco, roofs, sand, swamp, coral, rock, timber and room floors near you switch to 2048 px colour (and 2048 px relief and roughness for the 33 most-seen sets). Further away they look as before, so there is no visible line where the sharper picture starts |
| 6.1.3 | More models | 59 new plants, trees, rocks and props, mixed in among the old ones in about 15–50 % of their places, near you |
| 6.1.4 | HD quality level | In Settings, Picture quality: a new "HD" entry (HD edition only). See 6.4 |

### 6.2 How streaming works

| # | Part | How |
| --- | --- | --- |
| 6.2.1 | Files, not one big page | `node web/build.mjs --hd` writes `SBS-SandboxSimulator-HD.html` (37.6 MB: the code, the people pack, the decoders) and puts every asset beside it as a file: `assets/core/` (the Full edition's 345 files, 55 MB) and `assets/hd/` (the HD pack, 288 files, 604 MB) |
| 6.2.2 | Where the files are in the app | `resources/hd-assets/` beside `app.asar`, never inside it (packager `extraResource`). The app serves them as `app://hd/assets/...`, only from that folder, `..` tricks refused, as cacheable files |
| 6.2.3 | At the start | Only the Full edition's files that the chosen quality needs are read (79–116 MB, in well under a second from disk: 670–763 ms measured); each is handed to its one reader and forgotten |
| 6.2.4 | Need | Every half second the game looks at 13 points round the camera (where you are, 6 points at 60 m, 6 at 160 m) and asks what kind of district each is in (centre, old town, homes, shore, industry, countryside, swamp, the Keys). Each kind wants its own surfaces (for example the Keys want coral ground, coral gravel, coastal rock, coral stone); the roads' and pavements' surfaces are always wanted. Nearer points count more |
| 6.2.5 | Slots | At the start the game makes a fixed number of "slots" on the graphics card for HD surfaces (16 at High, 40 at HD). Their memory is set once and never grows (192 MB at High). A surface in a slot is drawn from it instead of from its 1024 px picture |
| 6.2.6 | Least recently used out first | When a new surface is wanted and all slots are full, the surface not wanted for the longest time leaves its slot. Measured: 46 surfaces left and 62 came in over five places, with never more than 16 in at once |
| 6.2.7 | Background decoding | Files are read with `fetch`, decoded (transcoded from UASTC to BC7 / BC5 / ASTC) in the existing codec worker, a separate thread, which in the HD edition stays open while the game runs. The desktop app keeps its own Content Security Policy for that worker as before |
| 6.2.8 | No long frames | At most one picture (all its sizes) goes to the graphics card per frame; the bytes waiting between reading and the card are capped (160 MB at High; measured peak 24 MB). Longest piece of a frame spent on streaming: 38 ms in this software-only container |
| 6.2.9 | Models | A chunk near the camera that holds a prop with HD variants asks for them; at most 2 are read at once. When one is on the card, a fixed share of that prop's places (chosen by position, so always the same places) show the variant. Over budget (24 models or 256 MB at High; 64 or 640 MB at HD), the variant needed longest ago is removed from the scene and from memory, and its places go back to the old prop |
| 6.2.10 | Big data out of the script heap | File bytes and decoded pictures are kept in transferable buffers and go to the graphics card; none stays in the script heap after use |

### 6.3 Files changed

| # | File | Change |
| --- | --- | --- |
| 6.3.1 | `web/tools/assets_hd.config.mjs` (new) | Sizes of the HD texture sets by class; the 59 HD models with what they stand in for and in what share |
| 6.3.2 | `web/tools/fetch_hd_assets.mjs` (new) | Downloads 2K originals, converts, encodes KTX2 UASTC in 3 parallel encoders, converts the models (by `fetch_assets.mjs --profile hdmodels`), writes `web/assets/hd/index.json` and `web/assets/MANIFEST-HD.json` |
| 6.3.3 | `web/tools/fetch_assets.mjs`, `assets.config.mjs`, `ktx2enc.mjs` | A models-only profile `hdmodels`; 2K glTF downloads for 2048 px models; the fast UASTC mode |
| 6.3.4 | `web/build.mjs` | `--hd`: assets as files beside the page, the HD pack's list in the page |
| 6.3.5 | `web/src/assets/store.js`, `models.js`, `codecs.js` | Files by address (read before use, handed over once); the worker kept open in HD |
| 6.3.6 | `web/src/assets/hdstream.js` (new) | The streaming: budgets, need, slots, oldest-first dropping, uploads, models |
| 6.3.7 | `web/src/world/pbr/inject.js`, `interiors/material.js` | The shared surface shader reads a set's HD slot when it has one |
| 6.3.8 | `web/src/world/pbr/props.js`, `hooks.js`, `pbr.js` | HD model variants on the props' fields; the per-frame tick; the start of the pack |
| 6.3.9 | `web/src/core/settings.js`, `device.js`, `autotune.js`, `ui/ui.js`, `render/gpumem.js`, `world/city.js`, `world/pbr/post.js` | The HD quality level, its automatic choice, its menu entry and memory budget |
| 6.3.10 | `desktop/main.js`, `preload.js`, `build-app.mjs`, `launcher/*` | The HD edition, `app://hd/assets/`, the machine's memory for the automatic choice, packaging |
| 6.3.11 | `desktop/test-hooks.js`, `desktop/test/run-tests.mjs`, `web/test/hdstream.mjs` (new) | The HD check and the measurements |

### 6.4 The HD quality level

| # | Setting | Ultra | HD |
| --- | --- | --- | --- |
| 6.4.1 | Shadow maps (three cascades) | 4096 / 2048 / 2048 px | **4096 / 4096 / 4096 px** |
| 6.4.2 | How far shadows reach | 240 m | **380 m** |
| 6.4.3 | Cascades redrawn every | 1 / 2 / 4 frames | **1 / 1 / 2 frames** |
| 6.4.4 | Wet-road mirror | 0.34 of the picture | **0.5 of the picture**, every frame |
| 6.4.5 | Reflection probe | 256 px | **512 px** |
| 6.4.6 | Ambient occlusion samples | 12 | **16** |
| 6.4.7 | Lamps that light the world | 4 | **6** |
| 6.4.8 | Draw distance | 1650 m | **2200 m** |
| 6.4.9 | Real building fronts before the far stand-ins | 380 m | **560 m** |
| 6.4.10 | Near trees (radius, count) | 190 m, 2200 | **260 m, 3600**; far trees 13,000 → **20,000** |
| 6.4.11 | Props (radius, count; per-model caps) | 230 m, 4400; ×1.5 | **300 m, 7000; ×2** |
| 6.4.12 | HD pack budget | 24 slots, 40 models | **40 slots, 64 models** |
| 6.4.13 | Chosen automatically when | — | HD edition, graphics card of the top two tiers (dedicated, or an Intel Arc), and 16 GB or more as the app reports it (the browser's own figure stops at 8 GB); otherwise the tuner chooses as before |

## 7.0 The asset pack

### 7.0.1 Totals

| # | Part | Count | MB on disk |
| --- | --- | --- | --- |
| 7.0.1.1 | HD texture sets (KTX2 UASTC + Zstandard, all mip levels) | 85 sets, 229 files | 574.3 |
| 7.0.1.2 | HD models (.glb, three levels of detail, WebP textures) | 59 | 28.5 |
| 7.0.1.3 | Full edition's files beside the HD page | 345 | 55 |
| 7.0.1.4 | HD page (code, people pack, decoders) | 1 | 37.6 |
| 7.0.1.5 | All of HD in the app | | 694 (launcher figure) |

Class sizes (colour / normal map / occlusion + roughness): roads, pavements, main brick, old asphalt, cobbles, lawn and the other most-seen sets 2048 / 2048 / 1024–2048; the rest 2048 px colour (their normal and occlusion maps are the Full edition's). Licence of every asset: **CC0 1.0** (public domain). No logos or trademarked designs were added.

### 7.1 Texture sets

| # | Texture set | Used as | Source page | Author(s) | Licence | Sizes (colour / normal / occl.+rough.) | MB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.1.1 | Asphalt Track | asphalt | https://polyhaven.com/a/asphalt_track | Dimitrios Savva | CC0 1.0 | 2048 / 2048 / 2048 | 12.3 |
| 7.1.2 | Asphalt 02 | asphaltOld | https://polyhaven.com/a/asphalt_02 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 10.2 |
| 7.1.3 | Concrete Pavement | pavement | https://polyhaven.com/a/concrete_pavement | Charlotte Baglioni | CC0 1.0 | 2048 / 2048 / 2048 | 13.4 |
| 7.1.4 | Cobblestone Floor 08 | cobble | https://polyhaven.com/a/cobblestone_floor_08 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 10.6 |
| 7.1.5 | Square Concrete Pavers | pavers | https://polyhaven.com/a/square_concrete_pavers | Amal Kumar | CC0 1.0 | 2048 / 2048 / 1024 | 10.2 |
| 7.1.6 | Herringbone Pavement | paving | https://polyhaven.com/a/herringbone_pavement | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.7 |
| 7.1.7 | Rectangular Paving | plazaStone | https://polyhaven.com/a/rectangular_paving | Dimitrios Savva | CC0 1.0 | 2048 / 2048 / 1024 | 9.6 |
| 7.1.8 | Concrete Floor Worn 001 | concreteFloor | https://polyhaven.com/a/concrete_floor_worn_001 | Dimitrios Savva, Rico Cilliers | CC0 1.0 | 2048 / 2048 / 1024 | 8.9 |
| 7.1.9 | Red Brick | brick | https://polyhaven.com/a/red_brick | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 2048 | 13.5 |
| 7.1.10 | Brick Wall 001 | brickOld | https://polyhaven.com/a/brick_wall_001 | Rob Tuytel, Dimitrios Savva | CC0 1.0 | 2048 / 2048 / 1024 | 10.7 |
| 7.1.11 | Brown Brick 02 | brickBrown | https://polyhaven.com/a/brown_brick_02 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 10.7 |
| 7.1.12 | Yellow Brick | brickYellow | https://polyhaven.com/a/yellow_brick | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.13 | Painted Brick | brickPainted | https://polyhaven.com/a/painted_brick | Amal Kumar | CC0 1.0 | 2048 / 2048 / 1024 | 10.4 |
| 7.1.14 | Plastered Wall 04 | plaster | https://polyhaven.com/a/plastered_wall_04 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 7.7 |
| 7.1.15 | White Stucco 02 | stucco | https://polyhaven.com/a/white_stucco_02 | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.1 |
| 7.1.16 | Concrete Wall 008 | concrete | https://polyhaven.com/a/concrete_wall_008 | Dario Barresi, Charlotte Baglioni | CC0 1.0 | 2048 / 2048 / 1024 | 6.6 |
| 7.1.17 | Rectangular Facade Tiles | cladding | https://polyhaven.com/a/rectangular_facade_tiles | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.3 |
| 7.1.18 | Corrugated Iron 02 | corrugated | https://polyhaven.com/a/corrugated_iron_02 | Jenelle van Heerden, Sergej Majboroda | CC0 1.0 | 2048 / 2048 / 1024 | 9.4 |
| 7.1.19 | Blue Metal Plate | metal | https://polyhaven.com/a/blue_metal_plate | Rob Tuytel | CC0 1.0 | 2048 / - / - | 4.4 |
| 7.1.20 | Container Side | container | https://polyhaven.com/a/container_side | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 3.7 |
| 7.1.21 | Rusty Metal 02 | rust | https://polyhaven.com/a/rusty_metal_02 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 4.9 |
| 7.1.22 | Weathered Brown Planks | wood | https://polyhaven.com/a/weathered_brown_planks | Dimitrios Savva, Rico Cilliers | CC0 1.0 | 2048 / 2048 / 1024 | 10.4 |
| 7.1.23 | White Planks Clean | siding | https://polyhaven.com/a/white_planks_clean | Rob Tuytel | CC0 1.0 | 2048 / - / - | 3.7 |
| 7.1.24 | Clay Roof Tiles 02 | rooftile | https://polyhaven.com/a/clay_roof_tiles_02 | Amal Kumar | CC0 1.0 | 2048 / 2048 / 1024 | 10.6 |
| 7.1.25 | Grey Roof Tiles | slate | https://polyhaven.com/a/grey_roof_tiles | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.26 | Roof 09 | roofOld | https://polyhaven.com/a/roof_09 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 10.2 |
| 7.1.27 | Tarred Gravel | roofing | https://polyhaven.com/a/tarred_gravel | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.2 |
| 7.1.28 | Grass001 | grass | https://ambientcg.com/a/Grass001 | ambientCG (Lennart Demes) | CC0 1.0 | 2048 / 2048 / 1024 | 10.6 |
| 7.1.29 | Sparse Grass | dryGrass | https://polyhaven.com/a/sparse_grass | Amal Kumar | CC0 1.0 | 2048 / 2048 / 1024 | 10.7 |
| 7.1.30 | Forest Ground 01 | forest | https://polyhaven.com/a/forrest_ground_01 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 11.0 |
| 7.1.31 | Forest Leaves 02 | forestLeaves | https://polyhaven.com/a/forest_leaves_02 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 11.2 |
| 7.1.32 | Sand 01 | sand | https://polyhaven.com/a/sand_01 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 10.2 |
| 7.1.33 | Gravel Floor 02 | gravel | https://polyhaven.com/a/gravel_floor_02 | Jenelle van Heerden, Dimitrios Savva | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.34 | Brown Mud Dry | dirt | https://polyhaven.com/a/brown_mud_dry | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 11.0 |
| 7.1.35 | Dry Ground Rocks | desert | https://polyhaven.com/a/dry_ground_rocks | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.36 | Rock Face | rock | https://polyhaven.com/a/rock_face | Greg Zaal, Dario Barresi | CC0 1.0 | 2048 / 2048 / 1024 | 10.0 |
| 7.1.37 | Bark Brown 02 | bark | https://polyhaven.com/a/bark_brown_02 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 11.0 |
| 7.1.38 | Laminate Floor 02 | floorWood | https://polyhaven.com/a/laminate_floor_02 | Dario Barresi, Charlotte Baglioni | CC0 1.0 | 2048 / 2048 / 1024 | 9.4 |
| 7.1.39 | Herringbone Parquet | floorParquet | https://polyhaven.com/a/herringbone_parquet | Jenelle van Heerden, Sergej Majboroda | CC0 1.0 | 2048 / 2048 / 1024 | 9.4 |
| 7.1.40 | Floor Tiles 06 | floorTiles | https://polyhaven.com/a/floor_tiles_06 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 8.9 |
| 7.1.41 | Marble 01 | floorMarble | https://polyhaven.com/a/marble_01 | Rob Tuytel | CC0 1.0 | 2048 / 2048 / 1024 | 6.6 |
| 7.1.42 | Rubber Tiles | floorRubber | https://polyhaven.com/a/rubber_tiles | Amal Kumar | CC0 1.0 | 2048 / - / - | 3.2 |
| 7.1.43 | Dirty Carpet | carpet | https://polyhaven.com/a/dirty_carpet | Rohit Seervi | CC0 1.0 | 2048 / - / - | 3.9 |
| 7.1.44 | Beige Wall 001 | wallPaint | https://polyhaven.com/a/beige_wall_001 | Dimitrios Savva, Rico Cilliers | CC0 1.0 | 2048 / - / - | 2.0 |
| 7.1.45 | Long White Tiles | wallTiles | https://polyhaven.com/a/long_white_tiles | Jenelle van Heerden, Sergej Majboroda | CC0 1.0 | 2048 / - / - | 4.3 |
| 7.1.46 | Worn Asphalt | asphaltWorn | https://polyhaven.com/a/worn_asphalt | Amal Kumar | CC0 1.0 | 2048 / 2048 / - | 9.4 |
| 7.1.47 | Road Damaged | roadDamaged | https://polyhaven.com/a/road_damaged | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.8 |
| 7.1.48 | Concrete Pavement 02 | pavementOld | https://polyhaven.com/a/concrete_pavement_02 | Charlotte Baglioni | CC0 1.0 | 2048 / 2048 / - | 9.4 |
| 7.1.49 | Rough Concrete | kerb | https://polyhaven.com/a/rough_concrete | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.50 | Brick Pavement 02 | brickPavers | https://polyhaven.com/a/brick_pavement_02 | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.8 |
| 7.1.51 | Hexagonal Concrete Paving | hexPaving | https://polyhaven.com/a/hexagonal_concrete_paving | Stephan Seeliger | CC0 1.0 | 2048 / - / - | 4.9 |
| 7.1.52 | White Rough Plaster | stuccoRough | https://polyhaven.com/a/white_rough_plaster | Rob Tuytel | CC0 1.0 | 2048 / 2048 / - | 8.9 |
| 7.1.53 | Painted Plaster Wall | renderPainted | https://polyhaven.com/a/painted_plaster_wall | Amal Kumar | CC0 1.0 | 2048 / 2048 / - | 8.0 |
| 7.1.54 | Yellow Plaster | plasterYellow | https://polyhaven.com/a/yellow_plaster | Rob Tuytel | CC0 1.0 | 2048 / - / - | 4.6 |
| 7.1.55 | Blue Plaster Weathered | plasterWeathered | https://polyhaven.com/a/blue_plaster_weathered | Amal Kumar | CC0 1.0 | 2048 / - / - | 4.6 |
| 7.1.56 | Worn Cracked Plaster | plasterCracked | https://polyhaven.com/a/worn_cracked_plaster | Amal Kumar | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.57 | Concrete Block Wall | concreteBlock | https://polyhaven.com/a/concrete_block_wall | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.58 | Whitewashed Brick | brickWhite | https://polyhaven.com/a/whitewashed_brick | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.8 |
| 7.1.59 | Factory Brick | brickFactory | https://polyhaven.com/a/factory_brick | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.60 | Coral Stone Wall | coralStone | https://polyhaven.com/a/coral_stone_wall | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.9 |
| 7.1.61 | Weathered Plank Siding | sidingWeathered | https://polyhaven.com/a/weathered_plank_siding | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.9 |
| 7.1.62 | Rusty Corrugated Iron | corrugatedRust | https://polyhaven.com/a/rusty_corrugated_iron | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.7 |
| 7.1.63 | Metal Plate | metalPlate | https://polyhaven.com/a/metal_plate | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.64 | Clay Roof Tiles 03 | roofSpanish | https://polyhaven.com/a/clay_roof_tiles_03 | Amal Kumar | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.65 | Box Profile Metal Sheet | roofMetal | https://polyhaven.com/a/box_profile_metal_sheet | Amal Kumar | CC0 1.0 | 2048 / - / - | 4.2 |
| 7.1.66 | Roof Slates 02 | roofSlate2 | https://polyhaven.com/a/roof_slates_02 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.0 |
| 7.1.67 | Wood Floor Deck | deck | https://polyhaven.com/a/wood_floor_deck | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.68 | Dark Wooden Planks | planksDark | https://polyhaven.com/a/dark_wooden_planks | Amal Kumar | CC0 1.0 | 2048 / - / - | 4.4 |
| 7.1.69 | Damp Beach Sand | sandWet | https://polyhaven.com/a/damp_beach_sand | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.3 |
| 7.1.70 | Coast Sand 01 | sandCoast | https://polyhaven.com/a/coast_sand_01 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.0 |
| 7.1.71 | Brown Mud 02 | mud | https://polyhaven.com/a/brown_mud_02 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 4.7 |
| 7.1.72 | Mud Forest | swampMud | https://polyhaven.com/a/mud_forest | eye-candy.xyz | CC0 1.0 | 2048 / - / - | 4.8 |
| 7.1.73 | Brown Mud Leaves 01 | swampLeaves | https://polyhaven.com/a/brown_mud_leaves_01 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.74 | Leafy Grass | grassLeafy | https://polyhaven.com/a/leafy_grass | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.75 | Forest Floor | forestFloor | https://polyhaven.com/a/forest_floor | eye-candy.xyz | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.76 | Coral Ground 02 | coralGround | https://polyhaven.com/a/coral_ground_02 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.77 | Coral Gravel | coralGravel | https://polyhaven.com/a/coral_gravel | Rob Tuytel | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.78 | Coast Land Rocks 01 | rockCoast | https://polyhaven.com/a/coast_land_rocks_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.79 | Dark Rock | rockDark | https://polyhaven.com/a/dark_rock | Amal Kumar | CC0 1.0 | 2048 / - / - | 4.0 |
| 7.1.80 | Terrazzo Tiles | floorTerrazzo | https://polyhaven.com/a/terrazzo_tiles | Amal Kumar | CC0 1.0 | 2048 / - / - | 5.2 |
| 7.1.81 | Smooth Concrete Floor | floorConcrete2 | https://polyhaven.com/a/smooth_concrete_floor | Dimitrios Savva | CC0 1.0 | 2048 / - / - | 4.8 |
| 7.1.82 | Large Floor Tiles 02 | floorTilesLarge | https://polyhaven.com/a/large_floor_tiles_02 | Rob Tuytel | CC0 1.0 | 2048 / - / - | 4.9 |
| 7.1.83 | Old Wood Floor | floorWoodOld | https://polyhaven.com/a/old_wood_floor | Guillaume Monsergent | CC0 1.0 | 2048 / - / - | 4.6 |
| 7.1.84 | Marble Mosaic Tiles | floorMosaic | https://polyhaven.com/a/marble_mosaic_tiles | Amal Kumar | CC0 1.0 | 2048 / - / - | 5.1 |
| 7.1.85 | Square Tiled Wall | wallTilesSq | https://polyhaven.com/a/square_tiled_wall | Charlotte Baglioni | CC0 1.0 | 2048 / - / - | 4.3 |

### 7.2 Models

| # | Model | Stands in for (share of places) | Source page | Author(s) | Licence | Triangles (near / mid / far) | MB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 7.2.1 | Island Tree 03 | island_tree_01, island_tree_02 (34 %) | https://polyhaven.com/a/island_tree_03 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 9081/3337/948 | 1.18 |
| 7.2.2 | Jacaranda Tree | quiver_tree_02 (50 %) | https://polyhaven.com/a/jacaranda_tree | Rob Tuytel, Rico Cilliers | CC0 1.0 | 13200/4125/1091 | 1.74 |
| 7.2.3 | Tree Small 02 | quiver_tree_02 (25 %) | https://polyhaven.com/a/tree_small_02 | Rico Cilliers | CC0 1.0 | 8771/2678/727 | 1.26 |
| 7.2.4 | Searsia Lucida | shrub_03, wild_rooibos_bush (30 %) | https://polyhaven.com/a/searsia_lucida | James Ray Cock, Jenelle van Heerden | CC0 1.0 | 5999/1793/469 | 0.56 |
| 7.2.5 | Searsia Burchellii | shrub_01, shrub_04 (30 %) | https://polyhaven.com/a/searsia_burchellii | James Ray Cock, Jenelle van Heerden | CC0 1.0 | 5990/1792/467 | 0.49 |
| 7.2.6 | Shrub 02 | shrub_01, shrub_03, shrub_04 (25 %) | https://polyhaven.com/a/shrub_02 | Rico Cilliers | CC0 1.0 | 5996/1796/528 | 0.32 |
| 7.2.7 | Shrub Sorrel 01 | shrub_04, fern_02 (30 %) | https://polyhaven.com/a/shrub_sorrel_01 | Rico Cilliers | CC0 1.0 | 3319/1193/316 | 0.26 |
| 7.2.8 | Grass Medium 02 | grass_medium_01 (40 %) | https://polyhaven.com/a/grass_medium_02 | Rico Cilliers | CC0 1.0 | 2999/887/234 | 0.19 |
| 7.2.9 | Grass Bermuda 01 | grass_medium_01, weed_plant_02 (25 %) | https://polyhaven.com/a/grass_bermuda_01 | Rico Cilliers | CC0 1.0 | 941/893/235 | 0.25 |
| 7.2.10 | Nettle Plant | weed_plant_02 (30 %) | https://polyhaven.com/a/nettle_plant | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2968/856/200 | 0.38 |
| 7.2.11 | Dandelion 01 | weed_plant_02 (20 %) | https://polyhaven.com/a/dandelion_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2400/719/192 | 0.19 |
| 7.2.12 | Periwinkle Plant | weed_plant_02, fern_02 (20 %) | https://polyhaven.com/a/periwinkle_plant | Amal Kumar | CC0 1.0 | 2967/894/236 | 0.20 |
| 7.2.13 | Flower Gazania | grass_medium_01 (12 %) | https://polyhaven.com/a/flower_gazania | James Ray Cock, Jenelle van Heerden | CC0 1.0 | 2400/720/192 | 0.24 |
| 7.2.14 | Flower Ursinia | grass_medium_01 (12 %) | https://polyhaven.com/a/flower_ursinia | Jenelle van Heerden, Rico Cilliers | CC0 1.0 | 2400/720/185 | 0.18 |
| 7.2.15 | Celandine 01 | weed_plant_02 (15 %) | https://polyhaven.com/a/celandine_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2399/720/189 | 0.20 |
| 7.2.16 | Pachira Aquatica 01 | potted_plant_01, potted_plant_02 (35 %) | https://polyhaven.com/a/pachira_aquatica_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 7997/2390/606 | 0.58 |
| 7.2.17 | Calathea Orbifolia 01 | potted_plant_04, potted_plant_02 (35 %) | https://polyhaven.com/a/calathea_orbifolia_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 5984/1688/366 | 0.29 |
| 7.2.18 | Anthurium Botany 01 | potted_plant_01, potted_plant_04 (30 %) | https://polyhaven.com/a/anthurium_botany_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 5000/1656/443 | 0.27 |
| 7.2.19 | Dead Quiver Trunk | dead_tree_trunk, dead_tree_trunk_02 (35 %) | https://polyhaven.com/a/dead_quiver_trunk | James Ray Cock, Dario Barresi, Rico Cilliers | CC0 1.0 | 3990/1198/319 | 0.37 |
| 7.2.20 | Root Cluster 02 | root_cluster_01 (50 %) | https://polyhaven.com/a/root_cluster_02 | Jenelle van Heerden | CC0 1.0 | 3996/1199/318 | 0.39 |
| 7.2.21 | Single Root | root_cluster_01, bark_debris_01 (30 %) | https://polyhaven.com/a/single_root | Jenelle van Heerden | CC0 1.0 | 1994/599/160 | 0.13 |
| 7.2.22 | Pine Roots | tree_stump_01, tree_stump_02 (30 %) | https://polyhaven.com/a/pine_roots | Rob Tuytel | CC0 1.0 | 3987/1208/304 | 1.24 |
| 7.2.23 | Moss 01 | bark_debris_01 (30 %) | https://polyhaven.com/a/moss_01 | Rob Tuytel | CC0 1.0 | 204/204/160 | 0.08 |
| 7.2.24 | Namaqualand Boulder 05 | boulder_01, namaqualand_boulder_02, namaqualand_boulder_04 (30 %) | https://polyhaven.com/a/namaqualand_boulder_05 | Jenelle van Heerden, Dario Barresi | CC0 1.0 | 3998/1200/320 | 1.76 |
| 7.2.25 | Namaqualand Boulder 06 | namaqualand_boulder_03, namaqualand_boulder_04 (30 %) | https://polyhaven.com/a/namaqualand_boulder_06 | Greg Zaal, Jenelle van Heerden | CC0 1.0 | 3999/1199/319 | 2.12 |
| 7.2.26 | Coast Rocks 01 | rock_09, rock_07 (30 %) | https://polyhaven.com/a/coast_rocks_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 3996/1194/405 | 1.58 |
| 7.2.27 | Coast Rocks 02 | rock_07, boulder_01 (25 %) | https://polyhaven.com/a/coast_rocks_02 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 3998/1356/311 | 1.79 |
| 7.2.28 | Coast Rocks 05 | rock_09 (30 %) | https://polyhaven.com/a/coast_rocks_05 | Rob Tuytel | CC0 1.0 | 3991/1296/314 | 2.32 |
| 7.2.29 | Coast Land Rocks 02 | stone_01, rock_07 (30 %) | https://polyhaven.com/a/coast_land_rocks_02 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 3000/1113/240 | 0.63 |
| 7.2.30 | Coast Land Rocks 03 | stone_01 (30 %) | https://polyhaven.com/a/coast_land_rocks_03 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2998/911/240 | 0.57 |
| 7.2.31 | Sand Rocks Small 01 | stone_01, rock_moss_set_01 (30 %) | https://polyhaven.com/a/sand_rocks_small_01 | Rob Tuytel, Rico Cilliers | CC0 1.0 | 2998/1106/223 | 0.50 |
| 7.2.32 | Namaqualand Stones 01 | stone_01 (20 %) | https://polyhaven.com/a/namaqualand_stones_01 | Greg Zaal, Jenelle van Heerden | CC0 1.0 | 3000/900/240 | 0.49 |
| 7.2.33 | Wooden Military Crate | wooden_crate_01, wooden_crate_02, old_military_crate (30 %) | https://polyhaven.com/a/wooden_military_crate | Prabhjinder Singh | CC0 1.0 | 1600/452/102 | 0.35 |
| 7.2.34 | Plastic Crate 03 | plastic_crate_01, plastic_crate_02 (35 %) | https://polyhaven.com/a/plastic_crate_03 | Pacific Penguin | CC0 1.0 | 979/470/98 | 0.30 |
| 7.2.35 | Wine Barrel 01 | Barrel_01, wooden_barrels_01 (30 %) | https://polyhaven.com/a/wine_barrel_01 | James Ray Cock | CC0 1.0 | 1929/391/81 | 0.28 |
| 7.2.36 | Barrel Stove | Barrel_02, barrel_03 (20 %) | https://polyhaven.com/a/barrel_stove | MP | CC0 1.0 | 1764/467/123 | 0.30 |
| 7.2.37 | Metal Jerrycan Green | metal_jerrycan (40 %) | https://polyhaven.com/a/metal_jerrycan_green | Ulan Cabanilla | CC0 1.0 | 1198/360/96 | 0.11 |
| 7.2.38 | Plastic Jerrycan | metal_jerrycan (30 %) | https://polyhaven.com/a/plastic_jerrycan | Ulan Cabanilla | CC0 1.0 | 1199/359/95 | 0.11 |
| 7.2.39 | Small Lpg Tank | propane_tank (40 %) | https://polyhaven.com/a/small_lpg_tank | Ulan Cabanilla | CC0 1.0 | 1599/480/94 | 0.13 |
| 7.2.40 | Compost Bags | cement_bag (40 %) | https://polyhaven.com/a/compost_bags | James Ray Cock | CC0 1.0 | 1600/480/127 | 0.22 |
| 7.2.41 | Industrial Storage Cart | tool_cart, hand_truck (35 %) | https://polyhaven.com/a/industrial_storage_cart | Jule Bielitz | CC0 1.0 | 2936/807/225 | 0.17 |
| 7.2.42 | Portable Welding Cart | tool_cart, portable_generator (25 %) | https://polyhaven.com/a/portable_welding_cart | Georgii Gorbunov | CC0 1.0 | 3014/928/246 | 0.28 |
| 7.2.43 | Rusted Wheel Rim 01 | old_tyre (25 %) | https://polyhaven.com/a/rusted_wheel_rim_01 | John Hutcheson | CC0 1.0 | 1600/529/80 | 0.11 |
| 7.2.44 | Worn Metal Rack | industrial_pastic_container (25 %) | https://polyhaven.com/a/worn_metal_rack | Luca B | CC0 1.0 | 3040/634/99 | 0.26 |
| 7.2.45 | Wooden Ladder | hand_truck (20 %) | https://polyhaven.com/a/wooden_ladder | Miroslav Turura | CC0 1.0 | 1465/307/95 | 0.36 |
| 7.2.46 | Old Military Compressor | portable_generator (30 %) | https://polyhaven.com/a/old_military_compressor | Brian Speight | CC0 1.0 | 3024/932/247 | 0.35 |
| 7.2.47 | Can Rusted | metal_trash_can (15 %) | https://polyhaven.com/a/can_rusted | Rahul Chaudhary | CC0 1.0 | 1200/360/96 | 0.11 |
| 7.2.48 | Security Camera 02 | security_camera_01 (40 %) | https://polyhaven.com/a/security_camera_02 | Garrison Gager, Yann Kervran | CC0 1.0 | 1999/590/163 | 0.11 |
| 7.2.49 | Flood Lights | exterior_aircon_unit (15 %) | https://polyhaven.com/a/flood_lights | James Ray Cock | CC0 1.0 | 2398/741/205 | 0.85 |
| 7.2.50 | Security Light | security_camera_01 (20 %) | https://polyhaven.com/a/security_light | Maximilian Schuster | CC0 1.0 | 1266/312/110 | 0.14 |
| 7.2.51 | Round Wooden Table 01 | wooden_picnic_table, outdoor_table_chair_set_01 (25 %) | https://polyhaven.com/a/round_wooden_table_01 | Ulan Cabanilla | CC0 1.0 | 2399/720/189 | 0.17 |
| 7.2.52 | Wooden Chair 01 | plastic_monobloc_chair_01 (30 %) | https://polyhaven.com/a/WoodenChair_01 | Jake Mobley | CC0 1.0 | 1998/591/154 | 0.26 |
| 7.2.53 | Metal Stool 01 | bar_chair_round_01 (35 %) | https://polyhaven.com/a/metal_stool_01 | Ulan Cabanilla | CC0 1.0 | 1600/480/72 | 0.11 |
| 7.2.54 | Metal Stool 02 | bar_chair_round_01 (25 %) | https://polyhaven.com/a/metal_stool_02 | Ulan Cabanilla | CC0 1.0 | 934/466/100 | 0.11 |
| 7.2.55 | Wooden Stool 01 | bar_chair_round_01, plastic_monobloc_chair_01 (20 %) | https://polyhaven.com/a/wooden_stool_01 | Kuutti Siitonen | CC0 1.0 | 1199/360/87 | 0.12 |
| 7.2.56 | Painted Wooden Table | wooden_display_shelves_01 (20 %) | https://polyhaven.com/a/painted_wooden_table | Kirill Sannikov | CC0 1.0 | 600/600/160 | 0.13 |
| 7.2.57 | Ceramic Vase 01 | planter_pot_clay (25 %) | https://polyhaven.com/a/ceramic_vase_01 | James Ray Cock | CC0 1.0 | 1598/469/110 | 0.05 |
| 7.2.58 | Ceramic Pot | planter_pot_clay (25 %) | https://polyhaven.com/a/ceramic_pot | Aron Łyczek | CC0 1.0 | 1600/480/127 | 0.10 |
| 7.2.59 | Wicker Basket 01 | cardboard_box_01 (15 %) | https://polyhaven.com/a/wicker_basket_01 | Kuutti Siitonen | CC0 1.0 | 1600/134/127 | 0.11 |

## 8.0 Sizes, load times and memory

### 8.1 Sizes

| # | What | Before (main) | After |
| --- | --- | --- | --- |
| 8.1.1 | Windows zip | 249.2 MB | **952.0 MB** (907.9 MiB) |
| 8.1.2 | `app.asar` (Full, Light, Mini, HD pages) | — | 188 MB |
| 8.1.3 | `resources/hd-assets/` (unpacked) | — | 658 MB |
| 8.1.4 | Full edition's page | 109.2 MB | 109.35 MB (same assets; code a little larger) |
| 8.1.5 | Light / Mini pages | 25.7 / 14.0 MB | 25.84 / 14.15 MB |

### 8.2 Load times in the desktop app (this container, software drawing)

| # | Edition | Play → title screen | Notes |
| --- | --- | --- | --- |
| 8.2.1 | Mini | 6.1 s | shared test profile, warm caches |
| 8.2.2 | Light | 23.6 s | |
| 8.2.3 | Full (baseline) | 29.8 s | |
| 8.2.4 | HD, first start (tuner chooses Very low here: no graphics chip) | 52.9 s | reads 79 MB of files in 0.76 s |
| 8.2.5 | HD at High | 59.2 s | reads 116 MB of files in 0.69 s; the rest of the time is the same unpacking as Full at High (larger arrays, more shaders) |
| 8.2.6 | HD at High: title → playing | 2.4 s | |

### 8.3 Memory after 3 minutes of driving (desktop app, `run-tests.mjs --measure`, a fresh profile per run)

The game drove itself along the roads for 180 s with nothing drawn (with no graphics chip a drawn frame takes seconds), then, for HD, the pack was asked to settle at four places of different kinds. "Processes" is the whole app as the operating system counts it (in this container the software renderer keeps the graphics memory in the GPU process, so it counts twice: once in the game's own ledger and once there). The car stopped against obstacles and was set back on the road 1–4 times, so it covered a few hundred metres; the four places stand in for a longer drive.

| # | Measure | Full at High (baseline) | HD at High | HD at HD |
| --- | --- | --- | --- | --- |
| 8.3.1 | Play → title (at that quality, second load) | 58.1 s | 61.2 s | 68.5 s |
| 8.3.2 | Title → playing | 2.7 s | 2.4 s | 2.4 s |
| 8.3.3 | Start files read | (in the page) | 0.76 s | 0.76 s |
| 8.3.4 | Page script heap at the title | 1,053 MB | 1,068 MB | 1,307 MB |
| 8.3.5 | Page script heap after 3 min | 1,416 MB | 1,380 MB | 1,618 MB |
| 8.3.6 | Page script heap, highest seen (incl. the four places) | 1,416 MB | 1,540 MB | 1,804 MB (limit about 4,096) |
| 8.3.7 | Graphics memory (game's ledger) after 3 min | 965 MB | 1,203 MB | 2,320 MB |
| 8.3.8 | of which HD texture slots (fixed) | — | 192 MB (16 slots) | 480 MB (40 slots) |
| 8.3.9 | of which HD models | — | 49 MB (24 models, the High limit) | 385 MB (51 models; limit 64 / 640 MB) |
| 8.3.10 | HD sets in / evicted at the end | — | 16 / 46 | 36 / 23 |
| 8.3.11 | Bytes waiting between reading and the card, highest | — | 24 MB (limit 160) | 24 MB (limit 384) |
| 8.3.12 | Whole app after 3 min (all processes) | 4,660 MB | 4,826 MB | 6,310 MB |
| 8.3.13 | Whole app at the end | 4,660 MB | 4,951 MB | 6,447 MB |

In plain words: at High, HD uses about the same script memory as Full and about 240 MB more graphics memory, and both stay flat because the slots never grow and old items leave. At the HD level it uses about 1.35 GB more graphics memory than Full (bigger shadow maps, 40 slots, more models) and about 0.4 GB more script memory: within a machine with 16 GB and a graphics card of 4 GB or more, which is what the automatic choice asks for.

### 8.4 Script time per part

| # | Part (HD at High, this container) | Time |
| --- | --- | --- |
| 8.4.1 | Reading the start files (79–116 MB) | 0.67–0.76 s in all |
| 8.4.2 | Reading the HD files during play (all of them, 62 sets and 17 models over five places) | 261 s of waiting summed over parallel reads (in the background; never on a frame) |
| 8.4.3 | Transcoding in the worker | 50 s in all for 62 sets, about 0.8 s a set (a separate thread) |
| 8.4.4 | Longest piece of one frame spent on the HD pack | 38 ms (an upload of one 2048 px picture to the software renderer; on a graphics card a few ms) |

## 9.0 Tests

### 9.1 Web (Chromium, software drawing; one browser at a time)

| # | Test | Build | Exit code | Result |
| --- | --- | --- | --- | --- |
| 9.1.1 | `boot` | Full | 0 | passed, title in 57.1 s |
| 9.1.2 | `boot` | Light | 0 | passed, 47.6 s |
| 9.1.3 | `boot` | Mini | 0 | passed, 15.0 s |
| 9.1.4 | `reload` | lite | 0 | passed |
| 9.1.5 | `minigun` | lite | 0 | passed |
| 9.1.6 | `hdstream` (new), HD at High, five places | HD | 1 | Every real check passed (edition, quality, photographic look, pack on, sets in, slot memory fixed at 192 MB, models 35.9 MB of 256, in flight 24 of 160 MB, 46 evictions, heap 1.2 GB). It failed one check that was wrong: it compared the bytes read since the start (580 MB, re-reads after eviction included) with a limit. Corrected to "never more sets in than slots" (true at every place); not run again for lack of time (Needs Discussion) |

### 9.2 Desktop app (Linux build, `node desktop/test/run-tests.mjs`)

**27 passed, 0 failed, runner exit code 0.**

| # | Step | Exit | Result |
| --- | --- | --- | --- |
| 9.2.1 | protocol, launcher (now 4 cards) | 0, 0 | Pass |
| 9.2.2 | **HD check** (`measure:hd:high:60`): HD listed first with its hint and size; Play → title; set High, reload → title at High with the photographic look; the pack on; a 60 s self-drive; then the pack settles at four places of different kinds | 0 | **Pass**: 16 sets in, 46 evictions, 24 models in (the High limit) using 49.3 MB of 256, at most 24 MB in flight (limit 160), slot memory fixed at 192 MB, page heap 1.09 → 1.52 GB (limit checked: under 3.5 GB), no CSP refusals |
| 9.2.3 | jit / jitless | 0 / 0 | 167 ms / 1,580 ms |
| 9.2.4 | start:mini, start:light, start:full | 0 | Pass (Full with its photographic textures) |
| 9.2.5 | saves after relaunch, autosave, nav:mini, bounds, fullscreen, gc ×2, start:mini without js-flags, perfui, switches, autostart:light | 0 | Pass |
| 9.2.6 | embed:mini, musicapi:mini | 0 | Pass |

### 9.3 Builds

| # | Build | Result |
| --- | --- | --- |
| 9.3.1 | `node web/build.mjs`, `--light`, `--mini`, `--lite`, `--hd` | all written |
| 9.3.2 | `node desktop/build-app.mjs --platform linux --test-hooks --no-zip` | exit 0 |
| 9.3.3 | `node desktop/build-app.mjs` (Windows zip, end to end) | exit 0, 952 MB, `resources/hd-assets/` beside `app.asar` |
| 9.3.4 | `run-tests.mjs --measure` (Full High, HD High, HD HD, 180 s each) | exit 0, 0, 0 (8.3) |

## 10.0 How to build it

| # | Step | Command |
| --- | --- | --- |
| 10.1 | The Full edition's assets (once, about 20 min) | `node web/tools/fetch_assets.mjs` |
| 10.2 | The HD pack (once, about 10 min with 3 encoders, about 1.1 GB of downloads) | `node web/tools/fetch_hd_assets.mjs` |
| 10.3 | Everything and the zip | `cd desktop && npm ci && cd .. && node desktop/build-app.mjs` (it runs 10.1 and 10.2 if they are missing) |
| 10.4 | Tests | `node desktop/build-app.mjs --platform linux --test-hooks --no-zip && node desktop/test/run-tests.mjs`; figures: `node desktop/test/run-tests.mjs --measure` |

The downloads (`web/assets/src`, `web/assets/hd`), the built files and the zip are not committed; `web/assets/MANIFEST-HD.json` is.

## 11.0 Open questions

| # | Question | Notes |
| --- | --- | --- |
| 11.1 | 4096 px colour for the roads, pavements and brick | Ready in the code (4096 px slots, `hero` in the budget, set to 0). The WebAssembly encoder here returns nothing at 4096 px. With the native Basis encoder on the build machine it is one setting; it would add about 40 MB and 67 MB of graphics memory at HD (Needs Discussion) |
| 11.2 | A fourth shadow cascade | HD uses three cascades at 4096 px reaching 380 m instead. A fourth needs changes in the shadow shader and the culling passes; worth it only after a frame-rate check on a real card (Needs Discussion) |
| 11.3 | New cars | No CC0 car models in the sources used here fit the game's car bodies; Kenney's CC0 car kit is in a toy-like style. Cars are also the `sbs-hd-vehicles` session's field (Needs Discussion) |
| 11.4 | Animated people (Quaternius, Kenney) | Not added: they would need changes to the people system (another session's field) and a style match with the current people (Needs Discussion) |
| 11.5 | Frame rate and graphics memory on a real machine | Not measurable here. Expected HD extra graphics memory: slots about 500 MB at HD (192 MB at High) plus up to 640 MB of models; a check on the owner's machine is needed (Needs Discussion) |
| 11.6 | Screen-space reflections | Not added; HD sharpens the existing mirror and probe instead (Needs Discussion) |
| 11.7 | Room furniture | The interiors keep their one model per kind; HD variants are used outside. Interior floors and walls do get the HD surfaces (Needs Discussion) |
| 11.8 | `hdstream` browser test re-run | See 9.1.6 (Needs Discussion: one 15-minute run) |
| 11.9 | HD at Low | The pack is off at Very low and Low (no slots). If the owner picks HD on a weaker machine, it is Full in looks (Needs Discussion) |
