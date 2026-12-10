# SBS - Sandbox Simulator — Round 26: the rebuilt HD texture pack (branch `sbs-r26-hdpack`)

The HD texture pack was rebuilt from scratch. It is now **320,487,228 bytes** (limit 395,000,000) instead of 462.7 MB (cut to 401,967,198 bytes / 57 sets last time). It carries **all 72 texture sets** the HD app leaves out, nothing left out. **65 of them now come with their own sharp normal map** (the old pack had 21) and **all 72 come with roughness/occlusion** (the old pack had 17). The pack also carries **the map data for new land south of five cities** (+13.5 to +39.1 km² each). The streamer was made smoother, and the desktop launcher got a **"HD textures built on this PC"** option.

---

## 1.0 Summary for the owner

| # | Item | Result |
|---|------|--------|
| 1.1 | Pack size | **320,487,228 bytes** (395,000,000 allowed; 74.5 MB to spare) |
| 1.2 | What is in it | 72 texture sets (every set the HD app does not carry itself), 210 picture files, 1 map file |
| 1.3 | Look | Colour kept at **46.4 dB on average** (the old pack: about 46 dB). Normal maps 45.1 dB, roughness 45.5 dB. **44 more sets get a sharp normal map** than before; **55 more get sharp roughness** |
| 1.4 | How it got smaller | The pictures are stored as high-quality **WebP**. The game turns each one into the graphics card's own format (BC7 / BC5) **in a background worker**, as it streams in (section 5) |
| 1.5 | Smoother | Uploads wait when a frame is already late. The streamer looks ahead along the direction you drive. All decoding and encoding happen off the game's main thread. Measurements: section 9 |
| 1.6 | Bigger map | New land south of New York, Atlanta, Los Angeles, Las Vegas and Houston: **+150.4 km²** in total (section 6). Miami: unchanged (Needs Discussion, 13.3) |
| 1.7 | Old packs | A round-22 to round-25 pack (version 1) **still installs and loads**. A pack newer than the game is refused, with a plain message |
| 1.8 | Launcher option | "HD textures built on this PC": On / Paused / Off, progress, "Delete built textures" with the space freed (section 7) |
| 1.9 | Tests | Section 10 (honest pass/fail) |

**The command that builds the pack** (after the two asset steps of 8.1):

```
node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file
```

This writes `web/dist/SBS-HD-Texture-Pack.sbshdpack` (and the HD edition itself). It refuses to write a pack over 395,000,000 bytes.

## 2.0 Purpose

| # | Owner's request | Where it is answered |
|---|-----------------|----------------------|
| 2.1 | "Completely rebuilt so it makes the game look better…" | 5.0: every set rebuilt from the originals; normal and roughness maps for every set |
| 2.2 | "…and smoother…" | 5.4 and 9.0 |
| 2.3 | "…while making the map even bigger" | 6.0 |
| 2.4 | Fit the 395,000,000-byte file-send limit with nothing important left out | 1.1, 4.1 |
| 2.5 | (added by the parent session) The installed game may grow to about 1 GB of sharper content while the .exe stays under about 395 MB | 7.0 |

## 3.0 Scope

| # | In scope | Files |
|---|----------|-------|
| 3.1 | Making the pack's pictures | `web/tools/hdpack_encode.mjs`, `web/tools/hdpack_webp.py` (new); `web/tools/fetch_hd_assets.mjs` (`--keep-png`) |
| 3.2 | The pack file, format version 2 | `web/tools/hdpack.mjs`, `desktop/hdpack.js`, `web/build.mjs` |
| 3.3 | Reading the pack in the game | `web/src/assets/hdpack.js`, `web/src/assets/codecs.js` (the picture worker), `web/src/assets/hdstream.js` |
| 3.4 | The new land | `web/src/world/expanse/index.js` (new, separate module); small hooks in `web/src/world/plan.js`, `web/src/world/miami/region.js`, `web/src/world/farring.js`; the description `web/tools/expanse.config.mjs` |
| 3.5 | Launcher option | `desktop/hdtex.js` (new), `desktop/main.js`, `desktop/preload.js`, `desktop/launcher/*`, `web/src/assets/aiupscale/index.js` |
| 3.6 | Tests | `web/test/hdpack_v2.test.mjs`, `web/test/expanse.test.mjs`, `web/test/expanse.mjs`, `web/test/r26pack_perf.mjs`, `web/test/r26pack_shots.mjs` (new); `hdpack.test.mjs`, `hdpack.mjs`, `boot.mjs`, `firstdrive.mjs`, `drive_stutter.mjs` (small changes) |

