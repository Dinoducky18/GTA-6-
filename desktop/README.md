# SBS - Sandbox Simulator: desktop app

The browser game in its own Windows program (Electron). It runs at full speed whatever
Microsoft Edge's security settings are: Edge's "Enhance your security on the web" (Strict)
turns off the JavaScript JIT in Edge only; this app has its own copy of Chromium with the JIT
on, and Edge's settings do not reach it.

## 1. For players

| Step | What to do |
| --- | --- |
| 1.1 | Download `SBS-Sandbox-Simulator-win-x64.zip` and extract it (right-click → Extract All). |
| 1.2 | Open the extracted folder and double-click `SBS-Sandbox-Simulator.exe`. Keep the folder together. |
| 1.3 | The first time, Windows may say "Windows protected your PC": click **More info**, then **Run anyway** (the app is not signed with a paid certificate). |
| 1.4 | Pick **HD** (16 GB RAM and a good graphics card: 2K textures and many more models, streamed in), **Full** (16 GB of memory or more), **Light** (8 GB) or **Mini** (4 GB laptops), then **Play**. Tick "Start straight into this edition next time" to skip the launcher. |
| 1.5 | F11 (or Alt+Enter): full screen. Ctrl+Shift+L: back to the launcher. |

Saves are in `%APPDATA%\SBS - Sandbox Simulator` (not in the extracted folder), one store per
edition, so replacing the folder with a new version keeps them. The game's own Export/Import
of save files works as in the browser (Windows asks where to save).

## 2. For builders

Everything in one command, on Linux, macOS or Windows with Node 20 or later:

```
cd desktop && npm ci && cd ..
node desktop/build-app.mjs                    # Windows x64: desktop/out/SBS-Sandbox-Simulator-win-x64.zip
node desktop/build-app.mjs --platform linux   # Linux x64 (for the tests)
```

The **HD** edition (`web/build.mjs --hd`) keeps its assets as files, not in the page: `web/tools/fetch_hd_assets.mjs`
makes the HD pack (`web/assets/hd/`, about 600 MB, CC0, listed in `web/assets/MANIFEST-HD.json`), and the packaged app
carries them in `resources/hd-assets/` beside `app.asar` (served as `app://hd/assets/...`). The game streams them
by need within a memory budget (`web/src/assets/hdstream.js`). See `REPORT-sbs-hd-assets.md`.

The optional **HD texture pack** (round 22): `node web/build.mjs --hd --hd-ai --hd-real 110 --hd-pack-file [path]` (110 keeps the single-file .exe under 395 MB; 140 is the larger built-in set)
also writes ONE file (default `web/dist/SBS-HD-Texture-Pack.sbshdpack`, about 463 MB) with the 2048 px texture sets
that such a build leaves out. It is never part of the app. In the game (HD edition): Settings, Picture, "HD texture
pack": **Choose file…** opens the system's file dialog, the app checks the file (index hash, every path, every size,
every file's SHA-256) and unpacks it into `<app data>/hd-pack/`; **Verify** reads the installed files again;
**Remove** deletes them. The game then reads `app://hd/assets/hdpack/...` in preference to its AI-enhanced copies,
from its next start. No download, no network. Format, limits and checks: `hdpack.js`. For the browser HD build:
`node web/tools/hdpack.mjs unpack <pack file>` puts it in `web/dist/hd/assets/hdpack/` (also `info`, `verify`,
`status`, `check`, `remove`). Tests: `node web/test/hdpack.test.mjs` (no browser), `web/test/hdpack.mjs` (browser).

`build-app.mjs` builds any edition missing from `web/dist` (it runs
`web/tools/fetch_assets.mjs --profile full` / `--profile small` and `web/build.mjs`,
`--light`, `--mini`), stages the app, packages it with `@electron/packager`, sets the icon and
version details (no Wine needed), flips the Electron fuses and zips the folder. Options:
`--editions hd,full,light,mini`, `--no-build`, `--rebuild`, `--allow-missing`, `--no-zip`,
`--test-hooks` (Linux test build only), `--inline-script` and `--unpack-game` (for comparisons only). The game HTML files and the zip are not committed.

Downloads during a build: npm packages (registry.npmjs.org), the Electron binary
(github.com → objects.githubusercontent.com / release-assets.githubusercontent.com), and the
game's CC0 assets (Poly Haven, ambientCG; see `web/README.md`).

### 2.1 Tests (Linux, headless)

```
node desktop/build-app.mjs --platform linux --test-hooks --no-zip
node desktop/test/run-tests.mjs           # needs xvfb-run
node desktop/test/run-tests.mjs --timing  # 1st/2nd/3rd start of each edition (cache effect)
```

