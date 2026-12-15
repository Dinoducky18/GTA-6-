# REPORT: sbs-r31-packs (Round 31: the pack system)

Branch `sbs-r31-packs`, on top of `fdbacf1` (Round 31 rules, after `main` 50c6a9e). `main` was not touched; no pull request was made.

## 1.0 Summary

| # | Item | Result |
|---|------|--------|
| 1.1 | One pack format for the four kinds | Done: `.sbspk` files (Content, HD, Optimization, Multiplayer), one header with kind, edition, game version, build id and every file's size and SHA-256 (2.1) |
| 1.2 | One size-limit table | Done: `PACK_CAPS` in `web/src/assets/pack_format.js`, used by the tool, the build, the browser game and the desktop app. The older Light pack's limit (`LOOK.CAP`) now reads it too (2.2) |
| 1.3 | Game API | Done: `packFile(kind, path)` and `hasPack(kind)` in `web/src/assets/packs.js`, plus the list Settings shows (2.3) |
| 1.4 | Desktop app | Done: finds the packs next to the .exe and in its own folder, reads them in place one file at a time, through 5 narrow calls (2.4) |
| 1.5 | Browser (Light, Mini) | Done: Settings > Packs > "Choose file…" checks every file, then keeps the pack in the browser (2.3) |
| 1.6 | Pack tool | Done: `node web/build.mjs --packs --edition full\|light\|mini [--kind ...]` (2.5) |
| 1.7 | Older packs (Round 22-30) | Still load, unchanged; "Choose file…" also takes an older Light/Mini pack (3.1, 3.2) |
| 1.8 | Settings > Packs screen | Done: a new "Packs" tab with the four packs in plain words (2.6, pictures in 3.4) |
| 1.9 | Tests | New: 65 node checks and 18 browser checks, all pass on Light and Mini. Required tests: all pass; `r30stuckpad` passed 2 of 3 runs (timing check, see 3.3) |
| 1.10 | Size cost | About +29 KB per game file (+7 KB zipped); the Windows app gains about 40 KB of scripts (4.0) |
| 1.11 | Pack contents | NOT built here (other workers fill them). Four small example collectors re-use existing data only (2.5, 4.2) |

## 2.0 What was built

### 2.1 The pack file (`web/src/assets/pack_format.js`)

| # | Part | What it is |
|---|------|-----------|
| 2.1.1 | First 8 bytes | `SBSPACK1` (older packs start with `SBSLOOK1` or `SBSHDPK1`, so the game can tell them apart) |
| 2.1.2 | Header (JSON) | kind (`content`, `hd`, `opt`, `mp`), edition (`full`, `light`, `mini`), `game` (the round it was made for: 31), `build` (the git commit it was built from), a title, the file list `[{ path, bytes, sha256 }]` and the list's own SHA-256 |
| 2.1.3 | Files | One after the other, in list order. Where each file starts is worked out from the list, so a reader jumps straight to one file: a 395 MB pack is never read whole |
| 2.1.4 | Refused, with the reason in plain words | A file not in the list; a file whose SHA-256 does not match; a list changed without its hash; the wrong kind or edition ("this HD pack is for the Full edition; this is the Light edition (use the SBS-HD-Pack-Light.sbspk file)"); a pack over its size limit; a pack made for a newer game ("update the game first"); a file cut short or with bytes added; names with `..`, absolute paths, drive letters, backslashes |
| 2.1.5 | Data only | Only data file types are allowed (pictures, GPU textures, models, raw numbers, gzip, JSON/text, sound, neural model weights). Scripts, web pages, WebAssembly, style sheets and SVG are refused, so a pack can never carry code |
| 2.1.6 | File names | `SBS-Content-Pack-Full.sbspk`, `SBS-HD-Pack-Light.sbspk`, `SBS-Optimization-Pack-Mini.sbspk`, `SBS-Multiplayer-Pack-Full.sbspk` ... One extension for all four kinds; the header says which. **(Needs Discussion)**: names and the `.sbspk` extension |
| 2.1.7 | Largest single file inside a pack | 128 MB (the game holds one file in memory while it reads it). **(Needs Discussion)** if a feature needs bigger single files |

### 2.2 The size-limit table (`PACK_CAPS`)

| # | Edition | Content | HD | Optimization | Multiplayer |
|---|---------|---------|----|--------------|-------------|
| 2.2.1 | Full (Windows app, also the HD game) | 395,000,000 | 395,000,000 | 395,000,000 | 395,000,000 |
| 2.2.2 | Light | 23,000,000 | 23,000,000 | 23,000,000 | 23,000,000 |
| 2.2.3 | Mini | 8,000,000 | 8,000,000 | 8,000,000 | 8,000,000 |