| # | Out of scope | Why |
|---|--------------|-----|
| 3.7 | Cars (`web/src/vehicles`) | Session sbs-r26-cars |
| 3.8 | Mini, Content pack, Look pack | Session sbs-r26-mini. The new-land module is general enough for it to reuse (6.6) |
| 3.9 | Building the Windows .exe | Electron is not installed here (no new npm packages). The app's code was changed and unit-tested (10.x), but not run as a packaged app |

## 4.0 Assumptions and Constraints

| # | Assumption | |
|---|-----------|---|
| 4.1 | "Nothing important left out" means every set the HD app does not carry itself is in the pack. The 13 sets the app carries (`--hd-real 140`) are unchanged | |
| 4.2 | The owner keeps building the app with `--hd-real 140`, as before. The app's own texture files are byte-for-byte the same as round 25 | |
| 4.3 | "Full editions" for the bigger map means the HD edition with the pack installed (the pack only installs there) | (Needs Discussion) if the Full edition should get it too |

| # | Constraint | How it was handled |
|---|-----------|--------------------|
| 4.4 | No new npm packages | WebP is decoded by the browser itself. BC7/BC5 are made by the Basis Universal 2 encoder the HD and Full editions already carry, for the AI enhancer |
| 4.5 | Windows 16-texture-unit limit | No texture was added to any shader. The pack's sets go into the same fixed slots as before |
| 4.6 | Security unchanged | No eval added; CSP unchanged. The pack may hold only named picture files and JSON map data, all checked by hash. The new app calls take no paths |
| 4.7 | No graphics card on the test machine | Chromium draws in software (SwiftShader). Frame times are much slower than a real PC; the comparison old vs new on the same machine is what counts |
| 4.8 | Free assets | Every picture is CC0 1.0 (Poly Haven, ambientCG). Each source page, author, download and output SHA-256 is recorded in `web/assets/MANIFEST-HDPACK.json` (committed) |

## 5.0 What was built: the pack

### 5.1 Choosing the storage format (measured on `asphalt_track`, the busiest picture, 2048 px with all mip levels)

| # | Format | Size | Fidelity (PSNR) | Note |
|---|--------|------|-----------------|------|
| 5.1.1 | UASTC, fast (the old pack) | 4.66 MB | 46.3 dB | GPU-ready |
| 5.1.2 | UASTC with size reduction | 4.50–4.62 MB | 42.6–46.0 dB | Hardly smaller; 130 s per picture |
| 5.1.3 | XUASTC (Basis Universal 2) | 2.85–4.29 MB | 34.2–39.1 dB | Worse per byte |
| 5.1.4 | XUBC7 (Basis Universal 2) | 2.09–3.36 MB | 32.1–38.5 dB | Worse per byte |
| 5.1.5 | ETC1S | 0.85 MB | 32.5 dB | Too blurry |
| 5.1.6 | **WebP q95** → BC7 on the player's PC | **2.0 MB** | **42.2 dB** (whole chain) | **Chosen**: half the bytes at about the same look |

Photographs of asphalt, brick and plaster are "noisy". The GPU-ready formats cannot squeeze them without losing detail; WebP can. The game makes the GPU format itself:
- BC7 for colour: about 0.5 s per 2048 px map with all mip levels.
- BC5 for normal and roughness maps: about 0.3 s.

### 5.2 Quality per picture

Each picture takes the lowest WebP quality that reaches a target fidelity. Calm surfaces take few bytes; busy ones take more.

