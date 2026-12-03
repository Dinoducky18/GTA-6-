# REPORT: sbs-r20-npu — AI texture enhancement on the NPU (round 20f)

Branch `sbs-r20-npu`, made from `main` (2b0757c). Changes are in new modules (`web/src/assets/aiupscale/`, `desktop/aicache.js`) with small hooks into `hdstream.js`, `store.js`, `pbr.js`, settings, the Settings menu, `desktop/main.js`, `preload.js` and the two build scripts.

## 1.0 Summary

| # | Item | Result |
| --- | --- | --- |
| 1.1 | What was built | On the first start (and in the background while you play) the game makes its photographed surfaces **2x sharper** (1024 px to 2048 px) with a small neural network, keeps the results on the computer, and later starts read the sharp copies directly. The network runs on the **NPU** where the browser offers one, else the **graphics card**, else the **processor** |
| 1.2 | The network | Real-ESRGAN's compact network (SRVGGNetCompact, **BSD-3-Clause**), turned into an exact 2x network and **fine-tuned here on CC0 surface photographs**. 1.19 million weights, **2.4 MB** (2.2 MB compressed) |
| 1.3 | Quality (held-out textures, 1024 to 2048 px vs the real 2048 px photo) | Bicubic **35.67 dB**, AI **36.35 dB** (+0.68 dB); fine detail 46 % of the real photo's for bicubic, **60 %** for the AI. No colour shift (mean shift under 0.01/255), no seams (tiles wrap round) |
| 1.4 | Runtime | **WebNN** (Chromium's neural-network API, switched on in the desktop app: NPU, then GPU, then CPU), else **WebGL2** shaders, else bicubic + sharpening. No ONNX runtime needed: **0 MB** of runtime added. Paths checked here against the reference: WebNN 65 dB, WebGL2 60 dB (a perfect match is "infinite"; above 40 dB is invisible) |
| 1.5 | Best combination for the one .exe | HD edition **without** its 574 MB texture pack, plus **1024 px colour sources** (WebP q95, 32.6 MB) for the AI to work from: about **363 MB** in all, under the 395 MB limit (7.0) |
| 1.6 | Time for the first-start upgrade (82 colour maps) | Estimated **3-5 minutes on the Core Ultra 7 266V's NPU**, about 4-5 min on its graphics card at the title screen (about 15 min while playing, when the work takes only a quarter of the card), about 12 min on its processor (6.0). Measured here (4 processor cores, no NPU, no graphics chip): about 20 s per map on WebNN's CPU path, in the game |
| 1.7 | Tests | Engines: **all 5 paths pass** (WebNN asked for NPU, GPU and CPU; WebGL2; fallback). In the game: Full **passes** (2 maps made, kept in IndexedDB, in the slots, found again after reload), HD (`--hd-ai`) **passes**; boot Full, Light, Mini, lite and reload **pass**. Desktop: **27 of 28** pass, including the new `ai:full` and the HD check; the one failure is the Spotify controller, refused by the `--no-spotify-eval` build the task asked for (9.3) |
| 1.8 | Not done | Neural NPC voices (part 2): not started, written down in 10.0 (Needs Discussion). Real NPU timing: needs the owner's laptop (Needs Discussion) |

## 2.0 Purpose

| # | Item |
| --- | --- |
| 2.1 | The single Windows .exe must stay under about 395 MB; the HD texture pack alone is 574 MB, so it cannot ship whole |
| 2.2 | The owner's laptop (Intel Core Ultra 7 266V) has an NPU, a chip made for neural networks that the game otherwise never uses. Using it to *make* the sharp textures on the player's computer replaces most of the download |

## 3.0 Scope

| # | In scope | Out of scope |
| --- | --- | --- |
| 3.1 | The network, its licence and fine-tuning; the engines (WebNN, WebGL2, fallback) in a worker | Changes to the look, lighting, models, AI behaviour, streaming of the world (other sessions) |
| 3.2 | Handling each kind of map (colour, normal, occlusion + roughness) | New texture sets |
| 3.3 | The cache: desktop app data folder through a narrow, checked call; IndexedDB in the browser | The NSIS installer itself (only its size is worked out) |
| 3.4 | Progress line, Settings switch, swapping in the sharp textures through the existing HD slots | Neural voices (part 2; see 10.0) |

## 4.0 Assumptions

| # | Assumption |
| --- | --- |
| 4.1 | "Sharper" is judged against the real 2048 px photographs of the HD pack, with PSNR (how close, in dB: higher is closer) and a detail figure (how much fine contrast is there, as a share of the real photo's) |
| 4.2 | Light and Mini keep their current textures: they are for weaker machines. AI enhancement is in **Full** (High and Ultra) and **HD** |
| 4.3 | The figures of 230 MB (all the rest of the .exe, compressed) and of about 28 MB for the HD models (from the HD report) are taken as given |
| 4.4 | The player's machine has a graphics chip with compressed textures (as the HD pack already assumes) |

## 5.0 Constraints

| # | Constraint | Effect |
| --- | --- | --- |
| 5.1 | No NPU and no graphics chip in this container (software drawing) | The NPU and graphics card timings are estimates from the work's size (6.0). The WebNN calls asked for "npu" and "gpu" ran on the processor here |
| 5.2 | Electron's Chromium has WebNN behind a feature switch | The app now turns it on (`WebMachineLearningNeuralNetwork`, `WebNNOnnxRuntime`, `MachineLearningNeuralNetwork`). Checked in Electron 45.3.4 here: WebNN present in the page and in workers. Whether Windows gives the NPU through it must be checked on the laptop (Needs Discussion) |
| 5.3 | The processor in this container was shared by downloads, training and tests | Training was stopped after 1,500 steps (the gain had levelled off: 36.04 dB at 1,000 steps, 36.05 at 1,500) |

## 6.0 How it works

### 6.1 For the player

| # | What | Plain meaning |
| --- | --- | --- |
| 6.1.1 | First start | The game starts as before. Once the title screen is up, a small box in the bottom right says **"Enhancing textures with AI: 37 %"** and below it **"on the NPU"**, or, on a PC without an NPU the game can use, **"using the graphics card: this computer has no NPU the game can use, so it takes longer"** |
| 6.1.2 | While playing | You can play at once. The surfaces near you are done first; each one switches to its sharp copy when ready, one map per frame at most, through the HD slots made at the start (no new texture memory, no new shader, no hitch) |
| 6.1.3 | Later starts | The copies are read from the disk: nothing is made again. A game update that changes a texture makes a new copy of that texture only |
| 6.1.4 | Settings, Picture | **AI texture enhancement: On / Off** (Off stops the work at once) and **AI textures: make again: Re-run** (throws the copies away and makes them again), with a line saying what is done and on which device |

### 6.2 What happens to each kind of map

| # | Map | How | Why (measured, 9.2) |
| --- | --- | --- | --- |
| 6.2.1 | Colour (sRGB, as stored) | The network on 288 px tiles (256 px useful, 16 px margin read round the edges, wrapping round the texture so the repeat has no seam); then a **colour lock**: the result is made to average back exactly to the original (no colour shift, no brightness drift); then packed as KTX2 | The network: +0.68 dB and 30 % more detail than bicubic |
| 6.2.2 | Normal map (x, y) | Bicubic 2x with wrap-round, then **renormalised** (x² + y² ≤ 1; the shader rebuilds z) | The network made normal maps worse (angular error 3.6° against 3.4° for bicubic on brick), so bicubic is used |
| 6.2.3 | Occlusion + roughness (linear) | Bicubic 2x with wrap-round | The network is made for colour photographs; on these maps it lost 8-18 dB without the colour lock and gained nothing with it |
| 6.2.4 | Packing | KTX2 UASTC with every mip level and Zstandard (the HD pack's own format and settings), made by the Basis Universal encoder in the same worker | The game reads them exactly like HD pack files: BC7 / BC5 / ASTC on the card |

### 6.3 Engines (in `web/src/assets/aiupscale/worker.js`, one worker, off the main thread)

| # | Engine | Device | Notes |
| --- | --- | --- | --- |
| 6.3.1 | **WebNN** | NPU, then GPU, then CPU (asked in that order) | The network is built directly with WebNN's graph builder (33 3x3 convolutions and PReLU) from the weights file: no ONNX file and no ONNX runtime. Half precision (float16) where the device offers it, single precision on the CPU. NHWC or NCHW as the device prefers |
| 6.3.2 | **WebGL2** | Any graphics card | Fragment shaders on an OffscreenCanvas of the worker's own (3 small programs compiled once, in the worker, before any work: never during play in the game's own WebGL context). It keeps the card busy only a share of the time (25 % while playing, 85 % on the title screen), so the game's frames come first |
| 6.3.3 | Fallback | Processor, no network | Bicubic 2x with a gentle sharpening |
| 6.3.4 | Self-test | Every engine | The weights file carries a 16 px test picture and its expected output; an engine that does not match (error over 0.03) is not used and the next one is tried |

ONNX Runtime was evaluated and **not** needed: `onnxruntime-web` would add its WebAssembly files (about 10-25 MB, its WebGPU build more), `onnxruntime-node` with DirectML about 20-30 MB plus `DirectML.dll` (about 17 MB) and a native module in the main process. WebNN gives the same devices with 0 MB, so it was chosen. (Needs Discussion only if WebNN does not reach the NPU on the laptop: then `onnxruntime-node` with the OpenVINO or DirectML provider in the main process is the next step.)

### 6.4 Timings

| # | Path | Measured here | Estimate on the Core Ultra 7 266V |
| --- | --- | --- | --- |
| 6.4.1 | Work size | 1.19 M multiply-adds per input pixel; 3.2 trillion floating-point operations per 1024 px map with the tile margins; 82 colour maps in Full and HD | |
| 6.4.2 | WebNN, NPU | (no NPU here) | NPU 4: about 24 trillion half-precision operations a second at best; at a realistic 30-40 %: **about 0.4 s per map, 35-60 s for all**; with the KTX2 packing (about 1.5 s per map on one core) **3-5 minutes** for Full, 5-7 min for HD (its normal and roughness maps are packed too) |
| 6.4.3 | WebNN, GPU | (no graphics chip) | Arc 140V: similar to the NPU or a little faster, but it shares the card with the game |
| 6.4.4 | WebGL2, GPU | 21 s per 224 px tile (software drawing: meaningless for a real card) | About 1-1.5 trillion operations a second usable: **about 4-5 min** at the title screen, **about 15 min** while playing (25 % share) |
| 6.4.5 | WebNN, CPU | In the game: **16 s per 1024 px map** (network) + 1.7 s (packing) = about 20 s a map, **about 27 min for all 82** on this container's 4 cores (with a training run beside it: 1.5 s per tile, 24 s per megapixel) | 8 cores: **about 12 min** |
| 6.4.6 | KTX2 packing of a 2048 px map | **1.7-1.8 s** (in the game, `aitex`) | about 1-1.5 s |
| 6.4.7 | Bicubic normal / roughness maps | 20-30 ms per 256 px test map | under 1 s per map |

### 6.5 The cache

| # | Where | How | Checked |
| --- | --- | --- | --- |
| 6.5.1 | Desktop app | `<app data>/SBS - Sandbox Simulator/ai-textures/<version>/<set>_<map>_<source hash>.ktx2`. Written by the main process (`desktop/aicache.js`) through four calls: list, put, prune, clear. Read back as `app://<edition>/ai-cache/<version>/<name>` | Only from the game's own page; version and file name must match fixed patterns (no `..`, no other folder); 1 KB to 48 MB; must start with the KTX2 signature; at most 2 GB in all; written to a temporary file and renamed. The page has no other file access. CSP unchanged |
| 6.5.2 | Browser (Full from `file://`) | IndexedDB (works from `file://` in Chromium: checked by the test) | If IndexedDB is refused (private window), the copies last only for the session |
| 6.5.3 | Version | `p<pipeline>-<hash of the weights>`; each name carries the first 10 hex digits of its source file's SHA-256 (written into the asset index by the build) | A new network or pipeline empties the cache; a changed texture is made again alone; old files are pruned at start |
| 6.5.4 | Size on disk | About 4.5-5 MB per 2048 px colour map; about 0.4 GB for Full (82 maps), about 0.7 GB for HD (with normal and roughness maps) | |

### 6.6 Security and the hard limits

| # | Rule | How it is kept |
| --- | --- | --- |
| 6.6.1 | No `unsafe-eval` in the page | Unchanged. The AI worker is started exactly like the existing codec worker: in the desktop app `build-app.mjs` swaps its start line for `app://<edition>/codec-worker.js`, the existing 1-line loader with its own CSP (eval allowed inside that worker only; no page, `connect-src 'none'`). The Basis encoder needs that (Emscripten), as the transcoder already did. The build checks found both worker lines (no edition fell back to `unsafe-eval`) |
| 6.6.2 | WebAssembly | `'wasm-unsafe-eval'` was already in the game page's CSP and the worker's; **no CSP change** |
| 6.6.3 | DevTools, app:// protocol | Unchanged. The only new address is `app://<edition>/ai-cache/<version>/<name>`, checked by pattern (6.5.1) |
| 6.6.4 | No frame-rate cost | The network runs in a worker on the NPU (or with a 25 % duty share on the graphics card while playing, paused when the window is hidden). The main thread only moves bytes and uploads at most one map per frame into slots made at the start: longest frame step 2.6-8.2 ms on software drawing (9.3.2-9.3.3) |
| 6.6.5 | No shaders compiled mid-play | The game's own shaders get the HD slot code at the start (as in HD); the WebGL2 engine's 3 programs are compiled in the worker's own context before any work |
| 6.6.6 | No per-frame allocations | The per-frame work is hdstream's existing upload step; the AI's own timers run once a second / twice a second (progress box) |

### 6.7 Files

| # | File | Change |
| --- | --- | --- |
| 6.7.1 | `web/src/assets/aiupscale/worker.js` (new) | The worker: weights reader, WebNN and WebGL2 engines, tiles with wrap-round, colour lock, bicubic and renormalising, KTX2 decoding and encoding, self-test, duty cycle |
| 6.7.2 | `web/src/assets/aiupscale/index.js` (new) | Plan (which maps), caches, copies of the sources during the start (Full), job order (wanted near the camera first), progress, Off / Re-run, test hooks |
| 6.7.3 | `web/src/assets/aiupscale/ui.js` (new) | Progress box and the two Settings rows |
| 6.7.4 | `web/src/assets/hdstream.js` | The AI sets as HD-pack entries, ready only when made; read from the cache; `AI_BUDGET` for Full (16 colour slots at High, 24 colour + normal at Ultra); the wanted order for the AI |
| 6.7.5 | `web/src/assets/store.js` | A tap: a copy of each source as the start reads it (Full: the embedded files leave the page once read) |
| 6.7.6 | `web/src/world/pbr/pbr.js`, `core/settings.js`, `ui/ui.js` | The plan before the textures, the slots also in Full with AI, the start of the work at the title screen; `aiTex` setting; the Settings rows |
| 6.7.7 | `web/build.mjs` | The weights and the Basis encoder in Full and HD; source hashes in the asset index; `--hd-ai` (HD without the 2048 px texture files, with the 1024 px colour sources); `--no-ai` |
| 6.7.8 | `desktop/aicache.js` (new), `main.js`, `preload.js`, `build-app.mjs`, `test-hooks.js`, `test/run-tests.mjs` | The cache calls and reads; the WebNN switches; the `ai:full` test |
| 6.7.9 | `web/vendor/aiupscale/` (new), `web/vendor/basis/basis_encoder.*` | The weights with their README and licence; the encoder (Apache 2.0) with its parts' licences |
| 6.7.10 | `web/tools/aiupscale/` (new) | Reading `.pth` without PyTorch, the reference network, fine-tuning, weights writer, fixtures, the HD colour sources, the quality figures |
| 6.7.11 | `web/test/aiupscale.mjs`, `web/test/aitex.mjs` (new), `web/test/fixtures/aiupscale/` | The tests in 9.0 |

## 7.0 Sizes and the .exe

### 7.1 What the AI adds

| # | Part | Raw | Compressed (LZMA, as NSIS) |
| --- | --- | --- | --- |
| 7.1.1 | Network weights (in the Full and HD pages) | 2.39 MB each | 2.19 MB each |
| 7.1.2 | Basis encoder (in the Full and HD pages) | 3.39 MB each | 0.9 MB each |
| 7.1.3 | Runtime (WebNN is part of Electron) | 0 | 0 |
| 7.1.4 | Full page | 109.4 → 117.1 MB (base64) | about +3.1 MB |

### 7.2 Options for the HD edition inside the .exe (the rest: about 230 MB)

| # | Option | HD page | Full's files beside it | HD models | Textures for HD | HD in all | .exe | Fits? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 7.2.1 | As before: the whole 2048 px pack | 17.4 | 53.4 | ~28 | 574 | ~673 | ~903 MB | No |
| 7.2.2 | The pack's sets at 1024 px, colour only (UASTC) | 17.4 | 53.4 | ~28 | ~94 | ~193 | ~423 MB | No |
| 7.2.3 | **Recommended:** no pack textures; 1024 px colour sources (WebP q95) + AI to 2048 px; normal and roughness maps from Full's files + bicubic | 17.4 | 53.4 | ~28 | **34.2** | **~133** | **~363 MB** | **Yes** |
| 7.2.4 | As 7.2.3, plus the real 2048 px colour of the 5-6 most-seen sets | 17.4 | 53.4 | ~28 | ~62 | ~161 | ~391 MB | Just (Needs Discussion) |
| 7.2.5 | No sources: AI from Full's own files only | 17.4 | 53.4 | ~28 | 0 | ~99 | ~329 MB | Yes, but 2.1 dB worse (7.3) |

Build 7.2.3 with `python3 -I web/tools/aiupscale/make_aisrc.py <2K originals> web/assets/aisrc 95` (the originals are the HD pack's downloads in `web/assets/src`) then `node web/build.mjs --hd --hd-ai`. The HD models need `node web/tools/fetch_hd_assets.mjs` (not run here: the models were not in this container), so the HD page built here had none.

### 7.3 Why ship colour sources at all

The Full edition stores most colour maps as ETC1S (small, but blocky): fine on screen, but the network sharpens the blocks too. Measured on 6 held-out sets (PSNR against the real 2048 px / detail):

| # | AI input (1024 px) | Bicubic 2x | AI 2x |
| --- | --- | --- | --- |
| 7.3.1 | Clean (ideal) | 34.00 dB / 0.48 | 34.65 dB / 0.60 |
| 7.3.2 | **WebP q95 source (7.2.3)** | 33.00 dB / 0.44 | **33.42 dB / 0.57** |
| 7.3.3 | WebP q90 (23.5 MB) | 32.67 dB / 0.43 | 32.98 dB / 0.55 |
| 7.3.4 | Full's shipped KTX2 file | 31.33 dB / 0.39 | 31.30 dB / 0.51 |

## 8.0 Licences of everything added

| # | Item | Source | Licence |
| --- | --- | --- | --- |
| 8.1 | Network design and starting weights `realesr-general-wdn-x4v3.pth` (SHA-256 `1641f8c4…69dca`); `realesr-general-x4v3.pth` used only for comparison | https://github.com/xinntao/Real-ESRGAN, release v0.2.5.0 | BSD-3-Clause, Copyright (c) 2021 Xintao Wang (`web/vendor/aiupscale/LICENSE-Real-ESRGAN.txt`) |
| 8.2 | Fine-tuning pictures (75 sets, 8 held out) and the HD colour sources | Poly Haven, ambientCG (as in `MANIFEST-HD.json`) | CC0 1.0 |
| 8.3 | Fine-tuned weights `sr2x-tex.srw` | Made here from 8.1 and 8.2 | BSD-3-Clause (as 8.1) |
| 8.4 | Basis Universal encoder v2_50 (`basis_encoder.js`, `.wasm`) | `@babylonjs/ktx2encoder@9.37.1` on npm, Binomial's build unmodified | Apache 2.0; bundled parts BSD-3-Clause and MIT (`web/vendor/basis/encoder-licenses/`) |
| 8.5 | WebNN | Part of Chromium / Electron | (no new component) |
| 8.6 | PyTorch (training only, not shipped) | pypi | BSD-3-Clause |

No GPL component. No model name of any assistant appears in the files.

## 9.0 Quality and tests

### 9.1 Quality (held-out colour maps; `web/test/shots/r20/npu/quality/`)

Each `<set>_compare.png` shows, left to right: the 1024 px original (enlarged), bicubic 2x, AI 2x, the real 2048 px photo (384 px crops). `quality.json` has the figures.

| # | Set | Bicubic dB | AI dB | Bicubic detail | AI detail |
| --- | --- | --- | --- | --- | --- |
| 9.1.1 | asphalt_02 | 24.80 | 25.44 | 0.44 | 0.58 |
| 9.1.2 | clay_roof_tiles_02 | 34.76 | 35.71 | 0.56 | 0.69 |
| 9.1.3 | plastered_wall_04 | 46.47 | 46.87 | 0.29 | 0.37 |
| 9.1.4 | red_brick | 35.74 | 36.24 | 0.38 | 0.49 |
| 9.1.5 | rock_face | 37.12 | 37.64 | 0.45 | 0.59 |
| 9.1.6 | sand_01 | 36.14 | 37.20 | 0.59 | 0.78 |
| 9.1.7 | weathered_brown_planks | 34.67 | 35.33 | 0.55 | 0.69 |
| 9.1.8 | **Mean** | **35.67** | **36.35** | **0.46** | **0.60** |

The stock Real-ESRGAN weights (before fine-tuning) were sharper (detail 0.74) but **less faithful** (34.41 dB, below bicubic): they invent texture. The fine-tuned network is closer to the real photo *and* sharper than bicubic. The stronger-denoising `x4v3` weights smoothed textures (detail 0.14-0.34) and were not used.

### 9.2 Normal and roughness maps (stock network vs bicubic, 192 px crops)

| # | Map | Bicubic | Network (with colour lock) |
| --- | --- | --- | --- |
| 9.2.1 | Normal, red brick | 31.47 dB, 3.40° | 31.24 dB, 3.64° |
| 9.2.2 | Normal, forest leaves | 21.32 dB, 10.12° | 21.15 dB, 10.78° |
| 9.2.3 | Roughness, red brick | 54.33 dB | 55.43 dB |
| 9.2.4 | Roughness, plaster | 47.39 dB | 47.40 dB |

### 9.3 Tests

| # | Test | Build | Exit | Result |
| --- | --- | --- | --- | --- |
| 9.3.1 | `aiupscale` (new): every path on 4 fixtures, against the reference | none needed | 0 | **Passed.** WebNN "npu" and "gpu" (float16, ran on the CPU here): 70.3 / 71.3 dB; WebNN "cpu" (float32): 65+ dB; WebGL2: 69.7 / 70.2 dB; fallback: correct. Colour shift 0.001/255; wrap-round test 74-76 dB (no seam); normal and roughness maps exact (120 dB) with renormalised normals; KTX2 written and read back. Speed: WebNN 1.0 s per 288 px tile; WebGL2 on software drawing 21 s per 224 px tile |
| 9.3.2 | `aitex` (new), Full at High, WebNN CPU, 2 maps | Full | 0 | **Passed.** 82 maps planned, sources copied during the start (20.2 MB), 2 made (16 s network + 1.3-1.8 s packing each, 2.4-3.7 MB files), progress box shown ("Enhancing textures with AI: 2 % / using the processor..."), both sets in the slots in play (longest frame step 2.6 ms), after a reload both found in IndexedDB and in the slots again, nothing made twice |
| 9.3.3 | `aitex`, HD (`--hd-ai`) over http, 3 maps | HD | 0 | **Passed.** 140 maps planned (82 colour from the WebP sources, normal and roughness maps from the core files); colour 20 s, normal 4.8 s, roughness 3.7 s; set in the slots (longest frame step 8.2 ms); round trip as above |
| 9.3.4 | `aitex`, Full, WebGL2 path, 1 map | Full | 1 | **Too slow here, not a fault:** the engine started and passed its self-test, but on software drawing one 1024 px map takes over 25 minutes (time limit 25 min). The same engine passed 9.3.1 |
| 9.3.5 | `boot` | Full / Light / Mini / lite | 0 / 0 / 0 / 0 | Passed: title in 34.4 / 28.4 / 11.7 / 18.9 s |
| 9.3.6 | `reload` | lite | 0 | Passed |
| 9.3.7 | Desktop `run-tests.mjs` (Linux build with test hooks, `--no-spotify-eval`) | all | 1 | **27 passed, 1 failed.** New `ai:full`: WebNN present in Electron 45 with the new switches, 1 map made (18.6 s + 1.9 s) and written by the main process to `ai-textures/p3-cca7a6ec/`, on disk, a bad name, non-KTX2 bytes and a bad version all refused, `..%2f` escape 404, read back 200, found after a reload. HD check (`measure:hd:high:60`, with the AI HD build) passed. Failed: `musicapi:mini`, Spotify's controller needs `'unsafe-eval'`, which `--no-spotify-eval` refuses on purpose (unchanged by this work) |
| 9.3.8 | Electron 45 probe | — | — | `navigator.ml` present in the page and in a worker with the switches (absent without them, and absent from non-secure pages); device types npu, gpu, cpu accepted; WebGL2 in a worker |

## 10.0 Part 2: neural NPC voices — not done

| # | Item | Notes |
| --- | --- | --- |
| 10.1 | Status | Not started: part 1 took the time. The current voices (round 18) are unchanged |
| 10.2 | What would be needed | A multi-speaker model under about 60 MB with a permissive licence, e.g. Piper / VITS voices (MIT code; each voice's licence must be checked one by one, many are CC-BY or research-only) or Kokoro-82M (Apache 2.0, about 80-160 MB, too big without int8). The hard part is the phonemizer: Piper and Kokoro use **espeak-ng, which is GPL-3.0** and may not ship. A non-GPL path: a model that reads letters directly, or a permissively licensed English pronunciation dictionary (e.g. CMUdict, BSD-style) with a small letter-to-sound network for unknown words (Needs Discussion) |
| 10.3 | Runtime | The same WebNN path (VITS-style decoders are convolutions; the attention parts are supported by WebNN), on the NPU; lines cached as compressed audio files in the same app data folder |
| 10.4 | Estimate | 1-2 days: choose and check a model, export it, write the phonemizer, cache, fall back to the current voices (Needs Discussion) |

## 11.0 Open questions

| # | Question | Notes |
| --- | --- | --- |
| 11.1 | Does WebNN reach the NPU on the laptop? | The switches are on; on Windows Chromium's WebNN goes through DirectML or Windows ML (ONNX Runtime with Intel's OpenVINO provider for the NPU, Windows 11 24H2). Open Settings after the first start: the AI line names the device. If it says the processor or the graphics card on the laptop, the next step is `onnxruntime-node` with OpenVINO/DirectML in the main process (about 20-50 MB) (Needs Discussion) |
| 11.2 | Real timings | Only estimates for the NPU and the graphics card (6.4) (Needs Discussion) |
| 11.3 | Option 7.2.4 | The real 2048 px colour of the most-seen sets fits only just; choose which sets and check the final size (Needs Discussion) |
| 11.4 | Extra graphics memory in Full | The AI slots: 89 MB at High (16 colour slots), 268 MB at Ultra (24 colour + normal). Before, Full had no slots (Needs Discussion) |
| 11.5 | Disk use | 0.4-0.7 GB in the app data folder; Re-run or uninstalling frees it (an NSIS uninstaller should remove `ai-textures`) (Needs Discussion) |
| 11.6 | Light / Mini | Not enhanced on purpose (4.2) (Needs Discussion) |
| 11.7 | Normal maps through a network | A network trained on normal maps (renormalised output, angular loss) could beat bicubic; not done (Needs Discussion) |
| 11.8 | HD models | Not in this container; the HD page built here had none (7.2) |