Light and Mini sizes are the proposed ones from the rules **(Needs Discussion)**. Changing a size is a one-number change in this table. The size counted is the whole pack file (header included).

### 2.3 The game side (`web/src/assets/packs.js`)

| # | Item | What it does |
|---|------|-------------|
| 2.3.1 | `hasPack(kind)` | true when a good pack of that kind for this edition is in use at this start |
| 2.3.2 | `await packFile(kind, path)` | one file as an ArrayBuffer, or `null` (no pack, not in the list, or damaged). Its SHA-256 is checked on every read. Never throws |
| 2.3.3 | `packsStart()` | called once at the start (`main.js`, before anything reads an asset): reads only the headers |
| 2.3.4 | Browser install | "Choose file…" reads the header, refuses at once if the edition, version or size is wrong, then checks every file one at a time (size, signature, SHA-256) before the pack is kept in IndexedDB (`sbs-packs`). Used from the next start ("Restart now") |
| 2.3.5 | Older packs | "Choose file…" recognises a Round 24-30 Light/Mini pack and hands it to the older loader; an older desktop HD pack gets a clear message ("install it in the desktop app") |
| 2.3.6 | Older data in new packs | The new Light/Mini Content pack carries the other cities (and the people when available); the new HD pack carries the older Look pack's textures, props and car shading under `look/`. The older loader (`lookpack.js`) now reads them from the new packs when no older pack is installed, so nothing is lost |
| 2.3.7 | Which packs an edition reads | HD and Full games: Full packs. Light: Light packs. Mini: Mini packs. The test build (`--lite`) reads Light packs. **(Needs Discussion)**: should Light also accept Mini packs? (today: no, refused with a clear message) |

### 2.4 The desktop app (`desktop/packs.js`, `desktop/main.js`, `desktop/preload.js`, `desktop/build-app.mjs`)

| # | Item | What it does |
|---|------|-------------|
| 2.4.1 | Where it looks | 1. next to the .exe (any `*.sbspk`), 2. the app's own folder (`<user data>/packs/`). The first good pack of each kind for the game's edition is used |
| 2.4.2 | Reading | Nothing is unpacked or copied at start. The header is checked; then one listed file at a time is read at its position, and its SHA-256 checked every time |
| 2.4.3 | The five calls the page gets | `list`, `file(kind, name)`, `verify`, `choose`, `remove`. No call takes a file-system path from the page: `file` takes a kind and a name that must be in that pack's own list. Only the game page of the app's own address may call them. CSP, sandbox and context isolation unchanged |
| 2.4.4 | Choose file (desktop) | The app's own file dialog; the pack is fully checked, then a copy kept in the app's folder under its standard name. Remove deletes only that copy, never a file next to the .exe |
| 2.4.5 | Older HD game | When no older HD pack is installed, the HD game's older address for its pack (`app://hd/assets/hdpack/...`) is answered from the new Full HD pack's `hdpack/` files, so the older HD pack's contents can move into the new one |
| 2.4.6 | Packaging | `build-app.mjs` stages `packs.js` and the shared format as `pack_format.mjs`; its "every required module is staged" check now also sees modules loaded by file name, so a missing one stops the build instead of failing on the player's PC |
| 2.4.7 | Packs and the 395 MB app limit | Packs are separate files beside the app, never inside the zip |

### 2.5 The pack tool (`web/tools/packs/`)

| # | Item | What it does |
|---|------|-------------|
| 2.5.1 | Command | `node web/build.mjs --packs --edition full\|light\|mini [--kind content,hd,opt,mp] [--out folder]`; also `node web/tools/packs/build_packs.mjs --info <pack>` and `--verify <pack>` |
| 2.5.2 | Collectors | For each kind it runs `web/tools/packs/<kind>.mjs` `collect({ edition, cap })`. A missing collector is skipped with a clear message |
| 2.5.3 | Fitting | Keeps items in the collector's order (best value first) while they fit under the cap; anything left out is named with the reason. Nothing is ever added to reach a size |
| 2.5.4 | Writing | Streamed in 1 MB pieces (a 384 MB test pack: memory grew 28 MB). The same input gives the same file, byte for byte |
| 2.5.5 | Output | `web/dist/packs/<edition>/SBS-<Kind>-Pack-<Edition>.sbspk` (git-ignored) |
| 2.5.6 | Example collectors | `content.mjs`: Light/Mini get the nine other cities (+ people when fetched): the older Content pack's contents. `hd.mjs`: Light/Mini get the older Look pack's contents (`look/`); Full gets the older desktop HD pack's files (`hdpack/`) from `web/dist/SBS-HD-Texture-Pack.sbshdpack`. `opt.mjs` and `mp.mjs`: one small existing table each, only to test the pipeline. Workers replace these files |

### 2.6 Settings > Packs