| # | Map | Target | Reached (72 pack sets) | Bytes in the pack |
|---|-----|--------|------------------------|-------------------|
| 5.2.1 | Colour (2048 px; roofs 1024 px) | 46.0 dB (brightness) | avg 46.36, min 46.0 | 124.8 MB |
| 5.2.2 | Normal map (2048 px) | 44.5 dB | avg 45.05, min 44.5 | 165.3 MB |
| 5.2.3 | Occlusion + roughness (1024 px) | 45.0 dB | avg 45.48, min 45.0 | 30.3 MB |

**Resolution matched to how close each surface is seen:**
- The 7 roof sets are only ever seen from far away, so their colour is stored at 1024 px (the game enlarges it) and they have no normal map of their own.
- Every surface seen at street level has 2048 px colour and a 2048 px normal map.

### 5.3 Old pack vs new pack

| # | | Old (round 22–25, all sets) | Old as sent (round 25) | **New** |
|---|---|---|---|---|
| 5.3.1 | Bytes | 462,701,353 | 401,967,198 | **320,487,228** |
| 5.3.2 | Sets | 72 | 57 (15–18 left out) | **72** |
| 5.3.3 | Sets with a sharp normal map | 21 | fewer | **65** |
| 5.3.4 | Sets with sharp roughness | 17 | fewer | **72** |
| 5.3.5 | Format | KTX2 UASTC, version 1 | same | WebP, version 2 |

### 5.4 Smoother streaming (`web/src/assets/hdstream.js`, `codecs.js`)

| # | Change | Effect |
|---|--------|--------|
| 5.4.1 | WebP decode (`createImageBitmap`) and BC7/BC5 encode run in a worker of their own | No decoding on the game's thread. The models' decoder never waits behind it |
| 5.4.2 | Every mip level is made in the worker | Nothing is generated on the GPU or the main thread |
| 5.4.3 | Uploads keep the existing budget: at most 1 MB or 2.5 ms per frame, the largest level in bands | Unchanged (round 22) |
| 5.4.4 | **New:** an upload waits while a frame is already late (over 1.6× the usual frame time, at most 6 frames in a row) | Two costs never land in the same frame |
| 5.4.5 | **New:** the streamer also asks what the road 3 s and 7 s ahead needs | Sets arrive before you get there |
| 5.4.6 | Graphics memory | Unchanged: the same fixed slots (192 MB at High, 16 slots). The pack adds no texture. Measured values in 9.0 |

### 5.5 Business rules

| # | Rule |
|---|------|
| 5.5.1 | Where both exist, the app's own set wins over the pack's set, and the pack's set wins over an AI-built copy |
| 5.5.2 | A pack set is read only when the streamer needs it near the camera; the start reads only the index and the map file |
| 5.5.3 | Every file is checked by size and SHA-256 before use, both when installed (app) and when read (game) |
| 5.5.4 | Installing a pack replaces the installed one in one step: it is unpacked beside it, then swapped in. No file of the old pack stays |
| 5.5.5 | Version 1 packs (rounds 22–25) still load. A version 3 or later pack is refused: "pack version 3: this game reads versions 1 and 2 (the pack is newer than the game: update the game first)" |
| 5.5.6 | The pack builder refuses to write a pack over 395,000,000 bytes (`--hd-pack-max` changes the limit) |

### 5.6 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 5.6.1 | A changed byte in a pack file | Install is refused with the file's name; the installed pack stays |
| 5.6.2 | A changed byte in an installed file | That set is refused when read and the surface stays as the app has it; Verify names the file |
| 5.6.3 | A WebP whose header lies, a KTX2 named `.webp`, a map file that is not JSON, map data of another kind, more than 16 map files, a map file over 2 MB, path tricks | Refused before anything is written (unit test, 10.1) |
| 5.6.4 | The map data does not match its hash | It is not used, and any new land kept from before is removed at the next start |
| 5.6.5 | A computer without BC7/BC5 support | The worker goes through UASTC and the transcoder (slower, same look) |
| 5.6.6 | A computer that cannot encode at all | The pack's WebP sets are skipped and those surfaces fall back to the AI copy or the app's own |

