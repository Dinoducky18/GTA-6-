# SBS - Sandbox Simulator: Round 24, the Look pack and the Content pack for Light and Mini

Branch `sbs-r24-lookpack`, built on main at 94b9329 (round 23). Written for the owner: plain words, tables first. Every open item carries **(Needs Discussion)**. Sections 1.0 to 12.0 are the Look pack; section 13.0 is the Content pack, added during the round. Both share one format, one set of checks, one store and one Settings area.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | The pack | One file, `SBS-Look-Pack.sbslook`, **19,326,031 bytes** (19.3 MB; the limit is 22,000,000). One pack serves both Light and Mini. A copy is in `play/` beside the two game files. |
| 1.2 | How a friend installs it | Settings, area "Packs", **Choose file…**, pick the pack, then **Restart now**. No network is ever used. |
| 1.3 | Checks | Every file in the pack is checked (name, size, kind, SHA-256 against the pack's index) before anything is kept. A damaged or wrong file is refused with the reason in plain words and nothing changes. The pack is checked again at every start (about 0.05 s here). |
| 1.4 | Where it is kept | The browser's own storage (IndexedDB). It survives restarts, also when the game is opened straight from disk. Tested in Chromium (the engine of Chrome and Edge). Firefox not tested here **(Needs Discussion, 11.1)**. |
| 1.5 | Mini with the pack | The biggest change: photographic roads, pavements and walls, Light's trees and props, 36 extra street props and the cars' baked shading. 38 to 55 % of the picture changes. Costs Mini about 60 % more frame time on this test machine's software drawing **(Needs Discussion, 11.2)**. |
| 1.6 | Light with the pack | 40 extra surfaces (worn and broken tar, kerbs, old slabs, weathered plaster, coral stone, wet sand…), the detail masks, 36 extra props, the cars' baked shading, sharper main roads at Ultra. At **Low** almost nothing shows (1 to 4 % of the picture); at **Medium** 4 to 6 %; at **Ultra** 2 to 9 %. No measurable change in frame time; 23 to 257 MB more graphics memory depending on quality. |
| 1.7 | Without a pack | The game is exactly as on main (tested: same textures, models and car shading after Remove). |
| 1.8 | Game file growth (both packs' loader, checks and Settings area) | Light +36,384 bytes (22.11 MB, limit 22.5 MB), Mini +36,399 bytes (13.84 MB, limit 14.5 MB). |
| 1.10 | Content pack (13.0) | 19,038,786 bytes: the five other cities (4.4 MB) and the realistic people (14.6 MB). Light and Mini can fly to all five cities and play their stories and grand heists. Frame time unchanged; the people cost about 200 MB of memory, so they are on by default in Light and off in Mini. |
| 1.9 | Tests | New: `lookpack.mjs` (browser, both editions) and `lookpack.test.mjs` (format, tampering, merge rules): passed. Existing tests: Light passes boot, reload, missions and heistgo with and without the pack; Mini passes boot and reload with and without, and fails missions and heistgo the same way with and without the pack and on main's own Mini file (pre-existing, 10.2). |

## 2.0 Purpose

| # | Item |
|---|------|
| 2.1 | The owner sends the Light and Mini files to friends by Gmail (25 MB a message). To fit, they leave out most pictures. |
| 2.2 | The Look pack is an optional second file of at most 22 MB, sent alongside, that makes Light and Mini look better on the friend's computer. |

## 3.0 Scope

| # | In scope | Out of scope |
|---|----------|--------------|
| 3.1 | A pack builder and the pack file | The Full, HD and desktop editions (they carry their own pictures) |
| 3.2 | A Settings row in Light and Mini: Choose file, Remove, Restart now, status | Downloading anything: there is no network path at all |
| 3.3 | Checks of every file before it is kept | New pictures or models: the pack holds only the game's existing CC0 assets in other sizes |
| 3.4 | Measurements of look, speed and memory, with and without, on both editions | Real laptops: everything was measured on this machine's software drawing (see 4.3) |
| 3.5 | A browser test and a node test | Miami's map data for Mini (see 6.2.4) |

## 4.0 Assumptions and constraints

### 4.1 Assumptions

| # | Assumption |
|---|------------|
| 4.1.1 | Friends open the game file from disk in Chrome or Edge (Firefox: 11.1). |
| 4.1.2 | Gmail accepts a `.sbslook` file (it is not an extension Gmail blocks). Not tried with a real Gmail account **(Needs Discussion, 11.3)**. |
| 4.1.3 | "MB" for the game files means the build's own MB (1,048,576 bytes), as in earlier rounds; the pack's limit is exactly 22,000,000 bytes. |
| 4.1.4 | One pack for both editions; each edition takes what it can use. |

### 4.2 Constraints kept

| # | Constraint | How |
|---|------------|-----|
| 4.2.1 | Pack at most 22,000,000 bytes | The builder refuses to write a larger one; the game refuses to read a larger one. |
| 4.2.2 | No new npm packages | None. The SHA-256 check uses the browser's own, or a small one written here when the browser has none on a page from disk. |
| 4.2.3 | Security unchanged | No eval, no new script source, no network, no change to the page's security rules or the desktop app. The pack holds pictures (WebP), models (glTF) and car shading tables only; the game never runs anything from it. |
| 4.2.4 | Light and Mini grow by the loader only | +36 KB each (the loader for both packs, the checks and the Settings area). |
| 4.2.5 | Original content | The pack holds the game's own CC0 assets (Poly Haven, ambientCG) and its own baked car shading. |

### 4.3 How the measuring was done

| # | Item |
|---|------|
| 4.3.1 | This machine has no graphics card: Chromium draws in software (SwiftShader). Software drawing is much slower than any laptop's graphics chip and is hit harder by every picture read, so the **percentages** are the useful part, and they are likely to overstate the cost on real laptops. |
| 4.3.2 | "Standard drive": a new game, the player's car on the autopilot across Downtown (the part of the map both editions have), every frame drawn, 1/60 s of game time a frame, about 400 frames. Frame time is from one frame to the next. |
| 4.3.3 | Single runs swing by about 10 %. Mini and Light at Low were run two to four times each. |

## 5.0 What was built

| # | Part | File | What it does |
|---|------|------|--------------|
| 5.1 | Pack format and checks | `web/src/assets/lookpack_format.js` | The file layout (same layout as the desktop HD pack, its own name and limits) and every check. Used by both the game and the builder, so a pack is never checked two ways. |
| 5.2 | Builder | `web/tools/lookpack.mjs`, `node web/build.mjs --look-pack` | Chooses the content (6.0), writes `web/dist/SBS-Look-Pack.sbslook`, refuses to pass the limit. Same input files give the same pack, byte for byte. `info` and `verify` commands. |
| 5.3 | In-game loader | `web/src/assets/lookpack.js` | Install (check, then store), Remove, status; at the start: read, check again, lay the pack over the edition's own pictures. |
| 5.4 | Settings area | `web/src/ui/ui.js` (3 lines) | "Packs" area in Light and Mini only: one Choose file… for both packs, a status line and Remove for each, Restart now, and the people switch (13.1.3). |
| 5.5 | Hooks | `web/src/main.js`, `web/src/world/pbr/pbr.js`, `web/src/assets/store.js` | A few lines each. Without a pack none of it does anything. |
| 5.6 | Asset profiles | `web/tools/assets.config.mjs` | Two profiles for the builder only (`look`, `lookstd`); `web/build.mjs` never embeds them. |
| 5.7 | Tests and tools | `web/test/lookpack.mjs`, `lookpack.test.mjs`, `lookperf.mjs`, `lib/withpack.mjs` | See 10.0. |
| 5.8 | Rebuilt files | `play/SBS-SandboxSimulator-Light.html`, `-Mini.html`, `play/SBS-Look-Pack.sbslook` | Rebuilt from this branch. |

The status line reads, for example: *"Look pack: installed: 85 texture sets, 469 files, 19.3 MB, verified. In use since this start (40 texture sets added, 0 sharper)."* Picture of the area: `web/test/shots/lookpack/settings-packs.png`.

## 6.0 What is in the pack, and why

### 6.1 Content (chosen in this order while it fits)

| # | Part | Files | Size | Light uses | Mini uses | Why it is in |
|---|------|-------|------|-----------|-----------|--------------|
| 6.1.1 | Colour maps of Light's 26 other surfaces and Light's 6 cut-out sheets (leaves, grass) | 32 | 1.54 MB | No (has them) | Yes | Mini has no pictures at all: these are what make its roads, pavements and walls photographic. |
| 6.1.2 | Light's 46 props and trees | 46 | 2.81 MB | No (has them) | Yes | With 6.1.1, Mini looks like Light at the same quality. |
| 6.1.3 | The 40 extra surfaces of the Full edition, colour + normal + roughness | in 6.1.6 | (see 6.1.6) | Yes | **No** (measured too costly, 9.5) | Variety on roads, kerbs, walls and ground. |
| 6.1.4 | Detail masks (grime, leaks, cracks near the camera) | 1 | 0.05 MB | Yes | **No** (measured too costly, 9.5) | Cheap and seen everywhere in Light. |
| 6.1.5 | Baked shading of the 160 generated car bodies | 160 | 5.17 MB | Yes | Yes | Light and Mini left it out in round 23 to fit e-mail. Every car on screen. |
| 6.1.6 | Sharper pictures, only where Light really draws them larger | 194 | 6.85 MB | Yes (from Medium; main roads at Ultra) | Not drawn larger | Main roads, pavements and brick at 2048 px at Ultra; the 16 little-seen surfaces and the 40 extra ones at 512 px; normal and roughness maps where Light's are smaller than drawn. |
| 6.1.7 | The 36 extra props of the Full edition (benches, lamps, barriers, a coffee cart, planters…) | 36 | 2.82 MB | Yes | Yes | Street furniture; cheap (9.5). |
| 6.1.8 | Index (header) | 1 | 0.09 MB | | | The list of every file with its SHA-256. |
| 6.1.9 | **Total** | **469** | **19.33 MB** | | | 2.67 MB under the limit, on purpose (6.2.6). |

### 6.2 Left out, and why

| # | Left out | Size | Why |
|---|----------|------|-----|
| 6.2.1 | Normal and roughness maps at Light's sizes | 1.2 MB | Light has them; Mini draws without them at its forced quality. |
| 6.2.2 | The sky picture | 0.02 MB | Light has it; Mini does not draw it at its quality. |
| 6.2.3 | Sharper pictures of surfaces Light already draws at full size | about 7 MB | They would never be drawn larger: the game does not let the pack make Light's texture arrays bigger (9.6 explains why). A first version carried them. |
| 6.2.4 | Miami's map data for Mini | 0.46 MB | Mini's map is a 1 km Downtown island, not the Miami quarter; the game never loads Miami's data in Mini. It would not change the picture. |
| 6.2.5 | People pack | 11.6 MB | Light leaves it out on purpose to stay fast on weak laptops; it would not fit with the rest anyway **(Needs Discussion, 11.4)**. |
| 6.2.6 | Standard-size props and cut-out sheets | +4.4 MB | Light uses its own; more triangles and memory for little gain at the qualities weak laptops run. Nothing else measured as worth the room, so the pack stays at 19.3 MB, which also leaves a margin for the e-mail **(Needs Discussion, 11.4)**. |

## 7.0 Business rules

| # | Rule |
|---|------|
| 7.1 | The pack is used only by Light and Mini. Full, HD and the desktop app ignore it (the Packs area is not shown). |
| 7.2 | The only way in is the browser's file chooser. There is no download, link or network request anywhere. |
| 7.3 | Nothing is stored until every file has passed every check. |
| 7.4 | File names allowed: `a/<name>.webp`, `a/<name>.glb`, `ao/<name>.ao`, with letters, digits, `_` and `-` only. Every file must belong to an entry of the index and every entry's files must be there. |
| 7.5 | A new pack takes effect from the next start ("Restart now" is offered). Remove also takes effect from the next start. |
| 7.6 | Light: a picture Light already has is replaced only where it is drawn larger at the quality the game starts with, and never so that a texture array grows, except the main roads' array at Ultra. At Very low and Low none of Light's own pictures are replaced. |
| 7.7 | Mini: the extra surfaces and the detail masks are skipped (measured: +11 % and +6 % frame time on top of the textures, 9.5). |
| 7.8 | Mini draws each surface at the size Light draws it at the same quality (the pack's sharper files are decoded down). |
| 7.9 | Without a pack nothing of this runs: the game is as on main. |

## 8.0 Error handling

| # | Situation | What happens | Tested |
|---|-----------|--------------|--------|
| 8.1 | A file that is not a pack | "Refused, nothing changed: this is not an SBS Look pack." | Yes |
| 8.2 | The desktop HD pack chosen by mistake | "…this is the desktop HD texture pack, not the Look pack…" | Yes |
| 8.3 | One byte of a picture changed | "Refused, nothing changed: file … is damaged or altered (its SHA-256 does not match the pack's index)." The pack already installed, if any, stays. | Yes (in the game, both editions) |
| 8.4 | Cut short or added to (a broken download or attachment) | "…the file is not as long as its index says…" | Yes |
| 8.5 | A path trick (`../`), a script file, an unlisted file, a wrong version | Refused with the reason | Yes (node test) |
| 8.6 | Larger than 22,000,000 bytes | Refused before it is read | By the check; not with a real file |
| 8.7 | The browser will not store it (private window, storage blocked, disk full) | "Not installed: this browser will not keep it…" or "…has no room to keep it…" | Not tested |
| 8.8 | The stored pack is damaged later | At the start the game checks every file again; if one fails, the game starts as without a pack and Settings says "Not used at this start: …" | By the code path; not with a damaged store |
| 8.9 | A picture of the pack cannot be decoded in play | The game's existing rule: the painted look is used for that start, as without pictures | Not tested |

## 9.0 Measurements

### 9.1 Sizes

| # | File | main (round 23) | This branch | Change | Limit |
|---|------|-----------------|-------------|--------|-------|
| 9.1.1 | Light | 23,145,397 bytes (22.07 MB) | 23,181,781 bytes (22.11 MB) | +36,384 | 22.5 MB |
| 9.1.2 | Mini | 14,479,309 bytes (13.81 MB) | 14,515,708 bytes (13.84 MB) | +36,399 | 14.5 MB |
| 9.1.4 | Content pack (13.0) | – | 19,038,786 bytes | | 22,000,000 |
| 9.1.3 | Look pack | – | 19,326,031 bytes | | 22,000,000 |

### 9.2 Look: share of the picture that changes (same spots, noon, clear sky)

Pictures in `web/test/shots/lookpack/` (`<edition>-<without|with>[-quality]-<spot>.jpg`). Spots: a Downtown street, an avenue, the bay front, and a car close-up. "Detail" is the average edge strength of the lower half of the picture (the road), higher is more texture. Traffic moves between the two pictures, so a few percent always change.

| # | Edition, quality | Street | Avenue | Bay | Car | Road detail, without → with |
|---|------------------|--------|--------|-----|-----|-----------------------------|
| 9.2.1 | Mini (Very low, forced) | 38 % | 55 % | 50 % | 38 % | 6.7–10.5 → 14.2–16.0 |
| 9.2.2 | Light, Low | 1 % | 4 % | 3 % | 2 % | about the same |
| 9.2.3 | Light, Medium | 6 % | 4 % | 4 % | 6 % | 5.1–9.4 → 5.6–9.8 |
| 9.2.4 | Light, Ultra | 9 % | 4 % | 2 % | 7 % | 4.5–9.3 → 5.5–10.3 |

Reading: Mini gains a lot. Light at Low, the quality the game picks on weak laptops, gains almost nothing visible: its own pictures already fill what Low draws, and the cars' shading is subtle at this distance. Light gains a little from Medium up (the extra surfaces on kerbs and walls, the detail masks) and most at Ultra (2048 px main roads). On Light the pack is a modest improvement; on Mini it is a large one **(Needs Discussion, 11.5)**.

### 9.3 Mini: speed and memory (Very low, forced; standard drive)

| # | Run | Time to title | Frame, median / 95 % / 99 % | Script heap | Graphics memory |
|---|-----|---------------|-----------------------------|-------------|-----------------|
| 9.3.1 | Without, run 1 | 15.0 s | 59.5 / 78.3 / 91.2 ms | 241 MB | 101 MB |
| 9.3.2 | Without, run 2 | 14.7 s | 52.9 / 73.0 / 87.8 ms | 235 MB | 101 MB |
| 9.3.3 | With, run 1 | 17.2 s | 93.8 / 109.4 / 113.1 ms | 268 MB | 156 MB |
| 9.3.4 | With, run 2 | 16.7 s | 87.0 / 108.3 / 115.5 ms | 257 MB | 156 MB |
| 9.3.5 | **Change** | **+2 s** | **+60 % median, +44 % at 95 %** | **+25 MB** | **+55 MB** |

The pack's own check at the start took 47 to 56 ms. Installing it (checking all 469 files) took 2.7 s.

### 9.4 Light: speed and memory (standard drive)

| # | Quality | Without: frame median (runs) | With: frame median (runs) | Change | Graphics memory without → with |
|---|---------|------------------------------|---------------------------|--------|-------------------------------|
| 9.4.1 | Low | 175, 166, 157 ms | 175, 160, 180, 162 ms | +2 % (inside the 10 % noise) | 309–319 → 332–345 MB (+23 to +27) |
| 9.4.2 | Medium | 421, 409 ms | 430, 439, 416 ms | +3 % (inside the noise) | 518 → 606 MB (+88) |
| 9.4.3 | Ultra (final rule) | 659, 697 ms | 701 ms | +3 % (inside the noise) | 1008 → 1265 MB (+257) |
| 9.4.4 | Ultra (first version, not kept) | 659 ms | 660 ms | 0 % | 1009 → **1709 MB (+700)** |

Time to the title screen: Low 31–37 s without, 30–35 s with; Ultra 49–51 s without, 52 s with. The 95th and 99th percentiles moved inside the same noise.

### 9.5 Mini: what each part costs (one run each, the textures first)

| # | Pack holds | Frame median | Added by this part | Graphics memory | Kept for Mini? |
|---|------------|--------------|--------------------|-----------------|----------------|
| 9.5.1 | Nothing | 52.8, 52.4 ms | – | 101 MB | – |
| 9.5.2 | Colour maps and sheets | 84.2 ms | **+59 %** | 138 MB | Yes: this is the photographic look itself **(Needs Discussion, 11.2)** |
| 9.5.3 | + trees and props | 82.6 ms | about 0 | 152 MB | Yes |
| 9.5.4 | + extra surfaces | 91.8 ms | **+11 %** | 166 MB | **No** |
| 9.5.5 | + detail masks | 87.5 ms | **+6 %** | 160 MB | **No** |
| 9.5.6 | + car shading | 82.7 ms | about 0 | 152 MB | Yes |
| 9.5.7 | + extra props | 85.0 ms | +3 % | 156 MB | Yes |

### 9.6 Why the first version was changed (Light at Ultra)

The game holds all surfaces of one kind in one "array" of pictures, every layer the same size, uncompressed on the graphics card. The first version put a sharper picture in wherever the pack had one; at Ultra that made Light's 85-layer arrays 1024 px instead of 512, +700 MB of graphics memory, which would crash or stall a weak laptop. The final rule never lets the pack make an array bigger, except the main roads' array (6 layers) at Ultra. The builder now carries only the sharper pictures that are really drawn larger under that rule, which also made the pack 2.5 MB smaller.

## 10.0 Test results

### 10.1 New tests

| # | Test | Edition | Result |
|---|------|---------|--------|
| 10.1.1 | `lookpack.mjs`: install through the file chooser, restart, the pack's textures, props and car shading in use, a damaged pack and a non-pack refused (also over an installed pack), Remove, restart, back to normal | Mini | Passed |
| 10.1.2 | the same | Light | Passed |
| 10.1.3 | `lookpack.test.mjs`: format, 12 kinds of tampering, same bytes when built twice, merge rules at all four texture levels, arrays never bigger, tier sizes match the game's | node | Passed |

### 10.2 Existing tests (one browser at a time)

"With" runs used `node --import ./web/test/lib/withpack.mjs` with the final pack: every game start in them had the pack in use (counted by the page itself). Logs were checked line by line.

| # | Test | Light without | Light with | Mini without | Mini with | Mini on main (round 23, untouched) |
|---|------|---------------|------------|--------------|-----------|------------------------------------|
| 10.2.1 | `boot.mjs` | Passed (32 s to title) | Passed (36 s; 1 of 1 start with the pack) | Passed (12 s) | Passed (21 s; 1 of 1) | – |
| 10.2.2 | `reload.mjs` | Passed | Passed (7 of 7 starts) | Passed | Passed (8 of 8 starts) | – |
| 10.2.3 | `missions.mjs` | Passed, 6 of 6 | Passed, 6 of 6 | **Failed**, 1 of 6 | **Failed**, 1 of 6 (the same checks) | **Failed**, 1 of 6 (the same checks) |
| 10.2.4 | `heistgo.mjs` (Miami) | Passed, 3 of 3 heists | Passed, 3 of 3 | **Failed**, 0 of 1 (Glasshouse stops at "switch to the getaway driver") | **Failed**, the same | **Failed**, the same |

Reading: the two Mini failures are not caused by this round: main's own Mini file fails them the same way, with and without the pack. Mini plays a shortened campaign and one heist on its island; these two tests expect the full game's (for example the "story" check reads a heist Mini leaves out). Light passes them on main, without and with the pack. Fixing the tests for Mini is outside this round **(Needs Discussion, 11.8)**.

### 10.3 Measurement runs

| # | Run | Result |
|---|-----|--------|
| 10.3.1 | `lookperf.mjs`, 32 runs (9.2 to 9.6) | All completed without a page error |
| 10.3.2 | Light and Mini built here before any change of this round | Exactly the sizes of main's `play/` files (23,145,397 and 14,479,309 bytes): the assets fetched here are the ones main used |

## 11.0 Open questions

| # | Question |
|---|----------|
| 11.1 | **Firefox (Needs Discussion).** Not tested: only Chromium is on this machine. The loader uses IndexedDB and the file chooser as the game's "My music" already does, and checks with its own SHA-256 when the browser offers none; it is expected to work, but that is not shown. Can the owner try it once in Firefox? |
| 11.2 | **Mini's frame time (Needs Discussion).** The photographic look costs Mini about 60 % more frame time in software drawing here; on a real laptop graphics chip picture reads are much cheaper, so the real cost is probably smaller, but it was not measured. Should the owner check on a weak laptop (F3 shows frame time) before sending the pack to Mini users? If it hurts, Mini could skip the textures too and keep only trees, props and car shading (a one-line change). |
| 11.3 | **Gmail (Needs Discussion).** Not tried with a real account: does Gmail accept the `.sbslook` attachment of 19.3 MB, and does the friend's download keep the name? |
| 11.4 | **The unused 2.67 MB (Needs Discussion).** Nothing left measured as worth it. The people pack (11.6 MB) would need its own pack or a Light that accepts slower play. Keep the margin? |
| 11.5 | **Light at Low (Needs Discussion).** The pack shows almost nothing at Low, the quality weak laptops get. Should the pack lift Light's main roads one size at Low/Medium when it is installed (sharper roads, about 25 MB more graphics memory)? Not done: it changes Light's own rules. |
| 11.6 | **Graphics memory at Ultra (Needs Discussion).** Light with the pack at Ultra uses 257 MB more. Acceptable, or should the extra surfaces stop at High? |
| 11.7 | **The packs in `play/` (Needs Discussion).** Two files (19.3 MB and 19.0 MB) added to git, like the two game files. Keep them there, or only build them on demand? |
| 11.8 | **Mini and two old tests (Needs Discussion).** `missions.mjs` and `heistgo.mjs` fail on Mini on main too (10.2). Should they get a Mini mode? |

## 12.0 For the owner: making and sending the pack

| # | Step |
|---|------|
| 12.1 | Once: `node web/tools/fetch_assets.mjs --profile small`, `--profile look`, `--profile lookstd` (downloads the CC0 sources and converts them). |
| 12.2 | `node web/build.mjs --look-pack` writes `web/dist/SBS-Look-Pack.sbslook`; `node web/tools/lookpack.mjs verify web/dist/SBS-Look-Pack.sbslook` checks it. |
| 12.3 | E-mail the game file and the pack in **two separate messages**: together they pass Gmail's 25 MB (Light 22.1 + pack 19.3; Mini 13.8 + pack 19.3). |
| 12.4 | The friend opens the game file, Settings, "Packs", Choose file…, then Restart now. |
| 12.5 | Content pack: `node web/tools/fetch_assets.mjs --profile standard` once (it makes the people pack), then `node web/build.mjs --content-pack` writes `web/dist/SBS-Content-Pack.sbscontent`. Send it in its own message too; it is installed the same way. |

## 13.0 The Content pack (added during the round)

The owner added a second optional pack: the other five cities and realistic people for Light and Mini. Same rules: one file of at most 22,000,000 bytes for both editions, installed through the same Settings area, with the same format, checks and storage.

### 13.1 Summary

| # | Item | Result |
|---|------|--------|
| 13.1.1 | The pack | `SBS-Content-Pack.sbscontent`, **19,038,786 bytes** (19.0 MB), 69 files. Built by `node web/build.mjs --content-pack`. A copy is in `play/`. |
| 13.1.2 | What it brings | Flights to New York, Atlanta, Los Angeles, Las Vegas and Houston, with their stories, grand heists and heists; realistic people (with a switch to turn them off). |
| 13.1.3 | Settings | One "Packs" area: **Choose file…** takes either pack (the pack's own header says which kind it is); a line for each pack with its status and **Remove**; **Restart now** when a change waits; a row "Realistic people (Content pack)": Automatic (on in Light, off in Mini) / On / Off. Picture: `web/test/shots/lookpack/settings-packs.png`. |
| 13.1.4 | Without it | Light and Mini are Miami only, as today (tested: asking for a city in the address without the pack plays Miami). |
| 13.1.5 | Both packs | 38.4 MB together, installed and used together (tested: boot and reload on both editions). |

### 13.2 What is in it, and what was left out

| # | Part | Files | Size | Light | Mini | Notes |
|---|------|-------|------|-------|------|-------|
| 13.2.1 | Los Angeles map data | 1 | 1.62 MB | Yes | Yes | OpenStreetMap data (ODbL), what the Full edition carries |
| 13.2.2 | Houston map data | 1 | 1.02 MB | Yes | Yes | |
| 13.2.3 | Atlanta map data | 1 | 0.87 MB | Yes | Yes | |
| 13.2.4 | New York map data | 1 | 0.75 MB | Yes | Yes | |
| 13.2.5 | Las Vegas map data | 1 | 0.16 MB | Yes | Yes | |
| 13.2.6 | People pack: base body, shapes, skeleton (people.bin, people.json) | 2 | 10.58 MB | Yes | Yes | CC0 (MakeHuman), what the Full edition carries |
| 13.2.7 | People pack: clothes, skin, eyes, hair textures | 59 | 1.79 MB | Yes | Yes | |
| 13.2.8 | People: shoes and eleven outfits made in Blender | 2 | 2.24 MB | Yes | Yes | |
| 13.2.9 | Index | 1 | 0.01 MB | | | Every file with its SHA-256 |
| 13.2.10 | **Total** | **69** | **19.04 MB** | | | 2.96 MB under the limit |
| 13.2.11 | Left out: the neural voices | – | about 40 MB | | | Do not fit in 22 MB (twice the limit on their own). They are read beside the page, never from it, so Light and Mini keep their written subtitles. |
| 13.2.12 | Left out: Miami's map data for Mini | – | 0.46 MB | | | Checked again: Miami's real-map quarter lies at x −5063 to about +6370, z 6600 to about 14000; Mini's island is x −600 to 400, z 250 to 1250. None of it is on Mini's map, and Mini never loads it. Light already has it. It would change nothing. |
| 13.2.13 | Chosen by value per byte | | | | | Cities first: 4.4 MB opens five whole maps and their stories and heists. People second: 14.6 MB changes every person on screen. Nothing else of the Full edition that Light and Mini lack fits in the 3 MB left. |

### 13.3 How it works

| # | Part | How |
|---|------|-----|
| 13.3.1 | Format | The Look pack's layout and checks, with `kind: 'content'` in the header and its own file names: `city/<name>.bin.gz` (the five cities only) and `people/<name>.webp|glb|json|bin`. Map data must be gzip, JSON must read, models must be glTF, pictures WebP; every file's SHA-256 is checked. |
| 13.3.2 | Storage | The same IndexedDB store, one entry per kind. Installing also writes the list of the pack's cities to the browser's settings storage (`sbs.packs.cities`), because the game decides its city before any code can read IndexedDB. The map data itself only ever comes from the checked pack. |
| 13.3.3 | Travel | With the pack, Light and Mini offer flights like the Full edition. A flight loads the page again in the city; at the start the pack is checked again and only that city's map data is kept in memory. |
| 13.3.4 | People | Read from the pack instead of from the page, the same way the Full edition reads its own copy. Settings "Realistic people (Content pack)": Automatic (on in Light, off in Mini, 13.6.16), On or Off; when off they are not read and the game's own simple figures are used. |
| 13.3.5 | Mini in another city | Mini rules made for its own 1 km island were relaxed in another city only: the island cut (the city's own map is the land); the map data (Mini read none); the fence at the island's edge (it held the player inside the island's box, which in a city dragged the start car sideways and 20 m up, and fenced off most of the city); one character only (the city stories and grand heists need the four to switch); the left-out city stories, grand heists and jobs (the city's own are offered). Mini's own Miami is unchanged (tested: boot, reload, missions and heistgo give main's results). |
| 13.3.6 | Files changed for it | `src/core/city.js` (the pack's cities), `src/world/miami/data.js` (map data from the pack), `src/game/humanpack.js` (people from the pack), `src/core/edition.js`, `src/world/plan.js`, `src/game/game.js`, `src/game/missions/missions.js`, `src/game/roster.js`, `src/game/charwheel.js` (Mini in another city, one condition each), `src/core/settings.js` (the people switch). |

### 13.4 Business rules

| # | Rule |
|---|------|
| 13.4.1 | Light and Mini only. A city can be played only while a checked Content pack holds it. |
| 13.4.2 | If the pack is removed or found damaged while the game was last in another city, the next start goes back to Miami by itself. |
| 13.4.3 | One pack of each kind at a time; a new pack of a kind replaces the old one only after it passed every check. |
| 13.4.4 | Saves stay per city, as in the Full edition. |
| 13.4.5 | Both packs are optional and independent: either, both or none. |

### 13.5 Error handling

| # | Situation | What happens | Tested |
|---|-----------|--------------|--------|
| 13.5.1 | A damaged Content pack | "Refused, nothing changed: file … is damaged or altered…"; an installed pack stays | Yes (both editions) |
| 13.5.2 | A pack claiming a city it may not carry (Miami), a path trick, a file claiming the other kind | Refused with the reason | Yes (node test) |
| 13.5.3 | Removed while the last city was New York | Next start: Miami, no travel offered | Yes (both editions) |
| 13.5.4 | A city asked for in the address without the pack | Miami | Yes |
| 13.5.5 | The browser will not store it | As for the Look pack (8.7) | Not tested |

### 13.6 Measurements (standard drive in Miami's Downtown, as 4.3; software drawing)

| # | Edition, packs | Frame median (runs) | 95 % | Script heap | Graphics memory | Time to title |
|---|----------------|---------------------|------|-------------|-----------------|---------------|
| 13.6.1 | Mini, none | 53.2 ms (and 52.4–59.5 in 9.3/9.5) | 75 ms | 219 MB | 101 MB | 12.6 s |
| 13.6.2 | Mini, Content pack, people on (first default) | 52.6, 52.2 ms | 69 ms | 422, 445 MB | 274 MB | 15 s |
| 13.6.3 | Mini, Content pack, people Automatic = off (final) | 51.5 ms | 66 ms | 248 MB | 101 MB | 11.3 s |
| 13.6.4 | Mini, both packs, people on (first default) | 84.8, 81.1 ms | 104 ms | 444, 435 MB | 329 MB | 22 s |
| 13.6.5 | Mini, both packs, people off (final) | 77.1 ms | 92 ms | 251 MB | 156 MB | 14.4 s |
| 13.6.6 | Light Low, none | 143.5 ms (and 157–175 in 9.4) | 198 ms | 840 MB | 309 MB | 33 s |
| 13.6.7 | Light Low, Content pack (people on) | 159.0, 151.5 ms | 200 ms | 1037, 1013 MB | 481 MB | 35–39 s |
| 13.6.8 | Light Low, both packs (people on) | 163.4, 154.3 ms | 190–218 ms | 1028, 1045 MB | 503 MB | 37–41 s |

| # | In a city (city_boot.mjs, a few seconds after a new game) | Script heap | Graphics memory |
|---|-------------------------------------------------------------|-------------|-----------------|
| 13.6.9 | Light, New York, people on | 631 MB | 420 MB |
| 13.6.10 | Light, Houston, people on | 803 MB | 442 MB |
| 13.6.11 | Mini, New York, people off | 273, 307 MB | 123 MB |
| 13.6.11a | Mini, Atlanta, people off | 415 MB | 149 MB |
| 13.6.12 | Mini, Houston, people off | 391, 391 MB | 133, 137 MB |
| 13.6.13 | Mini, New York, people on (first default) | 468 MB | 293 MB |
| 13.6.14 | Grand heist, Light, New York: 24 characters on screen | frame mean 11.4 ms, worst 65 ms (the test's own measurement, nothing drawn) | |

Reading:

| # | Finding |
|---|---------|
| 13.6.15 | The cities and the people do not change the frame time measurably (inside the 10 % noise) in Light or Mini. |
| 13.6.16 | The people cost memory: about +200 MB of script memory and +170 MB of graphics memory, in both editions. That is why "Realistic people" is **Automatic: on in Light, off in Mini** (Mini is for 4 GB laptops and Chromebooks); the player can switch them on. |
| 13.6.17 | Light with both packs on a weak laptop: frame time as without (the Look pack's own cost is in its noise at Low, 9.4); memory about +200 MB script and +195 MB graphics at Low. Should run on an 8 GB laptop; a 4 GB one should use Mini **(Needs Discussion, 13.8.1)**. |
| 13.6.18 | Mini with both packs: the Look pack's textures cost Mini about 45–60 % frame time (9.3, 9.5); the Content pack with people off costs nothing measurable. If Mini with both packs is too slow on a weak laptop, the part to leave off is the **Look pack's textures**, not the Content pack. |

### 13.7 Test results

| # | Test | Light, Content pack | Mini, Content pack |
|---|------|---------------------|--------------------|
| 13.7.1 | `contentpack.mjs` (new): damaged pack refused, install through the file chooser, restart, people read (Light) or left off by Automatic (Mini), people On and Off by hand, travel offered, **a flight to each of the five cities with the game's own travel, a new game in each**, back to Miami, damaged pack over a good one refused, Remove, restart: Miami only, a city in the address without the pack: Miami | Passed | Passed (after the fixes of 13.3.5) |
| 13.7.2 | `lookpack.test.mjs` (node): the Content pack's format and checks (path trick, a city it may not carry, wrong kind, one byte changed) | Passed | – |
| 13.7.3 | `city_boot.mjs`, New York | Passed | Passed |
| 13.7.4 | `city_boot.mjs`, Houston | Passed | Passed |
| 13.7.5 | `city_boot.mjs`, Atlanta | (in 13.7.1) | Passed (failed before the island fence was lifted: the car started 20 m up) |
| 13.7.6 | `city_story.mjs`, New York | Passed, 5 of 5 | **Failed, 3 of 5**: the last mission ("take a boat from the moorings") finds no boat in Mini **(Needs Discussion, 13.8.2)** |
| 13.7.7 | `city_story.mjs`, Houston | Passed, 5 of 5 | Passed, 5 of 5 |
| 13.7.8 | `grand.mjs`, New York | Passed (24 characters, the take shared, save and load) | Passed |
| 13.7.9 | `grand.mjs`, Los Angeles (Houston has no grand heist) | Passed | Passed |
| 13.7.10 | `heistgo.mjs`, New York (the round-23 heists) | Passed, 3 of 3 | **Failed**: 3 of 3 started and finished, but in "The Four" bank job the crew did not turn up in time (Mini leaves "The Four" out, 13.8.2) |
| 13.7.11 | `boot.mjs` and `reload.mjs` with **both packs** | Passed, both | Passed, both |
| 13.7.12 | Without the pack (Miami only, as today) | `boot.mjs` passed; `contentpack.mjs` checks Miami only without it | `boot.mjs`, `reload.mjs` passed; `missions.mjs` and `heistgo.mjs` fail exactly as on main (10.2) |
| 13.7.13 | `lookpack.mjs` after the Packs area was added | Passed | Passed |

### 13.8 Open questions

| # | Question |
|---|----------|
| 13.8.1 | **Mini in the cities (Needs Discussion).** The cities are whole maps, much bigger than Mini's 1 km island: With the people off (Mini's default), Mini's script memory in New York is about 270–310 MB, in Atlanta about 415 MB and in Houston about 390 MB, against about 220–250 MB on its island (with the people on: 470–560 MB). On a 4 GB Chromebook this may be too much. Leave the cities out of Mini (one line), or let the owner try first? |
| 13.8.2 | **Mini's left-out systems in the cities (Needs Discussion).** In a city Mini now offers the city's story, grand heist and jobs, and four characters. The systems Mini leaves out everywhere (crew heists, "The Four", bank interiors, street jobs) stay out: "The Four"'s crew does not turn up in Mini's heists, and New York's last story mission finds no boat at the moorings in Mini. Switch those on for Mini's cities, or accept these two gaps? |
| 13.8.3 | **Voices (Needs Discussion).** They do not fit; a third, voices-only pack would itself be about 40 MB, over the e-mail limit. |
| 13.8.4 | **Two big files to e-mail (Needs Discussion).** A friend who wants everything receives three messages: the game, the Look pack and the Content pack. |