A new "Packs" tab (its own group in the left column). For each of the four packs: what it adds in plain words, installed or not, its size, number of files, the round it was made for, its build id and where it is (this browser / next to the game / the app's own folder), with Remove where allowed. A pack that could not be used says why ("for the Mini edition; this is the Light edition", "made for a newer version of the game: update the game first", "damaged"). The older Look/Content and HD pack rows stay where they were (Picture tab).

## 3.0 Tests

Software drawing (no graphics chip), one browser at a time, each run under `timeout`. Baseline = the same builds from `fdbacf1` (this branch's parent, which contains `main` 50c6a9e).

### 3.1 New tests

| # | Test | Checks | Result |
|---|------|--------|--------|
| 3.1.1 | `node web/test/packs.test.mjs` (node) | 65: table and names; round trip; same input = same file; tampered file; changed list; script and `..` names; newer game; newer format; wrong edition; wrong kind; bytes added / cut short; over the cap (tool and reader); streamed read of a large synthetic pack; older Light and HD packs still load; desktop IPC (five calls, no paths, wrong page refused, choose/verify/remove, damaged after start); desktop staging check; the pack tool | all pass |
| 3.1.2 | ... with `--big` | 384 MB synthetic pack (test-only, deleted after): written, one 24 MB file read by offset, every file verified in 0.9 s; memory grew 28 MB | pass |
| 3.1.3 | `web/test/packs.mjs` on Light | 18: starts with no pack; Settings lists the four; wrong edition / newer game / damaged refused with the reason; Content, HD and Optimization installed; Restart; `packFile` and `hasPack` work; the cities and the look data reach the older loader (travel offered, 174 car-shading files); Remove; an older `.sbscontent` through the same Choose file still loads | all pass |
| 3.1.4 | `web/test/packs.mjs` on Mini | the same | all pass (run before the HD step was added: 15 checks) |

### 3.2 Required and related tests

| # | Test | Build | This branch | Baseline | New failure? |
|---|------|-------|-------------|----------|--------------|
| 3.2.1 | Build | lite, Light, Mini | built | built | no |
| 3.2.2 | `boot.mjs` | Mini | pass (title in 11.0 s) | pass | no |
| 3.2.3 | `boot.mjs` | Light | pass (title in 22.7 s) | pass | no |
| 3.2.4 | `firstdrive.mjs` | lite | pass: first drive median 8 ms, worst 130 ms, 0 new shader programs; warm median 7 ms | pass | no |
| 3.2.5 | `mini.mjs` | Mini | pass (34 checks) | pass | no |
| 3.2.6 | `r30stuckpad.mjs` | lite | 2 of 3 runs pass (4, 16, 20 frames) | pass (19 frames) | no (3.3) |
| 3.2.7 | `desktop/test/units.test.mjs` | node | 69 pass | 69 pass | no |
| 3.2.8 | `hdpack.test`, `hdpack_v2.test`, `hdpack_voices.test` (older HD pack) | node | all pass | all pass | no |
| 3.2.9 | `lookpack.test.mjs` | node | cannot run here: needs the converted textures (`web/assets/small`) | same | no (not in this container) |
| 3.2.10 | Packaged desktop app (`desktop/test/run-tests.mjs`) | Electron | not run: Electron is not installed in this container (no `desktop/node_modules`) | — | **(Needs Discussion)**: run on a machine with the app built (3.3) |

### 3.3 Notes on the results

| # | Item | Detail |
|---|------|--------|
| 3.3.1 | `r30stuckpad` | Its "the game ran" check needs more than 5 frames in the first 4 seconds of play on software drawing. The one failing run came straight after the long `mini.mjs` run (4 frames); run again alone it passed twice (16, 20 frames). Nothing of this branch runs per frame |
| 3.3.2 | Desktop | The desktop code is tested in plain node with stand-ins for Electron (the same way `units.test.mjs` tests the app), including the staged layout (`packs.js` beside `pack_format.mjs`, loaded exactly as the app loads it). The real packaged app was not started here |
| 3.3.3 | Mini cost | Nothing is added per frame. At start, Mini reads 4 empty IndexedDB entries (no pack) before the title screen. Frame-time measurement: 3.5 |

### 3.4 Pictures

| # | Picture | File |
|---|---------|------|
| 3.4.1 | Light, no packs | `docs/reports/REPORT-sbs-r31-packs-light-none.jpg` |
| 3.4.2 | Light, Content + HD + Optimization in use | `docs/reports/REPORT-sbs-r31-packs-light-installed.jpg` |
| 3.4.3 | Mini, Content + Optimization in use | `docs/reports/REPORT-sbs-r31-packs-mini-installed.jpg` |

### 3.5 Mini frame cost (rule 7)

`web/test/r29mini.mjs` (the Mini benchmark course: city drive with traffic, a crash, a run on foot), 1280 x 720, Mini with no pack, baseline then this branch:

| # | Measure | Baseline | This branch | Change |
|---|---------|----------|-------------|--------|
| 3.5.1 | Main thread per frame, median | 3.5 ms | 3.4 ms | none (within noise) |
| 3.5.2 | Main thread per frame, 95th / 99th percentile | 5.2 / 7.5 ms | 5.0 / 6.5 ms | none |
| 3.5.3 | Shader programs at the end | 111 | 111 | none, 0 new during the course |
| 3.5.4 | Garbage per frame | 217.6 KB | 224.2 KB | within run-to-run noise (the course's crash differs between runs) |

Nothing of the pack system runs per frame, so it stays well under the 3 % limit.

## 4.0 Sizes per edition

### 4.1 The game files

| # | Edition | Baseline | This branch | Change | Zipped (gzip -9), baseline → branch |
|---|---------|----------|-------------|--------|-------------------------------------|
| 4.1.1 | Light | 18,309,908 | 18,339,083 | +29,175 | 6,201,253 → 6,208,179 (+6,926) |
| 4.1.2 | Mini | 16,362,448 | 16,391,650 | +29,202 | 4,729,877 → 4,736,534 (+6,657) |
| 4.1.3 | lite (tests) | 40,770,322 | 40,812,118 | +41,796 | |
| 4.1.4 | Windows app | not built here | about +40 KB of scripts (`packs.js`, `pack_format.mjs`) and the same +29 KB in each game file | | well under 1 MB; packs stay outside the zip |

(These builds are without the downloaded textures, which this container does not have; the change is the same with them.)

### 4.2 The example packs (from the example collectors, in this container)

| # | Pack | Light | Mini | Full | What is in it |
|---|------|-------|------|------|---------------|
| 4.2.1 | Content | 6,360,281 (27.7 % of 23 MB) | 6,360,280 (79.5 % of 8 MB) | none written | The nine other cities' map data. The people (about 11.6 MB) were not fetched here; on the build machine they go in for Light, and for Mini only if they fit (they do not fit in 8 MB beside the cities) |
| 4.2.2 | HD | 6,066,818 (26.4 %) | 6,066,817 (75.8 %) | none written here | Here only the cars' baked shading (174 files, in git): the textures (`web/assets/small`, `look`, `lookstd`) are not in this container. On the build machine the older Look pack's textures, props and trees fill it up to the cap, best first. Full: the older HD texture pack's files once `--hd-pack-file` has been run |
| 4.2.3 | Optimization | 601 bytes | 599 bytes | 599 bytes | Example only: one small table. The "optimize" worker fills it |
| 4.2.4 | Multiplayer | 517 bytes | 516 bytes | 516 bytes | Example only: the preset messages list. The "multiplayer" worker fills it |

These honest sizes are far below the caps: the real contents come from the Round 31 content, hdlook, optimize and multiplayer workers. Nothing was padded.

## 5.0 Open items

| # | Item | Default chosen | Decision needed |
|---|------|----------------|-----------------|
| 5.1 | Light 23 MB / Mini 8 MB per pack | Built as proposed | **(Needs Discussion)** confirm the sizes |
| 5.2 | File names and extension | `SBS-<Kind>-Pack-<Edition>.sbspk`, one extension for all kinds | **(Needs Discussion)** |
| 5.3 | Largest single file inside a pack | 128 MB | **(Needs Discussion)** if a worker needs bigger files |
| 5.4 | Light reading Mini packs (or the other way) | Refused, with a message naming the right file | **(Needs Discussion)** |
| 5.5 | Full Content example collector | Writes nothing (Full already has every city and the people) | **(Needs Discussion)** what the Full Content pack should hold (content worker) |
| 5.6 | Desktop: whole-pack check at start | Only the header is checked at start; every file is checked when read; "Check all files" in Settings checks everything (a 395 MB pack takes a few seconds) | **(Needs Discussion)** whether a full check at first start is wanted |
| 5.7 | Packaged desktop app test | Not run here (no Electron in this container) | Run `node desktop/build-app.mjs --platform linux --test-hooks --no-zip` and `desktop/test/run-tests.mjs` on the build machine; a pack can be tested by putting a `.sbspk` next to the app |
| 5.8 | Older HD pack voices | The older HD pack's voice files are still served from an older pack only, not yet from the new Full HD pack | **(Needs Discussion)** whether the voices move into the new HD pack |
| 5.9 | Game version in a pack | `game: 31` (the round). A pack from round 32 or later is refused by a round 31 game | **(Needs Discussion)** if packs should instead say the oldest game they need |
| 5.10 | How other workers use it | `import { packFile, hasPack } from '../assets/packs.js'`; collectors in `web/tools/packs/<kind>.mjs` exporting `collect({ edition, cap })` | none: as in the rules |