## 6.0 What was built: the bigger map (`web/src/world/expanse/`)

### 6.1 How it works

Each city already had a "belt" of game-made land round its real map. The pack's map file (`map/expanse.json`, 3.4 KB) makes the belt deeper to the **south** and names new districts there. The game's own rules then build them: streets, lots, buildings, trees, traffic and people.

Why south only: the belt's street grid is numbered row by row from the north-west corner. New rows in the south leave every old street's number as it was. North or west would move every street; east would put new streets into every row.

The map file is read when the pack is read. It is used **from the next start of the game**, because the world's size is fixed before the pack can be read. This is the same pattern the Content pack uses; the Settings row says so.

### 6.2 Land per city (measured by the game's own count of land cells)

| # | City | Land before | Land after | Added | New districts | Old streets that keep their number |
|---|------|-------------|------------|-------|---------------|------------------------------------|
| 6.2.1 | New York | 58.3 km² | 71.8 km² | **+13.5 km²** | Sunset Park, Borough Park, Kensington, Flatbush, Crown Heights, Green-Wood, Dyker Heights, Midwood | 9,827 of 9,936 (98.9 %) |
| 6.2.2 | Atlanta | 309.9 km² | 343.4 km² | **+33.5 km²** | Forest Park, Riverdale, Jonesboro, Fayetteville Farms, Panola Woods, Flint River Woods | 29,025 of 29,090 (99.8 %) |
| 6.2.3 | Los Angeles | 248.6 km² | 287.7 km² | **+39.1 km²** | Hawthorne, Gardena, Willowbrook, Compton, Torrance Yards, Dominguez Hills | 20,531 of 20,783 (98.8 %) |
| 6.2.4 | Las Vegas | 107.2 km² | 136.2 km² | **+29.0 km²** | Silverado Ranch, Henderson, Green Valley, Enterprise, Sloan, South Desert, McCullough Range | 3,381 of 3,423 (98.8 %) |
| 6.2.5 | Houston | 203.4 km² | 238.7 km² | **+35.3 km²** | Sunnyside, South Park, Pearland, Hobby Yards, Brazoria Prairie, Clear Creek Woods | 33,716 of 34,124 (98.8 %) |
| 6.2.6 | Miami | 247.9 km² (HD) | unchanged | 0 | — | (Needs Discussion, 13.3) |
| 6.2.7 | **Total** | | | **+150.4 km²** | 33 districts | |

### 6.3 Cost

| # | City | Plan time before → after (test machine) | Height map before → after |
|---|------|------------------------------------------|---------------------------|
| 6.3.1 | New York | 2.2 → 2.6 s | 24.5 → 29.8 MB |
| 6.3.2 | Atlanta | 9.3 → 10.3 s | 74.1 → 82.1 MB |
| 6.3.3 | Los Angeles | 5.9 → 6.7 s | 61.9 → 71.3 MB |
| 6.3.4 | Las Vegas | 1.9 → 2.5 s | 25.5 → 32.4 MB |
| 6.3.5 | Houston | 5.3 → 7.0 s | 49.0 → 57.4 MB |

The game file grows by about 12 KB of code. The land data itself travels in the pack.

### 6.4 Business rules

| # | Rule |
|---|------|
| 6.4.1 | Only with the pack installed, only in the HD edition, only in a city with a description |
| 6.4.2 | The old belt keeps its exact heights up to 520 m before its old edge. Over those last 520 m, its hills give way to the new land, so roads continue |
| 6.4.3 | New districts get ids after every old district. New streets (and the few of the old belt's rim the new land changes) are numbered after every old street |
| 6.4.4 | Where the city's south edge is water (New York's bay), the water goes on and no land is added there |

### 6.5 Error handling

| # | Situation | What happens |
|---|-----------|--------------|
| 6.5.1 | A bad value in the map data | Clamped or dropped: unknown kinds, bad names and colours, out-of-range numbers, and any side other than south |
| 6.5.2 | Pack removed or replaced | The kept description is cleared or replaced; the next start has the old map again |

### 6.6 For the Mini session

