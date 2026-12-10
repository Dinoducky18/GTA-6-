# REPORT: sbs-r25-people — realistic people (round 25)

Branch `sbs-r25-people`, made from `main` at 9534341 (round 24). No pull request was opened. Written for the owner: tables first, plain words; every open item is marked **(Needs Discussion)**.

## 1.0 Summary

| # | Goal | Result |
| --- | --- | --- |
| 1.1 | Skin and faces closer to real | **Done.** New close-up texture sets for the people ("People HD"): the skin's fine surface (pores, the criss-cross grooves of skin, lip lines, the crease of the eyelid, knuckles, neck rings), its oiliness (forehead and nose shinier, lips wet, cheeks drier) and its cavities, shared by all sixteen skins; the sixteen skins themselves at **2048 px**; sixteen fabrics (weaves, knits, denim twill, leather, felt …). Light under the skin (soft red edge of shadows, wider where the face curves tightly, light through ears and nostrils), a second sharp highlight on skin, eyes with depth (the iris sits behind the clear cornea and shifts as the eye is seen from aside, a dark ring at its edge, fibres, the cornea's bulge carries the highlight, the white shaded by the lids), brows and lashes at their full 512 px, cut-out edges of hair, brows and lashes that soften with the game's temporal smoothing |
| 1.2 | Detail only near the camera, flat cost | **Done.** The 2048 px skins go only to the nearest people (**2 at High, 4 at Ultra**), streamed into a fixed pool a band at a time; everyone else keeps the smaller sets. The pool's memory does not grow with the crowd (tested with 60 people) |
| 1.3 | Frame time and memory | Downtown Miami with a crowd, before/after, same people: **HD High +1.4 %** (3 pairs), **HD Ultra +1.1 %** (2 pairs), Full within the noise (±7 % here). Graphics memory **+85 MB (HD High), +127 MB (HD Ultra), +9–10 MB (Full)**, and the same with 6 or 60 people (7.0) |
| 1.4 | Where it ships | HD edition / desktop app: the full set (2048). Full: the 1024 px set inside the page (+2.1 MB). Light and Mini: the 1024 px set added to the existing **Content pack**, now **20,621,849 bytes** (cap 22,000,000). Mini keeps realistic people off by default (unchanged) |
| 1.5 | Animation | Added: small quick eye jumps (saccades), upper lids that follow the gaze, breathing in every activity (it was only in standing), weight shifts that hold a stance then change (they were a slow even swing). Blinking and mouths moving with the voices were already there (round 22) |
| 1.6 | Tests | See 9.0 |
| 1.7 | Not done / limits | Nobody has seen the result on a real graphics card (this machine draws in software). The desktop app was built for Linux here (same game files as Windows): +15.0 MB zipped, 325 MB, but without the HD texture files and voices this machine lacks, so the real `.exe`'s margin under 395 MB is not known (10.0). See 11.0 |

## 2.0 Purpose, scope, assumptions, constraints

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | Purpose | People were the weakest part of the picture (stylised faces, simple surfaces). Make the 24 main characters and the closest street people as realistic as possible while keeping the frame rate |
| 2.2 | In scope | Skin, eyes, lips, brows, lashes, hair edges and clothes of the skinned people; their close-up textures; small animation details; the editions' packaging; tests and pictures |
| 2.3 | Out of scope | The lighting, materials and smoothness of the rest of the game (session `sbs-r25-render`); body shapes and faces' geometry (round 22); voices |
| 2.4 | Assumption | "Near the camera" means the nearest level of detail (High: up to 4 people within about 9 m; Ultra: 6 within 11 m). The 2048 px skins go to the nearest different skins among them |
| 2.5 | Assumption | This machine has 4 processor cores and no graphics chip: all drawing is in software (SwiftShader). Percentages are the useful part of every timing; milliseconds are not a graphics card's |
| 2.6 | Constraint | No shader may read more than 16 textures (Windows): People HD adds **one** texture to the people's shaders (an array that holds all its layers) and no varying (the pool's layer rides in the sign of an existing number) |
| 2.7 | Constraint | Original content only: every new texture is computed by `web/tools/people_hd.py` from fixed random seeds, or is a MakeHuman CC0 file at its original size; no photograph, scan or face of anyone, nothing from other games, no paid service |
| 2.8 | Constraint | No new npm packages; the app's security is unchanged (no new IPC, no change to the Content Security Policy, the desktop app serves the new files from the folder it already serves) |
| 2.9 | Constraint | The other session's files (`render/pipeline.js`, `core/settings.js`, `ui/ui.js`) were **not edited at all** |