Starts the packaged app once per step under `xvfb-run` with one shared, fresh profile: the
protocol, the launcher, the JIT (with and without `--jitless`), each edition to its title
screen, saves after a relaunch (each edition sees only its own), blocked navigation and
pop-ups, DevTools, window size memory, F11, and auto-start. Results:
`desktop/out/test/test-results.json`, screenshots in `desktop/out/test/shots/`.

### 2.2 Files

| File | What it is |
| --- | --- |
| `main.js` | The main process: window, `app://` protocol, CSP, security, settings file, keys. |
| `preload.js` | The small bridge the launcher (and the game) may call; nothing else is exposed. |
| `oldsaves.js` | Saves of the app's older Full, Light and Mini editions, read for the HD game (two checked calls). |
| `report.js` | "Save report to a file": the game's support report through the app's own Save box (one checked call). |
| `aicache.js` | The AI texture cache in the app data folder: four checked calls. |
| `hdpack.js` | The optional HD texture pack: its format, every check on reading it, install / verify / remove, four calls. |
| `launcher/` | The launcher page (served as `app://launcher/`). |
| `build-app.mjs` | Builds the editions, packages, hardens and zips. |
| `test-hooks.js`, `test/run-tests.mjs` | The automated tests (the hooks are only in the Linux test build). |
| `tools/make-icon.mjs`, `assets/` | The icon (made from `launcher/logo.svg`). |

### 2.3 How it is put together

| Part | Choice |
| --- | --- |
| Origins | `app://hd/` (and its asset files under `app://hd/assets/`), `app://full/`, `app://light/`, `app://mini/`, `app://launcher/`: a standard, secure custom scheme (`protocol.handle`), so localStorage/IndexedDB persist and each edition's saves are separate. |
| Security | `contextIsolation`, no `nodeIntegration`, `sandbox`, a CSP with the game's inline code pinned by SHA-256 (remote scripts: only the official music player APIs), `frame-src` limited to the Spotify/YouTube/SoundCloud embeds, navigation away from `app://` blocked, new windows denied (http/https links open in the default browser), permissions limited to pointer lock, full screen and clipboard writes, no DevTools or menus, spell checker off (no downloads), Electron fuses: no RunAsNode, no NODE_OPTIONS, no `--inspect`, app only from `app.asar`, cookie encryption. |
| Speed | JIT on, `--ignore-gpu-blocklist`, GPU rasterization, zero-copy, no background throttling, `force_high_performance_gpu`, ANGLE on Direct3D 11 on Windows (dropped automatically if the GPU process keeps failing), unneeded features off (Translate, autofill server calls, media keys / media-session UI, window-occlusion tracking, smooth scrolling, spell checker), `--js-flags=--max-semi-space-size=64`, the display kept awake and the game's processes at above-normal priority while it is played and focused, v-sync on (an "Unlimited" setting turns it off). |
| Caches | Chromium's GPU shader cache and V8 code cache persist in the user data folder; the game's main script is served as `app://<edition>/game.js` so V8 can cache it. "Reset shader cache" deletes them at the next start (saves untouched). |
| Performance settings | In the launcher (desktop only): graphics card in use, dedicated GPU (Windows per-user preference `HKCU\Software\Microsoft\DirectX\UserGpuPreferences`, `GpuPreference=2;`, no admin), priority, Direct3D 11, unlimited frame rate, reset shader cache. |
| Full edition decoders | The game's codec worker needs `eval`; `build-app.mjs` starts it from `app://full/codec-worker.js`, which has its own CSP (eval in that worker only, no network), so the page itself does not need `unsafe-eval` for it (the page allows `eval` only for Spotify's API script, see Music APIs). `web/` is not changed. |
| Music APIs | On by default: the game page may load exactly the official YouTube/Spotify/SoundCloud player-API scripts, and allows `eval` because Spotify's API script is a development build that needs it. `--no-spotify-eval` drops the `eval`; `--no-music-apis` drops both (plain embeds). |
| Saves of the older editions | The one-game app is the HD edition (`app://hd/`); games saved in the app's Full, Light or Mini edition are in those origins' storage. When the HD game asks, the main process opens `app://<edition>/_saves.html` (a fixed blank page with no script, served for those three origins only, whether or not the edition is in the download) in a hidden, sandboxed window, reads the known save keys with one fixed script, and closes it. `sbsDesktop.oldSaves.list()` / `.get(edition, slot, city)` answer the HD game's page only, check the edition, slot and city against fixed lists, cap a save at 4 MB and hand over only what parses as a save. Nothing is changed in the old origins. The game offers the newest on its first title screen and later under Saved games and Settings, Game. |
| Support report | Settings, Support in the game: "Copy a report for support" and "Save report to a file". The file goes through `sbsDesktop.saveReport(text)`: only from a game page, only a string of at most 256 KB, control characters removed, the system's Save box on a fixed name, the answer one word and never a path. |
| Not included | Auto-updater, Widevine (Spotify plays 30-second previews; see the report). |