`cleanCity`, `xpDistricts`, `xpBand` and `xpPartAt` take plain numbers and lists, not the pack. The same module can lay out new land from any checked description (for example a Content-pack file).

## 7.0 What was built: "HD textures built on this PC" (launcher)

| # | Item | Detail |
|---|------|--------|
| 7.1 | Where | Launcher → "HD textures built on this PC" (below Performance) |
| 7.2 | Choices | **On**: build them. **Paused**: keep using what is built, build no more. **Off**: neither build nor use them (the game looks as the .exe ships it) |
| 7.3 | What is built | 2048 px copies of the surfaces the game file ships at 1024 px, made by the existing AI enhancer (`web/src/assets/aiupscale`): NPU first, then graphics card, then processor. Kept in the app's data folder (`ai-textures`, existing narrow cache calls) and used as soon as each one is ready |
| 7.4 | Disk space | Shown: "Built: X MB in N files (done of total surfaces). A full set takes about 1.0 GB" (HD; Full about 0.65 GB). Cap: 2 GB (unchanged) |
| 7.5 | Time | Shown from the speed measured on the player's computer once building has started. Test-machine figure: 9.0 (not real hardware) |
| 7.6 | No stutter | Building runs **during play under the existing governor**: only on the title screen, when paused, or when standing or walking with time to spare; never while driving; at most 4 ms of a frame |
| 7.7 | Delete | "Delete built textures" removes the built copies and shows the space freed |
| 7.8 | Rule with the pack | Where the HD texture pack has a set, the pack's set is used and none is built for it |
| 7.9 | Security | Launcher: 3 new calls (status, set mode, delete). Game: 2 (read mode; report progress as two whole numbers). None takes a path or a name; delete removes only the cache's own version folders |
| 7.10 | Default | **On**, the same as round 25, where the enhancer was on | (Needs Discussion) |
| 7.11 | Smaller source textures in the .exe | **Not changed this round.** The .exe holds 13 sets as real 2048 px files (`--hd-real 140`). Lowering that number makes the .exe smaller, but with the option Off it would look worse than round 25 — which the parent's requirement forbids. A smaller number is a one-flag change | (Needs Discussion, 13.4) |

## 8.0 How to build

| # | Step | Command | Time here |
|---|------|---------|-----------|
| 8.1 | HD sources (once) | `node web/tools/fetch_hd_assets.mjs --no-models` then `node web/tools/fetch_hd_assets.mjs --no-textures` | about 7 + 5 min |
| 8.2 | The pack's pictures (once) | `node web/tools/hdpack_encode.mjs --jobs 4` | about 18 min |
| 8.3 | **The HD edition and the pack** | **`node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file`** | about 2 min |
| 8.4 | The old pack, for comparisons | `node web/build.mjs --hd --hd-ai --hd-real 140 --hd-pack-file web/dist/old.sbshdpack --hd-pack-legacy` | |
| 8.5 | Check a pack | `node web/tools/hdpack.mjs verify web/dist/SBS-HD-Texture-Pack.sbshdpack` | |

## 9.0 Measurements

(pending: filled in when the browser runs finish)

## 10.0 Test results

(pending)

## 11.0 Pictures (`web/test/shots/r26hdpack/`)

(pending)

## 12.0 Shared files changed

| # | File | Change |
|---|------|--------|
| 12.1 | `web/src/world/plan.js` | Import of the expanse module; CITY_M adds the extra south metres; new districts after HD_D0 (XP_D0); a flag on new-land streets, which are numbered after the old ones (plus the old-belt component rule); new-land area into EXPANSE.km2 |
| 12.2 | `web/src/world/miami/region.js` | Belt rim: unchanged except beyond the last 520 m of a growing side; districts of the new band |
| 12.3 | `web/src/world/farring.js` | The far backdrop uses the new side's rim if it has its own |
| 12.4 | `web/build.mjs` | Pack builder version 2; the HD build always embeds the Basis Universal 2 encoder (it already did with `--hd-ai`) |

## 13.0 Open questions

(pending, see the full list at the end)