## 3.0 What was built

### 3.1 The People HD texture sets (`web/tools/people_hd.py`)

| # | Set | Size | What is in it | Used by |
| --- | --- | --- | --- | --- |
| 3.1.1 | Skin detail (one for all skins) | 2048 px and 1024 px | Tilt of the surface (a normal map: pores, larger on the nose and cheeks, fewer on the lids, none on the lips; the fine grooves of skin; upright lip lines; the eyelid's crease and fine lines under the eye; rings round the neck; knuckle creases), roughness (oily T-zone, wet lips, dry cheeks and body), cavity (darkens and dulls pores) | everyone at the nearest level, within about 10 m |
| 3.1.2 | Sixteen fabrics in one 4 × 4 sheet | 2048 px and 1024 px | Plain weave, twill (denim), jersey, piqué, rib, herringbone, satin, canvas, leather, suede, terry, ripstop, corduroy, linen, felt, mesh; each repeats without a seam; tilt, shading between threads, fibre sheen | clothes, shoes (leather), hats (felt) within about 10 m; each outfit has a fabric for its top and its bottom (`FABRIC` in `humans.js`) |
| 3.1.3 | The sixteen skins | 2048 px | The MakeHuman paintings at their original 2048 px (the game had them at 1024), with pore-level colour, tiny spots of pigment, fine red threads on nose and cheeks, the same baked folds as the 1024 px skins, and the thinness of the flesh (ears, nostrils, lids, fingers) for light passing through | the pool: the nearest people, HD edition at High and Ultra |
| 3.1.4 | Brows (4) and lashes | 512 px | The MakeHuman files at their original size (the game had them at 256) | everyone at the nearest two levels, every edition with realistic people |
| 3.1.5 | Licences | | Sources CC0 1.0 (MakeHuman system assets and the hm08 base mesh); everything else computed; recorded in `web/assets/peoplehd/index.json` with every file's SHA-256 | |

### 3.2 In the game (`web/src/game/peoplehd.js`, `humans.js`, `hair.js`)

| # | Part | What it does |
| --- | --- | --- |
| 3.2.1 | One array texture | Layer 0 skin detail, layer 1 fabrics, layers 2 … the pool of 2048 px skins. One texture unit in the people's shaders |
| 3.2.2 | The pool | High: 2 layers, Ultra: 4. Each frame, nearest first, a person at the nearest level whose skin is in the pool wears it; a skin not in the pool is loaded into the slot nobody near used (one load at a time) |
| 3.2.3 | Streaming | A skin is read from its file, decoded off the game's thread, sent to the card in bands of rows (one band of at most 2 MB a frame, aiming at under 3 ms); the card then makes the smaller levels; the slot is used only when complete |
| 3.2.4 | Distances | The fine detail is drawn within about 10 m (fading from 11 to 7.5 m); beyond that nothing extra is read. Lower mip levels further away come from the card's own filtering |
| 3.2.5 | Skin shading | Light under the skin: the shadow's edge soft and red, wider where the surface curves tightly; read from the smooth surface, not the pores. A second, sharp highlight (the thin oily film). Pores dull the highlights. Light through ears, nostrils and fingers uses the 2048 px skin's thinness where there is one |
| 3.2.6 | Eyes | The iris lies behind the cornea (it shifts as the eye turns away from the camera); a dark ring at its edge; fibres; the cornea's bulge moves the highlight; the white darker towards its edges and under the upper lid; wetter cornea (rougher white) |
| 3.2.7 | Lips | Roughness and fine upright lines from the skin detail (wet, lined lips) |
| 3.2.8 | Brows, lashes, hair | With temporal smoothing on (High, Ultra), their cut-out edges move a little every frame and the frames average into soft coverage, as alpha-to-coverage would (the game's scene has 2× multisampling at High, too few levels for it alone). Without it, a fixed edge as before. Very dark brows are no longer pure black |
| 3.2.9 | Clothes | The fabric's weave, knit or grain as a tilt with shading between threads and a soft sheen at grazing angles, instead of the drawn stripes of round 22 near the camera |

### 3.3 Animation (`poses.js`, `figure.js`)

| # | What | How |
| --- | --- | --- |
| 3.3.1 | Saccades | Every 0.4 to 2.3 s the eyes jump a little (up to about 3° across, 1.5° up and down) in about 40 ms, at the nearest level only |
| 3.3.2 | Lids follow the eyes | Looking down lowers the upper lid (up to 30 %), looking up lifts it |
| 3.3.3 | Breathing | Chest and shoulders rise and fall in every activity near the camera (standing already did); faster with effort as before |
| 3.3.4 | Weight shifts | Someone standing holds a stance for several seconds (each time a different length), then shifts in about a second, now and then onto both feet; a faint sway stays |
| 3.3.5 | Already there | Blinking not on a clock, mouths following the words and the neural voice's loudness (round 22) |

## 4.0 Editions: where People HD ships

| # | Edition | What it gets | Size change |
| --- | --- | --- | --- |
| 4.1 | HD (browser) and the desktop app's HD edition | 2048 px skin detail and fabrics, 16 skins at 2048 px streamed to the nearest (High, Ultra); 1024 px at Medium; off at Low | +13.3 MB of files beside the page (`hd/assets/peoplehd/`, the folder the desktop app already serves as `resources/hd-assets/`), +0.24 MB in the page |
| 4.2 | Full | 1024 px skin detail and fabrics inside the page; no pool | page 128.22 → 130.26 MB (**+2.04 MB**; the round-22 limit for additions was about 6 MB) |
| 4.3 | Light | The same 1024 px part, inside the Content pack (when realistic people are on: Automatic is on in Light) | Content pack 19,038,786 → **20,621,849 bytes** (cap 22,000,000); the page itself +0.02 MB (code) |
| 4.4 | Mini | The same Content pack; realistic people stay **off by default** (Automatic = off in Mini, unchanged); a player who switches them on gets the 1024 px part | page +0.02 MB (code) |
| 4.5 | The desktop `.exe` | See 10.0 | |

## 5.0 Business rules

| # | Rule |
| --- | --- |
| 5.1 | The 2048 px skins go only to people at the nearest level of detail, nearest first, at most one per pool layer (High 2, Ultra 4), never at Medium or Low |
| 5.2 | A pool layer is used only once its whole picture and every smaller level are on the card |
| 5.3 | At most one skin is loading at any time; a layer used by someone near in the last frame is never replaced |
| 5.4 | No upload piece is more than 2 MB or 3 ms of the game's thread in a frame |
| 5.5 | The fine detail (skin and fabrics) is read only within about 10 m of the camera |
| 5.6 | People HD at Low is off; at Medium the shared layers are 1024 px; at High and Ultra 2048 px in the HD edition, 1024 px in Full and Light |
| 5.7 | Changing the quality in play rebuilds the pool on the next frame (no restart needed) |
| 5.8 | Nothing of People HD is read from the network: only from the page, the Content pack (checked by its SHA-256s) or the files beside the page |

## 6.0 Error handling

| # | Situation | What happens |
| --- | --- | --- |
| 6.1 | The build has no People HD files (they were not made) | The game draws people as in round 24 (the shaders' new parts are switched off by a flag); the HD build warns at build time |
| 6.2 | A 2048 px file is missing or cannot be read (an HD page opened from disk, a damaged file) | That skin stays at 1024 px; the reason is in `humans.hd.stats.reason`; no error is shown to the player |
| 6.3 | The card refuses the texture | People HD is off for the session; people as in round 24 |
| 6.4 | The quality changes while a skin is loading | The load is dropped; the new pool starts empty |
| 6.5 | A Content pack without People HD (round 24's) | Light and Mini draw people as in round 24 |
| 6.6 | The browser's own resizing would lose a skin's colour where its alpha is low (found in testing: the faces turned black) | The game no longer lets the browser resize: the full picture goes to the card and the card makes the smaller levels; the files keep alpha above one half |

## 7.0 Measurements

How: `web/test/people_crowd_perf.mjs`, Miami Downtown, on foot, the camera at eye height on a pavement along a street, 31 people standing round it (the nearest about 2 m away; 4 at the nearest level at High, 5 at Ultra), 960 × 540 at 60 % resolution, every frame 1/60 s of game time and drawn, 150 frames to settle, then 80 frames measured. The crowd's looks come from a fixed sequence, so before and after draw the same people. "Before" is `main` (9534341) built the same way on the same assets. Software drawing: about 0.8–1.1 s a frame here; **compare the percentages, not the milliseconds**.

### 7.1 Frame time (frame to frame, median of 80 frames; graphics work included)

| # | Edition, quality | Before (runs) | After (runs) | Change of the averages | Within the 3 % target? |
| --- | --- | --- | --- | --- | --- |
| 7.1.1 | **HD, High** (the 2048 px pool on: 2 layers) | 820, 746, 851 ms (mean 806) | 850, 801, 801 ms (mean 817) | **+1.4 %** (frame means: +3.4 %) | yes by the medians; the two measures straddle 3 % `(Needs Discussion)` |
| 7.1.2 | **HD, Ultra** (4 layers) | 1000, 1057 ms (mean 1028) | 1008, 1072 ms (mean 1040) | **+1.1 %** (frame means: +1.7 %) | yes |
| 7.1.3 | Full, High (1024 px sets) | 846 ms | 878 ms | +3.7 % (frame means: +0.0 %) | inside the noise |
| 7.1.4 | Full, Ultra | 1028 ms | 982 ms | −4.5 % (frame means: −3.8 %) | inside the noise |
| 7.1.5 | The noise | The same build twice: 746 and 851 ms (HD High, before) | | **±7 %** between runs | single runs cannot show 3 % |

The game's own script time per frame did not change (4.2–5.0 ms before and after in every run): the pool's work each frame is a few comparisons; uploads are spread over frames (7.4).

### 7.2 Graphics memory (the game's own ledger of what it puts on the card)

| # | Edition, quality | Before | After | Change | Of which People HD |
| --- | --- | --- | --- | --- | --- |
| 7.2.1 | HD, High | 1,407 MB | 1,492 MB | **+85 MB** | 85.3 MB: one 2048 px array of 4 layers (detail, fabrics, 2 skins), with its smaller levels |
| 7.2.2 | HD, Ultra | 2,129 MB | 2,256 MB | **+127 MB** | 128.0 MB: 6 layers (detail, fabrics, 4 skins) |
| 7.2.3 | Full, High | 1,225 MB | 1,234 MB | **+9 MB** | 10.7 MB: one 1024 px array of 2 layers |
| 7.2.4 | Full, Ultra | 2,021 MB | 2,031 MB | **+10 MB** | 10.7 MB |
| 7.2.5 | Light (Content pack), Medium | | | | 10.7 MB (checked in the game) |
| 7.2.6 | HD, 60 people instead of 6 | | | **0** | the pool is the same size whatever the crowd |

### 7.3 Draw calls, triangles, script memory

| # | Item | Result |
| --- | --- | --- |
| 7.3.1 | Draw calls | No new draw call: People HD is one more texture on the existing pieces. (Run-to-run counts vary with the ambient traffic and people: 238–399) |
| 7.3.2 | Shaders | No new shader program; no program compiled in play |
| 7.3.3 | Script memory | The pool keeps no pixels in the page's memory (a skin's decoded picture is handed to the card and released) |

### 7.4 Streaming

| # | Item | Result |
| --- | --- | --- |
| 7.4.1 | Largest piece of an upload on the game's thread | 2.3–5.6 ms in play (budget 3 ms a piece, one piece a frame; software drawing is slower than a graphics card at this) |
| 7.4.2 | A 2048 px skin from "wanted" to "worn" | 5.4–6.2 s here (decoding the picture is the slow part, off the game's thread); expected well under a second on a normal PC `(Needs Discussion)` |
| 7.4.3 | The card making the smaller levels | 0.1 ms here |

## 8.0 Pictures (`web/test/shots/r25people/`)

| # | Picture | What it shows |
| --- | --- | --- |
| 8.1 | `face_mara_main_full_hd.jpg`, `face_dez_main_full_hd.jpg` | One face three ways: `main`, the Full edition (1024 px sets), the HD edition (2048 px skin from the pool) |
| 8.2 | `face_mara_before_after.jpg`, `face_dez_before_after.jpg`, `face_street_before_after.jpg` | Close-ups, `main` (left) and the HD edition (right): two of the played characters and an ordinary person |
| 8.3 | `cutscene_before_after.jpg` | A two-person framing as in a cut-scene |
| 8.4 | `crowd_before_after.jpg` | 24 people from 1.6 to 13 m |
| 8.5 | How | `web/test/people_hd.mjs shots` with `NH_BASE` = the build of `main`; the studio stage, Ultra, software drawing at 1280 × 720 (the same view, the same people; small differences of pose come from the new eye and weight movements) |
| 8.6 | Note | The repository ignores `web/test/shots/`; these composites were added on purpose (about 1 MB). The single before and after pictures stay beside them, not committed |

## 9.0 Test results

Run as `NH_HTML=<built file> node web/test/<test>.mjs`, one browser at a time, on software drawing, on the final code.

| # | Test | Build | Result | Numbers |
| --- | --- | --- | --- | --- |
| 9.1 | `faces.mjs` words, twenty, street, blink, lips, **sets** (new part) | Full | **passed** (every check) | 24 heads differ (nearest pair 1.63 mm apart); Miami's four identical to the round before (0.0000 mm); blinks 2–4 in 10 s, lid down 0.05–0.06 s, up 0.09–0.10 s; lips closed on m (0.02), open on a (0.78); sets: the near people use the shared detail and fabrics at 1024 px (10.7 MB), nobody has a 2048 px layer in Full |
| 9.2 | `people_hd.mjs` pool, crowd, levels (new) | HD, over http | **passed** | Ultra: one 2048 px array of 6 layers (128 MB); the nearest 4 different skins (Mara, Dez, Lena, Tomas at 3.8–8.3 m) each wear a pool layer, the next two (9.8, 11.3 m) do not; High: 4 layers (85 MB), two skins at 2048 px; 60 people: the same 6 layers and 128 MB as 6 people; largest upload piece 2.8 ms; Medium: no pool; Low: off |
| 9.3 | `people_hd.mjs` pool | Full | **passed** | 1024 px shared layers, no pool, nobody with a 2048 px layer |
| 9.4 | "the near characters really use the 2048 sets" | HD | **passed** | Three checks: (a) the people's own record of their pool layer (2 … 5 for the nearest four); (b) the layer really holds the skin (read back from the graphics card during development: 218, 173, 142 = skin colour); (c) the face on the screen changes when the pool is switched off for a frame. Check (c) compares the pictures' compressed bytes (99 % differ), a coarse measure `(Needs Discussion)` |
| 9.5 | `gl_limits.mjs` at High | Full | **passed** | 191 shaders; the most textures read by one: 13 of 16 (a ground shader; the people's are not among the heaviest); 0 of 191 programs failed with 3 extra varying rows |
| 9.6 | `gl_limits.mjs` at High | HD | **passed** | 191 shaders; the most: 15 of 16 (the same ground shader as round 22's HD figure); 0 of 191 failed with 3 extra varying rows |
| 9.7 | `boot.mjs` | Full, Light, Mini | **passed** | title screen in 42.0 / 33.8 / 13.9 s |
| 9.8 | `reload.mjs` | Full | **passed** | 2 rounds of 3 reloads, the game continues each time |
| 9.9 | `heistgo.mjs` | Full, Miami | **passed** | 3 of 3 heists started by arriving and finished (Glasshouse $120,000, Halcyon $180,000, The Four's branch $220,000); an old save loads |
| 9.10 | `city_boot.mjs` | Full, New York and Houston | **passed** | both start and play (New York: graphics memory 416 MB; Houston 438 MB) |
| 9.11 | `missions.mjs` | Full | **passed** | 6 of 6 checks |
| 9.12 | `contentpack.mjs` | Light + the new Content pack | **passed** | installed and verified in 4.2 s, read at the start in 59 ms, the people read from the pack, a flight to New York and back, people Off/On, a damaged pack refused, Remove |
| 9.13 | `lookpack.mjs verify` on `play/SBS-Content-Pack.sbscontent` | | **passed** | 76 files, every SHA-256 matches |
| 9.14 | `people_crowd_perf.mjs` (new) | Full and HD, before and after | ran | 7.0 |
| 9.15 | `lookpack.test.mjs` | | **not run** | needs the "look" asset profile, not made here; fails the same way on `main` `(Needs Discussion)` |
| 9.16 | Light with the Content pack, in the game at Medium (a short script) | Light | **passed** | People HD on: the 1024 px detail and fabrics from the pack (10.7 MB), no pool |

Found and fixed during testing: (a) the 2048 px skins drew black: the browser's own resizing (used then for the smaller levels) multiplies colour by alpha, and the skins' alpha (flesh thickness) is mostly zero; now the card makes the smaller levels and alpha stays above one half; (b) the WebP encoder drops colour under fully transparent pixels (the first skins lost their pore colour): files are now written with the colour kept; (c) a comment placed in the middle of a shader line cut off the people's colours (all people drew black in one intermediate build); (d) the measurement's crowd differed from run to run (the people system draws its looks from random numbers, and the new eye movements draw random numbers too): the test now gives the crowd's looks a fixed sequence of their own.

## 10.0 The desktop `.exe` and its size limit

| # | Item | Result |
| --- | --- | --- |
| 10.1 | Built here | `node desktop/build-app.mjs --platform linux --no-build --no-zip --editions hd,full,light,mini`, for this branch and for `main`, from the same assets (the Windows build packs the same game files into the same folders; only Electron's own files differ) |
| 10.2 | Unpacked app | `main` 574.7 MB → this branch 590.4 MB: **+15.7 MB** (app.asar +2.4 MB: the Full and HD pages; `resources/hd-assets/` +13.3 MB: People HD's files) |
| 10.3 | Zipped (the download) | `main` 310.1 MB → this branch **325.1 MB: +15.0 MB** (the WebP files do not compress further) |
| 10.4 | Under about 395 MB? | **Yes as built here (325 MB)**, but this machine has neither the HD texture files (`fetch_hd_assets.mjs`, the AI colour sources) nor the neural voices, which the owner's build includes; so the owner's real `.exe` is larger than measured here and its margin is not known `(Needs Discussion)` |
| 10.5 | If it goes over | Build the HD edition with `node web/build.mjs --hd --people-hd-no-skins …`: the sixteen 2048 px skins (11.7 MB) stay out, the 2048 px detail and fabrics stay in, the nearest people wear the 1024 px skins; or move the skins into the HD texture pack (not built this round: the pack's checked file names would have to be widened, a change to a security check) `(Needs Discussion)` |
| 10.6 | The app's security | Unchanged: no new IPC, no change to the Content Security Policy, no new protocol path (the files sit in the HD assets folder the app already serves, read-only) |

## 11.0 Open questions

| # | Question | Flag |
| --- | --- | --- |
| 11.1 | Nobody has looked at the result on a real graphics card or screen: every picture and timing here is software drawing. The skin's surface strength, the red light under the skin and the eyes' depth should be judged on the owner's PC | (Needs Discussion) |
| 11.2 | Frame time on this machine: single runs swing by about ±5 %, more than the 3 % target, so the target is neither proven met nor proven missed (7.0). It should be measured on the owner's PC (Settings, the performance report, Downtown with a crowd, High and Ultra) | (Needs Discussion) |
| 11.3 | Graphics memory of the pool: +85 MB at High and +128 MB at Ultra in the HD edition (uncompressed 2048 px layers). Compressed layers (as the HD texture pack's own, KTX2/Basis) would be about a quarter, but need the encoder in the build and a transcoder step at run time; not done this round | (Needs Discussion) |
| 11.4 | The `.exe` limit (10.0): the HD texture files are not on this machine, so the app built here is not the owner's full app; People HD adds 15.7 MB to it. If the owner's current `.exe` is within 16 MB of 395 MB, build the HD edition with `--people-hd-no-skins` (−11.7 MB: the 2048 px detail and fabrics stay, the skins stay 1024 px) or move the skins into the HD texture pack (not built: the pack's checked file names would have to be widened) | (Needs Discussion) |
| 11.5 | Light at Low and Mini (realistic people off by default) do not show People HD: by rule it is off at Low (5.6). Should Light get the 1024 px detail at Low too? (cost not measured) | (Needs Discussion) |
| 11.6 | The 2048 px skins are the MakeHuman paintings at their original size: those paintings are soft in themselves (the face's colour has little real detail); most of the gain close up is from the computed surface (tilt, roughness, cavity), not the colour | (Needs Discussion) |
| 11.7 | Brows are still flat cards (MakeHuman's); at 512 px and lighter they read better, but true brow hairs (strands like the hair) would be the next step | (Needs Discussion) |
| 11.8 | The pool's first 2048 px skin arrives about 0.5–6 s after someone comes near (6 s on this software machine; decoding a 2048 px picture is the slow part); until then that person wears the 1024 px skin and the change may be visible up close | (Needs Discussion) |
| 11.9 | `play/` Light and Mini pages were not rebuilt (the render session would collide on them; this round changes only their code by about 16 KB); the Content pack in `play/` was rebuilt | (Needs Discussion) |
| 11.10 | `web/test/lookpack.test.mjs` needs the separate "look" asset profile, which was not made here (it fails the same way on `main`); not run | (Needs Discussion) |

## 12.0 Files

| # | File | Change |
| --- | --- | --- |
| 12.1 | `web/tools/people_hd.py` | new: makes the People HD sets |
| 12.2 | `web/src/game/peoplehd.js` | new: the array texture, the pool and the streaming |
| 12.3 | `web/src/game/humans.js` | skin, eye, lip, brow and cloth shading; the pool's layer per person; fabrics per outfit |
| 12.4 | `web/src/game/hair.js` | the cut-out edge moves with temporal smoothing |
| 12.5 | `web/src/game/poses.js`, `figure.js` | saccades, lids following the eyes, breathing, weight shifts |
| 12.6 | `web/src/game/style.js`, `studio.js` | whether temporal smoothing is on; the studio streams too |
| 12.7 | `web/build.mjs`, `web/tools/lookpack.mjs` | People HD into Full, HD and the Content pack |
| 12.8 | `web/test/people_hd.mjs`, `web/test/people_crowd_perf.mjs` | new tests; `web/test/faces.mjs`: part `sets` |
| 12.9 | `play/SBS-Content-Pack.sbscontent` | rebuilt with People HD's 1024 px part (same format: round 24's game reads it too) |
| 12.10 | `web/test/shots/r25people/` | the pictures |
